// Which store browser the chat shows (ShoppingAssistant's liveShown). THE REMOUNT LOOP (2026-11-30, /live-shopping/sessions/1928
// and /ticket every few seconds on the API that kept restarting): every cart poll (8 s) returns a NEW live_sessions[0] object,
// and the chat's watch put a browser that had already ENDED back on screen; its card and panel then re-read the session and
// minted a new ticket, found it over, and handed back — again at the next poll. A browser this page saw end is never shown again.

/** Show `s` now? Only a different browser than the one on screen, and never one this page already saw end. */
export function shouldShowLive(s: { id: any } | null | undefined, shownId: any, ended: Set<any>): boolean {
  return !!s && s.id != null && s.id !== shownId && !ended.has(s.id)
}
/** The next browser after `endedId` ends: the first candidate that is neither it nor one already over. */
export function nextLive<T extends { id: any }>(candidates: Array<T | null | undefined>, endedId: any, ended: Set<any>): T | null {
  return (candidates.find((s) => !!s && s.id !== endedId && !ended.has(s.id)) as T | undefined) || null
}
