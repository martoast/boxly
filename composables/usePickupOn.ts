/** The guided pickup (components/pickup) is on for this person: the setting is on, and it is San Diego's (its packages come from the PO box). */
export const usePickupOn = () => useRuntimeConfig().public.pickupFlow === true && useState<any>('user').value?.warehouse_location !== 'tijuana'

/** Where a warehouse employee lands. */
export const useWarehouseHome = () => (usePickupOn() ? '/app/employee/pickup' : '/app/employee/label-scans')
