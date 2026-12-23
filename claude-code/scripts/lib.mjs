// Comum aos scripts do plugin Ping. Nunca derruba o Claude: erro de rede é engolido.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const DEFAULT_API = 'https://frag-api.greenwater-019b4590.chilecentral.azurecontainerapps.io';
const home = () => process.env.FRAGOS_HOME ?? homedir();
export const configPath = () => join(home(), '.fragos', 'ping.json');
export const claudeSettingsPath = () => join(home(), '.claude', 'settings.json');

/** JSON do arquivo (aceita BOM). Arquivo inexistente: `fallback`. Outro erro: lança, para nunca sobrescrever o que não deu para ler. */
export function readJsonStrict(path, fallback) {
  let text;
  try {
    text = readFileSync(path, 'utf8');
  } catch (e) {
    if (e.code === 'ENOENT') return fallback;
    throw e;
  }
  return JSON.parse(text.replace(/^\ufeff/, ''));
}

/** Para arquivos nossos: qualquer erro vira `fallback`. */
export function readJson(path, fallback) {
  try {
    return readJsonStrict(path, fallback);
  } catch {
    return fallback;
  }
}

/** Grava inteiro de uma vez (arquivo temporário + rename): leitura concorrente nunca vê arquivo pela metade. */
export function writeJson(path, value, mode) {
  mkdirSync(join(path, '..'), { recursive: true });
  const tmp = `${path}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n', mode ? { mode } : undefined);
  renameSync(tmp, path);
}

export const readConfig = () => readJson(configPath(), {});
export const saveConfig = (c) => writeJson(configPath(), c, 0o600);
export const pingDir = () => join(home(), '.fragos', 'ping');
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
    return;
  }
  // PG-61: a API diz se o app quer o trecho; sem isso, o trecho não sai daqui.
  if (res?.ok) {
    const body = await res.json().catch(() => null);
    if (typeof body?.showPreview === 'boolean' && body.showPreview !== c.showPreview) saveConfig({ ...readConfig(), showPreview: body.showPreview });
  }
  return res;
}

export async function readStdin() {
  let s = '';
  for await (const chunk of process.stdin) s += chunk;
  return s;
}
