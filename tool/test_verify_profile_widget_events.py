import importlib.util
import json
import pathlib
import unittest

path = pathlib.Path(__file__).resolve().parents[1] / "scripts" / "verify-profile-widget-events.py"
spec = importlib.util.spec_from_file_location("verify_profile_widget_events", path)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

def events(suite="profile"):
    filename = {"profile":"profile_member_block_controls_test.dart","store":"store_purchase_recovery_notice_test.dart","advertising":"advertising_intake_submission_test.dart","inbox":"private_inbox_session_test.dart","room":"room_entry_actions_test.dart","safety":"safety_report_submission_test.dart","direct_chat":"direct_chat_block_state_test.dart","incoming_call":"incoming_call_route_guard_test.dart","support_entry":"support_desk_unavailable_entry_test.dart","notification_ui":"member_notification_view_test.dart","discovery_ui":"member_discovery_view_test.dart","room_renewal":"room_renewal_offer_test.dart"}[suite]
    rows = [{"type":"testStart","test":{"id":0,"name":"loading test/widgets/"+filename}},
            {"type":"testDone","testID":0,"result":"success","skipped":False,"hidden":True}]
    for i,name in enumerate(sorted({"profile":module.EXPECTED,"store":module.EXPECTED_STORE,"advertising":module.EXPECTED_ADVERTISING,"inbox":module.EXPECTED_INBOX,"room":module.EXPECTED_ROOM,"safety":module.EXPECTED_SAFETY,"direct_chat":module.EXPECTED_DIRECT_CHAT,"incoming_call":module.EXPECTED_INCOMING_CALL,"support_entry":module.EXPECTED_SUPPORT_ENTRY,"notification_ui":module.EXPECTED_NOTIFICATION_UI,"discovery_ui":module.EXPECTED_DISCOVERY_UI,"room_renewal":module.EXPECTED_ROOM_RENEWAL}[suite]),1):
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

    def test_advertising_exact_inventory_and_distinct_status(self):
        outcome=module.verify(encode(events("advertising")), "advertising")
        self.assertEqual(outcome["status"],"ADVERTISING_WIDGET_TEST_EVENTS_PASS_ONLY")
        self.assertEqual(outcome["testCount"],5)
        self.assertFalse(outcome["releaseAuthorized"])
        self.assertEqual(outcome["actualDeviceAcceptance"],"NOT_RUN")
        for other in ("profile","store"):
            with self.assertRaises(ValueError): module.verify(encode(events(other)),"advertising")
            with self.assertRaises(ValueError): module.verify(encode(events("advertising")),other)
    def test_advertising_skipped_retry_and_mixed_events_rejected(self):
        for mutation in ("skip","retry","mixed","missing"):
            rows=events("advertising")
            if mutation=="skip": rows[3]["skipped"]=True
            elif mutation=="retry": rows[3]["retried"]=True
            elif mutation=="mixed": rows[2]["test"]["name"]=next(iter(module.EXPECTED_STORE))
            elif mutation=="missing": del rows[2:4]
            with self.subTest(mutation=mutation),self.assertRaises(ValueError):
                module.verify(encode(rows),"advertising")

    def test_advertising_hidden_loader_is_exact(self):
        rows=events("advertising")
        rows[0]["test"]["name"]="loading /work/test/widgets/advertising_intake_submission_test.dart"
        self.assertEqual(module.verify(encode(rows),"advertising")["testCount"],5)
        rows[0]["test"]["name"]="loading test/widgets/unreviewed.dart"
        with self.assertRaises(ValueError): module.verify(encode(rows),"advertising")

    def test_inbox_exact_inventory_and_distinct_status(self):
        outcome=module.verify(encode(events("inbox")), "inbox")
        self.assertEqual(outcome["status"],"INBOX_WIDGET_TEST_EVENTS_PASS_ONLY")
        self.assertEqual(outcome["testCount"],5)
        self.assertFalse(outcome["releaseAuthorized"])
        self.assertEqual(outcome["actualDeviceAcceptance"],"NOT_RUN")
        for other in ("profile","store","advertising"):
            with self.assertRaises(ValueError): module.verify(encode(events(other)),"inbox")
            with self.assertRaises(ValueError): module.verify(encode(events("inbox")),other)
    def test_inbox_skipped_retry_mixed_and_wrong_loader_rejected(self):
        for mutation in ("skip","retry","mixed","missing","loader"):
            rows=events("inbox")
            if mutation=="skip": rows[3]["skipped"]=True
            elif mutation=="retry": rows[3]["retried"]=True
            elif mutation=="mixed": rows[2]["test"]["name"]=next(iter(module.EXPECTED_STORE))
            elif mutation=="missing": del rows[2:4]
            elif mutation=="loader": rows[0]["test"]["name"]="loading test/widgets/unreviewed.dart"
            with self.subTest(mutation=mutation),self.assertRaises(ValueError):
                module.verify(encode(rows),"inbox")

    def test_room_exact_inventory_and_distinct_status(self):
        outcome=module.verify(encode(events("room")), "room")
        self.assertEqual(outcome["status"],"ROOM_WIDGET_TEST_EVENTS_PASS_ONLY")
        self.assertEqual(outcome["testCount"],4)
        self.assertFalse(outcome["releaseAuthorized"])
        self.assertEqual(outcome["actualDeviceAcceptance"],"NOT_RUN")
        for other in ("profile","store","advertising","inbox"):
            with self.assertRaises(ValueError): module.verify(encode(events(other)),"room")
            with self.assertRaises(ValueError): module.verify(encode(events("room")),other)
    def test_room_skipped_retry_mixed_and_wrong_loader_rejected(self):
        for mutation in ("skip","retry","mixed","missing","loader"):
            rows=events("room")
            if mutation=="skip": rows[3]["skipped"]=True
            elif mutation=="retry": rows[3]["retried"]=True
            elif mutation=="mixed": rows[2]["test"]["name"]=next(iter(module.EXPECTED_INBOX))
            elif mutation=="missing": del rows[2:4]
            elif mutation=="loader": rows[0]["test"]["name"]="loading test/widgets/unreviewed.dart"
            with self.subTest(mutation=mutation),self.assertRaises(ValueError):
                module.verify(encode(rows),"room")

    def test_safety_exact_inventory_and_distinct_status(self):
        outcome=module.verify(encode(events("safety")), "safety")
        self.assertEqual(outcome["status"],"SAFETY_WIDGET_TEST_EVENTS_PASS_ONLY")
        self.assertEqual(outcome["testCount"],6)
        self.assertFalse(outcome["releaseAuthorized"])
        self.assertEqual(outcome["actualDeviceAcceptance"],"NOT_RUN")
        for other in ("profile","store","advertising","inbox","room"):
            with self.assertRaises(ValueError): module.verify(encode(events(other)),"safety")
            with self.assertRaises(ValueError): module.verify(encode(events("safety")),other)
    def test_safety_skipped_retry_mixed_and_wrong_loader_rejected(self):
        for mutation in ("skip","retry","mixed","missing","loader"):
            rows=events("safety")
            if mutation=="skip": rows[3]["skipped"]=True
            elif mutation=="retry": rows[3]["retried"]=True
            elif mutation=="mixed": rows[2]["test"]["name"]=next(iter(module.EXPECTED_INBOX))
            elif mutation=="missing": del rows[2:4]
            elif mutation=="loader": rows[0]["test"]["name"]="loading test/widgets/unreviewed.dart"
            with self.subTest(mutation=mutation),self.assertRaises(ValueError):
                module.verify(encode(rows),"safety")

    def test_direct_chat_exact_inventory_and_distinct_status(self):
        outcome=module.verify(encode(events("direct_chat")), "direct_chat")
        self.assertEqual(outcome["status"],"DIRECT_CHAT_STATE_TEST_EVENTS_PASS_ONLY")
        self.assertEqual(outcome["testCount"],4)
        self.assertFalse(outcome["releaseAuthorized"])
        self.assertEqual(outcome["actualDeviceAcceptance"],"NOT_RUN")
        for other in ("profile","store","advertising","inbox","room","safety"):
            with self.assertRaises(ValueError): module.verify(encode(events(other)),"direct_chat")
            with self.assertRaises(ValueError): module.verify(encode(events("direct_chat")),other)
    def test_direct_chat_skipped_retry_mixed_and_wrong_loader_rejected(self):
        for mutation in ("skip","retry","mixed","missing","loader"):
            rows=events("direct_chat")
            if mutation=="skip": rows[3]["skipped"]=True
            elif mutation=="retry": rows[3]["retried"]=True
            elif mutation=="mixed": rows[2]["test"]["name"]=next(iter(module.EXPECTED_INBOX))
            elif mutation=="missing": del rows[2:4]
            elif mutation=="loader": rows[0]["test"]["name"]="loading test/widgets/unreviewed.dart"
            with self.subTest(mutation=mutation),self.assertRaises(ValueError):
                module.verify(encode(rows),"direct_chat")
    def test_direct_chat_requires_exact_single_hidden_loader(self):
        rows=events("direct_chat")
        rows[0]["test"]["name"]="loading /work/test/widgets/direct_chat_block_state_test.dart"
        self.assertEqual(module.verify(encode(rows),"direct_chat")["testCount"],4)
        del rows[:2]
        with self.assertRaises(ValueError): module.verify(encode(rows),"direct_chat")
        rows=events("direct_chat")
        rows.insert(2,{"type":"testStart","test":{"id":99,"name":"loading test/widgets/direct_chat_block_state_test.dart"}})
        rows.insert(3,{"type":"testDone","testID":99,"result":"success","skipped":False,"hidden":True})
        with self.assertRaises(ValueError): module.verify(encode(rows),"direct_chat")

    def test_incoming_call_exact_inventory_and_distinct_status(self):
        outcome=module.verify(encode(events("incoming_call")), "incoming_call")
        self.assertEqual(outcome["status"],"INCOMING_CALL_ROUTE_TEST_EVENTS_PASS_ONLY")
        self.assertEqual(outcome["testCount"],3)
        self.assertFalse(outcome["releaseAuthorized"])
        self.assertEqual(outcome["actualDeviceAcceptance"],"NOT_RUN")
        for other in ("profile","store","advertising","inbox","room","safety","direct_chat"):
            with self.assertRaises(ValueError): module.verify(encode(events(other)),"incoming_call")
            with self.assertRaises(ValueError): module.verify(encode(events("incoming_call")),other)
    def test_incoming_call_skipped_retry_mixed_and_wrong_loader_rejected(self):
        for mutation in ("skip","retry","mixed","missing","loader"):
            rows=events("incoming_call")
            if mutation=="skip": rows[3]["skipped"]=True
            elif mutation=="retry": rows[3]["retried"]=True
            elif mutation=="mixed": rows[2]["test"]["name"]=next(iter(module.EXPECTED_INBOX))
            elif mutation=="missing": del rows[2:4]
            elif mutation=="loader": rows[0]["test"]["name"]="loading test/widgets/unreviewed.dart"
            with self.subTest(mutation=mutation),self.assertRaises(ValueError):
                module.verify(encode(rows),"incoming_call")
    def test_incoming_call_requires_exact_single_hidden_loader(self):
        rows=events("incoming_call")
        rows[0]["test"]["name"]="loading /work/test/widgets/incoming_call_route_guard_test.dart"
        self.assertEqual(module.verify(encode(rows),"incoming_call")["testCount"],3)
        del rows[:2]
        with self.assertRaises(ValueError): module.verify(encode(rows),"incoming_call")
        rows=events("incoming_call")
        rows.insert(2,{"type":"testStart","test":{"id":99,"name":"loading test/widgets/incoming_call_route_guard_test.dart"}})
        rows.insert(3,{"type":"testDone","testID":99,"result":"success","skipped":False,"hidden":True})
        with self.assertRaises(ValueError): module.verify(encode(rows),"incoming_call")

    def test_support_entry_exact_inventory_and_distinct_status(self):
        outcome=module.verify(encode(events("support_entry")), "support_entry")
        self.assertEqual(outcome["status"],"SUPPORT_ENTRY_WIDGET_TEST_EVENTS_PASS_ONLY")
        self.assertEqual(outcome["testCount"],2)
        self.assertFalse(outcome["releaseAuthorized"])
        self.assertEqual(outcome["actualDeviceAcceptance"],"NOT_RUN")
        for other in ("profile","store","advertising","inbox","room","safety","direct_chat","incoming_call"):
            with self.assertRaises(ValueError): module.verify(encode(events(other)),"support_entry")
            with self.assertRaises(ValueError): module.verify(encode(events("support_entry")),other)
    def test_support_entry_skipped_retry_mixed_and_wrong_loader_rejected(self):
        for mutation in ("skip","retry","mixed","missing","loader"):
            rows=events("support_entry")
            if mutation=="skip": rows[3]["skipped"]=True
            elif mutation=="retry": rows[3]["retried"]=True
            elif mutation=="mixed": rows[2]["test"]["name"]=next(iter(module.EXPECTED_INBOX))
            elif mutation=="missing": del rows[2:4]
            elif mutation=="loader": rows[0]["test"]["name"]="loading test/widgets/unreviewed.dart"
            with self.subTest(mutation=mutation),self.assertRaises(ValueError):
                module.verify(encode(rows),"support_entry")
    def test_support_entry_requires_exact_single_hidden_loader(self):
        rows=events("support_entry")
        rows[0]["test"]["name"]="loading /work/test/widgets/support_desk_unavailable_entry_test.dart"
        self.assertEqual(module.verify(encode(rows),"support_entry")["testCount"],2)
        del rows[:2]
        with self.assertRaises(ValueError): module.verify(encode(rows),"support_entry")
        rows=events("support_entry")
        rows.insert(2,{"type":"testStart","test":{"id":99,"name":"loading test/widgets/support_desk_unavailable_entry_test.dart"}})
        rows.insert(3,{"type":"testDone","testID":99,"result":"success","skipped":False,"hidden":True})
        with self.assertRaises(ValueError): module.verify(encode(rows),"support_entry")

    def test_notification_ui_exact_inventory_and_distinct_status(self):
        outcome=module.verify(encode(events("notification_ui")), "notification_ui")
        self.assertEqual(outcome["status"],"MEMBER_NOTIFICATION_WIDGET_TEST_EVENTS_PASS_ONLY")
        self.assertEqual(outcome["testCount"],6)
        self.assertFalse(outcome["releaseAuthorized"])
        self.assertEqual(outcome["actualDeviceAcceptance"],"NOT_RUN")
        for other in ("profile","store","advertising","inbox","room","safety","direct_chat","incoming_call","support_entry"):
            with self.assertRaises(ValueError): module.verify(encode(events(other)),"notification_ui")
            with self.assertRaises(ValueError): module.verify(encode(events("notification_ui")),other)
    def test_notification_ui_skipped_retry_mixed_and_wrong_loader_rejected(self):
        for mutation in ("skip","retry","mixed","missing","loader"):
            rows=events("notification_ui")
            if mutation=="skip": rows[3]["skipped"]=True
            elif mutation=="retry": rows[3]["retried"]=True
            elif mutation=="mixed": rows[2]["test"]["name"]=next(iter(module.EXPECTED_INBOX))
            elif mutation=="missing": del rows[2:4]
            elif mutation=="loader": rows[0]["test"]["name"]="loading test/widgets/unreviewed.dart"
            with self.subTest(mutation=mutation),self.assertRaises(ValueError):
                module.verify(encode(rows),"notification_ui")
    def test_notification_ui_requires_exact_single_hidden_loader(self):
        rows=events("notification_ui")
        rows[0]["test"]["name"]="loading /work/test/widgets/member_notification_view_test.dart"
        self.assertEqual(module.verify(encode(rows),"notification_ui")["testCount"],6)
        del rows[:2]
        with self.assertRaises(ValueError): module.verify(encode(rows),"notification_ui")
        rows=events("notification_ui")
        rows.insert(2,{"type":"testStart","test":{"id":99,"name":"loading test/widgets/member_notification_view_test.dart"}})
        rows.insert(3,{"type":"testDone","testID":99,"result":"success","skipped":False,"hidden":True})
        with self.assertRaises(ValueError): module.verify(encode(rows),"notification_ui")

    def test_discovery_ui_exact_inventory_and_distinct_status(self):
        outcome=module.verify(encode(events("discovery_ui")), "discovery_ui")
        self.assertEqual(outcome["status"],"MEMBER_DISCOVERY_WIDGET_TEST_EVENTS_PASS_ONLY")
        self.assertEqual(outcome["testCount"],4)
        self.assertFalse(outcome["releaseAuthorized"])
        self.assertEqual(outcome["actualDeviceAcceptance"],"NOT_RUN")
        for other in ("profile","store","advertising","inbox","room","safety","direct_chat","incoming_call","support_entry","notification_ui"):
            with self.assertRaises(ValueError): module.verify(encode(events(other)),"discovery_ui")
            with self.assertRaises(ValueError): module.verify(encode(events("discovery_ui")),other)
    def test_discovery_ui_skipped_retry_mixed_and_wrong_loader_rejected(self):
        for mutation in ("skip","retry","mixed","missing","loader"):
            rows=events("discovery_ui")
            if mutation=="skip": rows[3]["skipped"]=True
            elif mutation=="retry": rows[3]["retried"]=True
            elif mutation=="mixed": rows[2]["test"]["name"]=next(iter(module.EXPECTED_INBOX))
            elif mutation=="missing": del rows[2:4]
            elif mutation=="loader": rows[0]["test"]["name"]="loading test/widgets/unreviewed.dart"
            with self.subTest(mutation=mutation),self.assertRaises(ValueError):
                module.verify(encode(rows),"discovery_ui")
    def test_discovery_ui_requires_exact_single_hidden_loader(self):
        rows=events("discovery_ui")
        rows[0]["test"]["name"]="loading /work/test/widgets/member_discovery_view_test.dart"
        self.assertEqual(module.verify(encode(rows),"discovery_ui")["testCount"],4)
        del rows[:2]
        with self.assertRaises(ValueError): module.verify(encode(rows),"discovery_ui")
        rows=events("discovery_ui")
        rows.insert(2,{"type":"testStart","test":{"id":99,"name":"loading test/widgets/member_discovery_view_test.dart"}})
        rows.insert(3,{"type":"testDone","testID":99,"result":"success","skipped":False,"hidden":True})
        with self.assertRaises(ValueError): module.verify(encode(rows),"discovery_ui")

    def test_room_renewal_exact_inventory_and_distinct_status(self):
        outcome=module.verify(encode(events("room_renewal")), "room_renewal")
        self.assertEqual(outcome["status"],"ROOM_RENEWAL_WIDGET_TEST_EVENTS_PASS_ONLY")
        self.assertEqual(outcome["testCount"],4)
        self.assertFalse(outcome["releaseAuthorized"])
        self.assertEqual(outcome["actualDeviceAcceptance"],"NOT_RUN")
        for other in ("profile","store","advertising","inbox","room","safety","direct_chat","incoming_call","support_entry","notification_ui","discovery_ui"):
            with self.assertRaises(ValueError): module.verify(encode(events(other)),"room_renewal")
            with self.assertRaises(ValueError): module.verify(encode(events("room_renewal")),other)
    def test_room_renewal_skipped_retry_mixed_and_wrong_loader_rejected(self):
        for mutation in ("skip","retry","mixed","missing","loader"):
            rows=events("room_renewal")
            if mutation=="skip": rows[3]["skipped"]=True
            elif mutation=="retry": rows[3]["retried"]=True
            elif mutation=="mixed": rows[2]["test"]["name"]=next(iter(module.EXPECTED_INBOX))
            elif mutation=="missing": del rows[2:4]
            elif mutation=="loader": rows[0]["test"]["name"]="loading test/widgets/unreviewed.dart"
            with self.subTest(mutation=mutation),self.assertRaises(ValueError):
                module.verify(encode(rows),"room_renewal")
    def test_room_renewal_requires_exact_single_hidden_loader(self):
        rows=events("room_renewal")
        rows[0]["test"]["name"]="loading /work/test/widgets/room_renewal_offer_test.dart"
        self.assertEqual(module.verify(encode(rows),"room_renewal")["testCount"],4)
        del rows[:2]
        with self.assertRaises(ValueError): module.verify(encode(rows),"room_renewal")
        rows=events("room_renewal")
        rows.insert(2,{"type":"testStart","test":{"id":99,"name":"loading test/widgets/room_renewal_offer_test.dart"}})
        rows.insert(3,{"type":"testDone","testID":99,"result":"success","skipped":False,"hidden":True})
        with self.assertRaises(ValueError): module.verify(encode(rows),"room_renewal")
