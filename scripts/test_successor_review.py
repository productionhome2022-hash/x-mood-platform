import unittest
from datetime import datetime
from types import SimpleNamespace
from unittest.mock import patch
import refresh_constitutional_version as refresh
import successor_authority as successor

class ReviewDraftTests(unittest.TestCase):
    def setUp(self):
        self.now = datetime.fromisoformat("2026-12-31T05:00:00+03:00")
        self.path = refresh.draft_path("2026-12-31")
        self.body = "\n\n## المادة 21.2: " + refresh.ARTICLE_TITLE + "\n\n21.2.1. Example\n"
        self.raw = (refresh.block(self.now, 1, self.path) + self.body).encode()
        self.paths = [self.path]
        self.v = SimpleNamespace(
            CONSTITUTIONAL_DRAFT_PATTERN=__import__("re").compile(
                r"docs/governance/(?:drafts/X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-\d{4}-\d{2}-\d{2}-DRAFT\.md|archive/X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-\d{4}-\d{2}-\d{2}-DRAFT-\d+-HISTORICAL-NON-OPERATIVE\.md)\Z"),
            committed_paths=lambda _: self.paths, read_at=lambda *_: self.raw,
            ROOT="/tmp", DAMASCUS=refresh.DAMASCUS,
            hierarchy=lambda _: {"chapters": 21, "articles": 280, "definitions": 0, "references": 0})
        self.record = {"document_commit_sha": "b"*40, "commit_time_utc": "2026-12-31T02:01:00+00:00"}
        for p in (patch.object(refresh, "file_record", return_value=self.record),
                  patch.object(refresh, "previous_version", return_value=None),
                  patch.object(successor.subprocess, "run")):
            p.start()
            self.addCleanup(p.stop)
    def check(self):
        return successor.verify_current_review_draft(self.v, "c"*40, "a"*40, "historical")
    def test_absent(self):
        self.paths = []
        self.assertIsNone(self.check())
    def test_valid_review_is_not_authority(self):
        self.assertEqual(self.check()["status"], "draft-not-operative")
        self.assertEqual(self.check()["version"], refresh.PREFIX + "20261231-DRAFT-001")
    def test_duplicate(self):
        self.paths.append(refresh.draft_path("2026-12-30"))
        with self.assertRaises(ValueError): self.check()
    def test_historical_source_rejected(self):
        with self.assertRaises(ValueError):
            successor.verify_current_review_draft(self.v, "c"*40, "a"*40, self.path)
    def test_bad_header(self):
        self.raw = self.raw.replace("معرّف الإصدار:".encode(), "معرّف الإصدار المقترح:".encode())
        with self.assertRaises(ValueError): self.check()
    def test_wrong_revision(self):
        self.raw = self.raw.replace(b"DRAFT-001", b"DRAFT-005")
        with self.assertRaises(ValueError): self.check()
    def test_future_stamp(self):
        self.record["commit_time_utc"] = "2026-12-31T01:59:00+00:00"
        with self.assertRaises(ValueError): self.check()
    def test_adoption_commit_not_review(self):
        self.record["document_commit_sha"] = "a"*40
        with self.assertRaises(ValueError): self.check()


class PriorReviewIdentityTests(unittest.TestCase):
    def test_pinned_proposal_only(self):
        path = refresh.draft_path("2026-12-31")
        header = ("**معرّف الإصدار المقترح:** " + refresh.PREFIX + "20261231-DRAFT-005\n"
                  "**مسار الإصدار المقترح:** " + path + "\n"
                  "**الحالة:** مقترح للمراجعة، غير معتمد وغير نافذ؛ لا يحل محل الإصدار APPROVED-004.")
        self.assertEqual(refresh.prior_review_revision(header, path, "cf86d0d6b0226ecb562aaf441d5803022e74f2c0"), ("20261231", 5))
        with self.assertRaises(ValueError): refresh.prior_review_revision(header, path, "0"*40)
        with self.assertRaises(ValueError): refresh.prior_review_revision(header, path+"x", "cf86d0d6b0226ecb562aaf441d5803022e74f2c0")
        with self.assertRaises(ValueError): refresh.prior_review_revision(header.replace("005","006"), path, "cf86d0d6b0226ecb562aaf441d5803022e74f2c0")

class RetirementInventoryTests(unittest.TestCase):
    def test_historical_cleanup_with_later_draft(self):
        from verify_approved_adoption import verify_retirement_inventory as check
        check({"old"}, {"old"}, set(), {"new"})
        check({"old"}, {"old"}, set(), set())
    def test_incomplete_cleanup_rejected(self):
        from verify_approved_adoption import verify_retirement_inventory as check
        with self.assertRaises(ValueError): check({"old"}, {"old", "other"}, set(), set())
        with self.assertRaises(ValueError): check({"old"}, {"old"}, {"old"}, set())
    def test_restoration_and_multiple_drafts_rejected(self):
        from verify_approved_adoption import verify_retirement_inventory as check
        with self.assertRaises(ValueError): check({"old"}, {"old"}, set(), {"old"})
        with self.assertRaises(ValueError): check({"old"}, {"old"}, set(), {"new", "another"})

if __name__ == "__main__": unittest.main()
