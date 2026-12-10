# Pesquisa — criação de extensões para Chrome e Edge

Pesquisado em 2026-12-09. Não há skill instalada no catálogo pra isso — a referência é a documentação oficial.

## Fontes

| Fonte | Link |
|---|---|
| Chrome Extensions — docs oficiais | https://developer.chrome.com/docs/extensions |
| Manifest Version (referência oficial) | https://developer.chrome.com/docs/extensions/reference/manifest/manifest-version |
| Edge — formato do manifest.json (oficial) | https://learn.microsoft.com/cs-cz/microsoft-edge/extensions/getting-started/manifest-format |
| Guia MV3 2026 | https://www.turbostarter.dev/blog/how-to-make-a-chrome-extension |
| Guia MV3 passo a passo | https://dev.to/huzaifa36/how-to-build-a-chrome-extension-in-2026-manifest-v3-guide-3mch |
| Criar extensão pra Chrome/Edge | https://stevefenton.co.uk/blog/2022/02/how-to-create-a-browser-extension-for-edge-or-chrome/ |
| Portar Chrome → Edge (diferenças) | https://rationalgo.ai/resources/app-builder/platforms/build-a-microsoft-edge-add-on-with-ai |
| Publicar no Edge Add-ons | https://www.coddykit.com/courses/browser_extensions/edge-add-ons-store-submission-2603158 |

## O essencial do Manifest V3

- Só existe MV3 pra coisa nova. A Chrome Web Store não aceita mais MV2; o Edge Partner Center parou de aceitar MV2 em julho de 2022.
- `manifest.json` é o único arquivo obrigatório. Campos mínimos: `manifest_version: 3`, `name`, `version`.
- Peças de uma extensão:
  - **Popup** (`action.default_popup`): página HTML que abre ao clicar no ícone. Fecha quando perde o foco, tamanho entre 25×25 e 800×600.
  - **Service worker** (`background.service_worker`): roda por evento, sem DOM, sem `localStorage`. O Chrome para ele após ~30s parado — guardar estado em `chrome.storage.local`, nunca em variável global.
  - **Content script** (`content_scripts`): JS injetado nas páginas que batem com os padrões declarados, em mundo isolado.
  - **Side panel** (`side_panel.default_path`): painel lateral que fica aberto.
- Sem código remoto: todo JS tem que estar dentro do pacote. Scripts inline em HTML da extensão são bloqueados pelo CSP — sempre arquivo `.js` separado.
- Permissões: pedir só o mínimo necessário. Permissão demais pode reprovar na loja. `activeTab` dá acesso temporário só à aba atual quando o usuário clica na extensão — é o jeito certo pra começar.

## Testar sem publicar (load unpacked)

1. Abrir `chrome://extensions` (Chrome) ou `edge://extensions` (Edge).
2. Ligar o **Modo desenvolvedor**.
3. **Carregar sem compactação** (Load unpacked) e escolher a pasta da extensão.
4. Depois de cada mudança no manifest, service worker ou content script, clicar no recarregar da extensão.

## Chrome e Edge: o que é igual e o que muda

- Edge é Chromium: mesmo formato MV3, mesmo namespace `chrome.*`, mesmo empacotamento. Uma extensão de Chrome vira extensão de Edge com 2 ajustes:
  1. Remover `update_url` do `manifest.json` (atualização vem da loja de Add-ons).
  2. Tirar a palavra "Chrome" do nome e da descrição — a certificação do Edge devolve se tiver.
- APIs que o Edge **não** implementa: `identity.getAuthToken`, `identity.getAccounts`, `gcm`, `instanceID`, `readingList`. Pra login, usar `identity.launchWebAuthFlow` apontando pra página própria de sign-in.
- Edge tem sidebar nativa (`chrome.sidePanel`) — mesmo manifest do Chrome.

## Publicar

- **Chrome Web Store:** conta de desenvolvedor, taxa única de US$ 5. Empacotar a pasta num ZIP e subir no dashboard.
- **Edge Add-ons (Partner Center):** registro gratuito, precisa de conta pessoal Microsoft (não conta de trabalho/escola). Certificação pode levar até 7 dias úteis. Exige URL de política de privacidade válida.
- Pra uso só dele, nem precisa publicar: carregar sem empacotar já funciona.

## Ferramentas (se o projeto crescer)

- **WXT** — framework pra extensão com TypeScript/React e manifest gerado. Recomendado quando sair do "puro HTML/JS".
- Plasmo e CRXJS são alternativas no mesmo papel.

## Perguntas abertas (pra quando o Umberto voltar)

1. O que a extensão vai notificar, e de onde vem o dado?
2. Precisa de content script (ler página) ou só popup + service worker com alarme?
3. Vai publicar nas lojas ou só uso local dele?
