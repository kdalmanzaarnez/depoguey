import { useEffect, useState, type FormEvent } from 'react'
import { Link as RouterLink } from 'react-router'
import {
  Alert,
  Button,
  Card,
  Center,
  Field,
  Flex,
  Heading,
  IconButton,
  Input,
  Link,
  NativeSelect,
  Spinner,
  Stack,
  Text,
} from '@chakra-ui/react'
import { api } from './api'
import type { Customer } from './customers'
import type { ProductListItem } from './products'

type Line = { product: string; quantity: string }
type CreatedOrder = { id: number; order_number: string; customer_name: string }

const EMPTY_LINE: Line = { product: '', quantity: '1' }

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

  function updateLine(index: number, key: keyof Line, value: string) {
    setLines((current) => current.map((line, i) => (i === index ? { ...line, [key]: value } : line)))
    setSaveError('')
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setSaveError('')
    try {
      const order = await api<CreatedOrder>('/orders/', {
        method: 'POST',
        body: {
          customer: Number(customer),
          lines: lines.map((line) => ({ product: Number(line.product), quantity: Number(line.quantity) })),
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

  const chosen = new Set(lines.map((line) => line.product))

  return (
    <Stack gap="6">
      <Link asChild color="blue.600" fontSize="sm" alignSelf="flex-start">
        <RouterLink to="/orders">← Terug naar orders</RouterLink>
      </Link>
      <Heading size="xl">Nieuwe order</Heading>

      {created && (
        <Alert.Root status="success">
          <Alert.Indicator />
          <Alert.Title>
            Order{' '}
            <Link asChild color="blue.600">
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

              <Stack gap="3">
                <Text fontWeight="medium">Producten</Text>
                {lines.map((line, index) => (
                  <Flex key={index} gap="3" align="flex-end">
                    <Field.Root required flex="3">
                      <Field.Label srOnly>Product {index + 1}</Field.Label>
                      <NativeSelect.Root>
                        <NativeSelect.Field
                          value={line.product}
                          onChange={(e) => updateLine(index, 'product', e.target.value)}
                        >
                          <option value="">Kies een product</option>
                          {products.map((product) => (
                            <option
                              key={product.id}
                              value={product.id}
                              disabled={product.available === 0 || (chosen.has(String(product.id)) && line.product !== String(product.id))}
                            >
                              {product.sku} · {product.name} ({product.available} beschikbaar)
                            </option>
                          ))}
                        </NativeSelect.Field>
                        <NativeSelect.Indicator />
                      </NativeSelect.Root>
                    </Field.Root>
                    <Field.Root required flex="1">
                      <Field.Label srOnly>Aantal {index + 1}</Field.Label>
                      <Input
                        type="number"
                        min="1"
                        step="1"
                        value={line.quantity}
                        onChange={(e) => updateLine(index, 'quantity', e.target.value)}
                      />
                    </Field.Root>
                    <IconButton
                      aria-label={`Regel ${index + 1} verwijderen`}
                      variant="outline"
                      disabled={lines.length === 1}
                      onClick={() => setLines((current) => current.filter((_, i) => i !== index))}
                    >
                      ✕
                    </IconButton>
                  </Flex>
                ))}
                <Button
                  variant="outline"
                  alignSelf="flex-start"
                  onClick={() => setLines((current) => [...current, EMPTY_LINE])}
                >
                  Product toevoegen
                </Button>
              </Stack>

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
