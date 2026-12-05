#!/usr/bin/env python3
"""
Sportykit bot audit.

Reads the authentication events the app recorded (script user agents, one IP
creating many accounts, repeated failed logins, Turnstile failures), groups the
people and addresses behind them, and exits non-zero when the movement is bad
enough that somebody should look now — so a cron job or a GitHub Action can turn
it into an alert.

    BASE_URL=https://sportykit.vercel.app \
    ADMIN_API_TOKEN=... \
    python3 tools/bot_audit.py --limit 500 --fail-score 2

There is no writing here: the app already blocked what it blocked. This script
only reads and reports, because a report you cannot argue with is worth more
than another automated decision.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.error
import urllib.request
from collections import Counter, defaultdict
from datetime import datetime, timezone


def fetch(base_url: str, token: str, limit: int) -> list[dict]:
    url = f"{base_url.rstrip('/')}/api/admin/bot-events?limit={limit}"
    req = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}"})
    try:
        with urllib.request.urlopen(req, timeout=30) as res:
            payload = json.load(res)
    except urllib.error.HTTPError as e:
        sys.exit(f"HTTP {e.code} from {url}: {e.reason}. Is ADMIN_API_TOKEN valid?")
    except urllib.error.URLError as e:
        sys.exit(f"Could not reach {url}: {e.reason}")
    if payload.get("status") != "ok":
        sys.exit(f"API said: {payload}")
    return payload.get("events", [])


def stamp(value: str | None) -> str:
    if not value:
        return "—"
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00")).astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M")
    except ValueError:
        return value


def main() -> int:
    ap = argparse.ArgumentParser(description="Audit Sportykit authentication events for bot movement.")
    ap.add_argument("--base-url", default=os.environ.get("BASE_URL", "https://sportykit.vercel.app"))
    ap.add_argument("--token", default=os.environ.get("ADMIN_API_TOKEN", ""))
    ap.add_argument("--limit", type=int, default=500)
    ap.add_argument("--fail-score", type=int, default=2, help="Blocked-auth count (per IP) that should page someone.")
    ap.add_argument("--json", action="store_true", help="Print raw JSON instead of the readable report.")
    args = ap.parse_args()

    if not args.token:
        sys.exit("ADMIN_API_TOKEN is not set (or pass --token).")

    events = fetch(args.base_url, args.token, args.limit)
    if args.json:
        print(json.dumps(events, indent=2))
        return 0

    if not events:
        print("No authentication events recorded. Nothing to audit.")
        return 0

    blocked = [e for e in events if e.get("blocked")]
    by_ip: dict[str, list[dict]] = defaultdict(list)
    by_email: dict[str, list[dict]] = defaultdict(list)
    reasons = Counter()
    actions = Counter()

    for e in events:
        if e.get("ip"):
            by_ip[e["ip"]].append(e)
        if e.get("email"):
            by_email[e["email"]].append(e)
        actions[e.get("action", "?")] += 1
        for reason in (e.get("reasons") or "").split(","):
            if reason.strip():
                reasons[reason.strip()] += 1

    print("=" * 74)
    print(f"Sportykit bot audit · {args.base_url}")
    print(f"{len(events)} events · {len(blocked)} blocked · window ends {stamp(events[0].get('at'))}")
    print("=" * 74)

    print("\nAttempts by action")
    for action, count in actions.most_common():
        print(f"  {action:<10} {count}")

    print("\nWhy things were flagged")
    if not reasons:
        print("  nothing flagged")
    for reason, count in reasons.most_common(12):
        print(f"  {count:>4}  {reason}")

    print("\nAddresses with the most blocked attempts")
    ranked = sorted(by_ip.items(), key=lambda kv: sum(1 for e in kv[1] if e.get("blocked")), reverse=True)
    noisy = 0
    for ip, rows in ranked[:10]:
        hits = sum(1 for r in rows if r.get("blocked"))
        if hits == 0:
            continue
        countries = {r.get("country") or "?" for r in rows}
        agents = {(r.get("userAgent") or "?")[:48] for r in rows}
        print(f"  {ip:<16} blocked {hits:>3} / {len(rows):>3}   country {'/'.join(sorted(countries))}")
        for agent in list(agents)[:2]:
            print(f"       ua: {agent}")
        if hits >= args.fail_score:
            noisy += 1

    print("\nEmails that saw challenges (possible password spraying)")
    sprayed = [(email, rows) for email, rows in by_email.items() if any(r.get("blocked") for r in rows)]
    if not sprayed:
        print("  none")
    for email, rows in sprayed[:10]:
        print(f"  {email:<34} blocked {sum(1 for r in rows if r.get('blocked'))} / {len(rows)}  last {stamp(rows[0].get('at'))}")

    print("\nMost recent blocked attempts")
    for e in blocked[:8]:
        print(f"  {stamp(e.get('at'))}  {e.get('action'):<7} score {e.get('score'):>3}  {e.get('ip') or '—':<15} {e.get('reasons') or ''}")

    if noisy:
        print(f"\nRESULT: {noisy} address(es) at or above the alert threshold ({args.fail_score}). Someone should look.")
        return 1
    print("\nRESULT: nothing above the alert threshold.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
