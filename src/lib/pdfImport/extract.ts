import type { PdfImage, PdfItem, PdfPage } from './parse'

/**
 * Læser tekst og ikoner ud af en PDF med pdf.js. Bruges både i appen og i testscriptet
 * (scripts/pdfimport/test.mjs), så pdf.js-modulet gives med som argument.
 *
 * Teksten gives med koordinater (y regnet fra toppen af siden), så tabellerne kan læses
 * ud fra kolonnernes placering. Vurderingen står som et farvet ikon (rød, gul, grå, mørk),
 * så for hvert lille billede gemmes dets gennemsnitsfarve.
 */

// Minimal beskrivelse af det, vi bruger fra pdf.js, så filen ikke afhænger af pakkens typer.
interface PdfJs {
  OPS: Record<string, number>
}
interface PdfDoc {
  numPages: number
  getPage(n: number): Promise<PdfPageProxy>
}
interface PdfPageProxy {
  getViewport(o: { scale: number }): { width: number; height: number }
  getTextContent(): Promise<{ items: unknown[] }>
  getOperatorList(): Promise<{ fnArray: number[]; argsArray: unknown[][] }>
  objs: { get(id: string, cb?: (o: unknown) => void): unknown; has?(id: string): boolean }
  commonObjs: { get(id: string, cb?: (o: unknown) => void): unknown; has?(id: string): boolean }
  cleanup?(): void
}

type M = [number, number, number, number, number, number]
const mul = (a: M, b: M): M => [
  a[0] * b[0] + a[2] * b[1],
  a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3],
  a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4],
  a[1] * b[4] + a[3] * b[5] + a[5],
]

export async function extractPages(pdfjs: PdfJs, doc: PdfDoc): Promise<PdfPage[]> {
  const pages: PdfPage[] = []
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n)
    const { height } = page.getViewport({ scale: 1 })
    // Operatorlisten først: så er skrifttyperne indlæst, og deres rigtige navne (fx "Raleway-Bold") kan slås op.
    const imgs = await images(pdfjs, page, height)
    const tc = await page.getTextContent()
    const fontNavn = new Map<string, string>()
    const navn = (id: string) => {
      if (!fontNavn.has(id)) {
        let n = id
        try {
          n = (page.commonObjs.get(id) as { name?: string } | null)?.name || id
        } catch {
          /* ikke indlæst */
        }
        fontNavn.set(id, n)
      }
      return fontNavn.get(id)!
    }
    const raw = (tc.items as { str?: string; transform?: number[]; width?: number; fontName?: string }[]).filter((i) => i.str !== undefined && i.transform)
    const items: PdfItem[] = raw
      .filter((i) => i.str!.trim())
      .map((i) => ({ x: i.transform![4], y: height - i.transform![5], w: i.width ?? 0, s: i.str!, f: navn(i.fontName ?? '') }))
    pages.push({ n, items, images: imgs })
    page.cleanup?.()
  }
  return pages
}

async function images(pdfjs: PdfJs, page: PdfPageProxy, height: number): Promise<PdfImage[]> {
  const ops = await page.getOperatorList()
  const O = pdfjs.OPS
  const out: PdfImage[] = []
  const stack: M[] = []
  let ctm: M = [1, 0, 0, 1, 0, 0]
  const farver = new Map<string, Promise<[number, number, number] | null>>()
  for (let i = 0; i < ops.fnArray.length; i++) {
    const fn = ops.fnArray[i]
    const args = ops.argsArray[i]
    if (fn === O.save) stack.push(ctm)
    else if (fn === O.restore) ctm = stack.pop() ?? [1, 0, 0, 1, 0, 0]
    else if (fn === O.transform) ctm = mul(ctm, args as unknown as M)
    else if (fn === O.paintImageXObject) {
      const id = args[0] as string
      const w = Math.abs(ctm[0]) || Math.abs(ctm[1])
      const h = Math.abs(ctm[3]) || Math.abs(ctm[2])
      // Vurderingsikonerne er små (ca. 20-35 pt). Store billeder (logo, fotos) er uinteressante.
      if (w > 60 || h > 60 || w < 5) continue
      if (!farver.has(id)) farver.set(id, gennemsnitsfarve(page, id))
      out.push({ x: ctm[4], y: height - ctm[5] - h, w, h, farve: null, id })
    }
  }
  for (const im of out) im.farve = await farver.get(im.id!)!
  return out
}

function hentObj(page: PdfPageProxy, id: string): Promise<unknown> {
  const store = id.startsWith('g_') ? page.commonObjs : page.objs
  return new Promise((resolve) => {
    try {
      store.get(id, resolve)
    } catch {
      resolve(null)
    }
    setTimeout(() => resolve(null), 3000)
  })
}

/** Gennemsnitsfarven af billedets synlige, farvede punkter (sort og hvidt tælles ikke med). */
async function gennemsnitsfarve(page: PdfPageProxy, id: string): Promise<[number, number, number] | null> {
  const img = (await hentObj(page, id)) as { width: number; height: number; data?: Uint8ClampedArray | Uint8Array; bitmap?: ImageBitmap; kind?: number } | null
  if (!img) return null
  let data: Uint8ClampedArray | Uint8Array | undefined = img.data
  let bpp = 0
  if (data) bpp = Math.round(data.length / (img.width * img.height))
  else if (img.bitmap && typeof OffscreenCanvas !== 'undefined') {
    const c = new OffscreenCanvas(img.bitmap.width, img.bitmap.height)
    const ctx = c.getContext('2d')!
    ctx.drawImage(img.bitmap, 0, 0)
    data = ctx.getImageData(0, 0, c.width, c.height).data
    bpp = 4
  }
  if (!data || (bpp !== 3 && bpp !== 4)) return null
  let r = 0
  let g = 0
  let b = 0
  let n = 0
  for (let i = 0; i + bpp <= data.length; i += bpp) {
    if (bpp === 4 && data[i + 3] < 128) continue
    const R = data[i]
    const G = data[i + 1]
    const B = data[i + 2]
    const max = Math.max(R, G, B)
    const min = Math.min(R, G, B)
    if (max < 20 || min > 235) continue // sort kant og hvidt symbol
    r += R
    g += G
    b += B
    n++
  }
  return n ? [r / n, g / n, b / n] : null
}
