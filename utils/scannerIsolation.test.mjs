// Moving in and out of the isolated scanner pages: when the app reloads instead of navigating in-app.
import assert from 'node:assert/strict'
import { needsFullLoad } from './scannerIsolation.ts'
let pass = 0; const ok = (n, c) => { assert.ok(c, n); console.log('  ✓ ' + n); pass++ }
const T = 1_000_000

ok('scanner → map reloads (leaves isolation)', needsFullLoad('/app/admin/wall', '/app/admin/label-scans', true, null, T))
// the bug: the old guard reloaded only the FIRST time per session, so the second trip stayed isolated
ok('scanner → map reloads the second time too', needsFullLoad('/app/admin/wall', '/app/admin/label-scans', true, { path: '/app/admin/wall', at: T - 3_600_000 }, T))
ok('map → scanner reloads (gets isolation)', needsFullLoad('/app/admin/label-scans', '/app/admin/wall', false, null, T))
ok('employee scanner too', needsFullLoad('/app/employee/label-scans', '/app/employee', false, null, T))
ok('ordinary pages navigate in-app', !needsFullLoad('/app/admin/orders', '/app/admin/wall', false, null, T))
ok('same page (a filter) never reloads', !needsFullLoad('/app/admin/label-scans', '/app/admin/label-scans', false, null, T))
ok('already isolated scanner: no reload', !needsFullLoad('/app/admin/label-scans', '/app/admin/orders', true, null, T))
ok('a host without the headers: the same crossing is not reloaded again within 10 s', !needsFullLoad('/app/admin/label-scans', '/app/admin/wall', false, { path: '/app/admin/label-scans', at: T - 2_000 }, T))
console.log(`\n${pass} passed`)
