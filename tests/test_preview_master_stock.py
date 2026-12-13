from decimal import Decimal
from pathlib import Path
import json
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from zipfile import ZipFile

from openpyxl import Workbook

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from preview_master_stock import InvalidWorkbook, preview_workbook, summary


class MasterStockPreviewTest(unittest.TestCase):
    def fixture(self, stock_rows, header="SỐ LƯỢNG THỰC TẾ"):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        path = Path(directory.name) / "synthetic.xlsx"
        workbook = Workbook()
        sheet = workbook.active
        sheet["B5"] = "MÃ KHO"
        sheet["L5"] = header
        for number, code, quantity in stock_rows:
            sheet.cell(number, 2, code)
            sheet.cell(number, 12, quantity)
        workbook.save(path)
        workbook.close()
        return path

    def test_separate_repeated_codes_last_cell_and_comma_decimal(self):
        path = self.fixture([(6, "SYN-A", 200), (7, None, "37,8"),
                             (10, "SYN-A", 20), (11, None, 0)])
        original = path.read_bytes()
        blocks = preview_workbook(path)
        self.assertEqual([(b.start_row, b.stock_row, b.quantity) for b in blocks],
                         [(6, 7, Decimal("37.8")), (10, 11, Decimal("0"))])
        self.assertEqual(summary(blocks, 0), {
            "blocks": 2, "in_stock": 1, "out_of_stock": 1,
            "needs_confirmation": 0, "preview": [],
        })
        self.assertEqual(path.read_bytes(), original)

    def test_invalid_last_cell_does_not_fall_back(self):
        blocks = preview_workbook(self.fixture([
            (6, "SYN-A", 100), (7, None, "pending"), (8, "SYN-B", None),
            (9, "SYN-C", 10), (10, None, "=L9-1"), (11, "SYN-D", -1),
        ]))
        self.assertEqual([b.issue for b in blocks],
                         ["invalid_stock", "missing_stock", "uncached_formula", "invalid_stock"])

    def test_reads_saved_formula_result_without_recalculating(self):
        original = self.fixture([(6, "SYN-A", 100), (7, None, "=L6-1")])
        cached = original.with_name("synthetic-cache.xlsx")
        with ZipFile(original) as source, ZipFile(cached, "w") as target:
            for member in source.namelist():
                content = source.read(member)
                if member == "xl/worksheets/sheet1.xml":
                    old = b"<f>L6-1</f><v></v>"
                    self.assertIn(old, content)
                    content = content.replace(old, b"<f>L6-1</f><v>37.8</v>")
                target.writestr(member, content)
        self.assertEqual(preview_workbook(cached)[0].quantity, Decimal("37.8"))

    def test_accepts_both_stock_header_spellings(self):
        for label in ("SỐ LƯỢNG THỨC TẾ", "SỐ LƯỢNG THỰC TẾ"):
            with self.subTest(label=label):
                path = self.fixture([(6, "SYN-A", "37,8")], header=label)
                self.assertEqual(preview_workbook(path)[0].quantity, Decimal("37.8"))

    def test_rejects_unexpected_layout(self):
        with self.assertRaisesRegex(InvalidWorkbook, "unexpected_stock_headers"):
            preview_workbook(self.fixture([(6, "SYN-A", 1)], header="Wrong column"))

    def test_cli_does_not_emit_source_cells(self):
        path = self.fixture([(6, "SYN-SECRET", None), (7, None, "bad marker")])
        script = Path(__file__).resolve().parents[1] / "scripts" / "preview_master_stock.py"
        result = subprocess.run([sys.executable, "-B", str(script), str(path), "--preview-rows", "1"],
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, 2)
        self.assertEqual(json.loads(result.stdout)["preview"], [
            {"start_row": 6, "stock_row": 7, "status": "needs_confirmation", "issue": "invalid_stock"},
        ])
        self.assertNotIn("SYN-SECRET", result.stdout + result.stderr)
        self.assertNotIn("bad marker", result.stdout + result.stderr)


if __name__ == "__main__":
    unittest.main()
