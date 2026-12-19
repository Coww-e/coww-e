-- Keep the exposed RPC invoker-only; put the owner-checked write behind the private helper.
create or replace function private.save_archive_room(p_room jsonb, p_display_name text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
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
$function$;

revoke all on function private.save_archive_room(jsonb, text) from public, anon;
grant execute on function private.save_archive_room(jsonb, text) to authenticated;

create or replace function public.save_archive_room(p_room jsonb, p_display_name text)
returns jsonb
language sql
set search_path to ''
as $function$
  select private.save_archive_room(p_room, p_display_name);
$function$;

revoke all on function public.save_archive_room(jsonb, text) from public, anon;
grant execute on function public.save_archive_room(jsonb, text) to authenticated;