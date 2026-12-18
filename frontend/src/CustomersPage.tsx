import { useEffect, useState } from 'react'
import { Link as RouterLink, useSearchParams } from 'react-router'
import {
  Alert,
  Badge,
  Button,
  Card,
  Center,
  Field,
  Input,
  Link,
  Spinner,
  Stack,
  Table,
  Text,
} from '@chakra-ui/react'
import { api } from './api'
import { Building2, Mail, Plus, User, Users } from 'lucide-react'
import { PageHeader, StatRow, StatTile } from './ui'
import { useFetch } from './useFetch'
import { CUSTOMER_TYPE_LABELS, type Customer } from './customers'

export default function CustomersPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const search = (searchParams.get('search') ?? '').trim()

  const [result, setResult] = useState<{ search: string; customers: Customer[]; error: string } | null>(
    null,
  )

  useEffect(() => {
    const controller = new AbortController()
    const suffix = search ? `?search=${encodeURIComponent(search)}` : ''

    api<Customer[]>(`/customers/${suffix}`, { signal: controller.signal })
      .then((customers) => setResult({ search, customers, error: '' }))
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setResult({
          search,
          customers: [],
          error: err instanceof Error ? err.message : 'Kon klanten niet laden.',
        })
      })

    return () => controller.abort()
  }, [search])

  const loading = result?.search !== search
  const customers = loading ? [] : result.customers
  const error = loading ? '' : result.error

  // Kerncijfers over alle klanten, los van de zoekterm.
  const all = useFetch<Customer[]>('/customers/')

  return (
    <Stack gap="6">
      <PageHeader
        title="Klanten"
        subtitle="Klantenkaarten zoeken, openen en bijwerken."
        actions={
          <Button asChild size="sm">
            <RouterLink to="/customers/new">
              <Plus size={16} /> Nieuwe klant
            </RouterLink>
          </Button>
        }
      />

      {all && (
        <StatRow>
          <StatTile label="Klanten" value={all.length} hint="Totaal in het systeem" icon={Users} delay={1} />
          <StatTile label="Zakelijk" value={all.filter((c) => c.type === 'business').length} hint="Bedrijven" icon={Building2} delay={2} />
          <StatTile label="Consument" value={all.filter((c) => c.type === 'consumer').length} hint="Particulieren" icon={User} delay={3} />
          <StatTile label="Met e-mailadres" value={all.filter((c) => c.email).length} hint="Bereikbaar per mail" icon={Mail} delay={4} />
        </StatRow>
      )}

      <Card.Root>
        <Card.Body>
          <Field.Root>
            <Field.Label>Zoeken</Field.Label>
            <Input
              placeholder="Zoek op naam of e-mailadres..."
              value={searchParams.get('search') ?? ''}
              onChange={(e) =>
                setSearchParams(e.target.value ? { search: e.target.value } : {}, { replace: true })
              }
            />
          </Field.Root>
        </Card.Body>
      </Card.Root>

      {error && (
        <Alert.Root status="error">
          <Alert.Indicator />
          <Alert.Title>{error}</Alert.Title>
        </Alert.Root>
      )}

      <Card.Root>
        <Card.Body p="0">
          {loading ? (
            <Center py="12">
              <Spinner />
            </Center>
          ) : customers.length === 0 ? (
            <Center py="12">
              <Text color="fg.muted">Geen klanten gevonden.</Text>
            </Center>
          ) : (
            <Table.ScrollArea>
              <Table.Root interactive>
                <Table.Header>
                  <Table.Row>
                    <Table.ColumnHeader>Naam</Table.ColumnHeader>
                    <Table.ColumnHeader hideBelow="md">E-mailadres</Table.ColumnHeader>
                    <Table.ColumnHeader>Klanttype</Table.ColumnHeader>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {customers.map((customer) => (
                    <Table.Row key={customer.id}>
                      <Table.Cell fontWeight="medium" whiteSpace="normal">
                        <Link asChild color="brand.fg">
                          <RouterLink to={`/customers/${customer.id}`}>{customer.name}</RouterLink>
                        </Link>
                        {customer.email && (
                          <Text hideFrom="md" fontSize="xs" fontWeight="normal" color="fg.muted" wordBreak="break-all">
                            {customer.email}
                          </Text>
                        )}
                      </Table.Cell>
                      <Table.Cell hideBelow="md">{customer.email || '–'}</Table.Cell>
                      <Table.Cell>
                        <Badge colorPalette={customer.type === 'business' ? 'blue' : 'gray'}>
                          {CUSTOMER_TYPE_LABELS[customer.type] ?? customer.type}
                        </Badge>
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table.Root>
            </Table.ScrollArea>
          )}
        </Card.Body>
      </Card.Root>
    </Stack>
  )
}
