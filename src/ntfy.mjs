// L'envoi d'une notification ntfy (https://ntfy.sh), sans rien qui dépende
// de Node : ce fichier sert aussi tel quel dans la fonction Supabase.

/** Le corps JSON que ntfy attend pour un de nos messages. */
export function corpsNtfy(message, sujet) {
  if (!sujet) throw new Error('NTFY_TOPIC manque : le nom de ton sujet ntfy');
  return {
    topic: sujet,
    title: message.titre,
    message: message.texte,
    priority: { min: 1, low: 2, default: 3, high: 4, urgent: 5 }[message.priorite] ?? 3,
    click: message.lien,
    tags: message.priorite === 'urgent' ? ['racehorse', 'rotating_light'] : ['racehorse'],
  };
}

export async function envoyer(message, sujet, { fetchImpl = fetch, delais = [3000, 10000, 20000] } = {}) {
  const corps = JSON.stringify(corpsNtfy(message, sujet));
  // ntfy.sh limite par adresse, et celles des hébergeurs sont partagées : un 429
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
