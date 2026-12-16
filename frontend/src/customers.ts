export type CustomerType = 'consumer' | 'business'

export type Customer = {
  id: number
  type: CustomerType
  name: string
  email: string
  phone: string
  address: string
  // Alleen aanwezig voor admins (US-11)
  credit_limit?: string
}

export const CUSTOMER_TYPE_LABELS: Record<CustomerType, string> = {
  consumer: 'Consument',
  business: 'Zakelijk',
}
