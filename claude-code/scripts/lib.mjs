// Comum aos scripts do plugin Ping. Nunca derruba o Claude: erro de rede é engolido.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const DEFAULT_API = 'https://frag-api.greenwater-019b4590.chilecentral.azurecontainerapps.io';
const home = () => process.env.FRAGOS_HOME ?? homedir();
export const configPath = () => join(home(), '.fragos', 'ping.json');
export const claudeSettingsPath = () => join(home(), '.claude', 'settings.json');

export function readJson(path, fallback) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return fallback;
  }
}

export function writeJson(path, value) {
  mkdirSync(join(path, '..'), { recursive: true });
  writeFileSync(path, JSON.stringify(value, null, 2) + '\n');
}

export const readConfig = () => readJson(configPath(), {});
export const saveConfig = (c) => writeJson(configPath(), c);
export const apiUrl = (c) => process.env.FRAGOS_API ?? c.apiUrl ?? DEFAULT_API;

/** POST com tempo máximo de 3 s; devolve a resposta ou null. */
export async function post(url, body, token) {
  try {
    return await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    return null;
  }
}

/** Manda um evento da conexão do Claude Code; se a conexão foi desfeita no app (401), esquece o token. */
export async function sendEvent(event) {
  const c = readConfig();
  const token = c.connections?.claude_code?.token;
  if (!token) return;
  const res = await post(`${apiUrl(c)}/ping/events`, event, token);
  if (res?.status === 401) {
    delete c.connections.claude_code;
    saveConfig(c);
  }
}

export async function readStdin() {
  let s = '';
  for await (const chunk of process.stdin) s += chunk;
  return s;
}
