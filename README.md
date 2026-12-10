# Muse Notifications

Extensão Manifest V3 (Edge/Chrome) que coloca um balão flutuante do mascote no navegador e espelha, em tempo real, o que o Muse está fazendo no chat — incluindo **aceitar pedidos de aprovação direto do balão, ou automaticamente**.

Versão atual: **1.1.7**

![Balão do Poupançudo aberto, com o campo de mensagem](docs/screenshots/balao-aberto.png)

## ⭐ Aceitar pedidos automaticamente

A função principal da extensão: o Muse pede aprovação para várias ações (gerar áudio, escrever arquivos, rodar comandos, etc.). Em vez de voltar para a aba do chat toda hora, dá pra resolver sem sair da aba atual — de dois jeitos:

### 1. Aceitar/negar no balão (espelho de aprovação)

Quando um pedido de aprovação aparece no chat, ele aparece também no balão:

- No balão aberto, o pedido aparece com o título e os botões **Aceitar** e **Negar** (até 3 pedidos por vez).
- No balão minimizado, aparece **"🔔 Pedido esperando"** (com a quantidade, se for mais de um).
- Clicar em **Aceitar** ou **Negar** no balão clica no botão de verdade no chat. Nada é clicado sozinho — só quando você clica.
- Depois de decidir, o balão mostra **"Aceito ✓"** ou **"Negado ✓"**.
- Se o botão não for encontrado no chat, o balão avisa para aprovar direto no chat.
- Quando a última aba do Muse fecha, os pedidos pendentes são limpos.

### 2. Aceitar tudo automaticamente (chave no pop-up)

No pop-up da extensão tem a chave **"Aceitar pedidos automaticamente"** (desligada por padrão). Ligada:

- Assim que um pedido de aprovação aparece no chat, a extensão clica em **Aceitar** direto na página — o pedido nem chega a aparecer no balão.
- Vale para **todos** os pedidos, incluindo geração de áudio (que gasta créditos do ElevenLabs) e qualquer outra ação que peça aprovação. Use com consciência: ligada, você não vê o que está sendo aceito.
- Se o clique falhar por algum motivo, o pedido reaparece no balão depois de 15 segundos para aceitar manualmente — nada fica travado sem você saber.
- Para desligar, é só voltar a chave no pop-up. Nada é clicado sozinho com a chave desligada.

> **O que não dá pra aceitar:** janelinhas de permissão do próprio navegador (ex.: permitir envio de arquivo) não são cartões do chat — são interface do navegador e não dá pra espelhar nem aceitar automaticamente. Só os cartões de aprovação dentro do chat do Muse.

## O que mais a extensão faz

- **Balão com o status ao vivo:** o balão mostra, em tempo real, a atividade do Muse ("Processando...", "Gerando áudio...", "Testando telas..."). Minimizado, a atividade aparece no lugar do nome; quando o Muse termina, volta a mostrar só o nome e a linha de status some.

  ![Balão mostrando "está processando" com o vídeo de trabalhando](docs/screenshots/balao-trabalhando.png)
- **Vídeos original do mascote:** o mascote do balão é animado — vídeo de trabalhando (digitando no laptop), vídeo de idle (piscando) e vídeo do orbe, que toca quando o Muse está gerando alguma coisa ("Gerando...") ou gerando áudio, vídeo ou imagem.
- **Mandar mensagem pelo balão:** campo de texto no balão aberto para mandar mensagem para o chat do Muse sem trocar de aba. A mensagem é entregue em segundo plano e o balão confirma ("Mensagem enviada ✓"). Enter também envia (até 500 caracteres). Se já houver um rascunho no chat, a mensagem é acrescentada, não substituída.
- **Nome do assistente configurável:** o nome do Muse é configurável no pop-up — assim a extensão funciona para qualquer pessoa, com qualquer nome de assistente. Na primeira instalação, configurar o nome é **obrigatório** para ativar o balão.
- **Balão em todas as abas:** o balão aparece em qualquer site, exceto na própria aba do `muse.ai` (lá o chat já mostra o status). Dá para arrastar na vertical, ele gruda na borda esquerda ou direita, e tem 3 tamanhos (P/M/G) no pop-up.
- **Pop-up:** campo do nome do assistente, chaves de ligar o balão e de aceitar automaticamente, tamanho do balão e botão "Resetar popup".
- **Clicar no mascote abre o Muse** em uma nova aba.

## Como funciona

- `extension/muse_status.js` roda só no `muse.ai` e observa o DOM visível do chat com `MutationObserver` (mais um batimento a cada 2 s). Ele lê **só texto e rótulos de botão** — nunca usa classes CSS com hash, cookies, tokens ou tráfego de rede.
- A atividade vale quando o texto parece um passo de verdade (gerúndio: processando, testando, gerando...; ou "aprovação", "andamento", "progresso", "em curso"). O aviso de parada é reenviado de 5 em 5 s, para o balão nunca ficar travado em "trabalhando".
- O vídeo do orbe entra quando a atividade é uma geração: o texto contém "gerando"/"generating" ou palavras de mídia (áudio, vídeo, imagem, foto, música, narração, clipe, ElevenLabs, Suno). Se o chat mostrar só um "Processando..." genérico, não dá para distinguir e fica o vídeo normal de trabalhando.
- `extension/background.js` recebe o status de qualquer aba `muse.ai` (mesmo em segundo plano) e compartilha com as outras abas por `chrome.storage.local`. O status ao vivo vale por 7 s; sem ele, o balão usa o servidor local como fallback.
- **Aprovações:** o leitor procura cartões de aprovação — um elemento que contém o par aceitar+negar visível (Aceitar: Aprovar, Permitir, Aceitar, Confirmar, Sim; Negar: Negar, Recusar, Rejeitar, Cancelar, Não). Os pedidos vão para `musePendingApprovals` no storage. Com o aceitar automático ligado, o clique acontece direto na página e o pedido não é guardado; com ele desligado, o balão mostra os botões e o clique vai pelo `background.js`, que injeta o clique na aba do Muse.
- **Mensagens:** o balão grava a mensagem em `musePendingMessage`; o leitor na aba do Muse preenche a caixa do chat e tenta enviar (botão de enviar ou Enter). O resultado volta para o balão.
- **Servidor local (opcional):** `muse_status_server.py` serve `status.json` em `http://127.0.0.1:8767/status`. O balão consulta a cada 3 s quando não há status ao vivo. `update_status.py "texto" ["detalhe"] [working|idle]` atualiza o status manual. Sem o servidor, o balão só mostra o status ao vivo.
- **Privacidade:** nada do que você faz no chat sai do navegador, exceto o status local em `127.0.0.1`. A extensão não lê cookies, tokens, senhas ou conteúdo de outras abas além do texto de atividade e dos botões de aprovação no `muse.ai`.

## Instalar

Funciona no **Microsoft Edge** e no **Google Chrome** (qualquer navegador Chromium).

### 1. Baixar o projeto

```bash
git clone https://github.com/UmbertoG1/muse-notifications.git
```

Ou baixe o ZIP do repositório e extraia. A pasta que vai para o navegador é a `extension/` dentro do projeto.

### 2. Carregar a extensão

1. Abra `edge://extensions` (Edge) ou `chrome://extensions` (Chrome).
2. Ative o **Modo de desenvolvedor**.
3. Clique em **Carregar sem compactação** (Edge) ou **Load unpacked** (Chrome).
4. Selecione a pasta `extension/` do projeto.
5. A extensão **Muse Notifications** aparece na lista, com o ícone do mascote.

### 3. Primeira configuração (obrigatória)

1. Clique no ícone da extensão na barra de ferramentas (se não aparecer, clique no ícone de quebra-cabeça e fixe a extensão).
2. No pop-up, digite o **nome do seu Muse** no campo e clique em **Salvar**.
3. O balão ativa sozinho. Sem o nome salvo, o balão fica desligado e a chave travada.

### 4. Permissão de acesso ao site

O balão precisa rodar em qualquer aba. Clique com o botão direito no ícone da extensão → **Gerenciar extensão** → **Acesso ao site** → **Em todos os sites**.

### 5. Servidor local (opcional)

O status ao vivo funciona sem ele, mas sem o servidor o balão não tem fallback quando não há aba do Muse aberta. Para ligar, na pasta do projeto:

```powershell
.\start_server.ps1
```

No Windows; ou `python muse_status_server.py` em qualquer sistema com Python 3.

## Atualizar

Quando sair uma versão nova, baixe a atualização e, em `edge://extensions` (ou `chrome://extensions`), clique em **Recarregar** na extensão. As abas já abertas não precisam de F5 — a versão nova assume o balão sozinha.

## Problemas comuns

- **O balão não aparece:** confira se o nome do Muse foi salvo no pop-up, se a chave "Mostrar o balão" está ligada e se o acesso ao site está em "Em todos os sites". Recarregue a extensão.
- **O status não atualiza:** o status ao vivo precisa de uma aba do `muse.ai` aberta. Sem ela, o balão usa o servidor local — rode `start_server.ps1`.
- **O pedido de aprovação não aparece no balão:** também precisa de uma aba do Muse aberta (inclusive em segundo plano). Com o aceitar automático ligado, o pedido é aceito direto e nem aparece no balão.
- **O pop-up mostra "Servidor local offline":** o servidor não está rodando. Rode `start_server.ps1` na pasta do projeto.

## Usar

- **Abrir/fechar:** clique no mascote para abrir o cartão; **−** minimiza e **×** fecha o balão.
- **Mover:** arraste o balão na vertical; ele gruda na borda mais próxima.
- **Aprovar:** com um pedido pendente, clique em **Aceitar** ou **Negar** no balão. Ou ligue **"Aceitar pedidos automaticamente"** no pop-up para não precisar clicar.
- **Mandar mensagem:** digite no campo do balão e aperte Enter ou o botão ➤.
- **Configurar:** clique no ícone da extensão na barra do navegador para abrir o pop-up (nome, chaves, tamanho, reset).

## Servidor local (opcional)

```powershell
# Iniciar (na pasta do projeto)
.\start_server.ps1

# Parar
.\stop_server.ps1

# Atualizar o status manual
python update_status.py "Processando..." "detalhe" working
python update_status.py "Pronto" "" idle
```

O servidor escuta na porta **8767**. O status pode ser consultado em `http://127.0.0.1:8767/status`.

## Estrutura

```text
muse-notifications/
├── README.md                    # este arquivo
├── extension/                   # a extensão (é esta pasta que se carrega no navegador)
│   ├── manifest.json            # Manifest V3 — permissões, ícones, content scripts
│   ├── background.js            # service worker: status ao vivo, aprovações, mensagens
│   ├── content.js               # balão flutuante em todas as abas
│   ├── muse_status.js           # leitor de atividade/aprovações no muse.ai
│   ├── popup.html / popup.js    # pop-up da extensão
│   ├── icons/                   # ícones 16/32/48/128
│   ├── mascote.png              # imagem estática do mascote
│   ├── mascote-trabalhando.mp4  # vídeo de trabalhando
│   ├── mascote-idle.mp4         # vídeo de idle
│   └── mascote-midia.mp4        # vídeo do orbe (geração)
├── muse_status_server.py        # servidor local de status (porta 8767)
├── start_server.ps1 / stop_server.ps1
├── status.json                  # último status manual
└── update_status.py             # atualiza o status manual
```

## Permissões

- `storage` — guardar configurações, status ao vivo, pedidos e mensagens.
- `scripting` — injetar o balão nas abas já abertas ao ligar ou atualizar a extensão.
- `host_permissions` — `http://127.0.0.1:8767/*` (servidor local) e `<all_urls>` (o balão aparece em qualquer aba e a injeção nas abas abertas precisa dessa permissão).