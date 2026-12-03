# Saut Hermès — surveillance de la billetterie

La billetterie du Saut Hermès 2027 (Grand Palais, 19–21 mars) est complète.
Des places reviennent quand quelqu'un rend son billet par la revente
officielle, ouverte jusqu'au 16 mars. Ce bot regarde la billetterie et envoie
une notification sur le téléphone dès qu'elle n'affiche plus « complet ».

Il ne fait qu'une chose : lire, comme le fait la page, l'état public du
widget de billetterie. Il n'achète rien, ne met rien au panier, ne passe
aucune file d'attente ni aucun captcha. Si le site le refuse, il prévient et
se tait une heure.

## Ce qu'il sait voir, et ce qu'il ne sait pas

Tant que tout est vendu, la billetterie ne montre aucune séance : seulement
« La billetterie est désormais complète. ». Le bot prévient donc dès que
**quelque chose** rouvre, sans pouvoir dire d'avance si c'est le dimanche ni
combien de places. À toi de regarder : 2 places, dimanche 21 mars.

## Recevoir les alertes (une fois)

1. Sur l'iPhone, installe l'app **ntfy** (App Store).
2. Dans l'app : « + », saisis le nom de ton sujet, abonne-toi. Dans les
   réglages du sujet, autorise les notifications urgentes à sonner même en
   silencieux.

Ce nom tient lieu de mot de passe : quiconque le connaît peut lire et
envoyer les alertes. Le dépôt est public : il n'y figure nulle part.

## Sur GitHub (tourne tout seul)

1. Dépôt → Settings → Secrets and variables → Actions → « New repository
   secret » : nom `NTFY_TOPIC`, valeur le nom de ton sujet.
2. Onglet Actions → « Surveiller la billetterie » → « Run workflow » pour un
   premier passage : « le bot est en route » arrive sur le téléphone.

Rythme : toutes les 5 minutes (gratuit parce que le dépôt est public).
GitHub peut retarder un passage de quelques minutes. Un signe de vie discret
arrive une fois par jour : s'il ne vient plus, regarde l'onglet Actions.

GitHub suspend les tâches planifiées d'un dépôt public après 60 jours sans
commit. Il prévient par mail ; « Enable workflow » dans l'onglet Actions
suffit à repartir.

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
- `src/notify.mjs`, `src/check.mjs` (un passage), `src/watch.mjs` (boucle).
- `npm test` ; `node src/check.mjs --dry-run` lit le vrai site sans rien
  envoyer ; `--fixture test/data/ouvert.json` joue une réouverture.
- `test/data/complet.json` est la réponse relevée le 2 décembre 2026.
