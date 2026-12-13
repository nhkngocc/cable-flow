#!/usr/bin/env python3
"""Profile CableFlow inventory locally. Export only fixed labels and screened counts."""

import argparse
from collections import Counter
import csv
import json
from pathlib import Path
import re
import sys


COLUMNS = {
    "ma_cap": {"type": "text", "unit": None},
    "so_loi": {"type": "integer", "unit": "lõi"},
    "tiet_dien": {"type": "decimal", "unit": "mm²"},
    "ton_kho_m": {"type": "decimal", "unit": "m"},
}
NUMERIC_LIMITS = {"so_loi": (5, 0), "tiet_dien": (7, 3), "ton_kho_m": (11, 3)}
FORMATS = {
    "ma_cap": ("lowercase", "internal_whitespace", "non_ascii"),
    "so_loi": ("invalid_number", "leading_zero", "leading_plus", "out_of_range"),
    "tiet_dien": (
        "invalid_number", "leading_zero", "leading_plus", "decimal_separator",
        "alternate_separator", "out_of_range", "excess_scale",
    ),
    "ton_kho_m": (
        "invalid_number", "leading_zero", "leading_plus", "decimal_separator",
        "alternate_separator", "out_of_range", "excess_scale", "zero",
    ),
}
MIN_OBSERVATIONS = 5


def screened_count(count, population):
    """Withhold small cells and their complements, including small populations."""
    if count >= MIN_OBSERVATIONS and population - count >= MIN_OBSERVATIONS:
        return count
    return None


def normalize_cell(name, raw, decimal_mark, counts):
    value = raw.strip()
    if value != raw:
        counts["outer_whitespace"] += 1
    if not value:
        counts["missing"] += 1
        return None

    if name == "ma_cap":
        counts["lowercase"] += value != value.upper()
        has_space = any(character.isspace() for character in value)
        counts["internal_whitespace"] += has_space
        counts["non_ascii"] += not value.isascii()
        return None if has_space else value.upper()

    pattern = r"([+-]?)([0-9]+)"
    if name != "so_loi":
        pattern += r"(?:" + re.escape(decimal_mark) + r"([0-9]+))?"
        counts["decimal_separator"] += decimal_mark in value
        alternate = "," if decimal_mark == "." else "."
        counts["alternate_separator"] += alternate in value
    match = re.fullmatch(pattern, value)
    if not match:
        counts["invalid_number"] += 1
        return None

    sign, whole = match.group(1, 2)
    fraction = (match.group(3) or "") if name != "so_loi" else ""
    counts["leading_zero"] += len(whole) > 1 and whole.startswith("0")
    counts["leading_plus"] += sign == "+"
    whole = whole.lstrip("0") or "0"
    is_zero = whole == "0" and not fraction.rstrip("0")
    integer_limit, scale_limit = NUMERIC_LIMITS[name]
    out_of_range = (
        (sign == "-" and not is_zero)
        or (is_zero and name != "ton_kho_m")
        or len(whole) > integer_limit
        or (name == "so_loi" and len(whole) == 5 and whole > "32767")
    )
    excess_scale = len(fraction) > scale_limit
    counts["out_of_range"] += out_of_range
    counts["excess_scale"] += excess_scale
    counts["zero"] += is_zero
    if out_of_range or excess_scale:
        return None

    return whole, fraction.rstrip("0")


def profile(stream, delimiter, decimal_mark):
    reader = csv.reader(stream, delimiter=delimiter, strict=True)
    header = next(reader, [])
    normalized = [column.strip().lower() for column in header]
    known = [column for column in normalized if column in COLUMNS]
    complete = len(normalized) == len(COLUMNS) and set(known) == set(COLUMNS)
    result = {
        "header": {
            "recognized_columns": list(dict.fromkeys(known)),
            "missing_expected_columns": [name for name in COLUMNS if name not in known],
            "has_unrecognized_column": len(known) != len(normalized),
            "has_duplicate_column": len(normalized) != len(set(normalized)),
            "has_outer_whitespace": any(column != column.strip() for column in header),
            "matches_expected_order": normalized == list(COLUMNS),
            "compatible": complete,
        },
        "expected_columns": COLUMNS,
        "minimum_observations": MIN_OBSERVATIONS,
        "statistics": None,
    }
    if not complete:
        return result

    metrics = {name: Counter() for name in COLUMNS}
    raw_keys = Counter()
    normalized_keys = Counter()
    raw_forms_per_key = {}
    total = valid_width = 0
    key_names = ("ma_cap", "so_loi", "tiet_dien")
    for row in reader:
        total += 1
        if len(row) != len(normalized):
            continue
        valid_width += 1
        cells = dict(zip(normalized, row))
        values = {
            name: normalize_cell(name, cells[name], decimal_mark, metrics[name])
            for name in COLUMNS
        }
        key = tuple(values[name] for name in key_names)
        if None not in key:
            raw_key = tuple(cells[name] for name in key_names)
            raw_keys[raw_key] += 1
            normalized_keys[key] += 1
            raw_forms_per_key.setdefault(key, set()).add(raw_key)

    result["statistics"] = {
        "rows_with_wrong_column_count": screened_count(total - valid_width, total),
        "columns": {
            name: {
                label: screened_count(metrics[name][label], valid_width)
                for label in ("missing", "outer_whitespace", *FORMATS[name])
            }
            for name in COLUMNS
        },
        "duplicate_key_groups": {
            "exact": screened_count(
                sum(count > 1 for count in raw_keys.values()), len(raw_keys)
            ),
            "normalized": screened_count(
                sum(count > 1 for count in normalized_keys.values()), len(normalized_keys)
            ),
            "distinct_raw_forms_with_same_normalized_key": screened_count(
                sum(len(forms) > 1 for forms in raw_forms_per_key.values()),
                len(normalized_keys),
            ),
        },
    }
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="local inventory CSV")
    parser.add_argument("--output", required=True, type=Path, help="new local JSON file")
    parser.add_argument("--encoding", choices=("utf-8-sig", "cp1258"), default="utf-8-sig")
    parser.add_argument("--delimiter", choices=("comma", "semicolon", "tab"), default="comma")
    parser.add_argument("--decimal", choices=("dot", "comma"), default="dot")
    args = parser.parse_args()
    delimiters = {"comma": ",", "semicolon": ";", "tab": "\t"}
    decimals = {"dot": ".", "comma": ","}

    try:
        with args.source.open(encoding=args.encoding, newline="") as source:
            result = profile(source, delimiters[args.delimiter], decimals[args.decimal])
    except (OSError, UnicodeError, csv.Error):
        print("Không thể đọc CSV với cấu hình đã chọn.", file=sys.stderr)
        return 1

    result["input_settings"] = {
        "encoding": args.encoding, "delimiter": args.delimiter, "decimal": args.decimal,
    }
    try:
        with args.output.open("x", encoding="utf-8") as output:
            json.dump(result, output, ensure_ascii=False, indent=2)
            output.write("\n")
    except OSError:
        print("Không thể tạo tệp JSON mới tại đích.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
