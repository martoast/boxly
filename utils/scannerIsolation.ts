// When moving between pages inside the app must be a full page load instead (plugins/scannerIsolation.client.ts): the label
// scanner pages are cross-origin isolated and the rest of the app is not, and isolation belongs to the document.
export const SCANNER = /^\/app\/(admin|employee)\/(label-scans|pickup)\/?$/

/**
 * true: load `toPath` fresh. Every crossing reloads — the old "once per page per session" guard let a second trip to the map
 * (or back into the scanner) go in-app with the wrong isolation (Alex 2026-12-17: "Mapa de clientes takes me to a broken page").
 * A reload loop is not possible (the first navigation of a load is never checked), but a host that drops the headers would
 * make every crossing a reload: `lastLoad` (the same crossing reloaded under 10 s ago) stops that.
 */
export function needsFullLoad(toPath: string, fromPath: string, isolated: boolean, lastLoad: { path: string, at: number } | null, now: number): boolean {
  if (toPath === fromPath) return false
  if (SCANNER.test(toPath) === isolated) return false
  return !(lastLoad && lastLoad.path === toPath && now - lastLoad.at < 10_000)
}
