import type { CSSProperties, ReactNode } from 'react'

/** Placering af skaden på et oversigtsfoto, i forhold til billedets bredde og højde (0-1). */
export interface Markering {
  x: number
  y: number
}

export type FotoSlags = 'oversigt' | 'naer'

export const SLAGS_LABEL: Record<FotoSlags, string> = {
  oversigt: 'Oversigt',
  naer: 'Nærfoto',
}

/**
 * Et billede med en ring om skaden. Ringen ligger i et lag oven på billedet, så den følger med,
 * når billedet skaleres eller zoomes. Billedet vises i sit eget format (ingen beskæring),
 * ellers ville ringen ikke sidde det rigtige sted.
 */
export function MarkedImage({
  src,
  alt,
  markering,
  className,
  style,
  pulse,
  children,
}: {
  src: string
  alt?: string
  markering?: Markering | null
  className?: string
  style?: CSSProperties
  pulse?: boolean
  children?: ReactNode
}) {
  return (
    <span className={`mk ${className ?? ''}`} style={style}>
      <img src={src} alt={alt ?? ''} draggable={false} />
      {markering && <span className={`mk-ring ${pulse ? 'pulse' : ''}`} style={{ left: `${markering.x * 100}%`, top: `${markering.y * 100}%` }} aria-hidden="true" />}
      {children}
    </span>
  )
}

/** Oversigtsfotos først, så nærfotos, så fotos uden type. */
export function sortBySlags<T extends { slags?: FotoSlags | null }>(fotos: T[]): T[] {
  const rank = (f: T) => (f.slags === 'oversigt' ? 0 : f.slags === 'naer' ? 1 : 2)
  return [...fotos].sort((a, b) => rank(a) - rank(b))
}
