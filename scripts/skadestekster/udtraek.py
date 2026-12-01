# Trækker skadesoversigten ud af tilstandsrapporter fra Husweb (PDF, version 10.0).
# Vurderingen står som et ikon i PDF'en, så den aflæses ved at sammenligne ikonet med
# forklaringen "Sådan fungerer vurderingssystemet" i samme rapport.
#
# Brug (kræver Python 3 og pdfplumber: pip install pdfplumber):
#   python udtraek.py rapport1.pdf rapport2.pdf ... > skader.json
#   python byg.py skader.json > ../../supabase/seed/skadestekster.json
#
# PDF'erne indeholder personoplysninger og skal ikke lægges i git. Kun det færdige bibliotek kommer med.
import pdfplumber, sys, json, hashlib, re
def imghash(page, im):
    try: return hashlib.md5(im['stream'].get_data()).hexdigest()[:10]
    except Exception: return im.get('name')
def legend(pdf):
    for p in pdf.pages:
        t = p.extract_text() or ''
        if 'SÅDAN FUNGERER VURDERINGSSYSTEMET' in t:
            ims = sorted([i for i in p.images if tuple(i['srcsize'])==(114,96)], key=lambda i: i['top'])
            labels = ['kritisk','alvorlig','mindre_alvorlig','mulig']
            return {imghash(p,i): labels[k] for k,i in enumerate(ims[-4:])}
    return {}
COLS = [(0,78,'nr'),(78,129,'v'),(129,276,'skade'),(276,412,'risiko'),(412,999,'bem')]
def parse(path):
    pdf = pdfplumber.open(path)
    leg = legend(pdf)
    out=[]; section=None; area=None; cur=None; active=False; lastrid=None
    for p in pdf.pages:
        t = p.extract_text() or ''
        if 'SKADESOVERSIGT' in t and 'VURDERINGSSYSTEMET' in t: active=True; continue
        if not active: continue
        if re.search(r'SÆLGEROPLYSNINGER|ANDRE FORHOLD|^\s*BYGNINGSOPLYSNINGER', t, re.M) and 'Nr.' not in t: 
            if cur: out.append(cur); cur=None
            break
        if not [i for i in p.images if tuple(i['srcsize'])==(114,96)]:
            if cur: out.append(cur); cur=None
            break
        heads = [r for r in p.rects if r['height']>20 and r['height']<40 and r['width']>400]
        words = p.extract_words(keep_blank_chars=False, use_text_flow=False)
        lines={}
        for w in words:
            lines.setdefault(round(w['top']), []).append(w)
        for top in sorted(lines):
            ws = sorted(lines[top], key=lambda w:w['x0'])
            txt=' '.join(w['text'] for w in ws)
            inhead=[r for r in heads if r['top']-2<=top<=r['bottom']]
            if inhead:
                col = inhead[0]['non_stroking_color']
                if txt.startswith('Nr.'): continue
                rid=(p.page_number, round(inhead[0]['top']))
                if isinstance(col,(list,tuple)) and col[0]<0.3: area=txt
                elif rid==lastrid: section=section+' '+txt
                else: section=txt
                lastrid=rid
                continue
            if txt.startswith('Version:') or txt.startswith('Nr. '): continue
            byc={}
            for w in ws:
                for a,b,n in COLS:
                    if a<=w['x0']<b: byc.setdefault(n,[]).append(w['text'])
            nr = ' '.join(byc.get('nr',[]))
            if re.fullmatch(r'\d{1,3}', nr):
                if cur: out.append(cur)
                ims=[i for i in p.images if 78<=i['x0']<129 and -25<i['top']-top<8]
                v = leg.get(imghash(p,ims[0]),'?') if ims else None
                cur={'nr':int(nr),'omraade':area,'bygningsdel':section,'vurdering':v,'skade':[],'risiko':[],'bem':[]}
            if cur:
                for k in ('skade','risiko','bem'): cur[k]+=byc.get(k,[])
    if cur: out.append(cur)
    for d in out:
        for k in ('skade','risiko','bem'):
            s=' '.join(d[k]).strip(); d[k]= None if s in ('-','.','') else s
    return out
res={}
for f in sys.argv[1:]:
    res[f.split('/')[-1]]=parse(f)
json.dump(res, sys.stdout, ensure_ascii=False, indent=1)
