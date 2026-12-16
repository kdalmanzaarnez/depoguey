import type { ReactNode } from 'react'
import { Box, Button, Dialog, Flex, Grid, Heading, Portal, Stack, Text } from '@chakra-ui/react'
import type { LucideIcon } from 'lucide-react'
import { riseIn, useCountUp } from './motion'

// Gedeelde bouwstenen voor de "Lagoon"-stijl: serif paginakop, zachte panelen die binnenschuiven,
// KPI-tegels die optellen. Alle beweging valt weg bij prefers-reduced-motion (zie theme.ts).

export function Logo({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden>
      <rect width="36" height="36" rx="11" fill="#00796b" />
      {/* Doos met deksel: het magazijn, met een koraal stip als 'nieuwe order'. */}
      <path d="M10 15l8-4 8 4v8l-8 4-8-4z" fill="none" stroke="white" strokeWidth="2" strokeLinejoin="round" />
      <path d="M10 15l8 4 8-4M18 19v8" fill="none" stroke="white" strokeWidth="2" strokeLinejoin="round" />
      <circle cx="27" cy="9" r="3.5" fill="#fb7c5c" />
    </svg>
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
    <Flex justify="space-between" align={{ base: 'start', md: 'end' }} gap="4" wrap="wrap" {...riseIn(0)}>
      <Stack gap="2">
        <Flex align="center" gap="3" wrap="wrap">
          <Heading as="h1" fontSize={{ base: '3xl', md: '4xl' }} fontWeight="semibold" letterSpacing="-0.02em" lineHeight="1.1">
            {title}
          </Heading>
          {badge}
        </Flex>
        {subtitle && (
          <Text color="fg.muted" fontSize={{ base: 'sm', md: 'md' }}>
            {subtitle}
          </Text>
        )}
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
  delay = 1,
  span = false,
}: {
  eyebrow?: ReactNode
  title?: ReactNode
  actions?: ReactNode
  children: ReactNode
  /** Zonder binnenmarge, voor tabellen die tot de rand lopen. */
  flush?: boolean
  /** Positie in de binnenkomst-cascade. */
  delay?: number
  /** Over twee kolommen op middelgrote schermen (bento-raster). */
  span?: boolean
}) {
  const hasHeader = eyebrow || title || actions
  return (
    <Flex
      direction="column"
      h="full"
      gridColumn={span ? { md: 'span 2', xl: 'auto' } : undefined}
      bg="white"
      rounded="3xl"
      overflow="hidden"
      boxShadow="0 1px 2px rgba(28, 25, 23, 0.04), 0 8px 24px -12px rgba(28, 25, 23, 0.12)"
      transition="box-shadow 250ms, transform 250ms cubic-bezier(0.22, 1, 0.36, 1)"
      _hover={{ boxShadow: '0 1px 2px rgba(28, 25, 23, 0.05), 0 16px 32px -14px rgba(28, 25, 23, 0.18)' }}
      {...riseIn(delay)}
    >
      {hasHeader && (
        <Flex justify="space-between" align="center" gap="3" px="6" pt="6" pb={flush ? '5' : '0'} wrap="wrap">
          <Stack gap="1">
            {eyebrow && (
              <Text fontSize="xs" fontWeight="semibold" color="coral.fg">
                {eyebrow}
              </Text>
            )}
            {title && (
              <Heading as="h2" fontSize="xl" fontWeight="semibold" letterSpacing="-0.01em">
                {title}
              </Heading>
            )}
          </Stack>
          {actions}
        </Flex>
      )}
      <Box p={flush ? '0' : '6'} flex="1">
        {children}
      </Box>
    </Flex>
  )
}

/** KPI-tegels als losse kaarten; twee per rij op mobiel, vier op desktop. */
export function StatRow({ children }: { children: ReactNode }) {
  return (
    <Grid templateColumns={{ base: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' }} gap={{ base: '3', md: '5' }}>
      {children}
    </Grid>
  )
}

export function StatTile({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'brand',
  delay = 1,
  active = false,
  onClick,
}: {
  label: string
  value: number | ReactNode
  hint?: ReactNode
  icon?: LucideIcon
  tone?: 'brand' | 'coral'
  delay?: number
  /** Geselecteerd als filter (alleen bij klikbare tegels). */
  active?: boolean
  onClick?: () => void
}) {
  const counted = useCountUp(typeof value === 'number' ? value : 0)
  return (
    <Stack
      {...(onClick && { as: 'button', type: 'button', onClick, 'aria-pressed': active, textAlign: 'start', cursor: 'pointer' })}
      gap="3"
      p={{ base: '4', md: '6' }}
      bg="white"
      rounded="3xl"
      outline={active ? '2px solid' : undefined}
      outlineColor="brand.500"
      _focusVisible={{ outline: '2px solid', outlineColor: 'brand.focusRing', outlineOffset: '2px' }}
      boxShadow="0 1px 2px rgba(28, 25, 23, 0.04), 0 8px 24px -12px rgba(28, 25, 23, 0.12)"
      transition="transform 250ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 250ms"
      _hover={{ transform: 'translateY(-3px)', boxShadow: '0 1px 2px rgba(28, 25, 23, 0.05), 0 18px 36px -16px rgba(28, 25, 23, 0.2)' }}
      {...riseIn(delay)}
    >
      <Flex justify="space-between" align="center" gap="2">
        <Text fontSize="sm" color="fg.muted" fontWeight="medium">
          {label}
        </Text>
        {Icon && (
          <Flex
            align="center"
            justify="center"
            boxSize="9"
            rounded="full"
            bg={tone === 'coral' ? 'coral.subtle' : 'brand.subtle'}
            color={tone === 'coral' ? 'coral.fg' : 'brand.fg'}
            flexShrink={0}
          >
            <Icon size={18} aria-hidden />
          </Flex>
        )}
      </Flex>
      <Text as="div" fontFamily="heading" fontSize={{ base: '3xl', md: '4xl' }} fontWeight="semibold" lineHeight="1">
        {typeof value === 'number' ? counted : value}
      </Text>
      {hint && (
        <Text fontSize="xs" color="fg.muted">
          {hint}
        </Text>
      )}
    </Stack>
  )
}

/** Bevestigingsvenster in de huisstijl, als vervanging van window.confirm. */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  danger = false,
  busy = false,
  onConfirm,
  onClose,
}: {
  open: boolean
  title: string
  description: ReactNode
  confirmLabel: string
  danger?: boolean
  busy?: boolean
  onConfirm: () => void
  onClose: () => void
}) {
  return (
    <Dialog.Root open={open} onOpenChange={(details) => !details.open && onClose()} role="alertdialog" placement="center" motionPreset="slide-in-bottom">
      <Portal>
        <Dialog.Backdrop bg="blackAlpha.400" backdropFilter="blur(4px)" />
        <Dialog.Positioner px="4">
          <Dialog.Content rounded="3xl" p="2">
            <Dialog.Header>
              <Dialog.Title fontFamily="heading" fontSize="2xl" fontWeight="semibold">
                {title}
              </Dialog.Title>
            </Dialog.Header>
            <Dialog.Body>
              <Text color="fg.muted">{description}</Text>
            </Dialog.Body>
            <Dialog.Footer>
              <Dialog.ActionTrigger asChild>
                <Button variant="ghost" disabled={busy}>
                  Terug
                </Button>
              </Dialog.ActionTrigger>
              <Button colorPalette={danger ? 'red' : 'brand'} loading={busy} onClick={onConfirm}>
                {confirmLabel}
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  )
}
