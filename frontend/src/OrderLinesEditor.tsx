import { Button, Field, Flex, IconButton, Input, NativeSelect, Stack, Text } from '@chakra-ui/react'
import { EMPTY_LINE, type Line } from './orders'
import type { ProductListItem } from './products'

// Orderregels kiezen; gedeeld door het orderformulier (US-07) en het aanpassen van een order (US-08).
export default function OrderLinesEditor({
  products,
  lines,
  onChange,
  ownReserved = {},
}: {
  products: ProductListItem[]
  lines: Line[]
  onChange: (lines: Line[]) => void
  // Bij aanpassen: wat deze order al gereserveerd heeft, telt mee als beschikbaar.
  ownReserved?: Record<string, number>
}) {
  const chosen = new Set(lines.map((line) => line.product))

  function update(index: number, key: keyof Line, value: string) {
    onChange(lines.map((line, i) => (i === index ? { ...line, [key]: value } : line)))
  }

  return (
    <Stack gap="3">
      <Text fontWeight="medium">Producten</Text>
      {lines.map((line, index) => (
        <Flex key={index} gap="3" align="flex-end">
          <Field.Root required flex="3">
            <Field.Label srOnly>Product {index + 1}</Field.Label>
            <NativeSelect.Root>
              <NativeSelect.Field value={line.product} onChange={(e) => update(index, 'product', e.target.value)}>
                <option value="">Kies een product</option>
                {products.map((product) => {
                  const id = String(product.id)
                  const available = product.available + (ownReserved[id] ?? 0)
                  return (
                    <option
                      key={product.id}
                      value={id}
                      disabled={line.product !== id && (available === 0 || chosen.has(id))}
                    >
                      {product.sku} · {product.name} ({available} beschikbaar)
                    </option>
                  )
                })}
              </NativeSelect.Field>
              <NativeSelect.Indicator />
            </NativeSelect.Root>
          </Field.Root>
          <Field.Root required flex="1">
            <Field.Label srOnly>Aantal {index + 1}</Field.Label>
            <Input
              type="number"
              min="1"
              step="1"
              value={line.quantity}
              onChange={(e) => update(index, 'quantity', e.target.value)}
            />
          </Field.Root>
          <IconButton
            aria-label={`Regel ${index + 1} verwijderen`}
            variant="outline"
            disabled={lines.length === 1}
            onClick={() => onChange(lines.filter((_, i) => i !== index))}
          >
            ✕
          </IconButton>
        </Flex>
      ))}
      <Button variant="outline" alignSelf="flex-start" onClick={() => onChange([...lines, EMPTY_LINE])}>
        Product toevoegen
      </Button>
    </Stack>
  )
}
