-- BBR-data gemmes på sagen, så de er der ude på adressen uden net.
-- bbr: { hentet, bfe_nr, kommunekode, bygninger: [...] } som hentet fra Datafordeleren.
-- Filen kan køres flere gange uden skade.
alter table public.cases add column if not exists bbr jsonb;
alter table public.cases add column if not exists jordstykke_id text;
