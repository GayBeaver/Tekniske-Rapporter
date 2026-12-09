import { useCallback, useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { SLAGS_LABEL, type FotoSlags } from '../visuel/Marker'

/** Kan browseren vise kameraet direkte på siden? Kræver https (eller localhost). */
export const kameraMuligt = () => typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia) && window.isSecureContext

/** Det browseren kan, ud over standard-typerne (zoom, lys og fokus findes kun på nogle enheder). */
type Caps = MediaTrackCapabilities & {
  zoom?: { min: number; max: number; step?: number }
  torch?: boolean
  focusMode?: string[]
}
type Settings = MediaTrackSettings & { zoom?: number; torch?: boolean }

const DIGITAL_MAX = 4
const GEMT_KAMERA = 'kamera-id'
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const fmtZoom = (z: number) => `${z < 10 ? Math.round(z * 10) / 10 : Math.round(z)}×`.replace('.', ',')
/** Windows-tablets viser også et infrarødt kamera til ansigtsgenkendelse; det kan ikke tage fotos. */
const brugbart = (d: MediaDeviceInfo) => d.kind === 'videoinput' && !/\b(ir|infrared)\b/i.test(d.label)
const bagKamera = (label: string) => /back|rear|bag|environment|world/i.test(label)

/**
 * Kamera direkte i appen, så man kan tage flere fotos i træk uden at forlade skaden.
 * Zoom (knib, knapper, scrollhjul og +/-), tryk for fokus, lys, skift kamera og højeste opløsning.
 * Optisk/hardware-zoom bruges, hvor kameraet tilbyder det; ellers zoomes der digitalt ved at beskære.
 * Efter et oversigtsfoto skiftes der selv til nærfoto, fordi det næsten altid er det næste.
 */
export function CameraDialog({
  onCapture,
  onClose,
  start = 'oversigt',
}: {
  onCapture: (blob: Blob, slags: FotoSlags) => void
  onClose: () => void
  start?: FotoSlags
}) {
  const video = useRef<HTMLVideoElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const [slags, setSlags] = useState<FotoSlags>(start)
  const [cams, setCams] = useState<MediaDeviceInfo[]>([])
  const [camId, setCamId] = useState<string | null>(() => localStorage.getItem(GEMT_KAMERA))
  const [error, setError] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  const [taken, setTaken] = useState<{ url: string; slags: FotoSlags }[]>([])
  const [flash, setFlash] = useState(false)
  const [caps, setCaps] = useState<Caps>({})
  const [front, setFront] = useState(false)
  const [res, setRes] = useState<{ w: number; h: number } | null>(null)
  const [zoom, setZoom] = useState(1)
  const [zoomHint, setZoomHint] = useState(false)
  const [torch, setTorch] = useState(false)
  const [grid, setGrid] = useState(() => localStorage.getItem('kamera-gitter') === '1')
  const [focus, setFocus] = useState<{ x: number; y: number; key: number } | null>(null)
  const valgtSelv = useRef(false)

  const hwZoom = caps.zoom && caps.zoom.max > caps.zoom.min ? caps.zoom : null
  const zMin = hwZoom ? hwZoom.min : 1
  const zMax = hwZoom ? hwZoom.max : DIGITAL_MAX
  /** Digital zoom, der ikke kommer fra kameraet selv: vises med CSS og beskæres ved fotografering. */
  const digital = hwZoom ? 1 : zoom

  const track = () => stream.current?.getVideoTracks()[0]

  // ----------------------------------------------------------- start kameraet
  useEffect(() => {
    let alive = true
    setReady(false)
    setTorch(false)
    setCaps({})
    const size = { width: { ideal: 4096 }, height: { ideal: 3072 } }
    const video_ = {
      ...(camId ? { deviceId: { exact: camId } } : { facingMode: { ideal: 'environment' } }),
      ...size,
      // Beder om lov til at zoome; browsere uden zoom ignorerer det.
      zoom: true,
    } as unknown as MediaTrackConstraints
    navigator.mediaDevices
      .getUserMedia({ video: video_, audio: false })
      .then(async (s) => {
        if (!alive) return s.getTracks().forEach((t) => t.stop())
        stream.current = s
        const t = s.getVideoTracks()[0]
        const c = (t.getCapabilities?.() ?? {}) as Caps
        // Gå op i den højeste opløsning, kameraet kan, hvis det ikke allerede gav den.
        const st = t.getSettings()
        const maxW = c.width?.max
        const maxH = c.height?.max
        if (maxW && maxH && (st.width ?? 0) < maxW) {
          await t.applyConstraints({ width: { ideal: maxW }, height: { ideal: maxH } }).catch(() => {})
        }
        if (!alive) return
        const st2 = t.getSettings() as Settings
        setCaps(c)
        setFront(st2.facingMode === 'user')
        setRes(st2.width && st2.height ? { w: st2.width, h: st2.height } : null)
        setZoom(c.zoom && c.zoom.max > c.zoom.min ? clamp(st2.zoom ?? 1, c.zoom.min, c.zoom.max) : 1)
        if (video.current) {
          video.current.srcObject = s
          await video.current.play().catch(() => {})
        }
        setReady(true)
        setError(null)
        // Navnene på kameraerne kendes først, når der er givet lov.
        const all = (await navigator.mediaDevices.enumerateDevices()).filter(brugbart)
        if (!alive) return
        setCams(all)
        // Windows-tablets melder ikke altid, hvilket kamera der vender bagud: vælg det ud fra navnet.
        if (!camId && !valgtSelv.current && st2.facingMode !== 'environment') {
          const bag = all.find((d) => bagKamera(d.label))
          if (bag && bag.deviceId !== st2.deviceId) setCamId(bag.deviceId)
        }
      })
      .catch((e: unknown) => {
        if (!alive) return
        const name = e instanceof DOMException ? e.name : ''
        if (camId && (name === 'OverconstrainedError' || name === 'NotFoundError' || name === 'NotReadableError')) {
          // Det gemte kamera findes ikke længere (fx en ekstern webcam): prøv standardkameraet.
          localStorage.removeItem(GEMT_KAMERA)
          setCamId(null)
          return
        }
        setError(
          name === 'NotAllowedError'
            ? 'Appen har ikke lov til at bruge kameraet. Giv lov i browserens adresselinje (kamera-ikonet), og prøv igen.'
            : name === 'NotFoundError' || name === 'OverconstrainedError'
              ? 'Der blev ikke fundet noget kamera på enheden.'
              : `Kameraet kunne ikke startes${e instanceof Error ? `: ${e.message}` : '.'}`,
        )
      })
    return () => {
      alive = false
      stream.current?.getTracks().forEach((t) => t.stop())
      stream.current = null
    }
  }, [camId])

  // Hold skærmen tændt, mens kameraet er åbent.
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null
    const wl = (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock
    wl?.request('screen').then((l) => (lock = l)).catch(() => {})
    return () => void lock?.release().catch(() => {})
  }, [])

  // Frigør miniaturerne, når kameraet lukkes.
  const urls = useRef<string[]>([])
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), [])

  // ----------------------------------------------------------- zoom
  // Kameraet kan kun tage én ændring ad gangen; under et knib gemmes kun den seneste.
  const zoomBusy = useRef(false)
  const zoomNext = useRef<number | null>(null)
  const applyHwZoom = useCallback((z: number) => {
    const t = track()
    if (!t) return
    if (zoomBusy.current) {
      zoomNext.current = z
      return
    }
    zoomBusy.current = true
    t.applyConstraints({ advanced: [{ zoom: z } as MediaTrackConstraintSet] })
      .catch(() => {})
      .finally(() => {
        zoomBusy.current = false
        const n = zoomNext.current
        zoomNext.current = null
        if (n !== null) applyHwZoom(n)
      })
  }, [])

  const hintTimer = useRef<number>(0)
  const changeZoom = useCallback(
    (z: number) => {
      const v = clamp(z, zMin, zMax)
      setZoom(v)
      if (hwZoom) applyHwZoom(v)
      setZoomHint(true)
      window.clearTimeout(hintTimer.current)
      hintTimer.current = window.setTimeout(() => setZoomHint(false), 900)
    },
    [zMin, zMax, hwZoom, applyHwZoom],
  )

  const presets = [zMin < 1 ? zMin : null, 1, 2, 4, 10].filter((p): p is number => p !== null && p >= zMin && p <= zMax + 0.01)
  /** Den knap, zoomen hører under (den største, der ikke er større end zoomen); den viser den præcise værdi. */
  const aktivPreset = [...presets].reverse().find((p) => zoom >= p - 0.05) ?? presets[0]

  // ----------------------------------------------------------- lys
  async function toggleTorch() {
    const t = track()
    if (!t) return
    const on = !torch
    try {
      await t.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] })
      setTorch(on)
    } catch {
      setTorch(false)
    }
  }

  // ----------------------------------------------------------- tryk for fokus og knib for zoom
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ dist: number; zoom: number } | null>(null)
  const tap = useRef<{ x: number; y: number; t: number; moved: boolean } | null>(null)
  const dist = () => {
    const [a, b] = [...pointers.current.values()]
    return Math.hypot(a.x - b.x, a.y - b.y)
  }

  function onPointerDown(e: RPointerEvent) {
    if ((e.target as HTMLElement).closest('button, label')) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
    if (pointers.current.size === 1) tap.current = { x: e.clientX, y: e.clientY, t: Date.now(), moved: false }
    if (pointers.current.size === 2) {
      pinch.current = { dist: dist(), zoom }
      tap.current = null
    }
  }
  function onPointerMove(e: RPointerEvent) {
    if (!pointers.current.has(e.pointerId)) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (tap.current && Math.hypot(e.clientX - tap.current.x, e.clientY - tap.current.y) > 12) tap.current.moved = true
    if (pinch.current && pointers.current.size >= 2) changeZoom(pinch.current.zoom * (dist() / pinch.current.dist))
  }
  function onPointerUp(e: RPointerEvent) {
    if (!pointers.current.delete(e.pointerId)) return
    if (pointers.current.size < 2) pinch.current = null
    const t = tap.current
    if (pointers.current.size === 0 && t && !t.moved && Date.now() - t.t < 600) void focusAt(e.clientX, e.clientY)
    if (pointers.current.size === 0) tap.current = null
  }

  async function focusAt(px: number, py: number) {
    const v = video.current
    const el = stage.current
    if (!v || !el || !v.videoWidth) return
    const r = el.getBoundingClientRect()
    setFocus({ x: px - r.left, y: py - r.top, key: Date.now() })
    // Punktet i billedet (0–1), med hensyn til sorte kanter og digital zoom.
    const scale = Math.min(r.width / v.videoWidth, r.height / v.videoHeight) * digital
    let x = (px - (r.left + r.width / 2)) / (v.videoWidth * scale) + 0.5
    const y = (py - (r.top + r.height / 2)) / (v.videoHeight * scale) + 0.5
    if (front) x = 1 - x
    const t = track()
    const modes = caps.focusMode ?? []
    if (!t || modes.length === 0) return
    const mode = modes.includes('single-shot') ? 'single-shot' : modes.includes('continuous') ? 'continuous' : null
    await t
      .applyConstraints({ advanced: [{ pointsOfInterest: [{ x: clamp(x, 0, 1), y: clamp(y, 0, 1) }], ...(mode ? { focusMode: mode } : {}) } as MediaTrackConstraintSet] })
      .catch(() => {})
  }

  // ----------------------------------------------------------- fotografér
  function shoot() {
    const v = video.current
    if (!v || !v.videoWidth) return
    const sw = Math.round(v.videoWidth / digital)
    const sh = Math.round(v.videoHeight / digital)
    const canvas = document.createElement('canvas')
    canvas.width = sw
    canvas.height = sh
    canvas.getContext('2d')!.drawImage(v, (v.videoWidth - sw) / 2, (v.videoHeight - sh) / 2, sw, sh, 0, 0, sw, sh)
    const now = slags
    canvas.toBlob(
      (b) => {
        if (b) add(b, now)
      },
      'image/jpeg',
      0.92,
    )
    setFlash(true)
    setTimeout(() => setFlash(false), 150)
    navigator.vibrate?.(30)
    if (now === 'oversigt') setSlags('naer')
  }

  function add(b: Blob, now: FotoSlags) {
    const url = URL.createObjectURL(b)
    urls.current.push(url)
    setTaken((t) => [...t, { url, slags: now }])
    onCapture(b, now)
  }

  function nextCam() {
    if (cams.length < 2) return
    const current = track()?.getSettings().deviceId ?? camId
    const i = cams.findIndex((c) => c.deviceId === current)
    const next = cams[(i + 1) % cams.length].deviceId
    valgtSelv.current = true
    localStorage.setItem(GEMT_KAMERA, next)
    setCamId(next)
  }

  // Tastatur (Windows-tablet i dock): mellemrum/Enter tager foto, +/- zoomer, Esc lukker.
  const keys = useRef({ shoot, changeZoom, zoom, onClose })
  keys.current = { shoot, changeZoom, zoom, onClose }
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement).tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return
      const k = keys.current
      if ((e.key === ' ' || e.key === 'Enter') && tag !== 'BUTTON') {
        e.preventDefault()
        k.shoot()
      } else if (e.key === '+' || e.key === '=' || e.key === 'ArrowUp') {
        e.preventDefault()
        k.changeZoom(k.zoom * 1.25)
      } else if (e.key === '-' || e.key === 'ArrowDown') {
        e.preventDefault()
        k.changeZoom(k.zoom / 1.25)
      } else if (e.key === 'Escape') {
        k.onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const recent = taken.slice(-3)
  const mp = res ? Math.round((res.w * res.h) / 1e5) / 10 : 0
  return (
    <div className="camera" role="dialog" aria-modal="true" aria-label="Kamera">
      <div
        ref={stage}
        className="camera-stage"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={(e) => changeZoom(zoom * Math.exp(-e.deltaY * 0.0015))}
      >
        <video
          ref={video}
          playsInline
          muted
          autoPlay
          className={ready ? '' : 'hidden'}
          style={{ transform: `scale(${digital})${front ? ' scaleX(-1)' : ''}` }}
        />
        {grid && ready && <div className="camera-grid" aria-hidden="true" />}
        {focus && <span key={focus.key} className="camera-focus" style={{ left: focus.x, top: focus.y }} aria-hidden="true" />}
        {!ready && !error && <p className="camera-msg">Starter kameraet …</p>}
        {error && (
          <div className="camera-msg">
            <p>{error}</p>
            <label className="btn big primary file-btn">
              Brug enhedens kamera i stedet
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) onCapture(f, slags)
                  onClose()
                }}
              />
            </label>
          </div>
        )}
        {flash && <div className="camera-flash" />}

        {ready && (
          <div className="camera-top">
            <div className="camera-top-left">
              {caps.torch && (
                <button type="button" className={`camera-pill ${torch ? 'on' : ''}`} onClick={() => void toggleTorch()} aria-pressed={torch}>
                  ⚡ Lys {torch ? 'til' : 'fra'}
                </button>
              )}
              <button
                type="button"
                className={`camera-pill ${grid ? 'on' : ''}`}
                aria-pressed={grid}
                onClick={() => {
                  localStorage.setItem('kamera-gitter', grid ? '0' : '1')
                  setGrid(!grid)
                }}
              >
                # Gitter
              </button>
            </div>
            {res && (
              <span className="camera-res" title={`${res.w} × ${res.h} pixels`}>
                {mp >= 1 ? `${String(mp).replace('.', ',')} MP` : `${res.w}×${res.h}`}
              </span>
            )}
            {cams.length > 1 && (
              <button type="button" className="camera-pill" onClick={nextCam} aria-label="Skift kamera">
                ⟲ {front ? 'Bagkamera' : 'Skift kamera'}
              </button>
            )}
          </div>
        )}

        {ready && (
          <div className="camera-zoom" role="group" aria-label="Zoom">
            {zoomHint && <span className="camera-zoom-value">{fmtZoom(zoom)}</span>}
            <button type="button" className="camera-zoom-step" onClick={() => changeZoom(zoom / 1.25)} disabled={zoom <= zMin + 0.001} aria-label="Zoom ud">
              −
            </button>
            {presets.map((p) => {
              const on = p === aktivPreset
              return (
                <button key={p} type="button" className={`camera-zoom-preset ${on ? 'on' : ''}`} onClick={() => changeZoom(p)} aria-pressed={on}>
                  {on && Math.abs(zoom - p) >= 0.05 ? fmtZoom(zoom) : fmtZoom(p)}
                </button>
              )
            })}
            <button type="button" className="camera-zoom-step" onClick={() => changeZoom(zoom * 1.25)} disabled={zoom >= zMax - 0.001} aria-label="Zoom ind">
              +
            </button>
          </div>
        )}
      </div>

      <div className="camera-bar">
        <div className="camera-left">
          <div className="segmented camera-kind" role="group" aria-label="Fototype">
            {(['oversigt', 'naer'] as FotoSlags[]).map((k) => (
              <button key={k} type="button" className={slags === k ? 'on' : ''} aria-pressed={slags === k} onClick={() => setSlags(k)}>
                {SLAGS_LABEL[k]}
              </button>
            ))}
          </div>
          <label className="camera-native" title="Åbn enhedens egen kamera-app eller vælg billeder">
            Enhedens kamera
            <input
              type="file"
              accept="image/*"
              capture="environment"
              multiple
              onChange={(e) => {
                const files = [...(e.target.files ?? [])]
                const now = slags
                files.forEach((f) => add(f, now))
                if (files.length && now === 'oversigt') setSlags('naer')
                e.target.value = ''
              }}
            />
          </label>
        </div>
        <button type="button" className="camera-shutter" onClick={shoot} disabled={!ready} aria-label={`Tag ${SLAGS_LABEL[slags].toLowerCase()}`} />
        <div className="camera-done">
          {recent.length > 0 && (
            <span className="camera-thumbs" aria-label={`${taken.length} fotos taget`}>
              {recent.map((p, i) => (
                <img key={p.url} src={p.url} alt="" style={{ zIndex: i }} />
              ))}
              <span className="camera-count">{taken.length}</span>
            </span>
          )}
          <button type="button" className="btn big primary" onClick={onClose}>
            {taken.length ? 'Færdig' : 'Luk'}
          </button>
        </div>
      </div>
    </div>
  )
}
