import { createSystem, defaultConfig, defineConfig } from '@chakra-ui/react'
import { cardAnatomy, tableAnatomy } from '@chakra-ui/react/anatomy'

// PixelDepot "Lagoon": warm zandkleurig canvas, zachte witte panelen, teal als merkkleur,
// koraal als accent, serif koppen en rustige animaties (uit bij prefers-reduced-motion).
// Contrast gecontroleerd: brand.600 met witte tekst 5,3:1, brand.700 op wit 6,8:1,
// fg.muted op canvas 5,3:1, coral.fg op canvas 4,7:1; grafiekkleur brand.500 haalt alle checks.
const config = defineConfig({
  globalCss: {
    html: { colorPalette: 'brand' },
    body: { bg: 'bg.canvas', color: 'fg' },
    '*::selection': { bg: 'brand.200' },
    '*, *::before, *::after': {
      _motionReduce: {
        animationDuration: '0.01ms !important',
        animationIterationCount: '1 !important',
        transitionDuration: '0.01ms !important',
      },
    },
  },
  theme: {
    keyframes: {
      rise: {
        from: { opacity: 0, transform: 'translateY(14px)' },
        to: { opacity: 1, transform: 'translateY(0)' },
      },
      'grow-y': { from: { transform: 'scaleY(0)' }, to: { transform: 'scaleY(1)' } },
      'grow-x': { from: { transform: 'scaleX(0)' }, to: { transform: 'scaleX(1)' } },
      drift: {
        '0%, 100%': { transform: 'translate(0, 0) scale(1)' },
        '50%': { transform: 'translate(40px, -30px) scale(1.08)' },
      },
    },
    tokens: {
      colors: {
        brand: {
          50: { value: '#ecfdf9' },
          100: { value: '#c8f4ea' },
          200: { value: '#96e6d6' },
          300: { value: '#5ccfbe' },
          400: { value: '#26b3a2' },
          500: { value: '#00897b' },
          600: { value: '#00796b' },
          700: { value: '#0f6660' },
          800: { value: '#11514d' },
          900: { value: '#123f3c' },
          950: { value: '#062624' },
        },
        coral: {
          100: { value: '#ffe4dc' },
          400: { value: '#fb7c5c' },
          700: { value: '#c2410c' },
        },
        sand: {
          50: { value: '#fbf9f6' },
          100: { value: '#f7f3ee' },
          200: { value: '#ece5dc' },
          300: { value: '#ddd3c6' },
        },
      },
      fonts: {
        heading: { value: "'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, ui-serif, serif" },
        body: { value: "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif" },
      },
      easings: {
        smooth: { value: 'cubic-bezier(0.22, 1, 0.36, 1)' },
      },
    },
    semanticTokens: {
      colors: {
        brand: {
          solid: { value: '{colors.brand.600}' },
          contrast: { value: 'white' },
          fg: { value: '{colors.brand.700}' },
          muted: { value: '{colors.brand.100}' },
          subtle: { value: '{colors.brand.50}' },
          emphasized: { value: '{colors.brand.200}' },
          focusRing: { value: '{colors.brand.500}' },
        },
        coral: {
          fg: { value: '{colors.coral.700}' },
          subtle: { value: '{colors.coral.100}' },
          solid: { value: '{colors.coral.400}' },
        },
        bg: {
          canvas: { value: '{colors.sand.100}' },
          glass: { value: 'rgba(255, 255, 255, 0.72)' },
        },
        fg: {
          muted: { value: '#6b645e' },
        },
        border: {
          DEFAULT: { value: '{colors.sand.200}' },
          muted: { value: '{colors.sand.200}' },
          emphasized: { value: '{colors.sand.300}' },
        },
      },
    },
    recipes: {
      button: { base: { borderRadius: 'xl', fontWeight: 'semibold' } },
    },
    slotRecipes: {
      card: {
        slots: cardAnatomy.keys(),
        base: {
          root: {
            borderRadius: '3xl',
            borderColor: 'transparent',
            bg: 'white',
            boxShadow: '0 1px 2px rgba(28, 25, 23, 0.04), 0 8px 24px -12px rgba(28, 25, 23, 0.12)',
            overflow: 'hidden',
            animation: 'rise 560ms cubic-bezier(0.22, 1, 0.36, 1) both',
            animationDelay: '80ms',
          },
        },
      },
      table: {
        slots: tableAnatomy.keys(),
        base: {
          root: { bg: 'transparent' },
          row: { transition: 'background 200ms', _hover: { bg: 'sand.50' } },
          cell: { borderColor: 'sand.200', _first: { ps: '6' }, _last: { pe: '6' } },
          columnHeader: {
            color: 'fg.muted',
            fontSize: 'xs',
            fontWeight: 'medium',
            borderColor: 'sand.200',
            bg: 'sand.50',
            _first: { ps: '6' },
            _last: { pe: '6' },
          },
        },
      },
    },
  },
})

export const system = createSystem(defaultConfig, config)
