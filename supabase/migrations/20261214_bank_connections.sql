-- Wimm — Connexion bancaire (Enable Banking), lecture seule
-- Une connexion par utilisateur et par espace (foyer, perso, pro), facultative.
-- Ne stocke ni identifiant bancaire, ni mot de passe, ni opération : seulement
-- l'identifiant de session Enable Banking (inutilisable sans la clé privée
-- de l'application, gardée côté serveur Vercel) et sa date d'expiration.
-- Les fonctions ne sont appelables que par le serveur (service_role).
-- Réexécutable. Ne modifie aucune donnée budgétaire existante.
begin;
create table if not exists budget_private.bank_connections (
  user_id uuid not null references auth.users(id) on delete cascade,
  scope text not null check (scope in ('household','personal','pro')),
  aspsp text not null check (length(aspsp) between 1 and 120),
  session_id text not null check (length(session_id) between 1 and 120),
  valid_until timestamptz not null,
  accounts jsonb not null default '[]'::jsonb check (jsonb_typeof(accounts)='array' and octet_length(accounts::text)<=20000),
  updated_at timestamptz not null default now(),
  primary key (user_id, scope)
);
alter table budget_private.bank_connections enable row level security;
revoke all on budget_private.bank_connections from public,anon,authenticated;

create or replace function public.budget_bank_connections(p_user uuid)
returns jsonb language sql security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'scope',c.scope,'aspsp',c.aspsp,'sessionId',c.session_id,
    'validUntil',c.valid_until,'accounts',c.accounts,'updatedAt',c.updated_at
  ) order by c.scope),'[]'::jsonb)
  from budget_private.bank_connections c where c.user_id=p_user;
$$;

create or replace function public.budget_bank_connection_save(p_user uuid,p_scope text,p_aspsp text,p_session text,p_valid_until timestamptz,p_accounts jsonb)
returns text language plpgsql security definer set search_path='' as $$
declare previous text;
begin
  if p_user is null or not exists(select 1 from auth.users where id=p_user) then raise exception 'Utilisateur inconnu'; end if;
  select session_id into previous from budget_private.bank_connections where user_id=p_user and scope=p_scope;
  insert into budget_private.bank_connections(user_id,scope,aspsp,session_id,valid_until,accounts,updated_at)
  values(p_user,p_scope,p_aspsp,p_session,p_valid_until,coalesce(p_accounts,'[]'::jsonb),now())
  on conflict(user_id,scope) do update set aspsp=excluded.aspsp,session_id=excluded.session_id,
    valid_until=excluded.valid_until,accounts=excluded.accounts,updated_at=now();
  -- Renvoie l'ancienne session pour que le serveur la ferme chez Enable Banking.
  return case when previous is distinct from p_session then previous end;
end $$;

create or replace function public.budget_bank_connection_delete(p_user uuid,p_scope text)
returns text language plpgsql security definer set search_path='' as $$
declare removed text;
begin
  delete from budget_private.bank_connections where user_id=p_user and scope=p_scope returning session_id into removed;
  return removed;
end $$;

revoke all on function public.budget_bank_connections(uuid),
  public.budget_bank_connection_save(uuid,text,text,text,timestamptz,jsonb),
  public.budget_bank_connection_delete(uuid,text) from public,anon,authenticated;
grant execute on function public.budget_bank_connections(uuid),
  public.budget_bank_connection_save(uuid,text,text,text,timestamptz,jsonb),
  public.budget_bank_connection_delete(uuid,text) to service_role;
notify pgrst,'reload schema';
commit;
