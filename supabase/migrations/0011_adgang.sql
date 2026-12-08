-- Adgang kun for inviterede.
-- Kør i Supabase under SQL Editor efter 0001-0010. Filen kan køres flere gange uden skade.
--
-- Før: alle kunne oprette en konto og derefter oprette deres eget firma.
-- Nu:
--   * Kun "platform-administratorer" (os, der driver appen) kan oprette firmaer.
--   * Et nyt firmas første administrator inviteres pr. e-mail, ligesom kolleger.
--   * Supabase afviser nye konti, medmindre e-mailen har en åben invitation
--     (funktionen hook_before_user_created nederst, som slås til under
--     Authentication → Auth Hooks → "Before User Created").

-- ---------------------------------------------------------------
-- Platform-administratorer
-- ---------------------------------------------------------------
create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.platform_admins enable row level security;

-- Man kan kun se, om man selv er platform-administrator. Rækker tilføjes i SQL Editor.
drop policy if exists platform_admins_select_own on public.platform_admins;
create policy platform_admins_select_own on public.platform_admins for select to authenticated
  using (user_id = auth.uid());
grant select on public.platform_admins to authenticated;

-- Første gang: administratorerne af de firmaer, der allerede findes, bliver platform-administratorer.
-- (I dag er det kun jer selv.) Tilføj senere andre med:
--   insert into public.platform_admins (user_id)
--     select id from auth.users where lower(email) = lower('navn@firma.dk');
insert into public.platform_admins (user_id)
  select distinct m.user_id from public.memberships m
  where m.role = 'admin' and not exists (select 1 from public.platform_admins)
on conflict do nothing;

create or replace function public.is_platform_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from platform_admins where user_id = auth.uid());
$$;
revoke execute on function public.is_platform_admin() from anon, public;
grant execute on function public.is_platform_admin() to authenticated;

-- Platform-administratorer kan se alle firmaer og deres åbne invitationer.
drop policy if exists companies_select_platform on public.companies;
create policy companies_select_platform on public.companies for select to authenticated
  using (public.is_platform_admin());
drop policy if exists invitations_select_platform on public.invitations;
create policy invitations_select_platform on public.invitations for select to authenticated
  using (public.is_platform_admin());

-- ---------------------------------------------------------------
-- Opret firma: kun platform-administratorer
-- ---------------------------------------------------------------
-- Uden p_admin_email (eller med ens egen e-mail) bliver man selv administrator.
-- Med en anden e-mail oprettes en invitation som administrator. Funktionen returnerer
-- firmaets id og invitationens id (null, hvis man selv blev administrator).
drop function if exists public.create_company(text, text);
create or replace function public.create_company(p_name text, p_cvr text default null, p_admin_email text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  cid uuid;
  iid uuid;
  my_email text;
  admin_email text := lower(trim(coalesce(p_admin_email, '')));
begin
  if auth.uid() is null then raise exception 'Ikke logget ind'; end if;
  if not public.is_platform_admin() then
    raise exception 'Kun platform-administratorer kan oprette firmaer' using errcode = '42501';
  end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Firmanavn mangler'; end if;
  select lower(email) into my_email from auth.users where id = auth.uid();

  insert into companies (name, cvr) values (trim(p_name), nullif(trim(coalesce(p_cvr, '')), '')) returning id into cid;
  if admin_email = '' or admin_email = my_email then
    insert into memberships (company_id, user_id, role) values (cid, auth.uid(), 'admin');
  else
    insert into invitations (company_id, email, role, created_by)
      values (cid, admin_email, 'admin', auth.uid()) returning id into iid;
  end if;
  return jsonb_build_object('company_id', cid, 'invitation_id', iid);
end;
$$;
revoke execute on function public.create_company(text, text, text) from anon, public;
grant execute on function public.create_company(text, text, text) to authenticated;

-- ---------------------------------------------------------------
-- Auth hook: afvis nye konti uden invitation
-- ---------------------------------------------------------------
-- Slås til i Supabase: Authentication → Auth Hooks → Add hook → "Before User Created"
-- → Postgres → schema public → funktion hook_before_user_created.
-- Den virker også, selvom "Allow new users to sign up" ved en fejl står til.
create or replace function public.hook_before_user_created(event jsonb)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  em text := lower(trim(coalesce(event -> 'user' ->> 'email', '')));
begin
  if em <> '' and exists (select 1 from invitations where lower(email) = em and accepted_at is null) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object(
    'http_code', 403,
    'message', 'Du skal være inviteret for at få adgang. Kontakt din administrator.'
  ));
end;
$$;
revoke execute on function public.hook_before_user_created(jsonb) from authenticated, anon, public;
grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;
