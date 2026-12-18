import { Box, Flex, Stack, Text } from '@chakra-ui/react'

// Eenvoudige grafieken zonder extra bibliotheek. Eén reeks in de merkkleur (brand.500, contrast staat in theme.ts),
// recessieve rasterlijnen en een tooltip per staaf; de waarde staat ook in de aria-label.

// Hele getallen op de as: de bovengrens is een veelvoud van 4, zodat elke rasterlijn een heel getal is.
function niceMax(value: number) {
  const step = Math.max(1, Math.ceil(value / 4))
  const magnitude = 10 ** Math.floor(Math.log10(step))
  const niceStep = [1, 2, 5, 10].map((m) => m * magnitude).find((m) => m >= step) ?? step
  return niceStep * 4
}

export function BarChart({ data, unit }: { data: { label: string; short?: string; value: number }[]; unit: string }) {
  const max = niceMax(Math.max(0, ...data.map((d) => d.value)))
  const ticks = [max, (max * 3) / 4, max / 2, max / 4, 0]
  const height = 220

  return (
    <Flex gap="3" role="img" aria-label={data.map((d) => `${d.label}: ${d.value} ${unit}`).join(', ')}>
      <Flex direction="column" justify="space-between" h={`${height}px`} fontSize="xs" color="fg.muted" textAlign="end" minW="6">
        {ticks.map((tick) => (
          <Text key={tick} lineHeight="0">
            {tick}
          </Text>
        ))}
      </Flex>
      <Box flex="1" minW="0">
        <Box position="relative" h={`${height}px`}>
          {ticks.map((tick, index) => (
            <Box
              key={tick}
              position="absolute"
              left="0"
              right="0"
              top={`${(index / (ticks.length - 1)) * 100}%`}
              borderTopWidth="1px"
              borderStyle={index === ticks.length - 1 ? 'solid' : 'dashed'}
              borderColor={index === ticks.length - 1 ? 'border.emphasized' : 'border.muted'}
            />
          ))}
          <Flex position="absolute" inset="0" align="end" gap="2" px="2">
            {data.map((d, index) => (
              <Flex key={d.label} flex="1" h="full" align="end" justify="center" className="group" position="relative">
                {/* Tooltip bij hover of focus; het raakvlak is de hele kolom, niet alleen de staaf. */}
                <Box
                  position="absolute"
                  bottom={`calc(${(d.value / max) * 100}% + 8px)`}
                  bg="gray.900"
                  color="white"
                  fontSize="xs"
                  px="2"
                  py="1"
                  rounded="md"
                  whiteSpace="nowrap"
                  pointerEvents="none"
                  opacity="0"
                  transition="opacity 150ms"
                  _groupHover={{ opacity: 1 }}
                  _groupFocus={{ opacity: 1 }}
                >
                  {d.label}: <strong>{d.value}</strong> {unit}
                </Box>
                <Box
                  tabIndex={0}
                  aria-label={`${d.label}: ${d.value} ${unit}`}
                  w="full"
                  maxW="10"
                  h={`${(d.value / max) * 100}%`}
                  minH={d.value > 0 ? '2px' : '0'}
                  bg="brand.500"
                  roundedTop="md"
                  transformOrigin="bottom"
                  animation="grow-y 700ms cubic-bezier(0.22, 1, 0.36, 1) both"
                  animationDelay={`${200 + index * 60}ms`}
                  transition="background 150ms"
                  _groupHover={{ bg: 'brand.600' }}
                  _focusVisible={{ outline: '2px solid', outlineColor: 'brand.focusRing', outlineOffset: '2px' }}
                />
              </Flex>
            ))}
          </Flex>
        </Box>
        <Flex gap="2" px="2" mt="2">
          {data.map((d) => (
            <Text key={d.label} flex="1" textAlign="center" fontSize="xs" color="fg.muted" truncate>
              {/* Op smalle schermen alleen de korte vorm (de dag), de volledige staat in de tooltip. */}
              <Box as="span" hideFrom="md">
                {d.short ?? d.label}
              </Box>
              <Box as="span" hideBelow="md">
                {d.label}
              </Box>
            </Text>
          ))}
        </Flex>
      </Box>
    </Flex>
  )
}

/** Meterlijst: per rij een naam, een balk tegen het totaal en het getal met percentage. */
export function MeterList({ rows }: { rows: { label: string; value: number }[] }) {
  const total = rows.reduce((sum, row) => sum + row.value, 0)
  return (
    <Stack gap="4">
      {rows.map((row, index) => {
        const share = total ? row.value / total : 0
        return (
          <Stack key={row.label} gap="1.5">
            <Flex justify="space-between" fontSize="sm" gap="3">
              <Text>{row.label}</Text>
              <Flex gap="3">
                <Text fontWeight="semibold">{row.value}</Text>
                <Text color="fg.muted" minW="10" textAlign="end">
                  {Math.round(share * 100)}%
                </Text>
              </Flex>
            </Flex>
            <Box h="2" bg="brand.subtle" rounded="full" overflow="hidden">
              <Box
                h="full"
                w={`${share * 100}%`}
                bg="brand.500"
                rounded="full"
                transformOrigin="left"
                animation="grow-x 800ms cubic-bezier(0.22, 1, 0.36, 1) both"
                animationDelay={`${250 + index * 80}ms`}
              />
            </Box>
          </Stack>
        )
      })}
    </Stack>
  )
}
