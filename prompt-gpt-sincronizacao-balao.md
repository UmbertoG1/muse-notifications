# Prompt completo — sincronizar o balão Poupançudo com o status ao vivo do chat Muse

Copie tudo abaixo e cole no ChatGPT.

---

## Contexto

Eu tenho uma extensão de navegador (Edge, Manifest V3) chamada **Muse Notifications**. Ela mostra um balão flutuante com o mascote Poupançudo em todas as abas do navegador. O balão mostra o status do que o assistente Muse está fazendo no momento.

Como funciona hoje (modo manual):
- No meu PC (Windows, pasta `C:\Users\Umberto\muse-notifications\`) roda um servidor local em Python (`muse_status_server.py`) na porta **8767**, que serve um arquivo `status.json` com o formato `{"status": "texto", "detail": "...", "state": "working|idle", "updated_at": "..."}`.
- O assistente atualiza esse arquivo rodando `update_status.py "texto" ["detalhe"] [working|idle]` a cada passo do trabalho, e limpa para `"Pronto"` (idle) quando termina.
- A extensão tem um `content.js` que faz poll em `http://127.0.0.1:8767/status` a cada 3 segundos e mostra o texto no balão.
- Comportamento da interface (não mudar): balão minimizado = círculo do mascote + nome "Poupançudo" embaixo; quando está trabalhando, a atividade aparece no lugar do nome. Balão aberto = nome em cima, atividade embaixo; quando idle, a linha de status some completamente e só fica o nome.
- Arquivos do projeto: `extension/manifest.json`, `extension/content.js`, `extension/background.js`, `extension/popup.html`, `extension/popup.js`, `muse_status_server.py`, `status.json`, `update_status.py`, `start_server.ps1`, `stop_server.ps1`. Permissões atuais: `storage`, `scripting`; `host_permissions`: `http://127.0.0.1:8767/*` e `<all_urls>`; content script em `<all_urls>`, top frame apenas.

## Objetivo

O balão deve mostrar **exatamente o mesmo texto de atividade que o chat do Muse (muse.ai) mostra** enquanto o assistente trabalha (ex.: "Processando...", "Clicando no pop-up...", "Recarregando Muse.ai..."), **aparecendo e sumindo ao mesmo tempo que no chat**, sem ninguém precisar mandar comando manual para atualizar o status.

Problemas do modo manual atual: (1) atraso — o texto só muda quando alguém manda um comando; (2) não some sozinho — fica parado até alguém limpar para "Pronto"; (3) o texto pode ser diferente do texto que aparece no chat, porque é escrito à mão.

## O que já foi investigado (não precisa refazer)

- O site `muse.ai` é bloqueado no Chrome do usuário (erro `ERR_BLOCKED_BY_CLIENT`, alguma extensão bloqueando o domínio) e no navegador em nuvem (bloqueio por política da organização). A inspeção foi feita com **computer use no Edge do próprio usuário**, onde o `muse.ai` abre logado normalmente.
- Inspeção feita no DevTools do Edge (F12 → aba Network → reload da página → exportar HAR, 319 entradas, analisadas com Python). Resultado:
  - **A única conexão ao vivo é um WebSocket: `GET hatch.metaaivm.com/v1/noise`, status HTTP 101 (Switching Protocols).** Foram vistas duas conexões: uma aberta por **80.135 ms** (a sessão toda) e outra de **1.193 ms** (provável reconexão). Por eliminação, é por esse WebSocket que o texto de atividade chega em tempo real ao chat — nenhuma outra requisição poderia carregá-lo.
  - `POST muse.ai/api/falco` (11 vezes): é telemetria de eventos **de saída** (o app envia eventos, a resposta é só `{"success":true,"accepted":N}`). **NÃO é o canal de status.** O corpo dessas requisições carrega credenciais de sessão — não copie nem reutilize nada dali.
  - **Não existe endpoint REST nem SSE de status.** Todo o resto são assets estáticos (chunks JavaScript Next.js/Turbopack, CSS, fontes, favicon).
  - Os `GET 127.0.0.1:8767/status` (30 vezes, 393 B) são os polls da própria extensão.
- Conclusão da investigação: **não há uma chamada simples e reutilizável.** O WebSocket é autenticado com a sessão do usuário e fala o protocolo interno do runtime do Muse (não documentado, pode mudar sem aviso).

## Tarefa

Implemente a sincronização automática do balão com o status ao vivo do chat. **Abordagem preferida (mais simples, sem credenciais): leitura do DOM.**

- O próprio `muse.ai` renderiza o texto da atividade na página: um cartão com "Poupançudo" + o texto do passo atual, e uma pílula com ✨ perto do avatar, que aparecem enquanto o assistente trabalha e somem quando ele termina.
- Estenda a extensão para observar esse texto direto da página: um content script (ou o `content.js` atual) rodando apenas em `muse.ai`, usando `MutationObserver`, que extrai o texto de atividade quando ele aparece **e quando ele some**, e envia para o background via `chrome.runtime.sendMessage`. O background atualiza o balão (e, se possível, grava o mesmo `status.json` no servidor local, para manter compatibilidade com o modo manual).
- Cuidados obrigatórios com o DOM: o app é React com nomes de classe com hash que mudam a cada build — **não dependa de uma classe CSS fixa**. Encontre o elemento pela estrutura/texto (ex.: o elemento que contém o nome "Poupançudo" junto do texto do passo, ou a pílula de atividade perto do avatar). Se houver várias abas do `muse.ai` abertas, use a aba ativa/visível.
- Quando a aba do `muse.ai` estiver fechada ou o texto não estiver visível, o balão volta ao modo atual (polling do `status.json` a cada 3 s) como fallback. Quando o texto some no chat, o balão volta a mostrar "Poupançudo" imediatamente (nada de texto parado).
- **Alternativa (só se a leitura do DOM não for viável):** inspecionar os frames do WebSocket (DevTools → Network → filtro Socket → clicar na requisição `v1/noise` → aba Messages), documentar o formato das mensagens e avaliar um cliente WebSocket no `background.js` usando a sessão do usuário. Mas avise claramente que essa via é frágil, exige credenciais de sessão dentro da extensão e pode quebrar a qualquer mudança interna do Muse — só siga por ela se a via do DOM for impossível.

## Restrições

- Manifest V3, compatível com Edge e Chrome (nada de API exclusiva de um deles; sem `update_url` no manifest).
- **Nunca coloque token, cookie, senha ou qualquer credencial no código da extensão nem em arquivos.**
- Não quebre o que já funciona: o polling do `status.json` continua como fallback e o `update_status.py` continua funcionando.
- Entregue os arquivos **completos e prontos**, sem placeholder e sem trecho "de exemplo".
- Mantenha a interface exatamente como descrito acima (minimizado: nome vira atividade quando trabalhando; aberto: linha de status some quando idle).

## Entrega

1. Explicação curta do que mudou e por quê (incluindo por que escolheu DOM ou WebSocket).
2. Arquivos completos atualizados (`content.js`, `background.js`, `manifest.json` e qualquer arquivo novo criado).
3. Passo a passo de instalação e teste no Edge (`edge://extensions` → recarregar a extensão).
4. Como testar: abrir o `muse.ai`, pedir algo ao assistente e confirmar que o balão acompanha o texto exato e some junto quando o assistente terminar.
