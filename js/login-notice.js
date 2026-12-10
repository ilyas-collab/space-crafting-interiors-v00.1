(() => {
  const message = document.getElementById('msg');
  if (!message) return;

  let layer = null;
  let dismissTimer = 0;

  function dismiss() {
    if (!layer) return;
    clearTimeout(dismissTimer);
    layer.classList.remove('is-visible');
    setTimeout(() => { if (layer && !layer.classList.contains('is-visible')) layer.hidden = true; }, 180);
  }

  function show(text, type) {
    if (!text) { dismiss(); return; }
    if (!layer) {
      layer = document.createElement('div');
      layer.className = 'global-notice-layer';
      layer.innerHTML = '<section class="global-notice" role="status" aria-live="polite" aria-atomic="true"><span class="global-notice-icon" aria-hidden="true"></span><div class="global-notice-copy"><strong class="global-notice-title"></strong><p class="global-notice-message"></p></div><button class="global-notice-close" type="button" aria-label="Dismiss notification"><i class="fa-solid fa-xmark"></i></button></section>';
      document.body.appendChild(layer);
      const card = layer.querySelector('.global-notice');
      let startX = 0, startY = 0;
      // Pointer capture retargets child button clicks in Chromium, including the X.
      card.addEventListener('pointerdown', event => { startX = event.clientX; startY = event.clientY; });
      card.addEventListener('pointerup', event => { const dx = event.clientX - startX, dy = event.clientY - startY; if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy)) dismiss(); });
      layer.querySelector('.global-notice-close').addEventListener('click', event => { event.stopPropagation(); dismiss(); });
      document.addEventListener('keydown', event => { if (event.key === 'Escape' && layer && !layer.hidden) dismiss(); });
    }
    const isSuccess = type === 'success';
    const kind = isSuccess ? 'success' : 'error';
    const card = layer.querySelector('.global-notice');
    card.dataset.type = kind;
    card.setAttribute('role', isSuccess ? 'status' : 'alert');
    card.querySelector('.global-notice-icon').innerHTML = `<i class="fa-solid ${isSuccess ? 'fa-circle-check' : 'fa-circle-exclamation'}"></i>`;
    card.querySelector('.global-notice-title').textContent = isSuccess ? 'Completed' : 'Unable to complete';
    card.querySelector('.global-notice-message').textContent = text;
    clearTimeout(dismissTimer);
    layer.hidden = false;
    requestAnimationFrame(() => layer.classList.add('is-visible'));
    if (isSuccess) dismissTimer = setTimeout(dismiss, 5000);
  }

  new MutationObserver(() => {
    const text = message.textContent.trim();
    if (text) show(text, message.classList.contains('success') ? 'success' : 'error');
    else dismiss();
  }).observe(message, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['class'] });
})();
