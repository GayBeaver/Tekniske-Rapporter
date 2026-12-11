// Prøver PDF-indlæsningen af på rigtige rapporter.
// Brug: node --experimental-strip-types scripts/pdfimport/test.mjs rapport1.pdf rapport2.pdf ... [--json]
// PDF'erne indeholder personoplysninger og skal ikke lægges i git.
import fs from 'node:fs'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import { extractPages } from '../../src/lib/pdfImport/extract.ts'
import { parseRapport } from '../../src/lib/pdfImport/parse.ts'

const args = process.argv.slice(2)
const asJson = args.includes('--json')
let fejl = 0
for (const f of args.filter((a) => a !== '--json')) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(f)), verbosity: 0, fontExtraProperties: true }).promise
  const pages = await extractPages(pdfjs, doc)
  try {
    const r = parseRapport(pages)
    if (asJson) {
      console.log(JSON.stringify(r, null, 1))
      continue
    }
    const v = {}
    for (const s of r.skader) v[s.vurdering ?? '?'] = (v[s.vurdering ?? '?'] ?? 0) + 1
    console.log(
      `${f.split('/').pop()}: ${r.type} | ${r.adresse}, ${r.postnr} ${r.by} | ${r.lobenummer} | besigtiget ${r.besigtiget} | ${r.bygninger.map((b) => `${b.litra ?? '-'} ${b.navn} (${b.materialer.length} mat.)`).join(', ')} | ${r.skader.length} skader ${JSON.stringify(v)} | ${r.bemaerkninger.length} bem. | ${r.opmaerksomhed.length} opm. | tag ${r.tag_levetid.length} | hustype ${r.hustype?.navn ?? '-'} (${r.hustype?.kendetegn.length ?? 0} afsnit) | ${r.fagperson.navn} / ${r.fagperson.firma}`,
    )
    // Appen nummererer skaderne selv (bygning for bygning, udvendigt i fast rækkefølge, så rum).
    // Tjek at det giver samme numre som rapporten.
    const DELE = ['tag', 'ydervaegge', 'doere_vinduer_porte', 'fundament_sokkel']
    const rum = []
    for (const s of r.skader) if (s.placering === 'indvendig' && !rum.some((x) => x.b === s.bygning && x.e === s.etage && x.r === s.rum)) rum.push({ b: s.bygning, e: s.etage, r: s.rum })
    const orden = []
    r.bygninger.forEach((_, bi) => {
      for (const del of DELE) orden.push(...r.skader.filter((s) => s.bygning === bi && s.placering === 'udvendig' && s.bygningsdel === del))
      for (const x of rum.filter((x) => x.b === bi)) orden.push(...r.skader.filter((s) => s.bygning === bi && s.placering === 'indvendig' && s.etage === x.e && s.rum === x.r))
    })
    if (orden.length !== r.skader.length || orden.some((s, i) => s.nr !== i + 1)) { fejl++; console.log('   ! NUMRE PASSER IKKE') }
    for (const a of r.advarsler) console.log('   ! ' + a)
  } catch (e) {
    fejl++
    console.log(`${f}: FEJL ${e.message}`)
  }
}
process.exit(fejl ? 1 : 0)
