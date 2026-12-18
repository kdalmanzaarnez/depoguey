import { useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { Box, Flex, IconButton, Menu, Portal, Stack, Text, Tooltip } from '@chakra-ui/react'
import { ChevronDown, Ellipsis, EllipsisVertical, LogOut, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { useAuth } from './auth'
import { PAGES, type Page } from './pages'
import { Logo } from './ui'

const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'
const COLLAPSED_KEY = 'pixeldepot.sidebar.collapsed'

const GLASS = {
  bg: 'bg.glass',
  backdropFilter: 'blur(18px) saturate(1.5)',
  borderWidth: '1px',
  borderColor: 'whiteAlpha.800',
  boxShadow: '0 10px 30px -12px rgba(28, 25, 23, 0.18)',
} as const

/** Twee zachte kleurvlekken die langzaam bewegen achter de inhoud. */
function Backdrop() {
  return (
    <Box position="fixed" inset="0" zIndex="0" pointerEvents="none" overflow="hidden" aria-hidden>
      <Box position="absolute" top="-12rem" left="10rem" boxSize="34rem" rounded="full" bg="brand.200" opacity="0.4" filter="blur(90px)" animation="drift 22s ease-in-out infinite" />
      <Box position="absolute" bottom="-14rem" right="-10rem" boxSize="36rem" rounded="full" bg="accent.100" opacity="0.7" filter="blur(100px)" animation="drift 28s ease-in-out infinite reverse" />
    </Box>
  )
}

/** Eén menu-item; ingeklapt alleen het icoon met een tooltip. */
function SideLink({ page, collapsed }: { page: Page; collapsed: boolean }) {
  const Icon = page.icon
  const link = (
    <NavLink to={page.path} end={page.path === '/'} aria-label={collapsed ? page.label : undefined}>
      {({ isActive }) => (
        <Flex
          align="center"
          justify={collapsed ? 'center' : 'start'}
          gap="3"
          h="10"
          px={collapsed ? '0' : '3'}
          w={collapsed ? '10' : 'full'}
          mx={collapsed ? 'auto' : '0'}
          rounded="xl"
          fontSize="sm"
          fontWeight={isActive ? 'semibold' : 'medium'}
          color={isActive ? 'white' : 'whiteAlpha.800'}
          bg={isActive ? 'whiteAlpha.200' : 'transparent'}
          boxShadow={isActive ? 'inset 0 0 0 1px rgba(255,255,255,0.12)' : undefined}
          transition="background 200ms, color 200ms"
          _hover={{ bg: isActive ? 'whiteAlpha.200' : 'whiteAlpha.100', color: 'white' }}
        >
          <Box as="span" display="flex" flexShrink={0}>
            <Icon size={18} aria-hidden />
          </Box>
          {!collapsed && (
            <Text as="span" truncate>
              {page.label}
            </Text>
          )}
        </Flex>
      )}
    </NavLink>
  )
  if (!collapsed) return link
  return (
    <Tooltip.Root positioning={{ placement: 'right' }} openDelay={150}>
      <Tooltip.Trigger asChild>
        <Box>{link}</Box>
      </Tooltip.Trigger>
      <Portal>
        <Tooltip.Positioner>
          <Tooltip.Content>{page.label}</Tooltip.Content>
        </Tooltip.Positioner>
      </Portal>
    </Tooltip.Root>
  )
}

function Sidebar({ pages, collapsed, onToggle }: { pages: Page[]; collapsed: boolean; onToggle: () => void }) {
  const { user, logout } = useAuth()
  const sections = [...new Set(pages.map((page) => page.section))]
  const [closed, setClosed] = useState<Record<string, boolean>>({})
  const roleLabel = user?.role === 'admin' ? 'Admin' : 'Medewerker'
  const initials = (user?.username ?? '?').slice(0, 2).toUpperCase()

  return (
    <Flex
      as="aside"
      hideBelow="md"
      direction="column"
      position="fixed"
      top="3"
      bottom="3"
      left="3"
      zIndex="sticky"
      w={collapsed ? '16' : '64'}
      transition={`width 300ms ${EASE}`}
      rounded="3xl"
      bgGradient="to-b"
      gradientFrom="brand.800"
      gradientTo="brand.950"
      color="white"
      boxShadow="0 20px 40px -20px rgba(3, 35, 26, 0.6)"
      overflow="hidden"
      animation={`slide-from-left 500ms ${EASE} both, fade-in 500ms both`}
    >
      <Flex align="center" justify={collapsed ? 'center' : 'space-between'} gap="2" px={collapsed ? '0' : '4'} pt="5" pb="4" direction={collapsed ? 'column' : 'row'}>
        <NavLink to="/" aria-label="Naar het dashboard">
          <Flex align="center" gap="3">
            <Logo size={collapsed ? 36 : 38} />
            {!collapsed && (
              <Text fontFamily="heading" fontSize="xl" fontWeight="semibold" whiteSpace="nowrap">
                PixelDepot
              </Text>
            )}
          </Flex>
        </NavLink>
        <IconButton
          aria-label={collapsed ? 'Menu uitklappen' : 'Menu inklappen'}
          title={collapsed ? 'Menu uitklappen' : 'Menu inklappen'}
          size="sm"
          variant="ghost"
          rounded="full"
          color="white"
          bg="whiteAlpha.100"
          _hover={{ bg: 'whiteAlpha.200' }}
          onClick={onToggle}
        >
          {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
        </IconButton>
      </Flex>

      <Stack as="nav" aria-label="Hoofdmenu" flex="1" gap={collapsed ? '0' : '3'} px={collapsed ? '0' : '3'} overflowY="auto" overflowX="hidden">
        {sections.map((section, index) => {
          const open = !closed[section]
          const items = pages.filter((page) => page.section === section)
          if (collapsed) {
            return (
              <Stack key={section} gap="1" py="3" borderTopWidth={index ? '1px' : '0'} borderColor="whiteAlpha.200" mx="3">
                {items.map((page) => (
                  <SideLink key={page.path} page={page} collapsed />
                ))}
              </Stack>
            )
          }
          return (
            <Stack key={section} gap="1">
              <Flex
                as="button"
                align="center"
                justify="space-between"
                px="3"
                py="1"
                fontSize="2xs"
                fontWeight="semibold"
                letterSpacing="widest"
                textTransform="uppercase"
                color="whiteAlpha.600"
                cursor="pointer"
                aria-expanded={open}
                _hover={{ color: 'whiteAlpha.900' }}
                onClick={() => setClosed((prev) => ({ ...prev, [section]: open }))}
              >
                {section}
                <Box as="span" display="flex" transform={open ? 'rotate(0deg)' : 'rotate(-90deg)'} transition={`transform 250ms ${EASE}`}>
                  <ChevronDown size={14} aria-hidden />
                </Box>
              </Flex>
              {/* Inklappen met een hoogte-animatie via grid-template-rows. */}
              <Box display="grid" gridTemplateRows={open ? '1fr' : '0fr'} transition={`grid-template-rows 300ms ${EASE}`}>
                <Stack gap="1" overflow="hidden" minH="0">
                  {items.map((page) => (
                    <SideLink key={page.path} page={page} collapsed={false} />
                  ))}
                </Stack>
              </Box>
            </Stack>
          )
        })}
      </Stack>

      <Flex
        align="center"
        justify={collapsed ? 'center' : 'start'}
        gap="3"
        m="3"
        p={collapsed ? '1' : '2'}
        rounded="2xl"
        bg="whiteAlpha.100"
      >
        <Flex align="center" justify="center" boxSize="9" rounded="full" bg="accent.fg" color="white" fontSize="sm" fontWeight="bold" flexShrink={0} title={collapsed ? `${user?.username} · ${roleLabel}` : undefined}>
          {initials}
        </Flex>
        {!collapsed && (
          <>
            <Box flex="1" minW="0">
              <Text fontSize="sm" fontWeight="semibold" truncate>
                {user?.username}
              </Text>
              <Text fontSize="xs" color="whiteAlpha.700">
                {roleLabel}
              </Text>
            </Box>
            <Menu.Root positioning={{ placement: 'top-end' }}>
              <Menu.Trigger asChild>
                <IconButton aria-label="Accountmenu" size="sm" variant="ghost" rounded="full" color="white" _hover={{ bg: 'whiteAlpha.200' }}>
                  <EllipsisVertical size={18} />
                </IconButton>
              </Menu.Trigger>
              <Portal>
                <Menu.Positioner>
                  <Menu.Content rounded="2xl" p="2" minW="48">
                    <Menu.Item value="logout" rounded="lg" onSelect={logout}>
                      <LogOut size={16} /> Uitloggen
                    </Menu.Item>
                  </Menu.Content>
                </Menu.Positioner>
              </Portal>
            </Menu.Root>
          </>
        )}
      </Flex>
    </Flex>
  )
}

function TabLink({ page }: { page: Page }) {
  const Icon = page.icon
  return (
    <NavLink to={page.path} end={page.path === '/'} style={{ flex: 1 }}>
      {({ isActive }) => (
        <Stack align="center" gap="1" py="2" color={isActive ? 'brand.fg' : 'fg.muted'} transition="color 200ms">
          <Flex align="center" justify="center" h="8" w="12" rounded="full" bg={isActive ? 'brand.muted' : 'transparent'} transition="background 250ms">
            <Icon size={20} aria-hidden />
          </Flex>
          <Text fontSize="2xs" fontWeight={isActive ? 'semibold' : 'medium'}>
            {page.label}
          </Text>
        </Stack>
      )}
    </NavLink>
  )
}

/** Mobiel: glazen balk bovenaan en een tabbalk onderaan (maximaal vijf tabs, de rest onder 'Meer'). */
function MobileNav({ pages }: { pages: Page[] }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const tabs = pages.filter((page) => page.section !== 'Beheer')
  const more = pages.filter((page) => page.section === 'Beheer')

  return (
    <>
      <Box hideFrom="md" position="sticky" top="2" zIndex="sticky" px="3">
        <Flex {...GLASS} align="center" rounded="full" p="2" animation={`slide-from-top 500ms ${EASE} both`}>
          <NavLink to="/" aria-label="Naar het dashboard">
            <Flex align="center" gap="3">
              <Logo size={40} />
              <Text fontFamily="heading" fontWeight="semibold" fontSize="xl">
                PixelDepot
              </Text>
            </Flex>
          </NavLink>
          <Menu.Root positioning={{ placement: 'bottom-end' }}>
            <Menu.Trigger asChild>
              <Flex as="button" aria-label="Accountmenu" ms="auto" align="center" justify="center" boxSize="10" rounded="full" bg="accent.fg" color="white" fontWeight="bold" fontSize="sm" cursor="pointer">
                {(user?.username ?? '?').slice(0, 2).toUpperCase()}
              </Flex>
            </Menu.Trigger>
            <Portal>
              <Menu.Positioner>
                <Menu.Content rounded="2xl" p="2" minW="48">
                  <Menu.Item value="logout" rounded="lg" onSelect={logout}>
                    <LogOut size={16} /> Uitloggen
                  </Menu.Item>
                </Menu.Content>
              </Menu.Positioner>
            </Portal>
          </Menu.Root>
        </Flex>
      </Box>

      <Flex as="nav" aria-label="Hoofdmenu" hideFrom="md" position="fixed" bottom="3" left="3" right="3" zIndex="sticky" rounded="3xl" px="2" {...GLASS} animation={`slide-from-bottom 500ms ${EASE} both`}>
        {tabs.map((page) => (
          <TabLink key={page.path} page={page} />
        ))}
        {more.length > 0 && (
          <Menu.Root positioning={{ placement: 'top-end' }}>
            <Menu.Trigger asChild>
              <Stack as="button" flex="1" align="center" gap="1" py="2" cursor="pointer" color={more.some((page) => pathname.startsWith(page.path)) ? 'brand.fg' : 'fg.muted'}>
                <Flex align="center" justify="center" h="8" w="12" rounded="full">
                  <Ellipsis size={20} aria-hidden />
                </Flex>
                <Text fontSize="2xs" fontWeight="medium">
                  Meer
                </Text>
              </Stack>
            </Menu.Trigger>
            <Portal>
              <Menu.Positioner>
                <Menu.Content rounded="2xl" p="2" minW="48">
                  {more.map(({ path, label, icon: Icon }) => (
                    <Menu.Item key={path} value={path} rounded="lg" onSelect={() => navigate(path)}>
                      <Icon size={16} /> {label}
                    </Menu.Item>
                  ))}
                </Menu.Content>
              </Menu.Positioner>
            </Portal>
          </Menu.Root>
        )}
      </Flex>
    </>
  )
}

export default function Layout() {
  const { user } = useAuth()
  const { pathname } = useLocation()
  const pages = PAGES.filter((page) => user?.role && page.roles.includes(user.role))
  // De keuze in- of uitgeklapt blijft bewaard in de browser.
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSED_KEY) === '1')

  function toggle() {
    setCollapsed((value) => {
      localStorage.setItem(COLLAPSED_KEY, value ? '0' : '1')
      return !value
    })
  }

  return (
    <Box minH="100vh" position="relative">
      <Backdrop />
      <Sidebar pages={pages} collapsed={collapsed} onToggle={toggle} />
      <MobileNav pages={pages} />

      {/* key op het pad: elke pagina speelt opnieuw haar binnenkomst-animatie af. */}
      <Box
        as="main"
        key={pathname}
        position="relative"
        zIndex="1"
        ms={{ base: '0', md: collapsed ? 'calc(4rem + 0.75rem)' : 'calc(16rem + 0.75rem)' }}
        transition={`margin 300ms ${EASE}`}
        px={{ base: '4', md: '8' }}
        pt={{ base: '6', md: '8' }}
        pb={{ base: '28', md: '10' }}
      >
        <Box maxW="1600px" mx="auto">
          <Outlet />
        </Box>
      </Box>
    </Box>
  )
}
