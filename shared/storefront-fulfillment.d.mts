import type {MapPoint} from './navigation-destinations.mjs'
export interface ConfirmedLocation {point:MapPoint;instructions:string}
export type OrderFulfillmentMethod = 'pickup' | 'shipping' | 'delivery'
export type FulfillmentSettings = Record<OrderFulfillmentMethod | 'onsite', boolean>
export interface FulfillmentSite {
  settings?: { fulfillment?: Partial<FulfillmentSettings> }
  paymentRules?: { productPayment?: string }
  business?: { name?: string; address?: string; locations?: Array<{ id?: string; name?: string; address?: string; active?: boolean }> }
}
export interface DeliveryAddress {
  street: string
  unit: string
  urbanization: string
  municipality: string
  postalCode: string
  country: 'PR'
}
export interface OrderFulfillment {
  method: OrderFulfillmentMethod
  status: 'received' | 'preparing' | 'ready' | 'shipped' | 'out_for_delivery' | 'completed'
  locationId: string
  locationName: string
  address?: string
  location?: ConfirmedLocation
  destination?: DeliveryAddress
  trackingUrl?: string
}
export interface OnsiteFulfillment {
  method: 'onsite'
  status: 'scheduled'
  location?: ConfirmedLocation
  destination: DeliveryAddress
}
export function storefrontFulfillmentSettings(site: FulfillmentSite): FulfillmentSettings
export function normalizeFulfillmentSettings(site: FulfillmentSite, incoming?: unknown): FulfillmentSettings
export function availableOrderMethods(site: FulfillmentSite, options?: { productsOnly?: boolean }): OrderFulfillmentMethod[]
export function normalizeDeliveryAddress(value: unknown): DeliveryAddress
export function normalizeConfirmedLocation(value:unknown):ConfirmedLocation|undefined
export function resolveStorefrontFulfillment(site: FulfillmentSite, options?: { kind?: string; kiosk?: boolean; requested?: { method?: string; address?: unknown; location?:unknown }; locationId?: string; productsOnly?: boolean }): OrderFulfillment | OnsiteFulfillment | undefined
export function normalizeTrackingUrl(value: unknown): string
export function updateStorefrontFulfillment<T extends { fulfillment?: OrderFulfillment | OnsiteFulfillment }>(record: T, next: string, trackingUrl?: string): T & { fulfillment: OrderFulfillment; updatedAt: string }
export function publicStorefrontFulfillment(record: { fulfillment?: OrderFulfillment | OnsiteFulfillment; queueNumber?: unknown; kitchenStatus?: string }): { method: OrderFulfillmentMethod; status: string; locationName?: string; address?: string; trackingUrl?: string } | undefined
