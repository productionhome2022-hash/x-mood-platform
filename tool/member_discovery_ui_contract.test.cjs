'use strict';
const fs=require('node:fs');const {test}=require('node:test');const assert=require('node:assert/strict');
const read=p=>fs.readFileSync(p,'utf8');
test('Members stage uses current authenticated member and canonical route generation',()=>{
  const shell=read('lib/screens/main_user_screen.dart'),adapter=read('lib/screens/discovery_screen.dart');
  assert.match(shell,/DiscoveryScreen\(currentUserId:widget.userId,stageEpoch:.*_memberCanNavigate/);
  assert.match(shell,/_stageTopNames\[MemberSection.members\]=='member-root-members'\?_incomingNavigationEpoch:null/);
  assert.match(adapter,/!user.isAnonymous&&user.emailVerified/);assert.match(adapter,/auth.userChanges\(\).map\(member\)/);
  assert.match(adapter,/httpsCallable\('discoverMembers'\).call\(\)/);
  assert.equal((adapter.match(/if\(!current\(\)\)/g)||[]).length,2);
  assert.match(adapter,/!current\(\)\|\|stageEpoch\(\)==null\|\|!context.mounted/);
  assert.match(adapter,/ProfileScreen\(profileUserId:uid,currentUserId:currentUserId\)/);
  assert.doesNotMatch(adapter,/FirebaseFirestore|targetUid|avatarUrl|socialLinks/);
});
test('directory rejects malformed rows and performs fresh admission before navigation; only known local filters',()=>{
  const view=read('lib/widgets/member_discovery_view.dart');
  assert.match(view,/raw\['members'\] is! List/);assert.match(view,/rows.length>50/);assert.match(view,/!raw.codeUnits.any\(\(unit\)=>unit==0x2f\|\|unit==0x5c\|\|unit<0x20\|\|unit==0x7f\)/);assert.match(view,/uid==viewer\|\|!seen.add/);
  assert.match(view,/List<DiscoverableMember>.unmodifiable/);assert.match(view,/List<String>.unmodifiable/);
  assert.match(view,/_invalid=true;_members=const \[\]/);assert.match(view,/widget.stageEpoch\(\)!=epoch/);
  assert.match(view,/if\(!fresh.any\(\(item\)=>item.uid==uid\)\)/);
  assert.match(view,/await widget.openProfile\(uid\)/);
  assert.match(view,/ListView.separated/);assert.match(view,/Search loaded members/);assert.match(view,/Promoted listing/);
  assert.doesNotMatch(view,/NetworkImage|Image.network|FirebaseAuth|FirebaseFunctions|FirebaseFirestore|socialLinks|avatarUrl|\['userId'\]/);
});

test('all production DiscoveryScreen callsites supply the live owning stage epoch',()=>{
  const inbox=read('lib/screens/conversations_screen.dart'),shell=read('lib/screens/main_user_screen.dart');
  assert.match(inbox,/required this.discoveryStageEpoch/);
  assert.match(inbox,/RouteSettings\(name: 'member-inbox-discovery'\)/);
  assert.match(inbox,/DiscoveryScreen\(currentUserId:currentUserId,stageEpoch:discoveryStageEpoch\)/);
  assert.match(shell,/ConversationsScreen\(currentUserId:widget.userId,discoveryStageEpoch:.*_memberCanNavigate/);
  assert.match(shell,/_stageTopNames\[MemberSection.chats\]=='member-inbox-discovery'\?_incomingNavigationEpoch:null/);
  const paths=fs.readdirSync('lib/screens').filter(name=>name.endsWith('.dart'));
  let count=0;
  for(const name of paths){
    const source=read('lib/screens/'+name);
    for(const [,args] of source.matchAll(/(?<!const )DiscoveryScreen\(([^;]*?)(?:\);|\),)/gs)){
      count++;assert.match(args,/stageEpoch:/,name);
    }
  }
  assert.equal(count,2);
});
