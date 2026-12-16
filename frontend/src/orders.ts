export type OrderStatus = 'new' | 'processing' | 'shipped' | 'cancelled'

export type OrderListItem = {
  id: number
  order_number: string
  customer: number
  customer_name: string
  status: OrderStatus
  created_at: string
}

export type OrderLine = {
  product: number
  product_sku: string
  product_name: string
  quantity: number
  unit_price: string
}

export type OrderDetail = OrderListItem & { lines: OrderLine[] }

export const ORDER_STATUSES: { value: OrderStatus; label: string; color: string }[] = [
  { value: 'new', label: 'Nieuw', color: 'blue' },
  { value: 'processing', label: 'In verwerking', color: 'orange' },
  { value: 'shipped', label: 'Verzonden', color: 'green' },
  { value: 'cancelled', label: 'Geannuleerd', color: 'gray' },
]

export function statusInfo(status: OrderStatus) {
  return ORDER_STATUSES.find((item) => item.value === status) ?? { value: status, label: status, color: 'gray' }
}

const dateFormat = new Intl.DateTimeFormat('nl-NL', { dateStyle: 'medium', timeStyle: 'short' })

export function formatDate(value: string): string {
  return dateFormat.format(new Date(value))
}

// Een orderregel in een formulier; waarden zijn tekst zolang de gebruiker typt.
export type Line = { product: string; quantity: string }

export const EMPTY_LINE: Line = { product: '', quantity: '1' }

export function linesToPayload(lines: Line[]) {
  return lines.map((line) => ({ product: Number(line.product), quantity: Number(line.quantity) }))
}
