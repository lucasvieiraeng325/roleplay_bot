# Rodando o bot num VPS

Num VPS (servidor alugado) o bot fica ligado 24 horas, sem depender do seu computador.
Este guia usa **Ubuntu 24.04** (ou 22.04). Qualquer plano básico serve: o bot usa pouca memória
(512 MB a 1 GB de RAM é suficiente).

> ⚠️ Não deixe o bot rodando no computador e no VPS ao mesmo tempo com a mesma sessão.
> Pare o bot do computador (Ctrl+C) antes de ligar o do VPS.

## 1. Entrar no servidor

Depois de criar o VPS, o provedor mostra o **IP** e a senha (ou chave) do usuário `root`.
No PowerShell do Windows:

```bash
ssh root@IP_DO_SERVIDOR
```

## 2. Instalar Node.js e git

```bash
apt update && apt upgrade -y
```
```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
```
```bash
apt install -y nodejs git
```
```bash
node -v
```

O último comando deve mostrar `v22` ou mais novo.

## 3. Criar um usuário para o bot e baixar o código

O bot roda com um usuário próprio, sem poderes de administrador:

```bash
adduser --disabled-password --gecos "" bot
```
```bash
su - bot
```
```bash
git clone https://github.com/lucasvieiraeng325/roleplay_bot.git
```
```bash
cd roleplay_bot && npm install
```

Se o repositório for privado, o `git clone` vai pedir usuário e senha do GitHub. No lugar da senha,
use um *token de acesso pessoal* (GitHub > Settings > Developer settings > Personal access tokens).

## 4. Conectar ao WhatsApp

Ainda como usuário `bot`, inicie o bot uma vez à mão:

```bash
npm start
```

O QR code aparece no terminal. Escaneie em **WhatsApp > Aparelhos conectados > Conectar aparelho**.
Se o QR sair torto ou grande demais, aumente a janela do terminal ou use o código de pareamento:

```bash
PAIRING_NUMBER=5511999999999 npm start
```

Quando aparecer `✅ Bot conectado ao WhatsApp!`, aperte **Ctrl+C** para parar. A sessão fica salva
na pasta `auth/`. Depois volte para o usuário `root`:

```bash
exit
```

**Alternativa:** em vez de escanear de novo, copie a sessão que já funciona no seu computador.
Pare o bot no computador e, no PowerShell, dentro da pasta do projeto:

```bash
scp -r auth data root@IP_DO_SERVIDOR:/home/bot/roleplay_bot/
```

Depois, no servidor, como `root`:

```bash
chown -R bot:bot /home/bot/roleplay_bot
```

## 5. Deixar o bot ligado como serviço

Como `root`:

```bash
cp /home/bot/roleplay_bot/deploy/roleplay-bot.service /etc/systemd/system/
```
```bash
systemctl daemon-reload && systemctl enable --now roleplay-bot
```
```bash
systemctl status roleplay-bot
```

Pronto: o bot inicia sozinho quando o servidor liga e é reiniciado se cair.

## Comandos do dia a dia (como `root`)

Ver o que o bot está fazendo (Ctrl+C para sair):

```bash
journalctl -u roleplay-bot -f
```

Reiniciar:

```bash
systemctl restart roleplay-bot
```

Parar:

```bash
systemctl stop roleplay-bot
```

Atualizar para a versão mais nova do GitHub:

```bash
su - bot -c "cd roleplay_bot && git pull && npm install"
```
```bash
systemctl restart roleplay-bot
```

## Se a sessão for encerrada

Se você desconectar o bot pelo celular, o serviço para e o log mostra `Sessão encerrada (logout)`.
Para conectar de novo, como `root`:

```bash
systemctl stop roleplay-bot
```
```bash
rm -rf /home/bot/roleplay_bot/auth
```

Depois repita o passo 4 (como usuário `bot`) e inicie o serviço:

```bash
systemctl start roleplay-bot
```

## Backup das fichas

As fichas ficam em `/home/bot/roleplay_bot/data/`. Para copiar para o seu computador (no PowerShell):

```bash
scp -r root@IP_DO_SERVIDOR:/home/bot/roleplay_bot/data ./backup-fichas
```
