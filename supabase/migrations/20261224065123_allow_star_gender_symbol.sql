-- Applied to the production Supabase project as migration 20261224065123.
-- Allows the profile gender symbol to be a star for people who prefer not to say.
alter table public.archive_profiles
  drop constraint if exists archive_profiles_gender_check;

alter table public.archive_profiles
  add constraint archive_profiles_gender_check
  check (gender in ('none', 'male', 'female', 'star'));
