# Drift: appen på Render med boligrap.dk

Appen er en statisk side (HTML/JS/CSS) hos Render. Alle data ligger i Supabase i EU.
Render-opsætningen står i `render.yaml` (bygning, adresser, sikkerhedsheadere og cache).

Gør trinnene i rækkefølge. Det tager ca. 1 time plus ventetid på DNS.

## 1. Supabase

1. **Region:** tjek under **Project Settings → General**, at projektet ligger i EU (Frankfurt eller Stockholm).
   Ligger det i USA, skal der laves et nyt projekt i EU, før der kommer rigtige data ind.
2. **Plan:** skift til **Pro** (ca. 25 USD/md.). Gratis-projekter sættes på pause efter en uges inaktivitet og har ingen
   automatisk backup. Pro har daglig backup i 7 dage.
3. **Migrationer:** kør alle filer i `supabase/migrations` i rækkefølge (0001 → nyeste), hvis det ikke er gjort.
4. **Authentication → URL Configuration:**
   - Site URL: `https://boligrap.dk`
   - Redirect URLs: `https://boligrap.dk/**` (behold `http://localhost:5173/**` til udvikling)
5. **Authentication → Sign In / Providers:** "Allow new users to sign up" skal være **slået fra**, og hooken
   `hook_before_user_created` skal være slået til (se README, afsnittet "Adgang").
6. **E-mail (SMTP):** Supabases indbyggede e-mail må kun bruges til test og sender kun til medlemmer af jeres
   Supabase-team. Invitationer til kunder kræver egen SMTP under **Authentication → Emails → SMTP Settings**,
   fx fra en EU-udbyder eller jeres eksisterende mailudbyder, med afsender `noreply@boligrap.dk`.
   Husk at tilføje udbyderens SPF/DKIM-poster i DNS, ellers ender mails i spam.
7. **Edge Functions:** deploy `bbr`, `inviter` og `visuel` (`npm run deploy:bbr`, `deploy:inviter`, `deploy:visuel`),
   og tjek at secret `DATAFORDELER_API_KEY` er sat.
8. **Sikkerhed:** åbn **Advisors → Security Advisor** og ret alle røde punkter. Slå to-faktor til på jeres egne
   Supabase-konti (Account → Security).

## 2. Render

1. **New → Blueprint**, vælg repoet `GayBeaver/Tekniske-Rapporter`. Render læser `render.yaml`.
2. Udfyld de to værdier, Render spørger om:
   - `VITE_SUPABASE_URL` = Project URL fra Supabase (Project Settings → API)
   - `VITE_SUPABASE_ANON_KEY` = **anon/publishable**-nøglen. Aldrig service_role/secret-nøglen.
3. Vent på første build. Appen kan nu åbnes på `https://boligrap.onrender.com` (eller det navn Render giver).
4. Gå til servicen → **Settings → Custom Domains**. `boligrap.dk` står der allerede fra `render.yaml`
   (ellers tilføj den). Render viser de DNS-poster, der skal laves.

Statiske sider er gratis hos Render. Ny version kommer automatisk, når noget merges til `main`.

## 3. DNS hos domæneudbyderen (boligrap.dk)

| Type  | Navn  | Værdi                       |
|-------|-------|-----------------------------|
| A     | `@`   | `216.24.57.1`               |
| CNAME | `www` | `boligrap.onrender.com`     |

- Brug den værdi, Render viser, hvis den er anderledes.
- Slet eventuelle **AAAA**-poster på `@` og `www` (Render bruger kun IPv4).
- Understøtter udbyderen ALIAS/ANAME på `@`, må den bruges i stedet for A-posten.
- Tryk **Verify** i Render. Render laver selv HTTPS-certifikatet, når DNS virker (minutter til få timer).

## 4. Tjek efter lancering

- Åbn `https://boligrap.dk`, log ind, opret en testsag med foto, og tjek at den synker.
- `http://boligrap.dk` og `www.boligrap.dk` skal sende videre til `https://boligrap.dk`.
- Send en invitation til en testadresse uden for teamet, og tjek at mailen kommer frem.
- Tjek headerne på [securityheaders.com](https://securityheaders.com) (bør give A).
- Åbn en visuel rapport (`/r/...`) og et sælgerlink (`/s/...`) på en mobil uden login.
- Se i browserens konsol (F12), at der ikke står "Content Security Policy"-fejl. Gør der, skal domænet tilføjes
  i `Content-Security-Policy` i `render.yaml`.

## 5. Regler (GDPR) før første kunde

- **Databehandleraftaler med underleverandører:**
  - Supabase: databehandleraftalen (DPA) er en del af deres vilkår. Gem en kopi (supabase.com/legal/dpa),
    og hent evt. en underskrevet udgave i dashboardet under organisationens **Legal Documents**.
  - Render: DPA er en del af deres vilkår (render.com/privacy og DPA). Render ser kun IP-adresser, ingen sagsdata.
  - E-mailudbyderen (SMTP): skal også have en databehandleraftale.
- **Databehandleraftale med kunderne:** firmaerne er dataansvarlige for sagerne, JC Boligsyn ApS er databehandler.
  Hver kunde skal acceptere en databehandleraftale (fx som bilag til abonnementsvilkårene).
- **Privatlivspolitik:** ligger på `/privatliv`. Udfyld CVR, adresse og kontakt-e-mail i `src/lib/juridisk.ts`.
- **Fortegnelse** over behandlinger (art. 30): et simpelt dokument med hvad, hvorfor, hvor og hvor længe.
- **Cookies:** appen bruger kun teknisk nødvendigt lager (log ind og offline-data), så der skal ikke være cookie-banner.
  Kommer der statistik eller andre tredjepartsværktøjer på, skal det ændres.
- **Sikkerhedsbrud:** skal anmeldes til Datatilsynet inden 72 timer. Notér hvem der gør hvad.

## Hvad koden allerede sørger for

- HTTPS overalt (HSTS), og siden kan ikke indlejres på andre sider (clickjacking).
- Content-Security-Policy: kun egne scripts, Supabase og Adressevælgeren.
- Ingen henviser-adresse (Referrer-Policy: no-referrer), så delte koder ikke slipper ud via links.
- Kamera kun for appen selv; mikrofon, position osv. er slået fra.
- Delte links (`/r/`, `/s/`) og resten af appen er spærret for søgemaskiner.
- Hvert firma ser kun egne data (row level security i databasen), kun inviterede kan få konto,
  og offentlige rapporter udleveres via en serverfunktion med lange tilfældige koder og kortlivede foto-links.
