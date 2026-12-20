#!/usr/bin/env python3
"""Validate the 21 December 2026 supreme constitution for X-MOOD PLATFORM."""
from __future__ import annotations
import re, subprocess, sys
from pathlib import Path
REPO = "productionhome2022-hash/x-mood-platform"
CONSTITUTION = "docs/governance/X-MOOD_PLATFORM_SUPREME_GOVERNANCE_CONSTITUTION_2026-12-21.md"
IDENTIFIER = "X-MOOD-PLATFORM-SUPREME-GOVERNANCE-20261221-FINAL"
PRODUCTION_IDS = (
 "mawda-app-2026","697303475139",
 "1:697303475139:android:0aad1a52d2276f273ed376",
 "1:697303475139:ios:7be58cfe1ac9c4c23ed376",
 "1:697303475139:web:8869603bda6f1a3c3ed376",
)
def fail(message: str) -> None:
 print("CONSTITUTION GOVERNANCE FAIL: " + message, file=sys.stderr); raise SystemExit(1)
def read(path: str) -> str:
 p=Path(path)
 if not p.is_file(): fail("Required file missing: "+path)
 return p.read_text(encoding="utf-8")
def section(text: str, start: str, end: str|None) -> str:
 i=text.find(start)
 if i<0: fail("Missing section: "+start)
 j=text.find(end,i+len(start)) if end else len(text)
 if j<0: fail("Missing section end: "+str(end))
 return text[i:j]
constitution=read(CONSTITUTION); readme=read("README.md")
agents=read("AGENTS.md"); execution=read("docs/governance/EXECUTION_GOVERNANCE_AND_SYNC_POLICY_2026-12-10.md")
deployment=read("docs/governance/DEPLOYMENT_APPROVAL_POLICY.md")
if subprocess.check_output(["git","branch","--show-current"],text=True).strip()!="main": fail("Must run on main")
if readme!=constitution: fail("README is not byte-identical to the Constitution")
for item in ("# X-MOOD PLATFORM","21 ديسمبر 2026",IDENTIFIER,"معتمد ونافذ","Super Owner","productionhome2022-hash/x-mood-platform"):
 if item not in constitution: fail("Constitution missing current metadata: "+item)
if re.search(r"XMODE|x-mood-5000-simulation-lab|المختبر|Non-production|nonprod|مستودعات|مستودع آخر|مستودع بديل|Emulator|(?<![A-Za-z])TEST(?![A-Za-z])|Sandbox|بيئة الاختبار|بيئة التطوير|بيئات غير الإنتاجية|المحاكيات|محاكي",constitution,re.I): fail("Superseded identity, repository or environment reference remains")
if re.search(r"بعد قبول المرحلة الأولى|بعد قبول Android|المرحلة الثانية فقط|المرحلة الثالثة|PHASE_[123]_",constitution,re.I): fail("Obsolete native phase gate remains")
if re.search(r"^## المادة 68 مكرر|^## Article 68 bis",constitution,re.M|re.I): fail("Separate Article 68 bis heading remains")
if len(re.findall(r"^# الباب .+$",constitution,re.M))!=13: fail("Expected 13 chapters")
articles=[int(x) for x in re.findall(r"^## المادة (\d+) —",constitution,re.M)]
if len(articles)!=82 or sorted(articles)!=list(range(1,83)): fail("Expected unique Articles 1–82")
for start,end,required in (
 ("## المادة 33 —","## المادة 34 —",("Android Native","APK Release","mawda-app-2026","أجهزة Android فعلية")),
 ("## المادة 35 —","## المادة 36 —",("iOS","Apple Developer","أجهزة iPhone")),
 ("## المادة 68 —","## المادة 69 —",("GitHub Actions","Commit SHA","PASS","FAIL")),
 ("## المادة 71 —","## المادة 72 —",("بالتوازي","أجهزة فعلية","لا يُنشأ حساب")),
 ("## المادة 82 —",None,PRODUCTION_IDS)):
 part=section(constitution,start,end)
 for item in required:
  if item not in part: fail("Section missing required rule: "+item)
for item in PRODUCTION_IDS:
 if item not in constitution: fail("Production identifier missing: "+item)
for label,content in (("AGENTS.md",agents),("execution policy",execution),("deployment policy",deployment)):
 if CONSTITUTION not in content or IDENTIFIER not in content: fail(label+" not aligned to current Constitution")
 if "XMODE" in content or "x-mood-5000-simulation-lab" in content or "المختبر" in content: fail(label+" retains superseded identity/scope")
workflows=list(Path(".github/workflows").glob("*.yml"))+list(Path(".github/workflows").glob("*.yaml"))
if not workflows: fail("No GitHub Actions workflows found")
print("CONSTITUTION GOVERNANCE PASS")
print("Repository: "+REPO); print("Branch: main"); print("Release: "+IDENTIFIER)
print("Chapters: 13; Articles: 82 unique (1–82)")
print("README byte-for-byte parity: PASS")
print("Official identity, production identifiers, parallel app execution and superseded-rule exclusion: PASS")
