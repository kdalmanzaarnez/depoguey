import type { ReactNode } from 'react'
import { Box, Flex, Grid, Heading, Stack, Text } from '@chakra-ui/react'

// Gedeelde bouwstenen voor de huisstijl: paginakop, paneel met kleine kapitalen en KPI-tegels.

// Een 'P' van pixels met een losse limoen pixel: het eigen beeldmerk van PixelDepot.
const LOGO_PIXELS = [
  [0, 0], [1, 0], [2, 0],
  [0, 1], [3, 1],
  [0, 2], [1, 2], [2, 2],
  [0, 3],
  [0, 4],
]

export function PixelLogo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 30 30" aria-hidden>
      <rect width="30" height="30" rx="7" fill="#5530e0" />
      {LOGO_PIXELS.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={7 + x * 4} y={5 + y * 4} width="3.4" height="3.4" rx="0.6" fill="white" />
      ))}
      <rect x={19} y={21} width="3.4" height="3.4" rx="0.6" fill="#c6f432" />
    </svg>
  )
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <Text fontFamily="mono" fontSize="2xs" fontWeight="medium" letterSpacing="wider" textTransform="uppercase" color="fg.muted">
      {children}
    </Text>
  )
}

export function PageHeader({
  title,
  subtitle,
  actions,
  badge,
}: {
  title: ReactNode
  subtitle?: ReactNode
  actions?: ReactNode
  badge?: ReactNode
}) {
  return (
    <Flex justify="space-between" align={{ base: 'start', md: 'center' }} gap="4" wrap="wrap">
      <Stack gap="1">
        <Flex align="center" gap="3" wrap="wrap">
          <Heading as="h1" size="2xl" fontWeight="semibold" letterSpacing="tight">
            {title}
          </Heading>
          {badge}
        </Flex>
        {subtitle && <Text color="fg.muted">{subtitle}</Text>}
      </Stack>
      {actions && (
        <Flex gap="2" wrap="wrap">
          {actions}
        </Flex>
      )}
    </Flex>
  )
}

export function Panel({
  eyebrow,
  title,
  actions,
  children,
  flush = false,
}: {
  eyebrow?: ReactNode
  title?: ReactNode
  actions?: ReactNode
  children: ReactNode
  /** Zonder binnenmarge, voor tabellen die tot de rand lopen. */
  flush?: boolean
}) {
  const hasHeader = eyebrow || title || actions
  return (
    <Box bg="bg.panel" borderWidth="1px" borderColor="border" rounded="xl" overflow="hidden">
      {hasHeader && (
        <Flex justify="space-between" align="center" gap="3" px="6" pt="5" pb={flush ? '4' : '0'} wrap="wrap">
          <Stack gap="1">
            {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
            {title && (
              <Heading as="h2" size="md" fontWeight="semibold">
                {title}
              </Heading>
            )}
          </Stack>
          {actions}
        </Flex>
      )}
      <Box p={flush ? '0' : '6'} borderTopWidth={flush && hasHeader ? '1px' : '0'} borderColor="border">
        {children}
      </Box>
    </Box>
  )
}

/** Een rij KPI-tegels in één paneel met dunne scheidingslijnen; op mobiel twee per rij. */
export function StatRow({ children }: { children: ReactNode }) {
  return (
    <Grid
      templateColumns={{ base: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' }}
      gap="px"
      bg="border"
      borderWidth="1px"
      borderColor="border"
      rounded="xl"
      overflow="hidden"
    >
      {children}
    </Grid>
  )
}

export function StatTile({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <Stack gap="2" px={{ base: '4', md: '6' }} py="5" bg="bg.panel">
      <Eyebrow>{label}</Eyebrow>
      <Text as="div" fontSize={{ base: '2xl', md: '3xl' }} fontWeight="bold" letterSpacing="tight" lineHeight="1">
        {value}
      </Text>
      {hint && (
        <Text fontSize="xs" color="fg.muted">
          {hint}
        </Text>
      )}
    </Stack>
  )
}
