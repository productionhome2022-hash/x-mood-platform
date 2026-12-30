const test = require("node:test");
const assert = require("node:assert/strict");
const {
  matchesSafetyReportReplay,
  validateSafetyReportInput,
  validateSafetyAppealInput,
} = require("../lib/safety-cases");

const report = {
  targetUid: "member-123",
  category: "harassment",
  contextType: "direct_message",
  contextId: "message-123",
  description: "Repeated unwanted threatening messages.",
  requestId: "report_req_0001",
};

test("valid safety report is normalized and accepted", () => {
  assert.deepEqual(validateSafetyReportInput(report), report);
});

test("safety report rejects self-target, unsupported category, missing context and extra fields", () => {
  assert.throws(() => validateSafetyReportInput({ ...report, targetUid: "" }), /INVALID_SAFETY_TARGET/);
  assert.throws(() => validateSafetyReportInput({ ...report, category: "made_up" }), /INVALID_SAFETY_CATEGORY/);
  assert.throws(() => validateSafetyReportInput({ ...report, contextId: null }), /SAFETY_CONTEXT_ID_REQUIRED/);
  assert.throws(() => validateSafetyReportInput({ ...report, admin: true }), /UNSUPPORTED_SAFETY_REPORT_FIELDS/);
});

test("safety report rejects short descriptions and malformed request IDs", () => {
  assert.throws(() => validateSafetyReportInput({ ...report, description: "bad" }), /INVALID_SAFETY_DESCRIPTION/);
  assert.throws(() => validateSafetyReportInput({ ...report, requestId: "!" }), /INVALID_SAFETY_REQUEST_ID/);
});

test("valid appeal requires a case, meaningful reason and idempotency key", () => {
  const input = { caseId: "case_12345678", reason: "The reported action was misidentified; please review the attached context.", requestId: "appeal_req_01" };
  assert.deepEqual(validateSafetyAppealInput(input), input);
});

test("appeal rejects short reasons, malformed case IDs and client privilege fields", () => {
  assert.throws(() => validateSafetyAppealInput({ caseId: "case_12345678", reason: "no", requestId: "appeal_req_01" }), /INVALID_SAFETY_APPEAL_REASON/);
  assert.throws(() => validateSafetyAppealInput({ caseId: "bad", reason: "This is a sufficiently detailed appeal reason.", requestId: "appeal_req_01" }), /INVALID_SAFETY_CASE_ID/);
  assert.throws(() => validateSafetyAppealInput({ caseId: "case_12345678", reason: "This is a sufficiently detailed appeal reason.", requestId: "appeal_req_01", approved: true }), /UNSUPPORTED_SAFETY_APPEAL_FIELDS/);
});

const canonicalCaseId = "a".repeat(64);
const reporter = "synthetic-reporter";
function storedReport(input = report) {
  return { caseId: canonicalCaseId, reporterUid: reporter,
    subjectUid: input.targetUid, category: input.category,
    contextType: input.contextType, contextId: input.contextId,
    description: input.description };
}
test("exact canonical legacy report replay is independent of later administrative state", () => {
  const input = validateSafetyReportInput({ ...report,
    targetUid: "  " + report.targetUid + " ", description: " " + report.description + " ",
    contextId: " " + report.contextId + " " });
  const old = { ...storedReport(), status: "action_taken", appealStatus: "pending",
    reviewedBy: "synthetic-owner", decisionReason: "irrelevant administrative record" };
  assert.equal(matchesSafetyReportReplay(old, reporter, canonicalCaseId, input), true);
  const optional = validateSafetyReportInput({ ...report, contextType: "member", contextId: null });
  assert.equal(matchesSafetyReportReplay(storedReport(optional), reporter, canonicalCaseId, optional), true);
});
test("same reporter and request rejects any altered immutable canonical field without content leakage", () => {
  const old = storedReport();
  for (const change of [
    { targetUid: "another-member" }, { category: "other" },
    { contextType: "room_message" }, { contextId: "different-message" },
    { description: "Different synthetic description." },
  ]) assert.equal(matchesSafetyReportReplay(old, reporter, canonicalCaseId,
      validateSafetyReportInput({ ...report, ...change })), false);
  assert.equal(matchesSafetyReportReplay(old, "other-reporter", canonicalCaseId, report), false);
  assert.equal(matchesSafetyReportReplay(old, reporter, "b".repeat(64), report), false);
});
test("malformed or missing legacy fields fail closed; target must be one member document", () => {
  for (const missing of ["caseId","reporterUid","subjectUid","category","contextType","contextId","description"]) {
    const old = storedReport(); delete old[missing];
    assert.equal(matchesSafetyReportReplay(old, reporter, canonicalCaseId, report), false);
  }
  assert.equal(matchesSafetyReportReplay(null, reporter, canonicalCaseId, report), false);
  assert.equal(matchesSafetyReportReplay([], reporter, canonicalCaseId, report), false);
  for (const targetUid of ["a/b/c",".","..","a\u0000b"])
    assert.throws(() => validateSafetyReportInput({ ...report, targetUid }), /INVALID_SAFETY_TARGET/);
});
