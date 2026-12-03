-- Ce que le bot ajoute à un projet Supabase. Rien d'existant n'est modifié.
-- Remplacer <projet> par la référence du projet (le début de son adresse).

create extension if not exists pg_net with schema extensions;

-- Une seule ligne : ce que le bot retient, le sujet ntfy, la clé d'appel.
-- RLS sans aucune règle : seule la fonction (rôle service) peut la lire.
create table if not exists public.saut_hermes_etat (
  id    int primary key default 1 check (id = 1),
  etat  jsonb not null default '{}',
  sujet text not null default '',
  cle   text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  ouverture jsonb,  -- la dernière réouverture vue, telle que reçue
  maj   timestamptz not null default now()
);
alter table public.saut_hermes_etat enable row level security;
alter table public.saut_hermes_etat add column if not exists ouverture jsonb;
revoke all on public.saut_hermes_etat from anon, authenticated;
insert into public.saut_hermes_etat (id) values (1) on conflict do nothing;

-- Le sujet ntfy, à part, pour qu'il ne soit jamais dans le dépôt :
--   update public.saut_hermes_etat set sujet = '…' where id = 1;

-- Les notifications à envoyer. La fonction les dépose ici ; la base les
-- envoie à ntfy.sh tout de suite, puis vérifie la réponse à chaque passage
-- et renvoie tant que ntfy n'a pas répondu 200 (45 minutes pour une alerte
-- urgente, 10 pour le reste).
create table if not exists public.saut_hermes_envois (
  id      bigint generated always as identity primary key,
  corps   jsonb not null,
  urgent  boolean not null default false,
  requete bigint,
  essais  int not null default 0,
  envoye  boolean not null default false,
  cree    timestamptz not null default now()
);
alter table public.saut_hermes_envois enable row level security;
revoke all on public.saut_hermes_envois from anon, authenticated;

create or replace function public.saut_hermes_pousser() returns void
language plpgsql security definer set search_path = '' as $f$
declare
  e record;
  code int;
  repondu boolean;
begin
  for e in
    select * from public.saut_hermes_envois
    where not envoye
      and cree > now() - case when urgent then interval '45 minutes' else interval '10 minutes' end
    order by id
    for update
  loop
    if e.requete is not null then
      select true, r.status_code into repondu, code from net._http_response r where r.id = e.requete;
      if repondu is null then continue; end if;          -- pas encore de réponse
      if code = 200 then
        update public.saut_hermes_envois set envoye = true where id = e.id;
        continue;
      end if;
    end if;
    update public.saut_hermes_envois
      set essais = essais + 1,
          requete = net.http_post(
            url := 'https://ntfy.sh/',
            headers := '{"content-type":"application/json"}'::jsonb,
            body := e.corps,
            timeout_milliseconds := 20000)
      where id = e.id;
  end loop;
  delete from public.saut_hermes_envois where cree < now() - interval '7 days';
end
$f$;
revoke all on function public.saut_hermes_pousser() from public, anon, authenticated;

create or replace function public.saut_hermes_envois_nouveau() returns trigger
language plpgsql security definer set search_path = '' as $f$
begin
  perform public.saut_hermes_pousser();
  return null;
end
$f$;
revoke all on function public.saut_hermes_envois_nouveau() from public, anon, authenticated;

drop trigger if exists saut_hermes_envois_nouveau on public.saut_hermes_envois;
create trigger saut_hermes_envois_nouveau
  after insert on public.saut_hermes_envois
  for each statement execute function public.saut_hermes_envois_nouveau();

-- Toutes les 2 minutes : renvoyer ce qui n'est pas parti, puis un passage.
select cron.schedule(
  'saut-hermes',
  '*/2 * * * *',
  $$
  select public.saut_hermes_pousser();
  select net.http_post(
    url := 'https://<projet>.supabase.co/functions/v1/saut-hermes',
    headers := jsonb_build_object(
      'content-type', 'application/json',
      'x-cle', (select cle from public.saut_hermes_etat where id = 1)),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000)
  $$
);
