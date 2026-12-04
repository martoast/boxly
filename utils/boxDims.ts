// A box size's dimensions, from its Stripe product (max_length / max_width / max_height, cm), to pre-fill the admin's box inputs
// when the size is picked (Alex 2026-12-04: "super annoying how it makes you add the box size manually"). Weight is not filled:
// it is the package's real weight, not the box's limit. null when the product has no dimensions (the Extended / Jumbo boxes).
export function boxDims(product: any): { length: number, width: number, height: number } | null {
  const n = (v: any) => { const x = Number(v); return v != null && v !== '' && Number.isFinite(x) && x > 0 ? x : null }
  const length = n(product?.max_length), width = n(product?.max_width), height = n(product?.max_height)
  return length && width && height ? { length, width, height } : null
}
