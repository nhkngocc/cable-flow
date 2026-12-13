import io
import json
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

from openpyxl import Workbook

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from master_stock_server import StockReview
from review_master_snapshot import ReviewError


def workbook_bytes(last_quantity):
    workbook = Workbook()
    sheet = workbook.active
    for position, value in {
        "B5": "MÃ KHO", "L5": "SỐ LƯỢNG THỨC TẾ",
        "B6": "SYN-REPEATED", "L6": 90, "L7": last_quantity,
        "B8": "SYN-REPEATED", "L8": 0,
    }.items():
        sheet[position] = value
    with io.BytesIO() as stream:
        workbook.save(stream)
        workbook.close()
        return stream.getvalue()


class MasterStockServerTest(unittest.TestCase):
    @patch("master_stock_server.activate_prepared_snapshot")
    def test_confirmation_binds_original_bytes_and_admin(self, activate):
        review = StockReview("origin", "public", "service")
        workbook = workbook_bytes("37,8")
        report = review.preview("owner", workbook)
        self.assertEqual((report["blocks"], report["in_stock"], report["out_of_stock"]), (2, 1, 1))
        self.assertNotIn("SYN-REPEATED", json.dumps(report))
        request = json.dumps({"sha256": report["sha256"]})
        for actor, body in [("other-admin", request), ("owner", json.dumps({"sha256": "0" * 64}))]:
            with self.assertRaisesRegex(ReviewError, "preview_missing_or_changed"):
                review.confirm(actor, body)
        activate.assert_not_called()
        review.confirm("owner", request)
        self.assertEqual(activate.call_args.args[:5], ("owner", "origin", "service", workbook, report["sha256"]))
        self.assertEqual([str(block.quantity) for block in activate.call_args.args[5]], ["37.8", "0"])

    def test_bad_replacement_clears_pending_preview(self):
        review = StockReview("origin", "public", "service")
        previous = review.preview("owner", workbook_bytes("37,8"))
        invalid = review.preview("owner", workbook_bytes("unknown"))
        self.assertEqual(invalid["status"], "needs_review")
        with self.assertRaisesRegex(ReviewError, "preview_missing_or_changed"):
            review.confirm("owner", json.dumps({"sha256": previous["sha256"]}))
