import { PageHeader } from './ui'
import { useEffect, useState } from 'react'
import { Link as RouterLink, useNavigate, useParams } from 'react-router'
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
import StockActionDialog, { type StockAction } from './StockActionDialog'
import { CATEGORY_LABELS, formatPrice, type ProductDetail, type ProductPayload } from './products'

type Notice = {
  status: 'success' | 'info' | 'error'
  text: string
}

type DeleteProductResponse = (ProductDetail & { detail?: string }) | undefined

export default function ProductDetailPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { id } = useParams()
  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [actionBusy, setActionBusy] = useState(false)
  const [stockAction, setStockAction] = useState<StockAction | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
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
    setNotice({ status: 'success', text: 'Product bijgewerkt.' })
  }

  async function handleToggleActive() {
    if (!id || !product) return
    setActionBusy(true)
    setNotice(null)
    try {
      const updated = await api<ProductDetail>(`/products/${id}/`, {
        method: 'PATCH',
        body: { is_active: !product.is_active },
      })
      setResult({ id, product: updated, error: '' })
      setConfirmDelete(false)
      setNotice({
        status: 'success',
        text: updated.is_active ? 'Product geactiveerd.' : 'Product gedeactiveerd.',
      })
    } catch (err: unknown) {
      setNotice({
        status: 'error',
        text: err instanceof Error ? err.message : 'Status wijzigen mislukt.',
      })
    } finally {
      setActionBusy(false)
    }
  }

  async function handleDelete() {
    if (!id) return
    setActionBusy(true)
    setNotice(null)
    try {
      const response = await api<DeleteProductResponse>(`/products/${id}/`, {
        method: 'DELETE',
      })
      if (!response) {
        navigate('/products', { replace: true })
        return
      }
      const { detail, ...updatedProduct } = response
      setResult({ id, product: updatedProduct, error: '' })
      setConfirmDelete(false)
      setNotice({
        status: 'info',
        text: detail ?? 'Product heeft voorraad of historie en is daarom gedeactiveerd.',
      })
    } catch (err: unknown) {
      setNotice({
        status: 'error',
        text: err instanceof Error ? err.message : 'Verwijderen mislukt.',
      })
    } finally {
      setActionBusy(false)
    }
  }

  function openStockAction(action: StockAction) {
    setNotice(null)
    setStockAction(action)
  }

  async function handleStockDone(message: string) {
    if (!id) return
    setStockAction(null)
    try {
      const updated = await api<ProductDetail>(`/products/${id}/`)
      setResult({ id, product: updated, error: '' })
      setNotice({ status: 'success', text: message })
    } catch {
      setNotice({ status: 'info', text: `${message} Ververs de pagina voor de nieuwe aantallen.` })
    }
  }

  return (
    <Stack gap="6">
      <Link asChild color="brand.fg" fontSize="sm" alignSelf="flex-start">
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
            <PageHeader
              title={product.name}
              badge={
                <Badge colorPalette={product.is_active ? 'green' : 'gray'}>
                  {product.is_active ? 'Actief' : 'Inactief'}
                </Badge>
              }
            />
            {isAdmin && !editing && (
              <Flex gap="2" wrap="wrap">
                <Button
                  variant="outline"
                  disabled={actionBusy}
                  onClick={() => {
                    setNotice(null)
                    setConfirmDelete(false)
                    setEditing(true)
                  }}
                >
                  Bewerken
                </Button>
                <Button
                  variant="outline"
                  loading={actionBusy && !confirmDelete}
                  disabled={actionBusy}
                  onClick={handleToggleActive}
                >
                  {product.is_active ? 'Deactiveren' : 'Activeren'}
                </Button>
                <Button
                  variant="outline"
                  colorPalette="red"
                  disabled={actionBusy}
                  onClick={() => {
                    setNotice(null)
                    setConfirmDelete(true)
                  }}
                >
                  Verwijderen
                </Button>
              </Flex>
            )}
          </Flex>

          {notice && (
            <Alert.Root status={notice.status}>
              <Alert.Indicator />
              <Alert.Title>{notice.text}</Alert.Title>
            </Alert.Root>
          )}

          {isAdmin && confirmDelete && !editing && (
            <Card.Root borderColor="red.300" borderWidth="1px">
              <Card.Body>
                <Stack gap="4">
                  <Text>
                    Weet je zeker dat je <strong>{product.name}</strong> ({product.sku}) wilt
                    verwijderen? Producten met voorraad of historie worden automatisch gedeactiveerd
                    zodat oude gegevens bewaard blijven.
                  </Text>
                  <Flex gap="3" justify="flex-end">
                    <Button
                      variant="outline"
                      disabled={actionBusy}
                      onClick={() => setConfirmDelete(false)}
                    >
                      Annuleren
                    </Button>
                    <Button colorPalette="red" loading={actionBusy} onClick={handleDelete}>
                      Ja, verwijderen
                    </Button>
                  </Flex>
                </Stack>
              </Card.Body>
            </Card.Root>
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
              <Flex align="center" justify="space-between" gap="3" wrap="wrap">
                <Heading size="md">Voorraad per magazijnvak</Heading>
                {isAdmin && (
                  <Button size="sm" onClick={() => openStockAction({ type: 'receive' })}>
                    Voorraad ontvangen
                  </Button>
                )}
              </Flex>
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
                        {isAdmin && <Table.ColumnHeader textAlign="end">Acties</Table.ColumnHeader>}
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
                          {isAdmin && (
                            <Table.Cell>
                              <Flex gap="2" justify="flex-end">
                                <Button
                                  size="xs"
                                  variant="outline"
                                  aria-label={`Verplaatsen uit ${row.location_code}`}
                                  disabled={row.available === 0}
                                  onClick={() => openStockAction({ type: 'transfer', row })}
                                >
                                  Verplaatsen
                                </Button>
                                <Button
                                  size="xs"
                                  variant="outline"
                                  colorPalette="red"
                                  aria-label={`Afboeken uit ${row.location_code}`}
                                  disabled={row.available === 0}
                                  onClick={() => openStockAction({ type: 'write-off', row })}
                                >
                                  Afboeken
                                </Button>
                              </Flex>
                            </Table.Cell>
                          )}
                        </Table.Row>
                      ))}
                    </Table.Body>
                  </Table.Root>
                </Table.ScrollArea>
              )}
            </Card.Body>
          </Card.Root>

          {isAdmin && stockAction && (
            <StockActionDialog
              product={product}
              action={stockAction}
              onDone={handleStockDone}
              onClose={() => setStockAction(null)}
            />
          )}
        </>
      )}
    </Stack>
  )
}
