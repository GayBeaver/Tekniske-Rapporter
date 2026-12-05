import { db } from './db'
import { supabase } from './supabase'
import { FOTO_BUCKET } from './sync'

const MAX_SIDE = 2000

/**
 * Gør et foto fra kameraet mindre (højst 2000 px på den lange led, JPEG),
 * så det fylder ca. 0,5 MB i stedet for 5-10 MB. Billedet vendes efter kameraets EXIF-oplysning.
 */
export async function shrinkPhoto(file: Blob): Promise<Blob> {
  return resizeImage(file, MAX_SIDE, 0.82)
}

/** Skalerer et billede ned til højst `maxSide` px på den lange led (JPEG). Bruges også til den visuelle rapport. */
export async function resizeImage(file: Blob, maxSide: number, quality: number): Promise<Blob> {
  let bmp: ImageBitmap
  try {
    bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    return file // fx HEIC som browseren ikke kan læse: gem originalen
  }
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height))
  const w = Math.round(bmp.width * scale)
  const h = Math.round(bmp.height * scale)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, w, h)
  bmp.close()
  return await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b ?? file), 'image/jpeg', quality))
}

export function photoPath(companyId: string, caseId: string, photoId: string) {
  return `${companyId}/${caseId}/${photoId}.jpg`
}

/** Henter billedet: først lokalt, ellers fra serveren (og gemmer det så det virker uden net bagefter). */
export async function loadPhoto(id: string, storagePath: string): Promise<Blob | null> {
  const local = await db.photo_blobs.get(id)
  if (local) return local.blob
  if (!navigator.onLine) return null
  const { data, error } = await supabase.storage.from(FOTO_BUCKET).download(storagePath)
  if (error || !data) return null
  await db.photo_blobs.put({ id, blob: data, uploaded: true })
  return data
}
