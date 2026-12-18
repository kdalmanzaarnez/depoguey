import { useEffect, useState } from 'react'
import { Link as RouterLink } from 'react-router'
import { Alert, Center, Link, Spinner, Stack, Table, Text } from '@chakra-ui/react'
import { api } from './api'
import { PageHeader, Panel } from './ui'

type SoldProduct = { id: number; sku: string; name: string; units_sold: number }

// US-15: de vijf meestverkochte producten, geteld in stuks uit verzonden orders. Alleen voor admins.
export default function ReportsPage() {
  const [products, setProducts] = useState<SoldProduct[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    api<{ products: SoldProduct[] }>('/reports/sales/', { signal: controller.signal }).then(
      (data) => setProducts(data.products),
      (err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setError(err instanceof Error ? err.message : 'Kon het verkooprapport niet laden.')
      },
    )
    return () => controller.abort()
  }, [])

  return (
    <Stack gap="6">
      <PageHeader title="Verkooprapport" subtitle="De vijf producten met de meeste verkochte stuks in verzonden orders." />

      {error ? (
        <Alert.Root status="error">
          <Alert.Indicator />
          <Alert.Title>{error}</Alert.Title>
        </Alert.Root>
      ) : !products ? (
        <Center py="12">
          <Spinner />
        </Center>
      ) : products.length === 0 ? (
        <Text color="fg.muted">Er zijn nog geen verzonden orders.</Text>
      ) : (
        <Panel flush>
          <Table.ScrollArea>
            <Table.Root>
              <Table.Header>
                <Table.Row>
                  <Table.ColumnHeader width="12">#</Table.ColumnHeader>
                  <Table.ColumnHeader>Product</Table.ColumnHeader>
                  <Table.ColumnHeader hideBelow="md">SKU</Table.ColumnHeader>
                  <Table.ColumnHeader textAlign="end" whiteSpace="normal">
                    Verkochte stuks
                  </Table.ColumnHeader>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {products.map((product, index) => (
                  <Table.Row key={product.id}>
                    <Table.Cell color="fg.muted">{index + 1}</Table.Cell>
                    <Table.Cell>
                      <Link asChild color="brand.fg" fontWeight="medium">
                        <RouterLink to={`/products/${product.id}`}>{product.name}</RouterLink>
                      </Link>
                      {/* Op mobiel staat de SKU onder de naam in plaats van in een eigen kolom. */}
                      <Text hideFrom="md" fontFamily="mono" fontSize="xs" color="fg.muted">
                        {product.sku}
                      </Text>
                    </Table.Cell>
                    <Table.Cell fontFamily="mono" hideBelow="md">
                      {product.sku}
                    </Table.Cell>
                    <Table.Cell textAlign="end" fontWeight="semibold">
                      {product.units_sold}
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table.Root>
          </Table.ScrollArea>
        </Panel>
      )}
    </Stack>
  )
}
