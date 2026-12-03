# Saut Hermès — surveillance de la billetterie

La billetterie du Saut Hermès 2027 (Grand Palais, 19–21 mars) est complète.
Des places reviennent quand quelqu'un rend son billet par la revente
officielle, ouverte jusqu'au 16 mars. Ce bot regarde la billetterie et envoie
une notification sur le téléphone dès qu'elle n'affiche plus « complet ».

Il ne fait qu'une chose : lire, comme le fait la page, l'état public du
widget de billetterie. Il n'achète rien, ne met rien au panier, ne passe
aucune file d'attente ni aucun captcha. Si le site le refuse, il prévient et
se tait une heure.

## Le dimanche, et ce qu'il ne sait pas encore voir

On attend 2 places pour le dimanche 21 mars. Tant que tout est vendu, la
billetterie ne montre aucune séance : seulement « La billetterie est
désormais complète. ». Le bot prévient donc dès que **quelque chose**
rouvre, et dit dans le titre s'il voit le mot « dimanche » dans ce qui
s'affiche. Il ne tait aucune alerte sur ce seul indice : personne n'a encore
vu à quoi ressemble une réouverture.

À la première réouverture, ce que la billetterie affiche est gardé
(`saut_hermes_etat.ouverture`) : c'est de quoi écrire un vrai filtre
« dimanche seulement ».

## Recevoir les alertes (une fois)

1. Sur l'iPhone, installe l'app **ntfy** (App Store).
2. Dans l'app : « + », saisis le nom de ton sujet, abonne-toi. Dans les
   réglages du sujet, autorise les notifications urgentes à sonner même en
   silencieux.

Ce nom tient lieu de mot de passe : quiconque le connaît peut lire et
envoyer les alertes. Le dépôt est public : il n'y figure nulle part.

## Là où ça tourne : Supabase

La surveillance tourne toute seule dans un projet Supabase, **toutes les
2 minutes**, sans ordinateur. Elle y ajoute, sans toucher au reste :

- une fonction `saut-hermes` (un passage : lire la billetterie, décider) ;
- une table `saut_hermes_etat` (ce que le bot retient, le sujet ntfy, la clé
  d'appel) et une table `saut_hermes_envois` (les notifications à envoyer) ;
- une tâche planifiée `saut-hermes` (pg_cron) et l'extension `pg_net`.

Les notifications partent de la base, pas de la fonction : ntfy.sh refuse
les adresses partagées des fonctions. La base renvoie une alerte tant que
ntfy n'a pas répondu oui.

Un signe de vie arrive deux fois par jour, à 9 h et à 19 h (`signesDeVie`
dans `config.json`, puis redéployer la fonction). S'il ne vient plus : le
projet est peut-être en pause (Supabase met en pause un projet gratuit resté
une semaine sans activité).

Pour voir que ça tourne, dans l'éditeur SQL du projet :

```sql
select maj, etat from saut_hermes_etat;                       -- dernier passage
select * from cron.job_run_details order by start_time desc limit 5;
```

Installer ailleurs : `supabase/install.sql`, puis déployer
`supabase/functions/saut-hermes/` avec, à côté de `index.ts`,
`src/availability.mjs`, `src/decide.mjs`, `src/ntfy.mjs` et `config.json`.
Tout enlever après le concours : `supabase/desinstaller.sql`.

## Sur GitHub (à la main seulement)

Onglet Actions → « Surveiller la billetterie » → « Run workflow » fait un
passage (il faut le secret `NTFY_TOPIC`). GitHub n'a jamais lancé la tâche
planifiée de ce dépôt ; elle a été retirée.

## Sur ton ordinateur (quand tu es devant)

Il faut [Node.js](https://nodejs.org) 20 ou plus. Rien d'autre à installer.

```
NTFY_TOPIC=ton-sujet npm run essai     # une notification d'essai
NTFY_TOPIC=ton-sujet npm run watch     # surveille une fois par minute
```

Sous Windows (PowerShell) : `$env:NTFY_TOPIC="ton-sujet"; npm run watch`.

Quand la billetterie rouvre, l'ordinateur sonne et ouvre la page dans ton
navigateur habituel, en plus de la notification.

## Pour qui touche au code

- `src/availability.mjs` : tout ce que le bot sait du site.
- `src/decide.mjs` : quand prévenir (fonction pure, testée).
- `src/ntfy.mjs` (le message ntfy), `src/notify.mjs`, `src/check.mjs` (un
  passage), `src/watch.mjs` (boucle).
- `supabase/` : ce qui tourne en continu.
- `npm test` ; `node src/check.mjs --dry-run` lit le vrai site sans rien
  envoyer ; `--fixture test/data/ouvert.json` joue une réouverture.
- `test/data/complet.json` est la réponse relevée le 2 décembre 2026.
