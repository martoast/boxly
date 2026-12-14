// A label photo's URL as the page should load it: on the cross-origin isolated scanner pages through /scan-photos (the same
// site, nuxt.config proxy), because the photo storage does not allow other sites to embed its files; anywhere else, as it is.
const SPACES = 'https://envioscomercialestj.sfo3.digitaloceanspaces.com/label-scans/'

export function scanPhotoSrc(url?: string | null): string | undefined {
  if (!url) return undefined
  return globalThis.crossOriginIsolated && url.startsWith(SPACES) ? '/scan-photos/' + url.slice(SPACES.length) : url
}
