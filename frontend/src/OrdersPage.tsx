import { useEffect, useState } from 'react'
import { Link as RouterLink, useSearchParams } from 'react-router'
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
import { Ban, Clock, PackageCheck, Plus, Sparkles } from 'lucide-react'
import { PageHeader, StatRow, StatTile } from './ui'
import { useFetch } from './useFetch'
import { ORDER_STATUSES, formatDate, statusInfo, type OrderListItem, type OrderStatus } from './orders'

// US-06: orders zoeken op klant of ordernummer en filteren op status.
export default function OrdersPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const search = searchParams.get('search') ?? ''
  const status = searchParams.get('status') ?? ''

  const [result, setResult] = useState<{ query: string; orders: OrderListItem[]; error: string } | null>(null)

  const query = new URLSearchParams()
  if (search.trim()) query.set('search', search.trim())
  if (status) query.set('status', status)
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

  useEffect(() => {
    const controller = new AbortController()
    api<OrderListItem[]>(`/orders/${queryString ? `?${queryString}` : ''}`, { signal: controller.signal })
      .then((orders) => setResult({ query: queryString, orders, error: '' }))
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setResult({
          query: queryString,
          orders: [],
          error: err instanceof Error ? err.message : 'Kon orders niet laden.',
        })
      })
    return () => controller.abort()
  }, [queryString])

  // Aantallen per status over alle orders; een klik op een tegel zet het statusfilter aan of uit.
  const counts = useFetch<{ status_counts: { status: OrderStatus; count: number }[] }>('/dashboard/')
  const STATUS_TILES = [
    { status: 'new', label: 'Nieuw', hint: 'Wachten op verwerking', icon: Sparkles },
    { status: 'processing', label: 'In verwerking', hint: 'Nog niet verzonden', icon: Clock },
    { status: 'shipped', label: 'Verzonden', hint: 'Afgerond', icon: PackageCheck },
    { status: 'cancelled', label: 'Geannuleerd', hint: 'Voorraad vrijgegeven', icon: Ban },
  ] as const

  const loading = result?.query !== queryString
  const orders = loading ? [] : result.orders
  const error = loading ? '' : result.error

  return (
    <Stack gap="6">
      <PageHeader
        title="Orders"
        subtitle="Zoek op klant of ordernummer en filter op status."
        actions={
          <Button asChild size="sm">
            <RouterLink to="/orders/new">
              <Plus size={16} /> Nieuwe order
            </RouterLink>
          </Button>
        }
      />

      {counts && (
        <StatRow>
          {STATUS_TILES.map((tile, index) => (
            <StatTile
              key={tile.status}
              label={tile.label}
              value={counts.status_counts.find((row) => row.status === tile.status)?.count ?? 0}
              hint={status === tile.status ? 'Filter actief · klik om te wissen' : tile.hint}
              icon={tile.icon}
              delay={index + 1}
              active={status === tile.status}
              onClick={() => updateFilter('status', status === tile.status ? '' : tile.status)}
            />
          ))}
        </StatRow>
      )}

      <Card.Root>
        <Card.Body>
          <Flex gap="4" direction={{ base: 'column', md: 'row' }} align={{ md: 'flex-end' }}>
            <Field.Root flex="2">
              <Field.Label>Zoeken</Field.Label>
              <Input
                placeholder="Zoek op klantnaam of ordernummer..."
                value={search}
                onChange={(e) => updateFilter('search', e.target.value)}
              />
            </Field.Root>
            <Field.Root flex="1">
              <Field.Label>Status</Field.Label>
              <NativeSelect.Root>
                <NativeSelect.Field value={status} onChange={(e) => updateFilter('status', e.target.value)}>
                  <option value="">Alle statussen</option>
                  {ORDER_STATUSES.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </NativeSelect.Field>
                <NativeSelect.Indicator />
              </NativeSelect.Root>
            </Field.Root>
            {(search || status) && (
              <Button variant="outline" onClick={() => setSearchParams({}, { replace: true })}>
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
          ) : orders.length === 0 ? (
            <Center py="12">
              <Text color="fg.muted">Geen orders gevonden.</Text>
            </Center>
          ) : (
            <Table.ScrollArea>
              <Table.Root interactive>
                <Table.Header>
                  <Table.Row>
                    <Table.ColumnHeader>Ordernummer</Table.ColumnHeader>
                    <Table.ColumnHeader>Klant</Table.ColumnHeader>
                    <Table.ColumnHeader hideBelow="md">Datum</Table.ColumnHeader>
                    <Table.ColumnHeader>Status</Table.ColumnHeader>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {orders.map((order) => {
                    const info = statusInfo(order.status)
                    return (
                      <Table.Row key={order.id}>
                        <Table.Cell fontFamily="mono" fontWeight="medium">
                          <Link asChild color="brand.fg">
                            <RouterLink to={`/orders/${order.id}`}>{order.order_number}</RouterLink>
                          </Link>
                        </Table.Cell>
                        <Table.Cell whiteSpace="normal">{order.customer_name}</Table.Cell>
                        <Table.Cell hideBelow="md">{formatDate(order.created_at)}</Table.Cell>
                        <Table.Cell>
                          <Badge colorPalette={info.color}>{info.label}</Badge>
                        </Table.Cell>
                      </Table.Row>
                    )
                  })}
                </Table.Body>
              </Table.Root>
            </Table.ScrollArea>
          )}
        </Card.Body>
      </Card.Root>
    </Stack>
  )
}
