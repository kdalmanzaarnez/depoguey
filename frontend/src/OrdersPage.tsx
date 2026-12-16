import { Link as RouterLink } from 'react-router'
import { Button, Flex, Heading, Stack, Text } from '@chakra-ui/react'

// shortcut: alleen de knop naar het orderformulier (US-07); zoeken en de orderlijst komen met US-06.
export default function OrdersPage() {
  return (
    <Stack gap="6">
      <Flex justify="space-between" align="center" gap="4" wrap="wrap">
        <Heading size="xl">Orders</Heading>
        <Button asChild>
          <RouterLink to="/orders/new">Nieuwe order</RouterLink>
        </Button>
      </Flex>
      <Text color="fg.muted">Het orderoverzicht wordt nog gebouwd.</Text>
    </Stack>
  )
}
