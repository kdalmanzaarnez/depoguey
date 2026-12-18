import { useEffect, useState } from 'react'
import { Link as RouterLink } from 'react-router'
import { Alert, Badge, Box, Button, Center, Flex, Grid, Link, Spinner, Stack, Table, Text } from '@chakra-ui/react'
import { AlertTriangle, BarChart3, ChevronRight, Clock, PackageCheck, PackagePlus, Plus, Sparkles, Trophy, UserPlus, type LucideIcon } from 'lucide-react'
import { api } from './api'
import { useAuth } from './auth'
import { BarChart, MeterList } from './charts'
import { formatDate, statusInfo, type OrderListItem, type OrderStatus } from './orders'
import { PageHeader, Panel, StatRow, StatTile } from './ui'

type Dashboard = {
  status_counts: { status: OrderStatus; label: string; count: number }[]
  orders_per_day: { date: string; count: number }[]
  recent_orders: OrderListItem[]
  popular_product: { id: number; sku: string; name: string; order_count: number } | null
  new_orders: { count: number; items: OrderListItem[] }
  low_stock: { count: number; items: { id: number; sku: string; name: string; available: number; min_stock: number }[] }
}

const QUICK_ACTIONS: { to: string; label: string; icon: LucideIcon; admin?: boolean }[] = [
  { to: '/orders/new', label: 'Nieuwe order', icon: Plus },
  { to: '/customers/new', label: 'Nieuwe klant', icon: UserPlus },
  { to: '/products', label: 'Nieuw product', icon: PackagePlus, admin: true },
  { to: '/reports', label: 'Verkooprapport', icon: BarChart3, admin: true },
  { to: '/orders?status=processing', label: 'In verwerking', icon: Clock },
]

const dayLabel = new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'short' })
const today = new Intl.DateTimeFormat('nl-NL', { dateStyle: 'long' }).format(new Date())

function OrderLink({ order }: { order: OrderListItem }) {
  return (
    <Link asChild color="brand.fg" fontFamily="mono" fontWeight="medium">
      <RouterLink to={`/orders/${order.id}`}>{order.order_number}</RouterLink>
    </Link>
  )
}

function Empty({ text }: { text: string }) {
  return <Text color="fg.muted">{text}</Text>
}

// US-12/13/14: recente orders, het populairste product en meldingen, met kerncijfers en grafieken.
export default function DashboardPage() {
  const { user } = useAuth()
  const isAdmin = user?.role === 'admin'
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

  const header = (
    <PageHeader
      title="Dashboard"
      subtitle={today}
      actions={
        <Button asChild size="sm">
          <RouterLink to="/orders/new">
            <Plus size={16} /> Nieuwe order
          </RouterLink>
        </Button>
      }
    />
  )

  if (error) {
    return (
      <Stack gap="6">
        {header}
        <Alert.Root status="error">
          <Alert.Indicator />
          <Alert.Title>{error}</Alert.Title>
        </Alert.Root>
      </Stack>
    )
  }
  if (!data) {
    return (
      <Stack gap="6">
        {header}
        <Center py="12">
          <Spinner color="brand.solid" />
        </Center>
      </Stack>
    )
  }

  const { status_counts, orders_per_day, recent_orders, popular_product, new_orders, low_stock } = data
  const count = (status: OrderStatus) => status_counts.find((row) => row.status === status)?.count ?? 0
  const weekTotal = orders_per_day.reduce((sum, day) => sum + day.count, 0)

  return (
    <Stack gap="6">
      {header}

      <StatRow>
        <StatTile label="Nieuwe orders" value={count('new')} hint="Wachten op verwerking" icon={Sparkles} delay={1} />
        <StatTile label="In verwerking" value={count('processing')} hint="Nog niet verzonden" icon={Clock} delay={2} />
        <StatTile label="Verzonden" value={count('shipped')} hint="Totaal afgerond" icon={PackageCheck} delay={3} />
        <StatTile
          label="Lage voorraad"
          value={low_stock.count}
          hint={low_stock.count ? 'Producten op of onder minimum' : 'Alles voldoende op voorraad'}
          icon={AlertTriangle}
          tone={low_stock.count ? 'accent' : 'brand'}
          delay={4}
        />
      </StatRow>

      {/* Bento-raster: elke rij vult de volle breedte, kolommen even hoog. */}
      <Grid templateColumns={{ base: '1fr', md: 'repeat(2, minmax(0, 1fr))', xl: '6fr 3fr 3fr' }} gap="6">
        <Panel span eyebrow="Laatste 7 dagen" title={`Orders per dag · ${weekTotal} totaal`} delay={5}>
          <BarChart
            unit="orders"
            data={orders_per_day.map((day) => {
              const date = new Date(day.date)
              return { label: dayLabel.format(date), short: String(date.getDate()), value: day.count }
            })}
          />
        </Panel>
        <Panel eyebrow="Per status" title="Orders per status" delay={6}>
          <MeterList rows={status_counts.map((row) => ({ label: row.label, value: row.count }))} />
        </Panel>
        <Panel eyebrow="Meest besteld" title="Populairste product" delay={7}>
          {popular_product ? (
            <Stack gap="5" h="full" justify="space-between">
              <Flex gap="4" align="center">
                <Flex align="center" justify="center" boxSize="14" rounded="2xl" bg="brand.subtle" color="brand.fg" flexShrink={0}>
                  <Trophy size={26} aria-hidden />
                </Flex>
                <Stack gap="0" minW="0">
                  <Link asChild color="brand.fg" fontWeight="semibold" fontSize="lg">
                    <RouterLink to={`/products/${popular_product.id}`}>{popular_product.name}</RouterLink>
                  </Link>
                  <Text fontSize="sm" color="fg.muted" fontFamily="mono">
                    {popular_product.sku}
                  </Text>
                </Stack>
              </Flex>
              <Box rounded="2xl" bg="sand.50" p="5">
                <Text fontFamily="heading" fontSize="5xl" fontWeight="semibold" lineHeight="1">
                  {popular_product.order_count}
                </Text>
                <Text fontSize="sm" color="fg.muted" mt="1">
                  {popular_product.order_count === 1 ? 'bestelling' : 'bestellingen'} met dit product (geannuleerde niet meegeteld)
                </Text>
              </Box>
            </Stack>
          ) : (
            <Empty text="Nog geen bestellingen." />
          )}
        </Panel>
      </Grid>

      <Grid templateColumns={{ base: '1fr', md: 'repeat(2, minmax(0, 1fr))', xl: '6fr 3fr 3fr' }} gap="6">
        <Panel
          span
          delay={8}
          eyebrow="Recent"
          title="Recente orders"
          flush
          actions={
            <Link asChild fontSize="sm" color="brand.fg">
              <RouterLink to="/orders">Alle orders</RouterLink>
            </Link>
          }
        >
          {recent_orders.length === 0 ? (
            <Box p="6">
              <Empty text="Nog geen orders." />
            </Box>
          ) : (
            <Table.ScrollArea>
              <Table.Root size="sm">
                <Table.Header>
                  <Table.Row>
                    <Table.ColumnHeader ps="6">Order</Table.ColumnHeader>
                    <Table.ColumnHeader>Klant</Table.ColumnHeader>
                    <Table.ColumnHeader hideBelow="md">Datum</Table.ColumnHeader>
                    <Table.ColumnHeader pe="6">Status</Table.ColumnHeader>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {recent_orders.map((order) => {
                    const info = statusInfo(order.status)
                    return (
                      <Table.Row key={order.id}>
                        <Table.Cell ps="6" py="3">
                          <OrderLink order={order} />
                        </Table.Cell>
                        <Table.Cell whiteSpace="normal">{order.customer_name}</Table.Cell>
                        <Table.Cell color="fg.muted" hideBelow="md">
                          {formatDate(order.created_at)}
                        </Table.Cell>
                        <Table.Cell pe="6">
                          <Badge colorPalette={info.color}>{info.label}</Badge>
                        </Table.Cell>
                      </Table.Row>
                    )
                  })}
                </Table.Body>
              </Table.Root>
            </Table.ScrollArea>
          )}
        </Panel>
        {/* Meldingen onder elkaar; ze delen de hoogte van de rij. */}
        <Stack gap="6" css={{ '& > *': { flex: 1, height: 'auto' } }}>
          <Panel eyebrow="Meldingen" title={`Nieuwe orders (${new_orders.count})`} delay={9}>
            {new_orders.count === 0 ? (
              <Empty text="Geen nieuwe orders." />
            ) : (
              <Stack gap="3">
                {new_orders.items.map((order) => (
                  <Flex key={order.id} justify="space-between" gap="3" wrap="wrap" fontSize="sm">
                    <OrderLink order={order} />
                    <Text color="fg.muted">{order.customer_name}</Text>
                  </Flex>
                ))}
                {new_orders.count > new_orders.items.length && (
                  <Link asChild color="brand.fg" fontSize="sm">
                    <RouterLink to="/orders?status=new">Alle {new_orders.count} nieuwe orders</RouterLink>
                  </Link>
                )}
              </Stack>
            )}
          </Panel>
          <Panel eyebrow="Meldingen" title={`Lage voorraad (${low_stock.count})`} delay={10}>
            {low_stock.count === 0 ? (
              <Empty text="Alle producten zijn voldoende op voorraad." />
            ) : (
              <Stack gap="3">
                {low_stock.items.map((product) => (
                  <Flex key={product.id} justify="space-between" gap="3" wrap="wrap" fontSize="sm">
                    <Link asChild color="brand.fg">
                      <RouterLink to={`/products/${product.id}`}>{product.name}</RouterLink>
                    </Link>
                    <Text color={product.available === 0 ? 'red.700' : 'accent.fg'} fontWeight="medium">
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
          </Panel>
        </Stack>

        <Panel eyebrow="Snel naar" title="Snelle acties" delay={11}>
          <Stack gap="2">
            {QUICK_ACTIONS.filter((action) => !action.admin || isAdmin).map(({ to, label, icon: Icon }) => (
              <Flex
                key={to}
                asChild
                align="center"
                gap="3"
                p="2.5"
                rounded="2xl"
                bg="sand.50"
                className="group"
                transition="background 200ms, transform 250ms cubic-bezier(0.22, 1, 0.36, 1)"
                _hover={{ bg: 'brand.subtle', transform: 'translateX(3px)' }}
                _focusVisible={{ outline: '2px solid', outlineColor: 'brand.focusRing' }}
              >
                <RouterLink to={to}>
                  <Flex align="center" justify="center" boxSize="9" rounded="xl" bg="white" color="brand.fg" flexShrink={0}>
                    <Icon size={18} aria-hidden />
                  </Flex>
                  <Text flex="1" fontSize="sm" fontWeight="semibold" truncate>
                    {label}
                  </Text>
                  <Box as="span" color="fg.muted" transition="transform 200ms" _groupHover={{ transform: 'translateX(2px)', color: 'brand.fg' }}>
                    <ChevronRight size={16} aria-hidden />
                  </Box>
                </RouterLink>
              </Flex>
            ))}
          </Stack>
        </Panel>
      </Grid>
    </Stack>
  )
}
