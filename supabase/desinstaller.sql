-- Tout enlever après le concours. La fonction « saut-hermes » se supprime
-- ensuite dans le tableau de bord (Edge Functions). pg_net peut rester.
select cron.unschedule('saut-hermes');
drop table if exists public.saut_hermes_envois;
drop function if exists public.saut_hermes_envois_nouveau();
drop function if exists public.saut_hermes_pousser();
drop table if exists public.saut_hermes_etat;
