import { createPhotoQueue, phoneStore, queueSummary, type QueuedConfirm, type QueuedHold, type QueuedPhoto } from '~/utils/boxPhotoQueue'
import { errorText } from '~/utils/boxPhotos'
import type { ReadyPhoto } from '~/utils/boxPhotoImage'

// One queue for the whole app (client only): photos keep going up while the person moves to another screen.
type Target = { order_id: number, order_number: string, customer: string, box_number: number | null, box_label?: string | null, box_ref?: string | null }
type Sent = (photo: any, p: QueuedPhoto) => void

const photos = shallowRef<(QueuedPhoto & { sending: boolean })[]>([])
const holds = shallowRef<(QueuedHold & { sending: boolean })[]>([])
const confirms = shallowRef<QueuedConfirm[]>([])
const online = ref(true)
const struggling = ref(false)
const listeners = new Set<Sent>()
const holdListeners = new Set<(h: QueuedHold) => void>()
const confirmListeners = new Set<(c: QueuedConfirm) => void>()
let queue: ReturnType<typeof createPhotoQueue> | null = null
const FLAG = 'boxly-box-photos-waiting' // lets the other pages know, without opening the storage, that something was left

const newId = () => crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`
const extension: Record<string, string> = { 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif' }

function start(nuxt: any, user: Ref<any>, lang: () => 'es' | 'en') {
  const ns = () => (user.value?.role === 'employee' ? '/employee' : '/admin')
  const call = (path: string, opts: any) => nuxt.$customFetch(ns() + path, opts).catch(async (e: any) => {
    // the session's token went old while the phone slept: ask for a new one, the queue sends again
    if (e?.response?.status === 419) await $fetch('/csrf-cookie', { baseURL: nuxt.$config.public.apiUrl, credentials: 'include' }).catch(() => {})
    throw e
  })
  const target = (p: QueuedPhoto) => ({ order_id: p.order_id, box_number: p.box_number })
  queue = createPhotoQueue({
    store: phoneStore(),
    api: {
      send(p, bytes) {
        const f = new FormData()
        f.append('file', new Blob([bytes.file], { type: p.mime }), `${p.id}.${extension[p.mime] || 'jpg'}`)
        if (bytes.preview) f.append('preview', new Blob([bytes.preview], { type: 'image/jpeg' }), `${p.id}.jpg`)
        if (p.box_number != null) f.append('box_number', String(p.box_number))
        // the box as it was called here: if the order was billed again meanwhile, the API finds the same box under its new number
        if (p.box_number != null && p.box_label) f.append('box_label', p.box_label)
        if (p.box_number != null && p.box_ref) f.append('box_ref', p.box_ref)
        // it is the proof of a "no se puede enviar" still on this phone: the customer must not see it in between
        if (queue!.holds().some((h) => h.photos.some((x) => x.id === p.id))) f.append('for_hold', '1')
        // taken again: the API changes the old one for it. Not when a "no se puede enviar" that names the old one is still on this phone
        const old = p.replaces && queue!.idOf(p.replaces)
        if (old && !queue!.holds().some((h) => h.photos.some((x) => x.photo_id === old))) f.append('replaces', String(old))
        if (p.kind) f.append('kind', p.kind)
        f.append('client_id', p.id)
        if (p.taken_at) f.append('taken_at', p.taken_at)
        f.append('source', p.source)
        // taken by one person and sent after another signed in on this phone: it says who took it
        if (p.user_name && p.user_id !== user.value?.id) f.append('uploaded_by_name', p.user_name)
        return call(`/orders/${p.order_id}/box-photos`, { method: 'POST', body: f, timeout: 180_000, retry: 0 })
      },
      move: (id, p) => call(`/box-photos/${id}`, { method: 'PATCH', body: target(p), timeout: 30_000, retry: 0 }),
      remove: (id, p) => (p.replaced ? call(`/box-photos/${p.replaced}/restore`, { method: 'POST', timeout: 30_000, retry: 0 }) : call(`/box-photos/${id}`, { method: 'DELETE', timeout: 30_000, retry: 0 })),
      confirm: (c) => call(`/orders/${c.order_id}/box-photos/confirm`, {
        method: 'POST', timeout: 30_000, retry: 0,
        body: { client_id: c.id, box_number: c.box_number, box_label: c.box_label, box_ref: c.box_ref, confirmed_at: new Date(c.at).toISOString(), ...(c.user_name && c.user_id !== user.value?.id ? { by_name: c.user_name } : {}) },
      }),
      hold: (h) => call(`/orders/${h.order_id}/box-photos/holds`, {
        method: 'POST', timeout: 30_000, retry: 0,
        body: { client_id: h.id, box_number: h.box_number, reason: h.reason, note: h.note, photo_ids: h.photos.map((p) => p.photo_id), ...(h.user_name && h.user_id !== user.value?.id ? { by_name: h.user_name } : {}) },
      }),
    },
    describe: (e) => (e?.message === 'unreadable' ? (lang() === 'es' ? 'El teléfono ya no puede leer esta foto.' : 'The phone can no longer read this photo.') : errorText(e, lang())),
    onChange: () => {
      photos.value = queue!.list()
      holds.value = queue!.holds()
      confirms.value = queue!.confirms()
      struggling.value = queue!.struggling()
      try { photos.value.length || holds.value.length || confirms.value.length ? localStorage.setItem(FLAG, '1') : localStorage.removeItem(FLAG) } catch {}
    },
    onSent: (photo, p) => { for (const fn of [...listeners]) fn(photo, p) },
    onHold: (h) => { for (const fn of [...holdListeners]) fn(h) },
    onConfirm: (c) => { for (const fn of [...confirmListeners]) fn(c) },
  })
  const kick = () => queue!.kick()
  online.value = navigator.onLine
  window.addEventListener('online', () => { online.value = true; kick() })
  window.addEventListener('offline', () => { online.value = false })
  document.addEventListener('visibilitychange', () => { if (!document.hidden) kick() })
  // only a photo the phone could not store is lost by closing
  window.addEventListener('beforeunload', (e) => { if (photos.value.some((p) => p.unsafe && !p.removed) || holds.value.some((h) => h.unsafe)) { e.preventDefault(); e.returnValue = '' } })
  void queue.load()
}

export const useBoxPhotoQueue = () => {
  const nuxt = useNuxtApp()
  const user = useState<any>('user')
  const { language } = useLanguage()
  const ready = () => { if (!queue) start(nuxt, user, () => (user.value?.role === 'employee' ? 'en' : language.value)); return queue! }
  return {
    waiting: computed(() => photos.value.filter((p) => !p.removed)),
    online: readonly(online),
    summary: computed(() => queueSummary(photos.value, { online: online.value, struggling: struggling.value, holds: holds.value })),
    holds: readonly(holds),
    confirms: readonly(confirms),
    start: () => { ready() },
    /** Only if an earlier visit left photos on this phone. */
    resume: () => { try { if (localStorage.getItem(FLAG)) ready() } catch {} },
    /** `replaces`: the photo it was taken again instead of, the API's number or its id on this phone. */
    add(to: Target, photo: ReadyPhoto, source: 'app' | 'admin', replaces: number | string | null = null, kind: 'table' | 'packed' | null = null) {
      try { void navigator.storage?.persist?.() } catch {} // ask the phone not to clear it when space runs low
      return ready().add({
        id: newId(), order_id: to.order_id, order_number: to.order_number, customer: to.customer, box_number: to.box_number, box_label: to.box_label || null, box_ref: to.box_ref || null,
        taken_at: photo.taken_at, source, user_id: user.value?.id ?? null, user_name: user.value?.name ?? null, mime: photo.mime, size: photo.bytes.byteLength, thumb: photo.thumb, at: Date.now(), replaces, kind,
      }, { file: photo.bytes, ...(photo.preview ? { preview: photo.preview } : {}) })
    },
    /** "No se puede enviar". `photoIds`: numbers the API gave, or ids of photos still on this phone. */
    addHold: (to: Target, h: { reason: string, note: string | null, photoIds: (number | string)[] }) => ready().addHold({
      id: newId(), order_id: to.order_id, order_number: to.order_number, customer: to.customer, box_number: to.box_number, reason: h.reason, note: h.note, user_id: user.value?.id ?? null, user_name: user.value?.name ?? null, at: Date.now(),
      photos: h.photoIds.map((id) => (typeof id === 'number' ? { id: null, photo_id: id } : { id, photo_id: null })),
    }),
    /** "Sí, es todo": it goes when every photo of that box is saved. */
    addConfirm: (to: Target) => ready().addConfirm({ id: newId(), order_id: to.order_id, box_number: to.box_number, box_label: to.box_label || null, box_ref: to.box_ref || null, at: Date.now(), user_id: user.value?.id ?? null, user_name: user.value?.name ?? null }),
    removeConfirm: (box: { order_id: number, box_number: number | null }) => ready().removeConfirm(box),
    idOf: (id: string | number) => (queue ? queue.idOf(id) : id),
    removeHold: (id: string) => ready().removeHold(id),
    retryHold: (id: string) => ready().retryHold(id),
    remove: (id: string) => ready().remove(id),
    move: (id: string, to: Partial<Target>) => ready().move(id, to),
    retry: (id: string) => ready().retry(id),
    kick: () => ready().kick(),
    async blob(id: string): Promise<Blob | null> { const b = await ready().bytes(id); return b ? new Blob([b.preview || b.file], { type: b.preview ? 'image/jpeg' : photos.value.find((p) => p.id === id)?.mime || 'image/jpeg' }) : null },
    /** Calls back with every photo the API saved; returns the unsubscribe. */
    onHold(fn: (h: QueuedHold) => void) { holdListeners.add(fn); return () => { holdListeners.delete(fn) } },
    onConfirm(fn: (c: QueuedConfirm) => void) { confirmListeners.add(fn); return () => { confirmListeners.delete(fn) } },
    onSent(fn: Sent) { listeners.add(fn); return () => { listeners.delete(fn) } },
  }
}
