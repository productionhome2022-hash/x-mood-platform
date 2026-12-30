#!/usr/bin/env python3
"""Check exact, non-skipped Flutter machine events; never a release receipt."""
import json
import sys
from pathlib import Path

EXPECTED = {
    "unknown and failed block status never invents unblocked; retry succeeds",
    "confirmed block and unblock use one matching target; chat disabled until confirmation",
    "ambiguous block submission fails closed until a verified re-read",
    "late response for previous profile never changes new profile block state",
    "message tap rechecks status and retains existing route only when still clear",
    "session invalidated during confirmation never calls update adapter",
    "profile controls remain reachable at 320.0",
    "profile controls remain reachable at 768.0",
}

EXPECTED_STORE = {
    "saved confirmation restores original request and rejects another UID",
    "exact server receipt, price, version, account, balance and replay metadata required",
    "unpublished, unfulfilled, invalid and fractional catalog terms fail closed",
    "journal unavailable only offers verified reload, no retry purchase",
    "pending purchase recovery remains single and reachable at 320.0",
    "pending purchase recovery remains single and reachable at 768.0",
}

EXPECTED_ADVERTISING = {
    "concurrent entry points cannot edit or duplicate a pending request",
    "invalid acknowledgement stays pending and replay rejection cannot clear it",
    "known first validation failure unlocks the form only before replay",
    "logout and same UID re-entry invalidate previous in-flight attempt",
    "actual intake screen hides form while pending and shows only verified receipt",
}

EXPECTED_INBOX = {
    "private projection rejects malformed, duplicate, self, and invalid timestamp rows",
    "fresh eligibility loss never opens a stale private conversation",
    "rapid taps open once with fresh peer and refresh the same inbox on return",
    "logout and same UID re-entry invalidate late previews and pending navigation",
    "malformed response is an error not a fabricated empty inbox; retry recovers at mobile width",
}

EXPECTED_ROOM = {
    "strict member and discoverable projection cannot invent roles or private access",
    "malformed join receipt or absent membership never opens a room",
    "fresh role revocation blocks moderator navigation and stale session blocks late join",
    "actual room entry controls share a single lock and open only freshly joined roles at mobile width",
}

EXPECTED_SAFETY = {
    "exact server case ID hash and validation match canonical report contract",
    "concurrent report entry shares immutable original key and mismatched receipt cannot succeed",
    "known first input rejection unlocks only an uncommitted attempt",
    "logout and same UID re-entry invalidate previous report and late response",
    "actual report form shows unconfirmed same-target retry until exact acknowledgement",
    "same UID relogin clears stale report form and ignores late acknowledgement",
}

def verify(data, suite="profile"):
    if suite == "profile":
        expected, prefix = EXPECTED, "PROFILE_WIDGET"
    elif suite == "store":
        expected, prefix = EXPECTED_STORE, "STORE_WIDGET"
    elif suite == "advertising":
        expected, prefix = EXPECTED_ADVERTISING, "ADVERTISING_WIDGET"
    elif suite == "inbox":
        expected, prefix = EXPECTED_INBOX, "INBOX_WIDGET"
    elif suite == "room":
        expected, prefix = EXPECTED_ROOM, "ROOM_WIDGET"
    elif suite == "safety":
        expected, prefix = EXPECTED_SAFETY, "SAFETY_WIDGET"
    else:
        raise ValueError("unreviewed widget suite")
    starts, finishes, done = {}, {}, []
    for line in data.splitlines():
        try:
            event = json.loads(line)
        except json.JSONDecodeError:
            # Flutter tool diagnostics are not proof, regardless of text.
            continue
        if not isinstance(event, dict):
            continue
        t = event.get("type")
        if done or t == "error":
            raise ValueError("late event or reported test error")
        if t == "testStart":
            record = event.get("test")
            if not isinstance(record, dict) or type(record.get("id")) is not int or record["id"] in starts:
                raise ValueError("invalid or duplicate testStart")
            starts[record["id"]] = record
        elif t == "testDone":
            i = event.get("testID")
            if type(i) is not int or i in finishes:
                raise ValueError("invalid or duplicate testDone")
            finishes[i] = event
        elif t == "done":
            done.append(event)
    if len(done) != 1 or done[0].get("success") is not True:
        raise ValueError("missing successful terminal event")
    if set(starts) != set(finishes):
        raise ValueError("incomplete test event set")
    passed = []
    for i, record in starts.items():
        result = finishes[i]
        if result.get("result") != "success" or result.get("skipped") is not False or result.get("retried") is True:
            raise ValueError("failed or skipped test including suite load")
        if result.get("hidden") is True:
            # Dart test machine protocol emits a hidden synthetic suite-load
            # test. Do not count it as a tested widget or accept hidden real tests.
            if not str(record.get("name", "")).startswith("loading "):
                raise ValueError("unexpected hidden test")
            if suite == "advertising" and record.get("name") not in {
                "loading test/widgets/advertising_intake_submission_test.dart",
                "loading /work/test/widgets/advertising_intake_submission_test.dart",
            }:
                raise ValueError("unexpected advertising suite loader")
            if suite == "inbox" and record.get("name") not in {
                "loading test/widgets/private_inbox_session_test.dart",
                "loading /work/test/widgets/private_inbox_session_test.dart",
            }:
                raise ValueError("unexpected inbox suite loader")
            if suite == "room" and record.get("name") not in {
                "loading test/widgets/room_entry_actions_test.dart",
                "loading /work/test/widgets/room_entry_actions_test.dart",
            }:
                raise ValueError("unexpected room suite loader")
            if suite == "safety" and record.get("name") not in {
                "loading test/widgets/safety_report_submission_test.dart",
                "loading /work/test/widgets/safety_report_submission_test.dart",
            }:
                raise ValueError("unexpected safety suite loader")
            continue
        if result.get("hidden") is not False or record.get("name") not in expected:
            raise ValueError("unexpected test")
        passed.append(record["name"])
    if len(passed) != len(expected) or set(passed) != expected:
        raise ValueError("reviewed widget test inventory mismatch")
    return {"status": prefix + "_TEST_EVENTS_PASS_ONLY", "testCount": len(passed),
            "passedTests": sorted(passed), "releaseAuthorized": False,
            "actualEmulator": "NOT_RUN", "actualProvider": "NOT_RUN",
            "actualDeviceAcceptance": "NOT_RUN"}

if __name__ == "__main__":
    if len(sys.argv) not in (2, 3):
        raise SystemExit("usage: verify-profile-widget-events.py EVENTS.jsonl [profile|store|advertising|inbox|room|safety]")
    print(json.dumps(verify(Path(sys.argv[1]).read_text(), sys.argv[2] if len(sys.argv)==3 else "profile"), indent=2))
