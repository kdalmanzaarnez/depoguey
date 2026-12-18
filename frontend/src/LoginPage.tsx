import { useState, type FormEvent } from 'react'
import { Navigate, useLocation } from 'react-router'
import { Alert, Box, Button, Field, Flex, Heading, Input, Stack, Text } from '@chakra-ui/react'
import { riseIn } from './motion'
import { Logo } from './ui'
import { useAuth } from './auth'
import { canOpen } from './pages'

export default function LoginPage() {
  const { user, login } = useAuth()
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/'
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // Na uitloggen kan een andere rol inloggen: ga alleen terug naar een pagina die deze gebruiker mag openen.
  if (user) return <Navigate to={canOpen(user.role, from) ? from : '/'} replace />

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      await login(username, password)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Inloggen mislukt.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Flex minH="100vh" bg="bg.canvas">
      {/* Merkpaneel met langzaam bewegende kleurvlekken; verborgen op mobiel. */}
      <Flex
        hideBelow="lg"
        flex="1"
        position="relative"
        overflow="hidden"
        bgGradient="to-br"
        gradientFrom="brand.700"
        gradientTo="brand.950"
        color="white"
        direction="column"
        justify="space-between"
        p="12"
      >
        <Box position="absolute" top="-10rem" right="-10rem" boxSize="32rem" rounded="full" bg="brand.400" opacity="0.35" filter="blur(80px)" animation="drift 18s ease-in-out infinite" aria-hidden />
        <Box position="absolute" bottom="-12rem" left="-6rem" boxSize="30rem" rounded="full" bg="brand.300" opacity="0.25" filter="blur(90px)" animation="drift 24s ease-in-out infinite reverse" aria-hidden />
        <Flex align="center" gap="3" position="relative" {...riseIn(0)}>
          <Logo size={44} />
          <Text fontFamily="heading" fontSize="2xl" fontWeight="semibold">
            PixelDepot
          </Text>
        </Flex>
        <Stack gap="4" position="relative" maxW="md" {...riseIn(2)}>
          <Heading fontSize="5xl" fontWeight="semibold" lineHeight="1.05" letterSpacing="-0.02em">
            Het magazijn, rustig overzichtelijk.
          </Heading>
          <Text color="whiteAlpha.800" fontSize="lg">
            Voorraad per vak, orders en klanten op één plek.
          </Text>
        </Stack>
        <Text position="relative" color="whiteAlpha.700" fontSize="sm">
          Warehouse Management System
        </Text>
      </Flex>

      <Flex flex="1" align="center" justify="center" px="6" py="12">
        <Stack as="form" onSubmit={submit} gap="6" w="full" maxW="sm" {...riseIn(1)}>
          <Stack gap="3">
            <Box hideFrom="lg">
              <Logo size={44} />
            </Box>
            <Heading fontSize="4xl" fontWeight="semibold" letterSpacing="-0.02em">
              Welkom terug
            </Heading>
            <Text color="fg.muted">Log in met je PixelDepot-account.</Text>
          </Stack>
          {error && (
            <Alert.Root status="error" rounded="xl">
              <Alert.Indicator />
              <Alert.Title>{error}</Alert.Title>
            </Alert.Root>
          )}
          <Field.Root required>
            <Field.Label>Gebruikersnaam</Field.Label>
            <Input
              size="lg"
              rounded="xl"
              bg="white"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </Field.Root>
          <Field.Root required>
            <Field.Label>Wachtwoord</Field.Label>
            <Input
              size="lg"
              rounded="xl"
              bg="white"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field.Root>
          <Button
            type="submit"
            loading={busy}
            size="lg"
            rounded="xl"
            transition="transform 200ms, box-shadow 200ms"
            _hover={{ transform: 'translateY(-1px)', boxShadow: '0 10px 24px -10px rgba(0, 121, 107, 0.7)' }}
          >
            Inloggen
          </Button>
        </Stack>
      </Flex>
    </Flex>
  )
}
