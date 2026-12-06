-- Visuel tilstandsrapport: et delbart link, som køber, sælger og mægler kan åbne uden at logge ind.
-- Kør i Supabase under SQL Editor efter 0001-0007. Filen kan køres flere gange uden skade.
--
-- Én række pr. sag. Ved publicering gemmes et fastlåst øjebliksbillede (snapshot) af rapporten,
-- så senere rettelser i sagen ikke ændrer det, køberen ser, før der publiceres igen.
-- Ikke-loggede brugere kan IKKE læse tabellen. Køberens side henter data gennem Edge Function
-- "visuel", som slår koden op med serverens nøgle og kun udleverer aktive, ikke-udløbne rapporter.

-- Oversigtsfoto og nærfoto: køberen skal kunne se, hvor skaden sidder, og zoome ind på den.
-- slags = 'oversigt' (taget langt fra) eller 'naer'. markering = {x, y} (0-1) for skaden på oversigtsfotoet.
alter table public.damage_photos add column if not exists slags text check (slags in ('oversigt', 'naer'));
alter table public.damage_photos add column if not exists markering jsonb;

create table if not exists public.public_reports (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null unique references public.cases(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  -- Den hemmelige del af linket (/r/<kode>): 22 tegn, 128 bit tilfældighed.
  kode text not null unique check (char_length(kode) >= 20),
  status text not null default 'aktiv' check (status in ('aktiv', 'tilbagekaldt')),
  -- Forsidefoto og skjulte fotos: { forside: 'upload' | <foto-id> | null, skjulte: [<foto-id>], sendt: [<foto-id>] }
  indstillinger jsonb not null default '{}'::jsonb,
  snapshot jsonb not null,
  publiceret_at timestamptz not null default now(),
  udloeber timestamptz,
  visninger int not null default 0,
  sidst_vist timestamptz,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists public_reports_company on public.public_reports(company_id);

drop trigger if exists public_reports_touch on public.public_reports;
create trigger public_reports_touch before insert or update on public.public_reports
  for each row execute function public.touch_updated_at();

alter table public.public_reports enable row level security;

-- Alle i firmaet kan publicere og tilbagekalde, også når sagen er indberettet.
drop policy if exists public_reports_select on public.public_reports;
drop policy if exists public_reports_insert on public.public_reports;
drop policy if exists public_reports_update on public.public_reports;
drop policy if exists public_reports_delete on public.public_reports;
create policy public_reports_select on public.public_reports for select to authenticated
  using (public.case_member(case_id, company_id));
create policy public_reports_insert on public.public_reports for insert to authenticated
  with check (public.case_member(case_id, company_id));
create policy public_reports_update on public.public_reports for update to authenticated
  using (public.case_member(case_id, company_id)) with check (public.case_member(case_id, company_id));
create policy public_reports_delete on public.public_reports for delete to authenticated
  using (public.case_member(case_id, company_id));

grant select, insert, update, delete on public.public_reports to authenticated;
grant select, update on public.public_reports to service_role;
revoke all on public.public_reports from anon;

-- Fotos i web-størrelse til den visuelle rapport -------------------------------
-- Privat bucket. Stien er <firma-id>/<sag-id>/w/<foto-id>.jpg (stor), .../t/<foto-id>.jpg (miniature)
-- og <firma-id>/<sag-id>/forside.jpg. Køberen får kun kortlivede signerede links fra Edge Function.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('visuel', 'visuel', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

drop policy if exists visuel_select on storage.objects;
drop policy if exists visuel_insert on storage.objects;
drop policy if exists visuel_update on storage.objects;
drop policy if exists visuel_delete on storage.objects;
create policy visuel_select on storage.objects for select to authenticated
  using (bucket_id = 'visuel' and public.case_member(((storage.foldername(name))[2])::uuid, ((storage.foldername(name))[1])::uuid));
create policy visuel_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'visuel' and public.case_member(((storage.foldername(name))[2])::uuid, ((storage.foldername(name))[1])::uuid));
create policy visuel_update on storage.objects for update to authenticated
  using (bucket_id = 'visuel' and public.case_member(((storage.foldername(name))[2])::uuid, ((storage.foldername(name))[1])::uuid));
create policy visuel_delete on storage.objects for delete to authenticated
  using (bucket_id = 'visuel' and public.case_member(((storage.foldername(name))[2])::uuid, ((storage.foldername(name))[1])::uuid));

-- Visninger tælles af Edge Function (med serverens nøgle) gennem denne funktion.
create or replace function public.public_report_viewed(p_id uuid)
returns void language sql security definer set search_path = public as $$
  update public_reports set visninger = visninger + 1, sidst_vist = now() where id = p_id;
$$;
revoke all on function public.public_report_viewed(uuid) from public, anon, authenticated;
grant execute on function public.public_report_viewed(uuid) to service_role;
