# roleplay_bot

Bot de WhatsApp para administrar mesas de RPG em grupos, feito com [Baileys](https://github.com/WhiskeySockets/Baileys).

- Rola os dados de RPG: **d4, d6, d8, d10, d12, d20 e d100**
- Guarda a **ficha dos personagens** de cada grupo, no modelo do Acampamento Meio-Sangue
- Cada **jogador** edita a própria ficha; toda alteração fica no histórico e o **GM** pode desfazê-la
- O GM define o bônus e a habilidade de cada deus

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

Variáveis opcionais: `AUTH_DIR`, `DATA_DIR`, `LOG_LEVEL` (padrão `warn`) e `TIMEZONE`, o fuso dos horários do histórico (padrão `America/Sao_Paulo`).

Para deixar o bot ligado 24 horas num servidor, veja [docs/VPS.md](docs/VPS.md).

## Comandos

Os comandos começam com `!` (ou `/`). No grupo, `!ajuda` explica todos os comandos, com exemplos.

### Dados

| Comando | O que faz |
|---|---|
| `!r 2d6+3` | Rola uma expressão (até 100 dados) |
| `!r d20+2 ataque` | Rola com um motivo |
| `!d20`, `!4d6`, `!d100`, `!d%` | Atalhos |
| `!r d20+forca` | Soma um atributo da sua ficha, já com o bônus do deus (aceita sem acento) |

Num d20 sozinho, o bot avisa quando sai 20 (crítico) ou 1 (falha crítica).

### Ficha do personagem

A ficha segue o modelo do Acampamento Meio-Sangue: sobre o personagem, herança do deus,
atributos, recursos, pertences e história.

| Comando | O que faz |
|---|---|
| `!modelo` | Envia o modelo em branco para copiar e preencher |
| `!ficha` + ficha preenchida | Salva vários campos de uma vez (o modelo ou a própria ficha do bot, editada) |
| `!ficha` / `!ficha @fulano` | Mostra a ficha (com a foto do avatar, se houver) |
| `!fichas` | Lista os personagens do grupo |
| `!historico` / `!historico @fulano` | Últimas alterações da ficha: quem mudou, quando e com qual comando |
| `!nome`, `!idade`, `!nacionalidade`, `!filiacao`, `!talento` | Preenche um campo de "Sobre o personagem" |
| `!avatar Zendaya` | Avatar em texto; também aceita uma foto com a legenda `!avatar` ou a resposta `!avatar` a uma foto |
| `!historia` + texto | Salva a história (mínimo de 10 linhas; o bot avisa se tiver menos) |
| `!inv` | Mostra o inventário e as dracmas |
| `!inv add Ambrosia x3, Corda` | Adiciona itens |
| `!inv rem Ambrosia x1` | Remove itens |
| `!inv limpar` | Esvazia o inventário |

| `!atributo Força 2, Armas 1+t` | Pontos distribuídos; `+t` soma o +1 do talento |
| `!atributo HP 20/20, SP 10/10, MP 5/5, Slots 2` | Define os recursos |
| `!atributo HP -5, Dracmas +50, Reputação +1` | Soma ou subtrai (o HP não passa do máximo) |
| `!rmatributo Força` | Apaga um campo |

Cada jogador edita a **própria** ficha inteira, inclusive atributos, recursos, dracmas e reputação.
Toda alteração fica registrada no histórico (as últimas 30 de cada ficha), e o GM pode voltar a ficha
ao estado anterior com `!desfazer`. Quando um jogador muda atributos, recursos, dracmas ou reputação,
o bot marca o GM na resposta. Se um comando der erro no meio, nada da ficha é alterado.

### Mestre (GM)

| Comando | O que faz |
|---|---|
| `!mestre` | Mostra quem é o GM |
| `!mestre assumir` | Um admin do grupo vira o GM |
| `!mestre @fulano` | Nomeia o GM (só um admin do grupo ou o GM atual) |
| `!mestre sair` | Deixa o grupo sem GM |

Só os **admins do grupo** do WhatsApp e o **GM atual** podem nomear um GM. Um jogador comum não
consegue virar GM sozinho, nem quando o grupo ainda não tem um.
| `!desfazer @fulano` | Desfaz a última alteração na ficha do jogador |
| `!desfazer @fulano 3` | Desfaz as 3 últimas alterações |
| `!excluir @fulano` | Apaga a ficha (também pode ser desfeito com `!desfazer`) |
| `!deus Ares Força 3, Armas 2` | Define os bônus de atributo que o deus dá aos filhos |
| `!deus Ares Habilidade: Fúria de Ares...` | Define a habilidade dada pelo deus (pode vir junto, na última linha) |
| `!deus Ares` / `!deuses` | Mostra os bônus de um deus / de todos |
| `!rmdeus Ares` | Apaga os bônus do deus |

O GM também pode editar a ficha de qualquer jogador marcando-o nos comandos
(ex.: `!atributo @fulano HP -5`, `!inv add Escudo @fulano` ou `!ficha @fulano` + ficha preenchida).

### Atributos e bônus do deus

São 10 pontos para distribuir, mais o bônus do deus. Nenhum atributo passa de 5 (deus + pontos);
só o +1 do talento pode passar disso. A ficha mostra a conta, por exemplo `5 (3 do deus + 2 pontos)`,
e avisa quando a distribuição quebra uma regra.

O bônus do deus entra **sozinho**: quando a filiação do personagem é um deus da tabela (`!deus`),
o bot soma os bônus dele e mostra a habilidade na seção "Herança". Se o GM mudar a tabela,
as fichas dos filhos daquele deus mudam junto. Para um deus que não está na tabela, o GM pode
escrever a conta à mão: `Força 3+2` (deus + pontos) ou `Força 3+2+1` (deus + pontos + talento).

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
