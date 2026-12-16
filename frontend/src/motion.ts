import { useEffect, useState } from 'react'

// Animatiehulpjes; alle beweging valt weg bij prefers-reduced-motion.

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Laat een getal in ~0,7 s optellen tot de doelwaarde (direct bij reduced motion). */
export function useCountUp(target: number, duration = 700) {
  const [value, setValue] = useState(() => (reducedMotion() ? target : 0))
  useEffect(() => {
    if (reducedMotion()) return
    let frame = 0
    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      setValue(Math.round(target * (1 - (1 - t) ** 3)))
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [target, duration])
  return value
}

/** Binnenkomst-animatie: kort omhoog schuiven en invagen; `delay` in stappen van 60 ms voor een cascade. */
export function riseIn(delay = 0) {
  return {
    animation: 'rise 560ms cubic-bezier(0.22, 1, 0.36, 1) both',
    animationDelay: `${delay * 60}ms`,
  } as const
}
