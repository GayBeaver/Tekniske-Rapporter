# Tekniske Rapporter

App til bygningssagkyndige: tilstandsrapporter og byggetekniske rapporter, også uden net.
Bygges som afløser for Husweb og sælges til mange firmaer.

**Teknik:** React + Vite som installerbar webapp (PWA), lokal database i browseren (IndexedDB via Dexie),
Supabase i EU som server (database, log ind, senere fillager).

## Hvad er med nu

- Log ind med e-mail og adgangskode, glemt adgangskode, to-faktor med godkendelses-app
- Firmaer og brugere: den der opretter et firma bliver administrator og kan invitere kolleger
  som fagperson eller administrator
- Firma- og brugerprofil (bruges senere under "Udarbejdet af" i rapporten)
- Sagsliste med tilsynsdato, løbenummer, ejer, adresse, postnr., fagperson og status,
  søgning, filtre, sortering og sletning af kladder
- Opret og ret sager, også uden net. Ændringer synkroniseres, når der er forbindelse igen
- Kan installeres som program på Windows tablet-PC, iPad og Android
- Tastaturgenveje i sagslisten: `/` søger, `N` opretter ny sag
- Skaderegistrering: bygninger (kan hentes fra BBR), de fire faste bygningsdele uden på og rum inde i,
  skader med vurdering, skadetekst, risiko, bemærkning og fotos fra kameraet. Forslag fra skadestekstbiblioteket,
  og egne tekster kan gemmes i "mit" eller firmaets bibliotek. Virker også uden net, fotos sendes når der er net igen
- Sælgeroplysninger: Husweb-spørgeskemaet på sagen, som sælger kan udfylde og skrive under på tabletten
- Rapport som PDF: forside, bygninger fra BBR, skadesoversigt pr. bygning med vurdering og fotos. Laves i browseren
  med "Gem som PDF", også uden net. Står der "Udkast" på forsiden, er sagen ikke indberettet endnu
- Oversigtsfoto og nærfoto på hver skade: skaden markeres med en ring på oversigtsfotoet, så man kan se, hvor den sidder
- Visuel rapport: et delbart link (`/r/<kode>`), som køber og mægler kan åbne på mobilen uden login. Viser skaderne med
  oversigtsfoto, nærfoto og zoom, bygninger, materialer og bemærkninger. Se afsnittet "Visuel rapport" nedenfor

## Sikkerhed

- Hvert firma ser kun egne data. Det håndhæves i databasen med row level security,
  ikke kun i appen (se `supabase/migrations/0001_init.sql`)
- Kun kladder kan slettes, og indberettede sager kan ikke rettes
- Revisionslog over hvem der har oprettet, ændret og slettet sager (kun administratorer kan se den)
- Log ud sletter alle sager fra enheden
- Kun inviterede kan få en konto, og kun platform-administratorer kan oprette firmaer (se "Adgang" nedenfor)
- Appen bruger kun Supabase "anon"-nøglen. **Service role-nøglen må aldrig komme i appen eller i git.**

## Drift

Appen lægges online på Render med domænet boligrap.dk. Se [docs/drift-render.md](docs/drift-render.md)
(Render, DNS, Supabase, sikkerhed og GDPR). Privatlivspolitikken ligger på `/privatliv`.

## Kom i gang (første gang)

### 1. Supabase

1. Opret et projekt på [supabase.com](https://supabase.com) i regionen **EU (Frankfurt eller Stockholm)**.
2. Gå til **SQL Editor → New query**, indsæt hele indholdet af `supabase/migrations/0001_init.sql` og tryk **Run**.
   Gør det samme med `0002_grants.sql` (giver appen adgang til tabellerne). Kør altid filerne i rækkefølge.
3. Gå til **Authentication → URL Configuration** og sæt **Site URL** til `http://localhost:5173`
   (senere den rigtige adresse, når appen er lagt online).
4. Gå til **Authentication → Providers → Email** og tjek at "Confirm email" er slået til.
5. Gå til **Project Settings → API** og find **Project URL** og **anon public**-nøglen.

**Opdatering:** når der kommer en ny fil i `supabase/migrations`, skal den køres på samme måde. For skaderegistrering er det
`0004_skader.sql` (laver tabellerne og en privat mappe "fotos" til billeder under Storage) og
`0005_saelger.sql` (sælgeroplysninger på sagen).

### 2. Kør appen på din computer

Kræver [Node.js](https://nodejs.org) version 20 eller nyere.

```bash
npm install
cp .env.example .env.local     # på Windows: copy .env.example .env.local
```

Åbn `.env.local` og indsæt Project URL og anon-nøglen. Filen kommer ikke med i git.

```bash
npm run dev
```

Åbn http://localhost:5173, opret en konto, bekræft e-mailen og opret dit firma.

### 3. Installer som app

Offline-delen og "Installer" virker i den byggede version:

```bash
npm run build
npm run preview
```

Åbn adressen i Edge eller Chrome og vælg **Installer app** i adresselinjen.
Til tablets skal appen ligge på en rigtig adresse med https (fx Vercel eller Netlify, EU-region).

## Adressesøgning og BBR

Når man opretter en sag, søger man adressen frem og vælger den på listen. Så udfyldes postnr., by,
kommunenr. og BFE-nr. automatisk, og bygningerne hentes fra BBR (anvendelse, opførelsesår, areal, tag og ydervægge).
Data gemmes på sagen, så de også er der uden net.

- **Adressesøgning** bruger Klimadatastyrelsens *Adressevælger* (afløseren for DAWA). Den kræver ingen nøgle.
- **BBR** hentes fra Datafordeleren gennem en lille serverfunktion i Supabase (`supabase/functions/bbr`),
  så API-nøglen aldrig ligger i appen.

### Opsætning (én gang)

1. **Database:** kør `supabase/migrations/0003_bbr.sql` i Supabase under SQL Editor.
2. **API-nøgle fra Datafordeleren:** brug den nye selvbetjeningsportal
   [portal.datafordeler.dk/hjem](https://portal.datafordeler.dk/hjem), ikke den gamle "Konto"-side på
   datafordeler.dk (dens "tjenestebrugere" virker ikke med BBR-tjenesten).
   - Log ind med MitID, eller vælg "Opret Bruger" med e-mail og bekræft e-mailen.
   - Opret et *IT-system* (fx "Tekniske Rapporter").
   - Åbn IT-systemet, find "API-Keys", tryk "Opret", giv nøglen et navn og tryk "Opret".
   - Tryk "Kopier". Nøglen vises kun én gang og virker efter 15 minutter. Den gælder i 2 år og kan forlænges.
   - Del den ikke i chat eller i git.
3. **Gem nøglen i Supabase:** gå til **Edge Functions → Secrets** og tilføj
   navnet `DATAFORDELER_API_KEY` med nøglen som værdi.
4. **Læg funktionen op:** se næste afsnit.
5. Prøv at oprette en ny sag og søg en adresse frem.

### Læg serverfunktionen op (og igen, hver gang den er ændret)

**Nemmest, med kommandolinjen** (ingen kopiering). Første gang:

```bash
npx supabase login
npx supabase link --project-ref DIT-PROJEKT-ID
```

Projekt-id'et er den del af din Supabase-adresse, der står før `.supabase.co`.
Derefter, hver gang funktionen er ændret:

```bash
git pull
npm run deploy:bbr
```

**Eller i browseren:** gå til **Edge Functions → bbr → Code**, slet al koden, indsæt hele indholdet af
`supabase/functions/bbr/index.ts` fra din computer (efter `git pull`) og tryk **Deploy**.
Første gang laves funktionen under **Deploy a new function → Via Editor** med navnet `bbr`.
Lad "Verify JWT" være slået til, så kun loggede brugere kan bruge den.

**Tjek versionen:** øverst i koden står `const VERSION = '…'`. Er den lagt op i en ældre udgave,
end appen forventer, skriver appen det i kortet "Bygninger fra BBR".

Får du en fejl i kortet "Bygninger fra BBR", står der hvad der mangler. Den præcise fejl fra
Datafordeleren kan også ses i Supabase under **Edge Functions → bbr → Logs**.

## Visuel rapport

Den bygningssagkyndige åbner sagen, trykker **Visuel rapport → Publicér**, og appen laver et link med en
tilfældig kode på 22 tegn. Køberen ser et fastlåst øjebliksbillede: retter man i sagen bagefter, skal man trykke
**Opdatér**. Linket virker i 12 måneder fra seneste publicering og kan trækkes tilbage eller skiftes ud.
Ejerens navn og sælgeroplysningerne kommer ikke med, og enkelte fotos kan fravælges.

### Opsætning (én gang, og igen når funktionen er ændret)

1. Kør `supabase/migrations/0008_visuel.sql` og `0009_visuel_service_role.sql` i Supabase under **SQL Editor**. Den laver tabellen `public_reports`,
   den private bucket `visuel` og felterne til oversigts-/nærfoto på `damage_photos`.
2. Læg serverfunktionen `visuel` op:

   ```bash
   git pull
   npm run deploy:visuel
   ```

   Eller i browseren: **Edge Functions → Deploy a new function → Via Editor**, navn `visuel`, indsæt
   `supabase/functions/visuel/index.ts`, og **slå "Verify JWT" fra** (køberen er ikke logget ind).
   Funktionen bruger serverens egen nøgle, som Supabase selv giver den; der skal ikke sættes nogen hemmelighed.
3. Hostingen skal sende alle adresser til `index.html` (også `/r/...`). På Render: **Redirects/Rewrites** med
   kilde `/*`, destination `/index.html`, handling **Rewrite**.

## Link til sælger (sælgeroplysninger)

På siden **Sælger** trykker fagpersonen **Lav link til sælger** og sender linket med sms, mail eller QR-kode.
Sælger åbner `/s/<kode>` uden at logge ind, svarene gemmes undervejs, og sælger trykker **Send svarene** til sidst.
Når fagpersonen åbner siden **Sælger** igen, hentes indsendte svar ind af sig selv (ellers **Hent sælgers svar**).
Det sælger har svaret, lægges oven på det, der allerede står på sagen. Linket kan lukkes, og det virker ikke,
når sagen er indberettet.

Opsætning (én gang): kør `supabase/migrations/0010_saelger_link.sql` i Supabase under **SQL Editor**.
Der er ingen serverfunktion at lægge op. Hostingen skal sende `/s/...` til `index.html` (samme regel som `/r/...`).

## Adgang: kun inviterede

Ingen kan oprette sig selv. Sådan kommer man ind:

- **Ny kollega:** firmaets administrator skriver e-mailen under **Indstillinger → Brugere i firmaet** og trykker
  **Inviter**. Personen får en mail, klikker på linket, skriver navn og vælger adgangskode og er straks i firmaet.
- **Nyt kundefirma:** kun platform-administratorer (jer, der driver appen) ser **Indstillinger → Kundefirmaer**.
  Skriv firmanavn, CVR og e-mail på firmaets administrator, og tryk **Opret firma og send invitation**.

Opsætning (én gang):

1. Kør `supabase/migrations/0011_adgang.sql` i **SQL Editor**. Administratorerne af de firmaer, der findes i
   forvejen, bliver platform-administratorer. Flere tilføjes med
   `insert into public.platform_admins (user_id) select id from auth.users where lower(email) = lower('navn@firma.dk');`
2. Læg mailfunktionen op: `npm run deploy:inviter` (`npm.cmd run deploy:inviter` i PowerShell).
3. **Authentication → Sign In / Providers**: slå **Allow new users to sign up** fra. Invitationer virker stadig.
4. **Authentication → Auth Hooks → Add hook → Before User Created**: vælg **Postgres**, schema `public`, funktion
   `hook_before_user_created`. Så afviser Supabase alle nye konti uden en åben invitation, også hvis punkt 3
   en dag bliver slået til igen.
5. **Authentication → URL Configuration**: appens adresse skal stå under **Site URL** eller **Redirect URLs**,
   ellers går linket i invitationsmailen til en forkert side.
6. Valgfrit: **Authentication → Emails → Invite user** kan oversættes til dansk.

## Mappestruktur

```
src/
  auth/AuthProvider.tsx   log ind, firma, rolle (virker også offline)
  lib/db.ts               lokal database (Dexie)
  lib/sync.ts             udbakke og synkronisering med Supabase
  lib/cases.ts            gem og slet sager lokalt
  pages/                  skærmene
  visuel/                 køberens side af den visuelle rapport (indlæses for sig, uden login)
  saelger/                sælgers side til sælgeroplysninger (/s/<kode>, uden login)
supabase/functions/       serverfunktioner (bbr, visuel)
supabase/migrations/      databaseskema og sikkerhedsregler
```

## Næste skridt

1. Bemærkninger, materialer pr. bygning og hustypebeskrivelse i rapporten
2. Side til at rette og slette egne skadestekster i biblioteket. Et startbibliotek med 435 skadestekster fra tidligere rapporter
   ligger i `supabase/seed/skadestekster.json`, og forslaget til datamodellen står i `docs/datamodel-skader.md`
3. Indberetning til Erhvervsstyrelsen, når adgangen til deres backend er på plads

## Visuel rapport fra PDF

På sagslisten: **📄 Visuel rapport fra PDF**. Upload en færdig tilstandsrapport eller byggeteknisk rapport
(Erhvervsstyrelsens skema, version 10.0, fx fra Husweb). PDF'en læses i browseren med pdf.js
(`src/lib/pdfImport`), og der oprettes en sag med bygninger, rum og skader (vurderingen aflæses ud fra
ikonets farve). Teksterne står fast; man tager fotos til skaderne og publicerer den visuelle rapport som
normalt. Indhold uden egne felter (materialer, bemærkninger, hustype m.m.) gemmes i `cases.rapport.importeret`.
Ingen ny migration.

Test indlæsningen på rigtige rapporter (læg dem ikke i git):

```
node --experimental-strip-types scripts/pdfimport/test.mjs sti/til/*.pdf
```
