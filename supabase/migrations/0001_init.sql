-- Tekniske Rapporter: grundskema
-- Mange firmaer i samme database. Hver række med firmadata har company_id,
-- og row level security (RLS) sikrer, at en bruger kun ser data fra firmaer,
-- vedkommende er medlem af.
--
-- Kør filen i Supabase: SQL Editor -> New query -> indsæt -> Run.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------
-- Typer
-- ---------------------------------------------------------------
create type public.member_role as enum ('admin', 'fagperson');
create type public.report_type as enum ('tilstandsrapport', 'byggeteknisk');
create type public.case_status as enum ('kladde', 'i_gang', 'klar', 'indberettet', 'arkiveret');

-- ---------------------------------------------------------------
-- Tabeller
-- ---------------------------------------------------------------
create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 200),
  cvr text check (cvr ~ '^[0-9]{8}$'),
  address text,
  postnr text,
  city text,
  phone text,
  email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  title text,            -- fx "Bygningssagkyndig"
  phone text,
  email text,
  updated_at timestamptz not null default now()
);

create table public.memberships (
  company_id uuid not null references public.companies (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.member_role not null default 'fagperson',
  created_at timestamptz not null default now(),
  primary key (company_id, user_id)
);
create index memberships_user_idx on public.memberships (user_id);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  email text not null,
  role public.member_role not null default 'fagperson',
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  accepted_at timestamptz
);
create unique index invitations_open_uniq
  on public.invitations (company_id, lower(email)) where accepted_at is null;

create table public.cases (
  id uuid primary key,                     -- genereres på tabletten, så sager kan oprettes offline
  company_id uuid not null references public.companies (id) on delete cascade,
  report_type public.report_type not null default 'tilstandsrapport',
  status public.case_status not null default 'kladde',
  lobenummer text,                         -- tildeles af Erhvervsstyrelsen ved indberetning
  inspection_date date,                    -- tilsynsdato
  owner_name text,                         -- ejer/sælger
  address_text text,
  postnr text,
  city text,
  kommunekode text,
  bfe_nr text,
  dar_adresse_id text,
  house_type text,
  assigned_to uuid references auth.users (id) on delete set null,  -- fagperson
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index cases_company_updated_idx on public.cases (company_id, updated_at);

-- Revisionslog: hvem har oprettet, ændret og slettet hvilken sag
create table public.audit_log (
  id bigint generated always as identity primary key,
  company_id uuid not null,
  case_id uuid,
  user_id uuid,
  action text not null,
  at timestamptz not null default now()
);
create index audit_log_company_idx on public.audit_log (company_id, at desc);

-- ---------------------------------------------------------------
-- Hjælpefunktioner til RLS (security definer, så de ikke selv rammes af RLS)
-- ---------------------------------------------------------------
create or replace function public.is_member(cid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from memberships where company_id = cid and user_id = auth.uid());
$$;

create or replace function public.is_admin(cid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from memberships where company_id = cid and user_id = auth.uid() and role = 'admin');
$$;

create or replace function public.shares_company(other uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from memberships a join memberships b on a.company_id = b.company_id
    where a.user_id = auth.uid() and b.user_id = other
  );
$$;

-- ---------------------------------------------------------------
-- Triggere
-- ---------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger companies_touch before update on public.companies
  for each row execute function public.touch_updated_at();
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();
create trigger cases_touch before update on public.cases
  for each row execute function public.touch_updated_at();

-- En sag kan ikke flyttes til et andet firma, og created_by kan ikke ændres.
create or replace function public.cases_guard()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
  elsif tg_op = 'UPDATE' then
    if new.company_id <> old.company_id then
      raise exception 'En sag kan ikke flyttes til et andet firma';
    end if;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
  end if;
  return new;
end;
$$;
create trigger cases_guard before insert or update on public.cases
  for each row execute function public.cases_guard();

create or replace function public.cases_audit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    insert into audit_log (company_id, case_id, user_id, action) values (old.company_id, old.id, auth.uid(), 'slettet');
    return old;
  end if;
  insert into audit_log (company_id, case_id, user_id, action)
    values (new.company_id, new.id, auth.uid(), case tg_op when 'INSERT' then 'oprettet' else 'ændret' end);
  return new;
end;
$$;
create trigger cases_audit after insert or update or delete on public.cases
  for each row execute function public.cases_audit();

-- Opret en profil automatisk, når en bruger opretter sig.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, full_name)
    values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------
-- RPC: opret firma (opretteren bliver admin) og tag imod invitationer
-- ---------------------------------------------------------------
create or replace function public.create_company(p_name text, p_cvr text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  if auth.uid() is null then raise exception 'Ikke logget ind'; end if;
  insert into companies (name, cvr) values (p_name, nullif(p_cvr, '')) returning id into cid;
  insert into memberships (company_id, user_id, role) values (cid, auth.uid(), 'admin');
  return cid;
end;
$$;

create or replace function public.accept_invitations()
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
declare my_email text;
begin
  if auth.uid() is null then return 0; end if;
  -- Kun bekræftede e-mailadresser kan tage imod invitationer.
  select email into my_email from auth.users where id = auth.uid() and email_confirmed_at is not null;
  if my_email is null then return 0; end if;

  insert into memberships (company_id, user_id, role)
    select company_id, auth.uid(), role from invitations
    where lower(email) = lower(my_email) and accepted_at is null
  on conflict do nothing;
  get diagnostics n = row_count;

  update invitations set accepted_at = now()
    where lower(email) = lower(my_email) and accepted_at is null;
  return n;
end;
$$;

revoke execute on function public.create_company(text, text) from anon;
revoke execute on function public.accept_invitations() from anon;

-- ---------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------
alter table public.companies enable row level security;
alter table public.profiles enable row level security;
alter table public.memberships enable row level security;
alter table public.invitations enable row level security;
alter table public.cases enable row level security;
alter table public.audit_log enable row level security;

-- Firmaer: medlemmer kan se, admins kan rette. Oprettelse sker via create_company().
create policy companies_select on public.companies for select to authenticated
  using (public.is_member(id));
create policy companies_update on public.companies for update to authenticated
  using (public.is_admin(id)) with check (public.is_admin(id));

-- Profiler: egen profil, og kolleger i samme firma kan se navn og kontakt.
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_company(id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Medlemskaber: medlemmer ser kolleger, admins styrer roller og fjerner brugere.
create policy memberships_select on public.memberships for select to authenticated
  using (public.is_member(company_id));
create policy memberships_update on public.memberships for update to authenticated
  using (public.is_admin(company_id)) with check (public.is_admin(company_id));
create policy memberships_delete on public.memberships for delete to authenticated
  using (public.is_admin(company_id) and user_id <> auth.uid());

-- Invitationer: kun admins.
create policy invitations_select on public.invitations for select to authenticated
  using (public.is_admin(company_id));
create policy invitations_insert on public.invitations for insert to authenticated
  with check (public.is_admin(company_id) and created_by = auth.uid());
create policy invitations_delete on public.invitations for delete to authenticated
  using (public.is_admin(company_id));

-- Sager: alle medlemmer af firmaet kan se, oprette og rette.
-- Kun kladder kan slettes. Indberettede sager kan ikke rettes.
create policy cases_select on public.cases for select to authenticated
  using (public.is_member(company_id));
create policy cases_insert on public.cases for insert to authenticated
  with check (public.is_member(company_id));
create policy cases_update on public.cases for update to authenticated
  using (public.is_member(company_id) and status <> 'indberettet')
  with check (public.is_member(company_id));
create policy cases_delete on public.cases for delete to authenticated
  using (public.is_member(company_id) and status = 'kladde');

-- Revisionslog: kun admins kan læse. Ingen kan skrive direkte (kun triggeren).
create policy audit_select on public.audit_log for select to authenticated
  using (public.is_admin(company_id));
