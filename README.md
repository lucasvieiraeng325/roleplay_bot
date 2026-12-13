# roleplay_bot

Bot de WhatsApp para administrar mesas de RPG em grupos, feito com [Baileys](https://github.com/WhiskeySockets/Baileys).

- Rola os dados de RPG: **d4, d6, d8, d10, d12, d20 e d100**
- Guarda a **ficha dos personagens** de cada grupo
- O **GM** define os atributos da ficha; cada **jogador** escolhe o nome e mexe no inventário do seu personagem

## Instalação

Precisa do Node.js 20 ou mais novo.

```bash
npm install
```

```bash
npm start
```

Na primeira execução aparece um QR code no terminal. No celular que será o bot, abra
**WhatsApp > Aparelhos conectados > Conectar aparelho** e escaneie.

Se preferir um código de pareamento em vez do QR, informe o número (com DDI e DDD):

```bash
PAIRING_NUMBER=5511999999999 npm start
```

A sessão fica salva na pasta `auth/` e as fichas na pasta `data/` (um arquivo JSON por grupo).
Depois é só adicionar o número do bot ao grupo.

Variáveis opcionais: `AUTH_DIR`, `DATA_DIR`, `LOG_LEVEL` (padrão `warn`).

Para deixar o bot ligado 24 horas num servidor, veja [docs/VPS.md](docs/VPS.md).

## Comandos

Os comandos começam com `!` (ou `/`). Use `!ajuda` no grupo para ver a lista.

### Dados

| Comando | O que faz |
|---|---|
| `!r 2d6+3` | Rola uma expressão (até 100 dados) |
| `!r d20+2 ataque` | Rola com um motivo |
| `!d20`, `!4d6`, `!d100`, `!d%` | Atalhos |
| `!r d20+for` | Soma um atributo numérico da sua ficha (aceita só o começo do nome, sem acento) |

Num d20 sozinho, o bot avisa quando sai 20 (crítico) ou 1 (falha crítica).

### Mestre (GM)

| Comando | O que faz |
|---|---|
| `!mestre` | Mostra quem é o GM |
| `!mestre assumir` | Vira GM, se o grupo não tiver um (ou se você for admin do grupo) |
| `!mestre @fulano` | Passa o posto de GM (GM atual ou admin do grupo) |
| `!mestre sair` | Deixa o grupo sem GM |
| `!atributo @fulano Força 15, Destreza 12, PV 30` | Define atributos (números ou texto, ex.: `Classe: Mago`) |
| `!atributo @fulano PV -5` | Soma/subtrai de um atributo numérico que já existe |
| `!rmatributo @fulano Força` | Remove um atributo |
| `!excluir @fulano` | Apaga a ficha |

O GM também pode mandar a ficha inteira de uma vez, uma linha por atributo:

```
!ficha @fulano
Força: 15
Destreza: 12
Constituição: 14
PV: 30
Classe: Guerreiro
```

### Jogadores

| Comando | O que faz |
|---|---|
| `!nome Aragorn` | Define o nome do seu personagem (cria a ficha) |
| `!ficha` / `!ficha @fulano` | Mostra a ficha |
| `!fichas` | Lista os personagens do grupo |
| `!inv` | Mostra seu inventário |
| `!inv add Poção de cura x3, Corda` | Adiciona itens |
| `!inv rem Poção de cura x1` | Remove itens |
| `!inv limpar` | Esvazia o inventário |

Cada jogador só altera o nome e o inventário do próprio personagem. O GM pode
alterar os de qualquer um marcando o jogador (ex.: `!inv add Anel @fulano`).

## Problemas comuns

- **O bot não responde no grupo:** veja o terminal. Cada comando recebido aparece como `📩 [grupo] nome: !comando`.
  - Se nada aparece, o bot não está recebendo a mensagem: confira se apareceu `✅ Bot conectado ao WhatsApp!`
    e se o número do bot está no grupo. Para ver todas as mensagens recebidas, inicie com `DEBUG=1`
    (no PowerShell: `$env:DEBUG="1"; npm start`).
  - Se aparece `⚠️ Não consegui ler uma mensagem`, mande o comando de novo depois de alguns segundos.
  - Se aparece um erro (`❌`), envie o erro completo para quem mantém o bot.
- **Sessão encerrada:** apague a pasta `auth/` e escaneie o QR code de novo.

## Testes

```bash
npm test
```
