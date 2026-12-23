// Claude Code de mentira para os testes do instalador: registra os argumentos.
import { appendFileSync } from 'node:fs';
appendFileSync(process.env.FAKE_LOG, process.argv.slice(2).join(' ') + '\n');
process.exit(0);
