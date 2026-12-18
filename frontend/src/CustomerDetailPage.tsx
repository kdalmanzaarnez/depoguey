import { PageHeader } from './ui'
import { useEffect, useState, type FormEvent } from 'react'
import { Link as RouterLink, useNavigate, useParams } from 'react-router'
import {
  Alert,
  Button,
  Card,
  Center,
  Field,
  Input,
  Link,
  NativeSelect,
  SimpleGrid,
  Spinner,
  Stack,
} from '@chakra-ui/react'
import { ApiError, api } from './api'
import { useAuth } from './auth'
import { CUSTOMER_TYPE_LABELS, type Customer, type CustomerType } from './customers'

type Form = Omit<Customer, 'id' | 'credit_limit'> & { credit_limit: string }

const EMPTY_FORM: Form = { type: 'consumer', name: '', email: '', phone: '', address: '', credit_limit: '0.00' }

// Eén scherm voor aanmaken (/customers/new) en openen/bewerken (/customers/:id).
// key={id} geeft elk klant-ID een verse formulierstatus.
export default function CustomerDetailPage() {
  const { id = '' } = useParams()
  return <CustomerForm key={id} id={id} />
}

function CustomerForm({ id }: { id: string }) {
  const isNew = id === 'new'
  const navigate = useNavigate()
  const isAdmin = useAuth().user?.role === 'admin'

  const [form, setForm] = useState<Form | null>(isNew ? EMPTY_FORM : null)
  const [loadError, setLoadError] = useState('')
  const [saveError, setSaveError] = useState('')
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (isNew) return
    const controller = new AbortController()
    api<Customer>(`/customers/${id}/`, { signal: controller.signal })
      .then(({ id: _id, credit_limit, ...rest }) => setForm({ ...rest, credit_limit: credit_limit ?? '' }))
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setLoadError(
          err instanceof ApiError && err.status === 404
            ? 'Klant niet gevonden.'
            : err instanceof Error
              ? err.message
              : 'Kon klantgegevens niet laden.',
        )
      })
    return () => controller.abort()
  }, [id, isNew])

  function update(key: keyof Form, value: string) {
    setForm((current) => current && { ...current, [key]: value })
    setSaved(false)
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!form) return
    // Een medewerker mag credit_limit niet meesturen; Django weigert dat met 403.
    const { credit_limit, ...rest } = form
    const body = isAdmin ? { ...rest, credit_limit } : rest

    setSaving(true)
    setSaveError('')
    try {
      if (isNew) {
        const created = await api<Customer>('/customers/', { method: 'POST', body })
        navigate(`/customers/${created.id}`, { replace: true })
      } else {
        await api<Customer>(`/customers/${id}/`, { method: 'PATCH', body })
        setSaved(true)
      }
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Opslaan is mislukt.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Stack gap="6">
      <Link asChild color="brand.fg" fontSize="sm" alignSelf="flex-start">
        <RouterLink to="/customers">← Terug naar klanten</RouterLink>
      </Link>

      {loadError ? (
        <Alert.Root status="error">
          <Alert.Indicator />
          <Alert.Title>{loadError}</Alert.Title>
        </Alert.Root>
      ) : !form ? (
        <Center py="12">
          <Spinner />
        </Center>
      ) : (
        <>
          <PageHeader title={isNew ? 'Nieuwe klant' : form.name || 'Klant'} />

          <Card.Root as="form" onSubmit={handleSubmit}>
            <Card.Body>
              <Stack gap="5">
                <SimpleGrid columns={{ base: 1, md: 2 }} gap="5">
                  <Field.Root required>
                    <Field.Label>
                      Naam <Field.RequiredIndicator />
                    </Field.Label>
                    <Input value={form.name} onChange={(e) => update('name', e.target.value)} />
                  </Field.Root>

                  <Field.Root required>
                    <Field.Label>
                      Klanttype <Field.RequiredIndicator />
                    </Field.Label>
                    <NativeSelect.Root>
                      <NativeSelect.Field
                        value={form.type}
                        onChange={(e) => update('type', e.target.value as CustomerType)}
                      >
                        {Object.entries(CUSTOMER_TYPE_LABELS).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </NativeSelect.Field>
                      <NativeSelect.Indicator />
                    </NativeSelect.Root>
                  </Field.Root>

                  <Field.Root>
                    <Field.Label>E-mailadres</Field.Label>
                    <Input type="email" value={form.email} onChange={(e) => update('email', e.target.value)} />
                  </Field.Root>

                  <Field.Root>
                    <Field.Label>Telefoon</Field.Label>
                    <Input type="tel" value={form.phone} onChange={(e) => update('phone', e.target.value)} />
                  </Field.Root>

                  <Field.Root>
                    <Field.Label>Adres</Field.Label>
                    <Input value={form.address} onChange={(e) => update('address', e.target.value)} />
                  </Field.Root>

                  {isAdmin && (
                    <Field.Root>
                      <Field.Label>Kredietlimiet (€)</Field.Label>
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        value={form.credit_limit}
                        onChange={(e) => update('credit_limit', e.target.value)}
                      />
                      <Field.HelperText>Alleen zichtbaar voor admins.</Field.HelperText>
                    </Field.Root>
                  )}
                </SimpleGrid>

                {saveError && (
                  <Alert.Root status="error">
                    <Alert.Indicator />
                    <Alert.Title>{saveError}</Alert.Title>
                  </Alert.Root>
                )}
                {saved && (
                  <Alert.Root status="success">
                    <Alert.Indicator />
                    <Alert.Title>Klantgegevens opgeslagen.</Alert.Title>
                  </Alert.Root>
                )}

                <Button type="submit" loading={saving} alignSelf="flex-start">
                  {isNew ? 'Klant aanmaken' : 'Opslaan'}
                </Button>
              </Stack>
            </Card.Body>
          </Card.Root>
        </>
      )}
    </Stack>
  )
}
