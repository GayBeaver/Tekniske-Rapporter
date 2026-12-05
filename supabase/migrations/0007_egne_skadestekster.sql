-- Egne skadestekster: firmaets eget bibliotek ved siden af standardbiblioteket.
-- Kør i Supabase under SQL Editor efter 0001-0006. Filen kan køres flere gange uden skade.
--
-- 1. damage_texts.standard_id: en egen tekst, der er kopieret fra en standardtekst, erstatter den
--    (standardteksten vises ikke længere for dem, der kan se kopien).
-- 2. hidden_standard_texts: standardtekster, som firmaet har skjult. Kun administratorer kan skjule og vise igen.
-- 3. phrase_texts: firmaets egne risiko- og bemærkningstekster, med samme regler som damage_texts.

alter table public.damage_texts add column if not exists standard_id text;

-- Skjulte standardtekster -----------------------------------------------------

create table if not exists public.hidden_standard_texts (
  id uuid primary key,
  company_id uuid not null references public.companies(id) on delete cascade,
  standard_id text not null,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Ingen unik-regel: to der skjuler samme tekst uden net, må ikke få udbakken til at sidde fast.
create index if not exists hidden_standard_texts_company on public.hidden_standard_texts(company_id, updated_at);

-- Egne risiko- og bemærkningstekster -----------------------------------------

create table if not exists public.phrase_texts (
  id uuid primary key,
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  slags text not null check (slags in ('risiko', 'bemaerkning')),
  tekst text not null,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists phrase_texts_company on public.phrase_texts(company_id, updated_at);

do $$
declare t text;
begin
  foreach t in array array['hidden_standard_texts', 'phrase_texts'] loop
    execute format('drop trigger if exists %1$s_touch on public.%1$s', t);
    execute format('create trigger %1$s_touch before insert or update on public.%1$s for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

-- Row level security -------------------------------------------------------

alter table public.hidden_standard_texts enable row level security;
alter table public.phrase_texts enable row level security;

drop policy if exists hidden_standard_texts_select on public.hidden_standard_texts;
drop policy if exists hidden_standard_texts_insert on public.hidden_standard_texts;
drop policy if exists hidden_standard_texts_update on public.hidden_standard_texts;
drop policy if exists hidden_standard_texts_delete on public.hidden_standard_texts;
create policy hidden_standard_texts_select on public.hidden_standard_texts for select to authenticated
  using (public.is_member(company_id));
create policy hidden_standard_texts_insert on public.hidden_standard_texts for insert to authenticated
  with check (public.is_admin(company_id));
create policy hidden_standard_texts_update on public.hidden_standard_texts for update to authenticated
  using (public.is_admin(company_id)) with check (public.is_admin(company_id));
create policy hidden_standard_texts_delete on public.hidden_standard_texts for delete to authenticated
  using (public.is_admin(company_id));

drop policy if exists phrase_texts_select on public.phrase_texts;
drop policy if exists phrase_texts_insert on public.phrase_texts;
drop policy if exists phrase_texts_update on public.phrase_texts;
drop policy if exists phrase_texts_delete on public.phrase_texts;
create policy phrase_texts_select on public.phrase_texts for select to authenticated
  using (public.is_member(company_id) and (user_id is null or user_id = auth.uid()));
create policy phrase_texts_insert on public.phrase_texts for insert to authenticated
  with check (public.is_member(company_id) and (user_id is null or user_id = auth.uid()));
create policy phrase_texts_update on public.phrase_texts for update to authenticated
  using (public.is_member(company_id) and (user_id = auth.uid() or (user_id is null and (created_by = auth.uid() or public.is_admin(company_id)))))
  with check (public.is_member(company_id) and (user_id is null or user_id = auth.uid()));
create policy phrase_texts_delete on public.phrase_texts for delete to authenticated
  using (public.is_member(company_id) and (user_id = auth.uid() or (user_id is null and (created_by = auth.uid() or public.is_admin(company_id)))));

grant select, insert, update, delete on public.hidden_standard_texts, public.phrase_texts to authenticated;
revoke all on public.hidden_standard_texts, public.phrase_texts from anon;
