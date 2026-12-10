// Popup da extensão — mostra o status atual e liga/desliga o balão.
(function () {
  'use strict';
  var enabledEl = document.getElementById('enabled');
  var autoAcceptEl = document.getElementById('autoAccept');
  var nameEl = document.getElementById('assistantName');
  var saveBtn = document.getElementById('saveName');
  var setupEl = document.getElementById('setup');


  // Nome do Muse: configuração inicial obrigatória. Sem ele salvo,
  // o balão fica desligado e a chave travada.
  function applyNameSetup(nameSet, name) {
    setupEl.style.display = nameSet ? 'none' : '';
    enabledEl.disabled = !nameSet;
    nameEl.value = (nameSet && typeof name === 'string') ? name : '';
  }

  chrome.storage.local.get(['assistantName', 'assistantNameSet'], function (res) {
    applyNameSetup(res.assistantNameSet === true, res.assistantName);
  });

  saveBtn.addEventListener('click', function () {
    var v = (nameEl.value || '').trim();
    if (!v) { nameEl.focus(); return; }
    chrome.storage.local.set({ assistantName: v, assistantNameSet: true, enabled: true }, function () {
      applyNameSetup(true, v);
      enabledEl.checked = true;
      saveBtn.textContent = 'Salvo ✓';
      setTimeout(function () { saveBtn.textContent = 'Salvar'; }, 2000);
    });
  });



  chrome.storage.local.get(['enabled'], function (res) {
    enabledEl.checked = res.enabled !== false;
  });

  enabledEl.addEventListener('change', function () {
    chrome.storage.local.set({ enabled: enabledEl.checked });
  });

  chrome.storage.local.get(['autoAccept'], function (res) {
    autoAcceptEl.checked = res.autoAccept === true;
  });
  autoAcceptEl.addEventListener('change', function () {
    chrome.storage.local.set({ autoAccept: autoAcceptEl.checked });
  });

  var sizeBtns = Array.prototype.slice.call(document.querySelectorAll('.size'));
  function markSize(v) {
    sizeBtns.forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-size') === v); });
  }
  chrome.storage.local.get(['balloonSize'], function (res) {
    markSize(res.balloonSize || 'm');
  });
  sizeBtns.forEach(function (b) {
    b.addEventListener('click', function () {
      var v = b.getAttribute('data-size');
      chrome.storage.local.set({ balloonSize: v });
      markSize(v);
    });
  });

  document.getElementById('reset').addEventListener('click', function () { location.reload(); });
})();
