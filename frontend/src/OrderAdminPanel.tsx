import { useState, type FormEvent } from 'react'
import { Alert, Button, Flex, Spinner, Stack, Text } from '@chakra-ui/react'
import { Ban, PencilLine, PlayCircle, Truck } from 'lucide-react'
import { api } from './api'
import OrderLinesEditor from './OrderLinesEditor'
import { linesToPayload, type Line, type OrderDetail, type OrderStatus } from './orders'
import type { ProductListItem } from './products'
import { ConfirmDialog, Panel } from './ui'

// Volgende stap per status (US-08).
const NEXT_STEP: Partial<Record<OrderStatus, { status: OrderStatus; label: string; icon: typeof Truck; confirm?: Confirm }>> = {
  new: { status: 'processing', label: 'In behandeling nemen', icon: PlayCircle },
  processing: {
    status: 'shipped',
    label: 'Verzenden',
    icon: Truck,
    confirm: {
      title: 'Order verzenden?',
      description: 'De voorraad wordt definitief afgeboekt en de order kan daarna niet meer worden aangepast.',
      confirmLabel: 'Verzenden',
    },
  },
}

type Confirm = { title: string; description: string; confirmLabel: string; danger?: boolean }

// US-09: de order blijft bestaan als Geannuleerd; de reservering komt vrij.
const CANCEL: Confirm = {
  title: 'Order annuleren?',
  description: 'De gereserveerde voorraad komt weer vrij. Dit kan niet ongedaan worden gemaakt.',
  confirmLabel: 'Order annuleren',
  danger: true,
}

// US-08: een admin past een order aan vóór verzending of zet de status een stap verder.
export default function OrderAdminPanel({ order, onChange }: { order: OrderDetail; onChange: (order: OrderDetail) => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [products, setProducts] = useState<ProductListItem[] | null>(null)
  const [lines, setLines] = useState<Line[] | null>(null)
  // Openstaande bevestiging: welke status na 'Ja' wordt gezet en met welke tekst.
  const [pending, setPending] = useState<{ status: OrderStatus; confirm: Confirm } | null>(null)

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

  function setStatus(status: OrderStatus) {
    run(() => api<OrderDetail>(`/orders/${order.id}/status/`, { method: 'POST', body: { status } })).then(() => setPending(null))
  }

  function request(status: OrderStatus, confirm?: Confirm) {
    if (confirm) setPending({ status, confirm })
    else setStatus(status)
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
    <Panel eyebrow="Beheer" title="Order verwerken" delay={2}>
        <Stack gap="4">
          {error && (
            <Alert.Root status="error" rounded="xl">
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
                <Button onClick={() => request(next.status, next.confirm)} loading={busy && !pending}>
                  <next.icon size={16} /> {next.label}
                </Button>
              )}
              <Button variant="outline" onClick={startEditing} disabled={busy}>
                <PencilLine size={16} /> Order aanpassen
              </Button>
              <Button variant="ghost" colorPalette="red" ms={{ md: 'auto' }} disabled={busy} onClick={() => request('cancelled', CANCEL)}>
                <Ban size={16} /> Order annuleren
              </Button>
            </Flex>
          )}
        </Stack>

      <ConfirmDialog
        open={pending !== null}
        title={pending?.confirm.title ?? ''}
        description={pending?.confirm.description ?? ''}
        confirmLabel={pending?.confirm.confirmLabel ?? ''}
        danger={pending?.confirm.danger}
        busy={busy}
        onConfirm={() => pending && setStatus(pending.status)}
        onClose={() => setPending(null)}
      />
    </Panel>
  )
}
