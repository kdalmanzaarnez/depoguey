import { NavLink, Outlet } from 'react-router'
import { Box, Button, Flex, Stack, Text } from '@chakra-ui/react'
import { useAuth } from './auth'
import { PAGES } from './pages'

export default function Layout() {
  const { user, logout } = useAuth()
  const pages = PAGES.filter((page) => user?.role && page.roles.includes(user.role))

  return (
    <Flex minH="100vh" direction={{ base: 'column', md: 'row' }}>
      <Stack as="nav" aria-label="Hoofdmenu" bg="gray.800" color="white" p="4" gap="1" w={{ md: '56' }}>
        <Text fontWeight="bold" mb="3">
          PixelDepot WMS
        </Text>
        {pages.map((page) => (
          <NavLink key={page.path} to={page.path} end={page.path === '/'}>
            {({ isActive }) => (
              <Box px="3" py="2" rounded="md" bg={isActive ? 'whiteAlpha.300' : undefined} _hover={{ bg: 'whiteAlpha.200' }}>
                {page.label}
              </Box>
            )}
          </NavLink>
        ))}
        <Box flex="1" />
        <Text fontSize="sm" color="gray.300">
          {user?.username} · {user?.role === 'admin' ? 'Admin' : 'Medewerker'}
        </Text>
        <Button size="sm" variant="outline" colorPalette="gray" color="white" onClick={logout}>
          Uitloggen
        </Button>
      </Stack>
      <Box as="main" flex="1" p={{ base: '4', md: '8' }} bg="bg.muted">
        <Outlet />
      </Box>
    </Flex>
  )
}
