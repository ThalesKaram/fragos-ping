# FragOS Ping

Plugins que avisam no celular (app **Ping** do FragOS) quando o Claude termina de responder, e quando o limite de uso acaba.

## Conectar

No app Ping, toque em **Conectar computador**. Ele mostra um código e uma mensagem pronta: cole a mensagem no Claude Code ou no Hermes Agent e pronto.

### Claude Code (terminal, app desktop na aba Code, VS Code)

```
/plugin marketplace add ThalesKaram/fragos-ping
/plugin install ping@fragos
/ping:conectar <código>
```

Precisa do [Node.js](https://nodejs.org). A barra de status que você já usava continua aparecendo: o Ping só lê dela o uso do limite.

### Hermes Agent

```
git clone https://github.com/ThalesKaram/fragos-ping ~/.fragos/fragos-ping
python ~/.fragos/fragos-ping/hermes/connect.py <código>
hermes plugins enable fragos_ping
```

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
