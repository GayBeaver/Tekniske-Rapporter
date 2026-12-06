import { useEffect, useRef, useState } from 'react'
import { SLAGS_LABEL, type FotoSlags } from '../visuel/Marker'

/** Kan browseren vise kameraet direkte på siden? Kræver https (eller localhost). */
export const kameraMuligt = () => typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia) && window.isSecureContext

/**
 * Kamera direkte i appen, så man kan tage flere fotos i træk uden at forlade skaden.
 * Virker også på Windows-tablets, hvor en almindelig filknap kun åbner Stifinder.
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
  const stream = useRef<MediaStream | null>(null)
  const [slags, setSlags] = useState<FotoSlags>(start)
  const [cams, setCams] = useState<MediaDeviceInfo[]>([])
  const [camId, setCamId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  const [taken, setTaken] = useState<{ url: string; slags: FotoSlags }[]>([])
  const [flash, setFlash] = useState(false)

  useEffect(() => {
    let alive = true
    setReady(false)
    const video_: MediaTrackConstraints = camId
      ? { deviceId: { exact: camId }, width: { ideal: 2560 }, height: { ideal: 1440 } }
      : { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1440 } }
    navigator.mediaDevices
      .getUserMedia({ video: video_, audio: false })
      .then(async (s) => {
        if (!alive) return s.getTracks().forEach((t) => t.stop())
        stream.current = s
        if (video.current) {
          video.current.srcObject = s
          await video.current.play().catch(() => {})
        }
        setReady(true)
        setError(null)
        // Navnene på kameraerne kendes først, når der er givet lov.
        const all = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput')
        if (alive) setCams(all)
      })
      .catch((e: unknown) => {
        if (!alive) return
        const name = e instanceof DOMException ? e.name : ''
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

  // Frigør miniaturerne, når kameraet lukkes.
  const urls = useRef<string[]>([])
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), [])

  function shoot() {
    const v = video.current
    if (!v || !v.videoWidth) return
    const canvas = document.createElement('canvas')
    canvas.width = v.videoWidth
    canvas.height = v.videoHeight
    canvas.getContext('2d')!.drawImage(v, 0, 0)
    const now = slags
    canvas.toBlob(
      (b) => {
        if (!b) return
        const url = URL.createObjectURL(b)
        urls.current.push(url)
        setTaken((t) => [...t, { url, slags: now }])
        onCapture(b, now)
      },
      'image/jpeg',
      0.88,
    )
    setFlash(true)
    setTimeout(() => setFlash(false), 150)
    if (now === 'oversigt') setSlags('naer')
  }

  function nextCam() {
    if (cams.length < 2) return
    const current = stream.current?.getVideoTracks()[0]?.getSettings().deviceId ?? camId
    const i = cams.findIndex((c) => c.deviceId === current)
    setCamId(cams[(i + 1) % cams.length].deviceId)
  }

  const last = taken.at(-1)
  return (
    <div className="camera" role="dialog" aria-modal="true" aria-label="Kamera">
      <div className="camera-stage">
        <video ref={video} playsInline muted autoPlay className={ready ? '' : 'hidden'} />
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
        {cams.length > 1 && (
          <button type="button" className="camera-switch" onClick={nextCam} aria-label="Skift kamera">
            ⟲ Skift kamera
          </button>
        )}
      </div>
      <div className="camera-bar">
        <div className="segmented camera-kind" role="group" aria-label="Fototype">
          {(['oversigt', 'naer'] as FotoSlags[]).map((k) => (
            <button key={k} type="button" className={slags === k ? 'on' : ''} aria-pressed={slags === k} onClick={() => setSlags(k)}>
              {SLAGS_LABEL[k]}
            </button>
          ))}
        </div>
        <button type="button" className="camera-shutter" onClick={shoot} disabled={!ready} aria-label={`Tag ${SLAGS_LABEL[slags].toLowerCase()}`} />
        <div className="camera-done">
          {last && (
            <span className="camera-thumb">
              <img src={last.url} alt="" />
              <span>{taken.length}</span>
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
