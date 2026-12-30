const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "..");
const read = relative => fs.readFileSync(path.join(root, relative), "utf8");
const workflow = name => read(".github/workflows/" + name);

test("required validation workflows preserve in-flight exact-SHA runs", () => {
  const files = [
    "constitution-governance.yml",
    "execution-verification-gate.yml",
    "test-verification-gate.yml",
    "flutter-ci.yml",
    "economy-regression.yml",
    "mawdda-domain-regression.yml",
    "scanner-regression.yml",
    "full-safe-functions-emulator-regression.yml",
    "dependency-security-audit.yml",
    "refresh-flutter-lock.yml",
    "codeql-analysis.yml",
    "dependency-remediation-candidate.yml",
    "android-signed-release.yml",
    "ios-native-build.yml",
    "firebase-hosting-merge.yml",
  ];
  for (const file of files) {
    assert.doesNotMatch(workflow(file), /cancel-in-progress:\s*true/, file + " must not cancel an in-flight validation/release run");
  }
});

test("Flutter lockfile validation checks the exact triggering commit, not floating main", () => {
  const source = workflow("refresh-flutter-lock.yml");
  assert.match(source, /ref:\s*\$\{\{\s*github\.event\.workflow_run\.head_sha\s*\|\|\s*github\.sha\s*\}\}/);
  assert.doesNotMatch(source, /ref:\s*main\b/);
});

test("production release gate uses an explicit exact-SHA required workflow allowlist", () => {
  const source = workflow("firebase-hosting-merge.yml");
  const required = [
    "Constitution Governance Gate",
  ];
  for (const name of required) assert.ok(source.includes('"' + name + '|'), "Missing release prerequisite: " + name);
  assert.match(source, /\.event == \$event/);
  assert.match(source, /\.head_sha == \$sha/);
  assert.match(source, /select\(\.status != "completed" or \.conclusion != "success"\)/);
  assert.doesNotMatch(source, /\.event == "dynamic"/);
  assert.match(source, /gh api --paginate --slurp "repos\/\$REPOSITORY\/actions\/runs\?head_sha=\$SHA&per_page=100"/);
  assert.match(source, /gh api --paginate --slurp "repos\/\$REPOSITORY\/actions\/runs\?per_page=100"/);
  assert.match(source, /workflows:\s*\n\s+- "Test Verification Gate"/);
  assert.match(source, /TEST_GATE_RUN_ID/);
  assert.match(source, /test_gate_jobs/);
  assert.doesNotMatch(source, /workflows:\s*\n[\s\S]*?Constitution Governance Gate[\s\S]*?Web\/PWA CI/);
});

test("static verification follows constitutional preflight and tests follow the verification gate", () => {
  const staticWorkflows = [
    "dependency-security-audit.yml",
    "refresh-flutter-lock.yml",
    "codeql-analysis.yml",
  ];
  for (const file of staticWorkflows) {
    const source = workflow(file);
    assert.ok(source.includes('"Constitution Governance Gate"'), file + " must wait for constitutional preflight");
    assert.match(source, /github\.event\.workflow_run\.head_sha \|\| github\.sha/);
    assert.match(source, /github\.event\.workflow_run\.head_sha == github\.sha/);
    const checkoutCount = (source.match(/uses: actions\/checkout@v5/g) || []).length;
    const exactShaCheckoutCount = (source.match(/ref: \$\{\{ github\.event\.workflow_run\.head_sha \|\| github\.sha \}\}/g) || []).length;
    assert.equal(exactShaCheckoutCount, checkoutCount, file + " must pin every checkout to the originating SHA");
  }

  const gate = workflow("execution-verification-gate.yml");
  assert.ok(gate.includes('"Constitution Governance Gate"'));
  assert.match(gate, /github\.event\.workflow_run\.head_sha == github\.sha/);
  assert.match(gate, /STATIC_VERIFICATION_GATE_PASS/);
  assert.match(gate, /PREFLIGHT_STARTED_AT/);
  assert.match(gate, /created_at >= env\.PREFLIGHT_STARTED_AT/);
  assert.match(gate, /no-executed-jobs/);
  assert.match(gate, /main advanced to \$current_main/);
  for (const name of ["Dependency Security Audit", "Flutter lockfile validation", "CodeQL Static Security Analysis (read-only)"]) {
    assert.ok(gate.includes('"' + name + '"'), "Verification gate missing " + name);
  }

  const testWorkflows = [
    "flutter-ci.yml",
    "economy-regression.yml",
    "mawdda-domain-regression.yml",
    "scanner-regression.yml",
    "full-safe-functions-emulator-regression.yml",
  ];
  for (const file of testWorkflows) {
    const source = workflow(file);
    assert.ok(source.includes('"Execution Verification Gate"'), file + " must wait for static verification");
    assert.match(source, /github\.event\.workflow_run\.head_sha \|\| github\.sha/);
    assert.match(source, /github\.event\.workflow_run\.head_sha == github\.sha/);
    const checkoutCount = (source.match(/uses: actions\/checkout@v5/g) || []).length;
    const exactShaCheckoutCount = (source.match(/ref: \$\{\{ github\.event\.workflow_run\.head_sha \|\| github\.sha \}\}/g) || []).length;
    assert.equal(exactShaCheckoutCount, checkoutCount, file + " must pin every checkout to the originating SHA");
  }

  const testGate = workflow("test-verification-gate.yml");
  assert.ok(testGate.includes('"Execution Verification Gate"'));
  assert.match(testGate, /github\.event\.workflow_run\.head_sha == github\.sha/);
  assert.match(testGate, /EXECUTION_GATE_STARTED_AT/);
  assert.match(testGate, /created_at >= env\.EXECUTION_GATE_STARTED_AT/);
  assert.match(workflow("firebase-hosting-merge.yml"), /github\.event\.workflow_run\.head_sha == github\.sha/);
  for (const name of ["Web/PWA CI — responsive validation and tests", "Full Safe Functions Emulator Regression", "X-MOOD Platform domain regression", "X-MOOD Platform economy regression", "X-MOOD media scanner regression"]) {
    assert.ok(testGate.includes('"' + name + '"'), "Test verification gate missing " + name);
  }
});

test("production deployment is sequenced after the required build and resource plan", () => {
  const source = workflow("firebase-hosting-merge.yml");
  assert.match(source, /deploy_firestore:\s+name:[\s\S]*?needs:\s*\[verify_all_gates, resource_plan\]/);
  assert.match(source, /deploy_production:\s+name:[\s\S]*?needs:\s*\[verify_all_gates, resource_plan, deploy_firestore\]/);
  assert.doesNotMatch(source, /flutter build web --release/);
  assert.match(source, /Verify the exact attested candidate before any production mutation/);
  assert.match(source, /EXPECTED_MANIFEST_SHA256/);
  assert.match(source, /steps\.attested\.outputs\.build_run_id/);
  const buildGate = workflow('execution-verification-gate.yml');
  assert.match(buildGate, /build_web:[\s\S]*?needs: verify[\s\S]*?flutter build web --release[\s\S]*?execution_safety:[\s\S]*?needs: build_web/);
  const testGate = workflow('test-verification-gate.yml');
  assert.match(testGate, /final_governance:[\s\S]*?needs: verify[\s\S]*?verify_constitution_governance\.py[\s\S]*?verify_web_candidate\.py final/);
  assert.match(source, /needs\.deploy_firestore\.result == 'success'/);
});

test("execution policy defines ordered review, verification, testing, build, deployment and closure stages", () => {
  const policy = read("docs/governance/DEPLOYMENT_APPROVAL_POLICY.md");
  const stages = [
    "Intake and scope review",
    "Source and change review",
    "Preflight verification",
    "Static and policy verification",
    "Build stage",
    "Test stage",
    "Final governance, release readiness and authorization",
    "Production deployment",
    "Post-deployment verification and closure",
  ];
  let previous = -1;
  for (const stage of stages) {
    const current = policy.indexOf("**" + stage + ":**");
    assert.ok(current > previous, "Execution stage is missing or out of order: " + stage);
    previous = current;
  }
  assert.match(policy, /Superseded SHA runs may finish and preserve evidence/);
  assert.match(policy, /explicit, version-controlled allowlist/);
});


test("eight-step execution cycle and eight governing controls are present in all agent and execution policies", () => {
  const expectedSteps = [
    "الاستلام والفحص الدستوري",
    "تحليل الأثر وخطة التنفيذ",
    "اعتماد النطاق وفتح البوابات",
    "التنفيذ على المصدر الوحيد",
    "التحقق الساكن والحوكمي الأولي والأمني قبل البناء",
    "البناء والاختبارات",
    "التدقيق الحوكمي النهائي وجاهزية الإصدار والقبول والنشر الآلي المصرح",
    "التحقق اللاحق والتوثيق والإغلاق",
  ];
  const expectedControls = [
    "سيادة الدستور",
    "مصدر ومستودع وفرع واحد",
    "إلزام جميع المشاركين",
    "عزل الأدلة بالـSHA",
    "صدق الحالات والإثبات",
    "ترتيب البوابات ومنع السباق",
    "حماية الإنتاج والسلطة المالية",
    "سجل موحد ومزامنة قابلة للتدقيق",
  ];
  for (const file of [
    "AGENTS.md",
    "docs/governance/EXECUTION_GOVERNANCE_AND_SYNC_POLICY_2026-12-10.md",
    "docs/governance/DEPLOYMENT_APPROVAL_POLICY.md",
  ]) {
    const source = read(file);
    for (const heading of expectedSteps) assert.ok(source.includes("**" + heading + ":**"), file + " missing execution step " + heading);
    for (const heading of expectedControls) assert.ok(source.includes("**" + heading + ":**"), file + " missing governing control " + heading);
  }
});

test("isolated identity transport diagnostics advance independently, never replace full fan-out interlock", () => {
  const source = workflow("execution-verification-gate.yml");
  const lane = source.slice(source.indexOf("  independent_firebase_identity_transport:"));
  assert.ok(lane.length > 0);
  assert.match(lane, /^    needs: verify$/m);
  assert.match(lane, /^    if: needs\.verify\.result == 'success'$/m);
  assert.match(lane, /fail-fast: false/);
  assert.match(lane, /lane: \[firebase-auth, firebase-admin-sdk-firestore\]/);
  assert.match(lane, /persist-credentials: false/);
  assert.match(lane, /test "\$GITHUB_REF" = refs\/heads\/main/);
  assert.match(lane, /test "\$GITHUB_SHA" = "\$SHA"/);
  assert.match(lane, /test "\$\(git rev-parse HEAD\)" = "\$SHA"/);
  assert.match(lane, /test "\$\(gh api "repos\/\$REPOSITORY\/commits\/main" --jq \.sha\)" = "\$SHA"/);
  assert.match(lane, /firebase-auth\) suite=tool\/isolated_firebase_auth_preflight\.test\.cjs/);
  assert.match(lane, /firebase-admin-sdk-firestore\) suite=tool\/isolated_firebase_admin_sdk_preflight\.test\.cjs/);
  assert.match(lane, /firebase-auth\) launcher=scripts\/run-isolated-firebase-auth\.sh/);
  assert.match(lane, /firebase-admin-sdk-firestore\) launcher=scripts\/run-isolated-firebase-admin-sdk-firestore\.sh/);
  assert.equal((lane.match(/BLOCKED_UNREVIEWED_TRANSPORT; exit 78/g) || []).length, 2);
  assert.doesNotMatch(lane, /continue-on-error|release_authorized=true|x-mood-test-receipt|emulators:(?:exec|start)/);
  const broad = source.slice(source.indexOf("  execution_safety:"), source.indexOf("  independent_source_validation:"));
  assert.match(broad, /run: node functions\/scripts\/verify-local-emulator-launch\.cjs/);
  assert.doesNotMatch(broad, /continue-on-error|\|\| true|exit 0/);
  assert.match(workflow("test-verification-gate.yml"), /github\.event\.workflow_run\.conclusion == 'success'/);
});

function assertIndependentDiagnosticFanout(source) {
  // Parse exact top-level job boundaries, not nested steps or comments.
  const jobs = [...source.matchAll(/^  ([a-z_]+):\s*$/gm)].map(m=>({name:m[1],start:m.index}));
  const lanes = jobs.filter(j=>j.name.startsWith("independent_"));
  const expected = ["independent_source_validation","independent_profile_widget","independent_store_widget",
    "independent_advertising_widget","independent_inbox_widget","independent_room_widget",
    "independent_safety_widget","independent_direct_chat_state","independent_incoming_call_route",
    "independent_support_entry_widget","independent_notification_ui_widget","independent_discovery_ui_widget","independent_room_renewal_widget",
    "independent_firestore_rules","independent_firestore_privacy_business","independent_firebase_identity_transport"];
  for (const name of expected) assert.ok(lanes.some(l=>l.name===name), "missing independent lane: "+name);
  assert.match(source, /^permissions:\n  actions: read\n  contents: read\n/m);
  for (const lane of lanes) {
    const end = jobs.find(j=>j.start>lane.start)?.start ?? source.length;
    const block=source.slice(lane.start,end);
    assert.match(block, /^    needs: verify$/m, lane.name);
    assert.match(block, /^    if: needs\.verify\.result == 'success'$/m, lane.name);
    assert.match(block, /ref: [$][{][{] github\.event\.workflow_run\.head_sha [}][}]/);
    assert.match(block, /persist-credentials: false/);
    assert.match(block, /test "\$\(git rev-parse HEAD\)" = "\$SHA"/);
    assert.match(block, /test "\$\(gh api "repos\/\$REPOSITORY\/commits\/main" --jq \.sha\)" = "\$SHA"/);
    assert.doesNotMatch(block, /continue-on-error|release_authorized=true|secrets\.|firebase deploy|gcloud |x-mood-test-receipt|actions\/download-artifact/);
    assert.doesNotMatch(block, /^    permissions:/m);
  }
  const build=source.slice(source.indexOf("  build_web:"),source.indexOf("  execution_safety:"));
  assert.match(build,/^    needs: verify$/m);
  assert.match(build,/^    if: needs\.verify\.result == 'success'$/m);
  assert.doesNotMatch(build,/continue-on-error/);
  const broad=source.slice(source.indexOf("  execution_safety:"),source.indexOf("  independent_source_validation:"));
  assert.match(broad,/^    needs: build_web$/m);
  assert.doesNotMatch(broad,/continue-on-error|^    if:/m);
}

test("all independent diagnostic lanes follow successful exact static verification; required build and release remain gates", () => {
  const source=workflow("execution-verification-gate.yml");
  assert.doesNotThrow(()=>assertIndependentDiagnosticFanout(source));
  const lane=source.indexOf("  independent_source_validation:");
  const prefix=source.slice(0,lane), tail=source.slice(lane);
  for (const mutate of [
    t=>t.replace("needs: verify","needs: build_web"),
    t=>t.replace("if: needs.verify.result == 'success'","if: always()"),
    t=>t.replace(/ref: [$][{][{] github\.event\.workflow_run\.head_sha [}][}]/,"ref: main"),
    t=>t.replace("persist-credentials: false","persist-credentials: true"),
    t=>t.replace('test "$(git rev-parse HEAD)" = "$SHA"','true'),
    t=>t.replace('test "$(gh api "repos/$REPOSITORY/commits/main" --jq .sha)" = "$SHA"','true'),
    t=>t.replace(/GH_TOKEN: [$][{][{] github\.token [}][}]/,"GH_TOKEN: "+String.fromCharCode(36)+"{{ secrets.PRODUCTION_TOKEN }}"),
    t=>t.replace("run: npm ci","continue-on-error: true\n        run: npm ci"),
  ]) assert.throws(()=>assertIndependentDiagnosticFanout(prefix+mutate(tail)));
  assert.throws(()=>assertIndependentDiagnosticFanout(source.replace("    needs: build_web","    needs: verify")));
  assert.match(workflow("test-verification-gate.yml"),/github\.event\.workflow_run\.conclusion == 'success'/);
});
