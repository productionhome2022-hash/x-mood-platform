const localRouting = require("../../scripts/local-emulator-routing.cjs");
localRouting.requireInjectedAdminClient(["firestore"]);

const test = require("node:test");
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { getFirestore } = require("firebase-admin/firestore");
const {
  submitSafetyReport,
  submitSafetyAppeal,
  getMySafetyCases,
  listSafetyCases,
  reviewSafetyCase,
  listSafetyAppeals,
  reviewSafetyAppeal,
} = require("../../lib/index");

const db = getFirestore();
const tag = () => `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
const memberRequest = (uid, data = {}) => ({
  data,
  auth: { uid, token: { firebase: { sign_in_provider: "password" } } },
});
const ownerRequest = (data = {}) => ({
  data,
  auth: {
    uid: "platform_owner_safety_test",
    token: {
      platformOwner: true,
      platformOwnerUid: "platform_owner_safety_test",
      auth_time: Math.floor(Date.now() / 1000),
      firebase: { sign_in_provider: "custom", sign_in_second_factor: "phone" },
    },
  },
});

test("safety report, owner decision, member appeal and owner appeal resolution are private and idempotent", async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator is required");
  const suffix = tag();
  const reporterUid = `reporter_${suffix}`;
  const subjectUid = `subject_${suffix}`;
  const requestId = `report_${suffix}`;
  const caseId = createHash("sha256").update(`${reporterUid}:${requestId}`).digest("hex");
  const appealId = `${caseId}_${subjectUid}`;
  const reporterRef = db.collection("users").doc(reporterUid);
  const subjectRef = db.collection("users").doc(subjectUid);
  const caseRef = db.collection("safetyCases").doc(caseId);
  const appealRef = db.collection("safetyAppeals").doc(appealId);

  await Promise.all([
    reporterRef.set({ profileCompleted: true, accountStatus: "active" }),
    subjectRef.set({ profileCompleted: true, accountStatus: "active" }),
  ]);
  try {
    const reportPayload = {
      targetUid: subjectUid,
      category: "harassment",
      contextType: "member",
      contextId: null,
      description: "Repeated unwanted and threatening contact.",
      requestId,
    };
    const first = await submitSafetyReport.run(memberRequest(reporterUid, reportPayload));
    const replay = await submitSafetyReport.run(memberRequest(reporterUid, reportPayload));
    assert.equal(first.duplicate, false);
    assert.equal(replay.duplicate, true);
    assert.equal((await caseRef.get()).data().status, "open");

    const ownerQueue = await listSafetyCases.run(ownerRequest({ status: "open", limit: 50 }));
    assert.ok(ownerQueue.cases.some((item) => item.caseId === caseId));

    await reviewSafetyCase.run(ownerRequest({
      caseId, decision: "action_taken", reason: "The evidence supports an enforcement action.",
    }));
    const memberView = await getMySafetyCases.run(memberRequest(subjectUid));
    assert.ok(memberView.decisions.some((item) => item.caseId === caseId));

    const appealPayload = {
      caseId,
      reason: "I dispute the decision and request a fresh review of the evidence.",
      requestId: `appeal_${tag()}`,
    };
    const appeal = await submitSafetyAppeal.run(memberRequest(subjectUid, appealPayload));
    const appealReplay = await submitSafetyAppeal.run(memberRequest(subjectUid, appealPayload));
    assert.equal(appeal.duplicate, false);
    assert.equal(appealReplay.duplicate, true);
    assert.equal((await appealRef.get()).data().status, "pending");

    const appealQueue = await listSafetyAppeals.run(ownerRequest());
    assert.ok(appealQueue.appeals.some((item) => item.appealId === appealId));

    await reviewSafetyAppeal.run(ownerRequest({
      appealId, decision: "accepted", reason: "The original evidence did not meet the policy threshold.",
    }));
    assert.equal((await appealRef.get()).data().status, "accepted");
    assert.equal((await caseRef.get()).data().status, "dismissed");

    await assert.rejects(
      () => listSafetyCases.run(memberRequest(reporterUid)),
      (error) => error && error.code === "permission-denied",
    );
  } finally {
    await Promise.all([
      reporterRef.delete().catch(() => undefined),
      subjectRef.delete().catch(() => undefined),
      caseRef.delete().catch(() => undefined),
      appealRef.delete().catch(() => undefined),
    ]);
  }
});

test("same report request cannot change payload or probe a new target; exact legacy replay repairs one audit", async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator is required");
  const suffix = tag(), reporterUid = `reporter_replay_${suffix}`, targetUid = `deleted_target_${suffix}`;
  const otherUid = `other_target_${suffix}`, requestId = `legacy_report_${suffix}`;
  const caseId = createHash("sha256").update(`${reporterUid}:${requestId}`).digest("hex");
  const reporterRef = db.collection("users").doc(reporterUid);
  const otherRef = db.collection("users").doc(otherUid);
  const caseRef = db.collection("safetyCases").doc(caseId);
  const auditRef = db.collection("adminAuditLogs").doc(`safety_report_${caseId}`);
  const payload = { targetUid, category: "harassment", contextType: "member", contextId: null,
    description: "Synthetic confidential legacy report.", requestId };
  const legacy = { caseId, reporterUid, subjectUid: targetUid, category: payload.category,
    contextType: payload.contextType, contextId: null, description: payload.description,
    status: "action_taken", appealStatus: "available" };
  await Promise.all([reporterRef.set({ profileCompleted: true, accountStatus: "active" }),
    otherRef.set({ profileCompleted: true, accountStatus: "active" }), caseRef.set(legacy)]);
  try {
    assert.equal((await auditRef.get()).exists, false);
    const errors = [];
    for (const change of [{targetUid:otherUid},{targetUid:`missing_${suffix}`},{category:"other"},
      {contextType:"room",contextId:"synthetic-room"},{description:"Different synthetic description."}]) {
      await assert.rejects(() => submitSafetyReport.run(memberRequest(reporterUid,{...payload,...change})),
        error => { errors.push([error.code,error.message]); return error.code==="already-exists"; });
    }
    assert.equal(new Set(errors.map(value=>JSON.stringify(value))).size,1);
    assert.deepEqual((await caseRef.get()).data(),legacy);
    assert.equal((await auditRef.get()).exists,false);
    // Exact receipt recovery is restricted to the still-eligible reporter.
    await reporterRef.update({accountStatus:"suspended"});
    await assert.rejects(() => submitSafetyReport.run(memberRequest(reporterUid,payload)),
      error => error.code==="failed-precondition");
    assert.equal((await auditRef.get()).exists,false);
    await reporterRef.update({accountStatus:"active"});
    // Same request ID from a different reporter is a different canonical case,
    // never a receipt for the original reporter. Its first-time target is absent.
    await assert.rejects(() => submitSafetyReport.run(memberRequest(otherUid,payload)),
      error => error.code==="not-found");
    const otherCaseId=createHash("sha256").update(`${otherUid}:${requestId}`).digest("hex");
    assert.equal((await db.collection("safetyCases").doc(otherCaseId).get()).exists,false);

    const receipt = await submitSafetyReport.run(memberRequest(reporterUid,payload));
    assert.deepEqual(receipt,{caseId,duplicate:true});
    const audit = (await auditRef.get()).data();
    assert.equal(audit.actorUid,reporterUid);assert.equal(audit.subjectUid,targetUid);
    assert.equal(audit.category,payload.category);assert.equal(audit.contextType,payload.contextType);
    assert.equal(Object.hasOwn(audit,"description"),false);
    assert.equal(Object.hasOwn(audit.auditEvent,"description"),false);
    const replay = await submitSafetyReport.run(memberRequest(reporterUid,payload));
    assert.deepEqual(replay,receipt);
    assert.equal((await auditRef.get()).data().auditHash,audit.auditHash);
    assert.equal((await auditRef.get()).data().auditSequence,audit.auditSequence);
    assert.deepEqual((await caseRef.get()).data(),legacy);
    const privacy = await getMySafetyCases.run(memberRequest(otherUid));
    assert.equal(privacy.reports.some(caseItem=>caseItem.caseId===caseId),false);
    assert.equal(privacy.decisions.some(caseItem=>caseItem.caseId===caseId),false);
  } finally {
    await Promise.all([reporterRef.delete(),otherRef.delete(),caseRef.delete()]);
  }
});
