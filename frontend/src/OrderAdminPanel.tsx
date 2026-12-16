import { useState, type FormEvent } from 'react'
import { Alert, Button, Card, Flex, Heading, Spinner, Stack, Text } from '@chakra-ui/react'
import { api } from './api'
import OrderLinesEditor from './OrderLinesEditor'
import { linesToPayload, type Line, type OrderDetail, type OrderStatus } from './orders'
import type { ProductListItem } from './products'

// Volgende stap per status (US-08).
const NEXT_STEP: Partial<Record<OrderStatus, { status: OrderStatus; label: string; confirm?: string }>> = {
  new: { status: 'processing', label: 'In behandeling nemen' },
  processing: {
    status: 'shipped',
    label: 'Verzenden',
    confirm: 'Order verzenden? De voorraad wordt definitief afgeboekt en de order kan daarna niet meer worden aangepast.',
  },
}

// US-08: een admin past een order aan vóór verzending of zet de status een stap verder.
export default function OrderAdminPanel({ order, onChange }: { order: OrderDetail; onChange: (order: OrderDetail) => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [products, setProducts] = useState<ProductListItem[] | null>(null)
  const [lines, setLines] = useState<Line[] | null>(null)

  const next = NEXT_STEP[order.status]
  const editable = order.status === 'new' || order.status === 'processing'
  if (!editable) return null

  async function run(action: () => Promise<OrderDetail>) {
    setBusy(true)
    setError('')
    try {
      onChange(await action())
      setLines(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Opslaan is mislukt.')
    } finally {
      setBusy(false)
    }
  }

  function setStatus(status: OrderStatus, confirm?: string) {
    if (confirm && !window.confirm(confirm)) return
    run(() => api<OrderDetail>(`/orders/${order.id}/status/`, { method: 'POST', body: { status } }))
  }

  function startEditing() {
    setError('')
    setLines(order.lines.map((line) => ({ product: String(line.product), quantity: String(line.quantity) })))
    api<ProductListItem[]>('/products/?active=true').then(setProducts, (err: unknown) =>
      setError(err instanceof Error ? err.message : 'Kon producten niet laden.'),
    )
  }

  function save(event: FormEvent) {
    event.preventDefault()
    if (!lines) return
    run(() => api<OrderDetail>(`/orders/${order.id}/`, { method: 'PATCH', body: { lines: linesToPayload(lines) } }))
  }

  const ownReserved = Object.fromEntries(order.lines.map((line) => [String(line.product), line.quantity]))

  return (
    <Card.Root>
      <Card.Header>
        <Heading size="md">Beheer</Heading>
      </Card.Header>
      <Card.Body>
        <Stack gap="4">
          {error && (
            <Alert.Root status="error">
              <Alert.Indicator />
              <Alert.Title>{error}</Alert.Title>
            </Alert.Root>
          )}

          {lines ? (
            !products ? (
              <Spinner />
            ) : (
              <Stack as="form" gap="4" onSubmit={save}>
                <Text color="fg.muted" fontSize="sm">
                  De reservering verandert mee met de aantallen. Bestaande regels houden hun oorspronkelijke prijs.
                </Text>
                <OrderLinesEditor products={products} lines={lines} onChange={setLines} ownReserved={ownReserved} />
                <Flex gap="3">
                  <Button type="submit" loading={busy}>
                    Wijzigingen opslaan
                  </Button>
                  <Button variant="outline" onClick={() => setLines(null)} disabled={busy}>
                    Annuleren
                  </Button>
                </Flex>
              </Stack>
            )
          ) : (
            <Flex gap="3" wrap="wrap">
              {next && (
                <Button onClick={() => setStatus(next.status, next.confirm)} loading={busy}>
                  {next.label}
                </Button>
              )}
              <Button variant="outline" onClick={startEditing} disabled={busy}>
                Order aanpassen
              </Button>
              {/* US-09: de order blijft bestaan als Geannuleerd; de reservering komt vrij. */}
              <Button
                variant="outline"
                colorPalette="red"
                disabled={busy}
                onClick={() => setStatus('cancelled', 'Order annuleren? De gereserveerde voorraad komt weer vrij. Dit kan niet ongedaan worden gemaakt.')}
              >
                Order annuleren
              </Button>
            </Flex>
          )}
        </Stack>
      </Card.Body>
    </Card.Root>
  )
}
