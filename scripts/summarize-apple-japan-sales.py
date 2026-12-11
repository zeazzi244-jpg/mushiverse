"""Summarize one downloaded Apple Summary Sales Report locally."""
import argparse
import csv
from datetime import datetime
from decimal import Decimal, InvalidOperation
import gzip
import json
import re
from pathlib import Path

PACKS = {str(coins): f"mushiverse.coins.{coins}" for coins in (100, 300, 500, 1200, 2500, 5500, 12000)}
REQUIRED = {"SKU", "Parent Identifier", "Units", "Developer Proceeds", "Customer Price",
            "Country Code", "Currency of Proceeds", "Customer Currency", "Begin Date", "End Date"}


def totals_by_currency(output, amount_field, currency_index):
    totals = {}
    for key, amounts in output.items():
        currency = key[currency_index]
        totals[currency] = totals.get(currency, Decimal(0)) + amounts[amount_field]
    return dict(sorted(totals.items()))


def summarize(source, parent, worldwide=False):
    rows = csv.DictReader(source, delimiter="\t")
    if not rows.fieldnames or not REQUIRED <= set(rows.fieldnames) or len(rows.fieldnames) != len(set(rows.fieldnames)):
        raise ValueError("Apple Summary Sales Report header does not match")
    output = {}
    alerts = set()
    report_period = None
    for row in rows:
        if row.get("Parent Identifier") != parent or row.get("SKU") not in PACKS.values():
            continue
        country = row.get("Country Code")
        if not worldwide and country != "JP":
            continue
        if None in row or any(row[column] is None for column in REQUIRED):
            raise ValueError(f"Incomplete Apple report row {rows.line_num}")
        customer_currency, proceeds_currency = row["Customer Currency"], row["Currency of Proceeds"]
        if not re.fullmatch(r"[A-Z]{2}", country or "") or not all(
            re.fullmatch(r"[A-Z]{3}", code) for code in (customer_currency, proceeds_currency)
        ):
            raise ValueError(f"Invalid storefront or currency on row {rows.line_num}")
        if not worldwide and (customer_currency != "JPY" or proceeds_currency != "JPY"):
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
        if worldwide and units > 0:
            if customer == 0:
                alerts.add((country, row["SKU"], "zero_customer_price"))
            if country == "JP" and customer_currency != "JPY":
                alerts.add((country, row["SKU"], "unexpected_japan_currency"))
        report_period = period
        key = (country, row["SKU"], customer_currency, proceeds_currency)
        pack = output.setdefault(key, {
            "paid_units": 0, "refunded_units": 0, "customer_amount_net": Decimal(0),
            "developer_proceeds_net": Decimal(0)
        })
        pack["paid_units"] += max(units, 0)
        pack["refunded_units"] += max(-units, 0)
        pack["customer_amount_net"] += units * abs(customer)
        pack["developer_proceeds_net"] += units * proceeds
    # Missing matching rows mean this file contains no usable evidence for the
    # selected app and packs. Do not produce a fabricated zero-sales report.
    if worldwide:
        countries = {}
        for key, amounts in output.items():
            countries.setdefault(key[0], {})[key] = amounts
        summaries = []
        for country, packs in sorted(countries.items()):
            summaries.append({
                "country": country,
                "paid_units": sum(pack["paid_units"] for pack in packs.values()),
                "refunded_units": sum(pack["refunded_units"] for pack in packs.values()),
                "customer_net_by_currency": totals_by_currency(packs, "customer_amount_net", 2),
                "proceeds_net_by_currency": totals_by_currency(packs, "developer_proceeds_net", 3),
            })
        return {"period": report_period, "has_matching_rows": bool(output), "countries": summaries,
                "customer_net_by_currency": totals_by_currency(output, "customer_amount_net", 2),
                "proceeds_net_by_currency": totals_by_currency(output, "developer_proceeds_net", 3),
                "alerts": [{"country": country, "sku": sku, "reason": reason}
                           for country, sku, reason in sorted(alerts)], "groups": [
            {"country": country, "sku": sku, "customer_currency": customer_ccy,
             "proceeds_currency": proceeds_ccy, **amounts}
            for (country, sku, customer_ccy, proceeds_ccy), amounts in sorted(output.items())
        ]}
    packs = {sku: {"paid_units": values["paid_units"], "refunded_units": values["refunded_units"],
                   "customer_amount_net_jpy": values["customer_amount_net"],
                   "developer_proceeds_net_jpy": values["developer_proceeds_net"]}
             for (_, sku, _, _), values in output.items()}
    return {"period": report_period, "country": "JP", "packs": packs}


CONTENT_IDS = dict(zip(
    ("6837059684", "6837903968", "6837903861", "6837903863", "6837903865", "6837904040", "6837903749"),
    PACKS.values(), strict=True
))


def paying_users(source):
    """Keep Apple Analytics counts separate across overlapping cohorts."""
    rows = csv.DictReader(source, delimiter="\t")
    fields = {"Date", "App Apple Identifier", "Content Apple Identifier", "Territory", "Paying Users"}
    if not rows.fieldnames or not fields <= set(rows.fieldnames) or len(set(rows.fieldnames)) != len(rows.fieldnames):
        raise ValueError("Expected an Apple App Store Purchases report")
    output = []
    for row in rows:
        if row["App Apple Identifier"] != "6826061606":
            continue
        sku = CONTENT_IDS.get(row["Content Apple Identifier"])
        if not sku:
            continue
        if None in row or any(row[field] is None for field in fields):
            raise ValueError(f"Incomplete Analytics row {rows.line_num}")
        count = row["Paying Users"].strip()
        if (count and not re.fullmatch(r"[0-9]+", count)) or not row["Territory"].strip() or not row["Date"]:
            raise ValueError(f"Invalid Analytics row {rows.line_num}")
        output.append({"row": rows.line_num, "date": row["Date"], "territory": row["Territory"],
                       "sku": sku, "paying_users": int(count) if count else None})
    # Apple may include a buyer in several rows. Only a lower bound is
    # available for a territory unless a deduplicated report is supplied.
    minimum = {}
    for cohort in output:
        territory = cohort["territory"]
        minimum.setdefault(territory, None)
        if cohort["paying_users"] is not None:
            minimum[territory] = max(minimum[territory] or 0, cohort["paying_users"])
    return {"counts_are_additive": False, "cohorts": output,
            "minimum_paying_users_by_territory": minimum}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("report", type=Path, help="The original App Store Connect export, .tsv or .gz")
    parser.add_argument("--paying-users", action="store_true", help="Read one Apple Analytics Purchases report without summing overlapping users")
    parser.add_argument("--parent", help="The existing app SKU (not the bundle ID)")
    parser.add_argument("--worldwide", action="store_true",
                        help="Group every storefront by SKU, customer currency and proceeds currency")
    args = parser.parse_args()
    if args.paying_users and (args.parent or args.worldwide):
        parser.error("Use --paying-users alone for an Analytics export")
    if not args.paying_users and not args.parent:
        parser.error("Sales exports require --parent")
    opener = gzip.open if args.report.suffix == ".gz" else open
    try:
        with opener(args.report, "rt", encoding="utf-8-sig", newline="") as source:
            result = paying_users(source) if args.paying_users else summarize(source, args.parent, args.worldwide)
    except (OSError, ValueError, csv.Error) as error:
        parser.exit(1, f"Report rejected: {error}\n")
    print(json.dumps(result, default=str, indent=2))


if __name__ == "__main__":
    main()
