import { pickupOn } from '~/utils/pickupVisit'

/** The guided pickup (components/pickup) is on for this person: the setting is on, and it is San Diego's (its packages come from the PO box). */
export const usePickupOn = () => pickupOn(useRuntimeConfig().public.pickupFlow, useState<any>('user').value)

/** Where a warehouse employee lands. */
export const useWarehouseHome = () => (usePickupOn() ? '/app/employee/pickup' : '/app/employee/label-scans')
