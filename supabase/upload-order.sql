-- JAYE Archive: upload order. Run once in Supabase > SQL Editor. Safe to run again.
-- Deletes nothing and changes no existing upload time.
begin;

-- Columns the site's form saves to (skipped if they already exist).
alter table public.archive_entries
  add column if not exists artist_name text,
  add column if not exists show_date boolean not null default false,
  add column if not exists show_kind boolean not null default false,
  add column if not exists show_watermark boolean not null default false,
  add column if not exists watermark text not null default '';

alter table public.archive_entries alter column created_at set default now();

-- Require an upload time, but only if every existing row already has one.
do $$ begin
  if not exists (select 1 from public.archive_entries where created_at is null) then
    alter table public.archive_entries alter column created_at set not null;
  else
    raise notice 'Some entries have no created_at; they stay at the bottom until you set one.';
  end if;
end $$;

-- Upload time comes from the database clock on insert and cannot be changed afterwards.
-- (An empty one can still be filled in. To correct a wrong one by hand, disable this trigger first.)
create or replace function public.archive_entries_lock_upload_time()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
  else
    new.created_at := coalesce(old.created_at, new.created_at);
  end if;
  return new;
end $$;

drop trigger if exists archive_entries_lock_upload_time on public.archive_entries;
create trigger archive_entries_lock_upload_time
before insert or update on public.archive_entries
for each row execute function public.archive_entries_lock_upload_time();

-- Matches the order the website asks for.
create index if not exists archive_entries_upload_order_idx
  on public.archive_entries (created_at desc nulls last, id desc);

notify pgrst, 'reload schema';
commit;
