import { useEffect, useState, type FormEvent } from 'react'
import { Link as RouterLink } from 'react-router'
import {
  Alert,
  Button,
  Card,
  Center,
  Field,
  Link,
  NativeSelect,
  Spinner,
  Stack,
} from '@chakra-ui/react'
import { api } from './api'
import { PageHeader } from './ui'
import type { Customer } from './customers'
import type { ProductListItem } from './products'
import OrderLinesEditor from './OrderLinesEditor'
import { EMPTY_LINE, linesToPayload, type Line } from './orders'

type CreatedOrder = { id: number; order_number: string; customer_name: string }

// US-07: een order met één of meer producten voor een klant invoeren.
export default function OrderFormPage() {
  const [customers, setCustomers] = useState<Customer[] | null>(null)
  const [products, setProducts] = useState<ProductListItem[] | null>(null)
  const [loadError, setLoadError] = useState('')

  const [customer, setCustomer] = useState('')
  const [lines, setLines] = useState<Line[]>([EMPTY_LINE])
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [created, setCreated] = useState<CreatedOrder | null>(null)

  function loadProducts(signal?: AbortSignal) {
    // Inactieve producten kunnen niet besteld worden.
    return api<ProductListItem[]>('/products/?active=true', { signal }).then(setProducts)
  }

  useEffect(() => {
    const controller = new AbortController()
    Promise.all([api<Customer[]>('/customers/', { signal: controller.signal }).then(setCustomers), loadProducts(controller.signal)])
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setLoadError(err instanceof Error ? err.message : 'Kon klanten of producten niet laden.')
      })
    return () => controller.abort()
  }, [])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setSaveError('')
    try {
      const order = await api<CreatedOrder>('/orders/', {
        method: 'POST',
        body: {
          customer: Number(customer),
          lines: linesToPayload(lines),
        },
      })
      setCreated(order)
      setCustomer('')
      setLines([EMPTY_LINE])
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Opslaan is mislukt.')
    } finally {
      setSaving(false)
      // Beschikbare aantallen zijn veranderd (of een ander was ons voor).
      loadProducts().catch(() => {})
    }
  }

  return (
    <Stack gap="6">
      <Link asChild color="brand.fg" fontSize="sm" alignSelf="flex-start">
        <RouterLink to="/orders">← Terug naar orders</RouterLink>
      </Link>
      <PageHeader title="Nieuwe order" subtitle="Kies een klant en voeg een of meer producten toe." />

      {created && (
        <Alert.Root status="success">
          <Alert.Indicator />
          <Alert.Title>
            Order{' '}
            <Link asChild color="brand.fg">
              <RouterLink to={`/orders/${created.id}`}>{created.order_number}</RouterLink>
            </Link>{' '}
            voor {created.customer_name} is opgeslagen. De voorraad is gereserveerd.
          </Alert.Title>
        </Alert.Root>
      )}

      {loadError ? (
        <Alert.Root status="error">
          <Alert.Indicator />
          <Alert.Title>{loadError}</Alert.Title>
        </Alert.Root>
      ) : !customers || !products ? (
        <Center py="12">
          <Spinner />
        </Center>
      ) : (
        <Card.Root as="form" onSubmit={handleSubmit}>
          <Card.Body>
            <Stack gap="5">
              <Field.Root required>
                <Field.Label>
                  Klant <Field.RequiredIndicator />
                </Field.Label>
                <NativeSelect.Root>
                  <NativeSelect.Field
                    value={customer}
                    onChange={(e) => {
                      setCustomer(e.target.value)
                      setCreated(null)
                    }}
                  >
                    <option value="">Kies een klant</option>
                    {customers.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </NativeSelect.Field>
                  <NativeSelect.Indicator />
                </NativeSelect.Root>
              </Field.Root>

              <OrderLinesEditor
                products={products}
                lines={lines}
                onChange={(next) => {
                  setLines(next)
                  setSaveError('')
                }}
              />

              {saveError && (
                <Alert.Root status="error">
                  <Alert.Indicator />
                  <Alert.Title>{saveError}</Alert.Title>
                </Alert.Root>
              )}

              <Button type="submit" loading={saving} alignSelf="flex-start">
                Order plaatsen
              </Button>
            </Stack>
          </Card.Body>
        </Card.Root>
      )}
    </Stack>
  )
}
