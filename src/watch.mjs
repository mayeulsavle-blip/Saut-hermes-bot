// Sur ton ordinateur : surveille en continu et, dès que la billetterie
// rouvre, ouvre la page dans ton navigateur habituel (celui où tu es déjà
// connecté) en plus de la notification.
//   NTFY_TOPIC=... node src/watch.mjs
import { spawn } from 'node:child_process';
import { passage, lireJson } from './check.mjs';

const config = await lireJson(new URL('../config.json', import.meta.url));
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

function ouvrirNavigateur(url) {
  const [cmd, args] =
    process.platform === 'darwin' ? ['open', [url]]
    : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]]
    : ['xdg-open', [url]];
  spawn(cmd, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
}

console.log(`Surveillance toutes les ${config.intervalleLocalSecondes} s. Ctrl+C pour arrêter.`);
for (;;) {
  try {
    const { messages } = await passage({ dryRun: process.argv.includes('--dry-run') });
    if (messages.some((m) => m.priorite === 'urgent')) {
      process.stdout.write('\x07');
      ouvrirNavigateur(config.billetterie);
    }
  } catch (e) {
    console.error('  passage raté :', e.message);
  }
  // Jamais plus vite qu'une fois par minute, avec un peu d'aléa.
  const s = Math.max(60, config.intervalleLocalSecondes);
  await pause((s + Math.random() * 15) * 1000);
}
