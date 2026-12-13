"""Review a master stock snapshot as an active Admin without publishing it."""

import argparse
from getpass import getpass
from hashlib import sha256
import hmac
from io import BytesIO
import json
import os
from pathlib import Path
import re
import sys
from urllib.error import URLError
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener
from uuid import UUID
from zipfile import BadZipFile

from openpyxl.utils.exceptions import InvalidFileException
from preview_master_stock import InvalidWorkbook, preview_xlsx, summary

MAX_WORKBOOK_BYTES = 25 * 1024 * 1024


class ReviewError(Exception):
    pass


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def authorize_admin(origin, public_key, token, opener=None):
    host = re.fullmatch(r"http://127\.0\.0\.1:([1-9][0-9]{0,4})/?", origin or "")
    if not host or int(host.group(1)) > 65535:
        raise ReviewError("expected_loopback_supabase")
    if not re.fullmatch(r"sb_publishable_[A-Za-z0-9_-]+", public_key or ""):
        raise ReviewError("expected_publishable_key")
    if not re.fullmatch(r"[A-Za-z0-9._~-]+", token or ""):
        raise ReviewError("expected_access_token")
    if opener is None:
        opener = build_opener(ProxyHandler({}), NoRedirect())

    def get_json(path):
        request = Request(origin.rstrip("/") + path, headers={
            "apikey": public_key, "Authorization": "Bearer " + token,
        })
        with opener.open(request, timeout=5) as response:
            return json.load(response)

    try:
        user = get_json("/auth/v1/user")
        if not isinstance(user, dict) or not isinstance(user.get("id"), str):
            raise ValueError("invalid_auth_user")
        user_id = str(UUID(user["id"]))
        query = urlencode({"select": "id,role,active", "id": "eq." + user_id})
        rows = get_json("/rest/v1/profiles?" + query)
    except (URLError, TimeoutError, ValueError, KeyError, TypeError):
        raise ReviewError("admin_verification_failed") from None
    if (not isinstance(rows, list) or len(rows) != 1
            or not isinstance(rows[0], dict) or rows[0].get("id") != user_id
            or rows[0].get("role") != "admin" or rows[0].get("active") is not True):
        raise ReviewError("active_admin_required")
    return user_id


def read_snapshot(path, expected_digest=None):
    if Path(path).suffix.lower() != ".xlsx":
        raise ReviewError("expected_xlsx")
    with open(path, "rb") as workbook:
        data = workbook.read(MAX_WORKBOOK_BYTES + 1)
    return parse_snapshot(data, expected_digest)


def parse_snapshot(data, expected_digest=None):
    if len(data) > MAX_WORKBOOK_BYTES:
        raise ReviewError("workbook_too_large")
    digest = sha256(data).hexdigest()
    if expected_digest is not None and not hmac.compare_digest(digest, expected_digest.lower()):
        raise ReviewError("snapshot_changed")
    with BytesIO(data) as source:
        blocks = preview_xlsx(source)
    return data, digest, blocks


def review_snapshot(path, expected_digest=None):
    _, digest, blocks = read_snapshot(path, expected_digest)
    report = summary(blocks, limit=20)
    status = "ready_for_confirmation" if expected_digest is None else "confirmed_dry_run"
    if report["needs_confirmation"]:
        status = "needs_review"
    return {
        **report,
        "sha256": digest,
        "status": status,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("workbook")
    parser.add_argument("--confirm-sha256", metavar="SHA256")
    args = parser.parse_args()
    try:
        if args.confirm_sha256 is not None and not re.fullmatch(r"[0-9a-fA-F]{64}", args.confirm_sha256):
            raise ReviewError("invalid_preview_checksum")
        if not sys.stdin.isatty():
            raise ReviewError("interactive_token_required")
        authorize_admin(os.environ.get("CF_LOCAL_API_URL"), os.environ.get("CF_LOCAL_PUBLIC_KEY"),
                        getpass("Local Admin access token: "))
        report = review_snapshot(args.workbook, args.confirm_sha256)
    except (ReviewError, InvalidWorkbook) as exc:
        print(json.dumps({"error": str(exc)}))
        return 2
    except (OSError, ValueError, BadZipFile, InvalidFileException):
        print(json.dumps({"error": "unreadable_workbook"}))
        return 2
    print(json.dumps(report, ensure_ascii=False))
    return 2 if report["needs_confirmation"] else 0


if __name__ == "__main__":
    sys.exit(main())
