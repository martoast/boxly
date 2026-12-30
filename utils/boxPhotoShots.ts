// THE CAMERA'S PHOTOS WHILE THEY ARE GETTING READY (2026-12-29). Making the JPEG takes a moment, and the person already goes on to the
// next box: a photo belongs to the box that was on screen AT THE TAP, never to the one on screen when it is ready.

export type Target = { order_id: number, order_number: string, customer: string, box_number: number | null, box_label: string | null, box_ref: string | null }
export const MAX_PREPARING = 4 // full-size frames held in memory at once

/** One after another, in the order they were taken. `keep` gets the target given to add(), whatever changed since. */
export function shotLine<R>({ keep, onChange = () => {} }: { keep: (to: Target, ready: R) => Promise<unknown>, onChange?: (preparing: number) => void }) {
  let preparing = 0
  let last: Promise<unknown> = Promise.resolve()
  return {
    add(to: Target, make: () => Promise<R>): Promise<unknown> {
      const at = { ...to }
      onChange(++preparing)
      const mine = last.then(make).then((ready) => keep(at, ready))
      last = mine.catch(() => {}).then(() => { onChange(--preparing) })
      return mine
    },
    /** Resolves when nothing is being prepared. */
    async idle() { while (preparing) await last },
  }
}
