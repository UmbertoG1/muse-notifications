// Muse Notifications — balão flutuante do Muse.
// Só roda no frame principal. Lê o status de um servidor local no PC
// (http://127.0.0.1:8767/status) que o Muse atualiza enquanto trabalha.
// Minimizado: círculo + nome embaixo; trabalhando, a atividade aparece
// no lugar do nome, igual no chat.
(function () {
  'use strict';
  if (window.top !== window) return;
  // Na tela do Muse o balão não aparece: o próprio chat já mostra
  // o status e os pedidos — não precisa ter dois. O leitor de status
  // (muse_status.js) continua rodando lá pra alimentar as outras abas.
  if (/^https?:\/\/(www\.)?muse\.ai(\/|$)/i.test(location.href)) return;
  // Assume o balão antigo (de versão anterior) em vez de desistir: remove
  // o balão velho e constrói o novo — sem precisar recarregar a aba.
  var INSTANCE_ID = 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  window.__museNotificationsBalloon = INSTANCE_ID;
  var oldHost = document.getElementById('muse-notifications-host');
  if (oldHost) oldHost.remove();

  var STATUS_URL = 'http://127.0.0.1:8767/status';
  var POLL_MS = 3000;
  var FETCH_TIMEOUT_MS = 2000;
  // 20s: aba do Muse em segundo plano tem o timer estrangulado pelo
  // Edge (heartbeat de 2s pode virar 1min). Com 7s o balao caia pra
  // offline direto mesmo com tudo funcionando.
  var LIVE_STATUS_TTL_MS = 20000;

  var host = document.createElement('div');
  host.id = 'muse-notifications-host';
  host.style.cssText = 'position:fixed;right:18px;bottom:18px;z-index:2147483647;' +
    'font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;';
  var shadow = host.attachShadow({ mode: 'open' });

  var MASCOT_URL = '';
  try { MASCOT_URL = chrome.runtime.getURL('mascote.png'); } catch (e) { MASCOT_URL = ''; }

  var VIDEO_URL = '';
  try { VIDEO_URL = chrome.runtime.getURL('mascote-trabalhando.mp4'); } catch (e) { VIDEO_URL = ''; }

  var IDLE_VIDEO_URL = '';
  try { IDLE_VIDEO_URL = chrome.runtime.getURL('mascote-idle.mp4'); } catch (e) { IDLE_VIDEO_URL = ''; }

  // Vídeo do orbe: só quando está gerando áudio, vídeo ou imagem.
  var MEDIA_VIDEO_URL = '';
  try { MEDIA_VIDEO_URL = chrome.runtime.getURL('mascote-midia.mp4'); } catch (e) { MEDIA_VIDEO_URL = ''; }

  var style = document.createElement('style');
  style.textContent = [
    '*{box-sizing:border-box;margin:0;padding:0}',
    '.card{position:relative;width:216px;background:#1e1e22;border:1px solid #333338;',
    ' border-radius:18px;box-shadow:0 10px 32px rgba(0,0,0,.55);color:#fff;',
    ' padding:38px 14px 12px;text-align:center;cursor:grab;user-select:none}',
    '.card:active{cursor:grabbing}',
    '.mascot{position:absolute;top:-32px;left:50%;transform:translateX(-50%);',
    ' width:64px;height:64px;border-radius:50%;border:3px solid #2c2c31;',
    ' background:#000;object-fit:cover;cursor:pointer;display:block}',
    '.mascot-video{position:absolute;top:-32px;left:50%;transform:translateX(-50%);',
    ' width:64px;height:64px;border-radius:50%;border:3px solid #2c2c31;',
    ' background:#000;object-fit:cover;display:block}',
    '.mascot-idle-video{position:absolute;top:-32px;left:50%;transform:translateX(-50%);',
    ' width:64px;height:64px;border-radius:50%;border:3px solid #2c2c31;',
    ' background:#000;object-fit:cover;display:block}',
    '.mascot-media-video{position:absolute;top:-32px;left:50%;transform:translateX(-50%);',
    ' width:64px;height:64px;border-radius:50%;border:3px solid #2c2c31;',
    ' background:#000;object-fit:cover;display:block}',
    '.dot{position:absolute;top:-28px;left:calc(50% + 18px);width:13px;height:13px;',
    ' border-radius:50%;background:#3ddc84;border:2px solid #1e1e22}',
    '.dot.off{background:#8a8a8e}',
    '.name{font-size:15px;font-weight:700;line-height:1.2}',
    '.status{margin-top:6px;font-size:13px;line-height:1.35;color:#c9c9cf;',
    ' min-height:18px;word-wrap:break-word}',
    '.status .spark{margin-right:4px}',
    '.corner-btns{position:absolute;top:8px;right:8px;display:flex;gap:4px}',
    '.corner{width:18px;height:18px;border-radius:50%;border:0;background:#2c2c31;color:#8a8a8e;',
    ' font-size:11px;line-height:1;cursor:pointer;font-family:inherit;padding:0;',
    ' display:flex;align-items:center;justify-content:center;transition:transform .12s,background .12s,color .12s}',
    '.corner:hover{transform:scale(1.25);background:#3a3a40;color:#fff}',
    '.card:not(.hidden) .corner{animation:growIn .18s ease-out}',
    '@keyframes growIn{from{transform:scale(.4);opacity:0}to{transform:scale(1);opacity:1}}',
    '.msg-row{display:flex;gap:6px;margin-top:10px}',
    '.msg-input{flex:1;background:#1c1c20;color:#fff;border:1px solid #2c2c31;border-radius:999px;',
    ' padding:7px 12px;font-size:12px;font-family:inherit;outline:none;min-width:0}',
    '.msg-input:focus{border-color:#6c5ce7}',
    '.msg-input::placeholder{color:#8a8a8e}',
    '.msg-send{width:32px;height:32px;border-radius:50%;border:0;background:#6c5ce7;color:#fff;',
    ' font-size:14px;cursor:pointer;flex:none}',
    '.msg-send:hover{background:#7d6ef0}',
    '.msg-status{font-size:11px;color:#8a8a8e;margin-top:6px;text-align:center}',
    '.mini-wrap{display:flex;flex-direction:column;align-items:center;gap:6px;cursor:grab;user-select:none}',
    '.mini-wrap:active{cursor:grabbing}',
    '.mini{width:64px;height:64px;border-radius:50%;border:3px solid #2c2c31;',
    ' background:#000;box-shadow:0 10px 32px rgba(0,0,0,.55);cursor:pointer;position:relative}',
    '.mini img{width:100%;height:100%;border-radius:50%;object-fit:cover;display:block}',
    '.mini video{position:absolute;top:0;left:0;width:100%;height:100%;border-radius:50%;object-fit:cover;display:block}',
    '.mini .dot{top:2px;left:auto;right:0}',
    '.mini-label{background:#1e1e22;border:1px solid #333338;color:#fff;border-radius:999px;',
    ' padding:4px 12px;font-size:12px;font-weight:700;max-width:230px;white-space:nowrap;',
    ' overflow:hidden;text-overflow:ellipsis;box-shadow:0 6px 20px rgba(0,0,0,.5);text-align:center}',
    '.mini-label.work{font-weight:400;color:#c9c9cf}',
    '.hidden{display:none!important}',
    '.approval{margin-top:10px;background:#2c2c31;border:1px solid #f5a623;',
    ' border-radius:12px;padding:10px;text-align:left}',
    '.appr-title{font-size:12px;font-weight:700;color:#f5c542;margin-bottom:6px}',
    '.appr-text{font-size:12px;line-height:1.4;color:#e8e8ea;',
    ' word-wrap:break-word;max-height:36px;overflow:hidden}',
    '.appr-btns{display:flex;gap:8px;margin-top:8px}',
    '.appr-btns button{flex:1;border:0;border-radius:999px;padding:6px 0;',
    ' font-size:12px;font-weight:700;cursor:pointer;font-family:inherit}',
    '.appr-btns .accept{background:#3ddc84;color:#062b16}',
    '.appr-btns .deny{background:#3a3a40;color:#fff}',
    '.appr-btns button:disabled{opacity:.5;cursor:default}',
    '.appr-result{font-size:11px;color:#8a8a8e;margin-top:6px}'
  ].join('\n');

  var card = document.createElement('div');
  card.className = 'card';
  card.innerHTML =
    '<img class="mascot" alt="Muse" title="Abrir o Muse">' +
    '<video class="mascot-media-video hidden" muted loop playsinline preload="auto"></video>' +
    '<video class="mascot-video hidden" muted loop playsinline preload="auto"></video>' +
    '<video class="mascot-idle-video hidden" muted loop playsinline preload="auto"></video>' +
    '<span class="dot" title="status"></span>' +
    '<div class="name">Muse</div>' +
    '<div class="status"><span class="spark">✨</span><span class="txt">Conectando…</span></div>' +
    '<div class="approval hidden"><div class="appr-title">🔔 Pedido de aprovação</div><div class="appr-list"></div></div>' +
    '<div class="msg-row"><input class="msg-input" type="text" placeholder="digite aqui..." maxlength="500">' +
    '<button class="msg-send" title="Enviar">➤</button></div>' +
    '<div class="msg-status hidden"></div>' +
    '<div class="corner-btns"><button class="corner min" title="Minimizar">−</button>' +
    '<button class="corner close" title="Fechar">×</button></div>';

  var miniWrap = document.createElement('div');
  miniWrap.className = 'mini-wrap hidden';
  miniWrap.innerHTML =
    '<div class="mini"><img alt="Muse"><video class="work hidden" muted loop playsinline preload="auto"></video><video class="media hidden" muted loop playsinline preload="auto"></video><video class="idle hidden" muted loop playsinline preload="auto"></video><span class="dot" title="status"></span></div>' +
    '<div class="mini-label">Muse</div>';

  var scaler = document.createElement('div');
  scaler.appendChild(card);
  scaler.appendChild(miniWrap);
  shadow.appendChild(style);
  shadow.appendChild(scaler);
  document.documentElement.appendChild(host);

  var mascotImg = card.querySelector('.mascot');
  var miniImg = miniWrap.querySelector('.mini img');
  if (MASCOT_URL) { mascotImg.src = MASCOT_URL; miniImg.src = MASCOT_URL; }
  var mascotVideo = card.querySelector('.mascot-video');
  var mascotIdleVideo = card.querySelector('.mascot-idle-video');
  var miniVideo = miniWrap.querySelector('.mini video.work');
  var miniIdleVideo = miniWrap.querySelector('.mini video.idle');
  if (VIDEO_URL) { mascotVideo.src = VIDEO_URL; miniVideo.src = VIDEO_URL; }
  if (IDLE_VIDEO_URL) { mascotIdleVideo.src = IDLE_VIDEO_URL; miniIdleVideo.src = IDLE_VIDEO_URL; }
  var mascotMediaVideo = card.querySelector('.mascot-media-video');
  var miniMediaVideo = miniWrap.querySelector('.mini video.media');
  if (MEDIA_VIDEO_URL) { mascotMediaVideo.src = MEDIA_VIDEO_URL; miniMediaVideo.src = MEDIA_VIDEO_URL; }
  var dotCard = card.querySelector('.dot');
  var dotMini = miniWrap.querySelector('.mini .dot');
  var txtEl = card.querySelector('.txt');
  var miniLabel = miniWrap.querySelector('.mini-label');
  var nameEl = card.querySelector('.name');
  var displayName = 'Muse';

  var state = { enabled: true, minimized: false, side: 'right', dockTop: null, size: 'm' };
  var lastStatus = '';
  var fallbackStatus = { text: 'Conectando…', online: false, working: false };
  var liveStatus = null;
  var pendingApprovals = [];

  function renderCurrentStatus() {
    var fresh = liveStatus && Number.isFinite(Number(liveStatus.updatedAt)) &&
      Date.now() - Number(liveStatus.updatedAt) <= LIVE_STATUS_TTL_MS;
    if (fresh) {
      setStatus(liveStatus.working ? String(liveStatus.text || 'Processando…') : 'Pronto', true, !!liveStatus.working, !!liveStatus.media);
      return;
    }
    setStatus(fallbackStatus.text, fallbackStatus.online, fallbackStatus.working, false);
  }

  var SIZE_SCALE = { s: 0.8, m: 1, l: 1.25 };

  // Fixo na lateral: gruda na borda esquerda ou direita, na altura escolhida.
  function applyDock() {
    if (state.dockTop === null || state.dockTop === undefined) {
      state.dockTop = Math.max(36, (window.innerHeight - host.getBoundingClientRect().height) / 2);
    }
    var scale = SIZE_SCALE[state.size] || 1;
    scaler.style.transform = 'scale(' + scale + ')';
    scaler.style.transformOrigin = state.side === 'right' ? 'top right' : 'top left';
    host.style.top = state.dockTop + 'px';
    host.style.transform = 'none';
    host.style.bottom = 'auto';
    if (state.side === 'right') {
      host.style.right = '0px';
      host.style.left = 'auto';
    } else {
      host.style.left = '0px';
      host.style.right = 'auto';
    }
  }

  function applyState() {
    host.style.display = state.enabled ? 'block' : 'none';
    card.classList.toggle('hidden', state.minimized);
    miniWrap.classList.toggle('hidden', !state.minimized);
  }

  // No balão aberto: nome em cima, atividade embaixo (some quando idle).
  // Minimizado: nome embaixo do círculo; trabalhando, a atividade
  // aparece no lugar do nome, igual no chat.
  function setStatus(text, online, working, media) {
    txtEl.textContent = text;
    dotCard.classList.toggle('off', !online);
    dotMini.classList.toggle('off', !online);
    card.querySelector('.status').style.display = (online && !working) ? 'none' : '';
    if (pendingApprovals.length) {
      miniLabel.textContent = '🔔 Pedido esperando' + (pendingApprovals.length > 1 ? ' (' + pendingApprovals.length + ')' : '');
      miniLabel.classList.add('work');
    } else if (online && working) {
      miniLabel.textContent = '✨ ' + text;
      miniLabel.classList.add('work');
    } else {
      miniLabel.textContent = displayName;
      miniLabel.classList.remove('work');
    }
    var showMedia = online && working && !!media && !!MEDIA_VIDEO_URL;
    var showWork = online && working && !showMedia && !!VIDEO_URL;
    var showIdle = !working && !!IDLE_VIDEO_URL;
    mascotMediaVideo.classList.toggle('hidden', !showMedia);
    miniMediaVideo.classList.toggle('hidden', !showMedia);
    mascotVideo.classList.toggle('hidden', !showWork);
    mascotImg.classList.toggle('hidden', showWork || showIdle || showMedia);
    miniVideo.classList.toggle('hidden', !showWork);
    miniImg.classList.toggle('hidden', showWork || showIdle || showMedia);
    mascotIdleVideo.classList.toggle('hidden', !showIdle);
    miniIdleVideo.classList.toggle('hidden', !showIdle);
    if (showMedia) {
      try { var p0 = mascotMediaVideo.play(); if (p0 && p0.catch) p0.catch(function () {}); } catch (e) {}
      try { var p0b = miniMediaVideo.play(); if (p0b && p0b.catch) p0b.catch(function () {}); } catch (e) {}
      try { mascotVideo.pause(); } catch (e) {}
      try { miniVideo.pause(); } catch (e) {}
      try { mascotIdleVideo.pause(); } catch (e) {}
      try { miniIdleVideo.pause(); } catch (e) {}
    } else if (showWork) {
      try { var p1 = mascotVideo.play(); if (p1 && p1.catch) p1.catch(function () {}); } catch (e) {}
      try { var p2 = miniVideo.play(); if (p2 && p2.catch) p2.catch(function () {}); } catch (e) {}
      try { mascotMediaVideo.pause(); } catch (e) {}
      try { miniMediaVideo.pause(); } catch (e) {}
      try { mascotIdleVideo.pause(); } catch (e) {}
      try { miniIdleVideo.pause(); } catch (e) {}
    } else if (showIdle) {
      try { mascotVideo.pause(); } catch (e) {}
      try { miniVideo.pause(); } catch (e) {}
      try { mascotMediaVideo.pause(); } catch (e) {}
      try { miniMediaVideo.pause(); } catch (e) {}
      try { var p3 = mascotIdleVideo.play(); if (p3 && p3.catch) p3.catch(function () {}); } catch (e) {}
      try { var p4 = miniIdleVideo.play(); if (p4 && p4.catch) p4.catch(function () {}); } catch (e) {}
    } else {
      try { mascotVideo.pause(); } catch (e) {}
      try { miniVideo.pause(); } catch (e) {}
      try { mascotMediaVideo.pause(); } catch (e) {}
      try { miniMediaVideo.pause(); } catch (e) {}
      try { mascotIdleVideo.pause(); } catch (e) {}
      try { miniIdleVideo.pause(); } catch (e) {}
    }
    if (online && text !== lastStatus) {
      lastStatus = text;
      try {
        chrome.storage.local.set({ lastStatus: { status: text, at: Date.now() } });
      } catch (e) { /* sem storage, segue */ }
    }
  }

  function renderApprovals() {
    var box = card.querySelector('.approval');
    var list = card.querySelector('.appr-list');
    if (!pendingApprovals.length) { box.classList.add('hidden'); list.innerHTML = ''; return; }
    box.classList.remove('hidden');
    list.innerHTML = '';
    pendingApprovals.slice(0, 3).forEach(function (ap) {
      var item = document.createElement('div');
      var t = document.createElement('div');
      t.className = 'appr-text';
      t.textContent = ap.text;
      var btns = document.createElement('div');
      btns.className = 'appr-btns';
      var ok = document.createElement('button');
      ok.className = 'accept'; ok.textContent = 'Aceitar';
      var no = document.createElement('button');
      no.className = 'deny'; no.textContent = 'Negar';
      ok.addEventListener('click', function () { decideApproval(ap.id, 'accept', item); });
      no.addEventListener('click', function () { decideApproval(ap.id, 'deny', item); });
      btns.appendChild(ok); btns.appendChild(no);
      var res = document.createElement('div');
      res.className = 'appr-result';
      item.appendChild(t); item.appendChild(btns); item.appendChild(res);
      list.appendChild(item);
    });
    if (pendingApprovals.length > 3) {
      var more = document.createElement('div');
      more.className = 'appr-result';
      more.textContent = 'Mais ' + (pendingApprovals.length - 3) + ' pedido(s) — abre o chat pra ver.';
      list.appendChild(more);
    }
  }

  function decideApproval(id, decision, itemEl) {
    var btns = itemEl.querySelectorAll('button');
    btns.forEach(function (b) { b.disabled = true; });
    var resEl = itemEl.querySelector('.appr-result');
    resEl.textContent = 'Enviando…';
    try {
      chrome.runtime.sendMessage({ type: 'muse-approval-decide', id: id, decision: decision }, function (resp) {
        if (resp && resp.ok) {
          resEl.textContent = decision === 'accept' ? 'Aceito ✓' : 'Negado ✓';
          pendingApprovals = pendingApprovals.filter(function (a) { return a.id !== id; });
          setTimeout(renderApprovals, 1200);
          renderCurrentStatus();
        } else {
          resEl.textContent = 'Não achei o botão no chat — aprova lá direto.';
          btns.forEach(function (b) { b.disabled = false; });
        }
      });
    } catch (e) {
      resEl.textContent = 'Falha ao enviar — tenta de novo.';
      btns.forEach(function (b) { b.disabled = false; });
    }
  }

  function fetchStatus() {
    // Versão antiga órfã (de recarregamento anterior): para de rodar.
    if (window.__museNotificationsBalloon !== INSTANCE_ID) {
      if (pollTimer) clearInterval(pollTimer);
      return;
    }
    if (!state.enabled) return;
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, FETCH_TIMEOUT_MS);
    fetch(STATUS_URL, { cache: 'no-store', signal: ctrl.signal })
      .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .then(function (d) {
        clearTimeout(timer);
        var s = (d && d.status) ? String(d.status) : 'Pronto';
        var working = d && typeof d.state === 'string'
          ? d.state === 'working'
          : s.indexOf('Pronto') !== 0;
        fallbackStatus = { text: s, online: true, working: working };
        renderCurrentStatus();
      })
      .catch(function () {
        clearTimeout(timer);
        fallbackStatus = { text: 'Abra o muse.ai pra ver o status', online: false, working: false };
        renderCurrentStatus();
      });
  }

  // Arrastar: move na vertical pela lateral; ao soltar, gruda na borda
  // esquerda ou direita mais próxima.
  function makeDraggable(el, isMini) {
    var drag = null;
    el.addEventListener('pointerdown', function (e) {
      if (e.target.closest('button, input, textarea')) return;
      var r = host.getBoundingClientRect();
      var offX = state.side === 'right' ? (host.offsetWidth - r.width) : 0;
      var layoutLeft = r.left - offX;
      drag = { dx: e.clientX - layoutLeft, dy: e.clientY - r.top, moved: false };
      host.style.left = layoutLeft + 'px';
      host.style.right = 'auto';
      host.style.top = r.top + 'px';
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var x = e.clientX - drag.dx;
      var y = e.clientY - drag.dy;
      if (Math.abs(e.movementX) + Math.abs(e.movementY) > 0) drag.moved = true;
      x = Math.max(0, Math.min(window.innerWidth - 60, x));
      y = Math.max(36, Math.min(window.innerHeight - 60, y));
      host.style.left = x + 'px';
      host.style.top = y + 'px';
      host.style.right = 'auto';
      host.style.bottom = 'auto';
    });
    el.addEventListener('pointerup', function () {
      if (drag && drag.moved) {
        var r2 = host.getBoundingClientRect();
        state.side = (r2.left + r2.width / 2) < window.innerWidth / 2 ? 'left' : 'right';
        state.dockTop = Math.max(36, Math.min(window.innerHeight - 60, r2.top));
        applyDock();
        try { chrome.storage.local.set({ dock: { side: state.side, top: state.dockTop } }); } catch (err) {}
      }
      var wasDrag = drag && drag.moved;
      drag = null;
      if (isMini && !wasDrag) {
        state.minimized = false;
        applyState();
        try { chrome.storage.local.set({ minimized: false }); } catch (e2) {}
      }
    });
  }
  makeDraggable(card, false);
  makeDraggable(miniWrap, true);

  // Clique no mascote abre o Muse.
  mascotImg.addEventListener('click', function () { window.open('https://muse.ai', '_blank'); });
  card.querySelector('.min').addEventListener('click', function () {
    state.minimized = true;
    applyState();
    try { chrome.storage.local.set({ minimized: true }); } catch (e) {}
  });
  card.querySelector('.close').addEventListener('click', function () {
    state.enabled = false;
    applyState();
    try { chrome.storage.local.set({ enabled: false }); } catch (e) {}
  });

  // Campo pra mandar mensagem pro Muse direto do balão.
  var msgInput = card.querySelector('.msg-input');
  var msgSend = card.querySelector('.msg-send');
  var msgStatus = card.querySelector('.msg-status');
  var msgResultTimer = null;
  var msgFallbackTimer = null;
  function showMsgStatus(text, holdMs) {
    msgStatus.textContent = text;
    msgStatus.classList.remove('hidden');
    if (msgResultTimer) clearTimeout(msgResultTimer);
    msgResultTimer = setTimeout(function () { msgStatus.classList.add('hidden'); }, holdMs || 5000);
  }
  function sendBalloonMessage() {
    var text = (msgInput.value || '').trim();
    if (!text) return;
    msgInput.value = '';
    try {
      chrome.storage.local.set({ musePendingMessage: { text: text, at: Date.now() } });
    } catch (e) {}
    showMsgStatus('Enviando…', 15000);
    if (msgFallbackTimer) clearTimeout(msgFallbackTimer);
    msgFallbackTimer = setTimeout(function () {
      showMsgStatus('Não consegui entregar — abre o chat e manda por lá.');
    }, 15000);
    try { chrome.runtime.sendMessage({ type: 'muse-message-send' }); } catch (e2) {}
  }
  msgSend.addEventListener('click', sendBalloonMessage);
  // As teclas digitadas aqui não podem vazar pra página: no YouTube, por
  // exemplo, o 'T' virava modo cinema porque o atalho via o alvo como div.
  msgInput.addEventListener('keydown', function (e) {
    e.stopPropagation();
    if (e.key === 'Enter') { e.preventDefault(); sendBalloonMessage(); }
  });
  ['keypress', 'keyup'].forEach(function (type) {
    msgInput.addEventListener(type, function (e) { e.stopPropagation(); });
  });

  // Sincroniza com o popup (liga/desliga, posição).
  try {
    chrome.storage.onChanged.addListener(function (changes, area) {
      if (area !== 'local') return;
      if (changes.enabled) { state.enabled = !!changes.enabled.newValue; applyState(); }
      if (changes.minimized) { state.minimized = !!changes.minimized.newValue; applyState(); }
      if (changes.dock && changes.dock.newValue) {
        state.side = changes.dock.newValue.side || 'right';
        state.dockTop = changes.dock.newValue.top;
        applyDock();
      }
      if (changes.balloonSize) {
        state.size = changes.balloonSize.newValue || 'm';
        applyDock();
      }
      if (changes.museLiveStatus) {
        liveStatus = changes.museLiveStatus.newValue || null;
        renderCurrentStatus();
      }
      if (changes.musePendingApprovals) {
        pendingApprovals = changes.musePendingApprovals.newValue || [];
        renderApprovals();
        renderCurrentStatus();
      }
      if (changes.assistantName && typeof changes.assistantName.newValue === 'string' && changes.assistantName.newValue.trim()) {
        displayName = changes.assistantName.newValue.trim();
        if (nameEl) nameEl.textContent = displayName;
        renderCurrentStatus();
      }
      if (changes.museMessageResult && changes.museMessageResult.newValue) {
        if (msgFallbackTimer) clearTimeout(msgFallbackTimer);
        var r = changes.museMessageResult.newValue.status;
        if (r === 'sent') showMsgStatus('Mensagem enviada ✓');
        else if (r === 'ready') showMsgStatus('Mensagem pronta no chat — aperta Enter pra enviar.');
        else showMsgStatus('Não achei a caixa de mensagem — abre o chat e manda por lá.');
      }
    });
    chrome.storage.local.get(['enabled', 'minimized', 'dock', 'balloonSize', 'museLiveStatus', 'musePendingApprovals', 'assistantName'], function (res) {
      if (typeof res.enabled === 'boolean') state.enabled = res.enabled;
      if (typeof res.minimized === 'boolean') state.minimized = res.minimized;
      if (typeof res.balloonSize === 'string') state.size = res.balloonSize;
      if (res.dock) {
        state.side = res.dock.side || 'right';
        state.dockTop = res.dock.top;
      }
      if (typeof res.assistantName === 'string' && res.assistantName.trim()) {
        displayName = res.assistantName.trim();
        if (nameEl) nameEl.textContent = displayName;
      }
      liveStatus = res.museLiveStatus || null;
      pendingApprovals = res.musePendingApprovals || [];
      applyState();
      applyDock();
      renderApprovals();
      fetchStatus();
    });
  } catch (e) {
    applyState();
    applyDock();
    fetchStatus();
  }

  var pollTimer = setInterval(fetchStatus, POLL_MS);
})();
