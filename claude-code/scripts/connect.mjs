// /ping:conectar <código>: troca o código do app por um token e liga a barra de status do Ping.
import { copyFileSync, mkdirSync } from 'node:fs';
import { hostname } from 'node:os';
import { join } from 'node:path';
import { apiUrl, claudeSettingsPath, pingDir, post, readConfig, readJsonStrict, saveConfig, writeJson } from './lib.mjs';

// Antes de tudo: se o settings.json do Claude não der para ler, não mexe em nada.
let settings;
try {
  settings = readJsonStrict(claudeSettingsPath(), {});
} catch {
  console.log(`ERRO: não consegui ler ${claudeSettingsPath()} (JSON inválido?). Nada foi alterado. Corrija o arquivo e tente de novo.`);
  process.exit(0);
}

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
// Cópia em ~/.fragos/ping: o caminho do plugin muda a cada versão.
const dir = pingDir();
mkdirSync(dir, { recursive: true });
for (const f of ['statusline.mjs', 'lib.mjs']) copyFileSync(new URL(`./${f}`, import.meta.url), join(dir, f));
const ours = `node "${join(dir, 'statusline.mjs').replaceAll('\\', '/')}"`;
const current = settings.statusLine?.command;
if (current && !current.includes('statusline.mjs')) c.prevStatusLine = current;
settings.statusLine = { type: 'command', command: ours };
writeJson(claudeSettingsPath(), settings);
saveConfig(c);
console.log('OK: computador conectado ao Ping.' + (c.prevStatusLine ? ' A barra de status anterior continua aparecendo.' : ''));
