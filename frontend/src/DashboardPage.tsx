import { useEffect, useState, type ReactNode } from 'react'
import { Link as RouterLink } from 'react-router'
import { Alert, Badge, Card, Center, Flex, Heading, Link, SimpleGrid, Spinner, Stack, Text } from '@chakra-ui/react'
import { api } from './api'
import { formatDate, statusInfo, type OrderListItem } from './orders'

type Dashboard = {
  recent_orders: OrderListItem[]
  popular_product: { id: number; sku: string; name: string; order_count: number } | null
  new_orders: { count: number; items: OrderListItem[] }
  low_stock: { count: number; items: { id: number; sku: string; name: string; available: number; min_stock: number }[] }
}

function Widget({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card.Root>
      <Card.Header>
        <Heading size="md">{title}</Heading>
      </Card.Header>
      <Card.Body>{children}</Card.Body>
    </Card.Root>
  )
}

function OrderLink({ order }: { order: OrderListItem }) {
  return (
    <Link asChild color="blue.600" fontFamily="mono" fontWeight="medium">
      <RouterLink to={`/orders/${order.id}`}>{order.order_number}</RouterLink>
    </Link>
  )
}

function Empty({ text }: { text: string }) {
  return <Text color="fg.muted">{text}</Text>
}

// US-12/13/14: recente orders, het populairste product en meldingen.
export default function DashboardPage() {
  const [data, setData] = useState<Dashboard | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    api<Dashboard>('/dashboard/', { signal: controller.signal }).then(setData, (err: unknown) => {
      if (err instanceof DOMException && err.name === 'AbortError') return
      setError(err instanceof Error ? err.message : 'Kon het dashboard niet laden.')
    })
    return () => controller.abort()
  }, [])

  if (error) {
    return (
      <Alert.Root status="error">
        <Alert.Indicator />
        <Alert.Title>{error}</Alert.Title>
      </Alert.Root>
    )
  }
  if (!data) {
    return (
      <Center py="12">
        <Spinner />
      </Center>
    )
  }

  const { recent_orders, popular_product, new_orders, low_stock } = data

  return (
    <Stack gap="6">
      <Heading size="xl">Dashboard</Heading>

      <SimpleGrid columns={{ base: 1, lg: 2 }} gap="6">
        <Widget title="Recente orders">
          {recent_orders.length === 0 ? (
            <Empty text="Nog geen orders." />
          ) : (
            <Stack gap="3">
              {recent_orders.map((order) => {
                const info = statusInfo(order.status)
                return (
                  <Flex key={order.id} justify="space-between" align="center" gap="3" wrap="wrap">
                    <Stack gap="0">
                      <OrderLink order={order} />
                      <Text fontSize="sm" color="fg.muted">
                        {order.customer_name} · {formatDate(order.created_at)}
                      </Text>
                    </Stack>
                    <Badge colorPalette={info.color}>{info.label}</Badge>
                  </Flex>
                )
              })}
            </Stack>
          )}
        </Widget>

        <Widget title="Populairste product">
          {popular_product ? (
            <Stack gap="1">
              <Link asChild color="blue.600" fontSize="lg" fontWeight="semibold">
                <RouterLink to={`/products/${popular_product.id}`}>{popular_product.name}</RouterLink>
              </Link>
              <Text color="fg.muted" fontFamily="mono">
                {popular_product.sku}
              </Text>
              <Text>
                In <strong>{popular_product.order_count}</strong>{' '}
                {popular_product.order_count === 1 ? 'bestelling' : 'bestellingen'}
              </Text>
            </Stack>
          ) : (
            <Empty text="Nog geen bestellingen." />
          )}
        </Widget>

        <Widget title={`Nieuwe orders (${new_orders.count})`}>
          {new_orders.count === 0 ? (
            <Empty text="Geen nieuwe orders." />
          ) : (
            <Stack gap="3">
              {new_orders.items.map((order) => (
                <Flex key={order.id} justify="space-between" gap="3" wrap="wrap">
                  <OrderLink order={order} />
                  <Text color="fg.muted">{order.customer_name}</Text>
                </Flex>
              ))}
              {new_orders.count > new_orders.items.length && (
                <Link asChild color="blue.600" fontSize="sm">
                  <RouterLink to="/orders?status=new">Alle {new_orders.count} nieuwe orders</RouterLink>
                </Link>
              )}
            </Stack>
          )}
        </Widget>

        <Widget title={`Lage voorraad (${low_stock.count})`}>
          {low_stock.count === 0 ? (
            <Empty text="Alle producten zijn voldoende op voorraad." />
          ) : (
            <Stack gap="3">
              {low_stock.items.map((product) => (
                <Flex key={product.id} justify="space-between" gap="3" wrap="wrap">
                  <Link asChild color="blue.600">
                    <RouterLink to={`/products/${product.id}`}>{product.name}</RouterLink>
                  </Link>
                  <Text color={product.available === 0 ? 'red.600' : 'orange.600'} fontWeight="medium">
                    {product.available} beschikbaar (min. {product.min_stock})
                  </Text>
                </Flex>
              ))}
              {low_stock.count > low_stock.items.length && (
                <Text fontSize="sm" color="fg.muted">
                  En nog {low_stock.count - low_stock.items.length} andere producten.
                </Text>
              )}
            </Stack>
          )}
        </Widget>
      </SimpleGrid>
    </Stack>
  )
}
