alter table public.archive_profiles
  add column if not exists use_avatar_as_logo boolean not null default false;

grant select (use_avatar_as_logo)
  on table public.archive_profiles
  to anon, authenticated;

create function public.save_archive_profile(
  p_display_name text,
  p_bio text,
  p_gender text,
  p_language text,
  p_avatar_path text,
  p_social_links jsonb,
  p_use_avatar_as_logo boolean
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_owner_id text := (select auth.jwt() ->> 'sub');
  v_result jsonb;
begin
  if v_owner_id is null or not private.is_archive_owner() then
    raise exception 'Archive owner access required' using errcode = '42501';
  end if;

  insert into public.archive_profiles
    (owner_id, display_name, bio, gender, language, avatar_path, social_links, use_avatar_as_logo)
  values
    (v_owner_id, p_display_name, coalesce(p_bio, ''), coalesce(p_gender, 'none'),
     coalesce(p_language, ''), p_avatar_path, coalesce(p_social_links, '[]'::jsonb),
     coalesce(p_use_avatar_as_logo, false))
  on conflict (owner_id) do update set
    display_name = excluded.display_name,
    bio = excluded.bio,
    gender = excluded.gender,
    language = excluded.language,
    avatar_path = excluded.avatar_path,
    social_links = excluded.social_links,
    use_avatar_as_logo = excluded.use_avatar_as_logo
  returning jsonb_build_object(
    'display_name', display_name,
    'bio', bio,
    'gender', gender,
    'language', language,
    'avatar_path', avatar_path,
    'social_links', social_links,
    'use_avatar_as_logo', use_avatar_as_logo
  ) into v_result;

  return v_result;
end;
$function$;

revoke all on function public.save_archive_profile(text, text, text, text, text, jsonb, boolean)
  from public, anon;
grant execute on function public.save_archive_profile(text, text, text, text, text, jsonb, boolean)
  to authenticated;
