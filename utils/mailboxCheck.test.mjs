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
eq('totals only: never says missing', m.verdict(ch({ level: 'amber', mode: 'counts' }, { missing: 5, announced: 12 }), 'es'), { tone: 'amber', title: 'Avisaron de 2 más de los que escaneamos', facts: ['Lo cobrado sí es igual a lo escaneado.'] })
eq('totals only, no charge yet: neutral, whatever the level says', ['amber', 'ok'].map((level) => { const v = m.verdict(ch({ level, mode: 'counts' }, { charged: null, announced: 12 }), 'es'); return [v.tone, v.title] }), [['gray', 'Falta el conteo cobrado'], ['gray', 'Falta el conteo cobrado']])
eq('totals only, charged more: red, and first', m.verdict(ch({ level: 'red', mode: 'counts' }, { charged: 13, announced: 12 }), 'es').title, 'Cobraron 3 más de los que escaneamos')
eq('with numbers, no charge yet: the packages decide', m.verdict(ch({}, { charged: null }), 'es').tone, 'green')
eq('what the lists already count is not repeated under the title', m.verdict(ch({ level: 'red' }, { missing: 3, probable: 1, unannounced: 2, charged: 10 }), 'es').facts, [])
eq('the title counts what its list holds', [m.verdict(ch({ level: 'amber' }, { probable: 1, unreadable: 2 }), 'es').title, m.segments([row('c3', 'probable'), row('n4', 'unreadable_notice'), row('c5', 'unreadable_scan'), row('n6', 'recent')], ch()).find((s) => s.key === 'review').rows.length], ['3 paquetes por revisar', 3])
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

eq('a charge gap somebody explained is not said again', [m.verdict(ch({}, { charged: 13, charged_gap: 0 }), 'es'), m.chargeGap(ch({ level: 'red' }, { charged: 13, charged_gap: 2 })), m.verdict(ch({ level: 'red' }, { charged: 13, charged_gap: 2 }), 'es').title], [{ tone: 'green', title: 'Todo cuadra', facts: [] }, 2, 'Cobraron 2 más de los que escaneamos'])
const scanning = ch({ state: 'to_scan', level: 'pending' }, { announced: 40, scanned: 5 })
eq('still scanning: how many so far, and no row is judged', [m.verdict(scanning, 'es').title, m.verdict(scanning, 'es').facts[0], m.segments([row('n1', 'waiting'), row('c1', 'unannounced'), row('c2', 'matched')], scanning).map((s) => [s.key, s.rows.length]), m.rowStatus(row('c1', 'unannounced'), 'es', scanning).text], ['Escaneando esta recolección', 'Van 5 de 40 avisados. El resultado sale al terminar.', [['waiting', 1], ['done', 2]], 'Escaneado'])
eq('a second photo of one package', [m.segmentOf(row('c1', 'duplicate_scan'), ch()), m.rowStatus(row('c1', 'duplicate_scan'), 'es', ch()).text, m.reasonsFor(row('c1', 'duplicate_scan'), ch())], ['done', 'Foto repetida', []])

// lists
const rows = [row('n1', 'missing'), row('c1', 'unannounced'), row('c2', 'matched'), row('n2', 'late'), row('n3', 'duplicate_notice'), row('c3', 'probable'), row('n4', 'recent')]
eq('every status has its list', m.segments(rows, ch()).map((s) => [s.key, s.rows.length]), [['missing', 1], ['review', 1], ['unannounced', 1], ['next', 1], ['done', 3]])
eq('opens on what is missing', m.firstSegment(m.segments(rows, ch())), 'missing')
eq('nothing to do: opens on done', m.firstSegment(m.segments([row('c2', 'matched')], ch())), 'done')
eq('no rows at all', m.firstSegment(m.segments([], ch())), 'missing')
eq('totals only: opens on the scans', m.firstSegment(m.segments([row('n1', 'unreadable_notice', { tracking: null }), row('c1', 'waiting')], ch({ mode: 'counts' }))), 'scans')
eq('totals only: scans and notices, whatever the status says', m.segments([row('n1', 'missing'), row('c1', 'unannounced')], ch({ mode: 'counts' })).map((s) => s.key), ['scans', 'notices'])
eq('totals only: the row does not say missing', m.rowStatus(row('n1', 'missing'), 'es', ch({ mode: 'counts' })), { tone: 'gray', text: 'Avisado' })
eq('open chapter: one list', m.segments([row('n1', 'waiting'), row('n2', 'unreadable_notice')], ch({ state: 'open' })).map((s) => [s.key, s.rows.length]), [['waiting', 2]])
eq('to scan, still in time: one list, its own words', [m.segments([row('n1', 'waiting')], ch({ state: 'to_scan', level: 'pending' })).map((s) => s.key), m.segmentLabel('waiting', 'es', ch({ state: 'to_scan', level: 'pending' })), m.rowStatus(row('n1', 'waiting'), 'es', ch({ state: 'to_scan', level: 'pending' })).text], [['waiting'], 'Por escanear', 'Por escanear'])
eq('oldest notice first', m.segments([row('n1', 'missing'), row('n2', 'missing', { notice: { id: 2, received_at: '2026-12-25T20:00:00Z', text: null } })], ch())[0].rows.map((r) => r.id), ['n2', 'n1'])

// resolutions
eq('exactly one id: notice', m.resolutionTarget(row('n7', 'missing')), { notice_id: 7 })
eq('a pair goes on its scan', m.resolutionTarget({ ...row('c8', 'probable'), notice: { id: 3 } }), { label_scan_id: 8 })
eq('nothing to settle on a match, or before it is picked up or scanned', [m.reasonsFor(row('c1', 'matched')), m.reasonsFor(row('n1', 'waiting'), ch({ state: 'open' })), m.reasonsFor(row('n1', 'waiting'), ch({ state: 'to_scan', level: 'pending' }))], [[], [], []])

eq('totals only: nobody is asked about a package without a number', [m.reasonsFor(row('n1', 'unreadable_notice', { tracking: null }), ch({ mode: 'counts' })), m.reasonsFor(row('n1', 'waiting'), ch({ mode: 'counts' })).length > 0, m.reasonsFor(row('n1', 'unreadable_notice', { tracking: null }), ch()).length > 0], [[], true, true])

// a pickup and its scans (San Diego is UTC-8 here)
const early = ch({ key: 's1', first_scan_at: '2026-12-28T18:00:00Z' }), prev = ch({ key: 's0', first_scan_at: '2026-12-26T18:00:00Z' })
const join = (at, list = [early, prev]) => m.joinedBy(at, list)?.key ?? null
eq('saved 3.5 h after the first scan it joins nothing; up to 3 h after, or a day before, it does', ['2026-12-28T21:30:00Z', '2026-12-28T21:00:00Z', '2026-12-28T18:00:00Z', '2026-12-27T18:00:00Z', '2026-12-27T17:59:00Z'].map((a) => join(a)), [null, 's1', 's1', 's1', null])
eq('two sessions in reach: the first one, as the API does', join('2026-12-28T17:00:00Z', [ch({ key: 's2', first_scan_at: '2026-12-28T23:00:00Z' }), early]), 's1')
const taken = (id) => ({ ...early, pickups: [{ id }] }), later = ch({ key: 's2', first_scan_at: '2026-12-29T01:00:00Z' })
eq('those scans have their pickup and others follow: a second one is about the others, moving the same one is not', [m.joinedBy('2026-12-28T19:00:00Z', [later, taken(7)])?.key, m.joinedBy('2026-12-28T19:00:00Z', [later, taken(7)], 7)?.key, m.joinedBy('2026-12-28T19:00:00Z', [taken(7)])?.key], ['s2', 's1', 's1'])
const at8pm = new Date('2026-12-29T04:00:00Z')
eq('scanned today without a pickup', [m.awaitingPickup([early], at8pm)?.key, m.awaitingPickup([{ ...early, pickups: [{ id: 1 }] }], at8pm), m.awaitingPickup([prev, early], at8pm), m.awaitingPickup([], at8pm)], ['s1', null, null, null])

// what is open
eq('badge: with the ones to confirm, counted by the API or by the loaded pickups', [m.openCount({ chapters: [], unresolved: { missing: 2, unannounced: 1, probable: 3 } }), m.openCount({ chapters: [ch({}, { probable: 1 })], unresolved: { missing: 2, unannounced: 1 } }), m.openCount(null)], [6, 4, 0])
eq('charge gap of a pickup', [m.chargeGap(ch({ level: 'red' }, { charged: 13 })), m.chargeGap(ch({}, { charged: 7 })), m.chargeGap(ch({}, { charged: null })), m.chargeGap(ch({ level: 'pending' }, { scanned: 0 }))], [3, 0, 0, 0])

eq('a charge nothing explains: what is listed as missing is left out', [m.gapToExplain(ch({ level: 'red' }, { charged: 15, missing: 2, charged_gap: 5 })), m.gapToExplain(ch({ level: 'red' }, { charged: 12, missing: 3, charged_gap: 2 }))], [3, 0])
const two = (c, pickups = [{ id: 1, charged_count: 6 }, { id: 2, charged_count: null }]) => m.receiptLine(ch({ pickups }, c), 'es')
eq('a receipt is missing: one line', [two({ charged: null, receipts_missing: 1 }), two({ charged: 13, receipts_missing: 1 }), two({ charged: null, receipts_missing: 1 }, [{ id: 1 }]), two({ receipts_missing: 0 })],
  ['Falta 1 recibo de 2: no sabemos cuánto cobraron en total.', 'Falta 1 recibo de 2: cobraron eso o más.', 'Falta el recibo: no sabemos cuánto cobraron en total.', ''])
eq('a receipt with only its amount has a count', [m.chargedOf({ charged_count: null, charged_derived: 12 }), m.chargedOf({ charged_count: 0, charged_derived: null }), m.chargedOf({ charged_count: null })], [12, 0, null])

// receipts by email
const paid = (level, reasons, c = {}, o = {}) => ch({ level, reasons, mode: 'counts', ...o }, { charged: null, ...c })
eq('waiting for the receipt: gray, and nothing to type', [m.verdict(paid('pending', ['awaiting_receipt']), 'es'), m.needsCharge(paid('pending', ['awaiting_receipt'])), m.stillToScan(paid('pending', ['awaiting_receipt']))], [{ tone: 'gray', title: 'Esperando el recibo', facts: ['Llega solo, por correo. Con él sabemos si falta algún paquete.'] }, false, false])
eq('it never came: amber, and that is the title', [m.verdict(paid('amber', ['announced_differs', 'no_receipt'], { announced: 12 }), 'es'), m.shortVerdict(paid('amber', ['no_receipt']), 'en').text], [{ tone: 'amber', title: 'No llegó el recibo', facts: ['No sabemos cuántos paquetes cobraron.', 'Avisaron de 2 más de los que escaneamos'] }, 'The receipt never came'])
eq('one of two never came', m.verdict(paid('amber', ['no_receipt'], { receipts_missing: 1 }, { pickups: [{ id: 1, charged_count: 6 }, { id: 2, charged_count: null }] }), 'es').facts[0], 'Falta 1 recibo de 2: no sabemos cuánto cobraron en total.')
eq('a missing package is still the title without a receipt', m.verdict(paid('red', ['missing', 'awaiting_receipt'], { missing: 2 }, { mode: 'tracking' }), 'es'), { tone: 'red', title: 'Faltan 2 paquetes', facts: ['Todavía no llega el recibo.'] })
eq('an old pickup, from before the receipts: as it was', m.verdict(paid('amber', [], { announced: 12 }), 'es').title, 'Falta el conteo cobrado')
eq('one notice more or less is normal', m.verdict(ch({ level: 'ok', reasons: [] }, { announced: 11 }), 'es').facts, ['Un aviso de más o de menos es normal.'])
eq('each receipt of several', [m.receiptFacts({ charged_count: 9, announced: 9, found: null }, 'es'), m.receiptFacts({ charged_count: 1, announced: 2, found: 1 }, 'es'), m.receiptFacts({ charged_count: null, announced: 3, found: null }, 'en')], ['9 cobrados · 9 avisados', '1 cobrado · 2 avisados · 1 escaneado', 'charge not known · 3 announced'])

// numbers
eq('two numbers side by side: lined up at the end, the differing characters marked', m.compareNumbers('1Z0A3B', '1Z0A8B'), [[{ text: '1Z0A', differs: false }, { text: '3', differs: true }, { text: 'B', differs: false }], [{ text: '1Z0A', differs: false }, { text: '8', differs: true }, { text: 'B', differs: false }]])
eq('one longer than the other', m.compareNumbers('9912345678', '12345678').map((x) => x.map((y) => [y.text, y.differs])), [[['99', true], ['12345678', false]], [['12345678', false]]])
eq('either number of a pair is found', [m.hasDigits({ tracking: '1ZB', notice: { tracking: '1ZA777' }, scan: null }, '777'), m.hasDigits({ tracking: '1ZB', notice: null, scan: null }, '777')], [true, false])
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
const now = new Date('2026-12-28T20:00:00Z')
eq('older than yesterday: only the day', ['2026-12-28T18:05:00Z', '2026-12-27T18:05:00Z', '2026-12-26T18:05:00Z', null].map((x) => m.shortWhen(x, 'es', now)), ['hoy, 10:05 a.m.', 'ayer, 10:05 a.m.', '26 dic', '—'])
eq('two pickups on one day show the hour', [...m.pickupDays([ch({ key: 'a', first_scan_at: '2026-12-26T18:00:00Z' }), ch({ key: 'b', first_scan_at: '2026-12-26T23:00:00Z' }), prev, ch({ key: 'c', first_scan_at: '2026-12-24T18:00:00Z' })].filter((c) => c.key !== 's0'), 'es').values()], ['26 dic, 10:00 a.m.', '26 dic, 3:00 p.m.', '24 dic'])
const quiet = (last, at) => m.noticesStale(last, Date.parse(at))
eq('quiet: 3 working days, Sunday does not count, by San Diego time', [quiet('2026-12-24T23:00:00Z', '2026-12-28T22:59:00Z'), quiet('2026-12-24T23:00:00Z', '2026-12-28T23:01:00Z'), quiet('2026-12-23T23:00:00Z', '2026-12-26T23:01:00Z')], [false, true, true])
eq('quiet: a Sunday counts from its end; the clock change moves nothing', [quiet('2026-12-27T20:00:00Z', '2026-12-30T20:30:00Z'), quiet('2026-12-27T20:00:00Z', '2026-12-31T08:00:00Z'), quiet('2027-03-11T23:00:00Z', '2027-03-15T21:59:00Z'), quiet('2027-03-11T23:00:00Z', '2027-03-15T22:01:00Z')], [false, true, false, true])
eq('PO box quiet for 3 days', [m.noticesStale('2026-12-24T00:00:00Z', Date.parse('2026-12-28T00:00:00Z')), m.noticesStale('2026-12-27T00:00:00Z', Date.parse('2026-12-28T00:00:00Z')), m.noticesStale(null)], [true, false, false])

// how many to pick up
const at4 = new Date('2026-12-29T00:00:00Z'), R = { id: 1, picked_up_at: '2026-12-28T23:28:00Z', charged_count: 42, source: 'receipt' }
const box = (n, last = ch({ pickups: [R] }), o = {}) => ({ open: ch({ key: 'open', state: 'open', level: 'pending', from: '2026-12-28T23:28:00Z' }, { announced: n }), chapters: last ? [last] : [], last_notice_at: '2026-12-28T23:50:00Z', ...o })
const pick = (i, l = 'es') => { const p = m.toPickUp(i, l, at4); return p && [p.state, p.title, p.note] }
eq('about 12, since the last receipt', [pick(box(12)), pick(box(12), 'en')], [['some', 'Unos 12 por recoger', 'Avisados desde el último recibo (hoy, 3:28 p.m.)'], ['some', 'About 12 to pick up', 'Announced since the last receipt (today, 3:28 PM)']])
eq('one is a guide too', pick(box(1))[1], 'Más o menos 1 por recoger')
eq('a visit typed by hand is not called a receipt, nor an old one without any', [pick(box(4, ch({ pickups: [{ ...R, source: 'manual' }] })))[2], pick(box(4, ch()))[2]], Array(2).fill('Avisados desde la última recolección (hoy, 3:28 p.m.)'))
eq('truly none', pick(box(0)), ['none', 'Nada por recoger por ahora', 'Último aviso: hoy, 3:50 p.m.'])
const old = { last_notice_at: '2026-12-24T18:00:00Z' }
eq('notices stopped: never a number, never a 0', [pick(box(0, undefined, old)), pick(box(5, undefined, old))], Array(2).fill(['stopped', 'No han llegado avisos desde el 24 dic.', 'Cuenta los paquetes en el mostrador.']))
const none = ch({ pickups: [R], level: 'red' }, { announced: 0, charged: 6 })
eq('charged and none announced: they stopped before the 3 days', [pick(box(0, none))[0], pick(box(3, none))[0], pick(box(0, ch({ pickups: [R] }, { announced: 0, charged: 1 })))[0]], ['stopped', 'some', 'none'])
eq('no notice ever', pick(box(0, undefined, { last_notice_at: null })), null)
const scannedToday = (o) => ch({ first_scan_at: '2026-12-28T23:20:00Z', ...o }, { charged: null, announced: 40, scanned: 39 })
eq('scanned and its receipt is not here: says what it may count twice', [scannedToday({ state: 'to_scan', level: 'pending' }), scannedToday({ level: 'pending', reasons: ['awaiting_receipt'] }), scannedToday({ level: 'red', reasons: ['missing', 'awaiting_receipt'] }), scannedToday({ level: 'amber', reasons: ['no_receipt'] })].map((c) => pick(box(3, c))[2]),
  Array(4).fill('Falta el recibo de lo escaneado hoy, 3:20 p.m.: puede contar alguno que ya recogimos.'))
eq('paid and not scanned yet: the receipt says where to start', pick(box(3, ch({ state: 'to_scan', level: 'pending', pickups: [R] }, { scanned: 0 })))[2], 'Avisados desde el último recibo (hoy, 3:28 p.m.)')
eq('nothing scanned or paid yet', pick(box(7, null)), ['some', 'Unos 7 por recoger', 'Avisados hasta ahora'])
eq('the card, in one line', [box(12), box(3, scannedToday({ level: 'pending', reasons: ['awaiting_receipt'] })), box(0, undefined, old)].map((i) => m.toPickUp(i, 'es', at4).short), ['Unos 12 por recoger', 'Unos 3 por recoger, falta un recibo', 'Sin avisos desde el 24 dic'])

// it got to Tijuana
const tj = row('n1', 'in_tijuana', { tijuana: { id: 9, created_at: '2026-12-12T22:00:00Z' } })
eq('reached Tijuana: its own list and words, nothing to settle', [m.segmentOf(tj, ch()), m.segmentLabel('tijuana', 'es'), m.rowStatus(tj, 'es', ch()), m.rowStatus(tj, 'en', ch()).text, m.reasonsFor(tj, ch()), m.firstSegment(m.segments([tj, row('c2', 'matched')], ch()))], ['tijuana', 'Tijuana', { tone: 'blue', text: 'Llegó a Tijuana, 12 dic' }, 'Reached Tijuana, Dec 12', [], 'tijuana'])
const crossed = (c, o = {}, l = 'es') => m.verdict(ch({ level: 'amber', reasons: ['not_scanned_in_san_diego'], ...o }, { charged: 13, announced: 13, charged_gap: 0, ...c }), l)
eq('all that is left got to Tijuana', [crossed({ in_tijuana: 3 }), crossed({ in_tijuana: 1 }, {}, 'en')], [{ tone: 'amber', title: '3 paquetes llegaron a Tijuana', facts: ['No se escanearon en San Diego.'] }, { tone: 'amber', title: '1 package reached Tijuana', facts: ['Not scanned in San Diego.'] }])
eq('never scanned here, all of it there', crossed({ in_tijuana: 13, scanned: 0 }, { state: 'to_scan' }).title, '13 paquetes llegaron a Tijuana')
eq('one missing besides', crossed({ in_tijuana: 2, missing: 1, charged_gap: 1 }, { level: 'red', reasons: ['missing', 'charged_gap', 'not_scanned_in_san_diego'] }), { tone: 'red', title: 'Falta 1 paquete', facts: ['Cobraron 1 más de los que llegaron', '2 paquetes no se escanearon en San Diego, pero llegaron a Tijuana'] })
eq('it is not asked for in the WhatsApp message', m.missingMessage([tj], 'es'), '')
eq('a receipt of several', m.receiptFacts({ charged_count: 4, announced: 4, found: 1, in_tijuana: 2 }, 'es'), '4 cobrados · 4 avisados · 1 escaneado · 2 en Tijuana')

// WhatsApp text
eq('message', m.missingMessage([row('n1', 'missing'), row('n2', 'missing', { tracking: '9400100000000000123456', carrier: 'usps' }), row('n3', 'missing', { tracking: null }), row('c1', 'unannounced')], 'es', '2026-12-27T18:00:00Z'),
  'Hola, nos faltan 2 paquetes de la recolección del 27 dic. Nos avisaron que llegaron, pero no los tenemos:\n1. 1Z000AA10000000001 (UPS), avisado 26 dic\n2. 9400100000000000123456 (USPS), avisado 26 dic\n¿Pueden revisar, por favor? Gracias.')
eq('one package reads as one', m.missingMessage([row('n1', 'missing')], 'es').split('\n')[0], 'Hola, nos falta 1 paquete. Nos avisaron que llegó, pero no lo tenemos:')
eq('nothing missing: no message', m.missingMessage([row('c1', 'matched')], 'es'), '')
console.log(`\n${pass} passed`)
