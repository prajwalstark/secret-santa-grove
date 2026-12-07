create extension if not exists pgcrypto with schema extensions;

create or replace function public.is_organizer() returns boolean
language sql stable set search_path = public as $$
  select coalesce(lower(auth.jwt()->>'email') = 'prajwalstark777@gmail.com', false)
$$;

create table public.exchanges (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  name text not null,
  budget text not null default '',
  exchange_date date,
  note text not null default '',
  no_swap boolean not null default true,
  drawn_at timestamptz,
  created_at timestamptz not null default now()
);
create table public.participants (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  exchange_id uuid not null references public.exchanges(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 60),
  token text not null unique default encode(extensions.gen_random_bytes(24),'hex'),
  first_opened_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index participants_unique_name on public.participants (exchange_id, lower(trim(name)));
create table public.keep_apart (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  exchange_id uuid not null references public.exchanges(id) on delete cascade,
  a_id uuid not null references public.participants(id) on delete cascade,
  b_id uuid not null references public.participants(id) on delete cascade,
  check (a_id <> b_id)
);
create unique index keep_apart_unique on public.keep_apart (exchange_id, least(a_id,b_id), greatest(a_id,b_id));
create table public.secret_picks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  exchange_id uuid not null references public.exchanges(id) on delete cascade,
  giver_id uuid not null unique references public.participants(id) on delete cascade,
  recipient_id uuid not null references public.participants(id) on delete cascade,
  check (giver_id <> recipient_id),
  unique (exchange_id, recipient_id)
);
create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  exchange_id uuid not null references public.exchanges(id) on delete cascade,
  giver_id uuid not null unique references public.participants(id) on delete cascade,
  recipient_id uuid not null references public.participants(id) on delete cascade,
  unique (exchange_id, recipient_id)
);

do $$ declare t text; begin
  foreach t in array array['exchanges','participants','keep_apart','secret_picks','assignments'] loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "organizer owns rows" on public.%I for all to authenticated using (public.is_organizer() and owner_id = auth.uid()) with check (public.is_organizer() and owner_id = auth.uid())', t);
  end loop;
end $$;

-- child rows must point at the organizer's own exchange/participants
create or replace function public.check_child_owner() returns trigger
language plpgsql set search_path = public as $$
begin
  if not exists (select 1 from exchanges e where e.id = new.exchange_id and e.owner_id = new.owner_id) then
    raise exception 'Exchange not found';
  end if;
  if tg_table_name = 'participants' then
    if (select count(*) from participants p where p.exchange_id = new.exchange_id and p.id <> new.id) >= 80 then
      raise exception 'An exchange can have at most 80 people';
    end if;
  end if;
  return new;
end $$;
create trigger participants_owner before insert or update on public.participants for each row execute function public.check_child_owner();
create trigger keep_apart_owner before insert or update on public.keep_apart for each row execute function public.check_child_owner();
create trigger secret_picks_owner before insert or update on public.secret_picks for each row execute function public.check_child_owner();
create trigger assignments_owner before insert or update on public.assignments for each row execute function public.check_child_owner();

-- atomically save a draw (runs as the caller, RLS applies)
create or replace function public.save_draw(_exchange_id uuid, _pairs jsonb) returns void
language plpgsql security invoker set search_path = public as $$
begin
  if not exists (select 1 from exchanges where id = _exchange_id) then raise exception 'Exchange not found'; end if;
  delete from assignments where exchange_id = _exchange_id;
  insert into assignments (exchange_id, giver_id, recipient_id)
    select _exchange_id, (p->>'giver')::uuid, (p->>'recipient')::uuid from jsonb_array_elements(_pairs) p;
  update exchanges set drawn_at = now() where id = _exchange_id;
end $$;
revoke execute on function public.save_draw(uuid, jsonb) from public, anon;
grant execute on function public.save_draw(uuid, jsonb) to authenticated;

-- participant reveal
create or replace function public.get_my_match(_token text)
returns table (participant_name text, recipient_name text, exchange_name text, budget text, exchange_date date, note text)
language plpgsql security definer set search_path = public as $$
declare p participants%rowtype;
begin
  if _token is null or length(_token) < 32 then return; end if;
  select * into p from participants where token = _token;
  if not found then return; end if;
  update participants set first_opened_at = now() where id = p.id and first_opened_at is null;
  return query
    select p.name, r.name, e.name, e.budget, e.exchange_date, e.note
    from exchanges e
    left join assignments a on a.giver_id = p.id
    left join participants r on r.id = a.recipient_id
    where e.id = p.exchange_id;
end $$;
revoke execute on function public.get_my_match(text) from public;
grant execute on function public.get_my_match(text) to anon, authenticated;

-- refuse sign-ups from any other email
create or replace function public.only_organizer_signup() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if lower(coalesce(new.email,'')) <> 'prajwalstark777@gmail.com' then
    raise exception 'Sign-up is closed';
  end if;
  return new;
end $$;
create trigger only_organizer_signup before insert on auth.users for each row execute function public.only_organizer_signup();