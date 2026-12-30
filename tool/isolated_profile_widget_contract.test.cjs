'use strict';
const fs=require('node:fs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const read=p=>fs.readFileSync(p,'utf8');
test('widget job follows exact-SHA successful static verification independently of production build, does not alter broad release gate',()=>{
  const workflow=read('.github/workflows/execution-verification-gate.yml');
  const lane=workflow.slice(workflow.indexOf('  independent_profile_widget:'),workflow.indexOf('  independent_store_widget:'));
  assert.match(lane,/^    needs: verify$/m);
  assert.match(lane,/^    if: needs\.verify\.result == 'success'$/m);
  assert.match(lane,/ref: \$\{\{ github\.event\.workflow_run\.head_sha \}\}/);
  assert.match(lane,/persist-credentials: false/);
  assert.match(lane,/flutter-version: "3\.47\.9"/);
  assert.equal((lane.match(/test "\$\(gh api "repos\/\$REPOSITORY\/commits\/main" --jq \.sha\)" = "\$SHA"/g)||[]).length,2);
  assert.match(lane,/bash scripts\/run-isolated-profile-widget\.sh "\$SHA"/);
  assert.doesNotMatch(lane,/secrets\.|vars\.|continue-on-error|release_authorized=true|x-mood-test-receipt|deploy|emulators:(?:exec|start)/);
  assert.match(workflow,/execution_safety:[\s\S]*?run: node functions\/scripts\/verify-local-emulator-launch\.cjs/);
  assert.match(read('.github/workflows/test-verification-gate.yml'),/github\.event\.workflow_run\.conclusion == 'success'/);
});
test('launcher stages exact narrow inputs and tests only within new namespaces and dropped privileges',()=>{
  const src=read('scripts/run-isolated-profile-widget.sh');
  const inside=src.slice(src.indexOf('== --inside'),src.indexOf('== --setup'));
  assert.match(src,/git -C "\$repo" archive "\$sha" -- "\$\{inputs\[@\]\}"/);
  assert.match(src,/inputs=\(pubspec\.yaml pubspec\.lock lib\/widgets\/profile_member_block_controls\.dart lib\/services\/app_language_service\.dart test\/widgets\/profile_member_block_controls_test\.dart assets\)/);
  assert.match(src,/sudo -n -- unshare --net --mount --pid --ipc --uts --fork/);
  assert.match(src,/--clear-groups --bounding-set=-all --inh-caps=-all --ambient-caps=-all --no-new-privs \/usr\/bin\/env -i/);
  assert.match(inside,/namespace-not-fresh/);
  assert.match(inside,/nonlocal-link/);
  assert.match(inside,/nonlocal-route/);
  assert.match(inside,/unexpected-env/);
  assert.match(inside,/host-path-exposed/);
  assert.match(inside,/FLUTTER_ROOT=\/sdk \/sdk\/bin\/cache\/dart-sdk\/bin\/dart pub get --offline --enforce-lockfile/);
  assert.match(inside,/package-config-missing/);
  assert.doesNotMatch(inside,/\/sdk\/bin\/flutter pub get/);
  assert.match(src,/\"\$stage\/sdk\/bin\/flutter\" pub get --enforce-lockfile/);
  assert.match(inside,/flutter test --no-pub --machine test\/widgets\/profile_member_block_controls_test\.dart/);
  assert.match(inside,/store\) \/sdk\/bin\/flutter test --no-pub --machine test\/widgets\/store_purchase_recovery_notice_test\.dart/);
  assert.equal((src.match(/flutter test --no-pub/g)||[]).length,12);
  assert.match(src,/store\) inputs=\(pubspec\.yaml pubspec\.lock lib\/widgets\/store_purchase_recovery_notice\.dart lib\/services\/store_purchase_intent\.dart lib\/services\/app_language_service\.dart test\/widgets\/store_purchase_recovery_notice_test\.dart assets\)/);
  assert.match(src,/\*\) die unreviewed-suite/);
  assert.match(src,/--inside "\$sha" "\$uid" "\$gid" "\$outer_net" "\$outer_mnt" "\$outer_pid" "\$suite"/);
  assert.match(src,/--setup "\$sha" "\$uid" "\$gid" "\$outer_net" "\$outer_mnt" "\$outer_pid" "\$stage" "\$rootfs" "\$suite"/);
  assert.doesNotMatch(inside,/--dart-define|curl |gh api|firebase (?:deploy|emulators)/);
  assert.match(src,/actual_emulator=NOT_RUN/);
  assert.match(src,/actual_provider=NOT_RUN/);
  assert.match(src,/actual_device_acceptance=NOT_RUN/);
  assert.match(src,/verify-profile-widget-events\.py/);
});
test('Ubuntu which alternative is synthesized narrowly and verified before Flutter execution',()=>{
  const src=read('scripts/run-isolated-profile-widget.sh');
  const inside=src.slice(src.indexOf('== --inside'),src.indexOf('== --setup'));
  const setup=src.slice(src.indexOf('== --setup'),src.indexOf('[[ ( $# == 2'));
  assert.match(setup,/readlink \/usr\/bin\/which\)" == \/etc\/alternatives\/which/);
  assert.match(setup,/readlink -f \/usr\/bin\/which\)" == \/usr\/bin\/which\.debianutils/);
  assert.match(setup,/ln -s \/usr\/bin\/which\.debianutils "\$rootfs\/etc\/alternatives\/which"/);
  assert.doesNotMatch(setup,/mount --bind[^\n]*\/etc(?:\/|\s)|cp[^\n]*\/etc\/alternatives/);
  assert.match(inside,/which-runtime-missing/);
  assert.match(inside,/which-runtime-unusable/);
  assert.ok(inside.indexOf('which-runtime-unusable') < inside.indexOf('dart pub get'));
});

test('store suite has independent exact-SHA job and distinct artifact; no gate promotion',()=>{
  const workflow=read('.github/workflows/execution-verification-gate.yml');
  const lane=workflow.slice(workflow.indexOf('  independent_store_widget:'),workflow.indexOf('  independent_advertising_widget:'));
  assert.match(lane,/^    needs: verify$/m);
  assert.match(lane,/^    if: needs\.verify\.result == 'success'$/m);
  assert.match(lane,/ref: \$\{\{ github\.event\.workflow_run\.head_sha \}\}/);
  assert.match(lane,/persist-credentials: false/);
  assert.match(lane,/flutter-version: "3\.47\.9"/);
  assert.equal((lane.match(/test "\$\(gh api "repos\/\$REPOSITORY\/commits\/main" --jq \.sha\)" = "\$SHA"/g)||[]).length,2);
  assert.match(lane,/bash scripts\/run-isolated-profile-widget\.sh "\$SHA" "\$RUNNER_TEMP\/xmood-store-widget-\$GITHUB_RUN_ATTEMPT" store/);
  assert.match(lane,/name: isolated-store-widget-\$\{\{ github\.event\.workflow_run\.head_sha \}\}/);
  assert.doesNotMatch(lane,/secrets\.|vars\.|continue-on-error|release_authorized=true|x-mood-test-receipt|deploy|emulators:(?:exec|start)/);
  assert.doesNotMatch(workflow.slice(workflow.indexOf('  independent_profile_widget:'),workflow.indexOf('  independent_store_widget:')),/xmood-store-widget|isolated-store-widget/);
  const scope=read('scripts/verify-profile-widget-events.py');
  assert.match(scope,/expected, prefix = EXPECTED, "PROFILE_WIDGET"/);
  assert.match(scope,/expected, prefix = EXPECTED_STORE, "STORE_WIDGET"/);
  const src=read('scripts/run-isolated-profile-widget.sh');
  assert.match(src,/profile\) prefix=PROFILE_WIDGET/);
  assert.match(src,/store\) prefix=STORE_WIDGET/);
  assert.match(src,/python3 "\$repo\/\$verifier" "\$out\/widget-events\.jsonl" "\$suite"/);
});
test('arbitrary or explicitly empty suite is rejected before test launcher work',()=>{
  const {spawnSync}=require('node:child_process');
  for(const suite of ['../test/widgets/anything.dart','']) {
    const run=spawnSync('bash',['scripts/run-isolated-profile-widget.sh','--inside','0'.repeat(40),'1000','1000','0','0','0',suite],{encoding:'utf8'});
    assert.equal(run.status,78);
    assert.match(run.stderr,/PROFILE_WIDGET_BLOCKED:unreviewed-suite/);
    assert.doesNotMatch(run.stdout,/ISOLATION_PASS|EXECUTION_FINISHED/);
  }
});

test('advertising suite stages its exact dependency closure and has a distinct diagnostic lane',()=>{
  const workflow=read('.github/workflows/execution-verification-gate.yml');
  const lane=workflow.slice(workflow.indexOf('  independent_advertising_widget:'),workflow.indexOf('  independent_inbox_widget:'));
  assert.match(lane,/^    needs: verify$/m);
  assert.match(lane,/^    if: needs\.verify\.result == 'success'$/m);
  assert.match(lane,/ref: \$\{\{ github\.event\.workflow_run\.head_sha \}\}/);
  assert.match(lane,/persist-credentials: false/);
  assert.match(lane,/flutter-version: "3\.47\.9"/);
  assert.equal((lane.match(/test "\$\(gh api "repos\/\$REPOSITORY\/commits\/main" --jq \.sha\)" = "\$SHA"/g)||[]).length,2);
  assert.match(lane,/bash scripts\/run-isolated-profile-widget\.sh "\$SHA" "\$RUNNER_TEMP\/xmood-advertising-widget-\$GITHUB_RUN_ATTEMPT" advertising/);
  assert.match(lane,/name: isolated-advertising-widget-\$\{\{ github\.event\.workflow_run\.head_sha \}\}/);
  assert.doesNotMatch(lane,/secrets\.|vars\.|continue-on-error|release_authorized=true|x-mood-test-receipt|deploy|emulators:(?:exec|start)/);
  assert.doesNotMatch(workflow.slice(workflow.indexOf('  independent_profile_widget:'),workflow.indexOf('  independent_advertising_widget:')),/xmood-advertising-widget|isolated-advertising-widget/);
  const src=read('scripts/run-isolated-profile-widget.sh');
  const inside=src.slice(src.indexOf('== --inside'),src.indexOf('== --setup'));
  assert.match(src,/advertising\) prefix=ADVERTISING_WIDGET/);
  assert.match(inside,/advertising\) \/sdk\/bin\/flutter test --no-pub --machine test\/widgets\/advertising_intake_submission_test\.dart/);
  assert.match(src,/advertising\) inputs=\(pubspec\.yaml pubspec\.lock lib\/screens\/advertising_intake_screen\.dart lib\/services\/advertising_intake_submission\.dart lib\/widgets\/language_switcher_button\.dart lib\/services\/app_language_service\.dart test\/widgets\/advertising_intake_submission_test\.dart assets\)/);
  assert.match(read('scripts/verify-profile-widget-events.py'),/expected, prefix = EXPECTED_ADVERTISING, "ADVERTISING_WIDGET"/);
  const scope=read('lib/screens/advertising_intake_screen.dart');
  assert.match(scope,/if \(widget\._testSubmission != null\) throw StateError\('TEST_ONLY_NO_PROVIDER'\)/);
  assert.doesNotMatch(inside,/flutter test[^\n]*\$suite|flutter test[^\n]*\$[1-9]/);
});
test('advertising literal suite fails host namespace negative control; file-like aliases fail earlier',()=>{
  const {spawnSync,execFileSync}=require('node:child_process');
  const ns=kind=>execFileSync('stat',['-Lc','%i','/proc/self/ns/'+kind],{encoding:'utf8'}).trim();
  const args=['scripts/run-isolated-profile-widget.sh','--inside','0'.repeat(40),'1000','1000',ns('net'),ns('mnt'),ns('pid')];
  const host=spawnSync('bash',[...args,'advertising'],{encoding:'utf8'});
  assert.equal(host.status,78);
  assert.match(host.stderr,/ADVERTISING_WIDGET_BLOCKED:namespace-not-fresh/);
  assert.doesNotMatch(host.stdout,/ISOLATION_PASS|EXECUTION_FINISHED/);
  for(const name of ['advertising_intake_submission_test.dart','advertising/../store','Advertising','advertising ']){
    const rejected=spawnSync('bash',[...args,name],{encoding:'utf8'});
    assert.equal(rejected.status,78);
    assert.match(rejected.stderr,/PROFILE_WIDGET_BLOCKED:unreviewed-suite/);
  }
});
test('advertising named source dependency closure contains no app bootstrap or production configuration',()=>{
  const path=require('node:path');
  const paths=[
    'lib/screens/advertising_intake_screen.dart',
    'lib/services/advertising_intake_submission.dart',
    'lib/widgets/language_switcher_button.dart',
    'lib/services/app_language_service.dart',
    'test/widgets/advertising_intake_submission_test.dart',
  ];
  for (const file of paths){
    for(const [,dependency] of read(file).matchAll(/(?:import|export|part)\s+'([^']+)'/g)){
      const local=dependency.startsWith('package:x_mood_app/')?'lib/'+dependency.slice('package:x_mood_app/'.length):
        dependency.startsWith('package:')||dependency.startsWith('dart:')?null:path.posix.normalize(path.posix.join(path.posix.dirname(file),dependency));
      if(local) assert.ok(paths.includes(local),file+' imports unreviewed '+local);
    }
  }
  const fixture=read(paths.at(-1));
  const names=[...fixture.matchAll(/\btest(?:Widgets)?\('([^']+)'/g)].map(m=>m[1]);
  assert.equal(names.length,5);
  const verifier=read('scripts/verify-profile-widget-events.py');
  const expected=verifier.slice(verifier.indexOf('EXPECTED_ADVERTISING ='),verifier.indexOf('def verify('));
  for (const name of names) assert.ok(expected.includes('"'+name+'"'));
  assert.doesNotMatch(paths.join('\n'),/firebase_options|main\.dart|\.env/);
});

test('Flutter tool package roots are resolved from the same exact lock in public preparation and the isolated namespace',()=>{
  const src=read('scripts/run-isolated-profile-widget.sh');
  const inside=src.slice(src.indexOf('== --inside'),src.indexOf('== --setup'));
  const setup=src.slice(src.indexOf('== --setup'),src.indexOf('[[ ( $# == 2'));
  assert.match(src,/sha256sum packages\/flutter_tools\/pubspec.yaml packages\/flutter_tools\/pubspec.lock > "\$stage\/sdk-tool-source.sha256"/);
  assert.match(src,/FLUTTER_ROOT="\$stage\/sdk" LC_ALL=C CI=true "\$stage\/sdk\/bin\/cache\/dart-sdk\/bin\/dart" pub get --enforce-lockfile/);
  assert.match(inside,/cd packages\/flutter_tools\s+FLUTTER_ROOT=\/sdk \/sdk\/bin\/cache\/dart-sdk\/bin\/dart pub get --offline --enforce-lockfile/);
  assert.equal((inside.match(/dart pub get --offline --enforce-lockfile/g)||[]).length,2);
  assert.match(inside,/sdk-tool-package-config-missing/);
  assert.match(inside,/sdk-tool-source-mutated/);
  assert.match(inside,/post-test-sdk-tool-source-mutated/);
  assert.match(setup,/'sdk-tool-source.sha256 sdk-tool-source.sha256'/);
  assert.match(setup,/mount -o remount,bind,ro,nosuid,nodev,noexec/);
  assert.match(inside,/\/input\/sdk-tool-source.sha256:\*/);
  assert.match(src,/sdk-tool-prep-lock-mutated/);
  assert.doesNotMatch(inside,/pub get(?! --offline)|--no-enforce-lockfile|PUB_HOSTED_URL=/);
  assert.ok(inside.indexOf('sdk-tool-source-mutated')<inside.indexOf('flutter test --no-pub'));
});

test('private inbox suite stages only provider-free presentation and named dependency closure',()=>{
  const workflow=read('.github/workflows/execution-verification-gate.yml');
  const lane=workflow.slice(workflow.indexOf('  independent_inbox_widget:'),workflow.indexOf('  independent_room_widget:'));
  assert.match(lane,/^    needs: verify$/m);
  assert.match(lane,/^    if: needs\.verify\.result == 'success'$/m);
  assert.match(lane,/ref: \$\{\{ github\.event\.workflow_run\.head_sha \}\}/);
  assert.match(lane,/persist-credentials: false/);
  assert.match(lane,/flutter-version: "3\.47\.9"/);
  assert.equal((lane.match(/test "\$\(gh api "repos\/\$REPOSITORY\/commits\/main" --jq \.sha\)" = "\$SHA"/g)||[]).length,2);
  assert.match(lane,/bash scripts\/run-isolated-profile-widget\.sh "\$SHA" "\$RUNNER_TEMP\/xmood-inbox-widget-\$GITHUB_RUN_ATTEMPT" inbox/);
  assert.match(lane,/name: isolated-inbox-widget-\$\{\{ github\.event\.workflow_run\.head_sha \}\}/);
  assert.doesNotMatch(lane,/secrets\.|vars\.|continue-on-error|release_authorized=true|x-mood-test-receipt|deploy|emulators:(?:exec|start)/);
  assert.doesNotMatch(workflow.slice(workflow.indexOf('  independent_profile_widget:'),workflow.indexOf('  independent_inbox_widget:')),/xmood-inbox-widget|isolated-inbox-widget/);
  const src=read('scripts/run-isolated-profile-widget.sh');
  const inside=src.slice(src.indexOf('== --inside'),src.indexOf('== --setup'));
  assert.match(src,/inbox\) prefix=INBOX_WIDGET/);
  assert.match(inside,/inbox\) \/sdk\/bin\/flutter test --no-pub --machine test\/widgets\/private_inbox_session_test\.dart/);
  assert.match(src,/inbox\) inputs=\(pubspec\.yaml pubspec\.lock lib\/widgets\/private_inbox_view\.dart lib\/services\/direct_inbox_projection\.dart lib\/widgets\/language_switcher_button\.dart lib\/services\/app_language_service\.dart test\/widgets\/private_inbox_session_test\.dart assets\)/);
  assert.match(read('scripts/verify-profile-widget-events.py'),/expected, prefix = EXPECTED_INBOX, "INBOX_WIDGET"/);
  const adapter=read('lib/screens/conversations_screen.dart');
  assert.match(adapter,/return PrivateInboxView\(/);
  assert.match(adapter,/httpsCallable\('getMyDirectChats'\)/);
  assert.doesNotMatch(inside,/flutter test[^\n]*\$suite|flutter test[^\n]*\$[1-9]/);
});
test('inbox literal suite rejects host namespace, arbitrary aliases and unreviewed dependency imports',()=>{
  const {spawnSync,execFileSync}=require('node:child_process');
  const path=require('node:path');
  const ns=kind=>execFileSync('stat',['-Lc','%i','/proc/self/ns/'+kind],{encoding:'utf8'}).trim();
  const args=['scripts/run-isolated-profile-widget.sh','--inside','0'.repeat(40),'1000','1000',ns('net'),ns('mnt'),ns('pid')];
  const host=spawnSync('bash',[...args,'inbox'],{encoding:'utf8'});
  assert.equal(host.status,78);
  assert.match(host.stderr,/INBOX_WIDGET_BLOCKED:namespace-not-fresh/);
  for(const name of ['private_inbox_session_test.dart','inbox/../store','Inbox','inbox ']){
    const rejected=spawnSync('bash',[...args,name],{encoding:'utf8'});
    assert.equal(rejected.status,78);
    assert.match(rejected.stderr,/PROFILE_WIDGET_BLOCKED:unreviewed-suite/);
  }
  const paths=['lib/widgets/private_inbox_view.dart','lib/services/direct_inbox_projection.dart',
    'lib/widgets/language_switcher_button.dart','lib/services/app_language_service.dart','test/widgets/private_inbox_session_test.dart'];
  for(const file of paths){
    for(const [,dependency] of read(file).matchAll(/(?:import|export|part)\s+'([^']+)'/g)){
      assert.doesNotMatch(dependency,/firebase|cloud_functions|direct_chat_screen|discovery_screen|main\.dart/);
      const local=dependency.startsWith('package:x_mood_app/')?'lib/'+dependency.slice('package:x_mood_app/'.length):
        dependency.startsWith('package:')||dependency.startsWith('dart:')?null:path.posix.normalize(path.posix.join(path.posix.dirname(file),dependency));
      if(local) assert.ok(paths.includes(local),file+' imports unreviewed '+local);
    }
  }
  const names=[...read(paths.at(-1)).matchAll(/\btest(?:Widgets)?\('([^']+)'/g)].map(m=>m[1]);
  assert.equal(names.length,5);
  const verifier=read('scripts/verify-profile-widget-events.py');
  const expected=verifier.slice(verifier.indexOf('EXPECTED_INBOX ='),verifier.indexOf('def verify('));
  for (const name of names) assert.ok(expected.includes('"'+name+'"'));
});

test('room suite stages only provider-free entry controls and named dependency closure',()=>{
  const workflow=read('.github/workflows/execution-verification-gate.yml');
  const lane=workflow.slice(workflow.indexOf('  independent_room_widget:'),workflow.indexOf('  independent_safety_widget:'));
  assert.match(lane,/^    needs: verify$/m);
  assert.match(lane,/^    if: needs\.verify\.result == 'success'$/m);
  assert.match(lane,/ref: \$\{\{ github\.event\.workflow_run\.head_sha \}\}/);
  assert.match(lane,/persist-credentials: false/);
  assert.match(lane,/flutter-version: "3\.47\.9"/);
  assert.equal((lane.match(/test "\$\(gh api "repos\/\$REPOSITORY\/commits\/main" --jq \.sha\)" = "\$SHA"/g)||[]).length,2);
  assert.match(lane,/bash scripts\/run-isolated-profile-widget\.sh "\$SHA" "\$RUNNER_TEMP\/xmood-room-widget-\$GITHUB_RUN_ATTEMPT" room/);
  assert.match(lane,/name: isolated-room-widget-\$\{\{ github\.event\.workflow_run\.head_sha \}\}/);
  assert.doesNotMatch(lane,/secrets\.|vars\.|continue-on-error|release_authorized=true|x-mood-test-receipt|deploy|emulators:(?:exec|start)/);
  assert.doesNotMatch(workflow.slice(workflow.indexOf('  independent_profile_widget:'),workflow.indexOf('  independent_room_widget:')),/xmood-room-widget|isolated-room-widget/);
  const src=read('scripts/run-isolated-profile-widget.sh');
  const inside=src.slice(src.indexOf('== --inside'),src.indexOf('== --setup'));
  assert.match(src,/room\) prefix=ROOM_WIDGET/);
  assert.match(inside,/room\) \/sdk\/bin\/flutter test --no-pub --machine test\/widgets\/room_entry_actions_test\.dart/);
  assert.match(src,/room\) inputs=\(pubspec\.yaml pubspec\.lock lib\/widgets\/room_entry_actions\.dart lib\/services\/room_entry_projection\.dart lib\/services\/app_language_service\.dart test\/widgets\/room_entry_actions_test\.dart assets\)/);
  assert.match(read('scripts/verify-profile-widget-events.py'),/expected, prefix = EXPECTED_ROOM, "ROOM_WIDGET"/);
  const adapter=read('lib/screens/rooms_screen.dart');
  assert.match(adapter,/RoomEntryActions\(room: room, joined: joined/);
  assert.match(adapter,/_callRoomService\(FirebaseFunctions\.instance\.httpsCallable\('joinRoom'\), \{'roomId': id\}\)/);
  assert.doesNotMatch(inside,/flutter test[^\n]*\$suite|flutter test[^\n]*\$[1-9]/);
});
test('room literal suite rejects host namespace, arbitrary aliases and provider imports',()=>{
  const {spawnSync,execFileSync}=require('node:child_process');
  const path=require('node:path');
  const ns=kind=>execFileSync('stat',['-Lc','%i','/proc/self/ns/'+kind],{encoding:'utf8'}).trim();
  const args=['scripts/run-isolated-profile-widget.sh','--inside','0'.repeat(40),'1000','1000',ns('net'),ns('mnt'),ns('pid')];
  const host=spawnSync('bash',[...args,'room'],{encoding:'utf8'});
  assert.equal(host.status,78);
  assert.match(host.stderr,/ROOM_WIDGET_BLOCKED:namespace-not-fresh/);
  for(const name of ['room_entry_actions_test.dart','room/../store','rooms','Room','room ']){
    const rejected=spawnSync('bash',[...args,name],{encoding:'utf8'});
    assert.equal(rejected.status,78);
    assert.match(rejected.stderr,/PROFILE_WIDGET_BLOCKED:unreviewed-suite/);
  }
  const paths=['lib/widgets/room_entry_actions.dart','lib/services/room_entry_projection.dart',
    'lib/services/app_language_service.dart','test/widgets/room_entry_actions_test.dart'];
  for(const file of paths){
    for(const [,dependency] of read(file).matchAll(/(?:import|export|part)\s+'([^']+)'/g)){
      assert.doesNotMatch(dependency,/firebase|cloud_functions|chat_room_screen|rooms_screen|room_moderation_screen|main\.dart/);
      const local=dependency.startsWith('package:x_mood_app/')?'lib/'+dependency.slice('package:x_mood_app/'.length):
        dependency.startsWith('package:')||dependency.startsWith('dart:')?null:path.posix.normalize(path.posix.join(path.posix.dirname(file),dependency));
      if(local) assert.ok(paths.includes(local),file+' imports unreviewed '+local);
    }
  }
  const names=[...read(paths.at(-1)).matchAll(/\btest(?:Widgets)?\('([^']+)'/g)].map(m=>m[1]);
  assert.equal(names.length,4);
  const verifier=read('scripts/verify-profile-widget-events.py');
  const expected=verifier.slice(verifier.indexOf('EXPECTED_ROOM ='),verifier.indexOf('def verify('));
  for (const name of names) assert.ok(expected.includes('"'+name+'"'));
});

test('safety suite stages only provider-free entry controls and named dependency closure',()=>{
  const workflow=read('.github/workflows/execution-verification-gate.yml');
  const lane=workflow.slice(workflow.indexOf('  independent_safety_widget:'),workflow.indexOf('  independent_direct_chat_state:'));
  assert.match(lane,/^    needs: verify$/m);
  assert.match(lane,/^    if: needs\.verify\.result == 'success'$/m);
  assert.match(lane,/ref: \$\{\{ github\.event\.workflow_run\.head_sha \}\}/);
  assert.match(lane,/persist-credentials: false/);
  assert.match(lane,/flutter-version: "3\.47\.9"/);
  assert.equal((lane.match(/test "\$\(gh api "repos\/\$REPOSITORY\/commits\/main" --jq \.sha\)" = "\$SHA"/g)||[]).length,2);
  assert.match(lane,/bash scripts\/run-isolated-profile-widget\.sh "\$SHA" "\$RUNNER_TEMP\/xmood-safety-widget-\$GITHUB_RUN_ATTEMPT" safety/);
  assert.match(lane,/name: isolated-safety-widget-\$\{\{ github\.event\.workflow_run\.head_sha \}\}/);
  assert.doesNotMatch(lane,/secrets\.|vars\.|continue-on-error|release_authorized=true|x-mood-test-receipt|deploy|emulators:(?:exec|start)/);
  assert.doesNotMatch(workflow.slice(workflow.indexOf('  independent_profile_widget:'),workflow.indexOf('  independent_safety_widget:')),/xmood-safety-widget|isolated-safety-widget/);
  const src=read('scripts/run-isolated-profile-widget.sh');
  const inside=src.slice(src.indexOf('== --inside'),src.indexOf('== --setup'));
  assert.match(src,/safety\) prefix=SAFETY_WIDGET/);
  assert.match(inside,/safety\) \/sdk\/bin\/flutter test --no-pub --machine test\/widgets\/safety_report_submission_test\.dart/);
  assert.match(src,/safety\) inputs=\(pubspec\.yaml pubspec\.lock lib\/widgets\/safety_report_form\.dart lib\/services\/safety_report_submission\.dart lib\/services\/app_language_service\.dart test\/widgets\/safety_report_submission_test\.dart assets\)/);
  assert.match(read('scripts/verify-profile-widget-events.py'),/expected, prefix = EXPECTED_SAFETY, "SAFETY_WIDGET"/);
  const adapter=read('lib/screens/safety_center_screen.dart');
  assert.match(adapter,/SafetyReportForm\(/);
  assert.match(adapter,/httpsCallable\('submitSafetyReport'\)/);
  assert.doesNotMatch(inside,/flutter test[^\n]*\$suite|flutter test[^\n]*\$[1-9]/);
});
test('safety literal suite rejects host namespace, arbitrary aliases and provider imports',()=>{
  const {spawnSync,execFileSync}=require('node:child_process');
  const path=require('node:path');
  const ns=kind=>execFileSync('stat',['-Lc','%i','/proc/self/ns/'+kind],{encoding:'utf8'}).trim();
  const args=['scripts/run-isolated-profile-widget.sh','--inside','0'.repeat(40),'1000','1000',ns('net'),ns('mnt'),ns('pid')];
  const host=spawnSync('bash',[...args,'safety'],{encoding:'utf8'});
  assert.equal(host.status,78);
  assert.match(host.stderr,/SAFETY_WIDGET_BLOCKED:namespace-not-fresh/);
  for(const name of ['safety_report_submission_test.dart','safety/../store','reports','Safety','safety ']){
    const rejected=spawnSync('bash',[...args,name],{encoding:'utf8'});
    assert.equal(rejected.status,78);
    assert.match(rejected.stderr,/PROFILE_WIDGET_BLOCKED:unreviewed-suite/);
  }
  const paths=['lib/widgets/safety_report_form.dart','lib/services/safety_report_submission.dart',
    'lib/services/app_language_service.dart','test/widgets/safety_report_submission_test.dart'];
  for(const file of paths){
    for(const [,dependency] of read(file).matchAll(/(?:import|export|part)\s+'([^']+)'/g)){
      assert.doesNotMatch(dependency,/firebase|cloud_functions|safety_center_screen|auth_gate|main\.dart/);
      const local=dependency.startsWith('package:x_mood_app/')?'lib/'+dependency.slice('package:x_mood_app/'.length):
        dependency.startsWith('package:')||dependency.startsWith('dart:')?null:path.posix.normalize(path.posix.join(path.posix.dirname(file),dependency));
      if(local) assert.ok(paths.includes(local),file+' imports unreviewed '+local);
    }
  }
  const names=[...read(paths.at(-1)).matchAll(/\btest(?:Widgets)?\('([^']+)'/g)].map(m=>m[1]);
  assert.equal(names.length,6);
  const verifier=read('scripts/verify-profile-widget-events.py');
  const expected=verifier.slice(verifier.indexOf('EXPECTED_SAFETY ='),verifier.indexOf('def verify('));
  for (const name of names) assert.ok(expected.includes('"'+name+'"'));
});

test('direct chat suite stages only provider-free state and named dependency closure',()=>{
  const workflow=read('.github/workflows/execution-verification-gate.yml');
  const lane=workflow.slice(workflow.indexOf('  independent_direct_chat_state:'),workflow.indexOf('  independent_incoming_call_route:'));
  assert.match(lane,/^    needs: verify$/m);
  assert.match(lane,/^    if: needs\.verify\.result == 'success'$/m);
  assert.match(lane,/ref: \$\{\{ github\.event\.workflow_run\.head_sha \}\}/);
  assert.match(lane,/persist-credentials: false/);
  assert.match(lane,/flutter-version: "3\.47\.9"/);
  assert.equal((lane.match(/test "\$\(gh api "repos\/\$REPOSITORY\/commits\/main" --jq \.sha\)" = "\$SHA"/g)||[]).length,2);
  assert.match(lane,/bash scripts\/run-isolated-profile-widget\.sh "\$SHA" "\$RUNNER_TEMP\/xmood-direct-chat-state-\$GITHUB_RUN_ATTEMPT" direct_chat/);
  assert.match(lane,/name: isolated-direct-chat-state-\$\{\{ github\.event\.workflow_run\.head_sha \}\}/);
  assert.doesNotMatch(lane,/secrets\.|vars\.|continue-on-error|release_authorized=true|x-mood-test-receipt|deploy|emulators:(?:exec|start)/);
  assert.doesNotMatch(workflow.slice(workflow.indexOf('  independent_profile_widget:'),workflow.indexOf('  independent_direct_chat_state:')),/xmood-direct-chat-state|isolated-direct-chat-state/);
  const src=read('scripts/run-isolated-profile-widget.sh');
  const inside=src.slice(src.indexOf('== --inside'),src.indexOf('== --setup'));
  assert.match(src,/direct_chat\) prefix=DIRECT_CHAT_STATE/);
  assert.match(inside,/direct_chat\) \/sdk\/bin\/flutter test --no-pub --machine test\/widgets\/direct_chat_block_state_test\.dart/);
  assert.match(src,/direct_chat\) inputs=\(pubspec\.yaml pubspec\.lock lib\/services\/direct_chat_block_state\.dart test\/widgets\/direct_chat_block_state_test\.dart assets\)/);
  assert.match(read('scripts/verify-profile-widget-events.py'),/expected, prefix = EXPECTED_DIRECT_CHAT, "DIRECT_CHAT_STATE"/);
  const adapter=read('lib/screens/direct_chat_screen.dart');
  assert.match(adapter,/DirectChatBlockState\(/);
  assert.match(adapter,/httpsCallable\('getMyBlockedUsers'\)/);
  assert.doesNotMatch(inside,/flutter test[^\n]*\$suite|flutter test[^\n]*\$[1-9]/);
});
test('direct chat literal suite rejects host namespace, arbitrary aliases and provider imports',()=>{
  const {spawnSync,execFileSync}=require('node:child_process');
  const path=require('node:path');
  const ns=kind=>execFileSync('stat',['-Lc','%i','/proc/self/ns/'+kind],{encoding:'utf8'}).trim();
  const args=['scripts/run-isolated-profile-widget.sh','--inside','0'.repeat(40),'1000','1000',ns('net'),ns('mnt'),ns('pid')];
  const host=spawnSync('bash',[...args,'direct_chat'],{encoding:'utf8'});
  assert.equal(host.status,78);
  assert.match(host.stderr,/DIRECT_CHAT_STATE_BLOCKED:namespace-not-fresh/);
  for(const name of ['direct_chat_block_state_test.dart','direct_chat/../store','direct-chat','Direct_chat','direct_chat ']){
    const rejected=spawnSync('bash',[...args,name],{encoding:'utf8'});
    assert.equal(rejected.status,78);
    assert.match(rejected.stderr,/PROFILE_WIDGET_BLOCKED:unreviewed-suite/);
  }
  const paths=['lib/services/direct_chat_block_state.dart','test/widgets/direct_chat_block_state_test.dart'];
  for(const file of paths){
    for(const [,dependency] of read(file).matchAll(/(?:import|export|part)\s+'([^']+)'/g)){
      assert.doesNotMatch(dependency,/firebase|cloud_functions|direct_chat_screen|auth_gate|main\.dart/);
      assert.ok(['dart:async','package:flutter_test/flutter_test.dart','package:x_mood_app/services/direct_chat_block_state.dart'].includes(dependency),file+' imports unreviewed '+dependency);
      const local=dependency.startsWith('package:x_mood_app/')?'lib/'+dependency.slice('package:x_mood_app/'.length):
        dependency.startsWith('package:')||dependency.startsWith('dart:')?null:path.posix.normalize(path.posix.join(path.posix.dirname(file),dependency));
      if(local) assert.ok(paths.includes(local),file+' imports unreviewed '+local);
    }
  }
  const names=[...read(paths.at(-1)).matchAll(/\btest(?:Widgets)?\('([^']+)'/g)].map(m=>m[1]);
  assert.equal(names.length,4);
  const verifier=read('scripts/verify-profile-widget-events.py');
  const expected=verifier.slice(verifier.indexOf('EXPECTED_DIRECT_CHAT ='),verifier.indexOf('def verify('));
  for (const name of names) assert.ok(expected.includes('"'+name+'"'));
});

test('incoming call suite stages only provider-free state and named dependency closure',()=>{
  const workflow=read('.github/workflows/execution-verification-gate.yml');
  const lane=workflow.slice(workflow.indexOf('  independent_incoming_call_route:'),workflow.indexOf('  independent_support_entry_widget:'));
  assert.match(lane,/^    needs: verify$/m);
  assert.match(lane,/^    if: needs\.verify\.result == 'success'$/m);
  assert.match(lane,/ref: \$\{\{ github\.event\.workflow_run\.head_sha \}\}/);
  assert.match(lane,/persist-credentials: false/);
  assert.match(lane,/flutter-version: "3\.47\.9"/);
  assert.equal((lane.match(/test "\$\(gh api "repos\/\$REPOSITORY\/commits\/main" --jq \.sha\)" = "\$SHA"/g)||[]).length,2);
  assert.match(lane,/bash scripts\/run-isolated-profile-widget\.sh "\$SHA" "\$RUNNER_TEMP\/xmood-incoming-call-route-\$GITHUB_RUN_ATTEMPT" incoming_call/);
  assert.match(lane,/name: isolated-incoming-call-route-\$\{\{ github\.event\.workflow_run\.head_sha \}\}/);
  assert.doesNotMatch(lane,/secrets\.|vars\.|continue-on-error|release_authorized=true|x-mood-test-receipt|deploy|emulators:(?:exec|start)/);
  assert.doesNotMatch(workflow.slice(workflow.indexOf('  independent_profile_widget:'),workflow.indexOf('  independent_incoming_call_route:')),/xmood-incoming-call-route|isolated-incoming-call-route/);
  const src=read('scripts/run-isolated-profile-widget.sh');
  const inside=src.slice(src.indexOf('== --inside'),src.indexOf('== --setup'));
  assert.match(src,/incoming_call\) prefix=INCOMING_CALL_ROUTE/);
  assert.match(inside,/incoming_call\) \/sdk\/bin\/flutter test --no-pub --machine test\/widgets\/incoming_call_route_guard_test\.dart/);
  assert.match(src,/incoming_call\) inputs=\(pubspec\.yaml pubspec\.lock lib\/services\/incoming_call_route_guard\.dart test\/widgets\/incoming_call_route_guard_test\.dart assets\)/);
  assert.match(read('scripts/verify-profile-widget-events.py'),/expected, prefix = EXPECTED_INCOMING_CALL, "INCOMING_CALL_ROUTE"/);
  const adapter=read('lib/screens/main_user_screen.dart');
  assert.match(adapter,/IncomingCallRouteGuard\(/);
  assert.match(adapter,/httpsCallable\('getActiveCall'\)/);
  assert.doesNotMatch(inside,/flutter test[^\n]*\$suite|flutter test[^\n]*\$[1-9]/);
});
test('incoming call literal suite rejects host namespace, arbitrary aliases and provider imports',()=>{
  const {spawnSync,execFileSync}=require('node:child_process');
  const path=require('node:path');
  const ns=kind=>execFileSync('stat',['-Lc','%i','/proc/self/ns/'+kind],{encoding:'utf8'}).trim();
  const args=['scripts/run-isolated-profile-widget.sh','--inside','0'.repeat(40),'1000','1000',ns('net'),ns('mnt'),ns('pid')];
  const host=spawnSync('bash',[...args,'incoming_call'],{encoding:'utf8'});
  assert.equal(host.status,78);
  assert.match(host.stderr,/INCOMING_CALL_ROUTE_BLOCKED:namespace-not-fresh/);
  for(const name of ['incoming_call_route_guard_test.dart','incoming_call/../store','incoming-call','Incoming_call','incoming_call ']){
    const rejected=spawnSync('bash',[...args,name],{encoding:'utf8'});
    assert.equal(rejected.status,78);
    assert.match(rejected.stderr,/PROFILE_WIDGET_BLOCKED:unreviewed-suite/);
  }
  const paths=['lib/services/incoming_call_route_guard.dart','test/widgets/incoming_call_route_guard_test.dart'];
  for(const file of paths){
    for(const [,dependency] of read(file).matchAll(/(?:import|export|part)\s+'([^']+)'/g)){
      assert.doesNotMatch(dependency,/firebase|cloud_functions|main_user_screen|auth_gate|main\.dart/);
      assert.ok(['dart:async','package:flutter_test/flutter_test.dart','package:x_mood_app/services/incoming_call_route_guard.dart'].includes(dependency),file+' imports unreviewed '+dependency);
      const local=dependency.startsWith('package:x_mood_app/')?'lib/'+dependency.slice('package:x_mood_app/'.length):
        dependency.startsWith('package:')||dependency.startsWith('dart:')?null:path.posix.normalize(path.posix.join(path.posix.dirname(file),dependency));
      if(local) assert.ok(paths.includes(local),file+' imports unreviewed '+local);
    }
  }
  const names=[...read(paths.at(-1)).matchAll(/\btest(?:Widgets)?\('([^']+)'/g)].map(m=>m[1]);
  assert.equal(names.length,3);
  const verifier=read('scripts/verify-profile-widget-events.py');
  const expected=verifier.slice(verifier.indexOf('EXPECTED_INCOMING_CALL ='),verifier.indexOf('def verify('));
  for (const name of names) assert.ok(expected.includes('"'+name+'"'));
});

test('support entry suite stages only provider-free notice controls and named dependency closure',()=>{
  const workflow=read('.github/workflows/execution-verification-gate.yml');
  const lane=workflow.slice(workflow.indexOf('  independent_support_entry_widget:'),workflow.indexOf('  independent_notification_ui_widget:'));
  assert.match(lane,/^    needs: verify$/m);
  assert.match(lane,/^    if: needs\.verify\.result == 'success'$/m);
  assert.match(lane,/ref: \$\{\{ github\.event\.workflow_run\.head_sha \}\}/);
  assert.match(lane,/persist-credentials: false/);
  assert.match(lane,/flutter-version: "3\.47\.9"/);
  assert.equal((lane.match(/test "\$\(gh api "repos\/\$REPOSITORY\/commits\/main" --jq \.sha\)" = "\$SHA"/g)||[]).length,2);
  assert.match(lane,/bash scripts\/run-isolated-profile-widget\.sh "\$SHA" "\$RUNNER_TEMP\/xmood-support-entry-widget-\$GITHUB_RUN_ATTEMPT" support_entry/);
  assert.match(lane,/name: isolated-support-entry-widget-\$\{\{ github\.event\.workflow_run\.head_sha \}\}/);
  assert.doesNotMatch(lane,/secrets\.|vars\.|continue-on-error|release_authorized=true|x-mood-test-receipt|deploy|emulators:(?:exec|start)/);
  assert.doesNotMatch(workflow.slice(workflow.indexOf('  independent_profile_widget:'),workflow.indexOf('  independent_support_entry_widget:')),/xmood-support-entry-widget|isolated-support-entry-widget/);
  const src=read('scripts/run-isolated-profile-widget.sh');
  const inside=src.slice(src.indexOf('== --inside'),src.indexOf('== --setup'));
  assert.match(src,/support_entry\) prefix=SUPPORT_ENTRY_WIDGET/);
  assert.match(inside,/support_entry\) \/sdk\/bin\/flutter test --no-pub --machine test\/widgets\/support_desk_unavailable_entry_test\.dart/);
  assert.match(src,/support_entry\) inputs=\(pubspec\.yaml pubspec\.lock lib\/widgets\/support_desk_unavailable_entry\.dart lib\/widgets\/service_unavailable_notice\.dart lib\/services\/app_language_service\.dart test\/widgets\/support_desk_unavailable_entry_test\.dart assets\)/);
  assert.match(read('scripts/verify-profile-widget-events.py'),/expected, prefix = EXPECTED_SUPPORT_ENTRY, "SUPPORT_ENTRY_WIDGET"/);
  const adapter=read('lib/screens/main_user_screen.dart');
  assert.match(adapter,/SupportDeskUnavailableEntry\(desk:UnavailableSupportDesk.ads/);
  assert.match(read('lib/screens/media_workspace_screen.dart'),/SupportDeskUnavailableEntry\(desk:UnavailableSupportDesk.mediaWorkspace/);
  assert.match(read('lib/screens/login_screen.dart'),/SupportDeskUnavailableEntry\(desk:UnavailableSupportDesk.external/);
  assert.doesNotMatch(inside,/flutter test[^\n]*\$suite|flutter test[^\n]*\$[1-9]/);
});
test('support entry literal suite rejects host namespace, arbitrary aliases and provider imports',()=>{
  const {spawnSync,execFileSync}=require('node:child_process');
  const path=require('node:path');
  const ns=kind=>execFileSync('stat',['-Lc','%i','/proc/self/ns/'+kind],{encoding:'utf8'}).trim();
  const args=['scripts/run-isolated-profile-widget.sh','--inside','0'.repeat(40),'1000','1000',ns('net'),ns('mnt'),ns('pid')];
  const host=spawnSync('bash',[...args,'support_entry'],{encoding:'utf8'});
  assert.equal(host.status,78);
  assert.match(host.stderr,/SUPPORT_ENTRY_WIDGET_BLOCKED:namespace-not-fresh/);
  for(const name of ['support_desk_unavailable_entry_test.dart','support_entry/../store','support-entry','Support_entry','support_entry ']){
    const rejected=spawnSync('bash',[...args,name],{encoding:'utf8'});
    assert.equal(rejected.status,78);
    assert.match(rejected.stderr,/PROFILE_WIDGET_BLOCKED:unreviewed-suite/);
  }
  const paths=['lib/widgets/support_desk_unavailable_entry.dart','lib/widgets/service_unavailable_notice.dart','lib/services/app_language_service.dart','test/widgets/support_desk_unavailable_entry_test.dart'];
  for(const file of paths){
    for(const [,dependency] of read(file).matchAll(/(?:import|export|part)\s+'([^']+)'/g)){
      assert.doesNotMatch(dependency,/firebase|cloud_functions|main_user_screen|auth_gate|main\.dart/);
      assert.ok(['dart:math','package:flutter/material.dart','package:flutter_test/flutter_test.dart','package:shared_preferences/shared_preferences.dart','package:x_mood_app/services/app_language_service.dart','package:x_mood_app/widgets/support_desk_unavailable_entry.dart','../services/app_language_service.dart','service_unavailable_notice.dart'].includes(dependency),file+' imports unreviewed '+dependency);
      const local=dependency.startsWith('package:x_mood_app/')?'lib/'+dependency.slice('package:x_mood_app/'.length):
        dependency.startsWith('package:')||dependency.startsWith('dart:')?null:path.posix.normalize(path.posix.join(path.posix.dirname(file),dependency));
      if(local) assert.ok(paths.includes(local),file+' imports unreviewed '+local);
    }
  }
  const names=[...read(paths.at(-1)).matchAll(/\btest(?:Widgets)?\('([^']+)'/g)].map(m=>m[1]);
  assert.equal(names.length,2);
  const verifier=read('scripts/verify-profile-widget-events.py');
  const expected=verifier.slice(verifier.indexOf('EXPECTED_SUPPORT_ENTRY ='),verifier.indexOf('def verify('));
  for (const name of names) assert.ok(expected.includes('"'+name+'"'));
});

test('member notification suite stages only provider-free notice controls and named dependency closure',()=>{
  const workflow=read('.github/workflows/execution-verification-gate.yml');
  const lane=workflow.slice(workflow.indexOf('  independent_notification_ui_widget:'),workflow.indexOf('  independent_discovery_ui_widget:'));
  assert.match(lane,/^    needs: verify$/m);
  assert.match(lane,/^    if: needs\.verify\.result == 'success'$/m);
  assert.match(lane,/ref: \$\{\{ github\.event\.workflow_run\.head_sha \}\}/);
  assert.match(lane,/persist-credentials: false/);
  assert.match(lane,/flutter-version: "3\.47\.9"/);
  assert.equal((lane.match(/test "\$\(gh api "repos\/\$REPOSITORY\/commits\/main" --jq \.sha\)" = "\$SHA"/g)||[]).length,2);
  assert.match(lane,/bash scripts\/run-isolated-profile-widget\.sh "\$SHA" "\$RUNNER_TEMP\/xmood-member-notification-widget-\$GITHUB_RUN_ATTEMPT" notification_ui/);
  assert.match(lane,/name: isolated-member-notification-widget-\$\{\{ github\.event\.workflow_run\.head_sha \}\}/);
  assert.doesNotMatch(lane,/secrets\.|vars\.|continue-on-error|release_authorized=true|x-mood-test-receipt|deploy|emulators:(?:exec|start)/);
  assert.doesNotMatch(workflow.slice(workflow.indexOf('  independent_profile_widget:'),workflow.indexOf('  independent_notification_ui_widget:')),/xmood-member-notification-widget|isolated-member-notification-widget/);
  const src=read('scripts/run-isolated-profile-widget.sh');
  const inside=src.slice(src.indexOf('== --inside'),src.indexOf('== --setup'));
  assert.match(src,/notification_ui\) prefix=MEMBER_NOTIFICATION_WIDGET/);
  assert.match(inside,/notification_ui\) \/sdk\/bin\/flutter test --no-pub --machine test\/widgets\/member_notification_view_test\.dart/);
  assert.match(src,/notification_ui\) inputs=\(pubspec\.yaml pubspec\.lock lib\/widgets\/member_notification_view\.dart lib\/services\/member_notification_projection\.dart lib\/services\/app_language_service\.dart test\/widgets\/member_notification_view_test\.dart assets\)/);
  assert.match(read('scripts/verify-profile-widget-events.py'),/expected, prefix = EXPECTED_NOTIFICATION_UI, "MEMBER_NOTIFICATION_WIDGET"/);
  const adapter=read('lib/screens/main_user_screen.dart');
  assert.match(adapter,/NotificationCenterScreen\(currentUserId:widget.userId/);
  assert.doesNotMatch(inside,/flutter test[^\n]*\$suite|flutter test[^\n]*\$[1-9]/);
});
test('member notification literal suite rejects host namespace, arbitrary aliases and provider imports',()=>{
  const {spawnSync,execFileSync}=require('node:child_process');
  const path=require('node:path');
  const ns=kind=>execFileSync('stat',['-Lc','%i','/proc/self/ns/'+kind],{encoding:'utf8'}).trim();
  const args=['scripts/run-isolated-profile-widget.sh','--inside','0'.repeat(40),'1000','1000',ns('net'),ns('mnt'),ns('pid')];
  const host=spawnSync('bash',[...args,'notification_ui'],{encoding:'utf8'});
  assert.equal(host.status,78);
  assert.match(host.stderr,/MEMBER_NOTIFICATION_WIDGET_BLOCKED:namespace-not-fresh/);
  for(const name of ['member_notification_view_test.dart','notification_ui/../store','member-notification','Notification_ui','notification_ui ']){
    const rejected=spawnSync('bash',[...args,name],{encoding:'utf8'});
    assert.equal(rejected.status,78);
    assert.match(rejected.stderr,/PROFILE_WIDGET_BLOCKED:unreviewed-suite/);
  }
  const paths=['lib/widgets/member_notification_view.dart','lib/services/member_notification_projection.dart','lib/services/app_language_service.dart','test/widgets/member_notification_view_test.dart'];
  for(const file of paths){
    for(const [,dependency] of read(file).matchAll(/(?:import|export|part)\s+'([^']+)'/g)){
      assert.doesNotMatch(dependency,/firebase|cloud_functions|main_user_screen|auth_gate|main\.dart/);
      assert.ok(['dart:async','package:flutter/material.dart','package:flutter_test/flutter_test.dart','package:shared_preferences/shared_preferences.dart','package:x_mood_app/services/app_language_service.dart','package:x_mood_app/widgets/member_notification_view.dart','../services/app_language_service.dart','../services/member_notification_projection.dart','package:x_mood_app/services/member_notification_projection.dart'].includes(dependency),file+' imports unreviewed '+dependency);
      const local=dependency.startsWith('package:x_mood_app/')?'lib/'+dependency.slice('package:x_mood_app/'.length):
        dependency.startsWith('package:')||dependency.startsWith('dart:')?null:path.posix.normalize(path.posix.join(path.posix.dirname(file),dependency));
      if(local) assert.ok(paths.includes(local),file+' imports unreviewed '+local);
    }
  }
  const names=[...read(paths.at(-1)).matchAll(/\btest(?:Widgets)?\('([^']+)'/g)].map(m=>m[1]);
  assert.equal(names.length,6);
  const verifier=read('scripts/verify-profile-widget-events.py');
  const expected=verifier.slice(verifier.indexOf('EXPECTED_NOTIFICATION_UI ='),verifier.indexOf('def verify('));
  for (const name of names) assert.ok(expected.includes('"'+name+'"'));
});

test('member discovery suite stages only provider-free notice controls and named dependency closure',()=>{
  const workflow=read('.github/workflows/execution-verification-gate.yml');
  const lane=workflow.slice(workflow.indexOf('  independent_discovery_ui_widget:'),workflow.indexOf('  independent_room_renewal_widget:'));
  assert.match(lane,/^    needs: verify$/m);
  assert.match(lane,/^    if: needs\.verify\.result == 'success'$/m);
  assert.match(lane,/ref: \$\{\{ github\.event\.workflow_run\.head_sha \}\}/);
  assert.match(lane,/persist-credentials: false/);
  assert.match(lane,/flutter-version: "3\.47\.9"/);
  assert.equal((lane.match(/test "\$\(gh api "repos\/\$REPOSITORY\/commits\/main" --jq \.sha\)" = "\$SHA"/g)||[]).length,2);
  assert.match(lane,/bash scripts\/run-isolated-profile-widget\.sh "\$SHA" "\$RUNNER_TEMP\/xmood-member-discovery-widget-\$GITHUB_RUN_ATTEMPT" discovery_ui/);
  assert.match(lane,/name: isolated-member-discovery-widget-\$\{\{ github\.event\.workflow_run\.head_sha \}\}/);
  assert.doesNotMatch(lane,/secrets\.|vars\.|continue-on-error|release_authorized=true|x-mood-test-receipt|deploy|emulators:(?:exec|start)/);
  assert.doesNotMatch(workflow.slice(workflow.indexOf('  independent_profile_widget:'),workflow.indexOf('  independent_discovery_ui_widget:')),/xmood-member-discovery-widget|isolated-member-discovery-widget/);
  const src=read('scripts/run-isolated-profile-widget.sh');
  const inside=src.slice(src.indexOf('== --inside'),src.indexOf('== --setup'));
  assert.match(src,/discovery_ui\) prefix=MEMBER_DISCOVERY_WIDGET/);
  assert.match(inside,/discovery_ui\) \/sdk\/bin\/flutter test --no-pub --machine test\/widgets\/member_discovery_view_test\.dart/);
  assert.match(src,/discovery_ui\) inputs=\(pubspec\.yaml pubspec\.lock lib\/widgets\/member_discovery_view\.dart lib\/services\/app_language_service\.dart test\/widgets\/member_discovery_view_test\.dart assets\)/);
  assert.match(read('scripts/verify-profile-widget-events.py'),/expected, prefix = EXPECTED_DISCOVERY_UI, "MEMBER_DISCOVERY_WIDGET"/);
  const adapter=read('lib/screens/main_user_screen.dart');
  assert.match(adapter,/DiscoveryScreen\(currentUserId:widget.userId/);
  assert.doesNotMatch(inside,/flutter test[^\n]*\$suite|flutter test[^\n]*\$[1-9]/);
});
test('member discovery literal suite rejects host namespace, arbitrary aliases and provider imports',()=>{
  const {spawnSync,execFileSync}=require('node:child_process');
  const path=require('node:path');
  const ns=kind=>execFileSync('stat',['-Lc','%i','/proc/self/ns/'+kind],{encoding:'utf8'}).trim();
  const args=['scripts/run-isolated-profile-widget.sh','--inside','0'.repeat(40),'1000','1000',ns('net'),ns('mnt'),ns('pid')];
  const host=spawnSync('bash',[...args,'discovery_ui'],{encoding:'utf8'});
  assert.equal(host.status,78);
  assert.match(host.stderr,/MEMBER_DISCOVERY_WIDGET_BLOCKED:namespace-not-fresh/);
  for(const name of ['member_discovery_view_test.dart','discovery_ui/../store','member-discovery','Discovery_ui','discovery_ui ']){
    const rejected=spawnSync('bash',[...args,name],{encoding:'utf8'});
    assert.equal(rejected.status,78);
    assert.match(rejected.stderr,/PROFILE_WIDGET_BLOCKED:unreviewed-suite/);
  }
  const paths=['lib/widgets/member_discovery_view.dart','lib/services/app_language_service.dart','test/widgets/member_discovery_view_test.dart'];
  for(const file of paths){
    for(const [,dependency] of read(file).matchAll(/(?:import|export|part)\s+'([^']+)'/g)){
      assert.doesNotMatch(dependency,/firebase|cloud_functions|main_user_screen|auth_gate|main\.dart/);
      assert.ok(['dart:async','package:flutter/material.dart','package:flutter_test/flutter_test.dart','package:shared_preferences/shared_preferences.dart','package:x_mood_app/services/app_language_service.dart','package:x_mood_app/widgets/member_discovery_view.dart','../services/app_language_service.dart'].includes(dependency),file+' imports unreviewed '+dependency);
      const local=dependency.startsWith('package:x_mood_app/')?'lib/'+dependency.slice('package:x_mood_app/'.length):
        dependency.startsWith('package:')||dependency.startsWith('dart:')?null:path.posix.normalize(path.posix.join(path.posix.dirname(file),dependency));
      if(local) assert.ok(paths.includes(local),file+' imports unreviewed '+local);
    }
  }
  const names=[...read(paths.at(-1)).matchAll(/\btest(?:Widgets)?\('([^']+)'/g)].map(m=>m[1]);
  assert.equal(names.length,4);
  const verifier=read('scripts/verify-profile-widget-events.py');
  const expected=verifier.slice(verifier.indexOf('EXPECTED_DISCOVERY_UI ='),verifier.indexOf('def verify('));
  for (const name of names) assert.ok(expected.includes('"'+name+'"'));
});

test('room renewal suite stages only provider-free notice controls and named dependency closure',()=>{
  const workflow=read('.github/workflows/execution-verification-gate.yml');
  const lane=workflow.slice(workflow.indexOf('  independent_room_renewal_widget:'),workflow.indexOf('  independent_firestore_rules:'));
  assert.match(lane,/^    needs: verify$/m);
  assert.match(lane,/^    if: needs\.verify\.result == 'success'$/m);
  assert.match(lane,/ref: \$\{\{ github\.event\.workflow_run\.head_sha \}\}/);
  assert.match(lane,/persist-credentials: false/);
  assert.match(lane,/flutter-version: "3\.47\.9"/);
  assert.equal((lane.match(/test "\$\(gh api "repos\/\$REPOSITORY\/commits\/main" --jq \.sha\)" = "\$SHA"/g)||[]).length,2);
  assert.match(lane,/bash scripts\/run-isolated-profile-widget\.sh "\$SHA" "\$RUNNER_TEMP\/xmood-room-renewal-widget-\$GITHUB_RUN_ATTEMPT" room_renewal/);
  assert.match(lane,/name: isolated-room-renewal-widget-\$\{\{ github\.event\.workflow_run\.head_sha \}\}/);
  assert.doesNotMatch(lane,/secrets\.|vars\.|continue-on-error|release_authorized=true|x-mood-test-receipt|deploy|emulators:(?:exec|start)/);
  assert.doesNotMatch(workflow.slice(workflow.indexOf('  independent_profile_widget:'),workflow.indexOf('  independent_room_renewal_widget:')),/xmood-room-renewal-widget|isolated-room-renewal-widget/);
  const src=read('scripts/run-isolated-profile-widget.sh');
  const inside=src.slice(src.indexOf('== --inside'),src.indexOf('== --setup'));
  assert.match(src,/room_renewal\) prefix=ROOM_RENEWAL_WIDGET/);
  assert.match(inside,/room_renewal\) \/sdk\/bin\/flutter test --no-pub --machine test\/widgets\/room_renewal_offer_test\.dart/);
  assert.match(src,/room_renewal\) inputs=\(pubspec\.yaml pubspec\.lock lib\/widgets\/room_renewal_offer\.dart lib\/services\/room_renewal_intent\.dart lib\/services\/room_entry_projection\.dart lib\/services\/app_language_service\.dart test\/widgets\/room_renewal_offer_test\.dart assets\)/);
  assert.match(read('scripts/verify-profile-widget-events.py'),/expected, prefix = EXPECTED_ROOM_RENEWAL, "ROOM_RENEWAL_WIDGET"/);
  const adapter=read('lib/screens/rooms_screen.dart');
  assert.ok(adapter.includes('RoomRenewalOffer(plans:plans'));
  assert.doesNotMatch(inside,/flutter test[^\n]*\$suite|flutter test[^\n]*\$[1-9]/);
});
test('room renewal literal suite rejects host namespace, arbitrary aliases and provider imports',()=>{
  const {spawnSync,execFileSync}=require('node:child_process');
  const path=require('node:path');
  const ns=kind=>execFileSync('stat',['-Lc','%i','/proc/self/ns/'+kind],{encoding:'utf8'}).trim();
  const args=['scripts/run-isolated-profile-widget.sh','--inside','0'.repeat(40),'1000','1000',ns('net'),ns('mnt'),ns('pid')];
  const host=spawnSync('bash',[...args,'room_renewal'],{encoding:'utf8'});
  assert.equal(host.status,78);
  assert.match(host.stderr,/ROOM_RENEWAL_WIDGET_BLOCKED:namespace-not-fresh/);
  for(const name of ['room_renewal_offer_test.dart','room_renewal/../store','room-renewal','Room_renewal','room_renewal ']){
    const rejected=spawnSync('bash',[...args,name],{encoding:'utf8'});
    assert.equal(rejected.status,78);
    assert.match(rejected.stderr,/PROFILE_WIDGET_BLOCKED:unreviewed-suite/);
  }
  const paths=['lib/widgets/room_renewal_offer.dart','lib/services/room_renewal_intent.dart','lib/services/room_entry_projection.dart','lib/services/app_language_service.dart','test/widgets/room_renewal_offer_test.dart'];
  for(const file of paths){
    for(const [,dependency] of read(file).matchAll(/(?:import|export|part)\s+'([^']+)'/g)){
      assert.doesNotMatch(dependency,/firebase|cloud_functions|main_user_screen|auth_gate|main\.dart/);
      assert.ok(['dart:async','dart:convert','package:flutter/foundation.dart','package:flutter/material.dart','package:flutter_test/flutter_test.dart','package:shared_preferences/shared_preferences.dart','package:x_mood_app/services/app_language_service.dart','package:x_mood_app/widgets/room_renewal_offer.dart','../services/app_language_service.dart','../services/room_renewal_intent.dart','room_entry_projection.dart','package:x_mood_app/services/room_entry_projection.dart','package:x_mood_app/services/room_renewal_intent.dart'].includes(dependency),file+' imports unreviewed '+dependency);
      const local=dependency.startsWith('package:x_mood_app/')?'lib/'+dependency.slice('package:x_mood_app/'.length):
        dependency.startsWith('package:')||dependency.startsWith('dart:')?null:path.posix.normalize(path.posix.join(path.posix.dirname(file),dependency));
      if(local) assert.ok(paths.includes(local),file+' imports unreviewed '+local);
    }
  }
  const names=[...read(paths.at(-1)).matchAll(/\btest(?:Widgets)?\('([^']+)'/g)].map(m=>m[1]);
  assert.equal(names.length,4);
  const verifier=read('scripts/verify-profile-widget-events.py');
  const expected=verifier.slice(verifier.indexOf('EXPECTED_ROOM_RENEWAL ='),verifier.indexOf('def verify('));
  for (const name of names) assert.ok(expected.includes('"'+name+'"'));
});
