#!/usr/bin/env python3
"""
Sportykit contributions console.

The Contribute button in the app takes a member's SCR code and puts a line in
the contributors ledger. This is the console side of that: it lists what is
waiting, and records the staff decision.

    BASE_URL=https://sportykit.vercel.app ADMIN_API_TOKEN=... python3 tools/contributions.py list
    python3 tools/contributions.py yes SCR-H28W4Q
    python3 tools/contributions.py no SCR-H28W4Q
    python3 tools/contributions.py undo SCR-H28W4Q

Decisions are what the app reads on the contributor's next visit: `yes` shows the
thank-you once, `no` means "not a contributor" and closes the request, `undo`
takes back a mistaken `yes` without pretending it never happened.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.error
import urllib.request
from datetime import datetime, timezone

DECISIONS = {"yes": "confirm", "no": "reject", "undo": "undo"}


def request(method: str, url: str, token: str, payload: dict | None = None) -> dict:
    data = json.dumps(payload).encode() if payload is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("Authorization", f"Bearer {token}")
    if data:
        req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req, timeout=30) as res:
            return json.load(res)
    except urllib.error.HTTPError as e:
        detail = e.read().decode(errors="replace")[:200]
        sys.exit(f"HTTP {e.code} from {url}: {detail or e.reason}")
    except urllib.error.URLError as e:
        sys.exit(f"Could not reach {url}: {e.reason}")


def when(value: str | None) -> str:
    if not value:
        return "—"
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00")).astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M")
    except ValueError:
        return value


def fetch_rows(base: str, token: str) -> list[dict]:
    payload = request("GET", f"{base}/api/admin/contributions", token)
    return payload.get("contributions") or payload.get("items") or []


def cmd_list(base: str, token: str, status: str | None) -> int:
    rows = fetch_rows(base, token)
    if status:
        rows = [r for r in rows if r.get("status") == status]
    if not rows:
        print("Nothing to review.")
        return 0

    print("=" * 78)
    print(f"Sportykit contributions · {len(rows)} row(s)" + (f" · status={status}" if status else ""))
    print("=" * 78)
    for row in rows:
        print(
            f"  {row.get('scrCode', '—'):<11} {row.get('status', '?'):<10} "
            f"{when(row.get('declaredAt')):<17} "
            f"name={row.get('fullName') or '—'}  email={row.get('email') or '—'}"
        )
    pending = [r for r in rows if r.get("status") == "pending"]
    print(f"\n{len(pending)} waiting for a decision.")
    return 0


def cmd_decide(base: str, token: str, code: str, decision: str) -> int:
    # Codes are what staff read on a payment description, so codes are the
    # argument. The API speaks ids, so resolve the code against the ledger first.
    rows = fetch_rows(base, token)
    match = next((r for r in rows if str(r.get("scrCode", "")).upper() == code), None)
    if not match:
        sys.exit(f"No contribution declared with code {code}.")
    payload = request("POST", f"{base}/api/admin/contributions", token, {"id": match.get("id"), "decision": decision})
    if payload.get("status") not in (None, "ok"):
        sys.exit(f"Refused: {payload.get('message') or payload}")
    updated = next((r for r in payload.get("contributions", []) if r.get("id") == match.get("id")), {})
    print(
        f"{code} → {updated.get('status', decision)} "
        f"(name={updated.get('fullName') or match.get('fullName') or '—'}, "
        f"thanked={bool(updated.get('thanksSeen'))})"
    )
    if decision == "confirm":
        print("They will see the thank-you once, the next time they open Sportykit.")
    return 0


def main() -> int:
    ap = argparse.ArgumentParser(description="Review Sportykit contributor SCR codes.")
    ap.add_argument("action", choices=["list", "yes", "no", "undo"])
    ap.add_argument("code", nargs="?", help="SCR code (required for yes/no/undo)")
    ap.add_argument("--base-url", default=os.environ.get("BASE_URL", "https://sportykit.vercel.app"))
    ap.add_argument("--token", default=os.environ.get("ADMIN_API_TOKEN", ""))
    ap.add_argument("--status", choices=["pending", "confirmed", "rejected"], help="filter for list")
    args = ap.parse_args()

    if not args.token:
        sys.exit("ADMIN_API_TOKEN is not set (or pass --token).")
    if args.action != "list" and not args.code:
        sys.exit(f"{args.action} needs an SCR code, e.g. {args.action} SCR-H28W4Q")

    base = args.base_url.rstrip("/")
    if args.action == "list":
        return cmd_list(base, args.token, args.status)
    return cmd_decide(base, args.token, args.code.strip().upper(), DECISIONS[args.action])


if __name__ == "__main__":
    raise SystemExit(main())
