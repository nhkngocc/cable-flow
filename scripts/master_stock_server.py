"""Loopback HTTP backend for previewing and activating a confirmed Excel snapshot."""

import argparse
from collections import OrderedDict
from dataclasses import dataclass
import hmac
from http.server import BaseHTTPRequestHandler, HTTPServer
import json
import os
import re
from time import monotonic
from zipfile import BadZipFile

from openpyxl.utils.exceptions import InvalidFileException

from activate_master_snapshot import activate_prepared_snapshot
from preview_master_stock import InvalidWorkbook, summary
from review_master_snapshot import MAX_WORKBOOK_BYTES, ReviewError, authorize_admin, parse_snapshot

PREVIEW_TTL = 15 * 60
MAX_PENDING = 4
PREFIX = "/api/master-stock/"


@dataclass
class PendingSnapshot:
    expires: float
    workbook: tuple


class StockReview:
    def __init__(self, origin, public_key, service_key):
        self.origin = origin
        self.public_key = public_key
        self.service_key = service_key
        self.pending = OrderedDict()

    def authenticate(self, authorization):
        match = re.fullmatch(r"Bearer ([A-Za-z0-9._~-]+)", authorization or "")
        if not match:
            raise ReviewError("expected_access_token")
        return authorize_admin(self.origin, self.public_key, match[1])

    def expire(self):
        now = monotonic()
        for actor, pending in list(self.pending.items()):
            if pending.expires <= now:
                del self.pending[actor]

    def preview(self, actor, data):
        self.pending.pop(actor, None)
        workbook = parse_snapshot(data)
        _, digest, blocks = workbook
        report = summary(blocks, 20)
        if not report["needs_confirmation"]:
            if len(self.pending) >= MAX_PENDING:
                self.pending.popitem(last=False)
            self.pending[actor] = PendingSnapshot(monotonic() + PREVIEW_TTL, workbook)
        return {**report, "sha256": digest,
                "status": "needs_review" if report["needs_confirmation"] else "ready_for_confirmation"}

    def confirm(self, actor, payload):
        try:
            input_data = json.loads(payload)
            digest = input_data["sha256"]
        except (ValueError, KeyError, TypeError):
            raise ReviewError("invalid_preview_checksum") from None
        if not isinstance(digest, str) or not re.fullmatch(r"[a-f0-9]{64}", digest):
            raise ReviewError("invalid_preview_checksum")
        pending = self.pending.get(actor)
        if not pending or not hmac.compare_digest(pending.workbook[1], digest):
            raise ReviewError("preview_missing_or_changed")
        return activate_prepared_snapshot(actor, self.origin, self.service_key, *pending.workbook)


class ReviewHandler(BaseHTTPRequestHandler):
    def setup(self):
        self.request.settimeout(20)
        super().setup()

    def log_message(self, *_):
        pass

    def respond(self, status, payload):
        data = json.dumps(payload).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        review = self.server.review
        endpoint = self.path.removeprefix(PREFIX) if self.path.startswith(PREFIX) else ""
        if endpoint not in ("preview", "confirm"):
            self.respond(404, {"error": "unknown_endpoint"})
            return
        try:
            actor = review.authenticate(self.headers.get("Authorization"))
            review.expire()
            length = self.headers.get("Content-Length", "")
            if self.headers.get("Transfer-Encoding") or not re.fullmatch(r"[0-9]{1,9}", length):
                self.respond(400, {"error": "invalid_body_length"})
                return
            length = int(length)
            limit = MAX_WORKBOOK_BYTES if endpoint == "preview" else 512
            if not 0 < length <= limit:
                self.respond(413, {"error": "invalid_body_size"})
                return
            data = self.rfile.read(length)
            if len(data) != length:
                self.respond(400, {"error": "incomplete_request"})
                return
            result = review.preview(actor, data) if endpoint == "preview" else review.confirm(actor, data)
        except ReviewError as exc:
            error = str(exc)
            status = 403 if error == "active_admin_required" else 401 if error in (
                "expected_access_token", "admin_verification_failed",
            ) else 409 if error == "preview_missing_or_changed" else 400
            self.respond(status, {"error": error})
            return
        except InvalidWorkbook as exc:
            self.respond(400, {"error": str(exc)})
            return
        except (OSError, ValueError, BadZipFile, InvalidFileException):
            self.respond(400, {"error": "unreadable_request"})
            return
        self.respond(200, result)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()
    with HTTPServer(("127.0.0.1", args.port), ReviewHandler) as server:
        server.review = StockReview(os.getenv("CF_LOCAL_API_URL"), os.getenv("CF_LOCAL_PUBLIC_KEY"),
                                    os.getenv("CF_LOCAL_SERVICE_KEY"))
        print(f"Master stock backend on 127.0.0.1:{server.server_port}", flush=True)
        server.serve_forever()


if __name__ == "__main__":
    main()
