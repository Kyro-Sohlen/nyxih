'use strict';

/**
 * Convert the Slate-like rich-text trees used by Mobalytics and Maxroll into
 * readable plain text for the Builds Notes tab. Only text and item/gem labels
 * are emitted; icons, colours and URLs are presentation metadata.
 */
function inlineNode(node) {
  if (Array.isArray(node)) return node.map(inlineNode).join('');
  if (!node || typeof node !== 'object') return '';
  if (node.type === 'text') return String(node.text || '');
  if (node.type === 'embed' || node.type === 'static-data-widget') {
    return String(node.text || node.label || node.id || '');
  }
  if (Array.isArray(node.children)) return node.children.map(inlineNode).join('');
  return String(node.text || node.label || '');
}

function listItemText(node) {
  let out = '';
  for (const child of node?.children || []) {
    if (child?.type === 'list') out += `\n${indentBlock(blockText(child).trim(), '  ')}`;
    else if (child?.type === 'paragraph' || child?.type === 'heading') out += inlineNode(child.children).trim();
    else if (child?.type === 'text' || child?.type === 'embed' || child?.type === 'static-data-widget') out += inlineNode(child);
    else out += blockText(child);
  }
  return out.trim();
}

function indentBlock(text, prefix) {
  return text.split('\n').map((line) => (line ? `${prefix}${line}` : line)).join('\n');
}

function blockText(node) {
  if (!node || typeof node !== 'object') return '';
  if (Array.isArray(node)) return node.map(blockText).join('');
  switch (node.type) {
    case 'text':
      return String(node.text || '');
    case 'embed':
    case 'static-data-widget':
      return String(node.text || node.label || node.id || '');
    case 'paragraph':
    case 'heading':
    case 'quote':
      return `${inlineNode(node.children).trim()}\n\n`;
    case 'list': {
      const ordered = node.listType === 'number' || node.tag === 'ol';
      const rows = (node.children || []).map((item, index) => {
        const body = item?.type === 'listitem' ? listItemText(item) : blockText(item).trim();
        return `${ordered ? `${index + 1}.` : '•'} ${indentBlock(body, '  ').trimStart()}`;
      });
      return `${rows.join('\n')}\n\n`;
    }
    case 'listitem':
      return `${listItemText(node)}\n\n`;
    case 'root':
      return (node.children || []).map(blockText).join('');
    default:
      if (Array.isArray(node.children)) return node.children.map(blockText).join('');
      return inlineNode(node);
  }
}

function slateToText(root) {
  const source = root?.root || root;
  if (!source) return '';
  const text = blockText(source);
  return text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

module.exports = { slateToText };
