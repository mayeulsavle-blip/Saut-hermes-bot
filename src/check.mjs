// Un passage : lire la billetterie, décider, prévenir, retenir.
//   node src/check.mjs                 (GitHub Actions)
//   node src/check.mjs --dry-run       n'envoie rien, ne retient rien
//   node src/check.mjs --fixture f.json  fait comme si l'API répondait f.json
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { consulter, lire } from './availability.mjs';
import { decider, enPause, ETAT_INITIAL } from './decide.mjs';
import { notifier } from './notify.mjs';

const racine = new URL('..', import.meta.url);

export async function lireJson(url, defaut) {
  try {
    return JSON.parse(await readFile(url, 'utf8'));
  } catch (e) {
    if (defaut !== undefined && e.code === 'ENOENT') return defaut;
    throw e;
  }
}

export async function passage({ dryRun = false, fixture = null, fichierEtat = new URL('state.json', racine) } = {}) {
  const config = await lireJson(new URL('config.json', racine));
  const precedent = await lireJson(fichierEtat, ETAT_INITIAL);
  const maintenant = Date.now();

  if (!fixture && enPause(precedent, maintenant)) {
    console.log('En pause après un refus du site, rien demandé.');
    return { releve: { etat: 'pause' }, messages: [] };
  }
  const releve = fixture ? lire(await lireJson(fixture)) : await consulter(config.widget);
  const { etat, messages } = decider(precedent, releve, maintenant, config);

  const quoi = releve.etat === 'complet' ? 'complet' : releve.etat === 'ouvert' ? `OUVERT (${releve.slug})` : `${releve.etat} (${releve.detail})`;
  console.log(`${new Date(maintenant).toISOString()}  billetterie : ${quoi}`);

  for (const m of messages) {
    console.log(`  → ${dryRun ? '(non envoyé) ' : ''}${m.titre}`);
    if (dryRun) continue;
    try {
      await notifier(m);
    } catch (e) {
      // Une alerte qui n'est pas partie ne doit pas être retenue comme
      // envoyée : on s'arrête sans rien écrire, le prochain passage la refait.
      if (m.priorite === 'urgent') throw e;
      console.log(`    pas partie (${e.message}), tant pis pour celle-ci`);
    }
  }
  if (!dryRun) await writeFile(fichierEtat, JSON.stringify(etat, null, 2) + '\n');
  return { releve, messages };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const args = process.argv.slice(2);
  const i = args.indexOf('--fixture');
  await passage({
    dryRun: args.includes('--dry-run'),
    fixture: i >= 0 ? pathToFileURL(args[i + 1]) : null,
  });
}
