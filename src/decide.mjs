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

/**
 * L'instant du dernier rendez-vous « signe de vie » déjà passé : les heures
 * de `config.signesDeVie` ("09:00", "19:00"), lues dans `config.fuseau`.
 * Sans réglage, un par 24 heures.
 */
export function dernierRendezVous(maintenant, config) {
  const heures = config.signesDeVie;
  if (!heures || heures.length === 0) return maintenant - 24 * 60 * MIN;
  const [h, m] = new Intl.DateTimeFormat('en-GB', {
    timeZone: config.fuseau || 'Europe/Paris', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(new Date(maintenant)).split(':').map(Number);
  const ici = h * 60 + m;
  const ecarts = heures.map((t) => {
    const [hh, mm] = t.split(':').map(Number);
    return (ici - (hh * 60 + mm) + 1440) % 1440;
  });
  // À la minute près : sinon le passage suivant, quelques millisecondes plus
  // tard dans sa minute, croit le rendez-vous postérieur au signe déjà envoyé.
  return Math.floor(maintenant / MIN) * MIN - Math.min(...ecarts) * MIN;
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

  // Des signes de vie à heures fixes, pour savoir que ça tourne : le premier
  // passage réussi après chaque rendez-vous en envoie un, sauf si le bot a
  // déjà donné des nouvelles depuis. Le tout premier dit que c'est installé.
  if (messages.length === 0 && e.dernierSigneDeVie < dernierRendezVous(maintenant, config)) {
    const premier = !e.dernierSigneDeVie;
    const ouvert = releve.etat === 'ouvert';
    messages.push({
      titre: premier ? 'Saut Hermès : le bot est en route' : 'Saut Hermès : le bot surveille',
      texte: premier
        ? `La billetterie est ${ouvert ? 'OUVERTE' : 'complète'}. Tu seras prévenu ici dès qu'elle change.`
        : ouvert ? 'La billetterie est toujours OUVERTE.' : 'Toujours complet. Je continue de surveiller.',
      priorite: 'default',
      lien,
    });
  }
  if (messages.length > 0) e.dernierSigneDeVie = maintenant;
  return { etat: e, messages };
}
