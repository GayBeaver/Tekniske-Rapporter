import { PRIVATLIV_OPDATERET, UDBYDER } from '../lib/juridisk'
import { formatDate } from '../lib/format'

/**
 * Privatlivspolitik (/privatliv). Kan åbnes uden login, også fra køberens og sælgers links.
 * Teksten beskriver, hvordan appen faktisk behandler data. Ret den, hvis det ændrer sig
 * (fx ny underleverandør eller nye data), og ret PRIVATLIV_OPDATERET.
 */
export function PrivatlivPage() {
  const kontakt = UDBYDER.email ? (
    <a href={`mailto:${UDBYDER.email}`}>{UDBYDER.email}</a>
  ) : (
    'den bygningssagkyndige, du har haft kontakt med'
  )

  return (
    <div className="main privatliv">
      <p>
        <a href="/">← Til forsiden</a>
      </p>
      <h1>Privatlivspolitik</h1>
      <p className="muted small">Senest opdateret {formatDate(PRIVATLIV_OPDATERET)}</p>

      <h2>Kort fortalt</h2>
      <ul>
        <li>Appen bruges af bygningssagkyndige til tilstandsrapporter og byggetekniske rapporter.</li>
        <li>Alle data gemmes i EU. Vi sælger ikke data og bruger ikke reklame- eller analysecookies.</li>
        <li>Hvert firma kan kun se sine egne sager.</li>
      </ul>

      <h2>Hvem er ansvarlig?</h2>
      <p>
        Appen drives af {UDBYDER.navn}
        {UDBYDER.cvr && <>, CVR {UDBYDER.cvr}</>}
        {UDBYDER.adresse && <>, {UDBYDER.adresse}</>}.
      </p>
      <p>
        <strong>Sager og rapporter:</strong> Det firma af bygningssagkyndige, som har lavet rapporten, er dataansvarligt for
        oplysningerne i sagen (fx ejer, adresse, sælgeroplysninger og fotos). {UDBYDER.navn} behandler dem kun på firmaets vegne
        som databehandler efter en databehandleraftale. Spørgsmål om en konkret rapport skal derfor stilles til det firma, der har
        lavet den.
      </p>
      <p>
        <strong>Brugerkonti:</strong> {UDBYDER.navn} er dataansvarlig for oplysninger om brugerne af appen (navn, e-mail, firma,
        log ind).
      </p>

      <h2>Hvilke oplysninger behandles?</h2>
      <ul>
        <li>
          <strong>Brugere:</strong> navn, e-mail, telefon, titel, firma og rolle, oplysninger om log ind og to-faktor samt en log
          over, hvem der har oprettet, ændret og slettet sager.
        </li>
        <li>
          <strong>Sager:</strong> ejendommens adresse og BBR-oplysninger, ejers navn, sælgeroplysninger med sælgers navn og
          underskrift, skader, tekster og fotos af ejendommen.
        </li>
        <li>
          <strong>Delte links:</strong> når en rapport deles med et link, gemmes antallet af visninger og tidspunktet for seneste
          visning. Vi gemmer ikke, hvem der har åbnet linket.
        </li>
      </ul>

      <h2>Hvorfor og med hvilken hjemmel?</h2>
      <ul>
        <li>
          At levere appen til firmaet og dets brugere (aftale, databeskyttelsesforordningens art. 6, stk. 1, litra b).
        </li>
        <li>
          At lave rapporter efter reglerne om huseftersyn og bygningssagkyndige, som firmaet er forpligtet til (art. 6, stk. 1,
          litra c og f).
        </li>
        <li>Sikkerhed, fejlfinding og at forhindre misbrug (art. 6, stk. 1, litra f).</li>
      </ul>

      <h2>Hvor gemmes data, og hvem hjælper os?</h2>
      <ul>
        <li>
          <strong>Supabase</strong> (database, log ind og fotos). Data ligger på servere i EU. Supabase er databehandler under en
          databehandleraftale med EU's standardkontraktbestemmelser.
        </li>
        <li>
          <strong>Render</strong> leverer selve appens filer (programmet). Der gemmes ingen sagsdata hos Render, men Render ser som
          enhver webserver din IP-adresse, når appen hentes.
        </li>
        <li>
          <strong>Klimadatastyrelsen (Adressevælgeren) og Datafordeleren</strong> bruges til adressesøgning og BBR-opslag. Der sendes
          kun den adresse, der søges på.
        </li>
        <li>E-mails med invitationer og nulstilling af adgangskode sendes gennem en e-mailudbyder.</li>
      </ul>

      <h2>Cookies og lager på din enhed</h2>
      <p>
        Appen bruger ingen cookies til statistik eller reklame. For at du kan være logget ind og arbejde uden net, gemmer appen
        nødvendige data i browserens lokale lager (localStorage og IndexedDB) på din enhed: dit log ind, sager du arbejder på,
        fotos der endnu ikke er sendt, og små indstillinger (fx valgt kamera). Det er teknisk nødvendigt for den tjeneste, du har bedt
        om, og kræver derfor ikke samtykke. Når du logger ud, slettes sagerne fra enheden.
      </p>
      <p>Køberens og sælgers links gemmer ikke sagsdata på enheden.</p>

      <h2>Sikkerhed</h2>
      <ul>
        <li>Al trafik er krypteret (HTTPS).</li>
        <li>Hvert firma kan kun se egne data. Det håndhæves i databasen, ikke kun i appen.</li>
        <li>Kun inviterede brugere kan få en konto, og to-faktor-godkendelse kan slås til.</li>
        <li>Delte links indeholder en lang tilfældig kode, kan trækkes tilbage, og fotos udleveres kun med kortlivede links.</li>
      </ul>

      <h2>Hvor længe gemmes data?</h2>
      <p>
        Sager og rapporter gemmes, så længe firmaet bruger appen, eller indtil firmaet sletter dem, fordi firmaet skal kunne
        dokumentere sit arbejde. Ophører firmaets abonnement, slettes firmaets data efter aftale med firmaet. Brugerkonti slettes,
        når de ikke længere er tilknyttet et firma. Delte links kan have en udløbsdato og kan altid trækkes tilbage.
      </p>

      <h2>Dine rettigheder</h2>
      <p>
        Du har ret til at få indsigt i de oplysninger, der behandles om dig, og til at få forkerte oplysninger rettet. Du kan også i
        visse tilfælde få oplysninger slettet, få behandlingen begrænset, gøre indsigelse og få dine data udleveret. Kontakt {kontakt}.
        Gælder det en konkret rapport, så kontakt det firma, der har lavet den.
      </p>
      <p>
        Du kan klage til Datatilsynet, Carl Jacobsens Vej 35, 2500 Valby,{' '}
        <a href="https://www.datatilsynet.dk" rel="noopener noreferrer">
          datatilsynet.dk
        </a>
        .
      </p>
    </div>
  )
}
