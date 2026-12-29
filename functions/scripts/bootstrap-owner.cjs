'use strict';
// Direct owner bootstrap is intentionally closed. The previous ADC path could
// create a registry and grant custom claims without the canonical membership,
// global allocator, owner session, device, and atomic admission evidence.
// A future reviewed server adapter must perform the atomic plan, reconcile the
// exact committed receipt, and enforce live owner session checks before claims.
// No environment setting or CLI argument can bypass this direct-entry interlock.
process.stderr.write('OWNER_BOOTSTRAP_BLOCKED: protected verified atomic admission required\n');
process.exitCode = 78;
