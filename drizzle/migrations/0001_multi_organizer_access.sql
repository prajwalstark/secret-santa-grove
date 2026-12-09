CREATE OR REPLACE FUNCTION public.only_organizer_signup()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not (
    lower(coalesce(new.email,'')) = 'prajwalstark777@gmail.com'
    or lower(coalesce(new.email,'')) ~ '^[a-z0-9_-]{3,30}@users\.secret-santa\.invalid$'
  ) then
    raise exception 'Sign-up is closed';
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select coalesce(lower(auth.jwt()->>'email') = 'prajwalstark777@gmail.com', false)
$function$;

CREATE OR REPLACE FUNCTION public.is_organizer()
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select public.is_admin()
    or coalesce(lower(auth.jwt()->>'email') ~ '^[a-z0-9_-]{3,30}@users\.secret-santa\.invalid$', false)
$function$;

CREATE OR REPLACE FUNCTION public.check_child_owner()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare _owner uuid;
begin
  select e.owner_id into _owner from exchanges e where e.id = new.exchange_id;
  if not found then
    raise exception 'Exchange not found';
  end if;
  new.owner_id := _owner;
  if tg_table_name = 'participants' then
    if (select count(*) from participants p where p.exchange_id = new.exchange_id and p.id <> new.id) >= 80 then
      raise exception 'An exchange can have at most 80 people';
    end if;
  end if;
  return new;
end $function$;

DROP POLICY IF EXISTS "organizer owns rows" ON public.exchanges;
CREATE POLICY "organizer owns rows" ON public.exchanges FOR ALL TO authenticated
  USING ((public.is_organizer() AND owner_id = auth.uid()) OR public.is_admin())
  WITH CHECK ((public.is_organizer() AND owner_id = auth.uid()) OR public.is_admin());

DROP POLICY IF EXISTS "organizer owns rows" ON public.participants;
CREATE POLICY "organizer owns rows" ON public.participants FOR ALL TO authenticated
  USING ((public.is_organizer() AND owner_id = auth.uid()) OR public.is_admin())
  WITH CHECK ((public.is_organizer() AND owner_id = auth.uid()) OR public.is_admin());

DROP POLICY IF EXISTS "organizer owns rows" ON public.keep_apart;
CREATE POLICY "organizer owns rows" ON public.keep_apart FOR ALL TO authenticated
  USING ((public.is_organizer() AND owner_id = auth.uid()) OR public.is_admin())
  WITH CHECK ((public.is_organizer() AND owner_id = auth.uid()) OR public.is_admin());

DROP POLICY IF EXISTS "organizer owns rows" ON public.secret_picks;
CREATE POLICY "organizer owns rows" ON public.secret_picks FOR ALL TO authenticated
  USING ((public.is_organizer() AND owner_id = auth.uid()) OR public.is_admin())
  WITH CHECK ((public.is_organizer() AND owner_id = auth.uid()) OR public.is_admin());

DROP POLICY IF EXISTS "organizer owns rows" ON public.assignments;
CREATE POLICY "organizer owns rows" ON public.assignments FOR ALL TO authenticated
  USING ((public.is_organizer() AND owner_id = auth.uid()) OR public.is_admin())
  WITH CHECK ((public.is_organizer() AND owner_id = auth.uid()) OR public.is_admin());

CREATE TABLE public.signup_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ip_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX signup_attempts_ip_hash_created_at_idx ON public.signup_attempts (ip_hash, created_at);
REVOKE ALL ON public.signup_attempts FROM anon, authenticated;
GRANT ALL ON public.signup_attempts TO service_role;
ALTER TABLE public.signup_attempts ENABLE ROW LEVEL SECURITY;