-- Sælgeroplysninger: sælgers svar på spørgeskemaet gemmes på sagen som JSON.
-- Kør i Supabase under SQL Editor efter 0001-0004. Filen kan køres flere gange uden skade.
-- Indholdet er beskyttet af de samme regler som resten af sagen (kun firmaets medlemmer).

alter table public.cases add column if not exists saelger jsonb;
