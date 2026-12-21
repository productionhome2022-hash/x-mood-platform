const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const root = path.resolve(__dirname, "..");
const read = relative => fs.readFileSync(path.join(root, relative), "utf8");
const constitutionPath = "docs/governance/X-MOOD_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-21.md";
const release = "X-MOOD-PLATFORM-SUPREME-CONSTITUTION-20261221-APPROVED-01";

test("approved Constitution defines continuous parallel application tracks and Production identity", () => {
  const constitution = read(constitutionPath);
  for (const phrase of [
    "معتمد ونافذ",
    "بيئة الإنتاج الفعلية ومعرّفاتها ومواردها الأصلية",
    "Web/PWA وAndroid Native وiOS Native بالتوازي",
    "المسارات الهندسية الستة الملزمة",
    "المبادئ التسعة عشر للتنفيذ المتوازي والإغلاق",
    "المزود نفسه هو الحاكم",
    "يتوقف العمل بالسياسة القائمة بكاملها",
    release,
  ]) assert.ok(constitution.includes(phrase), "Missing constitutional requirement: " + phrase);
  assert.doesNotMatch(constitution, /بعد قبول المرحلة الأولى|المرحلة الثانية فقط|المرحلة الثالثة|frozen pending/i);
});

test("README and Constitution are byte-identical", () => {
  assert.equal(read("README.md"), read(constitutionPath));
});

test("verified Firebase Production identities and explicit iOS plist blocker are recorded", () => {
  const constitution = read(constitutionPath);
  const firebase = read("docs/FIREBASE_PROJECT_CONFIGURATION.md");
  assert.ok(constitution.includes("mawda-app-2026"));
  assert.ok(constitution.includes("1:697303475139:android:0aad1a52d2276f273ed376"));
  assert.ok(constitution.includes("1:697303475139:ios:7be58cfe1ac9c4c23ed376"));
  assert.ok(firebase.includes("mawda-platform-nonprod-2026"));
  assert.ok(firebase.includes("not a valid Production iOS configuration"));
  assert.ok(constitution.includes("Storage Bucket ID غير مثبت"));
});

test("parallel platform quality remains independently gated by evidence", () => {
  const constitution = read(constitutionPath);
  assert.ok(constitution.includes("لا يجوز تجميد التطوير أو الإصلاح أو البناء أو الاختبار لأي مسار"));
  assert.ok(constitution.includes("لا يجوز إعلان توافق جهاز أو متصفح أو نظام لم يُختبر فعلياً"));
  assert.ok(constitution.includes("لا تعلن PASS دون دليل"));
});
