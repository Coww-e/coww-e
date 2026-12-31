-- Private 1v1 chess rooms for NavOne. The browser can read member-visible state,
-- but every game-state write is performed by the authenticated chess Edge Function.
create table if not exists public.chess_rooms (
  id uuid primary key default gen_random_uuid(),
  player_white text not null,
  player_black text,
  status text not null default 'waiting' check (status in ('waiting','active','completed')),
  fen text not null default 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  pgn text not null default '',
  version bigint not null default 0 check (version >= 0),
  draw_offer_by text,
  result text check (result is null or result in ('1-0','0-1','1/2-1/2')),
  termination text check (termination is null or termination in ('checkmate','stalemate','draw','resignation','agreement')),
  rematch_of uuid references public.chess_rooms(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  ended_at timestamptz,
  constraint chess_rooms_two_distinct_players check (player_black is null or player_white <> player_black),
  constraint chess_rooms_status_players check (
    (status = 'waiting' and player_black is null) or
    (status in ('active','completed') and player_black is not null)
  )
);

alter table public.chess_rooms add column if not exists rematch_room_id uuid references public.chess_rooms(id) on delete set null;
create unique index if not exists chess_rooms_one_rematch_idx on public.chess_rooms(rematch_of) where rematch_of is not null;

create table if not exists public.chess_invites (
  room_id uuid primary key references public.chess_rooms(id) on delete cascade,
  token_hash text not null,
  created_by text not null,
  expires_at timestamptz not null
);

create table if not exists public.chess_messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.chess_rooms(id) on delete cascade,
  sender_id text not null,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);

create index if not exists chess_rooms_expires_at_idx on public.chess_rooms(expires_at);
create index if not exists chess_messages_room_created_idx on public.chess_messages(room_id, created_at);
create index if not exists chess_rooms_white_idx on public.chess_rooms(player_white);
create index if not exists chess_rooms_black_idx on public.chess_rooms(player_black);

alter table public.chess_rooms enable row level security;
alter table public.chess_messages enable row level security;
alter table public.chess_invites enable row level security;

create or replace function private.is_chess_room_member(p_room_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.chess_rooms r
    where r.id = p_room_id
      and (
        r.player_white = (select auth.jwt() ->> 'sub')
        or r.player_black = (select auth.jwt() ->> 'sub')
      )
  );
$function$;

revoke all on function private.is_chess_room_member(uuid) from public, anon;
grant execute on function private.is_chess_room_member(uuid) to authenticated;

drop policy if exists "Chess players can read their rooms" on public.chess_rooms;
create policy "Chess players can read their rooms"
on public.chess_rooms for select to authenticated
using (private.is_chess_room_member(id));

drop policy if exists "Chess players can read room chat" on public.chess_messages;
create policy "Chess players can read room chat"
on public.chess_messages for select to authenticated
using (private.is_chess_room_member(room_id));

drop policy if exists "Chess players can send room chat" on public.chess_messages;
create policy "Chess players can send room chat"
on public.chess_messages for insert to authenticated
with check (
  sender_id = (select auth.jwt() ->> 'sub')
  and private.is_chess_room_member(room_id)
  and char_length(btrim(body)) between 1 and 1000
);

-- No direct client writes to game state or invitation hashes.
revoke all on public.chess_rooms from anon, authenticated;
grant select on public.chess_rooms to authenticated;
revoke all on public.chess_messages from anon, authenticated;
grant select, insert on public.chess_messages to authenticated;
revoke all on public.chess_invites from public, anon, authenticated;
grant all on public.chess_rooms, public.chess_messages, public.chess_invites to service_role;

create or replace function private.touch_chess_room_after_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  update public.chess_rooms
  set updated_at = now(), expires_at = now() + interval '30 days'
  where id = new.room_id;
  return new;
end;
$function$;

revoke all on function private.touch_chess_room_after_message() from public, anon, authenticated;
drop trigger if exists chess_message_touch_room on public.chess_messages;
create trigger chess_message_touch_room
after insert on public.chess_messages
for each row execute function private.touch_chess_room_after_message();

create or replace function private.cleanup_expired_chess_rooms()
returns bigint
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_deleted bigint;
begin
  delete from public.chess_rooms where expires_at < now();
  get diagnostics v_deleted = row_count;
  delete from public.chess_invites where expires_at < now();
  return v_deleted;
end;
$function$;

revoke all on function private.cleanup_expired_chess_rooms() from public, anon, authenticated;
grant execute on function private.cleanup_expired_chess_rooms() to service_role;

-- Waiting invitations expire after 24 hours; joined games remain for 30 days after activity.
create extension if not exists pg_cron with schema pg_catalog;
do $schedule$
declare
  v_job_id bigint;
begin
  select jobid into v_job_id from cron.job where jobname = 'navone-chess-expiry' limit 1;
  if v_job_id is not null then
    perform cron.unschedule(v_job_id);
  end if;
  perform cron.schedule(
    'navone-chess-expiry',
    '17 * * * *',
    'select private.cleanup_expired_chess_rooms();'
  );
end;
$schedule$;

do $publication$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chess_rooms'
  ) then
    alter publication supabase_realtime add table public.chess_rooms;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chess_messages'
  ) then
    alter publication supabase_realtime add table public.chess_messages;
  end if;
end;
$publication$;
