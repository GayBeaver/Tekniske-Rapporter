-- Giv appen (rollen "authenticated") adgang til tabellerne.
-- Nyere Supabase-projekter giver ikke automatisk adgang til nye tabeller via Data API.
-- Uden denne fil kan man oprette et firma, men appen kan ikke læse det bagefter.
-- Row level security fra 0001_init.sql bestemmer stadig, HVILKE rækker hver bruger må se.
-- Filen kan køres flere gange uden skade.

grant usage on schema public to authenticated;

grant select, update on public.companies to authenticated;
grant select, update on public.profiles to authenticated;
grant select, update, delete on public.memberships to authenticated;
grant select, insert, delete on public.invitations to authenticated;
grant select, insert, update, delete on public.cases to authenticated;
grant select on public.audit_log to authenticated;

grant execute on function public.create_company(text, text) to authenticated;
grant execute on function public.accept_invitations() to authenticated;
grant execute on function public.is_member(uuid) to authenticated;
grant execute on function public.is_admin(uuid) to authenticated;
grant execute on function public.shares_company(uuid) to authenticated;

-- Ikke-loggede brugere (anon) skal ikke kunne noget som helst i tabellerne.
revoke all on public.companies, public.profiles, public.memberships,
  public.invitations, public.cases, public.audit_log from anon;

-- Ryd op: hvis "Opret firma" er trykket flere gange, er der oprettet flere ens firmaer.
-- Se dem med:
--   select c.id, c.name, c.created_at from companies c order by created_at;
-- og slet de overskydende i Table Editor (companies), så der kun er ét tilbage.
