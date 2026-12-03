// Un passage du bot, sur Supabase. Appelé toutes les 2 minutes par pg_cron
// (voir ../../install.sql). La logique est celle du dépôt, sans copie
// réécrite : availability.mjs, decide.mjs, ntfy.mjs (seul corpsNtfy sert) et
// config.json sont les fichiers de src/ et de la racine, déposés à côté de
// celui-ci au déploiement.
//
// Ce qu'il retient d'un passage à l'autre, le sujet ntfy et la clé d'appel
// sont dans la ligne unique de public.saut_hermes_etat.
//
// Les notifications ne partent pas d'ici : ntfy.sh limite par adresse et
// refuse (429) celles, partagées, des fonctions Supabase. La fonction les
// dépose dans public.saut_hermes_envois, et c'est la base qui les envoie et
// les renvoie tant que ntfy n'a pas dit oui (voir install.sql).
import { consulter } from "./availability.mjs";
import { decider, enPause, ETAT_INITIAL } from "./decide.mjs";
import { corpsNtfy } from "./ntfy.mjs";
import config from "./config.json" with { type: "json" };

const REST = `${Deno.env.get("SUPABASE_URL")}/rest/v1`;
const TABLE = `${REST}/saut_hermes_etat?id=eq.1`;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const enTetes = { apikey: SERVICE, authorization: `Bearer ${SERVICE}`, "content-type": "application/json" };

const json = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { "content-type": "application/json" } });

Deno.serve(async (req: Request) => {
  const rep = await fetch(`${TABLE}&select=etat,sujet,cle`, { headers: enTetes });
  if (!rep.ok) return json({ erreur: `table illisible (HTTP ${rep.status})` }, 500);
  const [ligne] = await rep.json();
  // La fonction a une adresse publique : sans la clé, elle ne fait rien.
  if (!ligne || !ligne.cle || req.headers.get("x-cle") !== ligne.cle) return json({ erreur: "clé" }, 401);

  const precedent = { ...ETAT_INITIAL, ...ligne.etat };
  const maintenant = Date.now();
  if (enPause(precedent, maintenant)) return json({ billetterie: "pause" });

  const releve = await consulter(config.widget);
  const { etat, messages } = decider(precedent, releve, maintenant, config);

  if (messages.length > 0) {
    const depot = await fetch(`${REST}/saut_hermes_envois`, {
      method: "POST",
      headers: enTetes,
      body: JSON.stringify(messages.map((m) => ({ corps: corpsNtfy(m, ligne.sujet), urgent: m.priorite === "urgent" }))),
    });
    // Rien n'est retenu si le dépôt échoue : le prochain passage refait tout.
    if (!depot.ok) return json({ billetterie: releve.etat, erreur: `envoi non déposé (HTTP ${depot.status})` }, 502);
  }

  const ecrit = await fetch(TABLE, {
    method: "PATCH",
    headers: enTetes,
    // À une réouverture, on garde l'étape reçue : c'est la seule façon
    // d'apprendre à quoi ressemblent les séances remises en vente.
    body: JSON.stringify({
      etat,
      maj: new Date(maintenant).toISOString(),
      ...(releve.brut ? { ouverture: { vue: new Date(maintenant).toISOString(), etape: releve.brut } } : {}),
    }),
  });
  if (!ecrit.ok) return json({ erreur: `état non écrit (HTTP ${ecrit.status})` }, 500);
  return json({ billetterie: releve.etat, detail: releve.detail ?? releve.slug, dimanche: releve.dimanche, deposes: messages.map((m) => m.titre) });
});
