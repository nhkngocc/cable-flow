"""Save and activate a confirmed master stocklist on isolated local Supabase."""

import argparse
from getpass import getpass
from hashlib import sha256
import hmac
import json
import os
import re
import sys
from urllib.error import HTTPError, URLError
from urllib.request import ProxyHandler, Request, build_opener
from zipfile import BadZipFile

from openpyxl.utils.exceptions import InvalidFileException
from preview_master_stock import InvalidWorkbook
from review_master_snapshot import NoRedirect, ReviewError, authorize_admin, read_snapshot

BUCKET = "dng-master-stock"
XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def activate_snapshot(path, digest, origin, public_key, service_key, token):
    if not re.fullmatch(r"[a-fA-F0-9]{64}", digest or ""):
        raise ReviewError("invalid_preview_checksum")
    actor = authorize_admin(origin, public_key, token)
    return activate_prepared_snapshot(actor, origin, service_key, *read_snapshot(path, digest))


def activate_prepared_snapshot(actor, origin, service_key, data, digest, blocks):
    if not re.fullmatch(r"sb_secret_[A-Za-z0-9_-]+", service_key or ""):
        raise ReviewError("expected_local_server_key")
    if any(block.issue for block in blocks):
        raise ReviewError("snapshot_requires_review")
    rows = [{
        "start_row": block.start_row,
        "stock_row": block.stock_row,
        "source_code": block.source_code,
        "quantity_m": format(block.quantity, "f"),
    } for block in blocks]

    opener = build_opener(ProxyHandler({}), NoRedirect())

    def send(path, payload=None, headers=None, timeout=20):
        request = Request(origin.rstrip("/") + path, data=payload,
                          headers={"apikey": service_key, **(headers or {})})
        return opener.open(request, timeout=timeout)

    object_route = f"/storage/v1/object/{BUCKET}/{digest}.xlsx"
    try:
        try:
            with send(object_route, data, {"Content-Type": XLSX_MIME, "x-upsert": "false"}):
                pass
        except HTTPError as exc:
            if exc.code == 409:
                duplicate = True
            elif exc.code == 400:
                try:
                    error = json.load(exc)
                except (ValueError, TypeError):
                    raise ReviewError("private_storage_failed") from None
                duplicate = isinstance(error, dict) and str(error.get("statusCode")) == "409"
            else:
                duplicate = False
            exc.close()
            if not duplicate:
                raise ReviewError("private_storage_failed") from None
            with send(object_route.replace("/object/", "/object/authenticated/", 1)) as response:
                stored = response.read(len(data) + 1)
            if len(stored) != len(data) or not hmac.compare_digest(sha256(stored).hexdigest(), digest):
                raise ReviewError("private_file_checksum_mismatch")
    except (URLError, TimeoutError):
        raise ReviewError("private_storage_failed") from None

    # The SQL transaction checks the actor again and rolls back on failure.
    try:
        payload = json.dumps({
            "p_actor": actor, "p_sha256": digest, "p_size_bytes": len(data), "p_blocks": rows,
        }).encode()
        with send("/rest/v1/rpc/activate_private_master_snapshot", payload,
                  {"Content-Type": "application/json"}) as response:
            snapshot = json.load(response)
    except (URLError, TimeoutError, ValueError):
        raise ReviewError("activation_unverified_private_file_retained") from None

    return {**snapshot, "blocks": len(blocks)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("workbook")
    parser.add_argument("--confirm-sha256", required=True)
    args = parser.parse_args()
    try:
        if not sys.stdin.isatty():
            raise ReviewError("interactive_token_required")
        result = activate_snapshot(args.workbook, args.confirm_sha256, os.getenv("CF_LOCAL_API_URL"),
                                   os.getenv("CF_LOCAL_PUBLIC_KEY"), os.getenv("CF_LOCAL_SERVICE_KEY"),
                                   getpass("Local Admin access token: "))
    except (ReviewError, InvalidWorkbook) as exc:
        print(json.dumps({"error": str(exc)}))
        return 2
    except (OSError, ValueError, BadZipFile, InvalidFileException):
        print(json.dumps({"error": "unreadable_workbook"}))
        return 2
    print(json.dumps(result))
    return 0


if __name__ == "__main__":
    sys.exit(main())
