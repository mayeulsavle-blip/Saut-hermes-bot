// Tout ce que le bot sait du site est ici.
//
// La billetterie (billetterie2027.sauthermes.com) intègre un widget Weezevent.
// Ce widget lit son état en un seul appel public, sans compte ni cookie :
//   GET https://api.weezevent.com/ticket/widgets/<clé>?locale=fr-fr
// Tant que tout est vendu, `first_step.slug` vaut "x-soldout" et le widget
// n'affiche que « La billetterie est désormais complète. ». Toute autre
// valeur veut dire que le widget montre autre chose : des billets, ou une
// file d'attente.

export const SLUG_COMPLET = 'x-soldout';

export function urlApi(widget) {
  return `https://api.weezevent.com/ticket/widgets/${widget}?locale=fr-fr`;
}

/** Réponse de l'API → { etat: 'complet' | 'ouvert', slug, titre }. */
export function lire(json) {
  const etape = json && json.first_step;
  if (!etape || typeof etape.slug !== 'string') {
    throw new Error('réponse inattendue : pas de first_step.slug');
  }
  const titre = (etape.data && etape.data.title) || '';
  return { etat: etape.slug === SLUG_COMPLET ? 'complet' : 'ouvert', slug: etape.slug, titre };
}

/**
 * Un appel à la billetterie.
 * → { etat: 'complet' | 'ouvert' | 'bloque' | 'erreur', slug?, titre?, detail? }
 * Ne lève jamais : un échec est un état comme un autre.
 */
export async function consulter(widget, { fetchImpl = fetch } = {}) {
  let rep;
  try {
    rep = await fetchImpl(urlApi(widget), {
      headers: { accept: 'application/json', 'accept-language': 'fr-FR,fr;q=0.9' },
      signal: AbortSignal.timeout(20000),
    });
  } catch (e) {
    return { etat: 'erreur', detail: String(e.cause?.code || e.message) };
  }
  // Refusé ou trop de requêtes : on ne contourne pas, on se tait un moment.
  if (rep.status === 401 || rep.status === 403 || rep.status === 429) {
    return { etat: 'bloque', detail: `HTTP ${rep.status}` };
  }
  if (!rep.ok) return { etat: 'erreur', detail: `HTTP ${rep.status}` };
  try {
    return lire(await rep.json());
  } catch (e) {
    return { etat: 'erreur', detail: e.message };
  }
}
