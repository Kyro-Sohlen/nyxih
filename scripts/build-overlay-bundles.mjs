import fs from 'node:fs';
import path from 'node:path';
import * as esbuild from 'esbuild';

const root = path.resolve('src/renderer');
const surfaces = [
  ['icon', 'icon.html'],
  ['guide-toggle', 'guide-toggle.html'],
  ['regex', 'regex-palette.html'],
  ['tasks', 'tasks.html'],
  ['timer', 'timer.html'],
  ['note', 'note.html'],
  ['companion', 'index.html'],
  ['price', 'price.html'],
  ['compare', 'compare.html'],
  ['search', 'search.html'],
  ['market', 'market.html'],
  ['market-favorites', 'market-favorites.html'],
  ['regex-builder', 'regex-builder.html']
];

function read(file) {
  return fs.readFileSync(path.join(root, file), 'utf8');
}

// @keyframes is not valid inside @scope. Leaving it there terminates the scope
// block and makes every later rule unscoped. Nyxih disables animations anyway.
function stripKeyframes(css) {
  let out = '';
  let i = 0;
  while (i < css.length) {
    const start = css.indexOf('@keyframes', i);
    if (start === -1) {
      out += css.slice(i);
      break;
    }
    out += css.slice(i, start);
    let j = css.indexOf('{', start);
    if (j === -1) break;
    let depth = 1;
    j += 1;
    while (j < css.length && depth > 0) {
      if (css[j] === '{') depth += 1;
      else if (css[j] === '}') depth -= 1;
      j += 1;
    }
    i = j;
  }
  return out;
}

// Prefix every selector with its surface container. This is ordinary CSS, so
// there is no @scope/nesting parser to terminate early on complex rules.
function scopeSelector(selector, scope) {
  return selector
    .split(',')
    .map((part) => {
      const value = part.trim();
      if (!value) return value;
      if (value === ':scope') return scope;
      if (value.startsWith(':scope')) return scope + value.slice(':scope'.length);
      return `${scope} ${value}`;
    })
    .join(', ');
}

function scopeCss(css, scope) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let out = '';
  let i = 0;
  while (i < css.length) {
    const open = css.indexOf('{', i);
    if (open === -1) {
      out += css.slice(i);
      break;
    }
    const prelude = css.slice(i, open).trim();
    let depth = 1;
    let j = open + 1;
    while (j < css.length && depth > 0) {
      if (css[j] === '{') depth += 1;
      else if (css[j] === '}') depth -= 1;
      j += 1;
    }
    const body = css.slice(open + 1, j - 1);
    if (prelude.startsWith('@media') || prelude.startsWith('@supports')) {
      out += `${prelude} {${scopeCss(body, scope)}}\n`;
    } else if (prelude.startsWith('@')) {
      out += `${prelude} {${body}}\n`;
    } else {
      out += `${scopeSelector(prelude, scope)} {${body}}\n`;
    }
    i = j;
  }
  return out;
}

function extract(html, name) {
  const bodyMatch = html.match(/<body([^>]*)>([\s\S]*?)<\/body>/i);
  if (!bodyMatch) throw new Error(`no body in ${name}`);
  const attrs = bodyMatch[1];
  const bodyClass = (/class="([^"]*)"/i.exec(attrs) || [])[1] || '';
  let body = bodyMatch[2].replace(/<script[\s\S]*?<\/script>/gi, '');
  const css = [];
  for (const match of html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)) {
    css.push(match[1]);
  }
  for (const match of html.matchAll(/<link[^>]+href="([^"]+\.css)"[^>]*>/gi)) {
    const href = match[1].replace(/^\.\//, '');
    css.push(read(href));
  }
  const scripts = Array.from(html.matchAll(/<script[^>]+src="([^"]+\.js)"[^>]*>/gi)).map((match) =>
    match[1].replace(/^\.\//, '')
  );
  if (!scripts.length) throw new Error(`no script in ${name}`);
  return { body, bodyClass, css: css.join('\n'), script: scripts[0], scripts };
}

const output = {};
for (const [name, file] of surfaces) {
  const page = extract(read(file), name);
  const buildOptions = {
    bundle: true,
    write: false,
    format: 'iife',
    platform: 'browser',
    target: 'chrome120',
    logLevel: 'silent'
  };
  const result =
    page.scripts.length > 1
      ? esbuild.buildSync({
          ...buildOptions,
          stdin: {
            contents: page.scripts
              .map((script) => `import ${JSON.stringify(path.join(root, script))};`)
              .join('\n'),
            resolveDir: root,
            sourcefile: `${name}-entry.js`,
            loader: 'js'
          }
        })
      : esbuild.buildSync({ ...buildOptions, entryPoints: [path.join(root, page.script)] });
  const js = result.outputFiles[0].text;
  const css = stripKeyframes(page.css)
    .replace(/:root/g, ':scope')
    .replace(/(?<![\w-])html(?![\w-])/g, ':scope')
    .replace(/(?<![\w-])body(?![\w-])/g, '.nyxih-body')
    .replace(/100vh/g, '100%')
    .replace(/100dvh/g, '100%')
    .replace(/100vw/g, '100%')
    .replace(/100dvw/g, '100%')
    // Fixed positioning resolves to the full-screen host viewport, not the
    // surface. Absolute positioning is relative to the positioned surface host.
    .replace(/position:\s*fixed/g, 'position: absolute')
    .replace(/(\d+(?:\.\d+)?)vh/g, '$1%')
    .replace(/(\d+(?:\.\d+)?)vw/g, '$1%');
  output[name] = {
    body: page.body,
    bodyClass: page.bodyClass,
    css: scopeCss(css, `#nyxih-${name}`),
    js
  };
}

const banner = `/* Generated by scripts/build-overlay-bundles.mjs. Do not edit. */\n`;
const target = path.join(root, 'js', 'overlay-bundles.js');
fs.writeFileSync(
  target,
  `${banner}self.__NYXIH_BUNDLES = ${JSON.stringify(output)};\n`
);
console.log(`wrote ${target} (${(fs.statSync(target).size / 1024).toFixed(0)} KiB)`);
