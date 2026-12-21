const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const root = path.resolve(__dirname, "..");
const read = relative => fs.readFileSync(path.join(root, relative), "utf8");
const constitutionPath = "docs/governance/X-MOOD_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-21.md";

test("approved Constitution defines Web/PWA-first acceptance and preserves Production identity", () => {
  const constitution = read(constitutionPath);
  const releaseMatch = constitution.slice(0, 3000).match(/^\\*\\*معرّف الإصدار المعتمد:\\*\\*\\s*([A-Z0-9-]+)\\s*$/m);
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
  const articleStamp = sealSections[0]?.[0].match(articlePattern);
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
