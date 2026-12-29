// How the PO box check reads: verdicts, lists, reasons, San Diego times, the WhatsApp text. All numbers are made up.
import assert from 'node:assert/strict'
import * as m from './mailboxCheck.ts'
let pass = 0; const eq = (n, a, b) => { assert.deepEqual(a, b, n); console.log('  ✓ ' + n); pass++ }

const counts = (o = {}) => ({ announced: 10, charged: 10, scanned: 10, matched: 10, missing: 0, unannounced: 0, probable: 0, late: 0, duplicate: 0, unreadable: 0, resolved: 0, ...o })
const ch = (o = {}, c = {}) => ({ key: 's1', state: 'closed', level: 'ok', mode: 'tracking', from: null, to: null, first_scan_at: '2026-12-27T18:00:00Z', last_scan_at: null, scanned_by: null, pickups: [], ...o, counts: counts(c) })
const row = (id, status, o = {}) => ({ id, status, tracking: '1Z000AA10000000001', carrier: 'ups', recipient_name: null, image_url: null, notice: id[0] === 'n' ? { id: +id.slice(1), received_at: '2026-12-26T20:00:00Z', text: null } : null, scan: id[0] === 'c' ? { id: +id.slice(1), created_at: '2026-12-27T18:00:00Z' } : null, late_chapter: null, resolution: null, chapter_key: 's1', ...o })

// verdict
eq('all equal', m.verdict(ch(), 'es'), { tone: 'green', title: 'Todo cuadra', facts: [] })
eq('3 missing', m.verdict(ch({ level: 'red' }, { missing: 3, scanned: 7 }), 'es'), { tone: 'red', title: 'Faltan 3 paquetes', facts: ['Cobraron 3 más de los que escaneamos'] })
eq('1 missing, singular', m.verdict(ch({ level: 'red' }, { missing: 1 }), 'es').title, 'Falta 1 paquete')
eq('charged more, no row missing: the charge is the title', m.verdict(ch({ level: 'red' }, { charged: 13 }), 'en').title, 'Charged for 3 more than we scanned')
eq('unannounced is amber', m.verdict(ch({ level: 'amber' }, { unannounced: 2, scanned: 12, charged: 12 }), 'es'), { tone: 'amber', title: '2 paquetes sin aviso', facts: [] })
eq('totals only: never says missing', m.verdict(ch({ level: 'amber', mode: 'counts' }, { missing: 5, announced: 12 }), 'es'), { tone: 'amber', title: 'Avisaron de 2 más de los que escaneamos', facts: [] })
eq('amber with nothing named still says something', m.verdict(ch({ level: 'amber' }), 'es').title, 'Hay algo por revisar')
eq('to scan, still in time', m.verdict(ch({ state: 'to_scan', level: 'pending' }, { scanned: 0, missing: 4 }), 'es').title, 'Falta escanear esta recolección')
eq('to scan, too late: red', m.verdict(ch({ state: 'to_scan', level: 'red' }, { scanned: 0, missing: 4 }), 'es').tone, 'red')
eq('to scan, too late, nothing announced', m.verdict(ch({ state: 'to_scan', level: 'red' }, { announced: 0, scanned: 0 }), 'es'), { tone: 'red', title: 'No se ha escaneado ningún paquete', facts: ['Cobraron 10 más de los que escaneamos'] })
eq('ok with late or settled packages: says the difference is explained', m.verdict(ch({}, { announced: 12, late: 1, resolved: 1 }), 'es').facts, ['Las diferencias ya tienen explicación.'])
eq('before the first notice, charged more: nothing about notices', m.verdict(ch({ level: 'red', mode: 'counts' }, { announced: 0, charged: 13 }), 'es').facts, [])
eq('open', m.verdict(ch({ state: 'open', level: 'pending' }, { announced: 1 }), 'es').facts, ['1 paquete avisado desde la última.'])
eq('no data', m.verdict(ch({ level: 'no_data' }), 'es').tone, 'gray')
eq('history: one phrase', m.shortVerdict(ch({ level: 'red' }, { missing: 3, scanned: 7, unannounced: 1 }), 'es'), { tone: 'red', text: 'Faltan 3 paquetes' })

// difference against scanned
eq('difference', [m.difference(42, ch({}, { scanned: 39 })), m.difference(null, ch()), m.difference(4, ch({ state: 'to_scan', level: 'pending' }, { scanned: 0 })), m.difference(4, ch({ level: 'no_data' }))], [3, null, null, null])

// lists
const rows = [row('n1', 'missing'), row('c1', 'unannounced'), row('c2', 'matched'), row('n2', 'late'), row('n3', 'duplicate_notice'), row('c3', 'probable'), row('n4', 'recent')]
eq('every status has its list', m.segments(rows, ch()).map((s) => [s.key, s.rows.length]), [['missing', 1], ['review', 2], ['unannounced', 1], ['done', 3]])
eq('opens on what is missing', m.firstSegment(m.segments(rows, ch())), 'missing')
eq('nothing to do: opens on done', m.firstSegment(m.segments([row('c2', 'matched')], ch())), 'done')
eq('no rows at all', m.firstSegment(m.segments([], ch())), 'missing')
eq('totals only: notices and scans, whatever the status says', m.segments([row('n1', 'missing'), row('c1', 'unannounced')], ch({ mode: 'counts' })).map((s) => s.key), ['notices', 'scans'])
eq('totals only: the row does not say missing', m.rowStatus(row('n1', 'missing'), 'es', ch({ mode: 'counts' })), { tone: 'gray', text: 'Avisado' })
eq('open chapter: one list', m.segments([row('n1', 'waiting'), row('n2', 'unreadable_notice')], ch({ state: 'open' })).map((s) => [s.key, s.rows.length]), [['waiting', 2]])
eq('maybe-next goes under what needs an answer', m.segments([row('n4', 'recent'), row('c3', 'probable')], ch())[1].rows.map((r) => r.id), ['c3', 'n4'])
eq('to scan, still in time: one list, its own words', [m.segments([row('n1', 'waiting')], ch({ state: 'to_scan', level: 'pending' })).map((s) => s.key), m.segmentLabel('waiting', 'es', ch({ state: 'to_scan', level: 'pending' })), m.rowStatus(row('n1', 'waiting'), 'es', ch({ state: 'to_scan', level: 'pending' })).text], [['waiting'], 'Por escanear', 'Por escanear'])
eq('oldest notice first', m.segments([row('n1', 'missing'), row('n2', 'missing', { notice: { id: 2, received_at: '2026-12-25T20:00:00Z', text: null } })], ch())[0].rows.map((r) => r.id), ['n2', 'n1'])

// resolutions
eq('exactly one id: notice', m.resolutionTarget(row('n7', 'missing')), { notice_id: 7 })
eq('a pair goes on its scan', m.resolutionTarget({ ...row('c8', 'probable'), notice: { id: 3 } }), { label_scan_id: 8 })
eq('nothing to settle on a match, or before it is picked up or scanned', [m.reasonsFor(row('c1', 'matched')), m.reasonsFor(row('n1', 'waiting'), ch({ state: 'open' })), m.reasonsFor(row('n1', 'waiting'), ch({ state: 'to_scan', level: 'pending' }))], [[], [], []])

// numbers
eq('last 6', m.splitTracking('9400100000000000123456'), { head: '9400100000000000', tail: '123456' })
eq('short number: last 4', m.splitTracking('AB12345'), { head: 'AB1', tail: '2345' })
eq('search ignores spaces and case', [m.hasDigits(row('n1', 'missing'), '1z 000aa'), m.hasDigits(row('n1', 'missing'), '01'), m.hasDigits({ tracking: null }, '123')], [true, false, false])

// San Diego time, both ways, summer and winter
eq('winter', m.fromLocalField('2026-12-28T10:05'), '2026-12-28T18:05:00.000Z')
eq('summer', m.fromLocalField('2026-07-01T10:05'), '2026-07-01T17:05:00.000Z')
eq('the day the clock changes', m.fromLocalField('2026-11-01T10:00'), '2026-11-01T18:00:00.000Z')
eq('and back', m.toLocalField('2026-11-01T18:00:00.000Z'), '2026-11-01T10:00')
eq('not a date', m.fromLocalField(''), null)
eq('today / yesterday in San Diego', [m.whenText('2026-12-28T07:30:00Z', 'es', new Date('2026-12-28T20:00:00Z')), m.whenText('2026-12-28T18:05:00Z', 'en', new Date('2026-12-28T20:00:00Z'))], ['ayer, 11:30 p.m.', 'today, 10:05 AM'])
eq('PO box quiet for 3 days', [m.noticesStale('2026-12-24T00:00:00Z', Date.parse('2026-12-28T00:00:00Z')), m.noticesStale('2026-12-27T00:00:00Z', Date.parse('2026-12-28T00:00:00Z')), m.noticesStale(null)], [true, false, false])

// WhatsApp text
eq('message', m.missingMessage([row('n1', 'missing'), row('n2', 'missing', { tracking: '9400100000000000123456', carrier: 'usps' }), row('n3', 'missing', { tracking: null }), row('c1', 'unannounced')], 'es', '2026-12-27T18:00:00Z'),
  'Hola, nos faltan 2 paquetes de la recolección del 27 dic. Nos avisaron que llegaron, pero no los tenemos:\n1. 1Z000AA10000000001 (UPS), avisado 26 dic\n2. 9400100000000000123456 (USPS), avisado 26 dic\n¿Pueden revisar, por favor? Gracias.')
eq('one package reads as one', m.missingMessage([row('n1', 'missing')], 'es').split('\n')[0], 'Hola, nos falta 1 paquete. Nos avisaron que llegó, pero no lo tenemos:')
eq('nothing missing: no message', m.missingMessage([row('c1', 'matched')], 'es'), '')
console.log(`\n${pass} passed`)
