// Moderate leaderboards: see who is on a board (with player ids) and ban or unban a player.
// A banned player's scores and name disappear from every board straight away.
//
//   npm run scores -- css blitz            this week's CSS Blitz board
//   npm run scores -- css boss --all       all time
//   npm run scores -- css daily            today's Daily Gauntlet (--week for the week total)
//   npm run scores -- --ban <player id>    hide a player everywhere (offensive name, impossible scores)
//   npm run scores -- --unban <player id>
//   add --local to use the local dev Worker
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

const saved = path.join(homedir(), '.config/ilm-safar/admin.env');
if (existsSync(saved)) {
  for (const line of readFileSync(saved, 'utf8').split('\n')) {
    const m = line.match(/^(\w+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}
const args = process.argv.slice(2);
const LOCAL = args.includes('--local');
const API = (LOCAL ? 'http://localhost:8799' : process.env.ILM_API_URL ?? 'https://ilm-safar-api.mateen47.workers.dev').replace(/\/+$/, '');
const TOKEN = LOCAL ? 'dev-admin' : process.env.ILM_ADMIN_TOKEN ?? '';
const auth = { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' };

interface Row { player: string; name: string; banned: number; score: number; correct: number; created: string }

async function main() {
  for (const flag of ['--ban', '--unban']) {
    const i = args.indexOf(flag);
    if (i < 0) continue;
    const player = args[i + 1] ?? '';
    const res = await fetch(`${API}/v1/admin/ban`, { method: 'POST', headers: auth, body: JSON.stringify({ player, banned: flag === '--ban' }) });
    return console.log(`${flag.slice(2)} ${player}: ${res.ok ? 'ok' : res.status}`);
  }
  const [exam, kind] = args.filter((a) => !a.startsWith('--'));
  if (!exam || !kind) return console.log('Usage: npm run scores -- <exam> <daily|blitz|survival|fof|boss> [--all]');
  const period = args.includes('--all') ? 'all' : kind === 'daily' && !args.includes('--week') ? 'day' : 'week';
  const res = await fetch(`${API}/v1/admin/scores?${new URLSearchParams({ exam, kind, period })}`, { headers: auth });
  if (!res.ok) throw new Error(`API ${res.status}: check ILM_API_URL and ILM_ADMIN_TOKEN`);
  const rows = (await res.json()) as Row[];
  if (!rows.length) return console.log('No scores on this board yet.');
  rows.forEach((r, i) => console.log(
    `${String(i + 1).padStart(3)}. ${String(r.score).padStart(6)}  ${String(r.correct).padStart(3)}✓  ${r.name.padEnd(16)} ${r.player}${r.banned ? '  [banned]' : ''}`));
}

main().catch((e) => { console.error(e.message ?? e); process.exit(1); });
