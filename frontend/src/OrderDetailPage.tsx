import { PageHeader } from './ui'
import { useEffect, useState } from 'react'
import { Link as RouterLink, useParams } from 'react-router'
import {
  Alert,
  Badge,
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
import OrderAdminPanel from './OrderAdminPanel'
import { ORDER_STATUSES, formatDate, statusInfo, type OrderDetail } from './orders'
import { formatPrice } from './products'

// Voortgang Nieuw → In verwerking → Verzonden; Geannuleerd staat los.
const PROGRESS = ORDER_STATUSES.filter((item) => item.value !== 'cancelled')

function Progress({ status }: { status: OrderDetail['status'] }) {
  if (status === 'cancelled') {
    return <Badge colorPalette="gray">Geannuleerd</Badge>
  }
  const current = PROGRESS.findIndex((item) => item.value === status)
  return (
    <Flex gap="2" align="center" wrap="wrap" aria-label={`Voortgang: ${statusInfo(status).label}`}>
      {PROGRESS.map((item, index) => (
        <Flex key={item.value} gap="2" align="center">
          {index > 0 && <Text color="fg.muted">→</Text>}
          <Badge colorPalette={index <= current ? item.color : 'gray'} variant={index === current ? 'solid' : 'subtle'}>
            {item.label}
          </Badge>
        </Flex>
      ))}
    </Flex>
  )
}

// US-06: de orderpagina toont de producten, aantallen en voortgang.
export default function OrderDetailPage() {
  const { id = '' } = useParams()
  const isAdmin = useAuth().user?.role === 'admin'
  const [result, setResult] = useState<{ id: string; order: OrderDetail | null; error: string } | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    api<OrderDetail>(`/orders/${id}/`, { signal: controller.signal })
      .then((order) => setResult({ id, order, error: '' }))
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        const message =
          err instanceof ApiError && err.status === 404
            ? 'Order niet gevonden.'
            : err instanceof Error
              ? err.message
              : 'Kon order niet laden.'
        setResult({ id, order: null, error: message })
      })
    return () => controller.abort()
  }, [id])

  const current = result?.id === id ? result : null
  const order = current?.order ?? null
  const total = order?.lines.reduce((sum, line) => sum + Number(line.unit_price) * line.quantity, 0) ?? 0

  return (
    <Stack gap="6">
      <Link asChild color="brand.fg" fontSize="sm" alignSelf="flex-start">
        <RouterLink to="/orders">← Terug naar orders</RouterLink>
      </Link>

      {!current ? (
        <Center py="12">
          <Spinner />
        </Center>
      ) : !order ? (
        <Alert.Root status="error">
          <Alert.Indicator />
          <Alert.Title>{current.error || 'Order niet gevonden.'}</Alert.Title>
        </Alert.Root>
      ) : (
        <>
          <PageHeader title={`Order ${order.order_number}`} />

          <Card.Root>
            <Card.Body>
              <SimpleGrid columns={{ base: 1, md: 3 }} gap="6">
                <Stack gap="1">
                  <Text fontSize="xs" color="fg.muted" textTransform="uppercase">
                    Klant
                  </Text>
                  <Link asChild color="brand.fg" fontWeight="medium">
                    <RouterLink to={`/customers/${order.customer}`}>{order.customer_name}</RouterLink>
                  </Link>
                </Stack>
                <Stack gap="1">
                  <Text fontSize="xs" color="fg.muted" textTransform="uppercase">
                    Geplaatst
                  </Text>
                  <Text fontWeight="medium">{formatDate(order.created_at)}</Text>
                </Stack>
                <Stack gap="1">
                  <Text fontSize="xs" color="fg.muted" textTransform="uppercase">
                    Voortgang
                  </Text>
                  <Progress status={order.status} />
                </Stack>
              </SimpleGrid>
            </Card.Body>
          </Card.Root>

          {isAdmin && <OrderAdminPanel order={order} onChange={(updated) => setResult({ id, order: updated, error: '' })} />}

          <Card.Root>
            <Card.Header>
              <Heading size="md">Producten</Heading>
            </Card.Header>
            <Card.Body p="0">
              <Table.ScrollArea>
                <Table.Root>
                  <Table.Header>
                    <Table.Row>
                      <Table.ColumnHeader hideBelow="md">SKU</Table.ColumnHeader>
                      <Table.ColumnHeader ps={{ base: '6', md: undefined }}>Product</Table.ColumnHeader>
                      <Table.ColumnHeader textAlign="end">Aantal</Table.ColumnHeader>
                      <Table.ColumnHeader textAlign="end" hideBelow="md">
                        Prijs per stuk
                      </Table.ColumnHeader>
                      <Table.ColumnHeader textAlign="end">Subtotaal</Table.ColumnHeader>
                    </Table.Row>
                  </Table.Header>
                  <Table.Body>
                    {order.lines.map((line) => (
                      <Table.Row key={line.product}>
                        <Table.Cell fontFamily="mono" hideBelow="md">
                          {line.product_sku}
                        </Table.Cell>
                        <Table.Cell whiteSpace="normal" ps={{ base: '6', md: undefined }}>
                          <Link asChild color="brand.fg">
                            <RouterLink to={`/products/${line.product}`}>{line.product_name}</RouterLink>
                          </Link>
                          <Text hideFrom="md" fontFamily="mono" fontSize="xs" color="fg.muted">
                            {line.product_sku} · {formatPrice(line.unit_price)} per stuk
                          </Text>
                        </Table.Cell>
                        <Table.Cell textAlign="end">{line.quantity}</Table.Cell>
                        <Table.Cell textAlign="end" hideBelow="md">
                          {formatPrice(line.unit_price)}
                        </Table.Cell>
                        <Table.Cell textAlign="end">
                          {formatPrice(String(Number(line.unit_price) * line.quantity))}
                        </Table.Cell>
                      </Table.Row>
                    ))}
                    <Table.Row>
                      {/* colSpan volgt het aantal zichtbare kolommen: 4 op desktop, 2 op mobiel. */}
                      <Table.Cell colSpan={4} textAlign="end" fontWeight="semibold" hideBelow="md">
                        Totaal
                      </Table.Cell>
                      <Table.Cell colSpan={2} textAlign="end" fontWeight="semibold" hideFrom="md">
                        Totaal
                      </Table.Cell>
                      <Table.Cell textAlign="end" fontWeight="semibold">
                        {formatPrice(String(total))}
                      </Table.Cell>
                    </Table.Row>
                  </Table.Body>
                </Table.Root>
              </Table.ScrollArea>
            </Card.Body>
          </Card.Root>
        </>
      )}
    </Stack>
  )
}
