import { createSystem, defaultConfig, defineConfig } from '@chakra-ui/react'
import { cardAnatomy, tableAnatomy } from '@chakra-ui/react/anatomy'

// PixelDepot: groen (#006847) als merkkleur, rood (#ce1126) als accent en een bijna wit canvas, met serif koppen en rustige animaties (uit bij prefers-reduced-motion).
// Contrast gecontroleerd: brand.600 met witte tekst 6,8:1, brand.700 op wit 8,6:1,
// fg.muted op canvas 5,5:1, accent.fg op canvas 6,3:1; grafiekkleur brand.500 op wit 4,9:1.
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
          50: { value: '#eaf7f1' },
          100: { value: '#cdeedf' },
          200: { value: '#9bdcc0' },
          300: { value: '#5cc29a' },
          400: { value: '#1f9d72' },
          500: { value: '#00805a' },
          600: { value: '#006847' },
          700: { value: '#00573b' },
          800: { value: '#064732' },
          900: { value: '#083a2a' },
          950: { value: '#03231a' },
        },
        accent: {
          100: { value: '#fde3e6' },
          400: { value: '#ce1126' },
          700: { value: '#b80f22' },
        },
        sand: {
          50: { value: '#fcfbfa' },
          100: { value: '#faf9f7' },
          200: { value: '#e9e6e1' },
          300: { value: '#d8d3cc' },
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
        accent: {
          fg: { value: '{colors.accent.700}' },
          subtle: { value: '{colors.accent.100}' },
          solid: { value: '{colors.accent.400}' },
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
