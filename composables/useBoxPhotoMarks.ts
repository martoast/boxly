import { boxMark, markText, openHolds, readDay } from '~/utils/boxPhotos'

/** The small "Sin fotos" mark of the shipping screens: today's orders and the last days', in one read. No answer = no marks:
 * a mark never holds back the screen it is on. */
export const useBoxPhotoMarks = () => {
  const { $customFetch } = useNuxtApp()
  const { language } = useLanguage()
  const orders = ref(new Map<number, any>())
  const refresh = async () => {
    try {
      const d = readDay(await $customFetch('/admin/box-photos/day'))
      orders.value = new Map([...d.pending, ...d.orders].map((o) => [o.order_id, o]))
    } catch (e) { console.error(e) }
  }
  onMounted(refresh)
  const box = (orderId: number | string | undefined, boxId: number) => { const o = orders.value.get(Number(orderId)); return o ? boxMark(o, Number(boxId), language.value) : null }
  return { refresh, box, mark: (orderId: number | string | undefined) => { const o = orders.value.get(Number(orderId)); return o ? markText(o, language.value) : null },
    red: (orderId: number | string | undefined) => { const o = orders.value.get(Number(orderId)); return !!o && openHolds(o).length > 0 } }
}
