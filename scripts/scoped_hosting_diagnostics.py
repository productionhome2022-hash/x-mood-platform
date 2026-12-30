"""Fixed-scope Hosting metadata diagnostics. Never emit provider payloads or credentials."""
import json
from datetime import datetime
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
from scoped_composite_live_record import active_hosting_identity

PROJECT = 'mawda-app-2026'
SITE = 'x-mood-platform'
# Channel listing, unlike site listing, requires local Firebase configuration.
# Use the fixed checked-out source rather than the isolated CLI working directory.
FIREBASE_CONFIG = Path(__file__).resolve().parents[1] / 'firebase.json'
SITE_NAMES = {f'projects/{p}/sites/{SITE}' for p in (PROJECT, '697303475139')}
COMMANDS = {
    'sites': ['firebase', 'hosting:sites:list', '--json', '--project', PROJECT, '--non-interactive'],
    'channels': ['firebase', 'hosting:channel:list', '--site', SITE, '--json', '--project', PROJECT, '--non-interactive', '--config', str(FIREBASE_CONFIG)],
}

def read_json(raw):
    try:
        return json.loads(raw)
    except (ValueError, UnicodeError):
        return None

def classify(raw, err, rc):
    value = read_json(raw)
    if rc == 0:
        return 'OK' if isinstance(value, dict) and value.get('status') == 'success' else 'UNEXPECTED_CLI_RESPONSE'
    # Match only known categories. No free-text output, no error code from arbitrary payload.
    # Pinned CLI JSON error envelope contains a string; decode it in memory so
    # escaped quotes in the channel-not-found diagnostic classify correctly.
    detail = value.get('error') if isinstance(value, dict) and value.get('status') == 'error' else None
    combined = (raw + b'\n' + err + (b'\n' + detail.encode('utf-8', errors='replace') if isinstance(detail, str) else b'')).lower()
    if re.search(rb'\b(401|unauthenticated|invalid_grant)\b|failed to authenticate|not logged in|authentication error', combined):
        return 'AUTHENTICATION_REJECTED'
    if re.search(rb'\b(403|permission_denied|forbidden)\b|(?:missing|insufficient) permissions?', combined):
        return 'PERMISSION_OR_POLICY_DENIED'
    if re.search(rb'\b(429|resource_exhausted)\b|quota exceeded|rate limit', combined):
        return 'QUOTA_OR_RATE_LIMIT'
    if b'not in a firebase project directory (could not locate firebase.json)' in combined:
        return 'FIREBASE_CONFIG_MISSING'
    if f'could not find channels for site "{SITE}"'.encode() in combined or re.search(rb'\b(404|not_found)\b', combined):
        return 'RESOURCE_NOT_FOUND'
    if re.search(rb'\b(500|502|503|504|econnreset|etimedout|enotfound)\b', combined):
        return 'PROVIDER_OR_TRANSPORT_FAILURE'
    return 'UNCLASSIFIED_CLI_FAILURE'

def emit(stage, result):
    print(f'HOSTING_DIAGNOSTIC stage={stage} result={result}', flush=True)

def query(stage, cwd):
    if stage == 'channels' and (not FIREBASE_CONFIG.is_file() or FIREBASE_CONFIG.is_symlink()):
        emit(stage, 'FIREBASE_CONFIG_MISSING')
        return None
    try:
        result = subprocess.run(COMMANDS[stage], cwd=cwd, capture_output=True, timeout=90, check=False)
    except (OSError, subprocess.TimeoutExpired):
        emit(stage, 'CLI_UNAVAILABLE_OR_TIMEOUT')
        return None
    outcome = classify(result.stdout, result.stderr, result.returncode)
    emit(stage, outcome)
    return result.stdout if outcome == 'OK' else None

def names(value):
    if isinstance(value, dict):
        if isinstance(value.get('name'), str) and value['name'] in SITE_NAMES:
            yield value['name']
        for child in value.values():
            yield from names(child)
    elif isinstance(value, list):
        for child in value:
            yield from names(child)

def check_sites(raw):
    return len(list(names(read_json(raw)))) == 1

def check_channels(raw, expected):
    value = read_json(raw)
    if not isinstance(value, dict):
        return False
    result = value.get('result')
    channels = result.get('channels') if isinstance(result, dict) else None
    if not isinstance(channels, list) or len(channels) != 1 or not isinstance(channels[0], dict):
        return False
    channel = channels[0]
    release = channel.get('release')
    version = release.get('version') if isinstance(release, dict) else None
    return (isinstance(version, dict) and channel.get('name') == expected.get('channel')
            and release.get('name') == expected.get('release') and version.get('name') == expected.get('version')
            and all(isinstance(expected.get(k), str) and expected[k] for k in ('channel', 'release', 'version')))


# Only for diagnostics after an exact site-list match. Keep the existing release
# admission predicate byte-for-byte unchanged. Resource names from the older
# REST form omit project; accept them here as observations of the proven site.
DIAGNOSTIC_SITE_NAMES = SITE_NAMES | {f'sites/{SITE}'}
RESOURCE_SUFFIX = {
    'channel': r'/channels/live',
    'release': r'(?:/channels/live)?/releases/([0-9]{16})',
    'version': r'/versions/([a-f0-9]{16})',
}

def diagnostic_resource(value, field):
    if not isinstance(value, str):
        return None
    for site in DIAGNOSTIC_SITE_NAMES:
        match = re.fullmatch(re.escape(site) + RESOURCE_SUFFIX[field], value)
        if match:
            return match.group(1) if match.lastindex else 'live'
    return None

def diagnostic_timestamp(value):
    if not isinstance(value, str) or not re.fullmatch(
            r'[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:\.[0-9]{1,9})?Z', value):
        return 'MISSING_OR_INVALID'
    try:
        datetime.fromisoformat(value[:-1] + '+00:00')
    except ValueError:
        return 'MISSING_OR_INVALID'
    return value

def diagnose_channels(raw, expected):
    value = read_json(raw)
    result = value.get('result') if isinstance(value, dict) else None
    channels = result.get('channels') if isinstance(result, dict) else None
    if not isinstance(channels, list):
        emit('channel_inventory', 'MISSING_OR_INVALID')
        return
    emit('channel_count', str(len(channels)))
    live = [c for c in channels if isinstance(c, dict) and diagnostic_resource(c.get('name'), 'channel') == 'live']
    emit('live_channel_count', str(len(live)))
    # Never emit IDs for duplicate, foreign or unrecognized channel resources.
    if len(live) != 1:
        emit('observed_channel_identity', 'MISSING_OR_AMBIGUOUS')
        return
    channel = live[0]
    release = channel.get('release')
    version = release.get('version') if isinstance(release, dict) else None
    observed = {
        'channel': channel.get('name'),
        'release': release.get('name') if isinstance(release, dict) else None,
        'version': version.get('name') if isinstance(version, dict) else None,
    }
    for field, name in observed.items():
        key = diagnostic_resource(name, field)
        expected_key = diagnostic_resource(expected.get(field), field)
        if key is None:
            emit('observed_' + field + '_identity', 'MISSING_OR_INVALID')
            continue
        emit('observed_' + field + '_name', name)
        comparison = ('EXPECTED_INVALID' if expected_key is None else
                      'EXACT' if name == expected.get(field) else
                      'EQUIVALENT_NAME_FORMAT' if key == expected_key else
                      'DIFFERENT_RESOURCE_ID')
        emit('observed_' + field + '_identity', comparison)
    emit('observed_channel_update_time', diagnostic_timestamp(channel.get('updateTime')))
    emit('observed_release_time', diagnostic_timestamp(release.get('releaseTime') if isinstance(release, dict) else None))

def main():
    if not os.environ.get('FIREBASE_TOKEN'):
        emit('credential', 'MISSING_EXISTING_CREDENTIAL')
        return 1
    # Private working directory contains any Firebase debug log, automatically deleted.
    with tempfile.TemporaryDirectory(prefix='xmood-hosting-diagnostics-') as cwd:
        if len(sys.argv) == 3 and sys.argv[1] in COMMANDS:
            raw = query(sys.argv[1], cwd)
            if raw is None:
                return 1
            # Existing release workflow uses the previously exact JSON assertion.
            # Only a caller-designated private runner-temp file can receive raw metadata.
            out = Path(sys.argv[2])
            runner = Path(os.environ.get('RUNNER_TEMP', '/nonexistent')).resolve()
            if out.parent.resolve() != runner or out.exists() or out.is_symlink():
                emit('capture', 'UNSAFE_OUTPUT_TARGET')
                return 1
            with open(os.open(out, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), 'wb') as f:
                f.write(raw)
            return 0
        if len(sys.argv) != 2 or sys.argv[1] != 'probe':
            emit('arguments', 'REJECTED')
            return 1
        sites = query('sites', cwd)
        if sites is None:
            return 1
        if not check_sites(sites):
            emit('site_identity', 'MISSING_OR_AMBIGUOUS')
            return 1
        emit('site_identity', 'EXACT')
        channels = query('channels', cwd)
        if channels is None:
            return 1
        try:
            expected = active_hosting_identity(json.loads((Path(__file__).parent / 'landing-only/verified-provider-state.json').read_text()))
        except (ValueError, KeyError, TypeError):
            emit('active_hosting_record', 'UNPROVEN')
            return 1
        if not check_channels(channels, expected):
            emit('previous_live_identity', 'MISSING_OR_MISMATCH')
            diagnose_channels(channels, expected)
            return 1
        emit('previous_live_identity', 'EXACT')
        emit('hosting_metadata_read_permissions', 'VERIFIED_BY_TWO_READS')
        emit('hosting_publish_permissions', 'NOT_TESTED')
        emit('release_authorization', 'NOT_ASSERTED')
        return 0

if __name__ == '__main__':
    sys.exit(main())
