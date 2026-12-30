/**
 * THE LABEL CAMERA (from components/admin/LabelCameraScanner.vue, where it proved itself in daily use): opens the back camera, looks at it ~9
 * times a second and takes the photo by itself when a label is in view, close and sharp. Shared by the label scanner and by the pickup; each
 * draws its own screen and says what to do with a photo (`onShot`).
 */
import { captureFrame, peekFrame } from '~/utils/labelPhoto'
import { loadCv, findLabel } from '~/utils/labelQuad'

// The checks (tuned on 54 real warehouse photos, 480 px analysis frames — see utils/labelQuad)
const FRAME = 480 // analysis frame, long side
// Only what makes the name readable (Alex, 2026-10-08: "I'm not a tripod" — a stillness
// check and a focus-settled check made a hand-held phone wait forever). A shaking hand
// that actually blurs the text already fails MIN_SHARP.
const MIN_SPAN = 0.6 // printing spans ≥ 60% of the screen (Alex's close-ups: ≥ 66%; farther shots 51–65%)
const MIN_SHARP = 1400 // blurry photos scored < 1,400, sharp ones 2,000–13,000
const MIN_BARCODE = 0.02 // a barcode-shaped block ≥ 2% of the frame = a shipping label, close (close-ups ≥ 2.5%)
const SEEN_BARCODE = 0.006 // smaller than that = no label in view; in between = a label, but far
const NEW_VIEW = 45 // change vs the captured frame that means "a different label now" (hand shake stays below)
// STUCK ON GREEN (Mau, San Diego, 2026-12-10: "it wouldn't scan more than one, like stuck on green"): going straight from one
// label to the next on look-alike boxes never changed the picture enough, nor lost the label, so the finder stayed on "next"
// for good. After this long it shoots again anyway; a box shot twice comes back as "Ya escaneada", never saved twice.
const REARM_MS = 3000
const PEEK_MS = 700 // with `another`: the next label is known by its barcode, long before that
const GONE_FRAMES = 6 // with `stays`: out of view this long (~0.7 s), not a flicker or a turn of the hand
const STEADY_FRAMES = 2 // two passing frames in a row (~0.2 s) — not one lucky frame

type Shot = { barcodes: string[], image: Blob, turn: number | null }
type Options = {
  video: Ref<any>, stage: Ref<any>, haptic: Ref<any>
  onShot: (shot: Shot, captureMs: number, byTime: boolean) => void // byTime: it may be the label just taken, still there (REARM_MS)
  another?: (barcodes: string[]) => boolean // straight from one label to the next: is this a label not taken yet? Asked every PEEK_MS until REARM_MS
  stays?: () => boolean // the label just taken had no number, so nothing tells it from the next one: only once it is really out of view is this a new label
  paused?: () => boolean // do not even look
  mayShoot?: () => boolean // look (the next label is already being found), but do not take it yet
  onLook?: (verdict: string, blurred?: boolean) => void // find | next | closer | focus | hold. blurred: it fills the view and is not sharp (a blurred barcode also looks small)
  noCamera?: () => string
  retryFinder?: boolean // the finder could not be downloaded (weak signal): try again until it is there, the button works meanwhile
}

export function useLabelCamera(opts: Options) {
  const { video, stage, haptic } = opts
  const status = ref('loading') // loading | manual | find | closer | focus | hold | captured | next | retake | duplicate
  const flash = ref(false)
  const ring = ref<any>(null)
  const error = ref('')
  const torchSupported = ref(false)
  const torchOn = ref(false)

  let stream: MediaStream | null = null
  let running = false
  let loop = 0 // bumped on every (re)start: an old analysis loop sees a newer number and exits
  let closed = false // the scanner was closed: never reopen the camera
  let wakeLock: any = null
  let audio: any = null // AudioContext; resumed on any tap inside (iOS starts it suspended)
  let cv: any = null
  let capturing = false
  let holdUntil = 0 // a message (captured / retake / duplicate) stays up until then
  const work = import.meta.client ? document.createElement('canvas') : (null as unknown as HTMLCanvasElement)

  // finder state
  let prevThumb: Uint8Array | null = null // last frame, as a tiny grey thumbnail — for "is the hand still"
  let shotThumb: Uint8Array | null = null // the captured frame's thumbnail — for "is this a new label"
  let steady = 0
  let lost = 0 // frames in a row with no label
  let byTime = false // armed again only because time went by: maybe the same label
  let armed = true // false right after a capture, until the next label shows up
  let shotAt = 0
  let peekAt = 0

  function show(s: string, ms = 0) {
    status.value = s
    holdUntil = ms ? Date.now() + ms : 0
  }
  function say(s: string) { // finder guidance; never overrides a message still on hold
    if (Date.now() >= holdUntil) status.value = s
  }

  function beep(freq: number, at = 0) {
    if (!audio) return
    const o = audio.createOscillator()
    const g = audio.createGain()
    o.frequency.value = freq
    g.gain.setValueAtTime(0.15, audio.currentTime + at)
    g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + at + 0.12)
    o.connect(g).connect(audio.destination)
    o.start(audio.currentTime + at)
    o.stop(audio.currentTime + at + 0.13)
  }

  function buzz() {
    try { navigator.vibrate?.(80) } catch {}
    try { haptic.value?.click() } catch {}
  }

  function feedback() {
    flash.value = true
    setTimeout(() => { flash.value = false }, 250)
    buzz()
    try { beep(1200) } catch {}
  }

  function retakeFeedback() { // low double beep + double buzz: unmistakably "not saved"
    buzz()
    setTimeout(buzz, 180)
    try { beep(330); beep(330, 0.18) } catch {}
  }

  /** Shoot the same label again. */
  function rearm() {
    armed = true
    byTime = false
    steady = 0
  }

  async function capture() {
    if (capturing || !video.value?.videoWidth) return
    capturing = true
    try {
      const t0 = performance.now()
      const maybeSame = byTime
      const shot = await captureFrame(video.value)
      const captureMs = Math.round(performance.now() - t0) // the full-resolution barcode decode: phone time, no network
      armed = byTime = false
      shotThumb = prevThumb
      shotAt = Date.now()
      steady = 0
      opts.onShot(shot, captureMs, maybeSame)
    } finally {
      capturing = false
    }
  }

  /** The label just taken may still be there: only its barcode, fast. Another one is taken at once. */
  async function peek() {
    capturing = true
    let other = false
    try { other = opts.another!(await peekFrame(video.value)) } catch {} finally { capturing = false; peekAt = Date.now() }
    if (other && running && !armed) { rearm(); await capture() }
  }

  /** Every 8th pixel's brightness — enough to tell a still hand from a moving one. */
  function thumb(img: ImageData) {
    const d = img.data, out = new Uint8Array(Math.ceil(d.length / 32))
    for (let i = 0, j = 0; i < d.length; i += 32, j++) out[j] = (d[i] * 3 + d[i + 1] * 6 + d[i + 2]) / 10
    return out
  }
  function diff(a: Uint8Array | null, b: Uint8Array | null) {
    if (!a || !b || a.length !== b.length) return 255
    let s = 0
    for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i])
    return s / a.length
  }

  /** One analysis pass: find the label, run the checks, capture when they all pass. */
  function analyse() {
    const v = video.value
    const box = stage.value?.getBoundingClientRect()
    if (!v || !box?.width || v.readyState < 2 || !v.videoWidth) return
    const vw = v.videoWidth, vh = v.videoHeight
    const k = Math.min(1, FRAME / Math.max(vw, vh))
    work.width = Math.round(vw * k)
    work.height = Math.round(vh * k)
    const ctx = work.getContext('2d', { willReadFrequently: true })!
    ctx.drawImage(v, 0, 0, work.width, work.height)
    // the video is object-cover: Mau sees only the middle of the frame
    const s = Math.max(box.width / vw, box.height / vh)
    const view = { x: ((vw - box.width / s) / 2) * k, y: ((vh - box.height / s) / 2) * k, w: (box.width / s) * k, h: (box.height / s) * k }
    const img = ctx.getImageData(0, 0, work.width, work.height)
    const t = thumb(img)
    prevThumb = t
    const stays = !!opts.stays?.(), gone = stays ? GONE_FRAMES : 3
    if (!armed && !stays && diff(t, shotThumb) > NEW_VIEW) armed = true
    if (!armed && Date.now() - shotAt > REARM_MS) armed = byTime = true // moved on to another label, or waited long enough
    const r = findLabel(cv, img, view)

    if (!r) {
      steady = 0
      if (++lost >= gone) { armed = true; byTime = false } // the captured label has left: ready for the next
      const left = stays ? lost >= gone : armed
      say(left ? 'find' : 'next')
      opts.onLook?.(left ? 'find' : 'next')
      return
    }
    lost = 0

    let verdict = 'hold'
    if (!armed) { verdict = 'next'; if (opts.another && r.barcode >= MIN_BARCODE && r.sharp >= MIN_SHARP && Date.now() - Math.max(shotAt, peekAt) > PEEK_MS && (!opts.mayShoot || opts.mayShoot())) void peek() }
    else if (r.barcode < SEEN_BARCODE) verdict = 'find' // printing, but no label (cardboard art, a bag…)
    else if (r.barcode < MIN_BARCODE || r.span < MIN_SPAN) verdict = 'closer'
    else if (r.sharp < MIN_SHARP) verdict = 'focus'
    steady = verdict === 'hold' ? steady + 1 : 0
    say(verdict)
    opts.onLook?.(verdict, r.span >= MIN_SPAN && r.sharp < MIN_SHARP)
    if (steady >= STEADY_FRAMES && (!opts.mayShoot || opts.mayShoot())) capture()
  }

  async function tick(id = loop) {
    if (!running || id !== loop) return
    if (cv && !capturing && !opts.paused?.()) {
      try { analyse() } catch (e) { console.warn('[scanner]', e) }
    }
    setTimeout(() => tick(id), 110)
  }

  /** Tap to focus. Where the browser exposes it (Chrome/Android), focus on the tapped point; iPhone
   * Safari keeps continuous autofocus on its own, so the tap there just shows the ring. */
  async function focusAt(e: any) {
    const v = video.value
    if (!v) return
    const box = v.getBoundingClientRect()
    ring.value = { x: e.clientX - box.left, y: e.clientY - box.top }
    setTimeout(() => { ring.value = null }, 700)
    const track = stream?.getVideoTracks()[0]
    const caps: any = track?.getCapabilities?.() || {}
    const adv: any = {}
    if (caps.pointsOfInterest !== undefined || 'pointsOfInterest' in (track?.getSettings?.() || {})) {
      adv.pointsOfInterest = [{ x: ring.value.x / box.width, y: ring.value.y / box.height }]
    }
    const modes = caps.focusMode || []
    if (modes.includes('single-shot')) adv.focusMode = 'single-shot'
    else if (modes.includes('continuous')) adv.focusMode = 'continuous'
    if (Object.keys(adv).length) {
      try { await track!.applyConstraints({ advanced: [adv] }) } catch {}
    }
  }

  /** Open the camera and start checking frames. Safe to call again after a pause. */
  async function startCamera() {
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } },
      })
      if (closed || document.hidden) { stopCamera(); return false } // left again while it opened
      const track = stream.getVideoTracks()[0]
      // iOS also ends the track on its own (a call, Control Center, another app taking the
      // camera): restart rather than sit on a dead stream
      track.addEventListener('ended', () => { if (!closed && !document.hidden && stream?.getVideoTracks()[0] === track) resumeCamera() })
      video.value.srcObject = stream
      await video.value.play()
      torchSupported.value = !!(track.getCapabilities?.() as any)?.torch
      torchOn.value = false
      try { wakeLock = await navigator.wakeLock?.request('screen') } catch {}
      error.value = ''
      running = true
      tick(++loop)
      return true
    } catch (e) {
      console.error('[scanner]', e)
      error.value = opts.noCamera?.() || 'no_camera'
      return false
    }
  }

  /** Stop the camera and the checks (leaving the app, or closing the scanner). */
  function stopCamera() {
    running = false
    loop++
    stream?.getTracks().forEach((tr) => tr.stop())
    stream = null
    if (video.value) video.value.srcObject = null
    try { wakeLock?.release() } catch {}
    wakeLock = null
  }

  /** Back from another app / the lock screen: a fresh camera and a clean finder. iOS stops
   * the camera whenever Safari is in the background, so the old stream is dead or frozen —
   * keeping it (as before 2026-10-08) left a black or stuck picture and a loop checking it. */
  async function resumeCamera() {
    if (closed) return
    stopCamera()
    prevThumb = null
    shotThumb = null
    steady = 0
    lost = 0
    armed = true
    byTime = false
    // not waited for: without a tap on this page yet (opened straight into the camera after a reload) it never answers
    try { audio?.resume?.()?.catch?.(() => {}) } catch {}
    if (await startCamera()) say(cv ? 'find' : status.value)
  }

  function onVisibility() {
    if (document.hidden) stopCamera()
    else resumeCamera()
  }

  async function start() {
    startCamera() // its failure shows a tap-to-retry; the label checks load either way
    await loadFinder()
  }

  async function loadFinder() {
    try {
      cv = await loadCv()
      if (status.value === 'loading' || (opts.retryFinder && status.value === 'manual')) status.value = 'find'
    } catch (e) {
      console.error('[scanner] opencv', e)
      status.value = 'manual' // the shutter still works
      if (opts.retryFinder) setTimeout(() => { if (!closed) void loadFinder() }, 5000)
    }
  }

  async function toggleTorch() {
    const track = stream?.getVideoTracks()[0]
    if (!track) return
    try {
      await track.applyConstraints({ advanced: [{ torch: !torchOn.value } as any] })
      torchOn.value = !torchOn.value
    } catch {}
  }

  function stop() {
    closed = true
    document.removeEventListener('visibilitychange', onVisibility)
    stopCamera()
    try { audio?.close() } catch {}
    audio = null
  }

  onMounted(() => {
    // opened by a tap, so sound may start now (iOS only allows audio after a user gesture)
    try { audio = new (window.AudioContext || (window as any).webkitAudioContext)() } catch {}
    loadCv().catch(() => {}) // start the download while the camera permission prompt is up
    document.addEventListener('visibilitychange', onVisibility)
    start()
  })
  onBeforeUnmount(stop)

  return { status, flash, ring, error, torchSupported, torchOn, show, say, beep, buzz, feedback, retakeFeedback, rearm, capture, focusAt, resumeCamera, toggleTorch, stop, resumeAudio: () => audio?.resume?.() }
}
