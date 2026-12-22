// Fetch GGG's canonical current PoE2 passive-tree export.
// Source: https://github.com/grindinggear/poe2-skilltree-export
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dest = path.join(root, '.tools', 'official-poe2-export', 'data.json');
fs.mkdirSync(path.dirname(dest), { recursive: true });
const url = process.env.POE2_GGG_EXPORT_URL || 'https://raw.githubusercontent.com/grindinggear/poe2-skilltree-export/main/data.json';
const response = await fetch(url);
if (!response.ok) throw new Error(`GGG PoE2 export fetch failed: HTTP ${response.status}`);
const text = await response.text();
JSON.parse(text); // fail loud if GitHub returns an error page / partial file
fs.writeFileSync(dest, text);
console.log(`fetched official GGG PoE2 export ${text.length} bytes -> ${path.relative(root, dest)}`);
