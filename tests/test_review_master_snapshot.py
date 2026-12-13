import io
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from urllib.error import URLError

from openpyxl import Workbook
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from review_master_snapshot import authorize_admin, review_snapshot, ReviewError


USER_ID = "00000000-0000-0000-0000-000000000001"
ORIGIN = "http://127.0.0.1:54321"
KEY = "sb_publishable_synthetic"


class FakeSupabase:
    def __init__(self, role="admin", active=True):
        self.calls = []
        self.role = role
        self.active = active

    def open(self, request, timeout):
        assert request.get_method() == "GET"
        assert request.get_header("Authorization") == "Bearer synthetic-token"
        assert request.get_header("Apikey") == KEY
        assert request.full_url.startswith(ORIGIN + "/")
        self.calls.append(request.full_url)
        if request.full_url.endswith("/auth/v1/user"):
            return io.BytesIO(json.dumps({"id": USER_ID, "user_metadata": {"role": "admin"}}).encode())
        assert f"id=eq.{USER_ID}" in request.full_url
        return io.BytesIO(json.dumps([{"id": USER_ID, "role": self.role, "active": self.active}]).encode())


class SnapshotReviewTest(unittest.TestCase):
    def fixture(self, last="37,8"):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        path = Path(directory.name) / "synthetic.xlsx"
        workbook = Workbook()
        sheet = workbook.active
        for address, value in {
            "B5": "MÃ KHO", "L5": "SỐ LƯỢNG THỨC TẾ",
            "B6": "SYN-REPEATED", "L6": 90, "L7": last,
            "B8": "SYN-REPEATED", "L8": 0,
        }.items():
            sheet[address] = value
        workbook.save(path)
        workbook.close()
        return path

    def test_admin_role_checked_from_active_local_profile(self):
        adapter = FakeSupabase()
        authorize_admin(ORIGIN, KEY, "synthetic-token", adapter)
        self.assertEqual(len(adapter.calls), 2)
        for role, active in [("staff", True), ("admin", False)]:
            with self.subTest(role=role, active=active):
                with self.assertRaisesRegex(ReviewError, "active_admin_required"):
                    authorize_admin(ORIGIN, KEY, "synthetic-token", FakeSupabase(role, active))

    def test_remote_origin_rejected_without_any_requests(self):
        adapter = FakeSupabase()
        for address in ["https://example.supabase.co", "http://127.0.0.1:54321/remote", "http://localhost:54321"]:
            with self.assertRaisesRegex(ReviewError, "expected_loopback_supabase"):
                authorize_admin(address, KEY, "synthetic-token", adapter)
        self.assertEqual(adapter.calls, [])

    def test_verification_fails_closed(self):
        class FailedAuth:
            def open(self, request, timeout):
                raise URLError("synthetic failure")
        with self.assertRaisesRegex(ReviewError, "admin_verification_failed"):
            authorize_admin(ORIGIN, KEY, "synthetic-token", FailedAuth())

    def test_confirms_exact_file_without_merging_or_writing(self):
        path = self.fixture()
        original = path.read_bytes()
        preview = review_snapshot(path)
        self.assertEqual(preview["status"], "ready_for_confirmation")
        self.assertEqual([preview[k] for k in ("blocks", "in_stock", "out_of_stock")], [2, 1, 1])
        self.assertEqual([row["stock_row"] for row in preview["preview"]], [7, 8])
        self.assertNotIn("SYN-REPEATED", json.dumps(preview))
        self.assertEqual(review_snapshot(path, preview["sha256"])["status"], "confirmed_dry_run")
        self.assertEqual(path.read_bytes(), original)
        with self.assertRaisesRegex(ReviewError, "snapshot_changed"):
            review_snapshot(self.fixture("38,8"), preview["sha256"])

    def test_invalid_last_quantity_blocks_confirmation(self):
        path = self.fixture("pending")
        preview = review_snapshot(path)
        self.assertEqual(preview["needs_confirmation"], 1)
        self.assertEqual(review_snapshot(path, preview["sha256"])["status"], "needs_review")
