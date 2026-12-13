"""Inspect a DNG master workbook locally without importing or publishing it."""

import argparse
from collections import Counter
from contextlib import closing
from dataclasses import dataclass
from decimal import Decimal
import json
from pathlib import Path
import re
import sys
import unicodedata

from openpyxl import load_workbook
from openpyxl.utils.exceptions import InvalidFileException
from zipfile import BadZipFile


HEADER_ROW = 5
CODE_COLUMN = 2
STOCK_COLUMN = 12


class InvalidWorkbook(Exception):
    pass


@dataclass
class StockBlock:
    start_row: int
    source_code: str | None = None
    stock_row: int | None = None
    quantity: Decimal | None = None
    issue: str = "missing_stock"


def present(value):
    return value is not None and (not isinstance(value, str) or bool(value.strip()))


def header_key(value):
    return " ".join(unicodedata.normalize("NFC", str(value or "")).casefold().split())


def parse_quantity(cached, kind):
    if kind == "f" and cached is None:
        return None, "uncached_formula"
    if type(cached) in (int, float):
        quantity = Decimal(str(cached))
    elif isinstance(cached, str) and re.fullmatch(r"[0-9]+,[0-9]+", cached.strip()):
        quantity = Decimal(cached.strip().replace(",", "."))
    else:
        return None, "invalid_stock"
    if not quantity.is_finite() or quantity < 0:
        return None, "invalid_stock"
    return quantity, None


def preview_workbook(path):
    if Path(path).suffix.lower() != ".xlsx":
        raise InvalidWorkbook("expected_xlsx")
    return preview_xlsx(path)


def preview_xlsx(source):
    with (
        closing(load_workbook(source, read_only=True, keep_links=False)) as raw,
        closing(load_workbook(source, read_only=True, keep_links=False, data_only=True)) as cached,
    ):
        if not raw.worksheets:
            raise InvalidWorkbook("missing_worksheet")
        sheet = raw.worksheets[0]
        header = next(sheet.iter_rows(
            min_row=HEADER_ROW, max_row=HEADER_ROW, max_col=STOCK_COLUMN, values_only=True,
        ), ())
        if (len(header) < STOCK_COLUMN
                or header_key(header[CODE_COLUMN - 1]) != "mã kho"
                or header_key(header[STOCK_COLUMN - 1]) not in {
                    "số lượng thực tế", "số lượng thức tế",
                }):
            raise InvalidWorkbook("unexpected_stock_headers")
        rows = sheet.iter_rows(min_row=HEADER_ROW + 1, min_col=CODE_COLUMN, max_col=STOCK_COLUMN)
        values = cached.worksheets[0].iter_rows(
            min_row=HEADER_ROW + 1, min_col=STOCK_COLUMN, max_col=STOCK_COLUMN, values_only=True,
        )
        blocks = []
        for row_number, (cells, (saved,)) in enumerate(zip(rows, values, strict=True), HEADER_ROW + 1):
            if present(cells[0].value):
                blocks.append(StockBlock(row_number, str(cells[0].value)))
            stock = cells[-1]
            if blocks and present(stock.value):
                block = blocks[-1]
                block.stock_row = row_number
                block.quantity, block.issue = parse_quantity(saved, stock.data_type)
        if not blocks:
            raise InvalidWorkbook("missing_stock_blocks")
        return blocks


def summary(blocks, limit):
    totals = Counter()
    preview = []
    for block in blocks:
        status = ("needs_confirmation" if block.issue
                  else "in_stock" if block.quantity > 0 else "out_of_stock")
        totals[status] += 1
        if len(preview) < limit:
            preview.append({
                "start_row": block.start_row,
                "stock_row": block.stock_row,
                "status": status,
                "issue": block.issue,
            })
    return {
        "blocks": len(blocks),
        **{status: totals[status] for status in ("in_stock", "out_of_stock", "needs_confirmation")},
        "preview": preview,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("workbook")
    parser.add_argument("--preview-rows", type=int, default=0, choices=range(21))
    args = parser.parse_args()
    try:
        report = summary(preview_workbook(args.workbook), args.preview_rows)
    except InvalidWorkbook as exc:
        print(json.dumps({"error": str(exc)}))
        return 2
    except (OSError, ValueError, BadZipFile, InvalidFileException):
        print(json.dumps({"error": "unreadable_workbook"}))
        return 2
    print(json.dumps(report, ensure_ascii=False))
    return 2 if report["needs_confirmation"] else 0


if __name__ == "__main__":
    sys.exit(main())
