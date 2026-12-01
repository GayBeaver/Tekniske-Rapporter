# Laver startbiblioteket med skadestekster ud fra udtraek.py's output:
# samler ens tekster pr. kategori, vælger den hyppigste vurdering, risiko og bemærkning,
# og tæller hvor mange rapporter teksten er brugt i. Se udtraek.py for brug.
import json, sys, re, collections
src = json.load(open(sys.argv[1]))
UDV = {'TAG':'Tag','YDERVÆGGE':'Ydervægge','FUNDAMENT/SOKKEL':'Fundament og sokkel','DØRE/VINDUER/PORTE':'Døre, vinduer og porte'}
RUM = [  # (nøgleord, kategori) – første match vinder
 (r'bad|toilet', 'Badeværelse og toilet'),
 (r'køkken', 'Køkken'),
 (r'bryggers|teknik|fyrrum|vaskerum', 'Bryggers og teknikrum'),
 (r'krybekælder', 'Krybekælder'),
 (r'kælder', 'Kælder'),
 (r'tagrum|loft|skunk|hanebånd', 'Tagrum og loft'),
 (r'generel|indvendig', 'Indvendige generelle forhold'),
]
def kategori(bygningsdel, omraade):
    dele = [d.strip() for d in bygningsdel.split(' - ')]
    if 'UDEN PÅ' in omraade:
        return 'udvendig', UDV.get(dele[-1].upper(), dele[-1].capitalize())
    rum = ' '.join(dele[1:]).lower()
    for rx, k in RUM:
        if re.search(rx, rum): return 'indvendig', k
    return 'indvendig', 'Øvrige rum'
def ren(s):
    if not s: return None
    s = re.sub(r'\s+', ' ', s).strip()
    s = re.sub(r'\.{2,}$', '.', s)
    s = s.replace('borrebiller', 'borebiller')
    if s and s[-1] not in '.!?': s += '.'
    return s[0].upper() + s[1:]
def nøgle(s): return re.sub(r'[\W_]+', ' ', (s or '').lower()).strip()
grupper = collections.OrderedDict()
risici, bems = collections.Counter(), collections.Counter()
risiko_tekst, bem_tekst = {}, {}
for fil, rows in src.items():
    for r in rows:
        plac, kat = kategori(r['bygningsdel'], r['omraade'])
        sk, ri, be = ren(r['skade']), ren(r['risiko']), ren(r['bem'])
        k = (plac, kat, nøgle(sk))
        g = grupper.setdefault(k, {'placering': plac, 'kategori': kat, 'skade': sk, 'v': collections.Counter(), 'r': collections.Counter(), 'b': collections.Counter(), 'filer': set()})
        if fil in g['filer']: continue  # samme rapport i to udgaver
        g['filer'].add(fil); g['v'][r['vurdering']] += 1
        if ri: g['r'][ri] += 1; risici[nøgle(ri)] += 1; risiko_tekst.setdefault(nøgle(ri), ri)
        if be: g['b'][be] += 1; bems[nøgle(be)] += 1; bem_tekst.setdefault(nøgle(be), be)
ORDEN_V = ['kritisk','alvorlig','mindre_alvorlig','mulig']
ORDEN_K = list(UDV.values()) + [k for _, k in RUM] + ['Øvrige rum']
liste = []
for g in grupper.values():
    liste.append({'placering': g['placering'], 'kategori': g['kategori'], 'vurdering': g['v'].most_common(1)[0][0],
                  'skade': g['skade'], 'risiko': g['r'].most_common(1)[0][0] if g['r'] else None,
                  'bemaerkning': g['b'].most_common(1)[0][0] if g['b'] else None, 'brugt': len(g['filer'])})
liste.sort(key=lambda x: (x['placering'] != 'udvendig', ORDEN_K.index(x['kategori']) if x['kategori'] in ORDEN_K else 99, x['kategori'], ORDEN_V.index(x['vurdering']), -x['brugt'], x['skade']))
for i, x in enumerate(liste, 1): x['id'] = f'st-{i:03d}'
liste = [{'id': x.pop('id'), **x} for x in liste]
out = {
 'om': 'Startbibliotek med skadestekster udtrukket af tidligere tilstandsrapporter (Husweb, version 10.0). '
       'Kun tekster, ingen adresser, navne eller sagsnumre. Retning og placering (fx "mod syd") står stadig i nogle tekster og rettes på den enkelte sag.',
 'antal_rapporter': len(src),
 'vurderinger': {'kritisk': 'Kritisk skade', 'alvorlig': 'Alvorlig skade', 'mindre_alvorlig': 'Mindre alvorlig skade', 'mulig': 'Mulig skade'},
 'skadestekster': liste,
 'risikotekster': [{'tekst': risiko_tekst[k], 'brugt': n} for k, n in risici.most_common() if n >= 2],
 'bemaerkningstekster': [{'tekst': bem_tekst[k], 'brugt': n} for k, n in bems.most_common() if n >= 2],
}
json.dump(out, sys.stdout, ensure_ascii=False, indent=2)
