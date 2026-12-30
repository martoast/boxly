/** The warehouse operator's sections, in order — shared by the employee layout and the
 * full-screen map page (which has no layout chrome, so it draws the same tabs over the map).
 * San Diego also has the PO box check (its packages come from the PO box; Tijuana's do not). */
export const useOperatorTabs = () => [
  ...(usePickupOn() ? [{ route: '/app/employee/pickup', label: 'Pickup' }] : []),
  { route: '/app/employee/label-scans', label: 'Dashboard' },
  ...(useState<any>('user').value?.warehouse_location === 'tijuana' ? [] : [{ route: '/app/employee/mailbox-check', label: 'PO box' }]),
  { route: '/app/employee/box-photos', label: 'Box photos' },
  { route: '/app/employee/map', label: 'Map' },
  { route: '/app/employee/drop-off-receipts', label: 'Drop-offs' },
]
