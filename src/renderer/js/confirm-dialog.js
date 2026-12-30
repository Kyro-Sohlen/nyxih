'use strict';

/*
 * Shared in-app confirmation. Native confirm() dialogs are controlled by
 * Windows and ignore Nyxih's styling; this owns the whole surface instead.
 * Loaded as a classic script so every renderer window can use it.
 */
(function installNyxihConfirm() {
  let busy = false;

  function showConfirmDialog(options) {
    const settings = typeof options === 'string' ? { message: options } : (options || {});
    if (busy || typeof document === 'undefined') return Promise.resolve(false);
    busy = true;
    return new Promise((resolve) => {
      const previous = document.activeElement;
      const dialog = document.createElement('dialog');
      dialog.className = 'nyxih-confirm-dialog';
      dialog.setAttribute('aria-labelledby', 'nyxih-confirm-title');
      dialog.setAttribute('aria-describedby', 'nyxih-confirm-message');
      dialog.innerHTML = [
        '<div class="nyxih-confirm-stripe" aria-hidden="true"></div>',
        '<div class="nyxih-confirm-copy">',
        '  <span class="nyxih-confirm-eyebrow">Nyxih</span>',
        '  <h2 id="nyxih-confirm-title"></h2>',
        '  <p id="nyxih-confirm-message"></p>',
        '  <p class="nyxih-confirm-detail" hidden></p>',
        '</div>',
        '<div class="nyxih-confirm-actions">',
        '  <button class="nyxih-confirm-button" type="button" data-nyxih-confirm="cancel"></button>',
        '  <button class="nyxih-confirm-button is-primary" type="button" data-nyxih-confirm="confirm"></button>',
        '</div>'
      ].join('\n');
      dialog.querySelector('#nyxih-confirm-title').textContent = String(settings.title || 'Confirm');
      dialog.querySelector('#nyxih-confirm-message').textContent = String(settings.message || '');
      if (settings.detail) {
        const detail = dialog.querySelector('.nyxih-confirm-detail');
        detail.textContent = String(settings.detail);
        detail.hidden = false;
      }
      const cancel = dialog.querySelector('[data-nyxih-confirm="cancel"]');
      const confirm = dialog.querySelector('[data-nyxih-confirm="confirm"]');
      cancel.textContent = String(settings.cancelLabel || 'Cancel');
      confirm.textContent = String(settings.confirmLabel || 'Continue');
      if (settings.danger) confirm.classList.add('is-danger');

      let settled = false;
      const finish = (accepted) => {
        if (settled) return;
        settled = true;
        busy = false;
        if (dialog.open) dialog.close();
        dialog.remove();
        try { previous?.focus?.(); } catch { /* the previous control may be gone */ }
        resolve(Boolean(accepted));
      };

      cancel.addEventListener('click', () => finish(false));
      confirm.addEventListener('click', () => finish(true));
      dialog.addEventListener('cancel', (event) => {
        event.preventDefault();
        finish(false);
      });
      dialog.addEventListener('click', (event) => {
        if (event.target === dialog) finish(false);
      });

      document.body.appendChild(dialog);
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
      (settings.danger ? cancel : confirm).focus();
    });
  }

  window.NyxihConfirm = { showConfirmDialog };
})();
