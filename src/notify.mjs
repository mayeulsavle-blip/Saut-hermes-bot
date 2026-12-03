// Notification sur le téléphone par ntfy (https://ntfy.sh).
// Le nom du sujet tient lieu de mot de passe : il vient de NTFY_TOPIC (un
// secret sur GitHub), jamais du dépôt, qui est public.
import { pathToFileURL } from 'node:url';

export async function notifier(message, { sujet = process.env.NTFY_TOPIC, fetchImpl = fetch, delais = [3000, 10000, 20000] } = {}) {
  if (!sujet) throw new Error('NTFY_TOPIC manque : le nom de ton sujet ntfy');
  const corps = JSON.stringify({
    topic: sujet,
    title: message.titre,
    message: message.texte,
    priority: { min: 1, low: 2, default: 3, high: 4, urgent: 5 }[message.priorite] ?? 3,
    click: message.lien,
    tags: message.priorite === 'urgent' ? ['racehorse', 'rotating_light'] : ['racehorse'],
  });
  // ntfy.sh limite par adresse, et celles de GitHub sont partagées : un 429
  // n'est souvent que passager, on réessaie.
  let dernier;
  for (const attente of [0, ...delais]) {
    if (attente) await new Promise((r) => setTimeout(r, attente));
    try {
      const rep = await fetchImpl('https://ntfy.sh/', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: corps,
        signal: AbortSignal.timeout(20000),
      });
      if (rep.ok) return;
      dernier = new Error(`ntfy a répondu HTTP ${rep.status}`);
      if (rep.status !== 429 && rep.status < 500) break;
    } catch (e) {
      dernier = e;
    }
  }
  throw dernier;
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
