# @boxly/label-reader-web

The scanner phone reads label text in the browser (onnxruntime-web, WASM) and sends only text:
`{name, name_lines, rotation, tracking, carrier, tracking_source, model, ms}`.
Customer matching stays in boxly-api (strict + loose). No customer data is in this package.

This is a port of `boxly-reader/reader_core.read_label()` (the Python reader that was tested on the
185 gold labels): RapidOCR 3.10.1's pipeline as configured by `build_ocr_engine()` (det
ch_PP-OCRv5 mobile at 1280 long-side, DB post-process, cls v2.0 0/180, rec latin PP-OCRv5 mobile),
plus B2's candidate extraction (warehouse TO-anchor, BOXLY/FGM prefix, full-label + 2-line joins).
Rotations run lazily: 0°, then 90/270/180 only if 0° found no anchor/prefix line.

## Use

```ts
import * as ort from "onnxruntime-web/wasm";          // you self-host the .wasm (see below)
import { createReader } from "@boxly/label-reader-web";

const API = "https://api.boxly.mx/admin/label-scans/reader-model/"; // or /employee/...
const reader = createReader({
  wasmBase: "/_nuxt/",           // ort-wasm-simd-threaded.wasm + .mjs, self-hosted
  ort,                           // inject the module so your bundler owns it
  fetch: (url) => api.getArrayBuffer(url), // authenticated client; may return ArrayBuffer or Response
  models: {                      // cache key = name + sha256; bytes verified with crypto.subtle
    det:  { name: "det",  url: API + "det.onnx",  sha256: "4d97c44a20d30a81aad087d6a396b08f786c4635742afc391f6621f5c6ae78ae" },
    cls:  { name: "cls",  url: API + "cls.onnx",  sha256: "e47acedf663230f8863ff1ab0e64dd2d82b838fceb5957146dab185a89d6215c" },
    rec:  { name: "rec",  url: API + "rec.onnx",  sha256: "43177af2799713a1acc6d97cfb0f08f97a813d861a74b117a79b71f0130b3e7f" },
    dict: { name: "dict", url: API + "dict.txt", sha256: "ccbcc45730b3fbbd9050c5bc74db6a99067141ef1035e3d14889a84a6b9b1aff" },
  },
  // cacheName: null,            // disable Cache Storage (default "boxly-label-reader"; network fallback if unavailable)
});

reader.ready();               // call when the camera opens: downloads + warms up; never throws
const r = await reader.readLabel(imageBitmap, { tracking, carrier, name2d }); // parsed by labelTracking.ts
if ("error" in r) showWhoseCard(); else send({ passes: r.passes, tracking: r.tracking, carrier: r.carrier });
// r.error: model_load_failed | model_integrity_failed | out_of_memory | read_failed
```

`parsed.name2d` = recipient names from 2D codes (MH10 / LaserShip `|`); they go first as
`source: "barcode_2d"`. Tracking/carrier are passed through from your parser (no OCR tracking fallback in v1).

`opts`: `{ maxSide = 1600, rotations = true, stopRule = "boxly", detLimitSide = 1280, forceOcr = false }`.
- **Result:** `passes: [{rotation, name, name_lines}]` in read order, each with ALL candidates
  (`barcode_2d` / `to_anchor` / `prefix_line` / `full_label`, tier order, no cap). Top-level `name` /
  `name_lines` (top 8) = pass 0, for back-compat. Boxly's match-text endpoint takes `{passes}`.
- **Stop rule:** `"boxly"` (default) stops after the first pass whose OCR text has a BOXLY/FGM line
  (`boxly_line()`: token 0, or after only T/A/TO/ATTN/SHIP); none → all 4 rotations. `"anchor"` stops
  at the first pass with a TO-anchor/prefix candidate; `"all"` reads all 4.
- **2D fast path:** if `parsed.name2d` is non-empty, OCR is skipped and the 2D name(s) are returned
  (`passes_run: 0`); `forceOcr: true` reads the label anyway (2D lines still first).
- `passes_run - 1` = rotation retries for that read.
- `detLimitSide: 960` cuts det time ~40% (on HP 1.8 s → 1.0 s); the gold eval used 1280, so measure on
  the iPhone before switching.

Default rec: **B4 fine-tuned** (`boxly_b4_latin_PP-OCRv5_rec.onnx`, 836-char dict; passed the holdout
gate 91/156, 0 wrong). `STOCK_REC` = stock latin PP-OCRv5 mobile.

## Files to host (first load, then Cache Storage)

onnxruntime-web 1.31.1, single-threaded SIMD build. Bytes, raw / brotli -9 / gzip -9:

| file | raw | br9 | gz9 |
|---|---:|---:|---:|
| ort-wasm-simd-threaded.wasm | 14,848,852 | 2,798,035 | 3,827,372 |
| ort-wasm-simd-threaded.mjs | 24,738 | 8,810 | 9,216 |
| ort.wasm.min.mjs (JS API, if not bundled) | 53,725 | 16,456 | 17,191 |
| this module (dist/*.js) | 54,152 | 17,631 | — |
| ch_PP-OCRv5_det_mobile.onnx | 4,819,576 | 4,501,403 | 4,529,982 |
| ch_ppocr_mobile_v2.0_cls_mobile.onnx | 585,532 | 504,219 | 509,201 |
| boxly_b4_latin_PP-OCRv5_rec.onnx (default) | 8,067,171 | 7,299,366 | 7,320,382 |
| boxly_b4 dict.txt | 2,616 | 1,336 | 1,630 |
| **total, B4 fp32** | **~28.5 MB** | **~15.1 MB** | **~16.2 MB** |

The cls model (0.59 MB) is part of the pipeline the gold eval used (0/180 line flip); serve it too
(`models.cls`), or pass `cls: null` and accept a small parity loss on upside-down lines.

Threads: single-threaded unless `crossOriginIsolated` (COOP/COEP). WebGPU: `preferWebGPU: true` with
`onnxruntime-web/webgpu` injected (untested).

## Dev

```
npm ci && npm run build && npm test          # unit tests; synthetic-label parity needs:
<boxly-eval venv>/python test/make_synth.py /home/hp/projects/boxly-reader /var/tmp/lrw-synth
```
Demo / speed check: serve `demo/` (after `npm run build`) over HTTPS and open `index.html` on the phone
(`?stock` for the stock rec). Per photo it reports p50/p90 for det / cls / rec / total and rotation retries,
at det limit 1280 and 960.

Fidelity notes: resize (cv2 INTER_LINEAR 8u SIMD fixed point), warp (OpenCV 5 float cubic), Clipper
JT_ROUND unclip and minAreaRect are ported to match OpenCV/pyclipper (verified 99.9-100% bit-exact on
random inputs). Approximations left: contours are 8-connected components (no RETR_LIST holes), and
box_score's fillPoly rasterisation is approximate (only matters at box_thresh 0.5).
Parity on the gold set (bench only — photos never leave it): `parity/py_fixture.py` → `parity/node_fixture.mjs` → `parity/compare.mjs` (aggregate counts only).
