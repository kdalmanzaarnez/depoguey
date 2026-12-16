import { createSystem, defaultConfig, defineConfig } from '@chakra-ui/react'
import { cardAnatomy, tableAnatomy } from '@chakra-ui/react/anatomy'

// PixelDepot-huisstijl: inktzwart menu met limoen pixelaccent, witte panelen op een gerasterde achtergrond,
// ultraviolet als hoofdkleur en monospace voor labels en codes.
const config = defineConfig({
  globalCss: {
    // Elk Chakra-component zonder eigen colorPalette gebruikt de merkkleur.
    html: { colorPalette: 'brand' },
    // Pixelraster: een heel lichte puntjesachtergrond als eigen accent.
    body: {
      bg: 'bg.canvas',
      color: 'fg',
      backgroundImage: 'radial-gradient(circle, rgba(85, 48, 224, 0.09) 1px, transparent 1px)',
      backgroundSize: '16px 16px',
    },
    '*::selection': { bg: 'brand.200' },
  },
  theme: {
    tokens: {
      colors: {
        brand: {
          50: { value: '#f1eeff' },
          100: { value: '#e2dcff' },
          200: { value: '#c5b9ff' },
          300: { value: '#a28fff' },
          400: { value: '#7f62fb' },
          500: { value: '#6541f2' },
          600: { value: '#5530e0' },
          700: { value: '#4524bb' },
          800: { value: '#361d93' },
          900: { value: '#261868' },
          950: { value: '#170f42' },
        },
        // Elektrisch limoen: alleen op donkere vlakken (contrast 14,9:1 op inkt), nooit als tekst op wit.
        pixel: { value: '#c6f432' },
        ink: { value: '#0f0d1f' },
      },
      fonts: {
        heading: { value: "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif" },
        mono: { value: "'JetBrains Mono', ui-monospace, 'SF Mono', Menlo, Consolas, monospace" },
        body: { value: "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif" },
      },
    },
    semanticTokens: {
      colors: {
        brand: {
          solid: { value: '{colors.brand.600}' },
          contrast: { value: 'white' },
          fg: { value: { _light: '{colors.brand.700}', _dark: '{colors.brand.300}' } },
          muted: { value: { _light: '{colors.brand.100}', _dark: '{colors.brand.900}' } },
          subtle: { value: { _light: '{colors.brand.50}', _dark: '{colors.brand.950}' } },
          emphasized: { value: { _light: '{colors.brand.200}', _dark: '{colors.brand.800}' } },
          focusRing: { value: '{colors.brand.500}' },
        },
        bg: {
          canvas: { value: { _light: '#f5f6fa', _dark: '{colors.gray.950}' } },
        },
        sidebar: {
          bg: { value: '{colors.ink}' },
          active: { value: 'rgba(255, 255, 255, 0.07)' },
          hover: { value: 'rgba(255, 255, 255, 0.05)' },
          fg: { value: '#b9b6d3' },
          label: { value: '#7d7a9c' },
        },
      },
    },
    slotRecipes: {
      card: {
        slots: cardAnatomy.keys(),
        base: {
          root: { borderRadius: 'xl', borderColor: 'border', bg: 'bg.panel', boxShadow: 'none', overflow: 'hidden' },
        },
      },
      table: {
        slots: tableAnatomy.keys(),
        base: {
          root: { bg: 'bg.panel' },
          // Eerste en laatste kolom op dezelfde 24px-rand als de paneeltitels.
          cell: { _first: { ps: '6' }, _last: { pe: '6' } },
          columnHeader: {
            _first: { ps: '6' },
            _last: { pe: '6' },
            color: 'fg.muted',
            fontFamily: 'mono',
            fontSize: '2xs',
            fontWeight: 'medium',
            letterSpacing: 'wider',
            textTransform: 'uppercase',
          },
        },
      },
    },
  },
})

export const system = createSystem(defaultConfig, config)
