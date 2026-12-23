// Barra de status: repassa a barra anterior (PG-03) e manda o uso do limite (PG-11) quando muda ou a cada 5 min.
import { spawnSync } from 'node:child_process';
import { readConfig, readStdin, saveConfig, sendEvent } from './lib.mjs';

const FIVE_MIN = 5 * 60_000;

/** `resets_at` em segundos, milissegundos ou ISO: sempre epoch em segundos. */
export function toEpochS(v) {
  const n = typeof v === 'number' ? v : Number.isFinite(Number(v)) ? Number(v) : Date.parse(v) / 1000;
  return Math.round(n > 1e12 ? n / 1000 : n) || 0;
}
const raw = await readStdin();
const c = readConfig();

if (c.prevStatusLine) {
  const r = spawnSync(c.prevStatusLine, { input: raw, shell: true, encoding: 'utf8', timeout: 2000 });
  if (r.stdout) process.stdout.write(r.stdout);
}

try {
  const limits = JSON.parse(raw || '{}').rate_limits;
  const win = (w) =>
    w && typeof w.used_percentage === 'number' ? { pct: w.used_percentage, resetsAt: toEpochS(w.resets_at) } : undefined;
  const fiveHour = win(limits?.five_hour);
  const sevenDay = win(limits?.seven_day);
  if ((fiveHour || sevenDay) && c.connections?.claude_code) {
    const last = c.lastUsage ?? {};
    const p5 = Math.floor(fiveHour?.pct ?? -1);
    const p7 = Math.floor(sevenDay?.pct ?? -1);
    if (p5 !== last.p5 || p7 !== last.p7 || Date.now() - (last.sentAt ?? 0) >= FIVE_MIN) {
      c.lastUsage = { p5, p7, sentAt: Date.now() };
      saveConfig(c);
      await sendEvent({ type: 'usage', fiveHour, sevenDay });
    }
  }
} catch {}
process.exit(0);
