// Hook Stop: o Claude terminou de responder (PG-10). Vai só o nome da pasta e, se o app permitir, o começo da resposta.
import { basename } from 'node:path';
import { readConfig, readStdin, sendEvent } from './lib.mjs';

try {
  const input = JSON.parse((await readStdin()) || '{}');
  if (input.session_id && !input.stop_hook_active) {
    await sendEvent({
      type: 'reply',
      sessionId: String(input.session_id),
      folder: basename(input.cwd || process.cwd()) || 'Claude',
      // PG-61/PG-63: o trecho só sai se o app ligou "Mostrar trecho" (a API avisa em cada resposta).
      preview:
        readConfig().showPreview === true && typeof input.last_assistant_message === 'string'
          ? input.last_assistant_message.slice(0, 200)
          : undefined,
    });
  }
} catch {}
process.exit(0);
