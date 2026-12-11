/**
 * Oplysninger om den virksomhed, der driver appen. Bruges i privatlivspolitikken (/privatliv).
 * CVR og e-mail SKAL udfyldes, før appen tages i brug af kunder.
 */
export const UDBYDER = {
  navn: 'JC Boligsyn ApS',
  cvr: '', // fx '12345678'
  adresse: '', // fx 'Vejnavn 1, 4000 Roskilde'
  email: '', // fx 'kontakt@boligrap.dk' – skal være en postkasse, nogen læser
  domaene: 'boligrap.dk',
}

/** Dato for seneste ændring af privatlivspolitikken. Ret den, når teksten ændres. */
export const PRIVATLIV_OPDATERET = '2026-12-11'
