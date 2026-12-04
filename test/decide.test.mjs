import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { lire, consulter } from '../src/availability.mjs';
import { decider, enPause, ETAT_INITIAL } from '../src/decide.mjs';

const config = { billetterie: 'https://exemple/', seance: 'dimanche 21 mars', places: 2, rappelMinutes: 10, pauseSiBloqueMinutes: 60 };
const MIN = 60000;
const T0 = 1_800_000_000_000;
const donnees = async (nom) => JSON.parse(await readFile(new URL(`data/${nom}`, import.meta.url), 'utf8'));
const complet = { etat: 'complet', slug: 'x-soldout', titre: '' };
const ouvert = { etat: 'ouvert', slug: 'tickets', titre: 'Choisissez vos billets' };
const titres = (r) => r.messages.map((m) => m.titre);

test('la réponse relevée sur le site le 2 décembre 2026 se lit « complet »', async () => {
  assert.deepEqual(lire(await donnees('complet.json')), { etat: 'complet', slug: 'x-soldout', titre: 'La billetterie est désormais complète.' });
});

test('toute autre étape que x-soldout se lit « ouvert »', async () => {
  const r = lire(await donnees('ouvert.json'));
  assert.equal(r.etat, 'ouvert');
  assert.equal(r.dimanche, false);
  assert.equal(r.brut.slug, 'tickets');
  assert.equal(r.brut.token, undefined, 'le jeton ne se garde pas');
});

test('une réponse sans first_step est une erreur, pas « complet »', () => {
  assert.throws(() => lire({}));
});

test('refus, panne et réseau coupé sont des états, pas des exceptions', async () => {
  const rep = (status, corps = {}) => async () => ({ status, ok: status < 400, json: async () => corps });
  assert.equal((await consulter('w', { fetchImpl: rep(403) })).etat, 'bloque');
  assert.equal((await consulter('w', { fetchImpl: rep(429) })).etat, 'bloque');
  assert.equal((await consulter('w', { fetchImpl: rep(500) })).etat, 'erreur');
  assert.equal((await consulter('w', { fetchImpl: rep(200, {}) })).etat, 'erreur');
  assert.equal((await consulter('w', { fetchImpl: async () => { throw new Error('coupé'); } })).etat, 'erreur');
});

test('premier passage complet : « en route » une fois, pas d\'alerte', () => {
  const r = decider(ETAT_INITIAL, complet, T0, config);
  assert.deepEqual(titres(r), ['Saut Hermès : le bot est en route']);
  assert.deepEqual(r.messages.map((m) => m.priorite), ['default']);
  assert.deepEqual(decider(r.etat, complet, T0 + 5 * MIN, config).messages, []);
});

test('complet → ouvert : alerte urgente une fois, rappel après 10 minutes', () => {
  let r = decider({ ...ETAT_INITIAL, etat: 'complet', dernierSigneDeVie: T0 }, ouvert, T0, config);
  assert.equal(r.messages[0].priorite, 'urgent');
  assert.match(r.messages[0].texte, /2 places, dimanche 21 mars/);
  assert.match(r.messages[0].texte, /Je ne vois pas le mot « dimanche »/);
  const apres5 = decider(r.etat, ouvert, T0 + 5 * MIN, config);
  assert.deepEqual(apres5.messages, []);
  const apres10 = decider(apres5.etat, ouvert, T0 + 10 * MIN, config);
  assert.equal(apres10.messages[0].priorite, 'urgent');
});

test('ouvert → complet : on le dit, sans urgence', () => {
  const r = decider({ ...ETAT_INITIAL, etat: 'ouvert', slug: 'tickets', derniereAlerte: T0 }, complet, T0 + MIN, config);
  assert.deepEqual(titres(r), ['Saut Hermès : de nouveau complet']);
});

test('trois échecs de suite préviennent une fois ; le retour aussi', () => {
  const err = { etat: 'erreur', detail: 'HTTP 500' };
  let e = { ...ETAT_INITIAL, etat: 'complet', dernierSigneDeVie: T0 };
  const envoyes = [];
  for (let i = 0; i < 5; i++) {
    const r = decider(e, err, T0 + i * MIN, config);
    e = r.etat;
    envoyes.push(r.messages.length);
  }
  assert.deepEqual(envoyes, [0, 0, 1, 0, 0]);
  assert.equal(e.etat, 'complet', 'une panne n\'efface pas le dernier état connu');
  assert.deepEqual(titres(decider(e, complet, T0 + 6 * MIN, config)), ['Saut Hermès : le bot revoit la billetterie']);
});

test('une ouverture pendant une panne alerte quand même', () => {
  const e = { ...ETAT_INITIAL, etat: 'complet', echecs: 2, dernierSigneDeVie: T0 };
  assert.equal(decider(e, ouvert, T0, config).messages[0].priorite, 'urgent');
});

test('refusé par le site : on prévient et on se tait une heure', () => {
  const r = decider({ ...ETAT_INITIAL, etat: 'complet' }, { etat: 'bloque', detail: 'HTTP 403' }, T0, config);
  assert.equal(r.messages.length, 1);
  assert.ok(enPause(r.etat, T0 + 59 * MIN));
  assert.ok(!enPause(r.etat, T0 + 61 * MIN));
});

test('sans réglage, un signe de vie par 24 heures', () => {
  const e = { ...ETAT_INITIAL, etat: 'complet', dernierSigneDeVie: T0 };
  assert.deepEqual(decider(e, complet, T0 + 23 * 60 * MIN, config).messages, []);
  assert.equal(decider(e, complet, T0 + 24 * 60 * MIN + 1, config).messages.length, 1);
});

test('deux signes de vie par jour, à 9 h et 19 h heure de Paris', () => {
  const c = { ...config, signesDeVie: ['09:00', '19:00'], fuseau: 'Europe/Paris' };
  const paris = (h, m = 0, jour = 10) => Date.UTC(2026, 11, jour, h - 1, m); // décembre : UTC+1
  let e = { ...ETAT_INITIAL, etat: 'complet', dernierSigneDeVie: paris(7, 30) };
  const envois = [];
  for (let t = paris(7, 32); t <= paris(8, 0, 11); t += 2 * MIN) {
    const r = decider(e, complet, t, c);
    e = r.etat;
    if (r.messages.length) envois.push(new Date(t).toISOString().slice(8, 16));
  }
  assert.deepEqual(envois, ['10T08:00', '10T18:00'], '9 h et 19 h à Paris, une fois chacun');
  // Le bot était en panne à 9 h : le signe part au premier passage réussi après.
  e = { ...ETAT_INITIAL, etat: 'complet', dernierSigneDeVie: paris(19, 0, 9) };
  assert.equal(decider(e, complet, paris(9, 40), c).messages.length, 1);
  // Une alerte à 18 h 50 vaut des nouvelles : pas de signe de vie à 19 h…
  e = { ...ETAT_INITIAL, etat: 'complet', dernierSigneDeVie: paris(9, 0) };
  assert.equal(decider(e, complet, paris(18, 58), c).messages.length, 0);
  e = decider({ ...e, etat: 'ouvert', slug: 'tickets' }, complet, paris(18, 58), c).etat;
  // …mais celui d'après, oui.
  assert.equal(decider(e, complet, paris(19, 2), c).messages.length, 1);
});

test('l\'heure d\'été est suivie (19 h à Paris = 17 h UTC en juillet)', async () => {
  const { dernierRendezVous } = await import('../src/decide.mjs');
  const c = { signesDeVie: ['09:00', '19:00'], fuseau: 'Europe/Paris' };
  const t = Date.UTC(2027, 6, 1, 17, 30);
  assert.equal(dernierRendezVous(t, c), Date.UTC(2027, 6, 1, 17, 0));
});

test('ntfy : un 429 passager est réessayé, un refus net ne l\'est pas', async () => {
  const { notifier } = await import('../src/notify.mjs');
  const m = { titre: 't', texte: 'x', priorite: 'urgent', lien: 'https://exemple/' };
  const suite = (codes) => { let i = 0; const f = async () => ({ ok: codes[i] < 400, status: codes[i++] }); f.appels = () => i; return f; };
  let f = suite([429, 500, 200]);
  await notifier(m, { sujet: 's', fetchImpl: f, delais: [1, 1, 1] });
  assert.equal(f.appels(), 3);
  f = suite([429, 429, 429, 429]);
  await assert.rejects(notifier(m, { sujet: 's', fetchImpl: f, delais: [1, 1, 1] }), /429/);
  f = suite([400, 200]);
  await assert.rejects(notifier(m, { sujet: 's', fetchImpl: f, delais: [1] }), /400/);
  assert.equal(f.appels(), 1);
  await assert.rejects(notifier(m, { sujet: '', fetchImpl: f }), /NTFY_TOPIC/);
});

test('le corps ntfy : priorité en chiffre, lien, et pas d\'envoi sans sujet', async () => {
  const { corpsNtfy } = await import('../src/ntfy.mjs');
  const c = corpsNtfy({ titre: 't', texte: 'x', priorite: 'urgent', lien: 'https://exemple/' }, 's');
  assert.deepEqual([c.topic, c.title, c.message, c.priority, c.click], ['s', 't', 'x', 5, 'https://exemple/']);
  assert.equal(corpsNtfy({ titre: 't', texte: 'x', priorite: 'min' }, 's').priority, 1);
  assert.throws(() => corpsNtfy({ titre: 't', texte: 'x' }, ''), /NTFY_TOPIC/);
});

test("le dimanche est repéré où qu'il soit dans l'étape, et dit dans l'alerte", () => {
  const etape = (data) => ({ first_step: { slug: 'tickets', token: 'x', data } });
  assert.equal(lire(etape({ title: 'Billets', sessions: [{ name: 'Samedi journée' }, { name: 'Dimanche' }] })).dimanche, true);
  assert.equal(lire(etape({ items: [{ label: 'Sunday 21 March' }] })).dimanche, true);
  assert.equal(lire(etape({ items: [{ date: '21/03/2027' }] })).dimanche, true);
  assert.equal(lire(etape({ sessions: [{ name: 'Samedi nocturne' }] })).dimanche, false);
  const r = decider({ ...ETAT_INITIAL, etat: 'complet', dernierSigneDeVie: T0 }, { ...ouvert, dimanche: true }, T0, config);
  assert.equal(r.messages[0].priorite, 'urgent');
  assert.match(r.messages[0].titre, /DIMANCHE/);
});

test("un seul signe de vie par rendez-vous, même si le passage suivant tombe plus tard dans sa minute", () => {
  const config = { billetterie: 'x', places: 2, seance: 's', rappelMinutes: 10, pauseSiBloqueMinutes: 60, signesDeVie: ['09:00', '19:00'], fuseau: 'Europe/Paris' };
  const complet = { etat: 'complet', slug: 'x-soldout', titre: '' };
  const t = Date.UTC(2026, 11, 4, 8, 0, 0, 300); // 9 h 00 à Paris
  const avant = { ...ETAT_INITIAL, etat: 'complet', slug: 'x-soldout', dernierSigneDeVie: t - 3600e3 };
  const un = decider(avant, complet, t, config);
  assert.equal(un.messages.length, 1);
  const deux = decider(un.etat, complet, t + 60e3 + 400, config);
  assert.equal(deux.messages.length, 0);
});
