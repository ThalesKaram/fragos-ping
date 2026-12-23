#!/usr/bin/env node
// Instalação em um comando (PG-05): npx github:ThalesKaram/fragos-ping <código> [--claude | --hermes]
// Com --claude ou --hermes, conecta só aquele; sem nada, acha o Claude Code (preferido) ou o Hermes.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const code = (args.find((a) => !a.startsWith('--')) ?? '').trim().toUpperCase();
const only = args.includes('--hermes') ? 'hermes' : args.includes('--claude') ? 'claude' : null;
const home = process.env.FRAGOS_HOME ?? homedir();

/** Roda um comando do sistema (o Windows precisa do shell para os atalhos .cmd). */
const run = (cmd, args) => spawnSync(cmd, args, { shell: true, encoding: 'utf8', stdio: 'pipe', timeout: 120_000 });
const has = (cmd) => run(cmd, ['--version']).status === 0;
const CLAUDE = process.env.FRAGOS_CLAUDE ?? 'claude';
const HERMES = process.env.FRAGOS_HERMES ?? 'hermes';

if (!/^[A-Z0-9]{6}$/.test(code)) {
  console.log('Use: npx github:ThalesKaram/fragos-ping <código de 6 letras/números mostrado no app Ping> [--claude | --hermes]');
  process.exit(1);
}

if (only === 'claude' && !has(CLAUDE)) {
  console.log('Não achei o Claude Code neste computador (comando `claude`). Instale e rode de novo.');
  process.exit(1);
}

if (only !== 'hermes' && has(CLAUDE)) {
  console.log('Claude Code encontrado. Instalando o plugin Ping…');
  const add = run(CLAUDE, ['plugin', 'marketplace', 'add', 'ThalesKaram/fragos-ping']);
  if (add.status !== 0) run(CLAUDE, ['plugin', 'marketplace', 'update', 'fragos']);
  const inst = run(CLAUDE, ['plugin', 'install', 'ping@fragos']);
  if (inst.status !== 0) {
    console.log('ERRO ao instalar o plugin:', (inst.stderr || inst.stdout).trim().split('\n').pop());
    process.exit(1);
  }
  run(CLAUDE, ['plugin', 'update', 'ping@fragos']);
  // O connect do próprio pacote: troca o código, guarda o token e liga a barra de status.
  const r = spawnSync(process.execPath, [join(root, 'claude-code/scripts/connect.mjs'), code], { encoding: 'utf8', env: process.env });
  console.log(r.stdout.trim());
  if (r.stdout.startsWith('OK')) console.log('Abra uma sessão nova do Claude Code: ela aparece no Ping na hora.');
  process.exit(r.stdout.startsWith('OK') ? 0 : 1);
}

if (only === 'hermes' || has(HERMES) || existsSync(join(home, '.hermes'))) {
  console.log('Hermes encontrado. Conectando…');
  const py = has('python3') ? 'python3' : 'python';
  const r = run(py, [JSON.stringify(join(root, 'hermes/connect.py')), code]);
  console.log((r.stdout || r.stderr).trim());
  if (!r.stdout.startsWith('OK')) process.exit(1);
  run(HERMES, ['plugins', 'enable', 'fragos_ping']);
  console.log('Reinicie o Hermes para começar a receber os avisos.');
  process.exit(0);
}

console.log('Não achei o Claude Code nem o Hermes neste computador. Instale um deles e rode o comando de novo.');
process.exit(1);
