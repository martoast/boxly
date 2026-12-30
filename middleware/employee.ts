import { HOME, SAN_DIEGO } from '~/utils/warehouseHome'

// Gates Mau's warehouse-employee routes. Shopping employees and admins
// don't belong here — they have their own namespaces.
export default defineNuxtRouteMiddleware(async (to) => {
  const userState = useState<any>('user')

  if (!userState.value) {
    return navigateTo('/login')
  }

  const { role, team } = userState.value
  if (role !== 'employee' || team !== 'warehouse') {
    return navigateTo('/login')
  }

  // The warehouse employee's app is a few sections — dashboard (label scans), customer map,
  // drop-offs (Alex, 2026-10-08), box photos, and in San Diego the PO box check; anything else (the old Packages page, old bookmarks) lands on
  // the dashboard — or on the guided pickup when it is on. Who oversees both warehouses has his own home, and San Diego from it.
  if (![...(useSeesAll() ? [HOME, SAN_DIEGO] : []), ...(usePickupOn() ? ['/app/employee/pickup'] : []), '/app/employee/label-scans', '/app/employee/map', '/app/employee/drop-off-receipts', '/app/employee/box-photos', ...(userState.value.warehouse_location === 'tijuana' ? [] : ['/app/employee/mailbox-check'])].some((p) => to.path.startsWith(p))) {
    return navigateTo(useWarehouseHome())
  }
})

