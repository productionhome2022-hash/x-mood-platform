import importlib.util
import json
import pathlib
import unittest

path = pathlib.Path(__file__).resolve().parents[1] / "scripts" / "verify-profile-widget-events.py"
spec = importlib.util.spec_from_file_location("verify_profile_widget_events", path)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

def events(suite="profile"):
    rows = [{"type":"testStart","test":{"id":0,"name":"loading test/widgets/profile_member_block_controls_test.dart"}},
            {"type":"testDone","testID":0,"result":"success","skipped":False,"hidden":True}]
    for i,name in enumerate(sorted(module.EXPECTED if suite=="profile" else module.EXPECTED_STORE),1):
        rows += [{"type":"testStart","test":{"id":i,"name":name}},
                 {"type":"testDone","testID":i,"result":"success","skipped":False,"hidden":False}]
    return rows+[{"type":"done","success":True}]

def encode(rows):
    return "\n".join(map(json.dumps,rows))

class WidgetEvents(unittest.TestCase):
    def test_exact_inventory_counts_only_real_tests(self):
        outcome=module.verify(encode(events()))
        self.assertEqual(outcome["testCount"],8)
        self.assertFalse(outcome["releaseAuthorized"])
        self.assertEqual(outcome["actualProvider"],"NOT_RUN")
    def test_skip_missing_failed_extra_or_duplicate_rejected(self):
        for mutation in ["skipped","missing","failed","extra","duplicate","no-terminal","terminal-fail","hidden","late-error","retried"]:
            rows=events()
            if mutation=="skipped": rows[3]["skipped"]=True
            elif mutation=="missing": del rows[2:4]
            elif mutation=="failed": rows[3]["result"]="failure"
            elif mutation=="extra": rows.insert(-1,{"type":"testStart","test":{"id":99,"name":"unexpected"}})
            elif mutation=="duplicate": rows.insert(-1,dict(rows[3]))
            elif mutation=="no-terminal": rows.pop()
            elif mutation=="terminal-fail": rows[-1]["success"]=False
            elif mutation=="hidden": rows[3]["hidden"]=True
            elif mutation=="late-error": rows.insert(-1,{"type":"error","testID":1,"error":"late"})
            elif mutation=="retried": rows[3]["retried"]=True
            with self.subTest(mutation=mutation),self.assertRaises(ValueError):
                module.verify(encode(rows))
    def test_text_pass_marker_not_evidence(self):
        with self.assertRaises(ValueError): module.verify("PASS\n8 tests passed")

    def test_store_exact_inventory_and_distinct_status(self):
        outcome=module.verify(encode(events("store")), "store")
        self.assertEqual(outcome["status"],"STORE_WIDGET_TEST_EVENTS_PASS_ONLY")
        self.assertEqual(outcome["testCount"],6)
        self.assertFalse(outcome["releaseAuthorized"])
        self.assertEqual(outcome["actualDeviceAcceptance"],"NOT_RUN")
        with self.assertRaises(ValueError): module.verify(encode(events("profile")),"store")
        with self.assertRaises(ValueError): module.verify(encode(events("store")),"profile")
        with self.assertRaises(ValueError): module.verify(encode(events("store")),"../arbitrary")
    def test_store_skipped_or_mixed_events_rejected(self):
        rows=events("store")
        rows[3]["skipped"]=True
        with self.assertRaises(ValueError): module.verify(encode(rows),"store")
        rows=events("store")
        rows[2]["test"]["name"]=next(iter(module.EXPECTED))
        with self.assertRaises(ValueError): module.verify(encode(rows),"store")
