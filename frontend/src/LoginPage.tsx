import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { Alert, Box, Button, Card, Center, Field, Heading, Input, Stack, Text } from '@chakra-ui/react'
import { PixelLogo } from './ui'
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
    <Center
      minH="100vh"
      bg="ink"
      px="4"
      position="relative"
      overflow="hidden"
      backgroundImage="radial-gradient(circle, rgba(198, 244, 50, 0.12) 1px, transparent 1px)"
      backgroundSize="20px 20px"
    >
      {/* Zachte gloed achter het formulier, in de merkkleuren. */}
      <Box
        position="absolute"
        boxSize="40rem"
        rounded="full"
        bgGradient="radial-gradient(circle, {colors.brand.800} 0%, transparent 65%)"
        opacity="0.6"
        aria-hidden
      />
      <Card.Root as="form" onSubmit={submit} w="full" maxW="sm" position="relative" boxShadow="2xl">
        <Card.Body p="8">
          <Stack gap="5">
            <Stack gap="3" mb="2">
              <PixelLogo size={40} />
              <Heading size="xl" fontWeight="semibold" letterSpacing="tight">
                Inloggen bij PixelDepot
              </Heading>
              <Text color="fg.muted" fontFamily="mono" fontSize="xs" textTransform="uppercase" letterSpacing="wider">
                Warehouse Management System
              </Text>
            </Stack>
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
            <Button type="submit" loading={busy} size="lg" mt="2">
              Inloggen
            </Button>
          </Stack>
        </Card.Body>
      </Card.Root>
    </Center>
  )
}
