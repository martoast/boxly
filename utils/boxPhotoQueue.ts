// BOX PHOTOS THAT ARE NEVER LOST AND NEVER DOUBLED (Alex 2026-12-29). The box is closed and gone minutes after the photo, so a
// photo cannot be taken again. Same idea as utils/labelUploadOutbox.ts, stricter:
//  - KEPT FIRST: the photo is on the phone (IndexedDB) before it is sent, and leaves it only when the API answered with the saved
//    photo. "200 OK" with anything else (a hotel or airport Wi-Fi page) is not saved.
//  - ONE ID: the phone gives each photo its client_id; a send whose answer got lost is sent again with the same id and the API
//    returns the photo it already has.
//  - IT KEEPS TRYING while the page is open (3 s, 10 s, 30 s, then every minute), at once when the connection or the page comes
//    back, and on the next opening. A photo the API refuses (a box number that no longer exists) stays, with the reason, for a
//    person to choose another box. Nothing is dropped by itself.
//  - CHANGED ON THE PHONE while it may already have arrived (deleted, or moved to another box): the send is finished first, to
//    learn the photo's id, and then the deletion or the move is done on the API.
//  - TAKEN AGAIN (`replaces`): the API changes the old photo for the new one when it saves it, so without signal the old one stays. When the old
//    one is still here too, it goes first. Deleting the new one gives the old one back.
//  - "SÍ, ES TODO" waits here too, until every photo of that box taken before it is saved: the API only hears it with all of them there. One the API
//    refuses (the boxes changed) is dropped and the box shows as not finished: a person looks again.
//  - "NO SE PUEDE ENVIAR" waits here too: it is sent once its photos are saved (it needs their ids), and never lost for lack of signal.
// Store, network and clock are injected: the test drives it with fakes.

export const PARALLEL = 2
export const WAITS_MS: readonly number[] = Object.freeze([3000, 10000, 30000, 60000])

export type QueuedPhoto = {
  id: string // client_id
  order_id: number, order_number: string, customer: string
  box_number: number | null, box_label: string | null, box_ref?: string | null // ref: the API's word for this box as this phone knew it
  taken_at: string | null, source: 'app' | 'admin', user_id: number | null, user_name: string | null
  mime: string, size: number, thumb: string | null, at: number
  state: 'waiting' | 'refused', error: string
  tries: number // counted (and saved) before each send: more than 0 = the API may have it
  photo_id: number | null // the API has it; only the move or the deletion is left
  removed: boolean, moved: boolean
  unsafe?: boolean // could not be saved on the phone: it lives only in this open page
  replaces?: number | string | null // the photo it was taken again instead of: the API's number, or the id of one that was still here
  kind?: 'table' | 'packed' | null // everything on the table, or the packed box
  replaced?: number | null // the API did change that one for this one: what an undo gives back
}
/** What is sent: the photo as it is, and a JPEG of it when it is an iPhone's HEIC. */
export type Bytes = { file: ArrayBuffer, preview?: ArrayBuffer }
export type QueuedHold = {
  id: string // client_id
  order_id: number, order_number: string, customer: string, box_number: number | null
  reason: string, note: string | null, user_id: number | null, user_name: string | null, at: number
  photos: { id: string | null, photo_id: number | null }[] // id: still in the queue. photo_id: the API has it
  state: 'waiting' | 'refused', error: string, tries: number, unsafe?: boolean
}
/** "Sí, es todo", said of one box. */
export type QueuedConfirm = { id: string, order_id: number, box_number: number | null, box_label: string | null, box_ref: string | null, at: number, user_id: number | null, user_name: string | null, tries: number }
export type Store = {
  put(p: QueuedPhoto, bytes: Bytes): Promise<boolean>
  update(p: QueuedPhoto): Promise<boolean> // only if it is still there
  bytes(id: string): Promise<Bytes | null>
  list(): Promise<QueuedPhoto[] | null> // null: the phone's storage did not answer (never read that as "empty")
  delete(id: string): Promise<boolean>
  putHold(h: QueuedHold): Promise<boolean>
  holds(): Promise<QueuedHold[] | null>
  deleteHold(id: string): Promise<boolean>
  putConfirm(c: QueuedConfirm): Promise<boolean>
  confirms(): Promise<QueuedConfirm[] | null>
  deleteConfirm(id: string): Promise<boolean>
}
export type Api = {
  send(p: QueuedPhoto, bytes: Bytes): Promise<any>
  move(photoId: number, p: QueuedPhoto): Promise<any>
  remove(photoId: number, p: QueuedPhoto): Promise<any> // with p.replaced: that one comes back, and this is its answer
  hold(h: QueuedHold): Promise<any>
  confirm(c: QueuedConfirm): Promise<any>
}

const statusOf = (e: any): number | null => e?.response?.status ?? e?.statusCode ?? e?.status ?? null
/** Refused by the API for what it is: sending the same again cannot work. Signed out (401, 419) is not that: it waits for the login. */
export function refusal(e: any): boolean {
  const s = statusOf(e)
  return s != null && s >= 400 && s < 500 && ![401, 408, 419, 425, 429].includes(s)
}
/** The saved photo out of the API's answer, or null when the answer is not one. */
export const savedPhoto = (res: any): any => { const p = res?.photo ?? res?.data ?? res; return p && typeof p === 'object' && Number(p.id) > 0 ? p : null }

export function createPhotoQueue({ store, api, onChange = () => {}, onSent = () => {}, onHold = () => {}, onConfirm = () => {}, describe = (e: any) => String(e?.message || e), now = () => Date.now(), setTimer = (fn: () => void, ms: number) => setTimeout(fn, ms), clearTimer = (t: any) => clearTimeout(t) }: {
  store: Store, api: Api, onChange?: () => void, onSent?: (photo: any, p: QueuedPhoto) => void, onHold?: (h: QueuedHold) => void, onConfirm?: (c: QueuedConfirm) => void, describe?: (e: any) => string,
  now?: () => number, setTimer?: (fn: () => void, ms: number) => any, clearTimer?: (t: any) => void
}) {
  let photos: QueuedPhoto[] = []
  let holds: QueuedHold[] = []
  let confirms: QueuedConfirm[] = []
  const memory = new Map<string, Bytes>() // photos the phone could not store
  const known = new Map<string, number>() // sent from this page: client_id → the API's number
  const sending = new Set<string>()
  let failures = 0, waitUntil = 0, timer: any = null, loaded: Promise<void> | null = null, stopped = false

  const save = (p: QueuedPhoto) => (p.unsafe ? Promise.resolve(false) : store.update(plain(p)))
  const plain = (p: QueuedPhoto): QueuedPhoto => ({ ...p })
  const drop = async (id: string) => { photos = photos.filter((p) => p.id !== id); memory.delete(id); onChange(); await store.delete(id) }
  const saveHold = (h: QueuedHold) => (h.unsafe ? Promise.resolve(false) : store.putHold({ ...h, photos: h.photos.map((x) => ({ ...x })) }))
  /** The photo left the queue: saved (its number goes to the mark it belongs to) or deleted (the mark goes without it). */
  async function settle(id: string, photoId: number | null) {
    if (photoId) known.set(id, photoId)
    for (const h of holds) {
      if (!h.photos.some((x) => x.id === id)) continue
      h.photos = photoId ? h.photos.map((x) => (x.id === id ? { id: null, photo_id: photoId } : x)) : h.photos.filter((x) => x.id !== id)
      await saveHold(h)
    }
  }

  /** What an earlier visit left on the phone. Safe to call again. */
  function load() {
    return (loaded ||= (async () => {
      const [kept, marks, said] = [await store.list(), await store.holds(), await store.confirms()]
      if (!kept || !marks || !said) { loaded = null; pump(); return } // asked again on the next kick
      const have = new Set(photos.map((p) => p.id))
      photos = [...kept.filter((p) => !have.has(p.id)), ...photos].sort((a, b) => a.at - b.at)
      holds = [...marks.filter((h) => !holds.some((x) => x.id === h.id)), ...holds].sort((a, b) => a.at - b.at)
      confirms = [...said.filter((c) => !confirms.some((x) => x.id === c.id)), ...confirms]
      onChange()
      pump()
    })())
  }

  /** Resolves once the photo is safe on the phone; it is on screen (and counted) right away. */
  async function add(p: Omit<QueuedPhoto, 'state' | 'error' | 'tries' | 'photo_id' | 'removed' | 'moved'>, bytes: Bytes): Promise<QueuedPhoto> {
    const entry: QueuedPhoto = { ...p, state: 'waiting', error: '', tries: 0, photo_id: null, removed: false, moved: false }
    memory.set(entry.id, bytes) // until it is stored
    photos = [...photos, entry]
    onChange()
    if (await store.put(plain(entry), bytes)) memory.delete(entry.id)
    else entry.unsafe = true
    onChange()
    pump()
    return entry
  }

  async function addHold(h: Omit<QueuedHold, 'state' | 'error' | 'tries'>): Promise<QueuedHold> {
    const entry: QueuedHold = { ...h, photos: h.photos.map((x) => (x.id && known.has(x.id) ? { id: null, photo_id: known.get(x.id)! } : { ...x })), state: 'waiting', error: '', tries: 0 }
    holds = [...holds, entry]
    onChange()
    if (!(await saveHold(entry))) entry.unsafe = true
    onChange()
    pump()
    return entry
  }

  async function addConfirm(c: Omit<QueuedConfirm, 'tries'>) {
    const entry = { ...c, tries: 0 }
    await removeConfirm(c) // said again: once
    confirms = [...confirms, entry]
    onChange()
    await store.putConfirm({ ...entry })
    pump()
  }
  const sameBox = (a: { order_id: number, box_number: number | null }, b: { order_id: number, box_number: number | null }) => a.order_id === b.order_id && a.box_number === b.box_number
  /** Its photos were all removed: what was said of them does not count for others. */
  async function removeConfirm(box: { order_id: number, box_number: number | null }) {
    const gone = confirms.filter((c) => sameBox(c, box) && !sending.has(c.id))
    confirms = confirms.filter((c) => !gone.includes(c))
    if (gone.length) onChange()
    for (const c of gone) await store.deleteConfirm(c.id)
  }
  /** With every photo of the box from before it saved; one that was refused still has to find its box, so it waits for that too. */
  const readyConfirms = () => confirms.filter((c) => !sending.has(c.id) && !photos.some((p) => sameBox(p, c) && p.kind !== 'packed' && p.at <= c.at))
  async function runConfirm(c: QueuedConfirm) {
    sending.add(c.id)
    let over = false
    try {
      c.tries++
      const res = await api.confirm(c)
      if (!res?.confirmed_at) throw new Error('not the API')
      failures = 0
      over = true
    } catch (e) { over = refusal(e); if (!over) waitMore() } finally {
      sending.delete(c.id)
      if (over) { confirms = confirms.filter((x) => x.id !== c.id); await store.deleteConfirm(c.id); onConfirm(c) }
      onChange()
      pump()
    }
  }

  // a mark goes first (it hides the photos from the customer), as soon as every photo of it has its number
  const readyHolds = () => holds.filter((h) => h.state === 'waiting' && !sending.has(h.id) && h.photos.every((x) => x.photo_id)).sort((a, b) => a.tries - b.tries || a.at - b.at)
  const ready = () => photos.filter((p) => p.state === 'waiting' && !sending.has(p.id) && !photos.some((x) => x.id === p.replaces)).sort((a, b) => a.tries - b.tries || a.at - b.at) // one that keeps failing never holds the others
  function pump() {
    if (stopped) return
    const wait = waitUntil - now()
    if (wait > 0) { if (!timer) timer = setTimer(() => { timer = null; pump() }, wait); return }
    // one that keeps failing never holds the photos
    const jobs = [...readyHolds().filter((h) => !h.tries).map((h) => () => void runHold(h)), ...ready().map((p) => () => void run(p)), ...readyConfirms().map((c) => () => void runConfirm(c)), ...readyHolds().filter((h) => h.tries).map((h) => () => void runHold(h))]
    for (const go of jobs.slice(0, Math.max(0, PARALLEL - sending.size))) go()
  }
  /** Again now: the connection came back, the page is in front again, or the person asked. */
  function kick() { if (!loaded) void load(); failures = 0; waitUntil = 0; if (timer) { clearTimer(timer); timer = null } pump() }

  const waitMore = () => { waitUntil = now() + WAITS_MS[Math.min(failures, WAITS_MS.length - 1)]; failures++ }
  async function runHold(h: QueuedHold) {
    sending.add(h.id)
    onChange()
    try {
      h.tries++
      await saveHold(h)
      const res = await api.hold(h)
      if (!savedPhoto(res?.hold ?? res)) throw new Error('not the API')
      failures = 0
      holds = holds.filter((x) => x.id !== h.id)
      await store.deleteHold(h.id)
      onHold(h)
    } catch (e) {
      if (refusal(e)) { h.state = 'refused'; h.error = describe(e) } else waitMore()
      await saveHold(h)
    } finally {
      sending.delete(h.id)
      onChange()
      pump()
    }
  }

  async function run(p: QueuedPhoto) {
    sending.add(p.id)
    onChange()
    try {
      let photo: any = p.photo_id ? { id: p.photo_id } : null
      if (!photo) {
        const bytes = memory.get(p.id) || await store.bytes(p.id)
        if (!bytes) {
          // gone from the phone: another tab of this phone sent it. Still listed but unreadable: say so, never pretend
          const kept = await store.list()
          if (!kept) throw new Error('storage')
          if (!kept.some((x) => x.id === p.id)) {
            photos = photos.filter((x) => x.id !== p.id)
            const marks = await store.holds() // and its mark: as the other tab left it
            if (marks) holds = holds.flatMap((h) => (h.photos.some((x) => x.id === p.id) ? marks.filter((m) => m.id === h.id) : [h]))
            return
          }
          throw Object.assign(new Error('unreadable'), { status: 400 })
        }
        p.tries++
        await save(p)
        photo = savedPhoto(await api.send(p, bytes))
        if (!photo) throw new Error('not the API')
        failures = 0
        if (photo.retake?.done) p.replaced = Number(photo.retake.of)
        if (p.moved && photo.box_number !== undefined && (photo.box_number ?? null) === p.box_number && Number(photo.order_id ?? p.order_id) === p.order_id) p.moved = false // it went to the right box already
        if (p.removed || p.moved) { p.photo_id = Number(photo.id); await save(p) }
      }
      let back: any = null
      // read again after every wait: the person can delete or move it while it is on its way
      while (p.removed || p.moved) {
        if (p.removed) { back = savedPhoto(await api.remove(Number(photo.id), p).catch((e) => { if (statusOf(e) !== 404) throw e })); break }
        p.moved = false
        try { photo = savedPhoto(await api.move(Number(photo.id), p)) || photo } catch (e) { p.moved = true; p.photo_id = Number(photo.id); throw e }
      }
      await settle(p.id, p.removed ? null : Number(photo.id)) // before it leaves the phone: a reload in between sends it again and learns the same number
      const gone = drop(p.id)
      if (!p.removed) onSent(photo, p) // in the same moment it leaves the list: on screen it never blinks
      else if (p.replaced && back) onSent(back, p)
      await gone
    } catch (e) {
      if (refusal(e) && p.removed) {
        // not sent: nothing to delete. Sent, and the API will not delete it: it is still there, so it shows again
        const there = p.photo_id
        await settle(p.id, there)
        await drop(p.id)
        if (there) onSent({ id: there }, p)
        return
      }
      if (refusal(e)) { p.state = 'refused'; p.error = describe(e) } else {
        waitMore()
      }
      await save(p)
    } finally {
      sending.delete(p.id)
      onChange()
      pump()
    }
  }

  const find = (id: string) => photos.find((p) => p.id === id)
  /** Never sent: gone. Maybe sent: the deletion follows it to the API. */
  async function remove(id: string) {
    const p = find(id)
    if (!p) return
    // one taken again instead of this one takes its place
    for (const x of photos) if (x.replaces === id && !p.tries && !p.photo_id && !sending.has(id)) { x.replaces = p.replaces ?? null; await save(x) }
    if (!p.tries && !p.photo_id && !sending.has(id)) { await settle(id, null); await drop(id); return pump() }
    p.removed = true
    p.state = 'waiting'
    p.error = ''
    await save(p)
    onChange()
    pump()
  }
  async function move(id: string, to: Partial<Pick<QueuedPhoto, 'order_id' | 'order_number' | 'customer' | 'box_number' | 'box_label'>>) {
    const p = find(id)
    if (!p) return
    // only these: a whole order handed in by a screen cannot be written to the phone's storage
    for (const k of ['order_id', 'order_number', 'customer', 'box_number', 'box_label'] as const) if (to[k] !== undefined) (p as any)[k] = to[k]
    if (to.box_number !== undefined) p.box_ref = null // it was about the box it left
    p.replaces = null // a person said where it goes: it is a photo of its own now
    // the mark is about what the photo shows: it goes where the photo goes
    for (const h of holds) if (h.photos.some((x) => x.id === id)) { Object.assign(h, { order_id: p.order_id, order_number: p.order_number, customer: p.customer, box_number: p.box_number }); await saveHold(h) }
    // the API may have it in the old place: after the send it is moved there too
    if (p.tries || p.photo_id || sending.has(id)) p.moved = true
    p.state = 'waiting'
    p.error = ''
    await save(p)
    onChange()
    pump()
  }
  async function retry(id: string) {
    const p = find(id)
    if (!p) return
    p.state = 'waiting'
    p.error = ''
    await save(p)
    kick()
  }

  async function retryHold(id: string) {
    const h = holds.find((x) => x.id === id)
    if (!h) return
    Object.assign(h, { state: 'waiting', error: '' })
    await saveHold(h)
    kick()
  }
  /** Only a mark that is not on its way: once sent it is resolved on the order, never erased. */
  async function removeHold(id: string) {
    if (sending.has(id)) return
    holds = holds.filter((h) => h.id !== id)
    onChange()
    await store.deleteHold(id)
  }

  return {
    load, add, remove, move, retry, kick, addHold, retryHold, removeHold, addConfirm, removeConfirm,
    confirms: () => confirms.map((c) => ({ ...c })),
    /** The API's number of a photo sent from this page; the same id while it is not sent. */
    idOf: (id: string | number) => known.get(id as string) ?? id,
    holds: () => holds.map((h) => ({ ...h, sending: sending.has(h.id) })),
    list: () => photos.map((p) => ({ ...p, sending: sending.has(p.id) })),
    bytes: async (id: string) => memory.get(id) || store.bytes(id),
    /** Failing now, and trying again by itself. */
    struggling: () => failures > 0,
    stop: () => { stopped = true; if (timer) clearTimer(timer); timer = null },
  }
}

/** The queue in one line for people. null: nothing on the phone. */
export function queueSummary(photos: QueuedPhoto[], { online = true, struggling = false, holds = [] as QueuedHold[] } = {}) {
  const live = photos.filter((p) => !p.removed)
  if (!live.length && !holds.length) return null
  const refused = live.filter((p) => p.state === 'refused').length
  return { waiting: live.length - refused, refused, unsafe: live.filter((p) => p.unsafe).length + holds.filter((h) => h.unsafe).length, holds: holds.length, stuck: !online || struggling }
}

// ---- the phone's storage: IndexedDB. The picture's bytes apart from its data, so the list never loads megabytes -------------
const DB = 'boxly-box-photos'
export function phoneStore(): Store {
  // a storage of its own: an older version of this page, still open in another tab, keeps reading the photos' one
  const said = async <T>(fail: T, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> => new Promise((resolve) => {
    try {
      const req = indexedDB.open(`${DB}-confirms`, 1)
      req.onupgradeneeded = () => { req.result.createObjectStore('confirms', { keyPath: 'id' }) }
      req.onerror = req.onblocked = () => resolve(fail)
      req.onsuccess = () => {
        const db = req.result, t = db.transaction('confirms', mode), r = fn(t.objectStore('confirms'))
        t.oncomplete = () => { db.close(); resolve(mode === 'readonly' ? r.result : true as T) }
        t.onerror = t.onabort = () => { db.close(); resolve(fail) }
      }
    } catch { resolve(fail) }
  })
  const open = () => new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(DB, 1)
      req.onupgradeneeded = () => { req.result.createObjectStore('photos', { keyPath: 'id' }); req.result.createObjectStore('bytes'); req.result.createObjectStore('holds', { keyPath: 'id' }) }
      req.onsuccess = () => resolve(req.result)
      req.onerror = req.onblocked = () => resolve(null)
    } catch { resolve(null) }
  })
  async function tx<T>(mode: IDBTransactionMode, fail: T, fn: (t: IDBTransaction, done: (v: T) => void) => void): Promise<T> {
    const db = await open()
    if (!db) return fail
    return new Promise((resolve) => {
      let out = fail
      try {
        const t = db.transaction(['photos', 'bytes', 'holds'], mode)
        fn(t, (v) => { out = v })
        t.oncomplete = () => { db.close(); resolve(out) }
        t.onerror = t.onabort = () => { db.close(); resolve(fail) }
      } catch { db.close(); resolve(fail) }
    })
  }
  return {
    put: (p, bytes) => tx('readwrite', false, (t, done) => { t.objectStore('bytes').put(bytes, p.id); t.objectStore('photos').put(p); done(true) }),
    update: (p) => tx('readwrite', false, (t, done) => { const s = t.objectStore('photos'); const g = s.get(p.id); g.onsuccess = () => { if (g.result) { s.put(p); done(true) } } }),
    bytes: (id) => tx<Bytes | null>('readonly', null, (t, done) => { const g = t.objectStore('bytes').get(id); g.onsuccess = () => done(g.result || null) }),
    list: () => tx<QueuedPhoto[] | null>('readonly', null, (t, done) => { const g = t.objectStore('photos').getAll(); g.onsuccess = () => done(g.result || []) }),
    delete: (id) => tx('readwrite', false, (t, done) => { t.objectStore('photos').delete(id); t.objectStore('bytes').delete(id); done(true) }),
    putHold: (h) => tx('readwrite', false, (t, done) => { t.objectStore('holds').put(h); done(true) }),
    holds: () => tx<QueuedHold[] | null>('readonly', null, (t, done) => { const g = t.objectStore('holds').getAll(); g.onsuccess = () => done(g.result || []) }),
    deleteHold: (id) => tx('readwrite', false, (t, done) => { t.objectStore('holds').delete(id); done(true) }),
    putConfirm: (c) => said(false as boolean, 'readwrite', (s) => s.put(c)),
    confirms: () => said<QueuedConfirm[] | null>(null, 'readonly', (s) => s.getAll()),
    deleteConfirm: (id) => said(false as boolean, 'readwrite', (s) => s.delete(id)),
  }
}
