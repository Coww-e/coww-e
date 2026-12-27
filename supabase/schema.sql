-- The whole database structure of NavOne, as the live Supabase project had it on 27 December 2026.
-- Structure only: no rows, no files, no secrets. The data and files are saved weekly by scripts/backup.mjs.
--
-- To rebuild: create an empty Supabase project (Postgres 17), run this file once in its SQL editor, then
--   1. add the owner's email:  insert into private.allowed_archive_owners (email) values ('<owner email, lower case>');
--   2. restore the sign-in setup (Clerk as third-party auth) and the owner's row in private.archive_owners,
--   3. load the rows and files from a backup.
-- The files in migrations/ are the history of some changes; they cannot rebuild the database by themselves.

set check_function_bodies = off;

create schema if not exists private;

grant usage on schema private to authenticated;

create table if not exists private.allowed_archive_owners (
  email text not null
);

create table if not exists private.archive_owners (
  user_id uuid not null,
  email text not null,
  clerk_user_id text
);

create table if not exists public.archive_entries (
  id uuid default gen_random_uuid() not null,
  kind text not null,
  title text default ''::text not null,
  body text default ''::text not null,
  tags text[] default '{}'::text[] not null,
  image_path text,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  published boolean default true not null,
  owner_id text not null,
  audio_path text,
  show_date boolean default false not null,
  show_kind boolean default false not null,
  show_watermark boolean default false not null,
  watermark text default ''::text not null,
  artist_name text,
  card_style text default 'glass'::text not null
);

create table if not exists public.archive_profiles (
  owner_id text not null,
  display_name text not null,
  bio text default ''::text not null,
  gender text default 'none'::text not null,
  language text default ''::text not null,
  avatar_path text,
  social_links jsonb default '[]'::jsonb not null,
  created_at timestamp with time zone default now() not null,
  use_avatar_as_logo boolean default false not null,
  room jsonb
);

alter table private.allowed_archive_owners add constraint allowed_archive_owners_email_check CHECK ((email = lower(email)));

alter table private.allowed_archive_owners add constraint allowed_archive_owners_pkey PRIMARY KEY (email);

alter table private.archive_owners add constraint archive_owners_email_key UNIQUE (email);

alter table private.archive_owners add constraint archive_owners_pkey PRIMARY KEY (user_id);

alter table public.archive_entries add constraint archive_entries_card_style_check CHECK ((card_style = ANY (ARRAY['glass'::text, 'black_glass'::text, 'share'::text])));

alter table public.archive_entries add constraint archive_entries_kind_check CHECK ((kind = ANY (ARRAY['image'::text, 'note'::text, 'music'::text])));

alter table public.archive_entries add constraint archive_entries_pkey PRIMARY KEY (id);

alter table public.archive_entries add constraint archive_entry_media_path_kind CHECK ((((kind = 'image'::text) AND (image_path IS NOT NULL) AND (audio_path IS NULL)) OR ((kind = 'music'::text) AND (audio_path IS NOT NULL)) OR ((kind = 'note'::text) AND (image_path IS NULL) AND (audio_path IS NULL))));

alter table public.archive_profiles add constraint archive_profiles_avatar_path CHECK (((avatar_path IS NULL) OR (("left"(avatar_path, 8) = 'profile/'::text) AND (POSITION(('..'::text) IN (avatar_path)) = 0))));

alter table public.archive_profiles add constraint archive_profiles_bio_check CHECK ((char_length(bio) <= 160));

alter table public.archive_profiles add constraint archive_profiles_display_name_check CHECK (((char_length(display_name) >= 1) AND (char_length(display_name) <= 40)));

alter table public.archive_profiles add constraint archive_profiles_gender_check CHECK ((gender = ANY (ARRAY['none'::text, 'male'::text, 'female'::text, 'star'::text])));

alter table public.archive_profiles add constraint archive_profiles_language_check CHECK ((char_length(language) <= 60));

alter table public.archive_profiles add constraint archive_profiles_pkey PRIMARY KEY (owner_id);

alter table public.archive_profiles add constraint archive_profiles_social_links_check CHECK (
CASE
    WHEN (jsonb_typeof(social_links) = 'array'::text) THEN (jsonb_array_length(social_links) <= 5)
    ELSE false
END);

alter table private.archive_owners add constraint archive_owners_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

CREATE UNIQUE INDEX archive_owners_clerk_user_id_key ON private.archive_owners USING btree (clerk_user_id) WHERE (clerk_user_id IS NOT NULL);

CREATE INDEX archive_entries_owner_id_idx ON public.archive_entries USING btree (owner_id);

CREATE INDEX archive_entries_upload_order_idx ON public.archive_entries USING btree (created_at DESC, id DESC);

CREATE OR REPLACE FUNCTION private.enforce_archive_owner_signup()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ begin if new.email is null or not exists (select 1 from private.allowed_archive_owners a where a.email = lower(new.email)) then raise exception 'This archive is restricted to its owner.' using errcode = '42501'; end if; return new; end; $function$
;

CREATE OR REPLACE FUNCTION private.is_archive_owner()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1
    from private.archive_owners o
    where
      o.user_id::text = ((select auth.jwt()) ->> 'sub')
      or (
        o.clerk_user_id is not null
        and o.clerk_user_id = ((select auth.jwt()) ->> 'sub')
      )
  );
$function$
;

CREATE OR REPLACE FUNCTION private.register_archive_owner()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.email is not null and exists (
    select 1 from private.allowed_archive_owners a
    where a.email = lower(new.email)
  ) then
    insert into private.archive_owners(user_id, email)
    values (new.id, lower(new.email))
    on conflict (user_id) do nothing;
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION private.save_archive_profile(p_display_name text, p_bio text, p_gender text, p_language text, p_avatar_path text, p_social_links jsonb, p_use_avatar_as_logo boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_owner_id text := (SELECT auth.jwt() ->> 'sub');
  v_result jsonb;
BEGIN
  IF v_owner_id IS NULL OR NOT private.is_archive_owner() THEN
    RAISE EXCEPTION 'Archive owner access required' USING errcode = '42501';
  END IF;

  INSERT INTO public.archive_profiles
    (owner_id, display_name, bio, gender, language, avatar_path, social_links, use_avatar_as_logo)
  VALUES
    (v_owner_id, p_display_name, coalesce(p_bio, ''), coalesce(p_gender, 'none'),
     coalesce(p_language, ''), p_avatar_path, coalesce(p_social_links, '[]'::jsonb),
     coalesce(p_use_avatar_as_logo, false))
  ON CONFLICT (owner_id) DO UPDATE SET
    display_name = excluded.display_name,
    bio = excluded.bio,
    gender = excluded.gender,
    language = excluded.language,
    avatar_path = excluded.avatar_path,
    social_links = excluded.social_links,
    use_avatar_as_logo = excluded.use_avatar_as_logo
  RETURNING jsonb_build_object(
    'display_name', display_name,
    'bio', bio,
    'gender', gender,
    'language', language,
    'avatar_path', avatar_path,
    'social_links', social_links,
    'use_avatar_as_logo', use_avatar_as_logo
  ) INTO v_result;

  RETURN v_result;
END;
$function$
;

CREATE OR REPLACE FUNCTION private.save_archive_room(p_room jsonb, p_display_name text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_owner_id text := (select auth.jwt() ->> 'sub');
  v_page jsonb;
  v_pages jsonb;
  v_count integer;
begin
  if v_owner_id is null or not private.is_archive_owner() then
    raise exception 'Archive owner access required' using errcode = '42501';
  end if;

  if p_display_name is null or char_length(btrim(p_display_name)) not between 1 and 40 then
    raise exception 'A valid display name is required' using errcode = '22023';
  end if;

  if p_room is null
     or jsonb_typeof(p_room) is distinct from 'object'
     or jsonb_typeof(p_room -> 'enabled') is distinct from 'boolean'
     or jsonb_typeof(p_room -> 'label') is distinct from 'string'
     or jsonb_typeof(p_room -> 'pages') is distinct from 'array' then
    raise exception 'Invalid Room structure' using errcode = '22023';
  end if;

  v_pages := p_room -> 'pages';
  v_count := jsonb_array_length(v_pages);
  if v_count > 12 then
    raise exception 'Room can contain at most 12 pages' using errcode = '22023';
  end if;

  if char_length(btrim(p_room ->> 'label')) not between 1 and 40 then
    raise exception 'Room label must be between 1 and 40 characters' using errcode = '22023';
  end if;

  for v_page in select value from jsonb_array_elements(v_pages)
  loop
    if jsonb_typeof(v_page) is distinct from 'object'
       or jsonb_typeof(v_page -> 'title') is distinct from 'string'
       or char_length(btrim(v_page ->> 'title')) not between 1 and 100
       or coalesce(jsonb_typeof(v_page -> 'text'), 'string') <> 'string'
       or coalesce(jsonb_typeof(v_page -> 'caption'), 'string') <> 'string'
       or coalesce(jsonb_typeof(v_page -> 'image'), 'string') <> 'string'
       or coalesce(jsonb_typeof(v_page -> 'video'), 'string') <> 'string'
       or char_length(coalesce(v_page ->> 'text','')) > 5000
       or char_length(coalesce(v_page ->> 'caption','')) > 240
       or char_length(coalesce(v_page ->> 'image','')) > 2048
       or char_length(coalesce(v_page ->> 'video','')) > 2048
       or (nullif(v_page ->> 'image','') is not null and nullif(v_page ->> 'video','') is not null) then
      raise exception 'Invalid Room page content' using errcode = '22023';
    end if;
    if nullif(v_page ->> 'image','') is not null
       and (left(v_page ->> 'image', 1) <> '/' or left(v_page ->> 'image', 2) = '//' or position('..' in v_page ->> 'image') > 0 or position(E'\\' in v_page ->> 'image') > 0)
       and left(v_page ->> 'image', 8) <> 'https://' then
      raise exception 'Room images must use a site path or HTTPS URL' using errcode = '22023';
    end if;
    if nullif(v_page ->> 'video','') is not null
       and (left(v_page ->> 'video', 1) <> '/' or left(v_page ->> 'video', 2) = '//' or position('..' in v_page ->> 'video') > 0 or position(E'\\' in v_page ->> 'video') > 0)
       and left(v_page ->> 'video', 8) <> 'https://' then
      raise exception 'Room videos must use a site path or HTTPS URL' using errcode = '22023';
    end if;
  end loop;

  insert into public.archive_profiles (owner_id, display_name, room)
  values (v_owner_id, btrim(p_display_name), p_room)
  on conflict (owner_id) do update set room = excluded.room;

  return p_room;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.archive_lock_upload_order()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
begin
  if tg_op = 'INSERT' then
    new.created_at := clock_timestamp();
  elsif tg_op = 'UPDATE' then
    new.created_at := old.created_at;
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.archive_owner_status()
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$ select private.is_archive_owner(); $function$
;

CREATE OR REPLACE FUNCTION public.save_archive_profile(p_display_name text, p_bio text, p_gender text, p_language text, p_avatar_path text, p_social_links jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_owner_id text := (select auth.jwt() ->> 'sub');
  v_result jsonb;
begin
  if v_owner_id is null or not private.is_archive_owner() then
    raise exception 'Archive owner access required' using errcode = '42501';
  end if;

  insert into public.archive_profiles
    (owner_id, display_name, bio, gender, language, avatar_path, social_links)
  values
    (v_owner_id, p_display_name, coalesce(p_bio, ''), coalesce(p_gender, 'none'),
     coalesce(p_language, ''), p_avatar_path, coalesce(p_social_links, '[]'::jsonb))
  on conflict (owner_id) do update set
    display_name = excluded.display_name,
    bio = excluded.bio,
    gender = excluded.gender,
    language = excluded.language,
    avatar_path = excluded.avatar_path,
    social_links = excluded.social_links
  returning jsonb_build_object(
    'display_name', display_name,
    'bio', bio,
    'gender', gender,
    'language', language,
    'avatar_path', avatar_path,
    'social_links', social_links
  ) into v_result;

  return v_result;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.save_archive_profile(p_display_name text, p_bio text, p_gender text, p_language text, p_avatar_path text, p_social_links jsonb, p_use_avatar_as_logo boolean)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  SELECT private.save_archive_profile(
    p_display_name, p_bio, p_gender, p_language,
    p_avatar_path, p_social_links, p_use_avatar_as_logo
  );
$function$
;

CREATE OR REPLACE FUNCTION public.save_archive_room(p_room jsonb, p_display_name text)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  select private.save_archive_room(p_room, p_display_name);
$function$
;

revoke all on function archive_lock_upload_order() from public, anon, authenticated, service_role;
grant execute on function archive_lock_upload_order() to service_role;

revoke all on function archive_owner_status() from public, anon, authenticated, service_role;
grant execute on function archive_owner_status() to authenticated;
grant execute on function archive_owner_status() to service_role;

revoke all on function private.enforce_archive_owner_signup() from public, anon, authenticated, service_role;

revoke all on function private.is_archive_owner() from public, anon, authenticated, service_role;
grant execute on function private.is_archive_owner() to authenticated;

revoke all on function private.register_archive_owner() from public, anon, authenticated, service_role;

revoke all on function private.save_archive_profile(text,text,text,text,text,jsonb,boolean) from public, anon, authenticated, service_role;
grant execute on function private.save_archive_profile(text,text,text,text,text,jsonb,boolean) to authenticated;

revoke all on function private.save_archive_room(jsonb,text) from public, anon, authenticated, service_role;
grant execute on function private.save_archive_room(jsonb,text) to authenticated;

revoke all on function save_archive_profile(text,text,text,text,text,jsonb) from public, anon, authenticated, service_role;
grant execute on function save_archive_profile(text,text,text,text,text,jsonb) to service_role;

revoke all on function save_archive_profile(text,text,text,text,text,jsonb,boolean) from public, anon, authenticated, service_role;
grant execute on function save_archive_profile(text,text,text,text,text,jsonb,boolean) to authenticated;
grant execute on function save_archive_profile(text,text,text,text,text,jsonb,boolean) to service_role;

revoke all on function save_archive_room(jsonb,text) from public, anon, authenticated, service_role;
grant execute on function save_archive_room(jsonb,text) to authenticated;
grant execute on function save_archive_room(jsonb,text) to service_role;

alter table private.allowed_archive_owners enable row level security;

alter table private.archive_owners enable row level security;

alter table public.archive_entries enable row level security;

alter table public.archive_profiles enable row level security;

revoke all on table private.allowed_archive_owners from public, anon, authenticated, service_role;

revoke all on table private.archive_owners from public, anon, authenticated, service_role;

revoke all on table public.archive_entries from public, anon, authenticated, service_role;

revoke all on table public.archive_profiles from public, anon, authenticated, service_role;

grant delete, insert, update on table public.archive_entries to authenticated;

grant delete, insert, maintain, references, select, trigger, truncate, update on table public.archive_entries to service_role;

grant maintain on table public.archive_profiles to anon;

grant maintain on table public.archive_profiles to authenticated;

grant delete, insert, maintain, references, select, trigger, truncate, update on table public.archive_profiles to service_role;

grant select (id, kind, title, body, tags, image_path, created_at, updated_at, published, audio_path, show_date, show_kind, show_watermark, watermark, artist_name, card_style) on table public.archive_entries to anon;

grant select (id, kind, title, body, tags, image_path, created_at, updated_at, published, audio_path, show_date, show_kind, show_watermark, watermark, artist_name, card_style) on table public.archive_entries to authenticated;

grant select (display_name, bio, gender, language, avatar_path, social_links, use_avatar_as_logo, room) on table public.archive_profiles to anon;

grant select (display_name, bio, gender, language, avatar_path, social_links, use_avatar_as_logo, room) on table public.archive_profiles to authenticated;

create policy "Deny direct API access to allowed archive owners" on private.allowed_archive_owners as permissive for all to anon, authenticated
  using (false)
  with check (false);

create policy "Deny direct API access to archive owners" on private.archive_owners as permissive for all to anon, authenticated
  using (false)
  with check (false);

create policy "Owner can delete archive entries" on public.archive_entries as permissive for delete to authenticated
  using ((( SELECT private.is_archive_owner() AS is_archive_owner) AND (owner_id = (( SELECT auth.jwt() AS jwt) ->> 'sub'::text))));

create policy "Owner can insert archive entries" on public.archive_entries as permissive for insert to authenticated
  with check ((( SELECT private.is_archive_owner() AS is_archive_owner) AND (owner_id = (( SELECT auth.jwt() AS jwt) ->> 'sub'::text))));

create policy "Owner can update archive entries" on public.archive_entries as permissive for update to authenticated
  using ((( SELECT private.is_archive_owner() AS is_archive_owner) AND (owner_id = (( SELECT auth.jwt() AS jwt) ->> 'sub'::text))))
  with check ((( SELECT private.is_archive_owner() AS is_archive_owner) AND (owner_id = (( SELECT auth.jwt() AS jwt) ->> 'sub'::text))));

create policy "Visitors can read published archive entries" on public.archive_entries as permissive for select to anon, authenticated
  using ((published = true));

create policy "Archive owner can create profile" on public.archive_profiles as permissive for insert to authenticated
  with check ((( SELECT private.is_archive_owner() AS is_archive_owner) AND (owner_id = (( SELECT auth.jwt() AS jwt) ->> 'sub'::text))));

create policy "Archive owner can update profile" on public.archive_profiles as permissive for update to authenticated
  using ((( SELECT private.is_archive_owner() AS is_archive_owner) AND (owner_id = (( SELECT auth.jwt() AS jwt) ->> 'sub'::text))))
  with check ((( SELECT private.is_archive_owner() AS is_archive_owner) AND (owner_id = (( SELECT auth.jwt() AS jwt) ->> 'sub'::text))));

create policy "Public can view Jaye profile" on public.archive_profiles as permissive for select to anon, authenticated
  using (true);

create policy "Archive owner can list archive media" on storage.objects as permissive for select to authenticated
  using (((bucket_id = 'archive-media'::text) AND ( SELECT private.is_archive_owner() AS is_archive_owner)));

create policy "Archive owners can delete private archive media" on storage.objects as permissive for delete to authenticated
  using (((bucket_id = 'archive-private'::text) AND ( SELECT private.is_archive_owner() AS is_archive_owner) AND ((storage.foldername(name))[1] = (( SELECT auth.jwt() AS jwt) ->> 'sub'::text))));

create policy "Archive owners can update private archive media" on storage.objects as permissive for update to authenticated
  using (((bucket_id = 'archive-private'::text) AND ( SELECT private.is_archive_owner() AS is_archive_owner) AND ((storage.foldername(name))[1] = (( SELECT auth.jwt() AS jwt) ->> 'sub'::text))))
  with check (((bucket_id = 'archive-private'::text) AND ( SELECT private.is_archive_owner() AS is_archive_owner) AND ((storage.foldername(name))[1] = (( SELECT auth.jwt() AS jwt) ->> 'sub'::text))));

create policy "Archive owners can upload private archive media" on storage.objects as permissive for insert to authenticated
  with check (((bucket_id = 'archive-private'::text) AND ( SELECT private.is_archive_owner() AS is_archive_owner) AND ((storage.foldername(name))[1] = (( SELECT auth.jwt() AS jwt) ->> 'sub'::text))));

create policy "Archive owners can view private archive media" on storage.objects as permissive for select to authenticated
  using (((bucket_id = 'archive-private'::text) AND ( SELECT private.is_archive_owner() AS is_archive_owner) AND ((storage.foldername(name))[1] = (( SELECT auth.jwt() AS jwt) ->> 'sub'::text))));

create policy "Owner can delete archive media" on storage.objects as permissive for delete to authenticated
  using (((bucket_id = 'archive-media'::text) AND ( SELECT private.is_archive_owner() AS is_archive_owner)));

create policy "Owner can update archive media" on storage.objects as permissive for update to authenticated
  using (((bucket_id = 'archive-media'::text) AND ( SELECT private.is_archive_owner() AS is_archive_owner)))
  with check (((bucket_id = 'archive-media'::text) AND ( SELECT private.is_archive_owner() AS is_archive_owner)));

create policy "Owner can upload archive media" on storage.objects as permissive for insert to authenticated
  with check (((bucket_id = 'archive-media'::text) AND ( SELECT private.is_archive_owner() AS is_archive_owner)));

CREATE TRIGGER archive_entries_lock_upload_order BEFORE INSERT OR UPDATE ON public.archive_entries FOR EACH ROW EXECUTE FUNCTION archive_lock_upload_order();

CREATE TRIGGER enforce_archive_owner_signup BEFORE INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION private.enforce_archive_owner_signup();

CREATE TRIGGER on_auth_user_created_archive_owner AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION private.register_archive_owner();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('archive-media', 'archive-media', true, 31457280, '{image/jpeg,image/png,image/webp,image/gif,image/avif,audio/mpeg,audio/mp4,audio/aac,audio/ogg,audio/wav,audio/flac,audio/x-m4a,video/mp4}'::text[]) on conflict (id) do nothing;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('archive-private', 'archive-private', false, 31457280, '{image/jpeg,image/png,image/webp,image/gif,image/avif,audio/mpeg,audio/mp4,audio/aac,audio/ogg,audio/wav,audio/flac,audio/x-m4a,video/mp4}'::text[]) on conflict (id) do nothing;
