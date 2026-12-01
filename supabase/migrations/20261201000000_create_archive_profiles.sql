create table if not exists public.archive_profiles (
  owner_id text primary key,
  display_name text not null check (char_length(display_name) between 1 and 40),
  bio text not null default '' check (char_length(bio) <= 160),
  gender text not null default 'none' check (gender in ('none','male','female')),
  language text not null default '' check (char_length(language) <= 60),
  avatar_path text,
  social_links jsonb not null default '[]'::jsonb
    check (case when jsonb_typeof(social_links) = 'array' then jsonb_array_length(social_links) <= 5 else false end),
  created_at timestamptz not null default now(),
  constraint archive_profiles_avatar_path
    check (avatar_path is null or (left(avatar_path, 8) = 'profile/' and position('..' in avatar_path) = 0))
);

alter table public.archive_profiles enable row level security;

revoke select on public.archive_profiles from anon, authenticated;
grant select (display_name, bio, gender, language, avatar_path, social_links) on public.archive_profiles to anon, authenticated;
grant insert, update on public.archive_profiles to authenticated;

drop policy if exists "Public can view Jaye profile" on public.archive_profiles;
create policy "Public can view Jaye profile"
  on public.archive_profiles
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Archive owner can create profile" on public.archive_profiles;
create policy "Archive owner can create profile"
  on public.archive_profiles
  for insert
  to authenticated
  with check (
    (select private.is_archive_owner())
    and owner_id = ((select auth.jwt()) ->> 'sub')
  );

drop policy if exists "Archive owner can update profile" on public.archive_profiles;
create policy "Archive owner can update profile"
  on public.archive_profiles
  for update
  to authenticated
  using (
    (select private.is_archive_owner())
    and owner_id = ((select auth.jwt()) ->> 'sub')
  )
  with check (
    (select private.is_archive_owner())
    and owner_id = ((select auth.jwt()) ->> 'sub')
  );