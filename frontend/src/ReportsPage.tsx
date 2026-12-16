import { useEffect, useState } from 'react'
import { Link as RouterLink } from 'react-router'
import { Alert, Center, Heading, Link, Spinner, Stack, Table, Text } from '@chakra-ui/react'
import { api } from './api'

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
      <Stack gap="1">
        <Heading size="xl">Verkooprapport</Heading>
        <Text color="fg.muted">De vijf producten met de meeste verkochte stuks in verzonden orders.</Text>
      </Stack>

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
        <Table.ScrollArea>
          <Table.Root>
            <Table.Header>
              <Table.Row>
                <Table.ColumnHeader width="12">#</Table.ColumnHeader>
                <Table.ColumnHeader>Product</Table.ColumnHeader>
                <Table.ColumnHeader>SKU</Table.ColumnHeader>
                <Table.ColumnHeader textAlign="end">Verkochte stuks</Table.ColumnHeader>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {products.map((product, index) => (
                <Table.Row key={product.id}>
                  <Table.Cell color="fg.muted">{index + 1}</Table.Cell>
                  <Table.Cell>
                    <Link asChild color="blue.600" fontWeight="medium">
                      <RouterLink to={`/products/${product.id}`}>{product.name}</RouterLink>
                    </Link>
                  </Table.Cell>
                  <Table.Cell fontFamily="mono">{product.sku}</Table.Cell>
                  <Table.Cell textAlign="end" fontWeight="semibold">
                    {product.units_sold}
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table.Root>
        </Table.ScrollArea>
      )}
    </Stack>
  )
}
