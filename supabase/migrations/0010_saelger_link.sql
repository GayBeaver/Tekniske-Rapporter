-- Link til sælger: sælger udfylder sælgeroplysningerne selv på sin egen telefon eller computer,
-- og fagpersonen henter svarene ind på sagen.
-- Kør i Supabase under SQL Editor efter 0001-0009. Filen kan køres flere gange uden skade.
--
-- Én række pr. sag. Sælgers side (/s/<kode>) kan IKKE læse tabellen direkte. Den bruger de to
-- funktioner nederst, som kun udleverer adresse, firmanavn og sælgers egne svar for en aktiv kode.

create table if not exists public.saelger_links (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null unique references public.cases(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  -- Den hemmelige del af linket: 22 tegn, 128 bit tilfældighed.
  kode text not null unique check (char_length(kode) >= 20),
  status text not null default 'aktiv' check (status in ('aktiv', 'lukket')),
  -- Sælgers svar, i samme form som cases.saelger (svar, uddyb, yderligere, navn, dato, underskrift).
  svar jsonb,
  aabnet_at timestamptz,
  gemt_at timestamptz,
  indsendt_at timestamptz,
  hentet_at timestamptz,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists saelger_links_company on public.saelger_links(company_id);

drop trigger if exists saelger_links_touch on public.saelger_links;
create trigger saelger_links_touch before insert or update on public.saelger_links
  for each row execute function public.touch_updated_at();

alter table public.saelger_links enable row level security;

drop policy if exists saelger_links_select on public.saelger_links;
drop policy if exists saelger_links_insert on public.saelger_links;
drop policy if exists saelger_links_update on public.saelger_links;
drop policy if exists saelger_links_delete on public.saelger_links;
create policy saelger_links_select on public.saelger_links for select to authenticated
  using (public.case_member(case_id, company_id));
create policy saelger_links_insert on public.saelger_links for insert to authenticated
  with check (public.case_member(case_id, company_id));
create policy saelger_links_update on public.saelger_links for update to authenticated
  using (public.case_member(case_id, company_id)) with check (public.case_member(case_id, company_id));
create policy saelger_links_delete on public.saelger_links for delete to authenticated
  using (public.case_member(case_id, company_id));

grant select, insert, update, delete on public.saelger_links to authenticated;
revoke all on public.saelger_links from anon;

-- Sælgers side ---------------------------------------------------------------

-- Hent adresse, firmanavn og de svar, der er gemt indtil nu. Markerer linket som åbnet.
create or replace function public.saelger_link_hent(p_kode text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r record;
begin
  select l.id, l.svar, l.status, l.indsendt_at, c.address_text, c.postnr, c.city, c.status as case_status, co.name as firma
    into r
    from saelger_links l
    join cases c on c.id = l.case_id
    join companies co on co.id = l.company_id
   where l.kode = p_kode;
  if not found then
    return jsonb_build_object('fejl', 'ukendt');
  end if;
  update saelger_links set aabnet_at = coalesce(aabnet_at, now()) where id = r.id;
  return jsonb_build_object(
    'adresse', r.address_text,
    'postnr', r.postnr,
    'by', r.city,
    'firma', r.firma,
    'svar', r.svar,
    'indsendt_at', r.indsendt_at,
    'lukket', r.status <> 'aktiv' or r.case_status = 'indberettet'
  );
end;
$$;

-- Gem sælgers svar. p_indsend = true, når sælger trykker "Send svarene".
create or replace function public.saelger_link_gem(p_kode text, p_svar jsonb, p_indsend boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r record;
begin
  if p_svar is null or jsonb_typeof(p_svar) <> 'object' then
    raise exception 'Svarene har en forkert form';
  end if;
  -- Underskriften er et lille billede. Mere end 600 kB er ikke et rigtigt svar.
  if octet_length(p_svar::text) > 600000 then
    raise exception 'Svarene fylder for meget';
  end if;
  select l.id, l.status, c.status as case_status
    into r
    from saelger_links l join cases c on c.id = l.case_id
   where l.kode = p_kode;
  if not found then
    raise exception 'Linket findes ikke';
  end if;
  if r.status <> 'aktiv' or r.case_status = 'indberettet' then
    raise exception 'Linket er lukket';
  end if;
  update saelger_links
     set svar = p_svar,
         gemt_at = now(),
         indsendt_at = case when p_indsend then now() else indsendt_at end
   where id = r.id;
  return jsonb_build_object('ok', true, 'gemt_at', now(), 'indsendt', p_indsend);
end;
$$;

revoke all on function public.saelger_link_hent(text) from public;
revoke all on function public.saelger_link_gem(text, jsonb, boolean) from public;
grant execute on function public.saelger_link_hent(text) to anon, authenticated;
grant execute on function public.saelger_link_gem(text, jsonb, boolean) to anon, authenticated;
