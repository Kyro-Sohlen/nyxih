import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  readRichEditorValue,
  richTextToHtml,
  richTextToPlain,
  setRichEditorValue
} from '../src/renderer/js/rich-text.js';

const textNode = (value) => ({ nodeType: 3, nodeValue: value });
const element = (tagName, childNodes = [], style = {}) => ({ nodeType: 1, tagName, childNodes, style });
const editor = (...childNodes) => ({ childNodes });

test('lightweight formatting parses bold, italic and underline without interpreting raw HTML', () => {
  assert.equal(
    richTextToHtml('[b]bold[/b] [i]italic[/i] [u]underline[/u]\nsecond <script>alert(1)</script> & more'),
    '<strong>bold</strong> <em>italic</em> <u>underline</u><br>second &lt;script&gt;alert(1)&lt;/script&gt; &amp; more'
  );
  assert.equal(richTextToHtml('[b]bold [i]and italic[/i][/b]'), '<strong>bold <em>and italic</em></strong>');
  assert.equal(richTextToHtml('\\[b]literal\\[/b]'), '[b]literal[/b]');
  assert.equal(richTextToHtml('[b]unclosed'), '[b]unclosed');
  assert.equal(richTextToPlain('\\[b]literal\\[/b]'), 'literal');
  assert.equal(richTextToPlain('[b]bold[/b] and [i]italic[/i]'), 'bold and italic');
});

test('contenteditable DOM serializes to the same plain-string formatting markers', () => {
  const dom = editor(
    element('B', [textNode('bold '), element('I', [textNode('both')])]),
    textNode(' plain [literal] \\ slash\n'),
    element('DIV', [element('U', [textNode('underlined')])]),
    element('DIV', [element('SPAN', [textNode('bold style')], { fontWeight: '700' })])
  );
  assert.equal(readRichEditorValue(dom), '[b]bold [i]both[/i][/b] plain \\[literal] \\\\ slash\n[u]underlined[/u]\n[b]bold style[/b]');
  assert.equal(readRichEditorValue(editor(element('B', [element('B', [textNode('once')])]))), '[b]once[/b]');
  assert.equal(readRichEditorValue(editor(element('SCRIPT', [textNode('ignored')]), textNode('safe'))), 'safe');
});

test('setting an editor renders safe formatted HTML', () => {
  const target = { innerHTML: '' };
  setRichEditorValue(target, '[b]Hello[/b]\n<img src=x onerror=alert(1)>');
  assert.equal(target.innerHTML, '<strong>Hello</strong><br>&lt;img src=x onerror=alert(1)&gt;');
});

test('notes, Atlas descriptions and public descriptions share the safe rich-text path', () => {
  const read = (path) => fs.readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  const noteHtml = read('src/renderer/note.html');
  const noteJs = read('src/renderer/js/note-window.js');
  const atlasHtml = read('src/renderer/atlas.html');
  const atlasJs = read('src/renderer/js/atlas.js');
  const buildsJs = read('src/renderer/js/builds.js');
  for (const id of ['note-text', 'atlas-description-editor', 'atlas-share-description']) {
    const html = id === 'note-text' ? noteHtml : atlasHtml;
    assert.match(html, new RegExp(`data-rich-toolbar="${id}"`));
    assert.match(html, new RegExp(`<div[^>]*id="${id}"[^>]*contenteditable="true"`));
  }
  assert.match(noteJs, /setRichEditorValue\(text, note\.body\)/);
  assert.doesNotMatch(noteJs, /text\.value\b/);
  assert.match(atlasJs, /initRichEditors\(document\)/);
  assert.match(atlasJs, /richTextToHtml\(description\)/);
  assert.match(atlasJs, /setRichEditorValue\(\$\('atlas-description-editor'\), current\.description \|\| ''\)/);
  assert.match(atlasJs, /setRichEditorValue\(\$\('atlas-share-description'\), current\.description \|\| ''\)/);
  assert.match(atlasHtml, /id="atlas-description-editor"[^>]*data-maxlength="1200"/);
  assert.match(atlasHtml, /id="atlas-share-description"[^>]*data-maxlength="1200"/);
  // Build notes remain read-only: their existing text can render the same
  // inline marks, but there is no editable build-notes control.
  assert.match(buildsJs, /notes \? richTextToHtml\(notes\) : 'No notes in this build\.'/);
  assert.doesNotMatch(buildsJs, /contenteditable="true"[^`]*pb-notes/);
});
