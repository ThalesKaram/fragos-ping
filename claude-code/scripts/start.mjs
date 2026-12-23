// Hook SessionStart: a sessão aparece no app assim que é aberta (PG-15). Vai só o nome da pasta.
import { basename } from 'node:path';
import { readStdin, sendEvent } from './lib.mjs';

try {
  const input = JSON.parse((await readStdin()) || '{}');
  if (input.session_id) {
    await sendEvent({ type: 'session', sessionId: String(input.session_id), folder: basename(input.cwd || process.cwd()) || 'Claude' });
  }
} catch {}
process.exit(0);
