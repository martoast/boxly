import { pickupOn } from '~/utils/pickupVisit'
import { HOME, seesAll } from '~/utils/warehouseHome'

/** The guided pickup (components/pickup) is on for this person: the setting is on, and it is San Diego's (its packages come from the PO box). */
export const usePickupOn = () => pickupOn(useRuntimeConfig().public.pickupFlow, useState<any>('user').value)

/** He oversees both warehouses: his own home, and San Diego from there. */
export const useSeesAll = () => seesAll(useState<any>('user').value)

/** Where a warehouse employee lands. */
export const useWarehouseHome = () => (useSeesAll() ? HOME : usePickupOn() ? '/app/employee/pickup' : '/app/employee/label-scans')
