
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {resolve} from "node:path";
import assert from "node:assert/strict";

const api=(()=>{
const START = "<!-- CONSTITUTIONAL_VERSION_IDENTITY_START -->";
const END = "<!-- CONSTITUTIONAL_VERSION_IDENTITY_END -->";
const DRAFT_STATUS = "مسودة غير نافذة — لا تصبح دستوراً معتمداً إلا بقرار صريح موثق من Super Owner.";
const CURRENT_AUTHORITY = Object.freeze({
  path:"docs/governance/X-MOOD_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-21.md",
  release:"X-MOOD-PLATFORM-SUPREME-CONSTITUTION-20261221-APPROVED-05",
  blob:"c7798f35563847977526ac223e0fb0c27b5f5a6b",
});
const EXPECTED_PRODUCTION_IDS = Object.freeze([
  "mawda-app-2026",
  "697303475139",
  "1:697303475139:android:0aad1a52d2276f273ed376",
  "1:697303475139:ios:7be58cfe1ac9c4c23ed376",
  "1:697303475139:web:8869603bda6f1a3c3ed376",
  "com.mawdda.platform.app",
]);
function uniqueField(text, name, errors) {
  const prefix = "**"+name+":**";
  const hits = text.split("\n").filter(l => l.startsWith(prefix));
  if (hits.length !== 1) { errors.push("Missing/duplicate field: "+name); return ""; }
  return hits[0].slice(prefix.length).trim();
}
function verifyDamascusPair(damascus, utc, errors, label) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/.test(damascus) ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(utc)) {
    errors.push("Invalid ISO 8601 timestamp pair: "+label); return;
  }
  const t = new Date(utc), actual = new Date(damascus);
  if (!Number.isFinite(+t) || !Number.isFinite(+actual) || +t !== +actual) {
    errors.push("UTC/Asia-Damascus timestamp mismatch: "+label); return;
  }
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB",{
    timeZone:"Asia/Damascus",year:"numeric",month:"2-digit",day:"2-digit",
    hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"
  }).formatToParts(t).map(({type,value})=>[type,value]));
  const local = parts.year+"-"+parts.month+"-"+parts.day+"T"+parts.hour+":"+parts.minute+":"+parts.second;
  if (damascus.slice(0,19)!==local) errors.push("Timestamp does not use actual Asia/Damascus offset: "+label);
}
function parseHierarchy(text, errors) {
  const byId=new Map(), siblings=new Map(), articles=[], lines=text.split("\n");
  let currentChapter=0,currentArticle="",currentSection=null,articleLines=[];
  const finish=()=>{if(currentSection){currentSection.body=articleLines.join("\n");articles.push(currentSection);}currentSection=null;articleLines=[];};
  const add=(id,line)=>{
    if(byId.has(id)){errors.push("Duplicate definition "+id+" at line "+line);return;}
    byId.set(id,line);
    const p=id.split("."),n=Number(p.pop()),key=p.join(".");
    if(!siblings.has(key))siblings.set(key,[]);
    siblings.get(key).push(n);
    if(key.includes(".")&&!byId.has(key))errors.push("Missing or forward parent "+key+" at line "+line);
  };
  const definitionPattern=/^\s*(?:#{1,6}\s+(?:المادة\s+)?)?(\d+(?:\.\d+)+)(?=[.:\s])/;
  for(let i=0;i<lines.length;i++){
    const line=lines[i],chapter=line.match(/^# الباب (\d+):\s*(\S.*)$/);
    if(chapter){finish();const n=Number(chapter[1]);if(n!==currentChapter+1)errors.push("Chapter sequence broken at line "+(i+1));currentChapter=n;currentArticle="";continue;}
    const article=line.match(/^## المادة (\d+\.\d+):\s*(\S.*)$/);
    if(article){finish();currentArticle=article[1];if(Number(currentArticle.split(".")[0])!==currentChapter)errors.push("Article outside chapter at line "+(i+1));add(currentArticle,i+1);currentSection={id:currentArticle,title:article[2],line:i+1,body:""};continue;}
    if(currentSection)articleLines.push(line);
    const match=line.match(definitionPattern);
    if(match){const id=match[1];if(!currentArticle||!id.startsWith(currentArticle+"."))errors.push("Numbered clause outside current article: "+id+" at line "+(i+1));add(id,i+1);}
    else if(/^## المادة\s/.test(line)||/^# الباب\s/.test(line))errors.push("Malformed constitutional heading at line "+(i+1));
  }
  finish();
  for(const [key,nums] of siblings)if(nums.some((n,i)=>n!==i+1))errors.push("Sibling numbering gap/out-of-order under "+key);
  if(!currentChapter||!articles.length)errors.push("No hierarchical chapters/articles");
  let references=0, technical=0;
  for(let i=0;i<lines.length;i++){
    let line=lines[i],m=line.match(definitionPattern);
    if(m)line=line.slice(m[0].length);
    for(const hit of line.matchAll(/\b\d+(?:\.\d+)+\b/g)){
      const before=line.slice(Math.max(0,hit.index-26),hit.index), after=line.slice(hit.index+hit[0].length);
      const technicalContext=/(?:\b(?:A?GPL|LGPL)-|\bCC BY(?:-[A-Z]{2})* |\bAndroid )$/.test(before) || /^\s+آلاف نجمة(?:\s|$|[،؛.])/.test(after);
      if(technicalContext){technical++;continue;}
      references++;
      if(!byId.has(hit[0]))errors.push("Unresolved dotted reference "+hit[0]+" at line "+(i+1));
    }
  }
  return {chapters:currentChapter,articles,definitions:byId.size,references,technical};
}
function checkCriticalContracts(articles, errors) {
  const article=(title)=>{
    const matches=articles.filter(a=>a.title.trim()===title);
    if(matches.length!==1){errors.push("Critical article missing/duplicate: "+title);return "";}
    return matches[0].body;
  };
  const requireTerms=(title,terms)=>{
    const body=article(title);for(const term of terms)if(!body.includes(term))errors.push("Critical contract missing: "+title+" — "+term);
    return body;
  };
  const ids=requireTerms("سجل معرفات Google Cloud وFirebase وHosting الإنتاجية",EXPECTED_PRODUCTION_IDS);
  const execution=requireTerms("منظومة التتبع التنفيذي وخريطة التنفيذ والتتبع الدستوري",[
    "التحقق الساكن والحوكمي الأولي والأمني قبل البناء","البناء والاختبارات",
    "التدقيق الحوكمي النهائي وجاهزية الإصدار والقبول والنشر الآلي المصرح",
    "التحقق اللاحق والتوثيق والإغلاق","موافقة النشر المستقلة",
  ]);
  const order=["التحقق الساكن والحوكمي الأولي والأمني قبل البناء","البناء والاختبارات","التدقيق الحوكمي النهائي وجاهزية الإصدار والقبول والنشر الآلي المصرح","التحقق اللاحق والتوثيق والإغلاق"].map(t=>execution.indexOf(t));
  if(order.some((x,i)=>i&&x<=order[i-1]))errors.push("Critical execution stages are out of order");
  requireTerms("بوابة مزودي البنية والخدمات الخارجية والفوترة",[
    "ولا يعد إذن المزود تفويضاً مالياً","Super Owner المستقلة والصريحة والمحددة","شروط المزود"
  ]);
  requireTerms("بوابات القبول والنشر والتحقق من الموارد الحية",[
    "التدقيق الحوكمي الأولي قبل البناء","بوابة البناء","بوابة الاختبارات","التدقيق الحوكمي النهائي",
    "بوابة القبول","النشر أو التفعيل الآلي المصرح به","بوابة التحقق بعد التنفيذ"
  ]);
  requireTerms("سياسة تجهيز Android Native والامتثال لجودة Google Play والتوقيع والتوزيع",[
    "لا يبدأ أي من أعمال البناء أو التوقيع أو الاختبار الأصلي","فترة تجميد Android","فتح المرحلة الثانية"
  ]);
  requireTerms("سياسة تجهيز iOS Native وتصحيح هوية Firebase والتوقيع والتوزيع",[
    "ولا يجيز هذا التوثيق تجاوز تجميد iOS Native","فتح المرحلة الثالثة"
  ]);
  requireTerms("تسجيل الخدمات الإنتاجية ومعرفاتها المستقبلية واستمرار البناء قبل التسجيل",[
    "لا يضاف مورد جديد أو يعتمد تشغيلياً إلا بعد تسجيله","ولا ينشر أو يتصل بمورد حي قبل إثبات المعرف والملكية والتفويض"
  ]);
  requireTerms("الاعتماد والنفاذ",[
    "ولا ينشأ الاعتماد أو النفاذ من اكتمال الصياغة",
    "Git Commit SHA وGit Blob SHA","يحدد قرار Super Owner تاريخ ووقت بدء النفاذ",
    "قبل الاعتماد والنفاذ والإذن الصريح اللازم","يحظر بعد النفاذ نسخ الدستور",
    "ولا تشمل المزامنة ملف README.md","ولا يعد اعتماد الدستور بذاته رفعاً للتجميد أو إذناً مالياً",
    "يقتصر تحرير المسودة قبل اعتمادها على نطاق الأمر الصريح الخاص بالتحرير"
  ]);
  requireTerms("الهوية المتجددة للإصدارات الدستورية وتاريخ إنشائها وسجلها التقني",[
    "لا يغير تجديد هوية الإصدار بذاته مضمون الحكم","توقيت دمشق الفعلي",
    "Git Blob SHA","لا يجوز لأداة تجديد الهوية أو مدقق الحوكمة أو أي إجراء آلي تعديل مضمون الأبواب",
    "عند غيابه يوقف الإجراء المتأثر"
  ]);
  return ids.length>0;
}
function inspectCandidate(text,expectedPath) {
  const errors=[];
  if(typeof text!=="string")return{candidateOnly:true,errors:["No text"]};
  if(text.split(START).length!==2||text.split(END).length!==2||!text.startsWith(START)){
    errors.push("Draft identity markers missing, duplicate or not leading");
    return {candidateOnly:true,errors};
  }
  const header=text.slice(text.indexOf(START)+START.length,text.indexOf(END));
  const release=uniqueField(header,"معرّف الإصدار",errors);
  const created=uniqueField(header,"تاريخ إنشاء الإصدار الحالي",errors);
  const edited=uniqueField(header,"تاريخ آخر تعديل لهذا الإصدار",errors);
  const utc=uniqueField(header,"وقت التحرير المقابل بتوقيت UTC",errors);
  const path=uniqueField(header,"المسار الرسمي لهذا الإصدار",errors);
  const status=uniqueField(header,"الحالة",errors);
  if(uniqueField(header,"الاسم الرسمي",errors)!=="X-MOOD PLATFORM")errors.push("Invalid official identity");
  if(uniqueField(header,"المستودع الأساسي",errors)!=="productionhome2022-hash/x-mood-platform"||uniqueField(header,"الفرع",errors)!=="main")errors.push("Invalid primary repository/branch");
  if(uniqueField(header,"منطقة التوقيت المرجعية",errors)!=="Asia/Damascus")errors.push("Invalid time zone");
  if(status!==DRAFT_STATUS)errors.push("Not a non-operative draft; this verifier must not authorize an approved version");
  if(path!==expectedPath)errors.push("Draft path does not match pinned source");
  if(!/^docs\/governance\/drafts\/X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-\d{4}-\d{2}-\d{2}-DRAFT\.md$/.test(path))errors.push("Invalid draft path shape");
  const m=release.match(/^X-MOOD-PLATFORM-SUPREME-GOVERNANCE-CONSTITUTION-(\d{8})-DRAFT-(\d{3,})$/);
  if(!m||m[1]!==created.slice(0,10).replaceAll("-","")||!path.includes(created.slice(0,10)))errors.push("Draft release/date/path mismatch");
  if(created!==edited)errors.push("Draft version creation/edit mismatch");
  verifyDamascusPair(edited,utc,errors,"draft edit");
  const h=parseHierarchy(text,errors);
  checkCriticalContracts(h.articles,errors);
  return {candidateOnly:true,release,path,created,utc,chapters:h.chapters,articles:h.articles.length,definitions:h.definitions,references:h.references,technical:h.technical,errors};
}
function inspectAuthority(snapshot) {
  const errors=[];
  const path=uniqueField(snapshot.agents,"Supreme Constitution",errors);
  if(!/^docs\/governance\/[^/]+\.md$/.test(path)||path.includes(".."))errors.push("Unsafe/ambiguous operative path");
  const header=snapshot.operativeText.split("\n").slice(0,30).join("\n");
  const declared=uniqueField(header,"المسار الدستوري الحاكم",errors);
  const release=uniqueField(header,"معرّف الإصدار المعتمد",errors);
  if(declared!==path&&declared!==path+".")errors.push("Operative header disagrees with authority pointer");
  if(path!==CURRENT_AUTHORITY.path||release!==CURRENT_AUTHORITY.release||snapshot.operativeBlob!==CURRENT_AUTHORITY.blob) {
    errors.push("New operative identity is outside current lifecycle contract; requires separately authorized transition and independent verification");
    return {state:"TRANSITION_BLOCKED",path,release,errors};
  }
  if(snapshot.operativeText!==snapshot.readme)errors.push("Current operative README parity failed");
  if(header.includes("مسودة غير نافذة"))errors.push("Draft cannot define current authority");
  if(!header.startsWith("# الدستور الأعلى المعتمد والنافذ لمنصة X-MOOD PLATFORM"))errors.push("Missing current approval status");
  return {state:errors.length?"BLOCKED":"CURRENT_LEGACY_AUTHORITY_METADATA_MATCH",path,release,errors};
}
return {inspectCandidate,inspectAuthority,parseHierarchy,verifyDamascusPair,CURRENT_AUTHORITY};
})();
export const {inspectCandidate,inspectAuthority,parseHierarchy,verifyDamascusPair,CURRENT_AUTHORITY}=api;
function gitBlob(bytes){
  return createHash("sha1").update(Buffer.from("blob "+bytes.length+"\0","utf8")).update(bytes).digest("hex");
}
function exactSha(sha){
  if(!/^[0-9a-f]{40}$/.test(sha))throw Error("Expected exact pinned 40-hex Git SHA");
}
function readAt(repo,sha,path){
  exactSha(sha);
  if(path.startsWith("/")||path.includes("..")||path.includes(":")||!path.trim())throw Error("Unsafe path");
  const bytes=execFileSync("git",["-C",repo,"show",sha+":"+path],{maxBuffer:24*1024*1024});
  const blob=execFileSync("git",["-C",repo,"rev-parse",sha+":"+path],{encoding:"utf8"}).trim();
  if(gitBlob(bytes)!==blob)throw Error("Git object/body mismatch for "+path);
  return {text:bytes.toString("utf8"),blob};
}
function selfTest(){
  let e=[];
  let h=parseHierarchy("# الباب 1: باب\n## المادة 1.1: أولى\n1.1.1. وفق المادة 1.2.\n### 1.1.2: فرعي\n1.1.2.1. حكم\n## المادة 1.2: ثانية\n1.2.1. نص",e);
  assert.equal(h.chapters,1);assert.equal(h.articles.length,2);assert.equal(h.definitions,6);assert.deepEqual(e,[]);
  for(const invalid of [
    "# الباب 1: باب\n## المادة 1.1: أولى\n1.1.1. وفق المادة 1.999.",
    "# الباب 1: باب\n## المادة 1.1: أولى\n1.1.2. فجوة",
    "# الباب 1: باب\n## المادة 1.1: أولى\n1.1.9.1. أب مفقود",
    "# الباب 1: باب\n## المادة 1.1: أولى\n1.1.1. أول\n1.1.1. تكرار",
  ]){e=[];parseHierarchy(invalid,e);assert.ok(e.length);}
  e=[];verifyDamascusPair("2026-12-29T14:35:38+03:00","2026-12-29T11:35:38Z",e,"fixture");assert.deepEqual(e,[]);
  e=[];verifyDamascusPair("2026-12-29T14:35:38+02:00","2026-12-29T12:35:38Z",e,"fixture");assert.ok(e.length);
  const v="# الدستور الأعلى المعتمد والنافذ لمنصة X-MOOD PLATFORM\n**معرّف الإصدار المعتمد:** "+CURRENT_AUTHORITY.release+"\n**المسار الدستوري الحاكم:** "+CURRENT_AUTHORITY.path+".  \n";
  const a={agents:"**Supreme Constitution:** "+CURRENT_AUTHORITY.path,operativeText:v,readme:v,operativeBlob:CURRENT_AUTHORITY.blob};
  assert.equal(inspectAuthority(a).state,"CURRENT_LEGACY_AUTHORITY_METADATA_MATCH");
  assert.equal(inspectAuthority({...a,readme:"product overview"}).state,"BLOCKED");
  assert.equal(inspectAuthority({...a,operativeBlob:"0".repeat(40)}).state,"TRANSITION_BLOCKED");
  assert.equal(inspectAuthority({...a,agents:"**Supreme Constitution:** docs/governance/new-approved.md"}).state,"TRANSITION_BLOCKED");
  assert.equal(gitBlob(Buffer.alloc(0)),"e69de29bb2d1d6434b8b29ae775ad8c2e48c5391");
  assert.ok(inspectCandidate(v,CURRENT_AUTHORITY.path).errors.length);
  console.log("CANDIDATE-ONLY PREFLIGHT SELF-TESTS: PASS; NOT OPERATIVE APPROVAL");
}

const content=readFileSync(0,"utf8");
const errors=[];const h=parseHierarchy(content,errors);
console.log(JSON.stringify({chapters:h.chapters,articles:h.articles.length,definitions:h.definitions,references:h.references,technical:h.technical,errors}));
if(errors.length)process.exitCode=1;
