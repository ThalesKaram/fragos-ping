# FragOS Ping

Plugins que avisam no celular (app **Ping** do FragOS) quando o Claude termina de responder, e quando o limite de uso acaba.

## Conectar

No app Ping, toque em **Conectar computador** e em **Copiar mensagem**. Cole no Claude Code ou no Hermes Agent e envie: ele roda

```
npx github:ThalesKaram/fragos-ping <código>
```

que acha o Claude Code (preferido) ou o Hermes, instala o plugin e conecta. Também dá para rodar essa linha direto no terminal. Precisa do [Node.js](https://nodejs.org).

A barra de status que você já usava continua aparecendo: o Ping só lê dela o uso do limite.

## O que é enviado

Só para o servidor do FragOS, por HTTPS:

- o **nome da pasta** do projeto (não o caminho completo) e o id da sessão;
- o **uso do limite** (porcentagem de 5 h e da semana e quando zera), no Claude Code;
- quando o limite acabou;
- o **começo da resposta** (até 200 caracteres), que o servidor só guarda e mostra se você ligar "Mostrar trecho" no app.

Nunca: a conversa, seus pedidos, arquivos ou caminhos completos. O token da conexão fica em `~/.fragos/ping.json`; desconectar no app invalida o token na hora.

## Desconectar

No app Ping › Ajustes › Computadores › Desconectar. Para remover o plugin: `/plugin uninstall ping@fragos` (Claude Code) ou `hermes plugins disable fragos_ping`.

## Testes

```
node --test test/plugin.test.mjs
python hermes/test_plugin.py
```

Licença MIT.
