"""Validate the independently observed one-file composite Hosting release.

This record is historical readback, not general publication or authorization.
The original 15-file landing record remains historical only.
"""
import datetime as dt

STATE='SCOPED_COMPOSITE_LIVE_VERIFIED'
SCOPE='PUBLIC_LANDING_PWA_COMPOSITE_REPLACEMENT_ONLY'
CHANNEL='projects/mawda-app-2026/sites/x-mood-platform/channels/live'
PREDECESSOR={
    'channel':CHANNEL,
    'release':CHANNEL+'/releases/1798602732218000',
    'version':'projects/mawda-app-2026/sites/x-mood-platform/versions/72553d07d1e6bda4',
}
# The actual owner-accepted publication is pinned to official immutable archive
# digests, not a generic "PASS" or a caller-provided successor.
VERIFIED={
    'sourceSha':'bacbfe4eaec939e931d26ff1ed11189095cb95d8',
    'manifestSha256':'41aee4b2988662c9c2c4c2be644b497bc61d4d1c4cccd7fdf9f568917522cb4e',
    'buildRunId':'52749036332','buildRunAttempt':'1','candidateArtifactId':'18238873997',
    'candidateArtifactSha256':'4958bd77d3aa0d273e13900fe417a4ea6518bf14561145f7ac1ddadc2ee80805',
    'attestationArtifactId':'18241215144',
    'attestationArtifactSha256':'741ae5ee4fc53f7990ebe89ec5d4276593194a51524736774471fc5ec10baa43',
    'ownerCompositeAcceptanceEvidenceSha256':'efc8574dba7ae25d089101d8dfd0dcffbc9c6c07b68965c6700d37db1e018944',
    'releaseRunId':'52753211169','releaseRunAttempt':'1','liveEvidenceArtifactId':'18241687646',
    'liveEvidenceArtifactSha256':'3985f05f856d0628efe5f57acd9eae883c956288a22720b2f3184ac2c1017911',
    'observedAtUtc':'2026-12-30T12:49:52Z',
}
SUCCESSOR={
    'channel':CHANNEL,
    'release':CHANNEL+'/releases/1798634977870000',
    'version':'projects/mawda-app-2026/sites/x-mood-platform/versions/b879b5793c1208de',
}
READBACK={'actualLiveIdenticalFiles':32,'allConfiguredHeadersExact':True,'protectedRoutes':'404'}
def require(ok,reason):
    if not ok:
        raise ValueError(reason)
def validate_composite_record(row):
    require(row.get('newSiteState')==STATE,'COMPOSITE_STATE_NOT_ACTIVE')
    require(row.get('projectId')=='mawda-app-2026' and row.get('projectNumber')=='697303475139' and row.get('siteId')=='x-mood-platform','COMPOSITE_PROVIDER_IDENTITY_MISMATCH')
    e=row.get('scopedCompositeLiveReleaseEvidence')
    expected={**VERIFIED,'scope':SCOPE,'predecessorHostingReleaseIdentity':PREDECESSOR,
              'hostingReleaseIdentity':SUCCESSOR,'changedFiles':['landing.js'],
              'independentProofFilesPreserved':17,'before':READBACK,'after':READBACK,
              'actualUserDeviceAcceptance':'NOT_RUN','accountAuthentication':'NOT_RUN',
              'databaseAccess':'NONE','gatewayAcceptance':'NOT_RUN'}
    require(isinstance(e,dict) and e==expected,'COMPOSITE_EXACT_OWNER_AND_LIVE_EVIDENCE_MISMATCH')
    require(type(e['independentProofFilesPreserved']) is int and
            all(type(e[k]['actualLiveIdenticalFiles']) is int and e[k]['allConfiguredHeadersExact'] is True
                for k in ('before','after')),'COMPOSITE_READBACK_TYPES_INVALID')
    historical=row.get('scopedLiveReleaseEvidence')
    historical_identity={'channel':CHANNEL,'release':CHANNEL+'/releases/1798595580887000',
                         'version':'projects/mawda-app-2026/sites/x-mood-platform/versions/6975ab4a3fcb0ca7'}
    require(isinstance(historical,dict) and historical.get('hostingReleaseIdentity')==historical_identity and
            historical.get('sourceSha')=='73a19467a1d58d8fab46dc57e53c2e2ab63f1448' and
            historical.get('manifestSha256')=='42d75826e491985019d678dd0ee0eb9502887b80d85ceaec8383397653c68d7f' and
            historical.get('buildRunId')=='52656801675' and historical.get('releaseRunId')=='52658008804' and
            historical.get('liveEvidenceArtifactId')=='18202351805' and
            historical.get('liveEvidenceArtifactSha256')=='31238fd59f7ed324a893f08e7b68485601804720645aa9342d2a3be01c4bb3c6',
            'HISTORICAL_LANDING_RECORD_NOT_PRESERVED')
    old=dt.datetime.fromisoformat(row['siteStateObservedAtUtc'].replace('Z','+00:00'))
    new=dt.datetime.fromisoformat(e['observedAtUtc'].replace('Z','+00:00'))
    require(old.tzinfo is not None and old < new,'COMPOSITE_OBSERVATION_ORDER_INVALID')
    return e

def active_hosting_identity(row):
    state=row.get('newSiteState')
    if state==STATE:
        return validate_composite_record(row)['hostingReleaseIdentity']
    require(state=='SCOPED_LANDING_LIVE_VERIFIED' and 'scopedCompositeLiveReleaseEvidence' not in row,
            'HOSTING_ACTIVE_SCOPE_UNPROVEN')
    return row['scopedLiveReleaseEvidence']['hostingReleaseIdentity']
