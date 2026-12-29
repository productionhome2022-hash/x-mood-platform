const test=require("node:test");const assert=require("node:assert/strict");const fs=require("node:fs");const path=require("node:path");const repoRoot=path.resolve(__dirname,"../..");
// The authoritative pointer and scope are checked together; the README is never
// a source of policy or a constitutional mirror.
function operativeConstitution() {
  const agents = fs.readFileSync(path.join(repoRoot,"AGENTS.md"),"utf8");
  const scope = JSON.parse(fs.readFileSync(path.join(repoRoot,"scripts/approved_authority_scope.json"),"utf8"));
  const pointer = agents.match(/^\*\*Supreme Constitution:\*\* (docs\/governance\/X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-\d{4}-\d{2}-\d{2}-APPROVED(?:-\d{3,})?\.md)$/m);
  const release = agents.match(/^\*\*Release:\*\* (X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-\d{8}-APPROVED-\d{3,})$/m);
  assert.ok(pointer && release, "one canonical Constitution pointer and release must exist");
  assert.equal(agents.match(/^\*\*Supreme Constitution:\*\*/gm).length,1);
  assert.equal(agents.match(/^\*\*Release:\*\*/gm).length,1);
  assert.equal(release[1],scope.release,"authority scope must match AGENTS");
  const bytes=fs.readFileSync(path.join(repoRoot,pointer[1]));
  const hash=require("node:crypto").createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");
  assert.equal(hash,scope.approved_blob,"operative source must match the approved Git blob");
  const text=bytes.toString("utf8");
  assert.ok(text.includes("**معرّف الإصدار:** "+release[1]));
  assert.ok(text.includes("**المسار الرسمي لهذا الإصدار:** "+pointer[1]));
  return {text,release:release[1],pointer:pointer[1]};
}
test("operative Constitution is the sole role terminology source, including scoped roles",()=>{
  const {text}=operativeConstitution();
  const roleClause=text.split("\n").find(line=>line.includes("تكون المسميات الرسمية للأدوار، بصيغتها الإنجليزية"));
  assert.ok(roleClause, "official role registry is required");
  const names=[...roleClause.split("وتعد هذه الصيغ")[0].matchAll(/\*\*([^*]+)\*\*/g)].map(m=>m[1]);
  assert.deepEqual(names,["Super Owner","Admin","Media Admin","Digital Technology Admin","Moderator","Advertising Representative","General Production Supervisor","Team Production Supervisor","Production Quality Reviewer"]);
  assert.match(roleClause,/\*\*Owner\*\*[^\n]*لا تنشئ دوراً إدارياً عاماً مستقلاً/);
  assert.match(roleClause,/\*\*Legal Administrative Supervisor\*\*[^\n]*ليس دوراً رسمياً مستقلاً/);
  assert.match(roleClause,/\*\*Product Room Owner\*\*[^\n]*ولا يعد دوراً إدارياً عاماً/);
  assert.match(text,/\*\*Super Owner\*\* هو المسمى الرسمي الوحيد لصاحب السلطة السيادية العليا والمالك/);
  for (const pattern of [/Super Admin Owner/i,/Super Admin/i,/السوبر أدمن/i,/سوبر أدمن/i,/السوبر اونر/i,/سوبر اونر/i]) assert.doesNotMatch(text,pattern);
  assert.match(text,/Production Home Company/);
  assert.match(text,/BetaCoins/);
  // Preserve historical product evidence, without asserting its contents are current policy.
  const former=fs.readFileSync(path.join(repoRoot,"docs/MAWADDA_PRODUCT_CONSTITUTION.md"),"utf8");
  assert.match(former,/HISTORICAL PRODUCT RECORD.*NON-OPERATIVE/);
});
test("README remains an independent product overview rather than a governance source",()=>{
  const readme=fs.readFileSync(path.join(repoRoot,"README.md"),"utf8");
  const current=operativeConstitution();
  assert.match(readme,/^# X-MOOD PLATFORM\s*$/m);
  assert.match(readme,/الهوية والرؤية/);
  assert.doesNotMatch(readme,/CONSTITUTIONAL_VERSION_IDENTITY_START|\*\*معرّف الإصدار(?: المعتمد)?:\*\*|docs\/governance\/|docs\/MAWADDA_CANONICAL_ADMIN_TERMINOLOGY\.md/);
  assert.ok(!readme.includes(current.text), "README must not embed the Constitution");
  assert.ok(!readme.includes(current.release) && !readme.includes(current.pointer), "README must not become an authority pointer");
  assert.match(current.text,/يحظر بعد النفاذ نسخ الدستور أو مزامنة نصه أو هويته الإصدارية أو ختمه أو أحكامه التنفيذية مع README\.md/);
});
test("historical reward helper is subordinate and operative Constitution governs verification cycles",()=>{
  const readme=fs.readFileSync(path.join(repoRoot,"README.md"),"utf8");
  const p="docs/governance/VERIFICATION_REWARD_POLICY_2026-12-08.md";
  assert.ok(!readme.includes(p),"README must not promote the superseded helper as a current authority");
  const historical=fs.readFileSync(path.join(repoRoot,p),"utf8");
  assert.match(historical,/HISTORICAL\s*\/\s*SUPERSEDED/);
  assert.match(historical,/three calendar months/);
  const {text}=operativeConstitution();
  // Match controlling language, not volatile article numbers or old document filenames.
  assert.match(text,/500 BetaCoins[^\n]*90 يوماً كاملة/);
  assert.match(text,/72 ساعة[^\n]*Super Owner/);
  assert.match(text,/مكافأة كل دورة بيومترية مقبولة هي 1,500 BetaCoins/);
  assert.match(text,/30 يوماً كاملة[^\n]*دورة تجديد بيومترية/);
});
