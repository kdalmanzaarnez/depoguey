import { useEffect, useState } from 'react'
import { Link as RouterLink, useParams } from 'react-router'
import {
  Alert,
  Badge,
  Button,
  Card,
  Center,
  Flex,
  Heading,
  Link,
  SimpleGrid,
  Spinner,
  Stack,
  Table,
  Text,
} from '@chakra-ui/react'
import { ApiError, api } from './api'
import { useAuth } from './auth'
import ProductForm from './ProductForm'
import { CATEGORY_LABELS, formatPrice, type ProductDetail, type ProductPayload } from './products'

export default function ProductDetailPage() {
  const { user } = useAuth()
  const { id } = useParams()
  const [editing, setEditing] = useState(false)
  const [notice, setNotice] = useState('')
  const [result, setResult] = useState<{
    id: string
    product: ProductDetail | null
    error: string
  } | null>(null)

  useEffect(() => {
    if (!id) return

    const controller = new AbortController()

    api<ProductDetail>(`/products/${id}/`, { signal: controller.signal })
      .then((product) => {
        setResult({ id, product, error: '' })
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        const message =
          err instanceof ApiError && err.status === 404
            ? 'Product niet gevonden.'
            : err instanceof Error
              ? err.message
              : 'Kon productgegevens niet laden.'
        setResult({ id, product: null, error: message })
      })

    return () => controller.abort()
  }, [id])

  const current = id && result?.id === id ? result : null
  const loading = Boolean(id) && current === null
  const product = current?.product ?? null
  const error = !id ? 'Geen geldig product-ID.' : (current?.error ?? '')
  const isAdmin = user?.role === 'admin'

  async function handleUpdate(payload: ProductPayload) {
    if (!id) return
    const updated = await api<ProductDetail>(`/products/${id}/`, {
      method: 'PATCH',
      body: payload,
    })
    setResult({ id, product: updated, error: '' })
    setEditing(false)
    setNotice('Product bijgewerkt.')
  }

  return (
    <Stack gap="6">
      <Link asChild color="blue.600" fontSize="sm" alignSelf="flex-start">
        <RouterLink to="/products">← Terug naar producten</RouterLink>
      </Link>

      {loading ? (
        <Center py="12">
          <Spinner />
        </Center>
      ) : error || !product ? (
        <Alert.Root status="error">
          <Alert.Indicator />
          <Alert.Title>{error || 'Product niet gevonden.'}</Alert.Title>
        </Alert.Root>
      ) : (
        <>
          <Flex align="center" justify="space-between" gap="3" wrap="wrap">
            <Flex align="center" gap="3" wrap="wrap">
              <Heading size="xl">{product.name}</Heading>
              <Badge colorPalette={product.is_active ? 'green' : 'gray'}>
                {product.is_active ? 'Actief' : 'Inactief'}
              </Badge>
            </Flex>
            {isAdmin && !editing && (
              <Button
                variant="outline"
                onClick={() => {
                  setNotice('')
                  setEditing(true)
                }}
              >
                Bewerken
              </Button>
            )}
          </Flex>

          {notice && (
            <Alert.Root status="success">
              <Alert.Indicator />
              <Alert.Title>{notice}</Alert.Title>
            </Alert.Root>
          )}

          {isAdmin && editing ? (
            <ProductForm
              title="Product bewerken"
              submitLabel="Wijzigingen opslaan"
              initial={product}
              onSubmit={handleUpdate}
              onCancel={() => setEditing(false)}
            />
          ) : (
            <Card.Root>
              <Card.Body>
                <SimpleGrid columns={{ base: 1, sm: 2, md: 5 }} gap="6">
                  <Stack gap="1">
                    <Text fontSize="xs" color="fg.muted" textTransform="uppercase">
                      SKU
                    </Text>
                    <Text fontFamily="mono" fontWeight="medium">
                      {product.sku}
                    </Text>
                  </Stack>

                  <Stack gap="1">
                    <Text fontSize="xs" color="fg.muted" textTransform="uppercase">
                      Categorie
                    </Text>
                    <Text fontWeight="medium">
                      {CATEGORY_LABELS[product.category] ?? product.category}
                    </Text>
                  </Stack>

                  <Stack gap="1">
                    <Text fontSize="xs" color="fg.muted" textTransform="uppercase">
                      Prijs
                    </Text>
                    <Text fontWeight="medium">{formatPrice(product.price)}</Text>
                  </Stack>

                  <Stack gap="1">
                    <Text fontSize="xs" color="fg.muted" textTransform="uppercase">
                      Totaal beschikbaar
                    </Text>
                    <Text fontWeight="medium">{product.available} stuks</Text>
                  </Stack>

                  <Stack gap="1">
                    <Text fontSize="xs" color="fg.muted" textTransform="uppercase">
                      Minimumvoorraad
                    </Text>
                    <Text fontWeight="medium">{product.min_stock} stuks</Text>
                  </Stack>
                </SimpleGrid>

                <Stack gap="4" mt="6">
                  <Stack gap="1">
                    <Text fontSize="xs" color="fg.muted" textTransform="uppercase">
                      Compatibiliteit
                    </Text>
                    <Text>{product.compatibility || '–'}</Text>
                  </Stack>

                  <Stack gap="1">
                    <Text fontSize="xs" color="fg.muted" textTransform="uppercase">
                      Omschrijving
                    </Text>
                    <Text color={product.description ? undefined : 'fg.muted'}>
                      {product.description || 'Geen omschrijving.'}
                    </Text>
                  </Stack>
                </Stack>
              </Card.Body>
            </Card.Root>
          )}

          <Card.Root>
            <Card.Header>
              <Heading size="md">Voorraad per magazijnvak</Heading>
            </Card.Header>
            <Card.Body p="0">
              {product.stock.length === 0 ? (
                <Center py="8">
                  <Text color="fg.muted">Geen voorraad op magazijnvakken.</Text>
                </Center>
              ) : (
                <Table.ScrollArea>
                  <Table.Root>
                    <Table.Header>
                      <Table.Row>
                        <Table.ColumnHeader>Vak</Table.ColumnHeader>
                        <Table.ColumnHeader textAlign="end">Fysiek</Table.ColumnHeader>
                        <Table.ColumnHeader textAlign="end">Gereserveerd</Table.ColumnHeader>
                        <Table.ColumnHeader textAlign="end">Beschikbaar</Table.ColumnHeader>
                      </Table.Row>
                    </Table.Header>
                    <Table.Body>
                      {product.stock.map((row) => (
                        <Table.Row key={row.location_code}>
                          <Table.Cell fontFamily="mono" fontWeight="medium">
                            {row.location_code}
                          </Table.Cell>
                          <Table.Cell textAlign="end">{row.on_hand}</Table.Cell>
                          <Table.Cell textAlign="end">{row.reserved}</Table.Cell>
                          <Table.Cell textAlign="end" fontWeight="semibold">
                            {row.available}
                          </Table.Cell>
                        </Table.Row>
                      ))}
                    </Table.Body>
                  </Table.Root>
                </Table.ScrollArea>
              )}
            </Card.Body>
          </Card.Root>
        </>
      )}
    </Stack>
  )
}
