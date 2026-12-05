"""Summarize one downloaded Apple Summary Sales Report locally."""
import argparse
import csv
from datetime import datetime
from decimal import Decimal, InvalidOperation
import gzip
import json
from pathlib import Path

PACKS = {str(coins): f"mushiverse.coins.{coins}" for coins in (100, 300, 500, 1200, 2500, 5500, 12000)}
REQUIRED = {"SKU", "Parent Identifier", "Units", "Developer Proceeds", "Customer Price",
            "Country Code", "Currency of Proceeds", "Customer Currency", "Begin Date", "End Date"}


def summarize(source, parent):
    rows = csv.DictReader(source, delimiter="\t")
    if not rows.fieldnames or not REQUIRED <= set(rows.fieldnames) or len(rows.fieldnames) != len(set(rows.fieldnames)):
        raise ValueError("Apple Summary Sales Report header does not match")
    output = {}
    report_period = None
    for row in rows:
        if row.get("Country Code") != "JP" or row.get("Parent Identifier") != parent or row.get("SKU") not in PACKS.values():
            continue
        if None in row or any(row[column] is None for column in REQUIRED):
            raise ValueError(f"Incomplete Apple report row {rows.line_num}")
        if row["Customer Currency"] != "JPY" or row["Currency of Proceeds"] != "JPY":
            raise ValueError(f"Expected JPY currencies on row {rows.line_num}")
        try:
            period = tuple(datetime.strptime(row[key], "%m/%d/%Y").date().isoformat() for key in ("Begin Date", "End Date"))
            units = int(row["Units"])
            customer = Decimal(row["Customer Price"])
            proceeds = Decimal(row["Developer Proceeds"])
        except (ValueError, InvalidOperation) as error:
            raise ValueError(f"Invalid numbers or dates on row {rows.line_num}") from error
        if period[0] > period[1] or (report_period and report_period != period):
            raise ValueError("Mixed report periods; summarize each non-overlapping export separately")
        if not customer.is_finite() or not proceeds.is_finite() or proceeds < 0 or (units > 0 and customer < 0) or (units < 0 and customer > 0):
            raise ValueError(f"Unexpected amount signs on row {rows.line_num}")
        report_period = period
        pack = output.setdefault(row["SKU"], {
            "paid_units": 0, "refunded_units": 0, "customer_amount_net_jpy": Decimal(0),
            "developer_proceeds_net_jpy": Decimal(0)
        })
        pack["paid_units"] += max(units, 0)
        pack["refunded_units"] += max(-units, 0)
        pack["customer_amount_net_jpy"] += units * abs(customer)
        pack["developer_proceeds_net_jpy"] += units * proceeds
    # Missing matching rows mean this file contains no usable evidence for the
    # selected app and packs. Do not produce a fabricated zero-sales report.
    return {"period": report_period, "country": "JP", "packs": output}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("report", type=Path, help="The original App Store Connect export, .tsv or .gz")
    parser.add_argument("--parent", required=True, help="The existing app SKU (not the bundle ID)")
    args = parser.parse_args()
    opener = gzip.open if args.report.suffix == ".gz" else open
    try:
        with opener(args.report, "rt", encoding="utf-8-sig", newline="") as source:
            result = summarize(source, args.parent)
    except (OSError, ValueError, csv.Error) as error:
        parser.exit(1, f"Report rejected: {error}\n")
    print(json.dumps(result, default=str, indent=2))


if __name__ == "__main__":
    main()
