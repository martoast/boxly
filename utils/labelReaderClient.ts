import type { LabelReader } from './labelReader/index'

/**
 * The scanner's own label reader (2026-12-08, Alex: no OpenAI — the phone reads the label). One reader per page, loaded on first
 * use: onnxruntime-web (single-thread WASM, self-hosted by our build) + the models from the API (det/cls stock, rec fine-tuned on
 * our labels — private: only signed-in staff get them; the phone caches them after the first load). Client only.
 */
const MODELS = {
  det: { name: 'det', file: 'det.onnx', sha256: '4d97c44a20d30a81aad087d6a396b08f786c4635742afc391f6621f5c6ae78ae' },
  cls: { name: 'cls', file: 'cls.onnx', sha256: 'e47acedf663230f8863ff1ab0e64dd2d82b838fceb5957146dab185a89d6215c' },
  rec: { name: 'rec', file: 'rec.onnx', sha256: '43177af2799713a1acc6d97cfb0f08f97a813d861a74b117a79b71f0130b3e7f' },
  dict: { name: 'dict', file: 'dict.txt', sha256: 'ccbcc45730b3fbbd9050c5bc74db6a99067141ef1035e3d14889a84a6b9b1aff' },
}

let reader: Promise<LabelReader> | null = null

/** `ns` = '/admin' | '/employee'; `get` = the app's authenticated API client returning bytes. */
export function labelReader(ns: string, get: (path: string) => Promise<ArrayBuffer>): Promise<LabelReader> {
  reader ??= (async () => {
    const [ort, { createReader }, wasm, mjs] = await Promise.all([
      import('onnxruntime-web/wasm'),
      import('./labelReader/index'),
      import('onnxruntime-web/ort-wasm-simd-threaded.wasm?url').then((m) => m.default),
      import('onnxruntime-web/ort-wasm-simd-threaded.mjs?url').then((m) => m.default),
    ])
    const ref = (m: typeof MODELS.det) => ({ name: m.name, url: `${ns}/label-scans/reader-model/${m.file}`, sha256: m.sha256 })
    return createReader({
      ort, wasmBase: { wasm, mjs }, fetch: get,
      models: { det: ref(MODELS.det), cls: ref(MODELS.cls), rec: ref(MODELS.rec), dict: ref(MODELS.dict) },
    })
  })()
  return reader
}
