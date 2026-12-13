# Rodando o bot num VPS

Num VPS (servidor alugado) o bot fica ligado 24 horas, sem depender do seu computador.
Este guia usa **Ubuntu 24.04** (ou 22.04). Qualquer plano básico serve: o bot usa pouca memória
(512 MB a 1 GB de RAM é suficiente).

> ⚠️ Não deixe o bot rodando no computador e no VPS ao mesmo tempo com a mesma sessão.
> Pare o bot do computador (Ctrl+C) antes de ligar o do VPS.

## Usando a Oracle Cloud (plano gratuito)

Na Oracle Cloud o acesso é por **chave SSH** (não por senha) e o usuário é `ubuntu`, não `root`.

**Criar a instância**

1. Entre em **cloud.oracle.com** e abra o menu ☰ > **Compute** > **Instances** > **Create instance**.
2. **Name:** `roleplay-bot`.
3. **Image and shape** > **Edit**:
   - **Change image** > **Ubuntu** > **Canonical Ubuntu 24.04** (a versão normal, não a *Minimal*).
   - **Change shape**: escolha uma marcada como *Always Free-eligible*:
     - **VM.Standard.E2.1.Micro** (AMD, 1 GB de RAM), em *Specialty and previous generation*, ou
     - **VM.Standard.A1.Flex** (Ampere/ARM) com 1 OCPU e 6 GB. Se der *Out of capacity*, use a E2.1.Micro.
4. **Networking:** deixe criar uma rede nova (VCN) e mantenha **Assign a public IPv4 address** marcado.
   O bot não precisa de nenhuma porta aberta.
5. **Add SSH keys:** escolha **Generate a key pair for me** e clique em **Save private key**.
   Guarde esse arquivo `.key`: sem ele não dá para entrar no servidor.
6. Clique em **Create** e espere o status ficar **Running**. Copie o **Public IP address**.

**Entrar no servidor (PowerShell do Windows)**

Mova a chave baixada para a pasta `.ssh` e deixe só você com acesso a ela
(senão o `ssh` recusa a chave). Troque o nome do arquivo pelo que você baixou:

```bash
mkdir $HOME\.ssh -Force; Move-Item $HOME\Downloads\ssh-key-*.key $HOME\.ssh\oracle.key
```
```bash
icacls $HOME\.ssh\oracle.key /inheritance:r /grant:r "$($env:USERNAME):(R)"
```
```bash
ssh -i $HOME\.ssh\oracle.key ubuntu@IP_DO_SERVIDOR
```

Responda `yes` na primeira vez. Já dentro do servidor, vire `root` para seguir o guia:

```bash
sudo -i
```

A partir daqui, siga do passo 2 em diante. Onde o guia diz `ssh root@IP_DO_SERVIDOR`, use o comando
`ssh -i ...  ubuntu@IP_DO_SERVIDOR` e depois `sudo -i`.

**Copiar a sessão do computador (alternativa do passo 4)**

Na Oracle, copie para a pasta do usuário `ubuntu` e depois mova como `root`. No PowerShell:

```bash
scp -i $HOME\.ssh\oracle.key -r auth data ubuntu@IP_DO_SERVIDOR:~/
```

No servidor, como `root`:

```bash
mv /home/ubuntu/auth /home/ubuntu/data /home/bot/roleplay_bot/ && chown -R bot:bot /home/bot/roleplay_bot
```

**Atenção:** a Oracle pode recuperar instâncias gratuitas que ficam quase sem uso por vários dias.
Como o bot usa pouca CPU, isso pode acontecer. Para evitar, a Oracle permite converter a conta para
*Pay As You Go*: os recursos *Always Free* continuam sem custo. Faça backup das fichas de vez em quando.

## 1. Entrar no servidor

Se você usa a Oracle Cloud, veja a seção acima. Nos outros provedores, depois de criar o VPS, o provedor mostra o **IP** e a senha (ou chave) do usuário `root`.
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
