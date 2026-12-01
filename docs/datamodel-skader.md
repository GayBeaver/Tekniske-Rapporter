# Datamodel for skaderegistrering (forslag)

Bygger på skadesoversigterne i 27 tidligere tilstandsrapporter fra Husweb (464 skader i alt).
Startbiblioteket ligger i `supabase/seed/skadestekster.json` og laves med `scripts/skadestekster/`.

## Hvad rapporterne viser

- **Skaderne grupperes pr. bygning** (Beboelse, Garage, Udhus, Carport, Udestue, Vaskehus, Pergola, Drivhus …),
  og for hver bygning i *uden på* og *inde i*.
- **Uden på** bruges altid de samme fire bygningsdele: Tag, Ydervægge, Fundament/sokkel og Døre/vinduer/porte.
- **Inde i** bruges etage + rum med frit navn, fx "1. sal - Badeværelse mod nord" eller "Kælder - Teknikrum".
  Navnene er meget forskellige (99 forskellige i 27 rapporter), så rum skal være fritekst, men appen kan foreslå
  de almindelige: Badeværelse, Bryggers, Køkken, Entre, Stue, Værelse, Tagrum, Hanebåndsloft, Skunk, Kælderrum,
  Teknikrum, og "Indvendige generelle forhold".
- **Nummereringen løber fortløbende** gennem hele rapporten (1, 2, 3 … på tværs af bygninger). Den kan beregnes ud fra
  rækkefølgen og behøver ikke indtastes.
- **Hver skade har:** vurdering (en af fire), skadetekst (påkrævet), risiko (valgfri) og bemærkning (valgfri).
- **Vurderinger brugt:** alvorlig 46 %, mindre alvorlig 33 %, kritisk 21 %. "Mulig skade" blev ikke brugt
  i de 27 rapporter, men skal stadig kunne vælges.
- **Risiko og bemærkning genbruges meget.** "Der er risiko for yderligere skadesudvikling" står ved 48 skader.
  40 risikotekster og 18 bemærkninger går igen i mindst to skader. De skal kunne vælges fra en liste for sig,
  uafhængigt af skadeteksten.
- **Skadeteksterne er mere varierede:** 435 forskellige ud af 464. Mange er næsten ens og varierer kun i retning
  ("mod syd vest") eller omfang ("enkelte"/"flere"). Biblioteket skal derfor kunne søges i fritekst og filtreres på
  bygningsdel/rum, og teksten skal kunne rettes på sagen efter den er valgt.

## Tabeller

Alle tabeller får `company_id` og samme row level security som `cases` (kun eget firma), id'er laves i appen
(UUID), så de kan oprettes uden net og synkroniseres via udbakken ligesom sager.

```
case_buildings      bygninger på sagen
  id, case_id, company_id
  litra             A, B, C … (følger BBR's bygningsnummer)
  navn              "Beboelse", "Garage" …
  bbr_bygning_id    id_lokalId fra BBR (kan være tom)
  sort

case_rooms          rum inde i en bygning
  id, building_id, company_id
  etage             "Kælder", "Stueplan", "1. sal", "Tagetage" …
  navn              fritekst
  sort

damages             skader
  id, case_id, company_id, building_id
  placering         'udvendig' | 'indvendig'
  bygningsdel       'tag' | 'ydervaegge' | 'fundament_sokkel' | 'doere_vinduer_porte'   (kun udvendig)
  room_id           (kun indvendig)
  vurdering         'kritisk' | 'alvorlig' | 'mindre_alvorlig' | 'mulig'
  skade             tekst, påkrævet
  risiko            tekst, valgfri
  bemaerkning       tekst, valgfri
  skadestekst_id    hvilken bibliotekstekst den startede fra (til statistik "brugt")
  sort
  created_by, created_at, updated_at

damage_photos       fotos til en skade
  id, damage_id, company_id
  storage_path      fil i Supabase Storage (privat bucket pr. firma)
  tekst             billedtekst
  taget             tidspunkt
  sort
  (lokalt gemmes billedet som Blob i IndexedDB, indtil det er uploadet)

damage_texts        skadestekstbiblioteket
  id
  company_id        tom = standardbibliotek (fra seed), ellers firmaets egne
  user_id           tom = deles i firmaet, ellers kun brugerens egne
  placering, kategori, vurdering (forslag), skade, risiko (forslag), bemaerkning (forslag)
  brugt             tæller

phrase_texts        standardtekster til risiko og bemærkning
  id, company_id, user_id   (som ovenfor)
  slags             'risiko' | 'bemaerkning'
  tekst, brugt
```

## Sådan bruges biblioteket i appen

1. Fagpersonen vælger bygning og bygningsdel/rum.
2. Appen viser skadetekster for den kategori, de mest brugte først, og man kan søge.
3. Når man vælger en tekst, udfyldes vurdering, risiko og bemærkning med forslagene. Alt kan rettes.
4. Når man skriver en ny tekst eller retter en, kan den gemmes i *mit* eller *firmaets* bibliotek med ét tryk.
   Det løser problemet fra Husweb, hvor man ikke kan gemme egne skadestekster.

Standardbiblioteket fra seed-filen er skrivebeskyttet for alle firmaer. Rettelser gemmes som firmaets egen kopi.
