import { useEffect, useState } from 'react'
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router'
import {
  Alert,
  Badge,
  Button,
  Card,
  Center,
  Field,
  Flex,
  Input,
  Link,
  NativeSelect,
  Spinner,
  Stack,
  Table,
  Text,
} from '@chakra-ui/react'
import { api } from './api'
import { Boxes, CircleCheck, PackageX, Plus, Warehouse } from 'lucide-react'
import { PageHeader, StatRow, StatTile } from './ui'
import { useFetch } from './useFetch'
import { useAuth } from './auth'
import ProductForm from './ProductForm'
import {
  CATEGORIES,
  CATEGORY_LABELS,
  type ProductDetail,
  type ProductListItem,
  type ProductPayload,
} from './products'

export default function ProductsPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const search = searchParams.get('search') ?? ''
  const category = searchParams.get('category') ?? ''
  const active = searchParams.get('active') ?? ''

  const [showCreateForm, setShowCreateForm] = useState(false)
  const [result, setResult] = useState<{
    query: string
    products: ProductListItem[]
    error: string
  } | null>(null)

  const query = new URLSearchParams()
  if (search.trim()) query.set('search', search.trim())
  if (category) query.set('category', category)
  if (active) query.set('active', active)
  const queryString = query.toString()

  function updateFilter(key: string, value: string) {
    const next = new URLSearchParams(searchParams)
    if (value) {
      next.set(key, value)
    } else {
      next.delete(key)
    }
    setSearchParams(next, { replace: true })
  }

  function clearFilters() {
    setSearchParams({}, { replace: true })
  }

  useEffect(() => {
    const controller = new AbortController()
    const suffix = queryString ? `?${queryString}` : ''

    api<ProductListItem[]>(`/products/${suffix}`, { signal: controller.signal })
      .then((products) => {
        setResult({ query: queryString, products, error: '' })
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setResult({
          query: queryString,
          products: [],
          error: err instanceof Error ? err.message : 'Kon producten niet laden.',
        })
      })

    return () => controller.abort()
  }, [queryString])

  const loading = result?.query !== queryString
  const products = loading ? [] : result.products
  const error = loading ? '' : result.error
  const hasFilters = Boolean(search || category || active)
  const isAdmin = user?.role === 'admin'
  // Kerncijfers over het hele assortiment, los van de filters.
  const all = useFetch<ProductListItem[]>('/products/')
  const soldOut = all?.filter((product) => product.is_active && product.available === 0).length ?? 0

  async function handleCreate(payload: ProductPayload) {
    const created = await api<ProductDetail>('/products/', {
      method: 'POST',
      body: payload,
    })
    navigate(`/products/${created.id}`)
  }

  return (
    <Stack gap="6">
      <PageHeader
        title="Producten"
        subtitle="Zoek op naam of SKU en bekijk de voorraad per vak."
        actions={
          isAdmin &&
          !showCreateForm && (
            <Button size="sm" onClick={() => setShowCreateForm(true)}>
              <Plus size={16} /> Nieuw product
            </Button>
          )
        }
      />

      {all && (
        <StatRow>
          <StatTile label="Producten" value={all.length} hint="In het assortiment" icon={Boxes} delay={1} />
          <StatTile label="Actief" value={all.filter((product) => product.is_active).length} hint="Te bestellen" icon={CircleCheck} delay={2} />
          <StatTile
            label="Uitverkocht"
            value={soldOut}
            hint="Actief, maar niets beschikbaar"
            icon={PackageX}
            tone={soldOut ? 'accent' : 'brand'}
            delay={3}
          />
          <StatTile
            label="Stuks beschikbaar"
            value={all.reduce((sum, product) => sum + product.available, 0)}
            hint="Over alle vakken"
            icon={Warehouse}
            delay={4}
          />
        </StatRow>
      )}

      {isAdmin && showCreateForm && (
        <ProductForm
          title="Nieuw product aanmaken"
          submitLabel="Product aanmaken"
          onSubmit={handleCreate}
          onCancel={() => setShowCreateForm(false)}
        />
      )}

      <Card.Root>
        <Card.Body>
          <Flex gap="4" direction={{ base: 'column', md: 'row' }} align={{ md: 'flex-end' }}>
            <Field.Root flex="2">
              <Field.Label>Zoeken</Field.Label>
              <Input
                placeholder="Zoek op productnaam of SKU..."
                value={search}
                onChange={(e) => updateFilter('search', e.target.value)}
              />
            </Field.Root>

            <Field.Root flex="1">
              <Field.Label>Categorie</Field.Label>
              <NativeSelect.Root>
                <NativeSelect.Field
                  value={category}
                  onChange={(e) => updateFilter('category', e.target.value)}
                >
                  <option value="">Alle categorieën</option>
                  {CATEGORIES.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </NativeSelect.Field>
                <NativeSelect.Indicator />
              </NativeSelect.Root>
            </Field.Root>

            <Field.Root flex="1">
              <Field.Label>Status</Field.Label>
              <NativeSelect.Root>
                <NativeSelect.Field
                  value={active}
                  onChange={(e) => updateFilter('active', e.target.value)}
                >
                  <option value="">Alle statussen</option>
                  <option value="true">Actief</option>
                  <option value="false">Inactief</option>
                </NativeSelect.Field>
                <NativeSelect.Indicator />
              </NativeSelect.Root>
            </Field.Root>

            {hasFilters && (
              <Button variant="outline" onClick={clearFilters}>
                Wis filters
              </Button>
            )}
          </Flex>
        </Card.Body>
      </Card.Root>

      {error && (
        <Alert.Root status="error">
          <Alert.Indicator />
          <Alert.Title>{error}</Alert.Title>
        </Alert.Root>
      )}

      <Card.Root>
        <Card.Body p="0">
          {loading ? (
            <Center py="12">
              <Spinner />
            </Center>
          ) : products.length === 0 ? (
            <Center py="12">
              <Text color="fg.muted">Geen producten gevonden.</Text>
            </Center>
          ) : (
            <Table.ScrollArea>
              <Table.Root interactive>
                <Table.Header>
                  <Table.Row>
                    <Table.ColumnHeader hideBelow="md">SKU</Table.ColumnHeader>
                    <Table.ColumnHeader ps={{ base: '6', md: undefined }}>Naam</Table.ColumnHeader>
                    <Table.ColumnHeader hideBelow="md">Categorie</Table.ColumnHeader>
                    <Table.ColumnHeader textAlign="end">Beschikbaar</Table.ColumnHeader>
                    <Table.ColumnHeader>Status</Table.ColumnHeader>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {products.map((product) => (
                    <Table.Row key={product.id}>
                      <Table.Cell fontFamily="mono" fontSize="sm" hideBelow="md">
                        {product.sku}
                      </Table.Cell>
                      <Table.Cell fontWeight="medium" whiteSpace="normal" ps={{ base: '6', md: undefined }}>
                        <Link asChild color="brand.fg">
                          <RouterLink to={`/products/${product.id}`}>{product.name}</RouterLink>
                        </Link>
                        {/* Op mobiel staat de SKU onder de naam in plaats van in een eigen kolom. */}
                        <Text hideFrom="md" fontFamily="mono" fontSize="xs" fontWeight="normal" color="fg.muted">
                          {product.sku}
                        </Text>
                      </Table.Cell>
                      <Table.Cell hideBelow="md">{CATEGORY_LABELS[product.category] ?? product.category}</Table.Cell>
                      <Table.Cell textAlign="end" fontWeight="medium">
                        {product.available}
                      </Table.Cell>
                      <Table.Cell>
                        <Badge colorPalette={product.is_active ? 'green' : 'gray'}>
                          {product.is_active ? 'Actief' : 'Inactief'}
                        </Badge>
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table.Root>
            </Table.ScrollArea>
          )}
        </Card.Body>
      </Card.Root>
    </Stack>
  )
}
