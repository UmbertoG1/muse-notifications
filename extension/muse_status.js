// Reads the visible activity text from Muse's rendered page. It does not
// inspect network traffic, cookies, tokens, or other session credentials.
(function () {
  'use strict';

  if (window.top !== window || !/^https?:$/.test(location.protocol)) return;
  // Cada versão assume o lugar da anterior: o observador velho se desliga
  // sozinho quando vê outro id — sem precisar recarregar a aba.
  var myId = 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  window.__museNotificationsStatusObserver = myId;

  // Nome do assistente: vem do pop-up (obrigatório na primeira instalação).
  // Padrão Muse pra instalação antiga sem o campo salvo.
  var NAME = 'Muse';
  var AUTO_ACCEPT = false;
  try {
    chrome.storage.local.get(['assistantName', 'autoAccept'], function (res) {
      if (res && typeof res.assistantName === 'string' && res.assistantName.trim()) NAME = res.assistantName.trim();
      if (res) AUTO_ACCEPT = res.autoAccept === true;
    });
    chrome.storage.onChanged.addListener(function (changes, area) {
      if (area === 'local' && changes.assistantName && typeof changes.assistantName.newValue === 'string' && changes.assistantName.newValue.trim()) {
        NAME = changes.assistantName.newValue.trim();
      }
      if (area === 'local' && changes.autoAccept) AUTO_ACCEPT = changes.autoAccept.newValue === true;
    });
  } catch (e) {}
  var DEBOUNCE_MS = 80;
  var HEARTBEAT_MS = 2000;
  var lastSignature = null;
  var lastIdleSentAt = 0;
  var debounceTimer = 0;

  // Só vale como atividade se o texto parecer um passo do trabalho
  // (gerúndio, 'aprovação', etc.). Sem isso, qualquer resto ao lado do
  // nome — hora, '•', título da conversa — virava 'trabalhando' pra
  // sempre, e o balão nunca caía pro idle.
  var ACTIVITY_RE = /(ndo|ing)\b|aprova|precisa de|andamento|progresso|em curso/i;
  // Vídeo do orbe: qualquer "Gerando..." (não precisa ser mídia) ou
  // geração de áudio/vídeo/imagem. Se o chat só mostrar um
  // "Processando..." genérico, não dá pra distinguir.
  var MEDIA_RE = /gerando|generating|áudio|audio|vídeo|video|imagem|image|foto|música|music|narra|clipe|elevenlabs|suno/i;
  function isActivityText(value) {
    return !!value && ACTIVITY_RE.test(value);
  }

  function visible(el) {
    if (!(el instanceof Element) || el.closest('#muse-notifications-host')) return false;
    var style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
    var rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.right > 0 &&
      rect.top < innerHeight && rect.left < innerWidth;
  }

  function textOf(el) {
    return String(el.innerText || el.textContent || el.getAttribute('aria-label') || '')
      .replace(/\u00a0/g, ' ')
      .replace(/[ \t]+/g, ' ')
      .split('\n').map(function (line) { return line.trim(); })
      .filter(Boolean).join('\n').trim();
  }

  function cleanActivity(value) {
    var text = String(value || '').replace(/[✨✦✧⭐️🌟]/g, '');
    var nameLower = NAME.toLocaleLowerCase();
    if (nameLower) {
      var lower = text.toLocaleLowerCase();
      var idx;
      while ((idx = lower.indexOf(nameLower)) !== -1) {
        text = text.slice(0, idx) + ' ' + text.slice(idx + NAME.length);
        lower = text.toLocaleLowerCase();
      }
    }
    return text
      .split('\n').map(function (line) { return line.trim(); })
      .filter(function (line) {
        return line && !/^(status|atividade|trabalhando|working)$/i.test(line);
      }).join(' ').replace(/\s+/g, ' ').trim();
  }

  function smallestVisibleTextElements(predicate, maxLength) {
    var all = document.body ? document.body.querySelectorAll('*') : [];
    var candidates = [];
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      var raw = String(el.textContent || '');
      if (!raw || raw.length > maxLength || !predicate(raw)) continue;
      if (!visible(el)) continue;
      var value = textOf(el);
      if (!value || value.length > maxLength || !predicate(value)) continue;
      var childHasMatch = false;
      for (var j = 0; j < el.children.length; j++) {
        var child = el.children[j];
        var childText = String(child.textContent || '');
        if (childText && childText.length <= maxLength && predicate(childText) && visible(child)) {
          childHasMatch = true;
          break;
        }
      }
      if (!childHasMatch) candidates.push({ element: el, text: value });
    }
    return candidates;
  }

  function readActivity() {
    if (!document.body) return '';

    // The chat status card names the assistant and places its current step
    // beside or below the name. Select the smallest matching visible element,
    // so hashed React class names are never needed.
    var named = smallestVisibleTextElements(function (value) {
      return value.toLocaleLowerCase().indexOf(NAME.toLocaleLowerCase()) !== -1;
    }, 220);
    var activities = [];
    for (var i = 0; i < named.length; i++) {
      var value = named[i].text;
      var index = value.toLocaleLowerCase().indexOf(NAME.toLocaleLowerCase());
      var activity = cleanActivity(value.slice(0, index) + ' ' + value.slice(index + NAME.length));
      if (activity && activity.length <= 160 && isActivityText(activity)) activities.push(activity);
    }
    if (activities.length) return activities.sort(function (a, b) { return a.length - b.length; })[0];

    // Fallback for the compact activity pill by the avatar.
    var sparkles = smallestVisibleTextElements(function (value) {
      return /[✨✦✧⭐️🌟]/.test(value);
    }, 180);
    for (var k = 0; k < sparkles.length; k++) {
      var pillText = cleanActivity(sparkles[k].text);
      if (pillText && pillText.length <= 160 && isActivityText(pillText)) return pillText;
    }
    return '';
  }

  function publish() {
    if (window.__museNotificationsStatusObserver !== myId) {
      try { observer.disconnect(); } catch (e) {}
      try { clearInterval(heartbeatTimer); } catch (e) {}
      return;
    }
    // Publica mesmo com a aba em segundo plano: o balão nas outras abas
    // precisa acompanhar o chat. A página continua recebendo as mudanças
    // pelo WebSocket e o MutationObserver dispara mesmo oculta.
    var activity = readActivity();
    var media = !!activity && MEDIA_RE.test(activity);
    var next = activity
      ? { type: 'muse-status', text: activity, working: true, media: media }
      : { type: 'muse-status', text: 'Pronto', working: false, media: false };
    var signature = next.working ? 'working:' + next.text : 'idle';
  var now = Date.now();
  var shouldSend = signature !== lastSignature || next.working ||
    (!next.working && now - lastIdleSentAt > 4000);
    if (shouldSend) {
      lastSignature = signature;
      if (!next.working) lastIdleSentAt = now;
      send(next);
    }
    scanApprovals();
  }

  var APPROVE_RE = /aprovar|permitir|aceitar|confirmar/i;
  var DENY_RE = /negar|recusar|rejeitar|cancelar/i;
  var lastApprovalsJson = '';

  function hashStr(s) {
    var h = 0;
    for (var i = 0; i < s.length; i++) { h = ((h << 5) - h + s.charCodeAt(i)) | 0; }
    return (h >>> 0).toString(36);
  }

  function isDecisionButton(el) {
    var label = String(el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!label || label.length > 40) return null;
    var low = label.toLocaleLowerCase();
    if (APPROVE_RE.test(label) || low === 'sim') return 'accept';
    if (DENY_RE.test(label) || low === 'não' || low === 'nao') return 'deny';
    return null;
  }

  // Só o título do pedido: a primeira frase do cartão. O resto (detalhes,
  // descrição) fica no chat — no balão não cabe o textão.
  function approvalTitle(text) {
    var t = (text || '').replace(/\s+/g, ' ').trim();
    var m = t.match(/^(.+?[.?!])(\s|$)/);
    if (m) t = m[1];
    if (t.length > 90) t = t.slice(0, 90).replace(/\s+\S*$/, '') + '…';
    return t;
  }

  // Cartão de aprovação = ancestral que tem o par aceitar+negar visível.
  // Só lê texto e rótulos de botão — nunca classe CSS, cookie ou token.
  // Com aceitar automático ligado, clica no Aceitar direto e não guarda
  // no balão. Se o clique falhar, o cartão volta a aparecer no balão
  // depois de 15s pra aceitar manual.
  function scanApprovals() {
    try {
      var els = document.body ? document.body.querySelectorAll('button, [role="button"]') : [];
      var cards = [];
      for (var i = 0; i < els.length; i++) {
        var b = els[i];
        if (!isDecisionButton(b) || !visible(b)) continue;
        var node = b.parentElement;
        var card = null;
        for (var depth = 0; depth < 8 && node; depth++) {
          var hasAccept = false, hasDeny = false;
          var btns = node.querySelectorAll('button, [role="button"]');
          for (var j = 0; j < btns.length; j++) {
            if (!visible(btns[j])) continue;
            var kind = isDecisionButton(btns[j]);
            if (kind === 'accept') hasAccept = true;
            if (kind === 'deny') hasDeny = true;
          }
          if (hasAccept && hasDeny && textOf(node).length >= 20) { card = node; break; }
          node = node.parentElement;
        }
        if (!card) continue;
        if (cards.indexOf(card) !== -1) continue;
        cards.push(card);
      }
      var found = [];
      var seen = {};
      cards.forEach(function (card) {
        if (card.__museAutoAccepted) return;
        var desc = textOf(card);
        Array.prototype.slice.call(card.querySelectorAll('button, [role="button"]')).forEach(function (bb) {
          var bl = String(bb.textContent || '').replace(/\s+/g, ' ').trim();
          if (bl) desc = desc.split(bl).join(' ');
        });
        desc = desc.replace(/\s+/g, ' ').trim();
        if (desc.length < 20) return;
        desc = approvalTitle(desc);
        var id = 'ap-' + hashStr(desc);
        if (seen[id]) return;
        seen[id] = true;
        if (AUTO_ACCEPT) {
          var acceptBtn = null;
          Array.prototype.slice.call(card.querySelectorAll('button, [role="button"]')).forEach(function (bb) {
            if (!acceptBtn && visible(bb) && isDecisionButton(bb) === 'accept') acceptBtn = bb;
          });
          if (acceptBtn) {
            card.__museAutoAccepted = true;
            setTimeout(function () { try { delete card.__museAutoAccepted; } catch (e) {} }, 15000);
            acceptBtn.click();
            return;
          }
        }
        found.push({ id: id, text: desc, detectedAt: Date.now() });
      });
      var json = JSON.stringify(found);
      if (json !== lastApprovalsJson) {
        lastApprovalsJson = json;
        try { chrome.storage.local.set({ musePendingApprovals: found }); } catch (e) {}
      }
    } catch (e) { /* nunca quebra a leitura do status */ }
  }

  // Porta persistente com o background: aba em segundo plano tem o
  // setInterval estrangulado pelo Edge (2s vira 1min) e o status
  // parava de atualizar. Com a porta aberta, o background pede a
  // leitura a cada 2s pelo alarme dele, que nao e estrangulado.
  var port = null;
  function connectPort() {
    try {
      port = chrome.runtime.connect({ name: 'muse-status-reader' });
      port.onMessage.addListener(function (msg) {
        if (msg && msg.type === 'muse-read-now') publish();
      });
      port.onDisconnect.addListener(function () {
        void chrome.runtime.lastError;
        port = null;
        setTimeout(connectPort, 2000);
      });
    } catch (e) {
      port = null;
      setTimeout(connectPort, 5000);
    }
  }
  connectPort();

  function send(message) {
    // Pela porta quando ela esta aberta; sendMessage como reserva.
    if (port) {
      try { port.postMessage(message); return; } catch (e) { port = null; }
    }
    try {
      chrome.runtime.sendMessage(message, function () {
        void chrome.runtime.lastError;
      });
    } catch (e) { /* extension unavailable in this page */ }
  }

  function scheduleScan() {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(publish, DEBOUNCE_MS);
  }

  var observer = new MutationObserver(scheduleScan);
  if (document.documentElement) {
    observer.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true });
  }
  document.addEventListener('visibilitychange', scheduleScan, true);
  window.addEventListener('focus', scheduleScan, true);
  window.addEventListener('blur', scheduleScan, true);
  var heartbeatTimer = setInterval(publish, HEARTBEAT_MS);
  publish();

  // --- Mandar mensagem pelo balão: preenche a caixa do chat e envia. ---
  var deliverBusy = false;

  function composerText(el) {
    if (!el) return '';
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') return el.value || '';
    return el.textContent || '';
  }

  function findComposer() {
    var tas = document.querySelectorAll('textarea:not([disabled])');
    for (var i = 0; i < tas.length; i++) if (visible(tas[i])) return tas[i];
    var eds = document.querySelectorAll('[contenteditable="true"]');
    for (var j = 0; j < eds.length; j++) if (visible(eds[j])) return eds[j];
    var tbs = document.querySelectorAll('[role="textbox"]');
    for (var k = 0; k < tbs.length; k++) if (visible(tbs[k])) return tbs[k];
    return null;
  }

  function setComposerText(el, text) {
    el.focus();
    var cur = composerText(el);
    var full = cur ? cur + '\n' + text : text;
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
      var proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
      var setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
      setter.call(el, full);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    } else {
      try {
        var sel = window.getSelection();
        sel.selectAllChildren(el);
        sel.collapseToEnd();
        document.execCommand('insertText', false, full.slice(cur.length));
      } catch (e) {
        el.textContent = full;
      }
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }

  function trySubmitComposer(el) {
    var root = (el.closest && el.closest('form')) || el.parentElement;
    var btn = null;
    if (root) {
      btn = root.querySelector('button[type="submit"], button[aria-label*="enviar" i], button[aria-label*="send" i]');
    }
    if (!btn) {
      var subs = document.querySelectorAll('button[type="submit"]');
      for (var i = 0; i < subs.length; i++) if (visible(subs[i])) { btn = subs[i]; break; }
    }
    if (btn && !btn.disabled) { btn.click(); return; }
    ['keydown', 'keypress', 'keyup'].forEach(function (type) {
      el.dispatchEvent(new KeyboardEvent(type, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
    });
  }

  function deliverPendingMessage() {
    if (deliverBusy) return;
    try {
      chrome.storage.local.get('musePendingMessage', function (res) {
        var pm = res && res.musePendingMessage;
        if (!pm || !pm.text) return;
        deliverBusy = true;
        try { chrome.storage.local.remove('musePendingMessage', function () {}); } catch (e) {}
        var composer = findComposer();
        if (!composer) {
          try { chrome.storage.local.set({ museMessageResult: { status: 'nocomposer', at: Date.now() } }); } catch (e2) {}
          setTimeout(function () { deliverBusy = false; }, 1000);
          return;
        }
        setComposerText(composer, pm.text);
        setTimeout(function () {
          trySubmitComposer(composer);
          setTimeout(function () {
            var status = composerText(composer).trim() ? 'ready' : 'sent';
            try { chrome.storage.local.set({ museMessageResult: { status: status, at: Date.now() } }); } catch (e3) {}
            setTimeout(function () { deliverBusy = false; }, 1000);
          }, 900);
        }, 400);
      });
    } catch (e) { deliverBusy = false; }
  }

  try {
    chrome.storage.onChanged.addListener(function (changes, area) {
      if (area === 'local' && changes.musePendingMessage) deliverPendingMessage();
    });
  } catch (e) {}
  setTimeout(deliverPendingMessage, 1500);
})();
