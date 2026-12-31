const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const root = path.resolve(__dirname, "..");
const read = relative => fs.readFileSync(path.join(root, relative), "utf8");
const { execFileSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const legacyPath = "docs/governance/X-MOOD_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-21.md";
const legacyRelease = "X-MOOD-PLATFORM-SUPREME-CONSTITUTION-20261221-APPROVED-05";
const frozenDraftPath = "docs/governance/drafts/X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-2026-12-29-DRAFT.md";
const frozenDraftBlob = "94cb5a5f9d1cf11b434e7d0c20b13c8e5999492b";
const frozenDraftCommit = "f03b78d3914ffe626d33685489fa99712476cf2b";
const frozenDraftArchive = "docs/governance/archive/X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-2026-12-29-DRAFT-156-HISTORICAL-NON-OPERATIVE.md";
const gitRead = (commit, relative) => execFileSync("git", ["show", commit + ":" + relative], {cwd: root, maxBuffer: 16 * 1024 * 1024});
const exists = relative => fs.existsSync(path.join(root, relative));
function oneHeader(text, name) {
  const header = text.split("<!-- CONSTITUTIONAL_VERSION_IDENTITY_END -->", 1)[0];
  const found = [...header.matchAll(new RegExp("^\\*\\*" + name + ":\\*\\*\\s*([^\\r\\n]+)$", "gm"))];
  assert.equal(found.length, 1, "Expected one identity field: " + name);
  return found[0][1].trim();
}
function resolvePointer(agents) {
  const fields = name => [...agents.matchAll(new RegExp("^\\*\\*" + name + ":\\*\\* ([^\\r\\n]+)$", "gm"))];
  const paths = fields("Supreme Constitution");
  const releases = fields("Release");
  assert.equal(paths.length, 1, "Exactly one canonical authority path");
  assert.equal(releases.length, 1, "Exactly one canonical authority release");
  const authority = { path: paths[0][1], version: releases[0][1] };
  if (authority.path === legacyPath && authority.version === legacyRelease) return { ...authority, mode: "legacy" };
  const m = authority.path.match(/^docs\/governance\/X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-(\d{4}-\d{2}-\d{2})-APPROVED(?:-(\d{3,}))?\.md$/);
  assert.ok(m, "Unknown/draft constitutional authority is not an operative path");
  const v = authority.version.match(/^X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-(\d{8})-APPROVED-(\d{3,})$/);
  assert.ok(v, "Invalid approved edition identifier");
  assert.equal(v[1], m[1].replace(/-/g, ""), "Path/release date mismatch");
  assert.equal(v[2], m[2] || "001", "Path/release revision mismatch");
  return { ...authority, mode: "approved" };
}
function blobSha(content) {
  const bytes = Buffer.from(content, "utf8");
  return createHash("sha1").update("blob " + bytes.length + "\0").update(bytes).digest("hex");
}
function productReadme(readme, constitution) {
  assert.notEqual(readme, constitution, "Approved-mode README must not mirror the constitution");
  assert.ok(readme.includes("X-MOOD PLATFORM"), "Official product name required");
  assert.doesNotMatch(readme, /^(?:#+ )?(?:المادة\s+\d|الباب\s+\d)|CONSTITUTIONAL_VERSION_IDENTITY_(?:START|END)|X-MOOD-PLATFORM-SUPREME-.*-APPROVED-|GitHub\s+Issue\s*#?102|mawda-app-2026|697303475139|MAWDDA?_PRODUCTION_/im, "README must not contain constitutional structure, operational records or protected production identifiers");
}
const authority = resolvePointer(read("AGENTS.md"));
const constitutionPath = authority.path;
test("canonical pointer fails closed on draft, duplicates, wrong release and dates", () => {
  const p = (file, version) => "**Supreme Constitution:** " + file + "\n**Release:** " + version;
  assert.equal(resolvePointer(p(legacyPath, legacyRelease)).mode, "legacy");
  const file = "docs/governance/X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-2026-12-29-APPROVED.md";
  const release = "X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-20261229-APPROVED-001";
  assert.equal(resolvePointer(p(file, release)).mode, "approved");
  const successor = file.replace("-APPROVED.md", "-APPROVED-002.md");
  const nextRelease = release.replace(/001$/, "002");
  assert.equal(resolvePointer(p(successor, nextRelease)).mode, "approved");
  assert.throws(() => resolvePointer(p(successor, release)));
  assert.throws(() => resolvePointer(p(file, nextRelease)));
  assert.throws(() => resolvePointer(p(frozenDraftPath, release)));
  assert.throws(() => resolvePointer(p(file, legacyRelease)));
  assert.throws(() => resolvePointer(p(file, release.replace("20261229", "20261230"))));
  assert.throws(() => resolvePointer(p(file, release) + "\n" + p(file, release)));
  assert.throws(() => resolvePointer(p(legacyPath, release)));
});
if (authority.mode === "legacy") {
  // Before the authorized transition the original checks remain unchanged.
test("approved Constitution defines Web/PWA-first acceptance and preserves Production identity", () => {
  const constitution = read(constitutionPath);
  const releaseMatch = constitution.slice(0, 3000).match(/^\*\*معرّف الإصدار المعتمد:\*\*\s*([A-Z0-9-]+)\s*$/m);
  assert.ok(releaseMatch, "The current release identifier must be read from the Constitution header");
  const release = releaseMatch[1];
  for (const phrase of [
    "معتمد ونافذ",
    "بيئة الإنتاج الفعلية ومعرّفاتها ومواردها الأصلية",
    "إصلاح المنصة وواجهاتها وموقع الويب وPWA أولاً",
    "تُستأنف أعمال Android Native وiOS Native بعد اعتماد قبول الواجهة المتجاوبة",
    "XMOOD_RESPONSIVE_UI_ACCEPTANCE_APPROVED",
    "المبادئ التسعة عشر للتنفيذ المتوازي والإغلاق",
    "المزود نفسه هو الحاكم",
    "يتوقف العمل بالسياسة القائمة بكاملها",
    "الحظر النهائي للهوية السابقة وإزالة آثارها ومنع عودتها",
    "الحصرية المطلقة للهوية الحالية وحظر الهوية السابقة",
    "حظر التطبيقات والواجهات والشاشات والأصول السابقة",
    "الجرد الشامل والحذف والإزالة والاستبدال الإلزامي",
    "الاستثناءات التاريخية والقانونية والمعرفات التقنية المحمية",
    "منع العودة والاختبارات الحوكمية الإلزامية",
    "قبول الهوية والشاشات وإغلاق ملف الهوية السابقة",
    "يُحظر حظراً صريحاً ونهائياً",
    "حذف كل شعار أو رمز أو صورة أو أصل أو ملف أو نص أو مكوّن سابق",
    "HISTORICAL — NON-OPERATIVE — DO NOT USE FOR IMPLEMENTATION",
    release,
  ]) assert.ok(constitution.includes(phrase), "Missing constitutional requirement: " + phrase);
  assert.ok(constitution.includes("1:697303475139:ios:7be58cfe1ac9c4c23ed376"));
  assert.ok(constitution.includes("1:697303475139:android:0aad1a52d2276f273ed376"));
});

test("README and Constitution are byte-identical", () => {
  assert.equal(read("README.md"), read(constitutionPath));
});

test("approval timestamp is identical in the Constitution header and the dynamically located operative article", () => {
  const constitution = read(constitutionPath);
  const header = constitution.split("\n").slice(0, 30).join("\n");
  const articleHeadings = [...constitution.matchAll(/^## المادة (\d+):.*$/gm)];
  const sealPattern = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z\s*\(UTC\).*?\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}\s*\(Asia\/Damascus\)/s;
  const sealSections = articleHeadings.map((heading, index) => constitution.slice(heading.index, articleHeadings[index + 1]?.index ?? constitution.length)).filter(section => sealPattern.test(section));
  assert.equal(sealSections.length, 1, "Exactly one current article must carry the approval seal");
  const headerPattern = /(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z)\s*\(UTC\)\s*=\s*(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2})\s*\(Asia\/Damascus\)/;
  const articlePattern = /(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z)\s*\(UTC\).*?(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2})\s*\(Asia\/Damascus\)/s;
  const headerStamp = header.match(headerPattern);
  const articleStamp = sealSections[0]?.match(articlePattern);
  assert.ok(headerStamp, "Header must contain one paired seal");
  assert.ok(articleStamp, "The dynamically located approval article must contain one UTC/Damascus timestamp pair");
  assert.deepEqual(articleStamp.slice(1), headerStamp.slice(1));
});

test("verified Firebase Production identities and explicit iOS plist blocker are recorded without requesting identifiers", () => {
  const constitution = read(constitutionPath);
  const firebase = read("docs/FIREBASE_PROJECT_CONFIGURATION.md");
  assert.ok(constitution.includes("mawda-app-2026"));
  assert.ok(constitution.includes("1:697303475139:android:0aad1a52d2276f273ed376"));
  assert.ok(constitution.includes("1:697303475139:ios:7be58cfe1ac9c4c23ed376"));
  assert.ok(firebase.includes("mawda-platform-nonprod-2026"));
  assert.ok(firebase.includes("not a valid Production iOS configuration"));
  assert.ok(constitution.includes("Storage Bucket ID غير مثبت"));
});

test("Native repairs and production builds remain deferred until documented UI acceptance", () => {
  const constitution = read(constitutionPath);
  assert.ok(constitution.includes("لا يبدأ تعديل ملفات Android Native أو iOS Native قبل اجتياز بوابة قبول Web/PWA"));
  assert.ok(constitution.includes("لا ينفذ خلال فترة التأجيل أي Android Native build أو test"));
  assert.ok(constitution.includes("لا ينفذ خلال فترة التأجيل أي iOS Native build أو test"));
  assert.ok(constitution.includes("لا تعلن PASS دون دليل"));
});

} else {
  const constitution = read(constitutionPath);
  test("approved pointer resolves through committed authority and verifies exact source identities", () => {
    const resolved = JSON.parse(execFileSync("python3", ["scripts/verify_approved_adoption.py", "--resolve", "HEAD"], { cwd: root, encoding: "utf8" }));
    assert.equal(resolved.status, "approved-operative-pointer", "No candidate/draft or unverified pointer accepted");
    assert.equal(resolved.path, constitutionPath);
    assert.equal(resolved.version, authority.version);
    assert.equal(resolved.blob_sha, blobSha(constitution), "Working authority must equal committed authority");
    assert.match(resolved.main_sha, /^[0-9a-f]{40}$/);
    assert.ok(resolved.chapters > 0 && resolved.articles > 0 && resolved.definitions > 0 && resolved.references > 0);
    // The original approved source remains independently pinned forever. Once
    // a new draft occupies the canonical path, the old source must be archived
    // byte-for-byte rather than freezing the editable draft path permanently.
    const original = gitRead(frozenDraftCommit, frozenDraftPath);
    assert.equal(blobSha(original), frozenDraftBlob, "Original owner-pinned source Commit/Blob mismatch");
    const canonical = exists(frozenDraftPath) ? fs.readFileSync(path.join(root, frozenDraftPath)) : null;
    if (exists(frozenDraftArchive)) {
      const archived = fs.readFileSync(path.join(root, frozenDraftArchive));
      assert.deepEqual(archived, original, "Historical DRAFT-156 archive must preserve exact bytes");
      assert.deepEqual(gitRead(resolved.main_sha, frozenDraftArchive), original, "Historical archive must be committed at verified main");
    } else if (resolved.draft_history_retirement) {
      const retirement = resolved.draft_history_retirement;
      assert.equal(retirement.scope, "REMOVE_ALL_CONSTITUTIONAL_DRAFT_FILES_AFTER_EFFECT_KEEP_IMMUTABLE_HISTORY");
      const prior = retirement.files.find(row => row.path === frozenDraftArchive);
      assert.ok(prior, "Retirement record must include exact DRAFT-156 historical path");
      assert.deepEqual(gitRead(retirement.base_main_commit, frozenDraftArchive), original, "Retired DRAFT-156 physical archive must match its immutable prior tree");
      assert.deepEqual(gitRead(prior.source_commit, prior.source_path), original, "Retired draft must remain exact in immutable source Commit");
      assert.equal(blobSha(original), prior.blob);
      assert.equal(canonical, null, "Retirement must leave no canonical active draft");
      // Retirement removed the exact historical files at its commit. A later
      // review-only draft is independently validated below, never operative.
      if (resolved.active_draft) {
        assert.equal(resolved.active_draft.status, "draft-not-operative");
        assert.ok(!retirement.files.some(row => row.path === resolved.active_draft.path),
          "A retired historical draft must not be restored");
      }
    } else {
      assert.deepEqual(canonical, original, "Missing immutable DRAFT-156 archive after source advancement without explicit retirement");
    }
    // Independently check the currently approved edition's real source, even
    // after a successor replaces the operative pointer.
    assert.match(resolved.source_commit, /^[0-9a-f]{40}$/);
    assert.match(resolved.source_blob, /^[0-9a-f]{40}$/);
    const sourcePath = oneHeader(constitution, "مسار الإصدار المصدر");
    assert.match(sourcePath, /^docs\/governance\/drafts\/X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-\d{4}-\d{2}-\d{2}-DRAFT\.md$/);
    assert.equal(oneHeader(constitution, "بصمة Commit المصدر"), resolved.source_commit);
    assert.equal(oneHeader(constitution, "بصمة Blob المصدر"), resolved.source_blob);
    const approvedSource = gitRead(resolved.source_commit, sourcePath);
    assert.equal(blobSha(approvedSource), resolved.source_blob, "Current approved source Commit/Blob mismatch");
    if (canonical && blobSha(canonical) !== resolved.source_blob) {
      assert.ok(resolved.active_draft, "Advanced canonical draft must resolve independently as non-operative");
    }
    if (resolved.active_draft) {
      const active = resolved.active_draft;
      assert.equal(active.status, "draft-not-operative");
      assert.equal(active.main_sha, resolved.main_sha);
      assert.match(active.document_commit_sha, /^[0-9a-f]{40}$/);
      assert.match(active.blob_sha, /^[0-9a-f]{40}$/);
      assert.match(active.path, /^docs\/governance\/drafts\/X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-\d{4}-\d{2}-\d{2}-DRAFT\.md$/);
      const activeBytes = fs.readFileSync(path.join(root, active.path));
      assert.equal(blobSha(activeBytes), active.blob_sha, "Resolved active draft blob mismatch");
      assert.deepEqual(gitRead(resolved.main_sha, active.path), activeBytes, "Active draft must match verified main");
      assert.deepEqual(gitRead(active.document_commit_sha, active.path), activeBytes, "Active draft edit Commit/Blob mismatch");
      assert.equal(oneHeader(activeBytes.toString("utf8"), "معرّف الإصدار"), active.version);
      assert.match(active.version, /^X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-\d{8}-DRAFT-\d{3,}$/);
      assert.notEqual(active.version, resolved.version);
      assert.ok(active.chapters > 0 && active.articles > 0 && active.definitions > 0 && active.references > 0);
    }
  });
  test("approved Constitution preserves Production identity and staged acceptance gates", () => {
    for (const phrase of [
      "Web/PWA أولاً، ثم Android Native بعد قبول Web/PWA، ثم iOS Native بعد قبول Android",
      "معرفات الإنتاج الحقيقية",
      "معرفاً لا يثبت أنه معرف إنتاجي حقيقي",
      "مزود البنية السحابية أو الخدمة الخارجية صاحب القرار",
      "ولا يعد إذن المزود تفويضاً مالياً",
      "يحظر اختلاق أي معرف",
      "يجب أن يفشل التدقيق أو يوقف البوابة المتأثرة",
      "ولا تعد الحالة SKIPPED أو PENDING أو NOT RUN أو BLOCKED نجاحاً",
      "فور صدور قرار الاعتماد الصريح وبدء نفاذ الدستور",
      "وإيقاف حجيتها التنفيذية عند النفاذ",
      "دون محو السجل السابق",
      "هوية العرض القديمة",
      "يُحظر اختصار الاسم",
      "ما لم يجر التحقق فعلياً",
      "أي فشل أو إلغاء أو تخطٍّ أو نتيجة مفقودة أو اختلاف SHA يمنع النشر",
      "mawda-app-2026",
      "697303475139",
      "1:697303475139:ios:7be58cfe1ac9c4c23ed376",
      "1:697303475139:android:0aad1a52d2276f273ed376",
      "1:697303475139:web:8869603bda6f1a3c3ed376",
      "https://x-mood-platform.web.app",
      "لم يثبت اسم أو معرف Bucket إنتاجي قابل للاستخدام",
      "غير مطابق للإعداد الإنتاجي الرسمي الكامل",
      "يحظر استخدام الملف الحالي في أي بناء أو إصدار iOS Production",
      "يظل التنفيذ الهندسي لتطبيق Android Native مجمداً",
      "يظل التنفيذ الهندسي لتطبيق iOS Native مجمداً",
      "وفتح المرحلة الثالثة بموافقة Super Owner الصريحة",
      "وصدور موافقة Super Owner الصريحة على فتح المرحلة الثانية",
    ]) assert.ok(constitution.includes(phrase), "Missing operative constitutional requirement: " + phrase);
  });
  test("README is product-only, independently checked after transition", () => {
    assert.ok(constitution.includes("يحظر بعد النفاذ نسخ الدستور أو مزامنة نصه"));
    assert.ok(constitution.includes("يحظر تضمين المحتوى التعريفي العام معرفات تقنية"));
    productReadme(read("README.md"), constitution);
    assert.throws(() => productReadme(constitution, constitution));
    assert.throws(() => productReadme("X-MOOD PLATFORM\nمعرف mawda-app-2026", constitution));
    assert.throws(() => productReadme("X-MOOD PLATFORM\n## المادة 21.1: الحوكمة", constitution));
  });
  test("approval decision is not conflated with the verified publication event", () => {
    const r = JSON.parse(execFileSync("python3", ["scripts/verify_approved_adoption.py", "--resolve", "HEAD"], { cwd: root, encoding: "utf8" }));
    assert.ok(r.approval_utc && r.approval_damascus && r.effect_condition);
    assert.equal(Date.parse(r.approval_utc), Date.parse(r.approval_damascus), "UTC/Damascus represent same decision");
    assert.ok(Number.isFinite(Date.parse(r.approval_utc)));
    assert.ok(constitution.includes(r.approval_utc) && constitution.includes(r.approval_damascus));
    // Publication evidence is enforced by the independent governance gate.
    // Do not fabricate an effective timestamp or declare product readiness here.
  });
}
