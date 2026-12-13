#!/usr/bin/env python3
"""Profile an approved inventory CSV locally and write a restricted JSON report."""

import argparse
from collections import Counter
import csv
import json
import os
import re
from pathlib import Path
import sys
import unicodedata

FIELDS = ("product_code", "product_name", "stock_quantity")
UNITS = {"mm2": "mm2", "m": "m", "cm": "cm", "mm": "mm", "km": "km"}
NUMBER = re.compile(r"([+-]?[0-9]+(?:[.,][0-9]+)?)\s*([a-z][a-z0-9]*)?")
METRICS = {
    "types": ("integer", "decimal", "numeric_with_unit", "text"),
    "units": ("mm2", "m", "cm", "mm", "km", "other_suffix", "unspecified"),
    "formats": ("outer_whitespace", "leading_zero", "decimal_point",
                "decimal_comma", "possible_grouping", "explicit_sign", "multiline"),
}
EXAMPLES = [
    {"scenario": "invented_zero", "product_code": "SYN-A",
     "product_name": "Sản phẩm giả lập A", "stock_quantity": "0"},
    {"scenario": "invented_repeated_code", "product_code": "SYN-A",
     "product_name": "Sản phẩm giả lập A", "stock_quantity": "25"},
    {"scenario": "invented_missing_quantity", "product_code": "SYN-B",
     "product_name": "Sản phẩm giả lập B", "stock_quantity": ""},
]


class InvalidInventory(Exception):
    pass


def normalize(value):
    return unicodedata.normalize("NFKC", value).strip().casefold()


def band(count):
    if count < 5:
        return "0-4"
    lower = 5
    upper = 10
    while count >= upper:
        lower = upper
        upper *= 2
    return f"{lower}-{upper - 1}"


def inspect_cell(counts, raw):
    value = normalize(raw)
    if not value:
        counts["missing"] += 1
        return
    if raw != raw.strip():
        counts["outer_whitespace"] += 1
    if "\n" in raw or "\r" in raw:
        counts["multiline"] += 1
    match = NUMBER.fullmatch(value)
    if not match:
        counts["text"] += 1
        if re.fullmatch(r"[+-]?[0-9][0-9., ]+", value):
            counts["possible_grouping"] += 1
        return
    number, suffix = match.groups()
    unit = UNITS.get(suffix, "other_suffix") if suffix else "unspecified"
    counts[unit] += 1
    if suffix:
        counts["numeric_with_unit"] += 1
    elif "." in number or "," in number:
        counts["decimal"] += 1
    else:
        counts["integer"] += 1
    if number.startswith(("+", "-")):
        counts["explicit_sign"] += 1
    unsigned = number.lstrip("+-")
    if re.match(r"0[0-9]", unsigned):
        counts["leading_zero"] += 1
    if "." in number:
        counts["decimal_point"] += 1
    if "," in number:
        counts["decimal_comma"] += 1
    if re.fullmatch(r"[1-9][0-9]{0,2}[.,][0-9]{3}", unsigned):
        counts["possible_grouping"] += 1


def profile(source, delimiter, headers):
    reader = csv.reader(source, delimiter=delimiter, strict=True)
    header = next(reader, None)
    names = [normalize(name) for name in header or []]
    if not names or any(not name for name in names) or len(set(names)) != len(names):
        raise InvalidInventory
    labels = {normalize(header): field for header, field in zip(headers, FIELDS)}
    if len(labels) != len(FIELDS) or not labels.keys() <= set(names):
        raise InvalidInventory
    positions = {labels[name]: i for i, name in enumerate(names) if name in labels}
    known = {i: Counter() for i in positions.values()}
    counts = Counter()
    exact_rows = set()
    codes = set()
    code_index = positions["product_code"]
    for row in reader:
        counts["records"] += 1
        if len(row) != len(names):
            counts["wrong_width"] += 1
            continue
        record = tuple(row)
        if record in exact_rows:
            counts["exact_duplicate_excess"] += 1
        exact_rows.add(record)
        code = row[code_index]
        if code.strip():
            if code in codes:
                counts["exact_code_duplicate_excess"] += 1
            codes.add(code)
        for index, column in known.items():
            inspect_cell(column, row[index])

    columns = []
    for index, name in enumerate(names):
        entry = {"position": index + 1, "field": labels.get(name, "unknown")}
        if index in known and counts["records"] >= 10:
            metrics = known[index]
            entry["missing"] = band(metrics["missing"])
            for group, metric_labels in METRICS.items():
                entry[group] = {label: band(metrics[label]) for label in metric_labels}
        columns.append(entry)
    report = {"version": 2, "columns": columns, "record_band": band(counts["records"]),
              "synthetic_examples": EXAMPLES}
    if counts["records"] >= 10:
        report["record_metrics"] = {label: band(counts[label]) for label in (
            "wrong_width", "exact_duplicate_excess", "exact_code_duplicate_excess")}
    return report


def write_report(destination, report):
    content = json.dumps(report, ensure_ascii=True, sort_keys=True, indent=2) + "\n"
    fd = os.open(destination, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    try:
        with os.fdopen(fd, "w", encoding="ascii", newline="\n") as output:
            output.write(content)
    except BaseException:
        Path(destination).unlink()
        raise


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", required=True)
    parser.add_argument("--output", required=True, help="New JSON path outside the repository")
    parser.add_argument("--delimiter", choices=("comma", "semicolon", "tab"), default="comma")
    parser.add_argument("--encoding", choices=("utf-8-sig", "utf-16", "cp1258"), default="utf-8-sig")
    parser.add_argument("--headers", nargs=3, default=FIELDS,
                        metavar=("CODE", "NAME", "QUANTITY"),
                        help="Source header labels in canonical field order")
    args = parser.parse_args()
    repo = Path(__file__).resolve().parent.parent
    try:
        destination = Path(args.output)
        if repo in destination.resolve().parents or destination.resolve() == repo:
            print("Choose an output path outside the script's project folder.", file=sys.stderr)
            return 2
        delimiter = {"comma": ",", "semicolon": ";", "tab": "\t"}[args.delimiter]
        with open(args.input, encoding=args.encoding, newline="") as source:
            report = profile(source, delimiter, args.headers)
        write_report(destination, report)
    except (OSError, RuntimeError, ValueError, UnicodeError, csv.Error, InvalidInventory, OverflowError):
        print("Inventory profile failed. Check encoding, delimiter, headers, and output availability.",
              file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
