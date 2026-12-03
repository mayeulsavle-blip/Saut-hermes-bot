// Notification sur le téléphone par ntfy (https://ntfy.sh).
// Le nom du sujet tient lieu de mot de passe : il vient de NTFY_TOPIC (un
// secret sur GitHub), jamais du dépôt, qui est public.
import { pathToFileURL } from 'node:url';
import { envoyer } from './ntfy.mjs';

export function notifier(message, { sujet = process.env.NTFY_TOPIC, ...options } = {}) {
  return envoyer(message, sujet, options);
}

// `node src/notify.mjs --test` : une notification d'essai.
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href && process.argv.includes('--test')) {
  await notifier({
    titre: 'Saut Hermès : essai',
    texte: 'Si tu lis ceci, les alertes arrivent. Touche pour ouvrir la billetterie.',
    priorite: 'urgent',
    lien: 'https://billetterie2027.sauthermes.com/',
  });
  console.log('Notification d\'essai envoyée.');
}
