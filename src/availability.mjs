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

// La séance qu'on attend : le dimanche 21 mars. Tant que tout est complet la
// billetterie ne montre aucune séance, donc on ne sait pas encore sous
// quelle forme elles apparaîtront à la réouverture. On cherche le mot dans
// tout ce que l'étape affiche, pour le dire dans l'alerte ; on ne s'en sert
// pas pour taire une alerte, faute d'avoir vu une vraie réouverture.
const DIMANCHE = /dimanche|sunday|21\s*(mars|march)|21[/.-]0?3/i;

/** Tous les textes d'un objet, à plat. */
function textes(valeur, vus = []) {
  if (typeof valeur === 'string') vus.push(valeur);
  else if (valeur && typeof valeur === 'object') {
    for (const [cle, v] of Object.entries(valeur)) if (cle !== 'token') textes(v, vus);
  }
  return vus;
}

/**
 * Réponse de l'API → { etat: 'complet' | 'ouvert', slug, titre } et, quand
 * c'est ouvert, `dimanche` (le mot y figure-t-il ?) et `brut` (l'étape telle
 * que reçue, sans son jeton, pour apprendre la forme d'une réouverture).
 */
export function lire(json) {
  const etape = json && json.first_step;
  if (!etape || typeof etape.slug !== 'string') {
    throw new Error('réponse inattendue : pas de first_step.slug');
  }
  const titre = (etape.data && etape.data.title) || '';
  if (etape.slug === SLUG_COMPLET) return { etat: 'complet', slug: etape.slug, titre };
  const { token: _jeton, ...brut } = etape;
  return { etat: 'ouvert', slug: etape.slug, titre, dimanche: textes(etape.data).some((t) => DIMANCHE.test(t)), brut };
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
