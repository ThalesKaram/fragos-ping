// /ping:conectar <código>: troca o código do app por um token e liga a barra de status do Ping.
import { hostname } from 'node:os';
import { fileURLToPath } from 'node:url';
import { apiUrl, claudeSettingsPath, post, readConfig, readJson, saveConfig, writeJson } from './lib.mjs';

const code = (process.argv[2] ?? '').trim().toUpperCase();
if (!/^[A-Z0-9]{6}$/.test(code)) {
  console.log('ERRO: o código tem 6 letras/números, como aparece no app Ping.');
  process.exit(0);
}

const c = readConfig();
const res = await post(`${apiUrl(c)}/ping/connect`, { code, agent: 'claude_code', machine: hostname().slice(0, 80) });
if (!res) {
  console.log('ERRO: sem resposta do servidor do FragOS. Confira a internet e tente de novo.');
  process.exit(0);
}
if (res.status === 400) {
  console.log('CODIGO_INVALIDO: código vencido, já usado ou digitado errado. Gere outro no app.');
  process.exit(0);
}
if (!res.ok) {
  console.log(`ERRO: o servidor respondeu ${res.status}.`);
  process.exit(0);
}
const { token } = await res.json();
c.connections = { ...c.connections, claude_code: { token } };

// Barra de status do Ping no lugar da atual, que continua aparecendo (PG-03).
const settingsPath = claudeSettingsPath();
const settings = readJson(settingsPath, {});
const ours = `node "${fileURLToPath(new URL('./statusline.mjs', import.meta.url)).replaceAll('\\', '/')}"`;
const current = settings.statusLine?.command;
if (current && !current.includes('statusline.mjs')) c.prevStatusLine = current;
settings.statusLine = { type: 'command', command: ours };
writeJson(settingsPath, settings);
saveConfig(c);
console.log('OK: computador conectado ao Ping.' + (c.prevStatusLine ? ' A barra de status anterior continua aparecendo.' : ''));
