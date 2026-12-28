import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (relative) => fs.readFileSync(new URL(`../${relative}`, import.meta.url), 'utf8');
const exists = (relative) => fs.existsSync(new URL(`../${relative}`, import.meta.url));
const lower = (value) => value.toLowerCase();

test('Nyxih 1.0 licence, notices, privacy, security and release docs are present and wired', () => {
  const pkg = JSON.parse(read('package.json'));
  const version = JSON.parse(read('version.json'));

  const expectedVersion = pkg.version;
  assert.match(expectedVersion, /^\d+\.\d+\.\d+$/);
  assert.equal(pkg.license, 'GPL-3.0-only');
  assert.equal(pkg.repository?.url, 'https://github.com/Kyro-Sohlen/nyxih.git');
  assert.equal(pkg.homepage, 'https://github.com/Kyro-Sohlen/nyxih');
  assert.match(pkg.bugs?.url || '', /github\.com\/Kyro-Sohlen\/nyxih\/issues/);
  assert.equal(version.latestAppVersion, expectedVersion);
  assert.ok(version.downloads.installer.endsWith(`Nyxih-${expectedVersion}-setup.exe`));
  assert.ok(version.downloads.portable.endsWith(`Nyxih-${expectedVersion}-portable.exe`));

  // Packaged builds carry the licence and the 1.0 notices alongside Electron's
  // own LICENSE.electron.txt / LICENSES.chromium.html.
  for (const file of ['LICENSE', 'README.md', 'NOTICE.md', 'PRIVACY.md', 'SECURITY.md', 'docs/1.0.0.md']) {
    assert.ok(exists(file), `${file} exists`);
    assert.ok(pkg.build.files.includes(file), `${file} is packaged`);
  }

  const license = read('LICENSE');
  assert.match(license, /GNU GENERAL PUBLIC LICENSE/);
  assert.match(license, /Version 3, 29 June 2007/);
  assert.match(license, /NO WARRANTY|ABSOLUTELY NO WARRANTY/i);

  const notice = lower(read('NOTICE.md'));
  for (const phrase of [
    'gpl-3.0-only',
    'license',
    'v1.0.0',
    'grinding gear games',
    'not affiliated',
    'electron',
    'chromium',
    'electron-overlay-window',
    'electron-updater',
    'uiohook-napi',
    'ws',
    'jos buivenga',
    'exljbris',
    'eula',
    'not covered',
    'poe.ninja',
    'poewiki',
    'cc by-nc-sa',
    'ko-fi',
    'discord'
  ]) {
    assert.ok(notice.includes(phrase), `NOTICE.md mentions ${phrase}`);
  }

  const privacy = lower(read('PRIVACY.md'));
  for (const phrase of [
    'client.txt',
    'clipboard',
    'ocr',
    'services.nyxih.com',
    'poe.ninja',
    'cookie',
    'pathofexile',
    'telemetry',
    'delete',
    'github',
    'update'
  ]) {
    assert.ok(privacy.includes(phrase), `PRIVACY.md covers ${phrase}`);
  }
  assert.match(read('PRIVACY.md'), /DPAPI|safeStorage|encrypt/i);

  const security = lower(read('SECURITY.md'));
  assert.match(security, /1\.0\.x/);
  assert.match(security, /github security advisories|security\/advisories/);
  assert.match(security, /token/);
  assert.match(security, /client\.txt/);
  assert.match(security, /bug bounty/);

  const release = lower(read('docs/1.0.0.md'));
  for (const phrase of [
    '1.0.0',
    'post new',
    'load more',
    'black',
    'gpl-3.0-only',
    'smartscreen',
    'grinding gear games',
    'notice.md',
    'privacy.md',
    'security.md',
    'license',
    'v1.0.0'
  ]) {
    assert.ok(release.includes(phrase), `docs/1.0.0.md mentions ${phrase}`);
  }

const readme = read('README.md');
assert.match(readme, /^## Status: 1\.0\.1304$/m);
assert.match(readme, /^## Status: 1\.0\.1299$/m);
assert.match(readme, /^## Status: 1\.0\.1298$/m);
assert.match(readme, /^## Status: 1\.0\.1297$/m);
assert.match(readme, /^## Status: 1\.0\.1296$/m);
assert.match(readme, /^## Status: 1\.0\.1295$/m);
assert.match(readme, /^## Status: 1\.0\.1294$/m);
assert.match(readme, /^## Status: 1\.0\.1293$/m);
assert.match(readme, /^## Status: 1\.0\.1292$/m);
assert.match(readme, /^## Status: 1\.0\.1291$/m);
assert.match(readme, /^## Status: 1\.0\.1290$/m);
assert.match(readme, /^## Status: 1\.0\.1289$/m);
assert.match(readme, /^## Status: 1\.0\.1288$/m);
assert.match(readme, /^## Status: 1\.0\.1287$/m);
assert.match(readme, /^## Status: 1\.0\.1286$/m);
assert.match(readme, /^## Status: 1\.0\.1285$/m);
assert.match(readme, /^## Status: 1\.0\.1284$/m);
assert.match(readme, /^## Status: 1\.0\.1283$/m);
assert.match(readme, /^## Status: 1\.0\.1282$/m);
assert.match(readme, /^## Status: 1\.0\.1281$/m);
assert.match(readme, /^## Status: 1\.0\.1280$/m);
assert.match(readme, /^## Status: 1\.0\.1279$/m);
assert.match(readme, /^## Status: 1\.0\.1278$/m);
assert.match(readme, /^## Status: 1\.0\.1277$/m);
assert.match(readme, /^## Status: 1\.0\.1276$/m);
assert.match(readme, /^## Status: 1\.0\.1275$/m);
assert.match(readme, /^## Status: 1\.0\.1274$/m);
assert.match(readme, /^## Status: 1\.0\.1273$/m);
assert.match(readme, /^## Status: 1\.0\.1272$/m);
assert.match(readme, /^## Status: 1\.0\.1271$/m);
assert.match(readme, /^## Status: 1\.0\.1270$/m);
assert.match(readme, /^## Status: 1\.0\.1267$/m);
assert.match(readme, /^## Status: 1\.0\.1266$/m);
assert.match(readme, /^## Status: 1\.0\.1265$/m);
assert.match(readme, /^## Status: 1\.0\.1264$/m);
assert.match(readme, /^## Status: 1\.0\.1263$/m);
assert.match(readme, /^## Status: 1\.0\.1262$/m);
assert.match(readme, /^## Status: 1\.0\.1261$/m);
assert.match(readme, /^## Status: 1\.0\.1260$/m);
assert.match(readme, /^## Status: 1\.0\.1259$/m);
assert.match(readme, /^## Status: 1\.0\.1257$/m);
assert.match(readme, /^## Status: 1\.0\.1256$/m);
assert.match(readme, /^## Status: 1\.0\.1255$/m);
assert.match(readme, /^## Status: 1\.0\.1254$/m);
assert.match(readme, /^## Status: 1\.0\.1253$/m);
assert.match(readme, /^## Status: 1\.0\.1252$/m);
assert.match(readme, /^## Status: 1\.0\.1251$/m);
assert.match(readme, /^## Status: 1\.0\.1250$/m);
assert.match(readme, /^## Status: 1\.0\.1249$/m);
assert.match(readme, /^## Status: 1\.0\.1248$/m);
assert.match(readme, /^## Status: 1\.0\.1247$/m);
assert.match(readme, /^## Status: 1\.0\.1246$/m);
assert.match(readme, /^## Status: 1\.0\.1245$/m);
assert.match(readme, /^## Status: 1\.0\.1244$/m);
assert.match(readme, /^## Status: 1\.0\.1243$/m);
assert.match(readme, /^## Status: 1\.0\.1242$/m);
assert.match(readme, /^## Status: 1\.0\.1241$/m);
assert.match(readme, /^## Status: 1\.0\.1240$/m);
assert.match(readme, /^## Status: 1\.0\.1239$/m);
assert.match(readme, /^## Status: 1\.0\.1238$/m);
assert.match(readme, /^## Status: 1\.0\.1237$/m);
assert.match(readme, /^## Status: 1\.0\.1236$/m);
assert.match(readme, /^## Status: 1\.0\.1235$/m);
assert.match(readme, /^## Status: 1\.0\.1234$/m);
assert.match(readme, /^## Status: 1\.0\.1233$/m);
assert.match(readme, /^## Status: 1\.0\.1232$/m);
assert.match(readme, /^## Status: 1\.0\.1231$/m);
assert.match(readme, /^## Status: 1\.0\.1230$/m);
assert.match(readme, /^## Status: 1\.0\.1229$/m);
assert.match(readme, /^## Status: 1\.0\.1228$/m);
assert.match(readme, /^## Status: 1\.0\.1227$/m);
assert.match(readme, /^## Status: 1\.0\.1226$/m);
assert.match(readme, /^## Status: 1\.0\.1225$/m);
assert.match(readme, /^## Status: 1\.0\.1224$/m);
assert.match(readme, /^## Status: 1\.0\.1223$/m);
assert.match(readme, /^## Status: 1\.0\.1222$/m);
assert.match(readme, /^## Status: 1\.0\.1221$/m);
assert.match(readme, /^## Status: 1\.0\.1220$/m);
assert.match(readme, /^## Status: 1\.0\.1219$/m);
assert.match(readme, /^## Status: 1\.0\.1218$/m);
assert.match(readme, /^## Status: 1\.0\.1217$/m);
assert.match(readme, /^## Status: 1\.0\.1216$/m);
assert.match(readme, /^## Status: 1\.0\.1215$/m);
assert.match(readme, /^## Status: 1\.0\.1214$/m);
assert.match(readme, /^## Status: 1\.0\.1213$/m);
assert.match(readme, /^## Status: 1\.0\.1212$/m);
assert.match(readme, /^## Status: 1\.0\.1211$/m);
assert.match(readme, /^## Status: 1\.0\.1210$/m);
assert.match(readme, /^## Status: 1\.0\.1209$/m);
assert.match(readme, /^## Status: 1\.0\.1208$/m);
assert.match(readme, /^## Status: 1\.0\.1201$/m);
  assert.match(readme, /^## Status: 1\.0\.1200$/m);
  assert.match(readme, /^## Status: 1\.1\.19$/m);
  assert.match(readme, /^## Status: 1\.1\.18$/m);
  assert.match(readme, /^## Status: 1\.1\.17$/m);
  assert.match(readme, /^## Status: 1\.1\.16$/m);
  assert.match(readme, /^## Status: 1\.1\.15$/m);
  assert.match(readme, /^## Status: 1\.1\.14$/m);
  assert.match(readme, /^## Status: 1\.1\.13$/m);
  assert.match(readme, /^## Status: 1\.1\.12$/m);
  assert.match(readme, /^## Status: 1\.1\.11$/m);
  assert.match(readme, /^## Status: 1\.1\.10$/m);
  assert.match(readme, /^## Status: 1\.1\.9$/m);
  assert.match(readme, /^## Status: 1\.1\.8$/m);
  assert.match(readme, /^## Status: 1\.1\.7$/m);
  assert.match(readme, /^## Status: 1\.1\.6$/m);
  assert.match(readme, /^## Status: 1\.1\.5$/m);
  assert.match(readme, /^## Status: 1\.1\.4$/m);
  assert.match(readme, /^## Status: 1\.1\.3$/m);
  assert.match(readme, /^## Status: 1\.1\.2$/m);
  assert.match(readme, /^## Status: 1\.1\.1$/m);
  assert.match(readme, /^## Status: 1\.1\.0$/m);
  assert.match(readme, /^## Status: 1\.0\.99$/m);
  assert.match(readme, /^## Status: 1\.0\.98$/m);
  assert.match(readme, /^## Status: 1\.0\.97$/m);
  assert.match(readme, /^## Status: 1\.0\.96$/m);
  assert.match(readme, /^## Status: 1\.0\.95$/m);
  assert.match(readme, /^## Status: 1\.0\.94$/m);
  assert.match(readme, /^## Status: 1\.0\.93$/m);
  assert.match(readme, /^## Status: 1\.0\.92$/m);
  assert.match(readme, /^## Status: 1\.0\.91$/m);
  assert.match(readme, /^## Status: 1\.0\.90$/m);
  assert.match(readme, /^## Status: 1\.0\.89$/m);
  assert.match(readme, /^## Status: 1\.0\.88$/m);
  assert.match(readme, /^## Status: 1\.0\.87$/m);
  assert.match(readme, /^## Status: 1\.0\.86$/m);
  assert.match(readme, /^## Status: 1\.0\.85$/m);
  assert.match(readme, /^## Status: 1\.0\.84$/m);
  assert.match(readme, /^## Status: 1\.0\.83$/m);
  assert.match(readme, /^## Status: 1\.0\.82$/m);
  assert.match(readme, /^## Status: 1\.0\.81$/m);
  assert.match(readme, /^## Status: 1\.0\.80$/m);
  assert.match(readme, /^## Status: 1\.0\.79$/m);
  assert.match(readme, /^## Status: 1\.0\.78$/m);
  assert.match(readme, /^## Status: 1\.0\.32$/m);
  assert.match(readme, /^## Status: 1\.0\.30$/m);
  assert.match(readme, /^## Status: 1\.0\.29$/m);
  assert.match(readme, /^## Status: 1\.0\.28$/m);
  assert.match(readme, /^## Status: 1\.0\.27$/m);
  assert.match(readme, /^## Status: 1\.0\.26$/m);
  assert.match(readme, /^## Status: 1\.0\.25$/m);
  assert.match(readme, /^## Status: 1\.0\.24$/m);
  assert.match(readme, /^## Status: 1\.0\.23$/m);
  assert.match(readme, /^## Status: 1\.0\.22$/m);
  assert.match(readme, /^## Status: 1\.0\.21$/m);
  assert.match(readme, /^## Status: 1\.0\.20$/m);
  assert.match(readme, /^## Status: 1\.0\.19$/m);
  assert.match(readme, /\[GPL-3\.0-only\]\(LICENSE\)/);
  assert.match(readme, /\[NOTICE\.md\]\(NOTICE\.md\)/);
  assert.match(readme, /\[PRIVACY\.md\]\(PRIVACY\.md\)/);
  assert.match(readme, /\[SECURITY\.md\]\(SECURITY\.md\)/);
  assert.match(readme, /\[docs\/1\.0\.0\.md\]\(docs\/1\.0\.0\.md\)/);
  assert.match(readme, /^## Licence, credits & safety$/m);
  assert.match(readme, /Documentation\/TOS-NOTES\.md/);
  assert.doesNotMatch(readme, /GPL-3\.0(?!-only)/);
  assert.doesNotMatch(readme, /binary updates only ever \*notify\*|paste your `POESESSID`/i);

const features = read('docs/FEATURES.md');
assert.match(features, /current as of 1\.0\.1304/);
assert.match(features, /## 1\.0\.1304 highlights/);
assert.match(features, /## 1\.0\.1299 highlights/);
assert.match(features, /## 1\.0\.1299 highlights/);
assert.match(features, /## 1\.0\.1289 highlights/);
assert.match(features, /## 1\.0\.1289 highlights/);
assert.match(features, /## 1\.0\.1274 highlights/);
assert.match(features, /## 1\.0\.1273 highlights/);
assert.match(features, /## 1\.0\.1272 highlights/);
assert.match(features, /## 1\.0\.1271 highlights/);
assert.match(features, /## 1\.0\.1270 highlights/);
assert.match(features, /## 1\.0\.1267 highlights/);
assert.match(features, /## 1\.0\.1266 highlights/);
assert.match(features, /## 1\.0\.1265 highlights/);
assert.match(features, /## 1\.0\.1264 highlights/);
assert.match(features, /## 1\.0\.1263 highlights/);
assert.match(features, /## 1\.0\.1262 highlights/);
assert.match(features, /## 1\.0\.1261 highlights/);
assert.match(features, /## 1\.0\.1260 highlights/);
assert.match(features, /## 1\.0\.1259 highlights/);
assert.match(features, /## 1\.0\.1257 highlights/);
assert.match(features, /## 1\.0\.1256 highlights/);
assert.match(features, /## 1\.0\.1255 highlights/);
assert.match(features, /## 1\.0\.1254 highlights/);
assert.match(features, /## 1\.0\.1253 highlights/);
assert.match(features, /## 1\.0\.1252 highlights/);
assert.match(features, /## 1\.0\.1251 highlights/);
assert.match(features, /## 1\.0\.1250 highlights/);
assert.match(features, /## 1\.0\.1249 highlights/);
assert.match(features, /## 1\.0\.1248 highlights/);
assert.match(features, /## 1\.0\.1247 highlights/);
assert.match(features, /## 1\.0\.1246 highlights/);
assert.match(features, /## 1\.0\.1245 highlights/);
assert.match(features, /## 1\.0\.1244 highlights/);
assert.match(features, /## 1\.0\.1243 highlights/);
assert.match(features, /## 1\.0\.1242 highlights/);
assert.match(features, /## 1\.0\.1241 highlights/);
assert.match(features, /## 1\.0\.1240 highlights/);
assert.match(features, /## 1\.0\.1239 highlights/);
assert.match(features, /## 1\.0\.1238 highlights/);
assert.match(features, /## 1\.0\.1237 highlights/);
assert.match(features, /## 1\.0\.1236 highlights/);
assert.match(features, /## 1\.0\.1235 highlights/);
assert.match(features, /## 1\.0\.1234 highlights/);
assert.match(features, /## 1\.0\.1233 highlights/);
assert.match(features, /## 1\.0\.1232 highlights/);
assert.match(features, /## 1\.0\.1231 highlights/);
assert.match(features, /## 1\.0\.1230 highlights/);
assert.match(features, /## 1\.0\.1229 highlights/);
assert.match(features, /## 1\.0\.1228 highlights/);
assert.match(features, /## 1\.0\.1227 highlights/);
assert.match(features, /## 1\.0\.1226 highlights/);
assert.match(features, /## 1\.0\.1225 highlights/);
assert.match(features, /## 1\.0\.1224 highlights/);
assert.match(features, /## 1\.0\.1223 highlights/);
assert.match(features, /## 1\.0\.1222 highlights/);
assert.match(features, /## 1\.0\.1221 highlights/);
assert.match(features, /## 1\.0\.1220 highlights/);
assert.match(features, /## 1\.0\.1219 highlights/);
assert.match(features, /## 1\.0\.1218 highlights/);
assert.match(features, /## 1\.0\.1217 highlights/);
assert.match(features, /## 1\.0\.1216 highlights/);
assert.match(features, /## 1\.0\.1215 highlights/);
assert.match(features, /## 1\.0\.1214 highlights/);
assert.match(features, /## 1\.0\.1213 highlights/);
assert.match(features, /## 1\.0\.1212 highlights/);
assert.match(features, /## 1\.0\.1211 highlights/);
assert.match(features, /## 1\.0\.1210 highlights/);
assert.match(features, /## 1\.0\.1209 highlights/);
assert.match(features, /## 1\.0\.1208 highlights/);
  assert.match(features, /## 1\.0\.1201 highlights/);
  assert.match(features, /## 1\.0\.1200 highlights/);
  assert.match(features, /## 1\.1\.19 highlights/);
  assert.match(features, /## 1\.1\.18 highlights/);
  assert.match(features, /## 1\.1\.17 highlights/);
  assert.match(features, /## 1\.1\.16 highlights/);
  assert.match(features, /## 1\.1\.15 highlights/);
  assert.match(features, /## 1\.1\.14 highlights/);
  assert.match(features, /## 1\.1\.13 highlights/);
  assert.match(features, /## 1\.1\.12 highlights/);
  assert.match(features, /## 1\.1\.11 highlights/);
  assert.match(features, /## 1\.1\.10 highlights/);
  assert.match(features, /## 1\.1\.9 highlights/);
  assert.match(features, /## 1\.1\.8 highlights/);
  assert.match(features, /## 1\.1\.7 highlights/);
  assert.match(features, /## 1\.1\.6 highlights/);
  assert.match(features, /## 1\.1\.5 highlights/);
  assert.match(features, /## 1\.1\.4 highlights/);
  assert.match(features, /## 1\.1\.3 highlights/);
  assert.match(features, /## 1\.1\.2 highlights/);
  assert.match(features, /## 1\.1\.1 highlights/);
  assert.match(features, /## 1\.1\.0 highlights/);
  assert.match(features, /## 1\.0\.99 highlights/);
  assert.match(features, /## 1\.0\.98 highlights/);
  assert.match(features, /## 1\.0\.97 highlights/);
  assert.match(features, /## 1\.0\.96 highlights/);
  assert.match(features, /## 1\.0\.95 highlights/);
  assert.match(features, /## 1\.0\.94 highlights/);
  assert.match(features, /## 1\.0\.93 highlights/);
  assert.match(features, /## 1\.0\.92 highlights/);
  assert.match(features, /## 1\.0\.91 highlights/);
  assert.match(features, /## 1\.0\.90 highlights/);
  assert.match(features, /## 1\.0\.89 highlights/);
  assert.match(features, /## 1\.0\.88 highlights/);
  assert.match(features, /## 1\.0\.87 highlights/);
  assert.match(features, /## 1\.0\.86 highlights/);
  assert.match(features, /## 1\.0\.85 highlights/);
  assert.match(features, /## 1\.0\.84 highlights/);
  assert.match(features, /## 1\.0\.83 highlights/);
  assert.match(features, /## 1\.0\.82 highlights/);
  assert.match(features, /## 1\.0\.81 highlights/);
  assert.match(features, /## 1\.0\.80 highlights/);
  assert.match(features, /## 1\.0\.79 highlights/);
  assert.match(features, /## 1\.0\.78 highlights/);
  assert.match(features, /## 1\.0\.32 highlights/);
  assert.match(features, /## 1\.0\.30 highlights/);
  assert.match(features, /## 1\.0\.29 highlights/);
  assert.match(features, /## 1\.0\.28 highlights/);
  assert.match(features, /## 1\.0\.27 highlights/);
  assert.match(features, /## 1\.0\.26 highlights/);
  assert.match(features, /## 1\.0\.25 highlights/);
  assert.match(features, /## 1\.0\.24 highlights/);
  assert.match(features, /## 1\.0\.23 highlights/);
  assert.match(features, /## 1\.0\.22 highlights/);
  assert.match(features, /## 1\.0\.21 highlights/);
  assert.match(features, /## 1\.0\.20 highlights/);
  assert.match(features, /## 1\.0\.19 highlights/);
  assert.match(features, /## 1\.0\.18 highlights/);
  assert.match(features, /## 1\.0\.17 highlights/);
  assert.match(features, /## 1\.0\.16 highlights/);
  assert.match(features, /## 1\.0\.15 highlights/);
  assert.match(features, /## 1\.0\.14 highlights/);
  assert.match(features, /## 1\.0\.13 highlights/);
  assert.match(features, /## 1\.0\.12 highlights/);
  assert.match(features, /## 1\.0\.11 highlights/);
  assert.match(features, /## 1\.0\.10 highlights/);
  assert.match(features, /## 1\.0\.9 highlights/);
  assert.match(features, /## 1\.0\.8 highlights/);
  assert.match(features, /## 1\.0\.7 highlights/);
  assert.match(features, /## 1\.0\.6 highlights/);
  assert.match(read('Development/CHANGELOG.md'), /^## 1\.0\.29 - /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1304 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1299 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1298 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1276 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1274 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1273 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1272 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1271 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1270 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1267 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1266 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1265 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1264 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1263 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1262 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1261 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1260 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1259 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1257 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1256 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1255 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1254 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1253 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1252 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1251 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1250 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1249 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1248 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1247 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1246 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1245 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1244 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1243 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1242 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1241 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1240 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1239 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1238 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1237 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1236 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1235 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1234 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1233 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1232 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1231 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1230 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1229 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1228 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1227 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1226 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1225 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1224 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1223 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1222 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1221 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1220 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1219 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1218 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1217 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1216 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1215 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1214 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1213 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1212 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1211 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1210 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1209 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1208 /m);
assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1201 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.1200 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.1\.19 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.1\.18 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.1\.17 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.1\.16 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.1\.15 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.1\.14 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.1\.13 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.1\.12 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.1\.11 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.1\.10 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.1\.9 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.1\.8 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.1\.7 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.1\.6 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.1\.5 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.1\.4 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.1\.3 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.1\.2 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.1\.1 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.1\.0 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.99 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.98 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.97 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.96 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.95 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.94 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.93 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.92 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.91 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.90 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.89 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.88 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.87 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.86 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.85 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.84 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.83 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.82 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.81 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.80 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.79 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## Release 1\.0\.78 /m);
  assert.match(read('Development/CHANGELOG.md'), /^## 1\.0\.28 - /m);
  assert.match(read('Development/CHANGELOG.md'), /^## 1\.0\.27 - /m);
  assert.match(read('Development/CHANGELOG.md'), /^## 1\.0\.26 - /m);
  assert.match(read('Development/CHANGELOG.md'), /^## 1\.0\.25 - /m);
  assert.match(read('Development/CHANGELOG.md'), /^## 1\.0\.24 - /m);
  assert.match(read('Development/CHANGELOG.md'), /^## 1\.0\.23 - /m);
  assert.match(read('Development/CHANGELOG.md'), /^## 1\.0\.22 - /m);
  assert.match(read('Development/CHANGELOG.md'), /^## 1\.0\.21 - /m);
  assert.match(read('Development/CHANGELOG.md'), /^## 1\.0\.20 - /m);
  assert.match(read('Development/CHANGELOG.md'), /^## 1\.0\.19 - /m);
  assert.match(read('Development/CHANGELOG.md'), /^## 1\.0\.18 - /m);
  assert.match(read('Development/CHANGELOG.md'), /^## 1\.0\.17 - /m);
  assert.match(read('Development/CHANGELOG.md'), /^## 1\.0\.16 - /m);
  assert.match(read('Development/CHANGELOG.md'), /^## 1\.0\.15 - /m);
  assert.match(read('Development/CHANGELOG.md'), /^## 1\.0\.14 - /m);
  assert.match(read('Development/CHANGELOG.md'), /^## 1\.0\.13 - /m);
  assert.match(read('Development/CHANGELOG.md'), /^## 1\.0\.12 - /m);
  assert.match(read('Development/CHANGELOG.md'), /^## 1\.0\.11 - /m);
  assert.match(read('Development/CHANGELOG.md'), /^## 1\.0\.10 - /m);
  assert.match(read('Development/CHANGELOG.md'), /^## 1\.0\.9 - /m);
  assert.match(read('Development/CHANGELOG.md'), /^## 1\.0\.8 - /m);
  assert.match(read('Development/CHANGELOG.md'), /^## 1\.0\.7 - /m);
  assert.match(read('Development/CHANGELOG.md'), /^## 1\.0\.6 - /m);

  // In-app About: licence, non-affiliation, legal links, and the existing
  // community row kept intact.
  const settings = read('src/renderer/js/views/settings.js');
  assert.match(settings, /GPL-3\.0-only/);
  assert.match(settings, /Nyxih is free and GPL-3\.0-only\. Tips are optional and unlock nothing\./);
  assert.match(settings, /id="about-notices"[^>]*>Credits &amp; third-party notices/);
  assert.match(settings, /id="about-privacy"[^>]*>Privacy/);
  assert.match(settings, /NOTICE\.md/);
  assert.match(settings, /PRIVACY\.md/);
  assert.match(settings, /Grinding Gear Games/);
  assert.doesNotMatch(settings, /never sends input to the game/);

  // Fontin remains attributed under its own EULA, separate from the GPL.
  const tokenCss = read('src/renderer/styles/tokens.css');
  assert.match(tokenCss, /Fontin by Jos Buivenga \(exljbris\)/);
  assert.match(tokenCss, /exljbris\.com\/eula\.html/);
  assert.match(tokenCss, /not covered by Nyxih's\s+GPL licence/);
});
