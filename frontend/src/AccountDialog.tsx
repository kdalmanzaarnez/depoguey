import { useState, type FormEvent } from 'react'
import { Alert, Button, Dialog, Field, Input, NativeSelect, Portal, SimpleGrid, Stack } from '@chakra-ui/react'
import { ApiError, api } from './api'
import { ROLE_LABELS, type Account } from './accounts'
import type { Role } from './auth'

// US-16: één venster voor een nieuw account en voor het wijzigen van een bestaand account.
export default function AccountDialog({
  account,
  onSaved,
  onClose,
}: {
  account: Account | null
  onSaved: (account: Account) => void
  onClose: () => void
}) {
  const [form, setForm] = useState({
    username: account?.username ?? '',
    first_name: account?.first_name ?? '',
    last_name: account?.last_name ?? '',
    // Een account zonder rol begint leeg, zodat de admin bewust kiest.
    role: account ? (account.role ?? '') : 'employee',
    is_active: account?.is_active ?? true,
    password: '',
  })
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({})
  const [busy, setBusy] = useState(false)

  function update(changes: Partial<typeof form>) {
    setForm((current) => ({ ...current, ...changes }))
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setFieldErrors({})
    setBusy(true)
    const { password, ...rest } = form
    try {
      onSaved(
        await api<Account>(account ? `/settings/users/${account.id}/` : '/settings/users/', {
          method: account ? 'PATCH' : 'POST',
          // Leeg bij wijzigen betekent: het wachtwoord blijft hetzelfde.
          body: password ? { ...rest, password } : rest,
        }),
      )
    } catch (err: unknown) {
      const fields = err instanceof ApiError ? err.fieldErrors : {}
      setFieldErrors(fields)
      // Veldfouten staan al bij het veld zelf.
      if (Object.keys(fields).length === 0) setError(err instanceof Error ? err.message : 'Opslaan mislukt.')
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
                {account ? 'Account wijzigen' : 'Nieuw account'}
              </Dialog.Title>
            </Dialog.Header>
            <Dialog.Body>
              <Stack gap="4">
                {error && (
                  <Alert.Root status="error" rounded="xl">
                    <Alert.Indicator />
                    <Alert.Title>{error}</Alert.Title>
                  </Alert.Root>
                )}
                <Field.Root required invalid={Boolean(fieldErrors.username)}>
                  <Field.Label>Gebruikersnaam</Field.Label>
                  <Input
                    autoComplete="off"
                    maxLength={150}
                    value={form.username}
                    onChange={(e) => update({ username: e.target.value })}
                  />
                  <Field.ErrorText>{fieldErrors.username?.[0]}</Field.ErrorText>
                </Field.Root>
                <SimpleGrid columns={{ base: 1, sm: 2 }} gap="4">
                  <Field.Root invalid={Boolean(fieldErrors.first_name)}>
                    <Field.Label>Voornaam</Field.Label>
                    <Input maxLength={150} value={form.first_name} onChange={(e) => update({ first_name: e.target.value })} />
                    <Field.ErrorText>{fieldErrors.first_name?.[0]}</Field.ErrorText>
                  </Field.Root>
                  <Field.Root invalid={Boolean(fieldErrors.last_name)}>
                    <Field.Label>Achternaam</Field.Label>
                    <Input maxLength={150} value={form.last_name} onChange={(e) => update({ last_name: e.target.value })} />
                    <Field.ErrorText>{fieldErrors.last_name?.[0]}</Field.ErrorText>
                  </Field.Root>
                  <Field.Root required invalid={Boolean(fieldErrors.role)}>
                    <Field.Label>Rol</Field.Label>
                    <NativeSelect.Root>
                      <NativeSelect.Field value={form.role} onChange={(e) => update({ role: e.target.value as Role })}>
                        {!form.role && <option value="">Kies een rol</option>}
                        {Object.entries(ROLE_LABELS).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </NativeSelect.Field>
                      <NativeSelect.Indicator />
                    </NativeSelect.Root>
                    <Field.ErrorText>{fieldErrors.role?.[0]}</Field.ErrorText>
                  </Field.Root>
                  <Field.Root>
                    <Field.Label>Status</Field.Label>
                    <NativeSelect.Root>
                      <NativeSelect.Field
                        value={String(form.is_active)}
                        onChange={(e) => update({ is_active: e.target.value === 'true' })}
                      >
                        <option value="true">Actief</option>
                        <option value="false">Inactief</option>
                      </NativeSelect.Field>
                      <NativeSelect.Indicator />
                    </NativeSelect.Root>
                  </Field.Root>
                </SimpleGrid>
                <Field.Root required={!account} invalid={Boolean(fieldErrors.password)}>
                  <Field.Label>{account ? 'Nieuw wachtwoord' : 'Wachtwoord'}</Field.Label>
                  <Input
                    type="password"
                    autoComplete="new-password"
                    value={form.password}
                    onChange={(e) => update({ password: e.target.value })}
                  />
                  <Field.HelperText>
                    {account ? 'Laat leeg om het huidige wachtwoord te houden.' : 'Minstens 8 tekens, niet alleen cijfers.'}
                  </Field.HelperText>
                  <Field.ErrorText>{fieldErrors.password?.join(' ')}</Field.ErrorText>
                </Field.Root>
              </Stack>
            </Dialog.Body>
            <Dialog.Footer>
              <Button variant="ghost" disabled={busy} onClick={onClose}>
                Terug
              </Button>
              <Button type="submit" loading={busy}>
                {account ? 'Opslaan' : 'Account aanmaken'}
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  )
}
