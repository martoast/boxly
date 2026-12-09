// Browser entry: createReader() over onnxruntime-web. Never throws; failures come back as {error}.

import { fromRGBA, type Img } from "./image.js";
import { charsFromDict, type OcrModels, type RunSession, type Tensorish } from "./ocr.js";
import { type ParsedBarcodes, type ReadOpts, type ReadResult, readLabelCore } from "./core.js";

export type { ParsedBarcodes, ReadOpts, ReadResult, NameLine } from "./core.js";
export { readLabelCore } from "./core.js";
export { fromRGBA } from "./image.js";

export interface ModelRef {
  /** cache-key name, e.g. "rec" or "boxly-b4-rec" */
  name: string;
  /** absolute or relative URL, e.g. `${API}/admin/label-scans/reader-model/rec.onnx` */
  url: string;
  /** lowercase hex sha256; when given, verified after download (crypto.subtle) and used as the cache key */
  sha256?: string;
}

/** Either the global fetch (Response) or an authenticated client returning the bytes. */
export type ModelFetch = (url: string) => Promise<ArrayBuffer | Uint8Array | Response>;

export interface ReaderConfig {
  /** where ort-wasm-simd-threaded.{wasm,mjs} live, e.g. "/_nuxt/" (self-hosted) */
  /** directory URL for the ort wasm files, or exact URLs (bundlers that emit hashed filenames) */
  wasmBase: string | { wasm: string; mjs: string };
  /** explicit model refs (preferred). Any omitted one falls back to modelBase + default file name. */
  models?: { det?: ModelRef; cls?: ModelRef | null; rec?: ModelRef; dict?: ModelRef };
  /** base for default file names (used for refs not given in `models`), e.g. "/models/" */
  modelBase?: string;
  /** legacy file-name overrides relative to modelBase */
  detModel?: string;
  clsModel?: string | null;
  recModel?: string;
  dictUrl?: string;
  /** model id reported in results */
  modelId?: string;
  /** try WebGPU first (needs the onnxruntime-web/webgpu build injected via `ort`) */
  preferWebGPU?: boolean;
  /** inject the onnxruntime-web module (recommended: import * as ort from "onnxruntime-web/wasm") */
  ort?: any;
  /** model downloader. Default: fetch(url, { credentials: "include" }). May return an ArrayBuffer
   *  (e.g. Boxly's authenticated API client) or a Response. */
  fetch?: ModelFetch;
  /** cache-key version used for refs without sha256 (default "1") */
  modelVersion?: string;
  /** Cache Storage name (default "boxly-label-reader"); null disables caching */
  cacheName?: string | null;
}

export type ReaderError = { error: string; detail?: string };

export interface LabelReader {
  ready(): Promise<{ ok: true; ms: number } | ReaderError>;
  readLabel(source: ImageBitmap | ImageData, parsed?: ParsedBarcodes, opts?: ReadOpts): Promise<ReadResult | ReaderError>;
  dispose(): Promise<void>;
}

const DEFAULTS = {
  detModel: "ch_PP-OCRv5_det_mobile.onnx",
  clsModel: "ch_ppocr_mobile_v2.0_cls_mobile.onnx",
  recModel: "boxly_b4_latin_PP-OCRv5_rec.onnx",
  dictUrl: "boxly_b4_latin_PP-OCRv5_rec.dict.txt",
};

/** Stock (not fine-tuned) recognizer: pass `{...STOCK_REC}` in the config to use it instead of B4. */
export const STOCK_REC = { recModel: "latin_PP-OCRv5_rec_mobile.onnx", dictUrl: "latin_PP-OCRv5_rec_mobile.dict.txt", modelId: "stock-latin_PP-OCRv5_mobile_rec" };
export const B4_MODEL_ID = "boxly-b4-latin_PP-OCRv5_rec-2026-12-09";
/** sha256 of the shipped files (models/) */
export const MODEL_SHA256: Record<string, string> = {
  "ch_PP-OCRv5_det_mobile.onnx": "4d97c44a20d30a81aad087d6a396b08f786c4635742afc391f6621f5c6ae78ae",
  "ch_ppocr_mobile_v2.0_cls_mobile.onnx": "e47acedf663230f8863ff1ab0e64dd2d82b838fceb5957146dab185a89d6215c",
  "boxly_b4_latin_PP-OCRv5_rec.onnx": "43177af2799713a1acc6d97cfb0f08f97a813d861a74b117a79b71f0130b3e7f",
  "boxly_b4_latin_PP-OCRv5_rec.dict.txt": "ccbcc45730b3fbbd9050c5bc74db6a99067141ef1035e3d14889a84a6b9b1aff",
  "latin_PP-OCRv5_rec_mobile.onnx": "b20bd37c168a570f583afbc8cd7925603890efbcdc000a59e22c269d160b5f5a",
  "latin_PP-OCRv5_rec_mobile.dict.txt": "3c0a8a79b612653c25f765271714f71281e4e955962c153e272b7b8c1d2b13ff",
};

export class IntegrityError extends Error {}

async function sha256Hex(bytes: Uint8Array): Promise<string | null> {
  const subtle = (globalThis as any).crypto?.subtle;
  if (!subtle) return null; // insecure context: cannot verify
  const h = new Uint8Array(await subtle.digest("SHA-256", bytes as unknown as BufferSource));
  return Array.from(h, (b) => b.toString(16).padStart(2, "0")).join("");
}

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

function toImg(source: ImageBitmap | ImageData): Img {
  if (typeof ImageData !== "undefined" && source instanceof ImageData) return fromRGBA(source.data, source.width, source.height);
  const bmp = source as ImageBitmap;
  const canvas: any = typeof OffscreenCanvas !== "undefined"
    ? new OffscreenCanvas(bmp.width, bmp.height)
    : Object.assign(document.createElement("canvas"), { width: bmp.width, height: bmp.height });
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0);
  const id = ctx.getImageData(0, 0, bmp.width, bmp.height);
  if (canvas.width) { canvas.width = 0; canvas.height = 0; } // release backing store early (iOS)
  return fromRGBA(id.data, id.width, id.height);
}

export function createReader(cfg: ReaderConfig): LabelReader {
  const c = { ...DEFAULTS, ...cfg };
  let loading: Promise<OcrModels> | null = null;
  const doFetch: ModelFetch = cfg.fetch ?? ((u: string) => fetch(u, { credentials: "include" }));
  const cacheName = cfg.cacheName === undefined ? "boxly-label-reader" : cfg.cacheName;
  const version = cfg.modelVersion ?? "1";
  const base = c.modelBase ?? "";
  const ref = (given: ModelRef | null | undefined, file: string, name: string): ModelRef =>
    given ?? { name, url: base + file, sha256: MODEL_SHA256[file] };
  const refs = {
    det: ref(cfg.models?.det, c.detModel, "det"),
    cls: cfg.models?.cls === null || c.clsModel === null ? null : ref(cfg.models?.cls, c.clsModel as string, "cls"),
    rec: ref(cfg.models?.rec, c.recModel, "rec"),
    dict: ref(cfg.models?.dict, c.dictUrl, "dict"),
  };

  /** bytes for a model: Cache Storage (key = name + sha256|version) or the network, sha256-verified */
  async function getBytes(r: ModelRef): Promise<Uint8Array> {
    const key = `https://boxly-label-reader.invalid/${encodeURIComponent(r.name)}?sha=${encodeURIComponent(r.sha256 ?? "v" + version)}`;
    let cache: Cache | null = null;
    try { cache = cacheName && typeof caches !== "undefined" ? await caches.open(cacheName) : null; } catch { cache = null; }
    if (cache) {
      try { const hit = await cache.match(key); if (hit) return new Uint8Array(await hit.arrayBuffer()); } catch { /* fall through */ }
    }
    const got = await doFetch(r.url);
    let bytes: Uint8Array;
    if (got instanceof Uint8Array) bytes = got;
    else if (got instanceof ArrayBuffer) bytes = new Uint8Array(got);
    else {
      const resp = got as Response;
      if (!resp.ok) throw new Error(`fetch ${r.name}: HTTP ${resp.status}`);
      bytes = new Uint8Array(await resp.arrayBuffer());
    }
    if (r.sha256) {
      const h = await sha256Hex(bytes);
      if (h !== null && h !== r.sha256.toLowerCase()) throw new IntegrityError(`${r.name}: sha256 mismatch`);
    }
    if (cache) { try { await cache.put(key, new Response(bytes as unknown as BodyInit)); } catch { /* quota: just don't cache */ } }
    return bytes;
  }
  const sessions: any[] = [];

  async function load(): Promise<OcrModels> {
    const ort = cfg.ort ?? (await import("onnxruntime-web/wasm"));
    ort.env.wasm.wasmPaths = (typeof c.wasmBase === "string" ? c.wasmBase : { wasm: c.wasmBase.wasm, mjs: c.wasmBase.mjs }) as any;
    const iso = typeof globalThis !== "undefined" && (globalThis as any).crossOriginIsolated === true;
    ort.env.wasm.numThreads = iso ? Math.min(4, (globalThis.navigator?.hardwareConcurrency as number) || 2) : 1;
    ort.env.wasm.proxy = false;
    const providers = cfg.preferWebGPU && (globalThis.navigator as any)?.gpu ? ["webgpu", "wasm"] : ["wasm"];
    const mk = async (r: ModelRef): Promise<RunSession> => {
      const s = await ort.InferenceSession.create(await getBytes(r), {
        executionProviders: providers, graphOptimizationLevel: "all", enableCpuMemArena: false,
      });
      sessions.push(s);
      const inName = s.inputNames[0], outName = s.outputNames[0];
      return {
        async run(input: Float32Array, dims: number[]): Promise<Tensorish> {
          const tin = new ort.Tensor("float32", input, dims);
          const res = await s.run({ [inName]: tin });
          const out = res[outName];
          const data = (out.data as Float32Array).slice();
          const odims = [...out.dims];
          out.dispose?.(); tin.dispose?.();
          return { data, dims: odims };
        },
      };
    };
    const dictText = new TextDecoder().decode(await getBytes(refs.dict));
    // sequential: keeps peak memory lower on iPhone than three parallel downloads + session builds
    const det = await mk(refs.det);
    const cls = refs.cls ? await mk(refs.cls) : null;
    const rec = await mk(refs.rec);
    return { det, cls, rec, chars: charsFromDict(dictText) };
  }

  const models = () => {
    if (!loading) loading = load().catch((e) => { loading = null; throw e; });
    return loading;
  };

  return {
    async ready() {
      const t0 = performance.now();
      try {
        const m = await models();
        // warm-up: one tiny det + rec run so the first real scan doesn't pay kernel init
        await m.det.run(new Float32Array(3 * 64 * 64), [1, 3, 64, 64]);
        await m.rec.run(new Float32Array(3 * 48 * 320), [1, 3, 48, 320]);
        return { ok: true as const, ms: Math.round(performance.now() - t0) };
      } catch (e) {
        return { error: e instanceof IntegrityError ? "model_integrity_failed" : "model_load_failed", detail: msg(e) };
      }
    },
    async readLabel(source, parsed = {}, opts = {}) {
      let m: OcrModels;
      try { m = await models(); } catch (e) { return { error: e instanceof IntegrityError ? "model_integrity_failed" : "model_load_failed", detail: msg(e) }; }
      try {
        const img = toImg(source);
        return await readLabelCore(m, img, parsed, c.modelId ?? (cfg.models?.rec ? cfg.models.rec.name + (cfg.models.rec.sha256 ? "@" + cfg.models.rec.sha256.slice(0, 8) : "") : c.recModel === DEFAULTS.recModel ? B4_MODEL_ID : c.recModel), opts);
      } catch (e) {
        const d = msg(e);
        return { error: /memory|alloc|OOM|RangeError/i.test(d) ? "out_of_memory" : "read_failed", detail: d };
      }
    },
    async dispose() {
      for (const s of sessions.splice(0)) { try { await s.release?.(); } catch { /* ignore */ } }
      loading = null;
    },
  };
}
