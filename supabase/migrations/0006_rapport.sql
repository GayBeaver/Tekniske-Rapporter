-- Rapportens indhold: bemærkninger, materialer pr. bygning og tagets restlevetid gemmes på sagen som JSON.
-- Hustypen ligger allerede i cases.house_type.
-- Kør i Supabase under SQL Editor efter 0001-0005. Filen kan køres flere gange uden skade.
-- Indholdet er beskyttet af de samme regler som resten af sagen (kun firmaets medlemmer).

alter table public.cases add column if not exists rapport jsonb;
