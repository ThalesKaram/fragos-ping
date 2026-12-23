---
description: Conecta este computador ao app Ping do FragOS (código de 6 caracteres mostrado no app)
argument-hint: <código>
allowed-tools: Bash(node:*)
---

O usuário quer conectar este computador ao app Ping do FragOS com o código `$ARGUMENTS`.

1. Rode: `node "${CLAUDE_PLUGIN_ROOT}/scripts/connect.mjs" $ARGUMENTS`
   (no Windows, se o caminho vier como `/c/...`, troque por `C:/...`).
2. Se aparecer "node: command not found", explique que o Ping precisa do Node.js (https://nodejs.org, versão LTS), peça para instalar e tentar de novo.
3. Conte o resultado em uma ou duas frases simples, em português:
   - deu certo: "Pronto! Este computador está conectado ao Ping. Quando eu terminar de responder, você recebe um aviso no celular." Diga que a barra de status antiga (se havia) continua aparecendo.
   - código inválido ou vencido: peça para gerar outro no app e mandar de novo.
   - outro erro: mostre a mensagem e sugira tentar de novo em alguns minutos.
Não mostre o token nem o conteúdo de arquivos de configuração.
