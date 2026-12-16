'use strict';

/**
 * Theme-aware replacement for native <select> popups.
 *
 * Windows renders native select menus in the OS light theme regardless of the
 * app's colour scheme, so companion/builder selects use this small listbox
 * instead. The real <select> stays in the DOM (hidden) so existing change/input
 * listeners, form state and tests keep working.
 */

let openSelect = null;

function closeOpenSelect({ restoreFocus = false } = {}) {
  if (!openSelect) return;
  const { button, menu, wrap } = openSelect;
  menu.hidden = true;
  button.setAttribute('aria-expanded', 'false');
  wrap.classList.remove('is-open');
  openSelect = null;
  if (restoreFocus && button && button.isConnected) button.focus();
}

function placeMenu(menu, button) {
  const rect = button.getBoundingClientRect();
  const margin = 6;
  const gap = 3;
  const vw = window.innerWidth || document.documentElement.clientWidth || 1024;
  const vh = window.innerHeight || document.documentElement.clientHeight || 768;
  const width = Math.min(Math.max(rect.width, 200), Math.max(160, vw - margin * 2));
  menu.style.width = `${Math.round(width)}px`;
  menu.style.left = `${Math.round(Math.max(margin, Math.min(rect.left, vw - margin - width)))}px`;
  menu.style.visibility = 'hidden';
  menu.hidden = false;
  menu.style.maxHeight = '260px';
  const naturalHeight = menu.offsetHeight;
  const below = vh - rect.bottom - margin;
  const above = rect.top - margin;
  let openDown = below >= Math.min(naturalHeight, 180) || below >= above;
  let room = openDown ? below : above;
  if (room < 110) {
    openDown = below >= above;
    room = openDown ? below : above;
  }
  const maxHeight = Math.max(96, Math.min(260, room));
  menu.style.maxHeight = `${maxHeight}px`;
  const height = Math.min(naturalHeight, maxHeight);
  let top = openDown ? rect.bottom + gap : rect.top - gap - height;
  top = Math.max(margin, Math.min(top, vh - margin - height));
  menu.style.top = `${Math.round(top)}px`;
  menu.style.visibility = 'visible';
}

function enhanceSelect(select, { matchWidth = false } = {}) {
  if (!select || select.tagName !== 'SELECT' || select.dataset.nyxihSelect === '1') {
    select?._nyxihSync?.();
    return null;
  }
  const measured = matchWidth ? select.getBoundingClientRect() : null;

  select.dataset.nyxihSelect = '1';
  const wrap = document.createElement('div');
  wrap.className = 'nyxih-select';
  if (select.id) wrap.classList.add(`nyxih-select-${select.id}`);
  if (select.dataset.manualVariant !== undefined) wrap.classList.add('nyxih-select-manual');
  if (measured && measured.width > 0) {
    wrap.style.width = `${Math.round(measured.width)}px`;
    wrap.style.flex = '0 0 auto';
  }
  select.parentNode.insertBefore(wrap, select);
  select.classList.add('nyxih-select-native');

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'nyxih-select-button';
  button.setAttribute('aria-haspopup', 'listbox');
  button.setAttribute('aria-expanded', 'false');
  if (select.getAttribute('aria-label')) button.setAttribute('aria-label', select.getAttribute('aria-label'));
  button.title = select.title || '';
  const label = document.createElement('span');
  label.className = 'nyxih-select-label';
  button.append(label);

  const menu = document.createElement('div');
  menu.className = 'nyxih-select-menu';
  menu.hidden = true;
  menu.setAttribute('role', 'listbox');
  if (select.getAttribute('aria-label')) menu.setAttribute('aria-label', select.getAttribute('aria-label'));
  const optionsEl = document.createElement('div');
  optionsEl.className = 'nyxih-select-options';
  menu.append(optionsEl);

  wrap.append(select, button, menu);

  const sync = () => {
    const selected = select.selectedOptions[0] || select.options[select.selectedIndex];
    label.textContent = selected ? selected.textContent.trim() : '';
    button.disabled = Boolean(select.disabled);
    button.title = select.title || label.textContent || '';
  };

  const optionButtons = () => [...optionsEl.querySelectorAll('.nyxih-select-option')];

  const positionAndFocus = (focusSelected = true) => {
    placeMenu(menu, button);
    if (!focusSelected) return;
    const target =
      optionsEl.querySelector('.nyxih-select-option.is-selected') ||
      optionsEl.querySelector('.nyxih-select-option');
    if (target) target.focus({ preventScroll: true });
  };

  const openMenu = () => {
    if (openSelect && openSelect.wrap === wrap) {
      closeOpenSelect({ restoreFocus: true });
      return;
    }
    closeOpenSelect();
    renderOptions();
    wrap.classList.add('is-open');
    button.setAttribute('aria-expanded', 'true');
    openSelect = { wrap, button, menu };
    positionAndFocus(true);
  };

  const choose = (option) => {
    if (!option) return;
    const changed = select.value !== option.value;
    select.value = option.value;
    closeOpenSelect();
    sync();
    if (changed) {
      select.dispatchEvent(new Event('input', { bubbles: true }));
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
    if (button.isConnected && (!document.activeElement || document.activeElement === document.body)) button.focus();
  };

  const renderOptions = () => {
    const buttons = [...select.options].map((option) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = `nyxih-select-option${option.value === select.value ? ' is-selected' : ''}`;
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', option.value === select.value ? 'true' : 'false');
      item.textContent = option.textContent.trim() || option.value || '—';
      item.title = item.textContent;
      item.disabled = Boolean(option.disabled);
      item.addEventListener('click', () => choose(option));
      return item;
    });
    optionsEl.replaceChildren(...buttons);
  };

  button.addEventListener('click', openMenu);
  button.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!openSelect || openSelect.wrap !== wrap) {
        closeOpenSelect();
        renderOptions();
        wrap.classList.add('is-open');
        button.setAttribute('aria-expanded', 'true');
        openSelect = { wrap, button, menu };
        positionAndFocus(true);
      }
    }
  });

  menu.addEventListener('keydown', (event) => {
    const buttons = optionButtons();
    const index = buttons.indexOf(document.activeElement);
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeOpenSelect({ restoreFocus: true });
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      buttons[Math.min(buttons.length - 1, index + 1)]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      buttons[Math.max(0, index - 1)]?.focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      buttons[0]?.focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      buttons[buttons.length - 1]?.focus();
    } else if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
      if (index >= 0) {
        event.preventDefault();
        event.stopPropagation();
        buttons[index].click();
      }
    } else if (event.key === 'Tab') {
      closeOpenSelect();
    }
  });

  select.addEventListener('change', sync);
  if (typeof MutationObserver !== 'undefined') {
    const observer = new MutationObserver(sync);
    observer.observe(select, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['disabled', 'selected', 'value']
    });
  }
  select._nyxihSync = sync;
  sync();
  return wrap;
}

function enhanceSelects(root = document, options = {}) {
  closeOpenSelect();
  root.querySelectorAll('select:not([data-nyxih-select]):not([data-native-select])').forEach((select) => {
    enhanceSelect(select, options);
  });
}

document.addEventListener(
  'mousedown',
  (event) => {
    if (openSelect && !openSelect.wrap.contains(event.target)) closeOpenSelect();
  },
  true
);
document.addEventListener(
  'scroll',
  (event) => {
    if (openSelect && !openSelect.menu.contains(event.target)) closeOpenSelect();
  },
  true
);
window.addEventListener('resize', () => closeOpenSelect());
window.addEventListener('blur', () => closeOpenSelect());

export { enhanceSelect, enhanceSelects, closeOpenSelect };
