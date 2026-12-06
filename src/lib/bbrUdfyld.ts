import { db } from './db'
import { withLitra } from './bbr'
import { newId, nextSort, saveBuilding } from './damages'
import { foreslaaHustype } from './hustyper'
import { materialerFraBbr, medStandard, standardLevetid, tagFraBbr } from './rapport'
import type { BbrBygning, BbrData, Case, MaterialValg } from './types'

/** Navn på en bygning på sagen ud fra BBR's anvendelse. */
export function bygningsnavnFraBbr(b: BbrBygning) {
  if (b.egen) return b.navn || 'Bygning'
  const code = String(b.byg021BygningensAnvendelse ?? '')
  if (code.startsWith('1') || code === '510') return 'Beboelse'
  const navne: Record<string, string> = { '910': 'Garage', '920': 'Carport', '930': 'Udhus', '940': 'Drivhus', '950': 'Overdækning', '960': 'Udestue', '585': 'Anneks', '185': 'Anneks' }
  return navne[code] ?? 'Bygning'
}

/**
 * Udfyld det, der kan udfyldes ud fra BBR, når BBR er hentet. Rører kun det, der er tomt:
 * hustype, sagens bygninger (litra A, B, C …), tag og ydervægge under materialer, og tagets restlevetid.
 * Returnerer ændringerne til sagen og en kort liste over, hvad der er udfyldt.
 */
export async function udfyldFraBbr(c: Case, bbr: BbrData): Promise<{ patch: Partial<Case>; udfyldt: string[] }> {
  const udfyldt: string[] = []
  const patch: Partial<Case> = {}
  const rows = withLitra(bbr.bygninger)
  const main = rows[0]

  if (!c.house_type) {
    const h = foreslaaHustype(main)
    if (h) {
      patch.house_type = h
      udfyldt.push('hustype')
    }
  }

  const rapport = medStandard(c.rapport)
  let rapportRettet = false

  // Bygningerne oprettes kun, hvis sagen ikke har nogen endnu, så der aldrig kommer dubletter.
  const eksisterende = await db.case_buildings.where('case_id').equals(c.id).toArray()
  if (eksisterende.length === 0 && rows.length) {
    let sort = nextSort(eksisterende)
    const materialer = { ...rapport.materialer }
    for (const b of rows) {
      const now = new Date().toISOString()
      const saved = await saveBuilding({
        id: newId(),
        case_id: c.id,
        company_id: c.company_id,
        litra: b.litra,
        navn: bygningsnavnFraBbr(b),
        bbr_bygning_id: b.id_lokalId,
        sort: sort++,
        created_at: now,
        updated_at: now,
      })
      const fra = materialerFraBbr(b)
      if (Object.keys(fra).length) {
        materialer[saved.id] = Object.fromEntries(Object.entries(fra).map(([k, valgt]) => [k, { valgt } satisfies MaterialValg]))
      }
    }
    rapport.materialer = materialer
    rapportRettet = true
    udfyldt.push(`${rows.length} bygning${rows.length > 1 ? 'er' : ''}`, 'tag og ydervægge')
  }

  if (rapport.tag_levetid.length === 0 && main) {
    const type = tagFraBbr(main.byg033Tagdaekningsmateriale)
    if (type) {
      rapport.tag_levetid = [
        {
          id: crypto.randomUUID(),
          del: 'Tagbelægning',
          type,
          etableret: main.byg027OmTilbygningsaar ?? main.byg026Opfoerelsesaar ?? null,
          levetid: standardLevetid('Tagbelægning', type),
        },
      ]
      rapportRettet = true
      udfyldt.push('tagets restlevetid')
    }
  }

  if (rapportRettet) patch.rapport = rapport
  return { patch, udfyldt }
}
