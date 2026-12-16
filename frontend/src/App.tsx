import type { ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router'
import { Center, Heading, Spinner, Stack, Text } from '@chakra-ui/react'
import { useAuth, type Role } from './auth'
import Layout from './Layout'
import LoginPage from './LoginPage'
import { PAGES } from './pages'
import ProductDetailPage from './ProductDetailPage'
import ProductsPage from './ProductsPage'
import CustomersPage from './CustomersPage'
import CustomerDetailPage from './CustomerDetailPage'
import OrdersPage from './OrdersPage'
import OrderFormPage from './OrderFormPage'
import OrderDetailPage from './OrderDetailPage'
import DashboardPage from './DashboardPage'
import ReportsPage from './ReportsPage'

function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <Center minH="100vh">
        <Spinner />
      </Center>
    )
  }
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />
  if (!user.role || !roles.includes(user.role)) return <Message title="Geen toegang" text="Je hebt geen rechten voor deze pagina." />
  return children
}

function Message({ title, text }: { title: string; text: string }) {
  return (
    <Stack gap="2">
      <Heading size="xl">{title}</Heading>
      <Text color="fg.muted">{text}</Text>
    </Stack>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          element={
            <RequireRole roles={['employee', 'admin']}>
              <Layout />
            </RequireRole>
          }
        >
          {PAGES.filter((page) => !['/', '/products', '/customers', '/orders', '/reports'].includes(page.path)).map((page) => (
            <Route
              key={page.path}
              path={page.path}
              element={
                <RequireRole roles={page.roles}>
                  {/* shortcut: placeholder per pagina, de echte schermen komen met hun eigen story */}
                  <Message title={page.label} text="Dit scherm wordt nog gebouwd." />
                </RequireRole>
              }
            />
          ))}
          <Route
            path="/"
            element={
              <RequireRole roles={['employee', 'admin']}>
                <DashboardPage />
              </RequireRole>
            }
          />
          <Route
            path="/products"
            element={
              <RequireRole roles={['employee', 'admin']}>
                <ProductsPage />
              </RequireRole>
            }
          />
          <Route
            path="/products/:id"
            element={
              <RequireRole roles={['employee', 'admin']}>
                <ProductDetailPage />
              </RequireRole>
            }
          />
          <Route
            path="/customers"
            element={
              <RequireRole roles={['employee', 'admin']}>
                <CustomersPage />
              </RequireRole>
            }
          />
          <Route
            path="/customers/:id"
            element={
              <RequireRole roles={['employee', 'admin']}>
                <CustomerDetailPage />
              </RequireRole>
            }
          />
          <Route
            path="/orders"
            element={
              <RequireRole roles={['employee', 'admin']}>
                <OrdersPage />
              </RequireRole>
            }
          />
          <Route
            path="/orders/new"
            element={
              <RequireRole roles={['employee', 'admin']}>
                <OrderFormPage />
              </RequireRole>
            }
          />
          <Route
            path="/orders/:id"
            element={
              <RequireRole roles={['employee', 'admin']}>
                <OrderDetailPage />
              </RequireRole>
            }
          />
          <Route
            path="/reports"
            element={
              <RequireRole roles={['admin']}>
                <ReportsPage />
              </RequireRole>
            }
          />
          <Route path="*" element={<Message title="Niet gevonden" text="Deze pagina bestaat niet." />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
