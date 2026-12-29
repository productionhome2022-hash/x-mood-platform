"use strict";
// Source-bound, offline regression controls. Never starts an emulator,
// invokes Firebase/Admin SDK, resolves a cloud resource, or installs packages.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const launcherPath = path.join(root, "scripts/run-isolated-firestore-rules.sh");
const launcher = fs.readFileSync(launcherPath, "utf8");
const source = relative => fs.readFileSync(path.join(root, relative), "utf8");
function run(file, args, options = {}) {
  return spawnSync(file, args, { encoding: "utf8", timeout: 15000, ...options });
}
function regexMatch(pattern, line) {
  const r = run("/usr/bin/grep", ["-Eq", pattern], { input: line + "\n" });
  assert.ok(r.status === 0 || r.status === 1, r.stderr);
  return r.status === 0;
}
function withTemp(fn) {
  const temp = fs.mkdtempSync(path.join(process.env.RUNNER_TEMP || os.tmpdir(), "xmood-procedural-preflight-"));
  try { return fn(temp); } finally { fs.rmSync(temp, { recursive: true, force: true }); }
}

test("exact launcher Bash syntax and pre-start ordering remain fail-closed", () => {
  assert.equal(run("/usr/bin/bash", ["-n", launcherPath]).status, 0);
  const proof = launcher.indexOf("SAME_NAMESPACE_PRESTART_PROOF_PASS");
  const start = launcher.indexOf(" -jar /runtime/firestore.jar");
  assert.ok(proof >= 0 && start > proof, "namespace proof must precede the only emulator start");
  assert.equal((launcher.match(/ -jar \/runtime\/firestore\.jar/g) || []).length, 1);
  assert.match(launcher, /--host 127\.0\.0\.1 --port 8080 --project_id mawda-app-2026/);
  assert.doesNotMatch(launcher, /firebase\s+emulators:(?:exec|start)/);
  assert.match(launcher, /git -C "\$repo" show "\$expected_sha:\$relative"/);
  assert.match(launcher, /sha256sum -c --strict \/input\/runtime-manifest\.sha256/);
  assert.match(launcher, /9b6498b7f62714d67f48f59b3818883cd682dbcd46b9f59511de81c97bb5166c/);
  assert.match(launcher, /release_authorized=false/);
  const routing = source("functions/scripts/local-emulator-routing.cjs");
  assert.match(routing, /refuse\("SAME_PROCESS_OFFLINE_ISOLATION_LAUNCHER_NOT_VERIFIED"\)/);
  const rules = source("functions/test/rules/firestore.rules.test.js");
  assert.ok(rules.indexOf("requireVerifiedRulesRoute()") < rules.indexOf('require("@firebase/rules-unit-testing")'));
});

test("npm uses distinct empty config files; duplicate config fails and corrected config resolves offline", () => {
  assert.match(launcher, /user_npmrc="\$stage\/public-home\/user\.npmrc"/);
  assert.match(launcher, /global_npmrc="\$stage\/public-home\/global\.npmrc"/);
  assert.match(launcher, /install -m 0600 \/dev\/null "\$user_npmrc"/);
  assert.match(launcher, /install -m 0600 \/dev\/null "\$global_npmrc"/);
  assert.match(launcher, /NPM_CONFIG_USERCONFIG="\$user_npmrc" NPM_CONFIG_GLOBALCONFIG="\$global_npmrc"/);
  assert.match(launcher, /ci --ignore-scripts --no-audit --no-fund --registry=https:\/\/registry\.npmjs\.org\//);
  withTemp(temp => {
    const home = path.join(temp, "home"), cache = path.join(temp, "cache");
    fs.mkdirSync(home); fs.mkdirSync(cache);
    const located = run("/usr/bin/which", ["npm"]);
    assert.equal(located.status, 0, located.stderr);
    const npm = fs.realpathSync(located.stdout.trim());
    const config = (user, global) => run(process.execPath, [npm, "config", "get", "registry", "--offline"], {
      cwd: temp,
      env: { PATH: path.dirname(process.execPath) + ":/usr/sbin:/usr/bin", HOME: home, LC_ALL: "C",
        NPM_CONFIG_USERCONFIG: user, NPM_CONFIG_GLOBALCONFIG: global, NPM_CONFIG_CACHE: cache }
    });
    const duplicate = config("/dev/null", "/dev/null");
    assert.notEqual(duplicate.status, 0);
    assert.match(duplicate.stderr + duplicate.stdout, /double-loading config/);
    const user=path.join(home,"user.npmrc"), global=path.join(home,"global.npmrc");
    fs.writeFileSync(user,"",{mode:0o600}); fs.writeFileSync(global,"",{mode:0o600});
    assert.notEqual(fs.statSync(user).ino,fs.statSync(global).ino);
    assert.equal(fs.statSync(user).size+fs.statSync(global).size,0);
    const result=config(user,global);
    assert.equal(result.status,0,result.stderr);
    assert.equal(result.stdout.trim(),"https://registry.npmjs.org/");
  });
});

test("exact launcher Java matcher accepts Java 21 and rejects other majors/malformed values", () => {
  const release = launcher.match(/grep -Eq '([^']+)' "\$java_home\/release"/)?.[1];
  assert.ok(release, "missing exact Java release pattern");
  for (const version of ["21","21.0.13","21.0.13+2"]) assert.ok(regexMatch(release,'JAVA_VERSION="'+version+'"'),version);
  for (const version of ["17.0.13","22.0.1","210.0.1","21x","21.0.13garbage",""]) assert.equal(regexMatch(release,'JAVA_VERSION="'+version+'"'),false,version);
  assert.match(launcher, /grep -c '\^JAVA_VERSION='/);
  const binaryPattern = launcher.match(/grep -Eq '([^']+)' "\$out\/java-version\.txt"/)?.[1];
  const isolatedPattern = launcher.match(/grep -Eq '([^']+)' "\$HOME\/java-version\.txt"/)?.[1];
  assert.ok(binaryPattern && isolatedPattern);
  assert.equal(binaryPattern, isolatedPattern);
  assert.ok(regexMatch(binaryPattern,'openjdk version "21.0.13" 2026-10-20 LTS'));
  assert.equal(regexMatch(binaryPattern,'openjdk version "22.0.13" 2026-10-20 LTS'),false);
  assert.ok(launcher.indexOf("isolated-Java-major-mismatch") < launcher.indexOf(" -jar /runtime/firestore.jar"));
});

test("mount checks allow executable read-only runtime only, reject missing isolation flags and unchecked scan", () => {
  const runtime=launcher.match(/'([^'\n]+)' \/proc\/self\/mountinfo \|\| fail "runtime-mount-execution-flags:\$target"/)?.[1];
  const data=launcher.match(/'([^'\n]+)' \/proc\/self\/mountinfo \|\| fail "data-input-executable:\$target"/)?.[1];
  assert.ok(runtime && data);
  const awk = ["/usr/bin/mawk","/usr/bin/gawk"].find(p=>fs.existsSync(p)&&fs.realpathSync(p)===p);
  assert.ok(awk);
  const allowed=(rule,flags)=>run(awk,["-v","target=/runtime/node",rule],{
    input:"41 40 0:1 / /runtime/node "+flags+" - tmpfs tmpfs rw\n"}).status===0;
  assert.ok(allowed(runtime,"ro,nosuid,nodev,relatime"));
  for(const flags of ["rw,nosuid,nodev","ro,nodev","ro,nosuid","ro,nosuid,nodev,noexec"]) assert.equal(allowed(runtime,flags),false,flags);
  assert.ok(allowed(data,"ro,nosuid,nodev,noexec"));
  assert.equal(allowed(data,"ro,nosuid,nodev"),false);
  assert.match(launcher,/SYMLINK_VERIFIER="scripts\/verify-firestore-runtime-symlinks\.py"/);
  const early=launcher.indexOf('"$stage/empty-npm" "$stage/java"');
  const full=launcher.indexOf('"$stage/source/functions/node_modules" "$stage/java"');
  assert.ok(early>=0 && early<launcher.indexOf("staged-Java-version-query-failed"));
  assert.ok(full>launcher.indexOf("public-locked-dependency-cache-failed"));
  const flow=source(".github/workflows/isolated-firestore-rules.yml");
  assert.match(flow,/uses: actions\/setup-java@v6/);
  assert.match(flow,/force-download: true/);
  assert.match(flow,/verify-signature: true/);
  assert.match(flow,/cache-jdk: false/);
});

test("actual host namespace cannot pass launcher negative control; no runtime starts", () => {
  const inode = name=>String(fs.statSync("/proc/self/ns/"+name).ino);
  const uid=String(process.getuid()),gid=String(process.getgid());
  assert.notEqual(uid,"0");
  // Bind even this negative invocation to an actual checkout/observed SHA.
  const sha=process.env.GITHUB_SHA || run("/usr/bin/git",["-C",root,"rev-parse","HEAD"]).stdout.trim();
  assert.match(sha,/^[a-f0-9]{40}$/,"actual source SHA required for negative control");
  const r=run("/usr/bin/bash",[launcherPath,"--inside",sha,uid,gid,inode("net"),inode("mnt"),inode("pid")],{
    env:{PATH:"/usr/sbin:/usr/bin",LC_ALL:"C",HOME:"/nonexistent"}
  });
  assert.equal(r.status,78,r.stderr);
  assert.match(r.stderr,/namespace-not-fresh/);
  assert.doesNotMatch(r.stdout,/SAME_NAMESPACE_PRESTART_PROOF_PASS|FIRESTORE_RULES_SAME_NAMESPACE_PASS_ONLY/);
});

test("runtime link verifier accepts internal relative links and blocks host truststore, escaping chains and cycles without reading external targets", () => {
  withTemp(temp => {
    const npm=path.join(temp,"npm"),java=path.join(temp,"java");
    fs.mkdirSync(npm);fs.mkdirSync(path.join(java,"lib","security"),{recursive:true});
    fs.writeFileSync(path.join(npm,"file.js"),"fixture");
    fs.symlinkSync("file.js",path.join(npm,"relative-link"));
    fs.writeFileSync(path.join(java,"lib","runtime-data"),"fixture");
    fs.symlinkSync("../runtime-data",path.join(java,"lib","security","relative-link"));
    const helper=path.join(root,"scripts/verify-firestore-runtime-symlinks.py");
    const scan=()=>run("/usr/bin/python3",[helper,npm,java]);
    let result=scan();assert.equal(result.status,0,result.stderr);
    assert.equal(JSON.parse(result.stdout).status,"CONFINED_SYMLINKS_ONLY");
    fs.symlinkSync("/etc/ssl/certs/adoptium/cacerts",path.join(java,"lib","security","cacerts"));
    fs.symlinkSync("../outside",path.join(npm,"escape"));
    fs.symlinkSync("cycle",path.join(npm,"cycle"));
    result=scan();assert.equal(result.status,78,result.stderr);
    const report=JSON.parse(result.stdout);
    assert.equal(report.status,"BLOCKED");
    assert.match(result.stdout,/runner-shared-adoptium-truststore/);
    assert.match(result.stdout,/relative-target-escapes-tree/);
    assert.match(result.stdout,/symlink-cycle-or-depth-limit/);
    assert.doesNotMatch(result.stdout,/\/etc\/ssl\/certs|\/outside|\/tmp\//);
  });
});

test("actual daemon launch clears cd-inherited OLDPWD and preserves only explicit environment", () => {
  const launchLine = launcher.split("\n").find(line=>line.includes(" -jar /runtime/firestore.jar"));
  assert.match(launchLine,/^\s*\/usr\/bin\/env -i PATH=\/usr\/sbin:\/usr\/bin HOME=\/home\/sandbox LC_ALL=C \/runtime\/java\/bin\/java /);
  withTemp(temp=>{
    const probe=run("/usr/bin/bash",["-c",'cd "$HOME"; /usr/bin/env'],{
      env:{PATH:"/usr/sbin:/usr/bin",HOME:temp,LC_ALL:"C"}
    });
    assert.equal(probe.status,0,probe.stderr);
    assert.ok(probe.stdout.split("\n").some(line=>line.startsWith("OLDPWD=")));
    const fixed=run("/usr/bin/bash",["-c",'cd "$HOME"; /usr/bin/env -i PATH=/usr/sbin:/usr/bin HOME=/home/sandbox LC_ALL=C /usr/bin/env'],{
      env:{PATH:"/usr/sbin:/usr/bin",HOME:temp,LC_ALL:"C"}
    });
    assert.equal(fixed.status,0,fixed.stderr);
    const expected=["HOME=/home/sandbox","LC_ALL=C","PATH=/usr/sbin:/usr/bin"];
    assert.deepEqual(fixed.stdout.trim().split("\n").sort(),expected);
  });
});
