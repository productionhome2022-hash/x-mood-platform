const test = require("node:test");
const assert = require("node:assert/strict");
const {
  advertisingIntakeAuditEventId, advertisingIntakeReviewAuditEventId,
  validateAdvertisingIntake, isVerifiedAdvertisingApplicantToken,
} = require("../lib/advertising-intake");

const validDirectAdvertiserBudget = {
  kind: "direct_advertiser",
  displayName: "Example business",
  organizationName: null,
  contactPhone: null,
  category: "Retail",
  description: "A sufficiently detailed advertising campaign description.",
  experience: null,
  portfolioUrl: null,
  targetGeographies: ["syria"],
  proposedDuration: "30 days",
  quoteRequested: false,
  proposedBudgetAmount: "125.00",
  currency: "EUR",
  rightsConfirmed: true,
  idempotencyKey: "advertising-intake-key-0001",
};

test("advertising proposal budgets enforce supported currency precision", () => {
  assert.equal(validateAdvertisingIntake(validDirectAdvertiserBudget).currency, "EUR");
  assert.equal(validateAdvertisingIntake({
    ...validDirectAdvertiserBudget, currency: "JOD", proposedBudgetAmount: "125.000",
  }).currency, "JOD");
  assert.throws(() => validateAdvertisingIntake({
    ...validDirectAdvertiserBudget, currency: "KWD", proposedBudgetAmount: "125.0001",
  }), /invalid_budget/);
  assert.throws(() => validateAdvertisingIntake({
    ...validDirectAdvertiserBudget, currency: "XXX",
  }), /invalid_budget/);
  assert.throws(() => validateAdvertisingIntake({
    ...validDirectAdvertiserBudget, proposedBudgetAmount: "125.001",
  }), /invalid_budget/);
});

test("advertising intake audit event ID is stable for a request replay", () => {
  const requestId = "request_123456789";
  assert.equal(
    advertisingIntakeAuditEventId(requestId),
    advertisingIntakeAuditEventId(requestId),
  );
  assert.equal(
    advertisingIntakeAuditEventId(requestId),
    "advertising_intake_submitted_request_123456789",
  );
});

test("advertising intake audit event ID rejects unsafe request IDs", () => {
  assert.throws(() => advertisingIntakeAuditEventId(""), /INVALID_ADVERTISING_INTAKE_REQUEST_ID/);
  assert.throws(() => advertisingIntakeAuditEventId("../private"), /INVALID_ADVERTISING_INTAKE_REQUEST_ID/);
});

test("advertising intake review audit IDs are stable and scoped to request version", () => {
  const requestId = "request_123456789";
  assert.equal(
    advertisingIntakeReviewAuditEventId(requestId, 3),
    "advertising_intake_review_request_123456789_3",
  );
  assert.notEqual(
    advertisingIntakeReviewAuditEventId(requestId, 3),
    advertisingIntakeReviewAuditEventId(requestId, 4),
  );
  assert.throws(() => advertisingIntakeReviewAuditEventId(requestId, 0), /INVALID_ADVERTISING_INTAKE_REVIEW_ID/);
});


test("advertising intake verifies non-guest Firebase identity, not merely an email flag",()=>{
 for(const provider of ["password","google.com","apple.com"])assert.equal(isVerifiedAdvertisingApplicantToken({email_verified:true,firebase:{sign_in_provider:provider}}),true);
 for(const token of [null,{},[],{email_verified:true},{email_verified:false,firebase:{sign_in_provider:"password"}},{email_verified:"true",firebase:{sign_in_provider:"password"}},
  {email_verified:true,firebase:{sign_in_provider:"anonymous"}},{email_verified:true,firebase:{sign_in_provider:"ANONYMOUS"}},{email_verified:true,firebase:{sign_in_provider:""}},{email_verified:true,firebase:{sign_in_provider:" password"}},
  {email_verified:true,firebase:{sign_in_provider:1}},{email_verified:true,firebase:[]}])assert.equal(isVerifiedAdvertisingApplicantToken(token),false);
});
test("actual submitAdvertisingIntake calls the applicant claim guard before Firestore access",()=>{
 const s=require("node:fs").readFileSync(require("node:path").join(__dirname,"../src/index.ts"),"utf8");
 const part=s.slice(s.indexOf("export const submitAdvertisingIntake"),s.indexOf("export const listOwnerAdvertisingIntake"));
 assert.ok(part.includes("enforceAppCheck: true"));
 const gate=part.indexOf("isVerifiedAdvertisingApplicantToken(request.auth?.token)");
 assert.ok(gate>part.indexOf("requireAuthenticatedUid(")&&gate<part.indexOf("db.runTransaction("));
});
