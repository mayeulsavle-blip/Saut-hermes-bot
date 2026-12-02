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
2. Dans l'app : « + », saisis le nom du sujet (la ligne `sujet` de
   `config.json`), abonne-toi. Dans les réglages du sujet, autorise les
   notifications urgentes à sonner même en silencieux.

Ce nom tient lieu de mot de passe : quiconque le connaît peut lire et
envoyer les alertes. Il est dans le dépôt parce que le dépôt est privé.

## Sur GitHub (tourne tout seul)

Rien à régler. Rythme : toutes les 20 minutes de 7 h à 23 h, une fois par
heure la nuit — c'est ce que permettent les 2 000 minutes gratuites d'un
dépôt privé (elles sont communes à tous tes dépôts privés). GitHub peut
retarder un passage de quelques minutes. Un signe de vie arrive une fois par
jour : s'il ne vient plus, regarde l'onglet Actions.

Pour passer à 5 minutes, il faut un dépôt public (minutes gratuites), et
donc, dans cet ordre : choisir un **nouveau** sujet, le mettre dans le secret
`NTFY_TOPIC` (Settings → Secrets and variables → Actions), vider `sujet` dans
`config.json`, rendre le dépôt public, puis mettre `'*/5 * * * *'` dans
`.github/workflows/watch.yml`. Un dépôt public voit ses tâches planifiées
suspendues après 60 jours sans commit (« Enable workflow » pour repartir).

## Sur ton ordinateur (quand tu es devant)

Il faut [Node.js](https://nodejs.org) 20 ou plus. Rien d'autre à installer.

```
npm run essai     # une notification d'essai
npm run watch     # surveille une fois par minute
```

Quand la billetterie rouvre, l'ordinateur sonne et ouvre la page dans ton
navigateur habituel, en plus de la notification.

## Pour qui touche au code

- `src/availability.mjs` : tout ce que le bot sait du site.
- `src/decide.mjs` : quand prévenir (fonction pure, testée).
- `src/notify.mjs`, `src/check.mjs` (un passage), `src/watch.mjs` (boucle).
- `npm test` ; `node src/check.mjs --dry-run` lit le vrai site sans rien
  envoyer ; `--fixture test/data/ouvert.json` joue une réouverture.
- `test/data/complet.json` est la réponse relevée le 2 décembre 2026.
