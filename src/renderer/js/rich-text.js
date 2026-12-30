/**
 * Small, dependency-free formatting layer for notes and plan descriptions.
 *
 * Stored values stay plain strings using three bracket tags:
 * [b]bold[/b], [i]italic[/i], [u]underline[/u]. Backslash escapes a literal
 * [, ] or \. The format travels through existing local note payloads and
 * shared/public description fields without relying on HTML or innerHTML.
 */

const RICH_TAGS = { b: 'strong', i: 'em', u: 'u' };
const DOM_FORMATS = new Map([
  ['B', 'b'],
  ['STRONG', 'b'],
  ['I', 'i'],
  ['EM', 'i'],
  ['U', 'u']
]);
const lastAcceptedValues = new WeakMap();

export function escapeRichHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[char]));
}

export function richTextToPlain(value) {
  return String(value ?? '')
    .replace(/\\([\\\[\]])/g, '$1')
    .replace(/\[\/?(?:b|i|u)\]/gi, '');
}

export function richTextToHtml(value) {
  const raw = String(value ?? '').replace(/\r\n?/g, '\n');
  function parse(text) {
    let html = '';
    let plain = '';
    const flush = () => {
      if (!plain) return;
      html += escapeRichHtml(plain).replace(/\n/g, '<br>');
      plain = '';
    };
    for (let index = 0; index < text.length;) {
      if (text[index] === '\\' && index + 1 < text.length && '\\[]'.includes(text[index + 1])) {
        plain += text[index + 1];
        index += 2;
        continue;
      }
      if (text[index] === '[') {
        const opening = /^\[(b|i|u)\]/i.exec(text.slice(index));
        if (opening) {
          const format = opening[1].toLowerCase();
          const closing = `[/${format}]`;
          const end = text.toLowerCase().indexOf(closing, index + opening[0].length);
          if (end !== -1) {
            flush();
            html += `<${RICH_TAGS[format]}>${parse(text.slice(index + opening[0].length, end))}</${RICH_TAGS[format]}>`;
            index = end + closing.length;
            continue;
          }
        }
      }
      plain += text[index];
      index += 1;
    }
    flush();
    return html;
  }
  return parse(raw);
}

export function setRichEditorValue(editor, value) {
  if (!editor) return '';
  const next = String(value ?? '');
  editor.innerHTML = richTextToHtml(next);
  lastAcceptedValues.set(editor, next);
  return next;
}

function serializeChildren(node, activeFormats) {
  let value = '';
  for (const child of Array.from(node.childNodes || [])) value += serializeNode(child, activeFormats);
  return value;
}

function serializeNode(node, activeFormats) {
  if (node.nodeType === 3) {
    const text = String(node.nodeValue ?? '').replace(/\u00a0/g, ' ');
    return text.replace(/\\/g, '\\\\').replace(/\[/g, '\\[');
  }
  if (node.nodeType !== 1) return '';
  const tag = String(node.tagName || node.nodeName || '').toUpperCase();
  if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') return '';
  if (tag === 'BR') return '\n';
  let format = DOM_FORMATS.get(tag) || '';
  if (!format && node.style) {
    const weight = String(node.style.fontWeight || '').toLowerCase();
    if (weight === 'bold' || weight === 'bolder' || Number(weight) >= 600) format = 'b';
    if (!format && String(node.style.fontStyle || '').toLowerCase() === 'italic') format = 'i';
    if (!format && String(node.style.textDecoration || node.style.textDecorationLine || '').toLowerCase().includes('underline')) format = 'u';
  }
  const inner = serializeChildren(node, format ? new Set([...activeFormats, format]) : activeFormats);
  const wrapped = format && inner && !activeFormats.has(format) ? `[${format}]${inner}[/${format}]` : inner;
  if (tag === 'DIV' || tag === 'P' || tag === 'LI') return `${wrapped}\n`;
  return wrapped;
}

/** Convert the current contenteditable DOM to the persisted plain-string format. */
export function readRichEditorValue(editor) {
  if (!editor) return '';
  let value = serializeChildren(editor, new Set());
  return value.replace(/\n+$/g, '');
}

function placeCaretAtEnd(editor) {
  try {
    const range = document.createRange();
    range.selectNodeContents(editor);
    range.collapse(false);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  } catch {
    /* the next click will place the caret if the range API is unavailable */
  }
}

function updateToolbarState(editor, toolbar) {
  const selection = window.getSelection?.();
  const active = new Set();
  let node = selection?.anchorNode && editor.contains(selection.anchorNode) ? selection.anchorNode : null;
  while (node && node !== editor) {
    if (node.nodeType === 1) {
      const tag = String(node.tagName || '').toUpperCase();
      const format = DOM_FORMATS.get(tag);
      if (format) active.add(format);
      if (tag === 'B' || tag === 'STRONG' || Number(node.style?.fontWeight) >= 600) active.add('b');
      if (tag === 'I' || tag === 'EM' || node.style?.fontStyle === 'italic') active.add('i');
      if (tag === 'U' || String(node.style?.textDecoration || '').includes('underline')) active.add('u');
    }
    node = node.parentNode;
  }
  for (const button of toolbar.querySelectorAll('[data-rich-format]')) {
    button.classList.toggle('is-active', active.has(button.dataset.richFormat));
    button.setAttribute('aria-pressed', active.has(button.dataset.richFormat) ? 'true' : 'false');
  }
}

export function bindRichEditor(editor, toolbar) {
  if (!editor || !toolbar) return;
  const maxLength = Math.max(0, Number(editor.dataset.maxlength) || 0);
  // Ensure a pre-populated editor has a baseline to fall back to on oversize input.
  if (!lastAcceptedValues.has(editor)) lastAcceptedValues.set(editor, readRichEditorValue(editor));
  editor.addEventListener('input', () => {
    const value = readRichEditorValue(editor);
    if (maxLength && value.length > maxLength) {
      setRichEditorValue(editor, lastAcceptedValues.get(editor) || '');
      placeCaretAtEnd(editor);
      return;
    }
    lastAcceptedValues.set(editor, value);
    updateToolbarState(editor, toolbar);
  });
  editor.addEventListener('paste', (event) => {
    event.preventDefault();
    const text = event.clipboardData?.getData('text/plain') || '';
    if (text) document.execCommand('insertText', false, text);
  });
  editor.addEventListener('drop', (event) => event.preventDefault());
  editor.addEventListener('keydown', (event) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
    const command = { b: 'bold', i: 'italic', u: 'underline' }[event.key.toLowerCase()];
    if (!command) return;
    event.preventDefault();
    document.execCommand(command, false, null);
    editor.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: `format${command[0].toUpperCase()}${command.slice(1)}` }));
  });
  document.addEventListener('selectionchange', () => updateToolbarState(editor, toolbar));
  for (const button of toolbar.querySelectorAll('[data-rich-format]')) {
    button.addEventListener('mousedown', (event) => event.preventDefault());
    button.addEventListener('click', () => {
      editor.focus();
      const command = { b: 'bold', i: 'italic', u: 'underline' }[button.dataset.richFormat];
      if (!command) return;
      document.execCommand(command, false, null);
      editor.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: `format${command[0].toUpperCase()}${command.slice(1)}` }));
    });
  }
  updateToolbarState(editor, toolbar);
}

/** Bind every [data-rich-toolbar="editor-id"] pair on the page once. */
export function initRichEditors(root = document) {
  for (const toolbar of root.querySelectorAll('[data-rich-toolbar]')) {
    const editor = document.getElementById(toolbar.dataset.richToolbar);
    if (!editor || editor.dataset.richBound === '1') continue;
    editor.dataset.richBound = '1';
    bindRichEditor(editor, toolbar);
  }
}
