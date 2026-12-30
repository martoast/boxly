/**
 * The engine behind the scan step of a pickup: utils/pickupScan (pure) decides; this reads the label, sends it, keeps it on the phone when
 * there is no signal and remembers everything through a reload. It lives above the screens, so what was kept goes on being sent on the
 * finish screen and on the start page. Reader, camera, outbox and uploads are the label scanner's own (utils/labelRead, labelUpload).
 */
import { createLabelReading, deviceInfo } from '~/utils/labelRead'
import { createLabelUploader, labelOutboxEntry, type PackedLabel } from '~/utils/labelUpload'
import { createNap, outboxDelete, outboxList, outboxPut, retryable, withRetry } from '~/utils/labelUploadOutbox'
import { assignTracking, trackingsFrom } from '~/utils/labelTracking'
import * as S from '~/utils/pickupScan'
import { labelName, targetOf, type Visit } from '~/utils/pickupVisit'

const MEMORY = 'boxly-pickup' // this visit's scans on this phone
const READER_WAIT_MS = 5000 // the reader is still loading (first time, weak signal): the barcode alone is enough to go on

export function usePickupScan({ ns, location, nameOf, onSignal, onAgain }: { ns: string, location: string | null, nameOf: (customerId: number) => string | undefined, onSignal: (k: 'ok' | 'ask' | 'again') => void, onAgain: () => void }) {
  const { $customFetch } = useNuxtApp() as any
  const { warmReader, readLocally } = createLabelReading($customFetch, () => ns)
  // THE SIGNAL IS BACK: something got through after something did not (or the phone says so): everything waiting for its next try goes now
  const nap = createNap()
  let weak = false
  const alive = () => { if (weak) { weak = false; nap.wake(); void resend() } }
  const uploader = createLabelUploader($customFetch, () => ns, nap)
  const state = shallowRef<S.State | null>(null)
  const now = ref(Date.now())
  const photo = ref('') // the photo of the package being asked about
  const packed = new Map<string, PackedLabel & { shotAt?: number }>()
  const sending = new Set<string>()
  const thrown = new Set<string>() // photos of nothing: their upload may still be on its way
  let settles = 0 // answers so far: a count asked for before one of them is old
  const batch = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

  const remember = () => { try { state.value ? localStorage.setItem(MEMORY, S.pack(state.value)) : localStorage.removeItem(MEMORY) } catch {} }
  let shown: string | null = null // whose photo it is
  const showPhoto = (blob: Blob | null) => { if (photo.value) URL.revokeObjectURL(photo.value); photo.value = blob ? URL.createObjectURL(blob) : ''; shown = null }
  /** A question at the end is about a box that is already in the pile: its photo, from this phone while it has it, else the API's. */
  async function showKept(item: S.Item) {
    showPhoto(null)
    shown = item.id
    const blob = packed.get(item.id)?.image || ((await outboxList()).find((e) => e.key === item.id)?.image)
    if (blob && shown === item.id) { showPhoto(blob); shown = item.id }
  }

  type NoClock<T> = T extends any ? Omit<T, 'now'> : never
  function send(e: NoClock<S.Event>) {
    if (!state.value) return
    now.value = Date.now()
    const r = S.next(state.value, { ...e, now: now.value } as S.Event)
    if (r.state === state.value && !r.effects.length) return
    const quiet = e.type === 'look' || (e.type === 'tick' && !r.effects.length && r.state.phase === state.value.phase)
    state.value = r.state
    if (!quiet) remember()
    r.effects.forEach(run)
    const { phase, now: item, note } = r.state
    if (phase === 'questions' && item && shown !== item.id) void showKept(item)
    // kept while a tap on the name can still ask again
    else if (e.type !== 'look' && photo.value && ((phase === 'aim' && !note?.item) || phase === 'end')) showPhoto(null)
  }
  function run(f: S.Effect) {
    if (f.do === 'signal') onSignal(f.kind)
    else if (f.do === 'again') onAgain()
    else if (f.do === 'save') { const p = packed.get(f.item.id); if (p) void upload(f.item.id, p) }
    else if (f.do === 'ask') void candidates(f.item)
    else if (f.do === 'answer') void answer(f.answer)
    else if (f.do === 'drop') { thrown.add(f.id); packed.delete(f.id); void outboxDelete(f.id) }
  }

  // "Take the photo anyway": the next photo that has been read is taken, with or without a number
  let wanted = false
  const wantAnyway = () => { wanted = true }

  // ---- a photo from the camera ------------------------------------------------------------------
  const codeOf = (barcodes: string[]) => assignTracking([null], trackingsFrom(barcodes))[0].pick?.tracking
  /** Straight from one label to the next, the first one never out of view: the camera asks whether this is a new one. */
  const another = (barcodes: string[]) => { if (stays()) return false; const code = codeOf(barcodes); return !!code && code !== state.value?.last?.key }
  /** The package just done has no number yet and has not left the view. */
  const stays = () => !!state.value?.last?.bare
  async function shot({ barcodes, image, turn }: { barcodes: string[], image: Blob, turn: number | null }, captureMs: number, byTime = false) {
    const s = state.value
    if (!s || !S.canShoot(s)) return
    const id = `p${s.visit}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
    const shotAt = Date.now() - captureMs
    const code = codeOf(barcodes)
    send({ type: 'shot', id, took: captureMs })
    // known from its barcode alone: said at once, without reading the name
    if (code && s.seen.includes(code)) { wanted = false; showPhoto(image); return send({ type: 'read', id, tracking: code, name: null, fresh: !byTime }) }
    try {
      const timing: Record<string, any> = { capture_ms: captureMs, photo_orig_bytes: image.size, ...deviceInfo() }
      const t0 = performance.now()
      const read = readLocally(barcodes, image, turn, timing)
      const packages = await (code ? Promise.race([read, new Promise<any[]>((r) => setTimeout(() => r(barcodeOnly(barcodes)), READER_WAIT_MS))]) : read)
      timing.read_ms = Math.round(performance.now() - t0)
      const [p] = packages
      const anyway = wanted
      if (p.tracking_number || anyway) {
        packed.set(id, { image, packages, batch, location, timing, visit: s.visit, key: id, shotAt })
        showPhoto(image)
      }
      send({ type: 'read', id, tracking: p.tracking_number, name: p.recipient_name, anyway, fresh: !byTime })
      wanted = false
      if (state.value?.now?.id !== id) packed.delete(id) // not taken: repeated, or no number yet
    } catch (e) {
      console.error('[pickup] read', e)
      send({ type: 'read-failed', id })
    }
  }
  const barcodeOnly = (barcodes: string[]) => {
    const [{ pick, others }] = assignTracking([null], trackingsFrom(barcodes))
    return [{ tracking_number: pick?.tracking ?? null, carrier: pick?.carrier ?? null, other_tracking: others.map((c) => `${c.carrier}:${c.tracking}`), recipient_name: null, barcodes, needs_check: false }]
  }

  // ---- to the API: the reading, then the photo; on the phone until both are there ----------------
  const keep = (id: string, p: PackedLabel) => outboxPut(labelOutboxEntry(ns, id, p.image, p.batch, p.location, { packages: p.packages, rows: p.rows, timing: p.timing, visit: p.visit }))
  async function upload(id: string, p: PackedLabel & { shotAt?: number }) {
    if (sending.has(id)) return
    sending.add(id)
    let settled = 0
    try {
      const kept = keep(id, p) // not waited for: the request goes out now
      if (!p.rows) {
        const res = await uploader.saveReading(p, () => { weak = true; send({ type: 'dropped', id }) })
        alive()
        const row = res.data?.[0]
        await kept
        settles++
        const named = nameOf(row.user_id)
        const watched = state.value?.now?.id === id // still in his hand: not one that was kept and he went on
        send({ type: 'saved', id, scanned: res.visit?.scanned, added: res.visit?.added,
          row: { ...row, recipient_name: labelName(row.recipient_name), customer: row.user_id ? { id: row.user_id, name: named || labelName(row.recipient_name) || '' } : null } })
        if (watched) settled = Date.now()
        if (row.duplicate) return void await outboxDelete(id)
        p.rows = res.data.map((r: any) => r.id)
        if (thrown.has(id)) return void await outboxDelete(id)
        await keep(id, p)
      }
      // green_ms: from the photo to the answer on the screen, the number this step is judged by (label_scans.timing)
      await uploader.sendPhoto(p, () => { weak = true }, p.shotAt && settled ? { green_ms: settled - p.shotAt } : {})
      alive()
      await outboxDelete(id)
    } catch (e) { // after every try: it stays on the phone; the connection coming back, or opening the page, sends it
      console.error('[pickup] upload', e)
      if (retryable(e)) weak = true
      if (thrown.has(id)) return void await outboxDelete(id)
      send({ type: 'dropped', id })
    } finally {
      sending.delete(id)
      if (!state.value?.later.some((x) => x.id === id) && state.value?.now?.id !== id) packed.delete(id)
    }
  }

  // ---- whose is it -------------------------------------------------------------------------------
  const askCustomers = (scanId: number, q = ''): Promise<S.Customer[]> => $customFetch(`${ns}/label-scans/${scanId}/candidates`, { method: 'POST', body: q ? { q } : {} }).then((r: any) => (r.data || []).slice(0, q ? 8 : 3))
  async function candidates(item: S.Item) {
    if (!item.scanId) return
    send({ type: 'candidates', scanId: item.scanId, list: await askCustomers(item.scanId).catch(() => []) })
  }
  const answering = new Set<number>()
  async function answer(a: S.Answer) {
    if (answering.has(a.scanId)) return // on its way already
    answering.add(a.scanId)
    try {
      await withRetry(() => $customFetch(`${ns}/label-scans/${a.scanId}`, a.remove ? { method: 'DELETE' } : { method: 'PUT', body: a.body }), { sleep: nap.sleep, onRetry: () => { weak = true } })
      alive()
    } catch (e) {
      if (retryable(e)) { weak = true; return } // still in the memory: sent when the connection is back
      console.error('[pickup] answer', e)
    } finally {
      answering.delete(a.scanId)
    }
    send({ type: 'answered', scanId: a.scanId, body: a.body })
    const since = state.value?.answers.find((x) => x.scanId === a.scanId) // he changed it meanwhile
    if (since) void answer(since)
  }

  /** What is still on the phone, sent again: after a reload, when the connection is back. */
  async function resend() {
    const entries = (await outboxList()).filter((e: any) => e.ns === ns && e.visit && e.packages && !sending.has(e.key))
    if (state.value) {
      const s = S.settleSent(state.value, new Set([...entries.map((e) => e.key), ...sending]))
      if (s.later.length !== state.value.later.length) { state.value = s; remember() }
      const open = state.value.phase === 'ask' && entries.find((e) => e.key === state.value!.now?.id)
      if (open && !photo.value) showPhoto(open.image)
      if (state.value.phase === 'questions' && state.value.now && shown !== state.value.now.id) void showKept(state.value.now)
      state.value.answers.forEach((a) => void answer(a))
      if (['ask', 'questions'].includes(state.value.phase) && !state.value.now?.candidates) void candidates(state.value.now!)
    }
    for (const e of entries as any[]) void upload(e.key, { image: e.image, packages: e.packages, batch: e.batch, location: e.location, rows: e.rows, timing: e.timing, visit: e.visit, key: e.key })
  }

  /** Go on with a visit: from this phone's memory when it has it, else from what the API has. */
  async function open(visit: Visit) {
    if (state.value?.visit !== visit.id) {
      let memory = null
      try { memory = localStorage.getItem(MEMORY) } catch {}
      state.value = S.unpack(memory, visit.id, Date.now()) || S.start(visit.id, targetOf(visit), Date.now())
    }
    send({ type: 'sync', scanned: visit.scanned || 0, target: targetOf(visit), asks: (visit.to_ask || []).map((a) => ({ ...a, recipient_name: labelName(a.recipient_name) })) })
    remember()
    await resend()
  }
  /** The visit is over for the API and something of it is still on this phone (it closed itself after 12 h): send it. */
  async function recover() {
    let memory = null, visit = 0
    try { memory = localStorage.getItem(MEMORY); visit = JSON.parse(memory || '{}').visit || 0 } catch {}
    const s = visit ? S.unpack(memory, visit, Date.now()) : null
    if (s && !S.drained(s)) state.value = { ...s, phase: 'end', now: null }
    await resend()
    if (!s) return
    if (S.drained(s)) forget()
  }
  /** What the API says of this visit now; `asked`: settled() when it was asked. */
  const settled = () => settles
  const sync = (visit: Visit, asked: number) => { if (asked === settles && state.value?.visit === visit.id && state.value.phase !== 'saving') send({ type: 'sync', scanned: visit.scanned || 0, target: visit.counted }) }
  const thanks = (ms = 2500) => { if (state.value) state.value = { ...state.value, note: { kind: 'thanks', at: Date.now(), until: Date.now() + ms } } }
  /** The number he says he has changed: what the API was asked before that is old. */
  const recounted = () => { settles++ }
  const forget = () => { state.value = null; showPhoto(null); remember() }

  let timer: any = null
  const onOnline = () => { weak = true; alive() }
  onMounted(() => { timer = setInterval(() => send({ type: 'tick' }), 100); window.addEventListener('online', onOnline) })
  onBeforeUnmount(() => { clearInterval(timer); window.removeEventListener('online', onOnline); showPhoto(null) })

  return { state, now, photo, send, shot, another, stays, wantAnyway, alive, sleep: nap.sleep, open, recover, resend, sync, settled, recounted, forget, thanks, warmReader, askCustomers }
}
