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

## Sikkerhed

- Hvert firma ser kun egne data. Det håndhæves i databasen med row level security,
  ikke kun i appen (se `supabase/migrations/0001_init.sql`)
- Kun kladder kan slettes, og indberettede sager kan ikke rettes
- Revisionslog over hvem der har oprettet, ændret og slettet sager (kun administratorer kan se den)
- Log ud sletter alle sager fra enheden
- Appen bruger kun Supabase "anon"-nøglen. **Service role-nøglen må aldrig komme i appen eller i git.**

## Kom i gang (første gang)

### 1. Supabase

1. Opret et projekt på [supabase.com](https://supabase.com) i regionen **EU (Frankfurt eller Stockholm)**.
2. Gå til **SQL Editor → New query**, indsæt hele indholdet af `supabase/migrations/0001_init.sql` og tryk **Run**.
   Gør det samme med `0002_grants.sql` (giver appen adgang til tabellerne). Kør altid filerne i rækkefølge.
3. Gå til **Authentication → URL Configuration** og sæt **Site URL** til `http://localhost:5173`
   (senere den rigtige adresse, når appen er lagt online).
4. Gå til **Authentication → Providers → Email** og tjek at "Confirm email" er slået til.
5. Gå til **Project Settings → API** og find **Project URL** og **anon public**-nøglen.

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

## Mappestruktur

```
src/
  auth/AuthProvider.tsx   log ind, firma, rolle (virker også offline)
  lib/db.ts               lokal database (Dexie)
  lib/sync.ts             udbakke og synkronisering med Supabase
  lib/cases.ts            gem og slet sager lokalt
  pages/                  skærmene
supabase/migrations/      databaseskema og sikkerhedsregler
```

## Næste skridt

1. Adressesøgning med BBR, kommunenr. og BFE via Datafordeleren (kræver webbruger på datafordeler.dk).
   DAWA lukkede 1. juli 2026.
2. Sælgeroplysninger, som skal være udfyldt før rapporten kan startes
3. Bygninger, bygningsdele og skader med fotos
4. Skadestekstbibliotek pr. bruger og firma
5. Indberetning til Erhvervsstyrelsen, når adgangen til deres backend er på plads
