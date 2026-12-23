import assert from 'node:assert/strict';
import { spawnSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, beforeEach, test } from 'node:test';

const S = join(import.meta.dirname, '..', 'claude-code', 'scripts');
let server, url, got;
before(async () => {
  server = createServer((req, res) => {
    let b = '';
    req.on('data', (c) => (b += c));
    req.on('end', () => {
      got.push({ path: req.url, auth: req.headers.authorization, body: JSON.parse(b || '{}') });
      if (req.url === '/ping/connect') {
        const ok = JSON.parse(b).code === 'ABC234';
        res.writeHead(ok ? 201 : 400, { 'content-type': 'application/json' }).end(JSON.stringify(ok ? { token: 'tok' } : {}));
      } else if (req.headers.authorization === 'Bearer prev') {
        res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ showPreview: true }));
      } else res.writeHead(req.headers.authorization === 'Bearer dead' ? 401 : 204).end();
    });
  });
  await new Promise((r) => server.listen(0, r));
  url = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

let home;
beforeEach(() => {
  got = [];
  home = mkdtempSync(join(tmpdir(), 'ping-'));
});
const env = () => ({ ...process.env, FRAGOS_HOME: home, FRAGOS_API: url });
// Assíncrono: o servidor de teste roda neste mesmo processo.
const run = (script, args = [], input = '') =>
  new Promise((resolve) => {
    const p = spawn(process.execPath, [join(S, script), ...args], { env: env() });
    let stdout = '';
    p.stdout.on('data', (d) => (stdout += d));
    p.on('close', (status) => resolve({ status, stdout }));
    p.stdin.end(input);
  });
const config = () => JSON.parse(readFileSync(join(home, '.fragos', 'ping.json'), 'utf8'));
const writeConfig = (c) => {
  mkdirSync(join(home, '.fragos'), { recursive: true });
  writeFileSync(join(home, '.fragos', 'ping.json'), JSON.stringify(c));
};

test('PG-02/PG-03: conectar guarda o token e põe a barra do Ping, guardando a anterior', async () => {
  mkdirSync(join(home, '.claude'));
  writeFileSync(join(home, '.claude', 'settings.json'), JSON.stringify({ statusLine: { type: 'command', command: 'echo minha-barra' }, model: 'x' }));
  const r = await run('connect.mjs', ['abc234']);
  assert.match(r.stdout, /^OK/);
  assert.equal(config().connections.claude_code.token, 'tok');
  assert.equal(config().prevStatusLine, 'echo minha-barra');
  const settings = JSON.parse(readFileSync(join(home, '.claude', 'settings.json'), 'utf8'));
  assert.match(settings.statusLine.command, /statusline\.mjs"$/);
  assert.equal(settings.model, 'x');
  assert.deepEqual(got[0].body.agent, 'claude_code');
});

test('Crítico: settings.json com BOM ou inválido não é sobrescrito', async () => {
  mkdirSync(join(home, '.claude'));
  const original = '\ufeff{"permissions":{"allow":["Bash"]},"statusLine":{"type":"command","command":"echo x"}}';
  writeFileSync(join(home, '.claude', 'settings.json'), original);
  const r = await run('connect.mjs', ['abc234']);
  assert.match(r.stdout, /^OK/);
  const after = JSON.parse(readFileSync(join(home, '.claude', 'settings.json'), 'utf8').replace(/^\ufeff/, ''));
  assert.deepEqual(after.permissions, { allow: ['Bash'] });
  writeFileSync(join(home, '.claude', 'settings.json'), '{ quebrado');
  const r2 = await run('connect.mjs', ['abc234']);
  assert.match(r2.stdout, /^ERRO/);
  assert.equal(readFileSync(join(home, '.claude', 'settings.json'), 'utf8'), '{ quebrado');
});

test('Importante: barra de status aponta para cópia fixa em ~/.fragos (sobrevive a update do plugin)', async () => {
  await run('connect.mjs', ['abc234']);
  const settings = JSON.parse(readFileSync(join(home, '.claude', 'settings.json'), 'utf8'));
  assert.ok(settings.statusLine.command.includes('.fragos/ping/statusline.mjs'), settings.statusLine.command);
  assert.ok(readFileSync(join(home, '.fragos', 'ping', 'statusline.mjs'), 'utf8').length > 0);
});

test('PG-04: código inválido não muda nada', async () => {
  const r = await run('connect.mjs', ['ZZZZZZ']);
  assert.match(r.stdout, /^CODIGO_INVALIDO/);
});

test('PG-61: com trecho desligado (padrão), a resposta não sai do computador', async () => {
  writeConfig({ connections: { claude_code: { token: 'tok' } } });
  await run('stop.mjs', [], JSON.stringify({ session_id: 's1', cwd: '/a/proj', last_assistant_message: 'segredo' }));
  assert.equal(got[0].body.preview, undefined);
});

test('PG-10: Stop manda só pasta, sessão e começo da resposta (até 200) quando o app permite', async () => {
  writeConfig({ connections: { claude_code: { token: 'tok' } }, showPreview: true });
  const r = await run('stop.mjs', [], JSON.stringify({ session_id: 's1', cwd: '/home/eu/projetos/frag-mobile', transcript_path: '/x', last_assistant_message: 'y'.repeat(300) }));
  assert.equal(r.status, 0);
  assert.equal(got.length, 1);
  assert.equal(got[0].auth, 'Bearer tok');
  assert.deepEqual(Object.keys(got[0].body).sort(), ['folder', 'preview', 'sessionId', 'type']);
  assert.equal(got[0].body.folder, 'frag-mobile');
  assert.equal(got[0].body.preview.length, 200);
});

test('PG-61: a resposta da API liga o trecho para os próximos avisos', async () => {
  writeConfig({ connections: { claude_code: { token: 'prev' } } });
  await run('stop.mjs', [], JSON.stringify({ session_id: 's1', cwd: '/a/b', last_assistant_message: 'oi' }));
  assert.equal(config().showPreview, true);
  await run('stop.mjs', [], JSON.stringify({ session_id: 's1', cwd: '/a/b', last_assistant_message: 'oi' }));
  assert.equal(got[1].body.preview, 'oi');
});

test('PG-15: SessionStart registra a sessão com a pasta, sem resposta', async () => {
  writeConfig({ connections: { claude_code: { token: 'tok' } } });
  const r = await run('start.mjs', [], JSON.stringify({ session_id: 'abc', cwd: '/home/eu/frag-api', source: 'startup' }));
  assert.equal(r.status, 0);
  assert.deepEqual(got[0].body, { type: 'session', sessionId: 'abc', folder: 'frag-api' });
});

test('PG-60: 401 (desconectado no app) apaga o token local', async () => {
  writeConfig({ connections: { claude_code: { token: 'dead' } } });
  await run('stop.mjs', [], JSON.stringify({ session_id: 's1', cwd: '/a/b' }));
  assert.equal(config().connections.claude_code, undefined);
});

test('PG-03: chama a barra anterior e repassa a saída', async () => {
  writeConfig({ prevStatusLine: `"${process.execPath}" -e "process.stdin.pipe(process.stdout)"` });
  const r = await run('statusline.mjs', [], '{"model":"m"}');
  assert.equal(r.stdout, '{"model":"m"}');
});

test('PG-11: uso vai quando a porcentagem muda, não a cada mensagem', async () => {
  writeConfig({ connections: { claude_code: { token: 'tok' } } });
  const input = (p) => JSON.stringify({ rate_limits: { five_hour: { used_percentage: p, resets_at: 1900000000 }, seven_day: { used_percentage: 5, resets_at: '2030-03-17T12:00:00Z' } } });
  await run('statusline.mjs', [], input(40.2));
  await run('statusline.mjs', [], input(40.7));
  await run('statusline.mjs', [], input(41.1));
  assert.equal(got.length, 2);
  assert.deepEqual(got[0].body, { type: 'usage', fiveHour: { pct: 40.2, resetsAt: 1900000000 }, sevenDay: { pct: 5, resetsAt: Date.parse('2030-03-17T12:00:00Z') / 1000 } });
});

test('PG-14: sem rede sai 0 em menos de 4 s', async () => {
  writeConfig({ connections: { claude_code: { token: 'tok' } } });
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [join(S, 'stop.mjs')], {
    input: JSON.stringify({ session_id: 's', cwd: '/a' }),
    env: { ...env(), FRAGOS_API: 'http://10.255.255.1:9' },
    encoding: 'utf8',
  });
  assert.equal(r.status, 0);
  assert.ok(Date.now() - t0 < 4000);
});

test('PG-05: um comando instala o plugin no Claude Code e conecta', async () => {
  const log = join(home, 'claude.log');
  const fake = `"${process.execPath}" "${join(import.meta.dirname, 'fake-claude.mjs')}"`;
  const r = await new Promise((resolve) => {
    const p = spawn(process.execPath, [join(import.meta.dirname, '..', 'bin', 'install.mjs'), 'abc234'], {
      env: { ...env(), FRAGOS_CLAUDE: fake, FAKE_LOG: log },
    });
    let stdout = '';
    p.stdout.on('data', (d) => (stdout += d));
    p.on('close', (status) => resolve({ status, stdout }));
  });
  assert.equal(r.status, 0, r.stdout);
  assert.match(r.stdout, /OK: computador conectado/);
  const calls = readFileSync(log, 'utf8');
  assert.match(calls, /plugin marketplace add ThalesKaram\/fragos-ping/);
  assert.match(calls, /plugin install ping@fragos/);
  assert.equal(config().connections.claude_code.token, 'tok');
});

test('PG-05: código mal digitado não instala nada', async () => {
  const r = spawnSync(process.execPath, [join(import.meta.dirname, '..', 'bin', 'install.mjs'), 'xx'], { env: env(), encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.match(r.stdout, /^Use:/);
});

test('PG-05: --hermes conecta o Hermes mesmo com o Claude Code instalado', async () => {
  const log = join(home, 'claude.log');
  const fake = `"${process.execPath}" "${join(import.meta.dirname, 'fake-claude.mjs')}"`;
  const r = spawnSync(process.execPath, [join(import.meta.dirname, '..', 'bin', 'install.mjs'), 'zzzzzz', '--hermes'], {
    env: { ...env(), FRAGOS_CLAUDE: fake, FRAGOS_HERMES: fake, FAKE_LOG: log },
    encoding: 'utf8',
  });
  assert.match(r.stdout, /^Hermes/);
  // O Claude Code nem foi chamado.
  assert.throws(() => readFileSync(log, 'utf8'), /ENOENT/);
});

test('PG-05: --claude sem Claude Code instalado avisa e não tenta o Hermes', () => {
  const r = spawnSync(process.execPath, [join(import.meta.dirname, '..', 'bin', 'install.mjs'), 'abc234', '--claude'], {
    env: { ...env(), FRAGOS_CLAUDE: 'comando-que-nao-existe', FRAGOS_HERMES: 'comando-que-nao-existe' },
    encoding: 'utf8',
  });
  assert.equal(r.status, 1);
  assert.match(r.stdout, /Claude Code/);
});
