// Box photos an earlier visit left on this phone (no signal, page closed) go up from ANY staff screen, not only the one that took them.
export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.hook('app:mounted', () => nuxtApp.runWithContext(() => {
    const user = useState<any>('user').value
    if (user?.role === 'admin' || (user?.role === 'employee' && user.team === 'warehouse')) useBoxPhotoQueue().resume()
  }))
})
