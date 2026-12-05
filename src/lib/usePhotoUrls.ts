import { useEffect, useState } from 'react'
import { loadPhoto } from './photos'
import type { DamagePhoto } from './types'

/** Henter alle fotos som lokale adresser. undefined = henter, null = kunne ikke hentes. */
export function usePhotoUrls(photos: DamagePhoto[] | undefined) {
  const [urls, setUrls] = useState<Record<string, string | null>>({})
  const key = (photos ?? []).map((p) => p.id).join(',')
  useEffect(() => {
    let alive = true
    const made: string[] = []
    setUrls({})
    for (const p of photos ?? []) {
      void loadPhoto(p.id, p.storage_path).then((blob) => {
        if (!alive) return
        const u = blob ? URL.createObjectURL(blob) : null
        if (u) made.push(u)
        setUrls((prev) => ({ ...prev, [p.id]: u }))
      })
    }
    return () => {
      alive = false
      made.forEach((u) => URL.revokeObjectURL(u))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return urls
}
