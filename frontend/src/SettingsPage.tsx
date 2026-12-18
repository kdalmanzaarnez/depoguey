import { useEffect, useState } from 'react'
import { Alert, Badge, Button, Card, Center, Flex, Spinner, Stack, Table, Text } from '@chakra-ui/react'
import { Plus } from 'lucide-react'
import { useNavigate } from 'react-router'
import AccountDialog from './AccountDialog'
import { ROLE_LABELS, type Account } from './accounts'
import { api } from './api'
import { useAuth } from './auth'
import { ConfirmDialog, PageHeader } from './ui'

type Notice = { status: 'success' | 'info' | 'error'; text: string }

// US-16: een admin beheert hier accounts en rollen.
export default function SettingsPage() {
  const { user, refresh } = useAuth()
  const navigate = useNavigate()
  const [accounts, setAccounts] = useState<Account[] | null>(null)
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState<Notice | null>(null)
  // 'new' opent een leeg formulier.
  const [editing, setEditing] = useState<Account | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Account | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    api<Account[]>('/settings/users/', { signal: controller.signal }).then(setAccounts, (err: unknown) => {
      if (controller.signal.aborted) return
      setLoadError(err instanceof Error ? err.message : 'Kon accounts niet laden.')
    })
    return () => controller.abort()
  }, [])

  // Het eigen account is gewijzigd: menu en rechten moeten meteen kloppen.
  async function refreshOwnAccount(stillAdmin: boolean) {
    if (!stillAdmin) navigate('/', { replace: true })
    await refresh()
  }

  async function handleSaved(saved: Account) {
    setAccounts((current) =>
      [...(current ?? []).filter((account) => account.id !== saved.id), saved].sort((a, b) =>
        a.username.localeCompare(b.username),
      ),
    )
    setNotice({ status: 'success', text: `Account ${saved.username} is ${editing === 'new' ? 'aangemaakt' : 'bijgewerkt'}.` })
    setEditing(null)
    if (saved.id === user?.id) await refreshOwnAccount(saved.is_active && saved.role === 'admin')
  }

  async function handleDelete() {
    if (!deleting) return
    setBusy(true)
    setNotice(null)
    try {
      const kept = await api<(Account & { detail: string }) | undefined>(`/settings/users/${deleting.id}/`, {
        method: 'DELETE',
      })
      setAccounts((current) =>
        (current ?? []).flatMap((account) => (account.id !== deleting.id ? [account] : kept ? [kept] : [])),
      )
      setNotice(
        kept
          ? { status: 'info', text: kept.detail }
          : { status: 'success', text: `Account ${deleting.username} is verwijderd.` },
      )
      if (deleting.id === user?.id) await refreshOwnAccount(false)
    } catch (err: unknown) {
      setNotice({ status: 'error', text: err instanceof Error ? err.message : 'Verwijderen mislukt.' })
    } finally {
      setBusy(false)
      setDeleting(null)
    }
  }

  return (
    <Stack gap="6">
      <PageHeader
        title="Accounts en rollen"
        subtitle="Bepaal wie er kan inloggen en met welke rechten."
        actions={
          <Button
            size="sm"
            onClick={() => {
              setNotice(null)
              setEditing('new')
            }}
          >
            <Plus size={16} /> Nieuw account
          </Button>
        }
      />

      {notice && (
        <Alert.Root status={notice.status}>
          <Alert.Indicator />
          <Alert.Title>{notice.text}</Alert.Title>
        </Alert.Root>
      )}

      {loadError ? (
        <Alert.Root status="error">
          <Alert.Indicator />
          <Alert.Title>{loadError}</Alert.Title>
        </Alert.Root>
      ) : !accounts ? (
        <Center py="12">
          <Spinner />
        </Center>
      ) : (
        <Card.Root>
          <Card.Body p="0">
            <Table.ScrollArea>
              <Table.Root>
                <Table.Header>
                  <Table.Row>
                    <Table.ColumnHeader>Gebruikersnaam</Table.ColumnHeader>
                    <Table.ColumnHeader hideBelow="md">Naam</Table.ColumnHeader>
                    <Table.ColumnHeader>Rol</Table.ColumnHeader>
                    <Table.ColumnHeader hideBelow="sm">Status</Table.ColumnHeader>
                    <Table.ColumnHeader textAlign="end">Acties</Table.ColumnHeader>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {accounts.map((account) => (
                    <Table.Row key={account.id}>
                      <Table.Cell fontWeight="medium">
                        {account.username}
                        {account.id === user?.id && (
                          <Text as="span" color="fg.muted" fontWeight="normal">
                            {' '}
                            (jij)
                          </Text>
                        )}
                      </Table.Cell>
                      <Table.Cell hideBelow="md">{`${account.first_name} ${account.last_name}`.trim() || '–'}</Table.Cell>
                      <Table.Cell>{account.role ? ROLE_LABELS[account.role] : 'Geen rol'}</Table.Cell>
                      <Table.Cell hideBelow="sm">
                        <Badge colorPalette={account.is_active ? 'green' : 'gray'}>
                          {account.is_active ? 'Actief' : 'Inactief'}
                        </Badge>
                      </Table.Cell>
                      <Table.Cell>
                        <Flex gap="2" justify="flex-end">
                          <Button
                            size="xs"
                            variant="outline"
                            aria-label={`${account.username} wijzigen`}
                            onClick={() => {
                              setNotice(null)
                              setEditing(account)
                            }}
                          >
                            Wijzigen
                          </Button>
                          <Button
                            size="xs"
                            variant="outline"
                            colorPalette="red"
                            aria-label={`${account.username} verwijderen`}
                            onClick={() => {
                              setNotice(null)
                              setDeleting(account)
                            }}
                          >
                            Verwijderen
                          </Button>
                        </Flex>
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table.Root>
            </Table.ScrollArea>
          </Card.Body>
        </Card.Root>
      )}

      {editing && (
        <AccountDialog
          account={editing === 'new' ? null : editing}
          onSaved={handleSaved}
          onClose={() => setEditing(null)}
        />
      )}
      <ConfirmDialog
        open={deleting !== null}
        title="Account verwijderen?"
        description={`${deleting?.username ?? ''} kan daarna niet meer inloggen. Heeft dit account een geschiedenis, zoals orders, dan wordt het gedeactiveerd en blijven de gegevens bewaard.`}
        confirmLabel="Verwijderen"
        danger
        busy={busy}
        onConfirm={handleDelete}
        onClose={() => setDeleting(null)}
      />
    </Stack>
  )
}
