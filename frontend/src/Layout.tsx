import { useState } from 'react'
import { NavLink, Outlet } from 'react-router'
import { Box, Flex, IconButton, Stack, Text } from '@chakra-ui/react'
import { LogOut, Menu, X } from 'lucide-react'
import { useAuth } from './auth'
import { PAGES } from './pages'
import { PixelLogo } from './ui'

export default function Layout() {
  const { user, logout } = useAuth()
  const pages = PAGES.filter((page) => user?.role && page.roles.includes(user.role))
  const sections = [...new Set(pages.map((page) => page.section))]
  const roleLabel = user?.role === 'admin' ? 'Admin' : 'Medewerker'
  // Op mobiel klapt het menu in tot een balk met logo en menuknop.
  const [menuOpen, setMenuOpen] = useState(false)
  const menuDisplay = { base: menuOpen ? 'flex' : 'none', md: 'flex' }

  return (
    <Flex minH="100vh" direction={{ base: 'column', md: 'row' }} bg="bg.canvas">
      <Stack
        as="nav"
        aria-label="Hoofdmenu"
        bg="sidebar.bg"
        color="sidebar.fg"
        w={{ md: '64' }}
        flexShrink={0}
        m={{ md: '3' }}
        mr={{ md: '0' }}
        rounded={{ md: '2xl' }}
        px="4"
        py={{ base: '3', md: '6' }}
        gap={{ base: '4', md: '6' }}
        position="sticky"
        top={{ base: '0', md: '3' }}
        zIndex="sticky"
        h={{ md: 'calc(100vh - 24px)' }}
      >
        <Flex align="center" gap="3" px="2">
          <PixelLogo size={32} />
          <Stack gap="0">
            <Text color="white" fontWeight="bold" fontSize="lg" letterSpacing="tight" lineHeight="1.2">
              PixelDepot
            </Text>
            <Text fontFamily="mono" fontSize="2xs" color="sidebar.label" letterSpacing="wider">
              WMS
            </Text>
          </Stack>
          <IconButton
            aria-label={menuOpen ? 'Menu sluiten' : 'Menu openen'}
            aria-expanded={menuOpen}
            display={{ md: 'none' }}
            ms="auto"
            variant="ghost"
            color="white"
            _hover={{ bg: 'sidebar.hover' }}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </IconButton>
        </Flex>

        <Stack gap="5" flex="1" overflowY="auto" display={menuDisplay}>
          {sections.map((section) => (
            <Stack key={section} gap="1">
              <Text px="3" fontFamily="mono" fontSize="2xs" letterSpacing="wider" textTransform="uppercase" color="sidebar.label">
                {section}
              </Text>
              {pages
                .filter((page) => page.section === section)
                .map(({ path, label, icon: Icon }) => (
                  <NavLink key={path} to={path} end={path === '/'} onClick={() => setMenuOpen(false)}>
                    {({ isActive }) => (
                      <Flex
                        align="center"
                        gap="3"
                        px="3"
                        py="2"
                        rounded="md"
                        fontSize="sm"
                        fontWeight={isActive ? 'semibold' : 'medium'}
                        color={isActive ? 'white' : undefined}
                        bg={isActive ? 'sidebar.active' : undefined}
                        transition="background 150ms, color 150ms"
                        _hover={{ bg: isActive ? 'sidebar.active' : 'sidebar.hover', color: 'white' }}
                      >
                        <Box as="span" display="flex" color={isActive ? 'pixel' : undefined}>
                          <Icon size={18} aria-hidden />
                        </Box>
                        {label}
                        {/* Pixelmarkering voor de actieve pagina. */}
                        {isActive && <Box ms="auto" boxSize="1.5" bg="pixel" rounded="1px" aria-hidden />}
                      </Flex>
                    )}
                  </NavLink>
                ))}
            </Stack>
          ))}
        </Stack>

        <Flex align="center" gap="3" px="2" pt="4" borderTopWidth="1px" borderColor="whiteAlpha.200" display={menuDisplay}>
          <Flex align="center" justify="center" boxSize="9" rounded="md" bg="pixel" color="ink" fontFamily="mono" fontWeight="bold" fontSize="sm">
            {user?.username.slice(0, 1).toUpperCase()}
          </Flex>
          <Box flex="1" minW="0">
            <Text color="white" fontSize="sm" fontWeight="semibold" truncate>
              {user?.username}
            </Text>
            <Text fontFamily="mono" fontSize="2xs" textTransform="uppercase" letterSpacing="wider" color="sidebar.label">
              {roleLabel}
            </Text>
          </Box>
          <IconButton
            aria-label="Uitloggen"
            title="Uitloggen"
            size="sm"
            variant="ghost"
            color="sidebar.fg"
            _hover={{ bg: 'sidebar.hover', color: 'white' }}
            onClick={logout}
          >
            <LogOut size={18} />
          </IconButton>
        </Flex>
      </Stack>

      <Box as="main" flex="1" minW="0" px={{ base: '4', md: '8' }} py={{ base: '6', md: '8' }}>
        <Box maxW="7xl" mx="auto">
          <Outlet />
        </Box>
      </Box>
    </Flex>
  )
}
