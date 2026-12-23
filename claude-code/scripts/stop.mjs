// Hook Stop: o Claude terminou de responder (PG-10). Vai só o nome da pasta e, se o app permitir, o começo da resposta.
import { basename } from 'node:path';
import { readStdin, sendEvent } from './lib.mjs';

try {
  const input = JSON.parse((await readStdin()) || '{}');
  if (input.session_id && !input.stop_hook_active) {
    await sendEvent({
      type: 'reply',
      sessionId: String(input.session_id),
      folder: basename(input.cwd || process.cwd()) || 'Claude',
      // A API descarta o trecho se "Mostrar trecho" estiver desligado no app (PG-63).
      preview: typeof input.last_assistant_message === 'string' ? input.last_assistant_message.slice(0, 200) : undefined,
    });
  }
} catch {}
process.exit(0);
