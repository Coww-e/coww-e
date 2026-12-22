-- NOT APPLIED. Needs the owner's explicit approval before it is run on the database.
-- Lets the profile "gender symbol" be a star (for people who prefer not to say).
alter table public.archive_profiles
  drop constraint if exists archive_profiles_gender_check;

alter table public.archive_profiles
  add constraint archive_profiles_gender_check
  check (gender in ('none', 'male', 'female', 'star'));
