// La décision, sans réseau ni horloge : (état précédent, relevé, heure) →
// (nouvel état, messages à envoyer).

const MIN = 60 * 1000;

export const ETAT_INITIAL = {
  etat: null, // dernier état connu de la billetterie : 'complet' | 'ouvert'
  slug: null,
  derniereAlerte: 0,
  echecs: 0,
  bloqueJusqua: 0,
  dernierSigneDeVie: 0,
};

/** Faut-il sauter ce passage (après un refus du site) ? */
export function enPause(etat, maintenant) {
  return maintenant < (etat.bloqueJusqua || 0);
}

export function decider(precedent, releve, maintenant, config) {
  const e = { ...ETAT_INITIAL, ...precedent };
  const messages = [];
  const lien = config.billetterie;

  if (releve.etat === 'bloque') {
    e.bloqueJusqua = maintenant + config.pauseSiBloqueMinutes * MIN;
    messages.push({
      titre: 'Saut Hermès : le bot est refusé',
      texte: `La billetterie refuse le bot (${releve.detail}). Pause de ${config.pauseSiBloqueMinutes} min. Regarde toi-même de temps en temps.`,
      priorite: 'default',
      lien,
    });
    return { etat: e, messages };
  }

  if (releve.etat === 'erreur') {
    e.echecs += 1;
    if (e.echecs === 3) {
      messages.push({
        titre: 'Saut Hermès : le bot ne voit plus la billetterie',
        texte: `3 échecs de suite (${releve.detail}). Il continue d'essayer.`,
        priorite: 'default',
        lien,
      });
    }
    return { etat: e, messages };
  }

  const revenu = e.echecs >= 3;
  e.echecs = 0;

  if (releve.etat === 'ouvert') {
    const nouveau = e.etat !== 'ouvert' || e.slug !== releve.slug;
    const rappel = maintenant - e.derniereAlerte >= config.rappelMinutes * MIN;
    if (nouveau || rappel) {
      messages.push({
        titre: releve.dimanche
          ? 'Saut Hermès : ça rouvre, DIMANCHE est affiché !'
          : 'Saut Hermès : la billetterie a rouvert !',
        texte:
          `Elle n'affiche plus « complet »${releve.titre ? ` (« ${releve.titre} »)` : ''}. ` +
          (releve.dimanche
            ? `Le dimanche y figure. Vas-y tout de suite : ${config.places} places.`
            : `Je ne vois pas le mot « dimanche » : va vérifier tout de suite (${config.places} places, ${config.seance}).`),
        priorite: 'urgent',
        lien,
      });
      e.derniereAlerte = maintenant;
    }
  } else {
    if (e.etat === 'ouvert') {
      messages.push({
        titre: 'Saut Hermès : de nouveau complet',
        texte: 'Les places remises en vente sont parties. Le bot continue de surveiller.',
        priorite: 'low',
        lien,
      });
    } else if (revenu) {
      messages.push({
        titre: 'Saut Hermès : le bot revoit la billetterie',
        texte: 'Toujours complet. La surveillance a repris.',
        priorite: 'low',
        lien,
      });
    }
  }
  e.etat = releve.etat;
  e.slug = releve.slug;

  // Un signe de vie par jour, pour savoir que ça tourne. Le tout premier
  // sonne normalement : c'est lui qui montre que l'installation marche.
  if (messages.length === 0 && maintenant - e.dernierSigneDeVie >= 24 * 60 * MIN) {
    const premier = !e.dernierSigneDeVie;
    messages.push({
      titre: premier ? 'Saut Hermès : le bot est en route' : 'Saut Hermès : le bot surveille',
      texte: premier
        ? `La billetterie est ${releve.etat === 'ouvert' ? 'OUVERTE' : 'complète'}. Tu seras prévenu ici dès qu'elle change.`
        : 'Toujours complet. Prochain signe de vie demain.',
      priorite: premier ? 'default' : 'min',
      lien,
    });
  }
  if (messages.length > 0) e.dernierSigneDeVie = maintenant;
  return { etat: e, messages };
}
