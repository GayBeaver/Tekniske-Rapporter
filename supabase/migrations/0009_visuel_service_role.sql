-- Rettelse til 0008: serverfunktionen "visuel" bruger rollen service_role.
-- Nyere Supabase-projekter giver ikke automatisk nye tabeller til nogen rolle (heller ikke service_role),
-- så funktionen fik "permission denied" og køberen så "Serverfejl".
-- Kør i Supabase under SQL Editor. Filen kan køres flere gange uden skade.

grant usage on schema public to service_role;
grant select, update on public.public_reports to service_role;
grant execute on function public.public_report_viewed(uuid) to service_role;
