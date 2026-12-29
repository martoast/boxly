// Browser side of the box photos: a camera frame or a picked file → the bytes to keep and send, and a small picture for the
// screen (utils/boxPhotos.ts decides when a photo is made smaller). Client only.
import { HEIC, LIMIT_BYTES, MAX_SIDE, exifTakenAt, mimeOf, photoPlan } from './boxPhotos'

/** `preview`: a JPEG of an iPhone HEIC, sent beside the untouched original. */
export type ReadyPhoto = { bytes: ArrayBuffer, preview?: ArrayBuffer, mime: string, thumb: string | null, taken_at: string | null }
const QUALITY = 0.88 // the brand on a shoe box stays readable; about 1-2 MB at 3000 px

type Drawable = ImageBitmap | HTMLVideoElement
function draw(src: Drawable, width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.getContext('2d')!.drawImage(src, 0, 0, width, height)
  return canvas
}
const free = (c: HTMLCanvasElement) => { c.width = c.height = 0 } // Safari holds the memory otherwise
async function jpeg(src: Drawable, width: number, height: number): Promise<ArrayBuffer> {
  const canvas = draw(src, width, height)
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', QUALITY))
  free(canvas)
  if (!blob) throw new Error('jpeg_failed')
  return blob.arrayBuffer()
}
function small(src: Drawable, w: number, h: number): string {
  const s = Math.min(1, 480 / Math.max(w, h))
  const canvas = draw(src, Math.round(w * s), Math.round(h * s))
  const url = canvas.toDataURL('image/jpeg', 0.7)
  free(canvas)
  return url
}

/** What the camera shows right now, copied at the tap; the slow part (making the JPEG) comes after: photoFromFrame. */
export type Frame = { bmp: ImageBitmap, taken_at: string }
export async function frameFromVideo(video: HTMLVideoElement): Promise<Frame> {
  if (!video.videoWidth || !video.videoHeight) throw new Error('no_frame')
  const taken_at = new Date().toISOString()
  return { bmp: await createImageBitmap(video), taken_at }
}
export async function photoFromFrame({ bmp, taken_at }: Frame): Promise<ReadyPhoto> {
  const w = bmp.width, h = bmp.height
  const s = Math.min(1, MAX_SIDE / Math.max(w, h))
  try { return { bytes: await jpeg(bmp, Math.round(w * s), Math.round(h * s)), mime: 'image/jpeg', thumb: small(bmp, w, h), taken_at } } finally { bmp.close() }
}

/** A photo from the phone's own camera (`now`) or its gallery. Throws 'video' / 'not_photo' / 'too_big' when it cannot be used. */
export async function photoFromFile(file: File, now = false): Promise<ReadyPhoto> {
  const mime = mimeOf(file)
  if (mime.startsWith('video/')) throw new Error('video')
  if (!mime.startsWith('image/')) throw new Error('not_photo')
  const bytes = await file.arrayBuffer()
  const taken_at = now ? new Date().toISOString() : exifTakenAt(bytes) // from the gallery and it does not say when: we do not invent it
  let bmp: ImageBitmap
  try { bmp = await createImageBitmap(file) } catch {
    // a computer that cannot open an iPhone's HEIC: the API takes it as it is and makes the copy everybody can see
    if (!HEIC.test(mime)) throw new Error('not_photo')
    if (bytes.byteLength > LIMIT_BYTES) throw new Error('too_big')
    return { bytes, mime, thumb: null, taken_at }
  }
  try {
    const plan = photoPlan({ mime, size: bytes.byteLength, width: bmp.width, height: bmp.height })
    const thumb = small(bmp, bmp.width, bmp.height)
    if (plan.keep) return { bytes, mime, thumb, taken_at, ...(plan.preview ? { preview: await jpeg(bmp, plan.preview.width, plan.preview.height) } : {}) }
    return { bytes: await jpeg(bmp, plan.width, plan.height), mime: 'image/jpeg', thumb, taken_at }
  } finally { bmp.close() }
}
