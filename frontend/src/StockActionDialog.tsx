import { useEffect, useState, type FormEvent } from 'react'
import { Alert, Button, Dialog, Field, Input, NativeSelect, Portal, Stack, Text } from '@chakra-ui/react'
import { ApiError, api } from './api'
import type { ProductDetail, StockRow } from './products'

export type StockAction = { type: 'write-off' | 'transfer'; row: StockRow }

type Location = { code: string; description: string }

// US-05: een admin boekt beschikbare voorraad af of verplaatst die naar een ander vak.
export default function StockActionDialog({
  product,
  action,
  onDone,
  onClose,
}: {
  product: ProductDetail
  action: StockAction
  onDone: (message: string) => void
  onClose: () => void
}) {
  const { type, row } = action
  const isTransfer = type === 'transfer'
  const [quantity, setQuantity] = useState('1')
  const [reason, setReason] = useState('')
  const [target, setTarget] = useState('')
  const [locations, setLocations] = useState<Location[]>([])
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({})
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!isTransfer) return
    const controller = new AbortController()
    api<Location[]>('/locations/', { signal: controller.signal }).then(setLocations, (err: unknown) => {
      if (controller.signal.aborted) return
      setError(err instanceof Error ? err.message : 'Kon vakken niet laden.')
    })
    return () => controller.abort()
  }, [isTransfer])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setFieldErrors({})
    setBusy(true)
    try {
      await api(`/stock/${type}/`, {
        method: 'POST',
        body: {
          product: product.id,
          from_location: row.location_code,
          quantity: Number(quantity),
          reason: reason.trim(),
          ...(isTransfer && { to_location: target }),
        },
      })
      const amount = `${Number(quantity)} ${Number(quantity) === 1 ? 'stuk' : 'stuks'}`
      onDone(
        isTransfer
          ? `${amount} verplaatst van ${row.location_code} naar ${target}.`
          : `${amount} afgeboekt van ${row.location_code}.`,
      )
    } catch (err: unknown) {
      if (err instanceof ApiError) setFieldErrors(err.fieldErrors)
      setError(err instanceof Error ? err.message : 'Opslaan mislukt.')
      setBusy(false)
    }
  }

  return (
    <Dialog.Root
      open
      onOpenChange={(details) => !details.open && !busy && onClose()}
      placement="center"
      motionPreset="slide-in-bottom"
    >
      <Portal>
        <Dialog.Backdrop bg="blackAlpha.400" backdropFilter="blur(4px)" />
        <Dialog.Positioner px="4">
          <Dialog.Content as="form" onSubmit={handleSubmit} rounded="3xl" p="2">
            <Dialog.Header>
              <Dialog.Title fontFamily="heading" fontSize="2xl" fontWeight="semibold">
                {isTransfer ? 'Voorraad verplaatsen' : 'Voorraad afboeken'}
              </Dialog.Title>
            </Dialog.Header>
            <Dialog.Body>
              <Stack gap="4">
                <Text color="fg.muted">
                  {product.name} in vak {row.location_code}: {row.available} beschikbaar. Gereserveerde
                  artikelen blijven liggen.
                </Text>
                {error && (
                  <Alert.Root status="error" rounded="xl">
                    <Alert.Indicator />
                    <Alert.Title>{error}</Alert.Title>
                  </Alert.Root>
                )}
                <Field.Root required invalid={Boolean(fieldErrors.quantity)}>
                  <Field.Label>Aantal</Field.Label>
                  <Input
                    type="number"
                    step="1"
                    min="1"
                    max={row.available}
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                  />
                </Field.Root>
                {isTransfer && (
                  <Field.Root required invalid={Boolean(fieldErrors.to_location)}>
                    <Field.Label>Naar vak</Field.Label>
                    <NativeSelect.Root>
                      <NativeSelect.Field value={target} onChange={(e) => setTarget(e.target.value)}>
                        <option value="">Kies een vak</option>
                        {locations
                          .filter((location) => location.code !== row.location_code)
                          .map(({ code, description }) => (
                            <option key={code} value={code}>
                              {description ? `${code} · ${description}` : code}
                            </option>
                          ))}
                      </NativeSelect.Field>
                      <NativeSelect.Indicator />
                    </NativeSelect.Root>
                  </Field.Root>
                )}
                <Field.Root required={!isTransfer} invalid={Boolean(fieldErrors.reason)}>
                  <Field.Label>{isTransfer ? 'Reden (optioneel)' : 'Reden'}</Field.Label>
                  <Input
                    maxLength={200}
                    placeholder={isTransfer ? undefined : 'Bijv. beschadigd'}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </Field.Root>
              </Stack>
            </Dialog.Body>
            <Dialog.Footer>
              <Button variant="ghost" disabled={busy} onClick={onClose}>
                Terug
              </Button>
              <Button type="submit" colorPalette={isTransfer ? 'brand' : 'red'} loading={busy}>
                {isTransfer ? 'Verplaatsen' : 'Afboeken'}
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  )
}
