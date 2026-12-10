import { useState, type FormEvent } from 'react'
import {
  Alert,
  Button,
  Card,
  Field,
  Flex,
  Heading,
  Input,
  NativeSelect,
  SimpleGrid,
  Stack,
  Textarea,
} from '@chakra-ui/react'
import { ApiError } from './api'
import { CATEGORIES, type ProductCategory, type ProductDetail, type ProductPayload } from './products'

type ProductFormProps = {
  title: string
  submitLabel: string
  initial?: ProductDetail
  onSubmit: (payload: ProductPayload) => Promise<void>
  onCancel: () => void
}

export default function ProductForm({
  title,
  submitLabel,
  initial,
  onSubmit,
  onCancel,
}: ProductFormProps) {
  const [sku, setSku] = useState(initial?.sku ?? '')
  const [name, setName] = useState(initial?.name ?? '')
  const [category, setCategory] = useState<ProductCategory>(initial?.category ?? 'headset')
  const [price, setPrice] = useState(initial?.price ?? '')
  const [minStock, setMinStock] = useState(String(initial?.min_stock ?? 0))
  const [compatibility, setCompatibility] = useState(initial?.compatibility ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({})
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setFieldErrors({})
    setBusy(true)
    try {
      await onSubmit({
        sku: sku.trim(),
        name: name.trim(),
        category,
        price,
        min_stock: Number(minStock || '0'),
        compatibility: compatibility.trim(),
        description: description.trim(),
      })
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setFieldErrors(err.fieldErrors)
        setError(err.message)
      } else {
        setError(err instanceof Error ? err.message : 'Opslaan mislukt.')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card.Root as="form" onSubmit={handleSubmit}>
      <Card.Header>
        <Heading size="md">{title}</Heading>
      </Card.Header>
      <Card.Body>
        <Stack gap="4">
          {error && (
            <Alert.Root status="error">
              <Alert.Indicator />
              <Alert.Title>{error}</Alert.Title>
            </Alert.Root>
          )}

          <SimpleGrid columns={{ base: 1, md: 2 }} gap="4">
            <Field.Root required invalid={Boolean(fieldErrors.sku)}>
              <Field.Label>SKU</Field.Label>
              <Input
                fontFamily="mono"
                placeholder="Bijv. HS-01"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
              />
              {fieldErrors.sku && <Field.ErrorText>{fieldErrors.sku[0]}</Field.ErrorText>}
            </Field.Root>

            <Field.Root required invalid={Boolean(fieldErrors.name)}>
              <Field.Label>Naam</Field.Label>
              <Input
                placeholder="Bijv. Stereoheadset"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              {fieldErrors.name && <Field.ErrorText>{fieldErrors.name[0]}</Field.ErrorText>}
            </Field.Root>

            <Field.Root required invalid={Boolean(fieldErrors.category)}>
              <Field.Label>Categorie</Field.Label>
              <NativeSelect.Root>
                <NativeSelect.Field
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ProductCategory)}
                >
                  {CATEGORIES.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </NativeSelect.Field>
                <NativeSelect.Indicator />
              </NativeSelect.Root>
              {fieldErrors.category && <Field.ErrorText>{fieldErrors.category[0]}</Field.ErrorText>}
            </Field.Root>

            <Field.Root required invalid={Boolean(fieldErrors.price)}>
              <Field.Label>Prijs (€)</Field.Label>
              <Input
                type="number"
                step="0.01"
                min="0"
                placeholder="49.95"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
              />
              {fieldErrors.price && <Field.ErrorText>{fieldErrors.price[0]}</Field.ErrorText>}
            </Field.Root>

            <Field.Root invalid={Boolean(fieldErrors.min_stock)}>
              <Field.Label>Minimumvoorraad</Field.Label>
              <Input
                type="number"
                step="1"
                min="0"
                value={minStock}
                onChange={(e) => setMinStock(e.target.value)}
              />
              {fieldErrors.min_stock && <Field.ErrorText>{fieldErrors.min_stock[0]}</Field.ErrorText>}
            </Field.Root>

            <Field.Root invalid={Boolean(fieldErrors.compatibility)}>
              <Field.Label>Compatibiliteit</Field.Label>
              <Input
                placeholder="Bijv. PC, PS5"
                value={compatibility}
                onChange={(e) => setCompatibility(e.target.value)}
              />
              {fieldErrors.compatibility && (
                <Field.ErrorText>{fieldErrors.compatibility[0]}</Field.ErrorText>
              )}
            </Field.Root>
          </SimpleGrid>

          <Field.Root invalid={Boolean(fieldErrors.description)}>
            <Field.Label>Omschrijving</Field.Label>
            <Textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
            {fieldErrors.description && (
              <Field.ErrorText>{fieldErrors.description[0]}</Field.ErrorText>
            )}
          </Field.Root>

          <Flex gap="3" justify="flex-end">
            <Button variant="outline" onClick={onCancel} disabled={busy}>
              Annuleren
            </Button>
            <Button type="submit" loading={busy}>
              {submitLabel}
            </Button>
          </Flex>
        </Stack>
      </Card.Body>
    </Card.Root>
  )
}
