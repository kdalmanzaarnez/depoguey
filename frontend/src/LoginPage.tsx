import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { Alert, Button, Card, Center, Field, Heading, Input, Stack } from '@chakra-ui/react'
import { useAuth } from './auth'

export default function LoginPage() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/'
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (user) return <Navigate to={from} replace />

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      await login(username, password)
      navigate(from, { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Inloggen mislukt.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Center minH="100vh" bg="bg.muted" px="4">
      <Card.Root as="form" onSubmit={submit} w="full" maxW="sm">
        <Card.Body>
          <Stack gap="4">
            <Heading size="lg">PixelDepot WMS</Heading>
            {error && (
              <Alert.Root status="error">
                <Alert.Indicator />
                <Alert.Title>{error}</Alert.Title>
              </Alert.Root>
            )}
            <Field.Root required>
              <Field.Label>Gebruikersnaam</Field.Label>
              <Input autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} />
            </Field.Root>
            <Field.Root required>
              <Field.Label>Wachtwoord</Field.Label>
              <Input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field.Root>
            <Button type="submit" loading={busy}>
              Inloggen
            </Button>
          </Stack>
        </Card.Body>
      </Card.Root>
    </Center>
  )
}
