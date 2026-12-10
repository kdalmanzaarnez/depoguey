export type ProductCategory = 'headset' | 'controller' | 'keyboard' | 'mouse' | 'other'

export type ProductListItem = {
  id: number
  sku: string
  name: string
  category: ProductCategory
  is_active: boolean
  available: number
}

export type StockRow = {
  location_code: string
  on_hand: number
  reserved: number
  available: number
}

export type ProductDetail = ProductListItem & {
  description: string
  compatibility: string
  price: string
  min_stock: number
  stock: StockRow[]
}

export type ProductPayload = {
  sku: string
  name: string
  category: ProductCategory
  description: string
  compatibility: string
  price: string
  min_stock: number
}

export const CATEGORY_LABELS: Record<ProductCategory, string> = {
  headset: 'Headset',
  controller: 'Controller',
  keyboard: 'Toetsenbord',
  mouse: 'Muis',
  other: 'Overig',
}

export const CATEGORIES: { value: ProductCategory; label: string }[] = [
  { value: 'headset', label: CATEGORY_LABELS.headset },
  { value: 'controller', label: CATEGORY_LABELS.controller },
  { value: 'keyboard', label: CATEGORY_LABELS.keyboard },
  { value: 'mouse', label: CATEGORY_LABELS.mouse },
  { value: 'other', label: CATEGORY_LABELS.other },
]

const euroFormat = new Intl.NumberFormat('nl-NL', {
  style: 'currency',
  currency: 'EUR',
})

export function formatPrice(price: string): string {
  const value = Number(price)
  return Number.isNaN(value) ? price : euroFormat.format(value)
}
