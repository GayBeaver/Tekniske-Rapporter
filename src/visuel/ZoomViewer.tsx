import { useEffect, useRef, useState, type PointerEvent, type WheelEvent } from 'react'
import { MarkedImage, type Markering } from './Marker'

export interface ZoomItem {
  src: string
  label: string
  tekst: string | null
  markering: Markering | null
}

const MAX = 6
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/**
 * Fuldskærmsvisning af en skades fotos. Knib med to fingre, dobbelttryk eller brug musehjulet for at zoome,
 * træk for at flytte rundt. Stryg til siden (når der ikke er zoomet) for næste foto.
 * Ringen på oversigtsfotoet zoomer med, fordi den ligger i samme lag som billedet.
 */
export function ZoomViewer({ items, start, onClose }: { items: ZoomItem[]; start: number; onClose: () => void }) {
  const [i, setI] = useState(start)
  const [t, setT] = useState({ s: 1, x: 0, y: 0 })
  const stage = useRef<HTMLDivElement>(null)
  const pts = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ d: number; mid: { x: number; y: number }; t: typeof t } | null>(null)
  const drag = useRef<{ x: number; y: number; moved: boolean; t: typeof t } | null>(null)
  const lastTap = useRef(0)
  const item = items[i]

  const reset = () => setT({ s: 1, x: 0, y: 0 })
  const go = (n: number) => {
    if (n < 0 || n >= items.length) return
    setI(n)
    reset()
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight') go(i + 1)
      if (e.key === 'ArrowLeft') go(i - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const local = (e: { clientX: number; clientY: number }) => {
    const r = stage.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  /** Zoom til `s`, så punktet `p` (i skærmkoordinater) bliver stående. */
  const zoomAt = (from: typeof t, s: number, p: { x: number; y: number }) => {
    s = clamp(s, 1, MAX)
    if (s === 1) return { s: 1, x: 0, y: 0 }
    return { s, x: p.x - ((p.x - from.x) * s) / from.s, y: p.y - ((p.y - from.y) * s) / from.s }
  }

  function down(e: PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId)
    const p = local(e)
    pts.current.set(e.pointerId, p)
    if (pts.current.size === 2) {
      const [a, b] = [...pts.current.values()]
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, t }
      drag.current = null
    } else if (pts.current.size === 1) {
      drag.current = { x: p.x, y: p.y, moved: false, t }
    }
  }

  function move(e: PointerEvent<HTMLDivElement>) {
    if (!pts.current.has(e.pointerId)) return
    const p = local(e)
    pts.current.set(e.pointerId, p)
    if (pinch.current && pts.current.size === 2) {
      const [a, b] = [...pts.current.values()]
      const d = Math.hypot(a.x - b.x, a.y - b.y)
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      const st = pinch.current
      const z = zoomAt(st.t, (st.t.s * d) / st.d, st.mid)
      setT(z.s === 1 ? z : { ...z, x: z.x + mid.x - st.mid.x, y: z.y + mid.y - st.mid.y })
    } else if (drag.current) {
      const dx = p.x - drag.current.x
      const dy = p.y - drag.current.y
      if (Math.abs(dx) + Math.abs(dy) > 6) drag.current.moved = true
      if (drag.current.t.s > 1) setT({ ...drag.current.t, x: drag.current.t.x + dx, y: drag.current.t.y + dy })
    }
  }

  function up(e: PointerEvent<HTMLDivElement>) {
    const p = local(e)
    pts.current.delete(e.pointerId)
    if (pts.current.size < 2) pinch.current = null
    const dr = drag.current
    if (dr && pts.current.size === 0) {
      drag.current = null
      const dx = p.x - dr.x
      if (dr.t.s === 1 && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(p.y - dr.y)) {
        go(dx < 0 ? i + 1 : i - 1)
        return
      }
      if (!dr.moved) {
        const now = Date.now()
        if (now - lastTap.current < 300) {
          setT(t.s > 1 ? { s: 1, x: 0, y: 0 } : zoomAt(t, 2.5, p))
          lastTap.current = 0
        } else lastTap.current = now
      }
    }
    if (pts.current.size === 0) setT((cur) => (cur.s < 1.02 ? { s: 1, x: 0, y: 0 } : cur))
  }

  function wheel(e: WheelEvent<HTMLDivElement>) {
    setT((cur) => zoomAt(cur, cur.s * Math.exp(-e.deltaY * 0.0025), local(e)))
  }

  return (
    <div className="zv" role="dialog" aria-modal="true" aria-label="Fotos">
      <div className="zv-bar">
        <span>
          <strong>{item.label}</strong>
          {items.length > 1 && (
            <span className="zv-count">
              {' '}
              · {i + 1} af {items.length}
            </span>
          )}
        </span>
        <span className="zv-btns">
          <button type="button" onClick={() => setT((cur) => zoomAt(cur, cur.s / 1.6, center()))} aria-label="Zoom ud" disabled={t.s === 1}>
            −
          </button>
          <button type="button" onClick={() => setT((cur) => zoomAt(cur, cur.s * 1.6, center()))} aria-label="Zoom ind" disabled={t.s >= MAX}>
            +
          </button>
          <button type="button" onClick={onClose}>
            Luk
          </button>
        </span>
      </div>
      <div ref={stage} className="zv-stage" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onWheel={wheel}>
        <div className="zv-layer" style={{ transform: `translate(${t.x}px, ${t.y}px) scale(${t.s})` }}>
          <MarkedImage src={item.src} alt={item.tekst ?? item.label} markering={item.markering} />
        </div>
        {items.length > 1 && (
          <>
            <button type="button" className="zv-nav prev" onClick={() => go(i - 1)} disabled={i === 0} aria-label="Forrige foto" onPointerDown={(e) => e.stopPropagation()}>
              ‹
            </button>
            <button type="button" className="zv-nav next" onClick={() => go(i + 1)} disabled={i === items.length - 1} aria-label="Næste foto" onPointerDown={(e) => e.stopPropagation()}>
              ›
            </button>
          </>
        )}
      </div>
      <div className="zv-foot">{item.tekst || (t.s === 1 ? 'Knib, dobbelttryk eller brug + for at zoome ind.' : 'Træk for at se resten af billedet.')}</div>
    </div>
  )

  function center() {
    const r = stage.current!.getBoundingClientRect()
    return { x: r.width / 2, y: r.height / 2 }
  }
}
