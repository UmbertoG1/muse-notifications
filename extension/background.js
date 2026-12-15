// Muse Notifications — service worker (Manifest V3).
var LIVE_KEY = 'museLiveStatus';
var readerPorts = {}; // tabId -> porta do leitor de status daquela aba
var statusByTab = {}; // tabId -> ultimo status lido daquela aba
var STALE_MS = 25000; // sem leitura nova nesse tempo, a aba nao conta

// O Edge estrangula o setInterval de aba oculta (2s vira 1min), entao
// quem manda ler o status e o background: alarme a cada 30s acorda o
// service worker e pede leitura pras abas do Muse conectadas; entre
// alarmes, um timer de 2s mantem o ritmo enquanto o worker vive.
function askReadersToPublish() {
  Object.keys(readerPorts).forEach(function (tabId) {
    try { readerPorts[tabId].postMessage({ type: 'muse-read-now' }); }
    catch (e) { delete readerPorts[tabId]; }
  });
}
try {
  chrome.alarms.create('muse-status-tick', { periodInMinutes: 0.5 });
  chrome.alarms.onAlarm.addListener(function (alarm) {
    if (alarm.name === 'muse-status-tick') askReadersToPublish();
  });
} catch (e) { /* sem alarms, o timer abaixo ainda ajuda */ }
setInterval(askReadersToPublish, 2000);

chrome.runtime.onConnect.addListener(function (port) {
  if (!port || port.name !== 'muse-status-reader') return;
  var tabId = port.sender && port.sender.tab && port.sender.tab.id;
  if (typeof tabId !== 'number' || !isMuseUrl(port.sender.url || '')) {
    try { port.disconnect(); } catch (e) {}
    return;
  }
  readerPorts[tabId] = port;
  port.onMessage.addListener(function (message) {
    handleStatusMessage(message, tabId, function () {});
  });
  port.onDisconnect.addListener(function () {
    void chrome.runtime.lastError;
    if (readerPorts[tabId] === port) delete readerPorts[tabId];
  });
  // Leitura imediata ao conectar: balao acende sem esperar o ciclo.
  try { port.postMessage({ type: 'muse-read-now' }); } catch (e) {}
});

function isMuseUrl(url) {
  try {
    var hostname = new URL(url).hostname.toLowerCase();
    return hostname === 'muse.ai' || hostname === 'www.muse.ai';
  } catch (e) { return false; }
}

function clearLiveFromTab(tabId) {
  if (typeof tabId !== 'number') return;
  delete statusByTab[tabId];
  publishAggregate();
}

// Soma TODAS as abas do Muse abertas: se qualquer conversa estiver
// trabalhando, o balao mostra trabalhando (a mais recente). So cai pra
// Pronto quando nenhuma aba tem atividade. Antes so a ultima aba
// ativada publicava e o balao ficava parado com outra conversa rodando.
function publishAggregate() {
  var now = Date.now();
  var best = null;
  var anyFresh = false;
  Object.keys(statusByTab).forEach(function (tabId) {
    var st = statusByTab[tabId];
    if (!st || now - st.updatedAt > STALE_MS) { delete statusByTab[tabId]; return; }
    anyFresh = true;
    if (st.working && (!best || st.updatedAt > best.updatedAt)) best = st;
  });
  if (!anyFresh) { chrome.storage.local.remove(LIVE_KEY); return; }
  var out = best || { text: 'Pronto', working: false, media: false, updatedAt: now, sourceTabId: null };
  chrome.storage.local.set({
    museLiveStatus: {
      text: out.text,
      working: out.working,
      media: out.media,
      updatedAt: now,
      sourceTabId: out.sourceTabId
    }
  });
}

function injectIntoAllTabs() {
  chrome.tabs.query({}, function (tabs) {
    (tabs || []).forEach(function (tab) {
      if (typeof tab.id !== 'number' || !tab.url || !/^https?:\/\//i.test(tab.url)) return;
      var files = isMuseUrl(tab.url) ? ['content.js', 'muse_status.js'] : ['content.js'];
      chrome.scripting.executeScript(
        { target: { tabId: tab.id }, files: files },
        function () { if (chrome.runtime.lastError) { /* aba sem permissão, ignora */ } }
      );
    });
  });
}

// Quando o usuário liga o balão no popup, injeta o balão em todas as
// abas já abertas na hora — sem precisar abrir aba nova nem recarregar.
chrome.storage.onChanged.addListener(function (changes, area) {
  if (area !== 'local' || !changes.enabled) return;
  if (changes.enabled.newValue === true) injectIntoAllTabs();
});
chrome.runtime.onInstalled.addListener(function () {
  chrome.storage.local.get(['enabled', 'minimized', 'pos', 'dock', 'balloonSize', 'assistantName', 'assistantNameSet'], function (res) {
    var patch = {};
    var fresh = typeof res.enabled !== 'boolean' && typeof res.minimized !== 'boolean' &&
      !res.pos && !res.dock && !res.balloonSize;
    if (fresh) {
      // Instalação nova: o nome do Muse é obrigatório antes de ativar.
      patch.enabled = false;
      patch.assistantNameSet = false;
    } else {
      if (typeof res.enabled !== 'boolean') patch.enabled = true;
      if (typeof res.minimized !== 'boolean') patch.minimized = false;
      if (!res.assistantName) { patch.assistantName = 'Muse'; patch.assistantNameSet = true; }
    }
    if (Object.keys(patch).length) chrome.storage.local.set(patch);
  });

  injectIntoAllTabs();
});

// Roda DENTRO da aba do Muse: acha o botão de aceitar/negar do pedido e clica.
// Função autocontida — não usa nada fora dela. Só roda quando o usuário
// clica em Aceitar/Negar no balão; nunca clica sozinha.
function clickApprovalInPage(args) {
  function vis(el) {
    if (!el) return false;
    var r = el.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    var cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none';
  }
  var acceptRe = /aprovar|permitir|aceitar|confirmar|^sim$/i;
  var denyRe = /negar|recusar|rejeitar|cancelar|^n(ã|a)o$/i;
  var re = args.decision === 'accept' ? acceptRe : denyRe;
  var snippet = String(args.text || '').slice(0, 60);
  var buttons = Array.prototype.slice.call(document.querySelectorAll('button, [role="button"]'));
  var inCard = [];
  var anywhere = [];
  buttons.forEach(function (b) {
    if (!vis(b)) return;
    var label = String(b.textContent || '').replace(/\s+/g, ' ').trim();
    if (!re.test(label)) return;
    anywhere.push(b);
    var node = b;
    for (var i = 0; i < 8 && node; i++) {
      node = node.parentElement;
      if (!node) break;
      if (snippet && String(node.textContent || '').indexOf(snippet) !== -1) { inCard.push(b); break; }
    }
  });
  var target = inCard[0] || anywhere[0];
  if (!target) return { ok: false, reason: 'button-not-found' };
  target.click();
  return { ok: true, label: String(target.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40) };
}

function handleApprovalDecision(message, sendResponse) {
  var id = message.id;
  var decision = message.decision === 'deny' ? 'deny' : 'accept';
  chrome.storage.local.get('musePendingApprovals', function (res) {
    var list = (res && res.musePendingApprovals) || [];
    var ap = null;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) { ap = list[i]; break; }
    if (!ap) { sendResponse({ ok: false, reason: 'approval-not-found' }); return; }
    chrome.tabs.query({ url: ['https://muse.ai/*', 'https://www.muse.ai/*'] }, function (tabs) {
      var tab = null;
      (tabs || []).forEach(function (t) { if (t.active) tab = t; });
      if (!tab) tab = (tabs && tabs[0]) || null;
      if (!tab) { sendResponse({ ok: false, reason: 'no-muse-tab' }); return; }
      chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: clickApprovalInPage,
        args: [{ text: ap.text || '', decision: decision }]
      }, function (results) {
        if (chrome.runtime.lastError) { sendResponse({ ok: false, reason: 'inject-failed' }); return; }
        var r = results && results[0] && results[0].result;
        if (r && r.ok) {
          chrome.storage.local.get('musePendingApprovals', function (res2) {
            var l2 = (res2 && res2.musePendingApprovals) || [];
            chrome.storage.local.set({ musePendingApprovals: l2.filter(function (a) { return a.id !== id; }) });
          });
          sendResponse({ ok: true, label: r.label });
        } else {
          sendResponse({ ok: false, reason: (r && r.reason) || 'click-failed' });
        }
      });
    });
  });
}

chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
  if (message && message.type === 'muse-approval-decide') {
    handleApprovalDecision(message, sendResponse);
    return true;
  }
  if (message && message.type === 'muse-message-send') {
    chrome.tabs.query({ url: ['https://muse.ai/*', 'https://www.muse.ai/*'] }, function (tabs) {
      var tab = null;
      (tabs || []).forEach(function (t) { if (t.active) tab = t; });
      if (!tab) tab = (tabs && tabs[0]) || null;
      // Não foca nem troca de aba: a entrega acontece por trás, pelo
      // storage. Só abre uma aba nova (em segundo plano) se não existir
      // nenhuma aba do Muse aberta.
      if (!tab) {
        chrome.tabs.create({ url: 'https://muse.ai', active: false });
      }
    });
    sendResponse({ ok: true });
    return;
  }
  if (!message || (message.type !== 'muse-status' && message.type !== 'muse-status-clear')) return;
  var tabId = sender && sender.tab && sender.tab.id;
  if (typeof tabId !== 'number' || !isMuseUrl(sender.url || (sender.tab && sender.tab.url))) {
    sendResponse({ ok: false });
    return;
  }
  handleStatusMessage(message, tabId, sendResponse);
  return true;
});

function handleStatusMessage(message, tabId, sendResponse) {
  if (!message || (message.type !== 'muse-status' && message.type !== 'muse-status-clear')) {
    sendResponse({ ok: false });
    return;
  }
  if (message.type === 'muse-status-clear') {
    clearLiveFromTab(tabId);
    sendResponse({ ok: true });
    return;
  }

  // Aceita de TODAS as abas muse.ai, mesmo em segundo plano, e guarda
  // o status de cada uma. O balao mostra a soma: qualquer conversa
  // trabalhando acende o balao, nao so a aba ativada por ultimo.
  var working = message.working === true;
  var media = working && message.media === true;
  var text = working ? String(message.text || '').trim().slice(0, 160) : 'Pronto';
  if (working && !text) {
    sendResponse({ ok: false });
    return;
  }
  statusByTab[tabId] = {
    text: text,
    working: working,
    media: media,
    updatedAt: Date.now(),
    sourceTabId: tabId
  };
  publishAggregate();
  sendResponse({ ok: true });
}

chrome.tabs.onRemoved.addListener(function (tabId) {
  clearLiveFromTab(tabId);
  // Sem aba do Muse aberta, não há cartão pra espelhar — limpa os pedidos.
  chrome.tabs.query({ url: ['https://muse.ai/*', 'https://www.muse.ai/*'] }, function (tabs) {
    if (!tabs || !tabs.length) chrome.storage.local.remove('musePendingApprovals');
  });
});

chrome.tabs.onUpdated.addListener(function (tabId, changeInfo, tab) {
  if (changeInfo.url && !isMuseUrl(changeInfo.url)) clearLiveFromTab(tabId);
});
