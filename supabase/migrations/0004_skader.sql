-- Skaderegistrering: bygninger, rum, skader, fotos og egne skadestekster.
-- Kør i Supabase under SQL Editor efter 0001-0003. Filen kan køres flere gange uden skade.
-- Se docs/datamodel-skader.md for baggrunden.

-- Hjælpefunktioner ---------------------------------------------------------

-- Sagen hører til firmaet, og man er medlem af firmaet.
create or replace function public.case_member(p_case uuid, p_company uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from cases c join memberships m on m.company_id = c.company_id
    where c.id = p_case and c.company_id = p_company and m.user_id = auth.uid()
  );
$$;

-- Som case_member, men sagen må ikke være indberettet (så kan den ikke rettes mere).
create or replace function public.case_editable(p_case uuid, p_company uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.case_member(p_case, p_company)
    and exists (select 1 from cases where id = p_case and status <> 'indberettet');
$$;

-- Tabeller -----------------------------------------------------------------

create table if not exists public.case_buildings (
  id uuid primary key,
  case_id uuid not null references public.cases(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  litra text,
  navn text not null default '',
  bbr_bygning_id text,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists case_buildings_case on public.case_buildings(case_id);
create index if not exists case_buildings_company on public.case_buildings(company_id, updated_at);

create table if not exists public.case_rooms (
  id uuid primary key,
  case_id uuid not null references public.cases(id) on delete cascade,
  building_id uuid not null references public.case_buildings(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  etage text not null default '',
  navn text not null default '',
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists case_rooms_case on public.case_rooms(case_id);
create index if not exists case_rooms_company on public.case_rooms(company_id, updated_at);

create table if not exists public.damages (
  id uuid primary key,
  case_id uuid not null references public.cases(id) on delete cascade,
  building_id uuid not null references public.case_buildings(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  placering text not null check (placering in ('udvendig', 'indvendig')),
  bygningsdel text check (bygningsdel in ('tag', 'ydervaegge', 'fundament_sokkel', 'doere_vinduer_porte')),
  room_id uuid references public.case_rooms(id) on delete cascade,
  vurdering text not null check (vurdering in ('kritisk', 'alvorlig', 'mindre_alvorlig', 'mulig')),
  skade text not null default '',
  risiko text,
  bemaerkning text,
  skadestekst_id text,
  sort int not null default 0,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((placering = 'udvendig' and bygningsdel is not null) or (placering = 'indvendig' and room_id is not null))
);
create index if not exists damages_case on public.damages(case_id);
create index if not exists damages_company on public.damages(company_id, updated_at);

create table if not exists public.damage_photos (
  id uuid primary key,
  damage_id uuid not null references public.damages(id) on delete cascade,
  case_id uuid not null references public.cases(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  storage_path text not null,
  tekst text,
  taget timestamptz,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists damage_photos_case on public.damage_photos(case_id);
create index if not exists damage_photos_company on public.damage_photos(company_id, updated_at);

-- Egne skadestekster. user_id tom = deles i firmaet, ellers kun brugerens egne.
-- Standardbiblioteket ligger i appen (supabase/seed/skadestekster.json) og virker også uden net.
create table if not exists public.damage_texts (
  id uuid primary key,
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  placering text not null check (placering in ('udvendig', 'indvendig')),
  kategori text not null,
  vurdering text not null check (vurdering in ('kritisk', 'alvorlig', 'mindre_alvorlig', 'mulig')),
  skade text not null,
  risiko text,
  bemaerkning text,
  brugt int not null default 0,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists damage_texts_company on public.damage_texts(company_id, updated_at);

-- updated_at sættes af serveren, så "hent ændringer siden" virker.
do $$
declare t text;
begin
  foreach t in array array['case_buildings', 'case_rooms', 'damages', 'damage_photos', 'damage_texts'] loop
    execute format('drop trigger if exists %1$s_touch on public.%1$s', t);
    execute format('create trigger %1$s_touch before insert or update on public.%1$s for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

-- Row level security -------------------------------------------------------

alter table public.case_buildings enable row level security;
alter table public.case_rooms enable row level security;
alter table public.damages enable row level security;
alter table public.damage_photos enable row level security;
alter table public.damage_texts enable row level security;

do $$
declare t text;
begin
  foreach t in array array['case_buildings', 'case_rooms', 'damages', 'damage_photos'] loop
    execute format('drop policy if exists %1$s_select on public.%1$s', t);
    execute format('drop policy if exists %1$s_insert on public.%1$s', t);
    execute format('drop policy if exists %1$s_update on public.%1$s', t);
    execute format('drop policy if exists %1$s_delete on public.%1$s', t);
    execute format('create policy %1$s_select on public.%1$s for select to authenticated using (public.case_member(case_id, company_id))', t);
    execute format('create policy %1$s_insert on public.%1$s for insert to authenticated with check (public.case_editable(case_id, company_id))', t);
    execute format('create policy %1$s_update on public.%1$s for update to authenticated using (public.case_editable(case_id, company_id)) with check (public.case_editable(case_id, company_id))', t);
    execute format('create policy %1$s_delete on public.%1$s for delete to authenticated using (public.case_editable(case_id, company_id))', t);
  end loop;
end $$;

drop policy if exists damage_texts_select on public.damage_texts;
drop policy if exists damage_texts_insert on public.damage_texts;
drop policy if exists damage_texts_update on public.damage_texts;
drop policy if exists damage_texts_delete on public.damage_texts;
create policy damage_texts_select on public.damage_texts for select to authenticated
  using (public.is_member(company_id) and (user_id is null or user_id = auth.uid()));
create policy damage_texts_insert on public.damage_texts for insert to authenticated
  with check (public.is_member(company_id) and (user_id is null or user_id = auth.uid()));
-- Egne tekster kan rettes af ejeren. Firmaets tekster kan rettes af den der lavede dem og af administratorer.
create policy damage_texts_update on public.damage_texts for update to authenticated
  using (public.is_member(company_id) and (user_id = auth.uid() or (user_id is null and (created_by = auth.uid() or public.is_admin(company_id)))))
  with check (public.is_member(company_id) and (user_id is null or user_id = auth.uid()));
create policy damage_texts_delete on public.damage_texts for delete to authenticated
  using (public.is_member(company_id) and (user_id = auth.uid() or (user_id is null and (created_by = auth.uid() or public.is_admin(company_id)))));

grant select, insert, update, delete on public.case_buildings, public.case_rooms, public.damages,
  public.damage_photos, public.damage_texts to authenticated;
revoke all on public.case_buildings, public.case_rooms, public.damages,
  public.damage_photos, public.damage_texts from anon;
grant execute on function public.case_member(uuid, uuid) to authenticated;
grant execute on function public.case_editable(uuid, uuid) to authenticated;

-- Fotos i Supabase Storage ---------------------------------------------------
-- Privat bucket. Stien er <firma-id>/<sag-id>/<foto-id>.jpg, så adgangen styres af første mappe.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists fotos_select on storage.objects;
drop policy if exists fotos_insert on storage.objects;
drop policy if exists fotos_update on storage.objects;
drop policy if exists fotos_delete on storage.objects;
create policy fotos_select on storage.objects for select to authenticated
  using (bucket_id = 'fotos' and public.case_member(((storage.foldername(name))[2])::uuid, ((storage.foldername(name))[1])::uuid));
create policy fotos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and public.case_editable(((storage.foldername(name))[2])::uuid, ((storage.foldername(name))[1])::uuid));
create policy fotos_update on storage.objects for update to authenticated
  using (bucket_id = 'fotos' and public.case_editable(((storage.foldername(name))[2])::uuid, ((storage.foldername(name))[1])::uuid));
create policy fotos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and public.case_editable(((storage.foldername(name))[2])::uuid, ((storage.foldername(name))[1])::uuid));
