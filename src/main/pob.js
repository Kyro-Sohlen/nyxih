'use strict';

/**
 * Path of Building import helpers. A PoB share code is base64url-encoded
 * zlib-compressed XML (`PathOfBuilding` or `PathOfBuilding2`). We accept a
 * code, raw XML, or a pobb.in link. No build data leaves this machine unless
 * the user explicitly opens a trade search from the viewer.
 */

const zlib = require('node:zlib');
const fs = require('node:fs');
const path = require('node:path');
const { normalizeClass } = require('./trade/categories');
const { version: APP_VERSION } = require('../../package.json');
const { buildNativeMobalyticsXml, normalizeMobalyticsEquipment } = require('./mobalytics-native');
const { convertMaxrollPlanner } = require('./maxroll-native');
const { slateToText } = require('./rich-text-notes');

const MAX_CODE_LENGTH = 2_500_000;
const MAX_XML_LENGTH = 12_000_000;
const MAX_SOLVED_JSON_LENGTH = 40_000_000;
const POBB_ORIGIN = 'https://pobb.in';
const POENINJA_ORIGIN = 'https://poe.ninja';
const SOLVEDEXILE_ORIGIN = 'https://app.solvedexile.com';
const SOLVEDEXILE_RPC_ORIGIN = 'https://auth.solvedexile.com';
// This is the public, browser-distributed publishable key SolvedExile uses for
// its shared-build RPCs. It is not a user secret and grants no account access.
const SOLVEDEXILE_PUBLISHABLE_KEY = 'sb_publishable_SCrj1U7ANl6o6CLCLoI9EQ_3B5MGgq8';
const SOLVEDEXILE_HOSTS = new Set([
  'app.solvedexile.com',
  'solvedexile.com',
  'www.solvedexile.com'
]);
const LOCAL_CLASS_ALIASES = {
  TrapTool: 'Traps',
  Warstaff: 'Quarterstaves',
  TowerShield: 'Tower Shields',
  CrestShield: 'Crest Shields',
  UtilityFlask: 'Charms',
  LifeFlask: 'Life Flasks',
  ManaFlask: 'Mana Flasks',
  'Body Armour': 'Body Armours',
  Helmet: 'Helmets',
  Focus: 'Foci',
  'One Hand Mace': 'One Hand Maces',
  'Two Hand Mace': 'Two Hand Maces',
  'One Hand Sword': 'One Hand Swords',
  'Two Hand Sword': 'Two Hand Swords',
  'One Hand Axe': 'One Hand Axes',
  'Two Hand Axe': 'Two Hand Axes'
};
const baseClassMaps = new Map();

/**
 * Automatic website imports are explicit permission gates. Keep the fetchers
 * and parsers in place so we can turn a source back on later, but do not infer
 * permission from a successful public request. Mobalytics and Maxroll block
 * automated third-party website access; poe.ninja explicitly closes its
 * builds/profiles API to third-party use. SolvedExile permits ordinary
 * automated access that does not impose unreasonable load, and pobb.in has a
 * documented public API for reading shared builds.
 */
const BUILD_SOURCE_ACCESS = Object.freeze({
  mobalytics: false,
  maxroll: false,
  poeNinja: false,
  solvedExile: true,
  pobbIn: true
});

function disabledSourceMessage(label, hint) {
  return { ok: false, message: `Automatic ${label} website import is currently disabled. ${hint}` };
}

function parsePobbTarget(input) {
  let url;
  try {
    url = new URL(String(input || '').trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.hostname !== 'pobb.in' && url.hostname !== 'www.pobb.in') return null;
  let parts;
  try {
    parts = url.pathname.split('/').filter(Boolean).map((part) => decodeURIComponent(part));
  } catch {
    return null;
  }
  if (!parts.length) return null;
  if (parts[0] === 'pob' || parts[0] === 'raw') return null;
  if (parts[0] === 'u' && parts.length >= 3) {
    const [, username, slug] = parts;
    if (!/^[A-Za-z0-9_.-]{1,64}$/.test(username) || !/^[A-Za-z0-9_-]{4,64}$/.test(slug)) return null;
    return { slug, username, pagePath: `/u/${username}/${slug}`, rawPath: `/u/${username}/${slug}/raw` };
  }
  const slug = parts[0];
  if (!/^[A-Za-z0-9_-]{4,64}$/.test(slug)) return null;
  return { slug, username: '', pagePath: `/${slug}`, rawPath: `/${slug}/raw` };
}

function parsePobbSlug(input) {
  return parsePobbTarget(input)?.slug || null;
}

/** Parse a poe.ninja PoE2 character page URL into its indexed character key. */
function parsePoeNinjaUrl(input) {
  let url;
  try {
    url = new URL(String(input || '').trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.hostname !== 'poe.ninja' && url.hostname !== 'www.poe.ninja') return null;
  const parts = url.pathname.split('/').filter(Boolean).map((part) => {
    try { return decodeURIComponent(part); } catch { return part; }
  });
  if (parts[0] !== 'poe2') return null;
  let league = '';
  let account = '';
  let name = '';
  if (parts[1] === 'builds' && parts[3] === 'character' && parts[2] && parts[4] && parts[5]) {
    league = parts[2];
    account = parts[4];
    name = parts[5];
  } else if (parts[1] === 'profile' && parts[4] === 'character' && parts[2] && parts[3] && parts[5]) {
    account = parts[2];
    league = parts[3];
    name = parts[5];
  } else {
    return null;
  }
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(league) || !/^[A-Za-z0-9_-]{1,100}$/.test(name)) return null;
  if (!account || account.length > 160) return null;
  return { game: 'poe2', league, account, name, url: url.href };
}

const MOBALYTICS_ORIGIN = 'https://mobalytics.gg';
const MAXROLL_ORIGIN = 'https://maxroll.gg';
const MOBALYTICS_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseMaxrollPlannerUrl(input) {
  let url;
  try {
    url = new URL(String(input || '').trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.hostname !== 'maxroll.gg' && url.hostname !== 'www.maxroll.gg') return null;
  const parts = url.pathname.split('/').filter(Boolean);
  if (parts[0] !== 'poe2' || parts[1] !== 'planner' || !parts[2]) return null;
  if (parts[2] === 'community-builds') return null;
  if (!/^[A-Za-z0-9_-]{4,40}$/.test(parts[2])) return null;
  return { game: 'poe2', id: parts[2], url: url.href };
}

async function fetchMaxrollPlanner(ref, { fetchImpl = globalThis.fetch } = {}) {
  if (typeof fetchImpl !== 'function') {
    return { ok: false, message: 'This app cannot fetch Maxroll planner links in this environment.' };
  }
  try {
    const response = await fetchImpl(ref.url, {
      headers: {
        Accept: 'text/html,application/xhtml+xml',
        'User-Agent': `Nyxih/${APP_VERSION} (Path of Exile companion; +https://github.com/Kyro-Sohlen/nyxih)`
      }
    });
    if (!response || !response.ok) {
      return { ok: false, message: `Maxroll returned ${response ? response.status : 'no response'} for that planner.` };
    }
    const html = await response.text();
    const match = /window\.__remixContext\s*=\s*(\{[\s\S]*?\});\s*<\/script>/.exec(html);
    if (!match) return { ok: false, message: 'Maxroll did not return readable planner data for that link.' };
    const context = JSON.parse(match[1]);
    const loader = context?.state?.loaderData || {};
    const route = loader['poe2-planner-by-id'] || Object.values(loader).find((entry) => entry?.profile);
    const profile = route?.profile;
    if (!profile) return { ok: false, message: 'Maxroll could not find that planner. It may be private or removed.' };
    const converted = convertMaxrollPlanner(profile);
    if (converted.xml.length > MAX_XML_LENGTH) return { ok: false, message: 'The Maxroll planner build is too large.' };
    return {
      ok: true,
      xml: converted.xml,
      format: 'maxroll-native',
      source: 'maxroll',
      url: ref.url,
      name: String(profile.name || ''),
      game: 'poe2',
      itemMetadata: converted.itemMetadata || null
    };
  } catch (error) {
    return { ok: false, message: `Could not fetch Maxroll planner: ${error?.message || 'network error'}` };
  }
}

/** Accept public Mobalytics build guides for either game. */
function parseMobalyticsUrl(input) {
  let url;
  try {
    url = new URL(String(input || '').trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.hostname !== 'mobalytics.gg' && url.hostname !== 'www.mobalytics.gg') return null;
  const parts = url.pathname.split('/').filter(Boolean).map((part) => {
    try { return decodeURIComponent(part); } catch { return part; }
  });
  const gamePath = String(parts[0] || '').toLowerCase();
  const game = gamePath === 'poe' || gamePath === 'poe-1' || gamePath === 'poe1' ? 'poe1'
    : gamePath === 'poe-2' || gamePath === 'poe2' ? 'poe2' : '';
  if (!game) return null;
  let key = '';
  let author = '';
  if (parts[1] === 'builds' && parts[2]) key = parts[2];
  else if (parts[1] === 'profile' && parts[3] === 'builds' && parts[4]) {
    author = parts[2];
    key = parts[4];
  }
  if (!key) return null;
  if (MOBALYTICS_UUID.test(key)) {
    return { game, kind: 'id', id: key.toLowerCase(), url: url.href };
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,150}$/.test(key)) return null;
  if (author && !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,100}$/.test(author)) return null;
  if (author) return { game, kind: 'profileSlug', slug: key, author, url: url.href };
  return { game, kind: 'slug', slug: key, url: url.href };
}

function mobalyticsDocumentLookup(ref) {
  if (ref.kind === 'id') {
    return {
      field: 'userGeneratedDocumentById',
      inputType: `${ref.game === 'poe1' ? 'Poe' : 'Poe2'}UserGeneratedDocumentInputById!`,
      input: { id: ref.id }
    };
  }
  if (ref.kind === 'profileSlug') {
    return {
      field: 'userGeneratedDocumentBySlugifiedName',
      inputType: 'NgfUserGeneratedDocumentInputBySlugifiedName!',
      input: { slugifiedName: ref.slug, authorProfileName: ref.author }
    };
  }
  return {
    field: 'userGeneratedDocumentBySlug',
    inputType: `${ref.game === 'poe1' ? 'Poe' : 'Poe2'}UserGeneratedDocumentInputBySlug!`,
    input: { slug: ref.slug, type: 'builds' }
  };
}

function mobalyticsDocumentRequest(ref) {
  const root = ref.game === 'poe1' ? 'poe' : 'poe2';
  const type = ref.game === 'poe1' ? 'PoeUserGeneratedDocument' : 'Poe2UserGeneratedDocument';
  const { field, inputType: inputTypeName, input } = mobalyticsDocumentLookup(ref);
  const query =
    `query NyxihMobalyticsBuild($input: ${inputTypeName}) { ` +
    `${root} { documents { ${field}(input: $input) { error errorMessage ` +
    `data { ... on ${type} { id author { name } data { name pobCode } } } } } } }`;
  return { query, variables: { input } };
}

async function fetchMobalyticsPob(ref, { fetchImpl = globalThis.fetch } = {}) {
  if (typeof fetchImpl !== 'function') {
    return { ok: false, message: 'This app cannot fetch Mobalytics links in this environment.' };
  }
  const { query, variables } = mobalyticsDocumentRequest(ref);
  try {
    const response = await fetchImpl(
      `${MOBALYTICS_ORIGIN}/api/${ref.game === 'poe1' ? 'poe' : 'poe-2'}/v1/graphql/query`,
      {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'User-Agent': `Nyxih/${APP_VERSION} (Path of Exile companion; +https://github.com/Kyro-Sohlen/nyxih)`
        },
        body: JSON.stringify({ operationName: 'NyxihMobalyticsBuild', query, variables })
      }
    );
    if (!response || !response.ok) {
      return { ok: false, message: `Mobalytics returned ${response ? response.status : 'no response'} for that build.` };
    }
    const payload = await response.json();
    if (Array.isArray(payload?.errors) && payload.errors.length) {
      return { ok: false, message: `Mobalytics could not return that build: ${payload.errors[0]?.message || 'GraphQL error'}` };
    }
    const { field } = mobalyticsDocumentLookup(ref);
    const container = payload?.data?.[ref.game === 'poe1' ? 'poe' : 'poe2']?.documents?.[field];
    if (!container || container.error) {
      return { ok: false, message: 'Mobalytics could not open that build. It may be private or removed.' };
    }
    const doc = container.data;
    const data = doc?.data || {};
    const guideNotes =
      ref.game === 'poe2' && doc?.id ? await fetchMobalyticsGuideNotes(doc.id, fetchImpl) : '';
    const code = String(data.pobCode || '').trim();
    if (!code) {
      if (ref.game === 'poe2' && doc?.id) {
        const native = await fetchNativeMobalyticsBuild(doc.id, ref, data, fetchImpl);
        if (native) return { ...native, guideNotes };
      }
      return { ok: false, message: 'This Mobalytics guide has no Path of Building export for its main build variant.' };
    }
    if (code.length > MAX_CODE_LENGTH) return { ok: false, message: 'The Mobalytics build code is too large.' };
    const decoded = decodePobCode(code);
    if (!decoded.ok) return decoded;
    return {
      ...decoded,
      source: 'mobalytics',
      url: ref.url,
      name: typeof data.name === 'string' ? data.name : '',
      game: ref.game,
      guideNotes
    };
  } catch (error) {
    return { ok: false, message: `Could not fetch Mobalytics: ${error?.message || 'network error'}` };
  }
}

/**
 * Flatten the authored Mobalytics guide (rich text blocks, descriptions and
 * variant notes) into plain text for the Builds Notes tab. The full document
 * query is shipped next to this module because the content union is large.
 */
function extractMobalyticsGuideNotes(doc) {
  const sections = [];
  const seen = new Set();
  const add = (title, root) => {
    const text = slateToText(root);
    if (!text) return;
    const key = `${title}\u0000${text}`;
    if (seen.has(key)) return;
    seen.add(key);
    sections.push(title ? `${title}\n${text}` : text);
  };
  const walk = (value, title) => {
    if (!value || typeof value !== 'object') return;
    if (Array.isArray(value)) {
      for (const entry of value) walk(entry, title);
      return;
    }
    if (value.root && Array.isArray(value.root.children)) {
      add(title, value.root);
      return;
    }
    const nextTitle = typeof value.title === 'string' && value.title.trim() ? value.title.trim() : title;
    for (const [key, child] of Object.entries(value)) {
      if (key === 'title' || key === '__typename' || key === 'id' || key === 'root') continue;
      if (child && typeof child === 'object') walk(child, nextTitle);
    }
  };
  walk(doc?.content || [], '');
  return sections.join('\n\n').trim();
}

async function fetchMobalyticsGuideNotes(documentId, fetchImpl) {
  try {
    const query = fs.readFileSync(path.join(__dirname, 'mobalytics-document.graphql'), 'utf8');
    const response = await fetchImpl(`${MOBALYTICS_ORIGIN}/api/poe-2/v1/graphql/query`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'User-Agent': `Nyxih/${APP_VERSION} (Path of Exile companion; +https://github.com/Kyro-Sohlen/nyxih)`
      },
      body: JSON.stringify({
        operationName: 'Poe2UgNormalDocumentByIdQuery',
        query,
        variables: { input: { id: documentId } }
      })
    });
    if (!response?.ok) return '';
    const payload = await response.json();
    const container = payload?.data?.game?.documents?.userGeneratedDocumentById;
    if (!container || container.error || !container.data) return '';
    return extractMobalyticsGuideNotes(container.data);
  } catch {
    return '';
  }
}

const MOBALYTICS_EQUIPMENT_FRAGMENTS = `
fragment NyxihMobalyticsEquipmentItem on Poe2DocumentUgWidgetEquipmentCommonV1 {
  slug isUnique isImported iconURL name itemClassSlug modifiers
  explicitDescriptions { description modifiers mustHave }
  implicitDescriptions { description modifiers mustHave }
  prefixes { mustHave slug } suffixes { modifiers mustHave slug }
  requirements { name value } stats { name value }
}
fragment NyxihMobalyticsEquipmentRune on Poe2DocumentUgWidgetEquipmentRuneV1 { slug iconUrl }`;

function mobalyticsEquipmentQuery(ref) {
  const { field, inputType } = mobalyticsDocumentLookup(ref);
  return `query NyxihMobalyticsEquipment($input: ${inputType}) {
  poe2 { documents { ${field}(input: $input) {
    error errorMessage
    data { ... on Poe2UserGeneratedDocument { data { name buildVariants { values { id equipment {
      amulet { commonItem { ...NyxihMobalyticsEquipmentItem } }
      belt { commonItem { ...NyxihMobalyticsEquipmentItem } }
      body { commonItem { ...NyxihMobalyticsEquipmentItem } runes { ...NyxihMobalyticsEquipmentRune } }
      boots { commonItem { ...NyxihMobalyticsEquipmentItem } runes { ...NyxihMobalyticsEquipmentRune } }
      gloves { commonItem { ...NyxihMobalyticsEquipmentItem } runes { ...NyxihMobalyticsEquipmentRune } }
      helmet { commonItem { ...NyxihMobalyticsEquipmentItem } runes { ...NyxihMobalyticsEquipmentRune } }
      flask1 { commonItem { ...NyxihMobalyticsEquipmentItem } }
      flask2 { commonItem { ...NyxihMobalyticsEquipmentItem } }
      charm1 { commonItem { ...NyxihMobalyticsEquipmentItem } }
      charm2 { commonItem { ...NyxihMobalyticsEquipmentItem } }
      charm3 { commonItem { ...NyxihMobalyticsEquipmentItem } }
      leftRing { commonItem { ...NyxihMobalyticsEquipmentItem } }
      rightRing { commonItem { ...NyxihMobalyticsEquipmentItem } }
      extraRing { commonItem { ...NyxihMobalyticsEquipmentItem } }
      mainHand {
        set1 { commonItem { ...NyxihMobalyticsEquipmentItem } runes { ...NyxihMobalyticsEquipmentRune } }
        set2 { commonItem { ...NyxihMobalyticsEquipmentItem } runes { ...NyxihMobalyticsEquipmentRune } }
      }
      offHand {
        set1 { commonItem { ...NyxihMobalyticsEquipmentItem } runes { ...NyxihMobalyticsEquipmentRune } }
        set2 { commonItem { ...NyxihMobalyticsEquipmentItem } runes { ...NyxihMobalyticsEquipmentRune } }
      }
    } } } } } } }
  } } }
${MOBALYTICS_EQUIPMENT_FRAGMENTS}`;
}

/** Authoritative per-item stats/requirements/descriptions from Mobalytics' planner. */
async function fetchMobalyticsEquipment(ref, { fetchImpl = globalThis.fetch } = {}) {
  if (!ref || ref.game !== 'poe2' || typeof fetchImpl !== 'function') return { ok: false };
  try {
    const response = await fetchImpl(`${MOBALYTICS_ORIGIN}/api/poe-2/v1/graphql/query`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'User-Agent': `Nyxih/${APP_VERSION} (Path of Exile companion; +https://github.com/Kyro-Sohlen/nyxih)`
      },
      body: JSON.stringify({
        operationName: 'NyxihMobalyticsEquipment',
        query: mobalyticsEquipmentQuery(ref),
        variables: { input: mobalyticsDocumentLookup(ref).input }
      })
    });
    if (!response?.ok) return { ok: false };
    const payload = await response.json();
    if (Array.isArray(payload?.errors) && payload.errors.length) return { ok: false };
    const { field } = mobalyticsDocumentLookup(ref);
    const document = payload?.data?.poe2?.documents?.[field]?.data?.data;
    const values = document?.buildVariants?.values;
    if (!Array.isArray(values)) return { ok: false };
    return {
      ok: true,
      variants: values.map((variant) => ({
        id: String(variant.id),
        slots: normalizeMobalyticsEquipment(variant.equipment || {})
      }))
    };
  } catch {
    return { ok: false };
  }
}

/**
 * Guides without a top-level PoB code can still expose native Build Planner
 * variants. Each variant has an exportToGame JSON string. Convert those six
 * progress variants into our PoB-shaped viewer XML (trees/items/gems only;
 * the native planner has no calculated stats).
 */
async function fetchNativeMobalyticsBuild(documentId, ref, data, fetchImpl) {
  const endpoint = `${MOBALYTICS_ORIGIN}/api/poe-2/v1/graphql/query`;
  const headers = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'User-Agent': `Nyxih/${APP_VERSION} (Path of Exile companion; +https://github.com/Kyro-Sohlen/nyxih)`
  };
  const graphql = async (body) => {
    const response = await fetchImpl(endpoint, { method: 'POST', headers, body: JSON.stringify(body) });
    if (!response?.ok) throw new Error(`Mobalytics returned ${response?.status || 'no response'}`);
    return response.json();
  };
  const variantQuery = `query NyxihMobalyticsNative($input: Poe2UserGeneratedDocumentInputById!) {
  poe2 { documents { userGeneratedDocumentById(input: $input) {
    error errorMessage
    data { ... on Poe2UserGeneratedDocument { data { buildVariants { values { id
      passiveTree {
        mainTree { selectedSlugs }
        ascendancyTree { selectedSlugs }
        set1Tree { selectedSlugs }
        set2Tree { selectedSlugs }
      }
      skillGems { gems { activeSkill { name level } subSkills { gemSlug } } }
    } } } } }
  } } }
}`;
  try {
    const listing = await graphql({ operationName: 'NyxihMobalyticsNative', query: variantQuery, variables: { input: { id: documentId } } });
    if (Array.isArray(listing?.errors) && listing.errors.length) return null;
    const listed = listing?.data?.poe2?.documents?.userGeneratedDocumentById?.data?.data?.buildVariants?.values;
    if (!Array.isArray(listed) || !listed.length) return null;
    const exportQuery =
      'query ExportBuild($input: Poe2UserGeneratedDocumentInputById!, $variantId: String!) { ' +
      'poe2 { documents { userGeneratedDocumentById(input: $input) { error errorMessage data { exportToGame(variantId: $variantId) } } } } }';
    const settled = await Promise.all(listed.map(async (variant) => {
      try {
        const result = await graphql({
          operationName: 'ExportBuild',
          query: exportQuery,
          variables: { input: { id: documentId }, variantId: String(variant.id) }
        });
        const raw = result?.data?.poe2?.documents?.userGeneratedDocumentById?.data?.exportToGame;
        if (!raw) return null;
        const exported = typeof raw === 'string' ? JSON.parse(raw) : raw;
        return {
          id: String(variant.id),
          export: exported,
          skillGems: variant.skillGems || { gems: [] },
          // exportToGame's early-level passives can contain attribute-node
          // picks that are not actual tree allocations. The planner's own
          // selectedSlugs lists are authoritative for the four PoE 2 trees.
          passiveTree: variant.passiveTree || null
        };
      } catch {
        return null;
      }
    }));
    const variants = settled.filter(Boolean);
    if (!variants.length) return null;
    const xml = buildNativeMobalyticsXml(variants, { name: data?.name || '' });
    const equipment = await fetchMobalyticsEquipment(ref, { fetchImpl });
    const equipmentByVariant = new Map(
      (equipment.ok ? equipment.variants : []).map((variant) => [variant.id, variant.slots])
    );
    if (xml.length > MAX_XML_LENGTH) return { ok: false, message: 'The Mobalytics native build is too large.' };
    return {
      ok: true,
      xml,
      format: 'mobalytics-native',
      source: 'mobalytics',
      url: ref.url,
      name: typeof data?.name === 'string' ? data.name : '',
      game: 'poe2',
      itemMetadata: equipment.ok
        ? {
            variants: variants.map((variant) => ({
              id: String(variant.id),
              slots: equipmentByVariant.get(String(variant.id)) || null
            }))
          }
        : null
    };
  } catch {
    return null;
  }
}

function poeNinjaHeaders() {
  return {
    Accept: 'application/json',
    'User-Agent': `Nyxih/${APP_VERSION} (Path of Exile companion; +https://github.com/Kyro-Sohlen/nyxih)`
  };
}

async function fetchPoeNinjaPob(ref, { fetchImpl = globalThis.fetch } = {}) {
  if (typeof fetchImpl !== 'function') {
    return { ok: false, message: 'This app cannot fetch poe.ninja links in this environment.' };
  }
  try {
    const snapshotsResponse = await fetchImpl(
      `${POENINJA_ORIGIN}/poe2/api/data/snapshot-versions?league=${encodeURIComponent(ref.league)}`,
      { headers: poeNinjaHeaders() }
    );
    if (!snapshotsResponse?.ok) {
      return { ok: false, message: `poe.ninja returned ${snapshotsResponse ? snapshotsResponse.status : 'no response'} for that build league.` };
    }
    const snapshots = await snapshotsResponse.json();
    const snapshot = Array.isArray(snapshots)
      ? snapshots.find((entry) => entry?.url === ref.league || entry?.snapshotName === ref.league) || snapshots[0]
      : null;
    if (!snapshot?.version || !snapshot?.snapshotName) {
      return { ok: false, message: 'poe.ninja did not have a current build snapshot for that league.' };
    }
    const accountCandidates = [];
    const withHash = ref.account.replace(/-(\d+)$/, '#$1');
    if (withHash !== ref.account) accountCandidates.push(withHash);
    accountCandidates.push(ref.account);
    let lastStatus = 0;
    for (const account of accountCandidates) {
      const params = new URLSearchParams({
        account,
        name: ref.name,
        overview: snapshot.snapshotName,
        timeMachine: ''
      });
      const response = await fetchImpl(
        `${POENINJA_ORIGIN}/poe2/api/builds/${encodeURIComponent(snapshot.version)}/character?${params}`,
        { headers: poeNinjaHeaders() }
      );
      lastStatus = response?.status || 0;
      if (!response?.ok) continue;
      const row = await response.json();
      const code = typeof row?.pathOfBuildingExport === 'string' ? row.pathOfBuildingExport.trim() : '';
      if (!code) continue;
      const decoded = code.startsWith('<') ? { ok: true, xml: code } : decodePobCode(code);
      if (!decoded.ok) return decoded;
      return {
        ...decoded,
        format: 'pob',
        source: 'poe.ninja',
        url: ref.url,
        name: typeof row?.name === 'string' ? row.name : ''
      };
    }
    return {
      ok: false,
      message:
        lastStatus === 404
          ? 'poe.ninja has no indexed build snapshot for this character in that league yet.'
          : `poe.ninja returned ${lastStatus || 'no response'} for that character.`
    };
  } catch (error) {
    return { ok: false, message: `Could not fetch poe.ninja: ${error?.message || 'network error'}` };
  }
}

function decodePobCode(code) {
  const compact = String(code || '').replace(/\s+/g, '');
  if (!compact) return { ok: false, message: 'Paste a Path of Building code or pobb.in link.' };
  if (compact.length > MAX_CODE_LENGTH) {
    return { ok: false, message: 'That Path of Building code is too large.' };
  }
  if (!/^[A-Za-z0-9_+/=-]+$/.test(compact)) {
    return { ok: false, message: 'That does not look like a Path of Building share code.' };
  }
  let bytes;
  try {
    bytes = Buffer.from(compact.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  } catch {
    return { ok: false, message: 'The share code could not be decoded.' };
  }
  if (!bytes.length) return { ok: false, message: 'The share code is empty.' };
  let inflated;
  try {
    inflated = zlib.inflateSync(bytes, { maxOutputLength: MAX_XML_LENGTH });
  } catch {
    try {
      inflated = zlib.inflateRawSync(bytes, { maxOutputLength: MAX_XML_LENGTH });
    } catch {
      return { ok: false, message: 'The share code could not be decompressed. Copy the full code and try again.' };
    }
  }
  const xml = inflated.toString('utf8').replace(/^\uFEFF/, '').trim();
  if (!xml || !/<PathOfBuilding(?:2)?[\s>]/i.test(xml)) {
    return { ok: false, message: 'Decompressed data is not a Path of Building build.' };
  }
  return { ok: true, xml };
}

function validSolvedSlug(value) {
  return /^[A-Za-z0-9._~-]{1,64}$/.test(String(value || '')) && !/(?:\.{1,2})$/.test(String(value || ''));
}

/**
 * SolvedExile has three link shapes: /b/<short>, /u/<handle>/<slug> and
 * /preview#b=<handle>/<slug>. The hash form is what the Share button emits for
 * vanity links; only the pathname is sent to the server, so the ref must be
 * read locally from the URL.
 */
function parseSolvedExileUrl(input) {
  let url;
  try {
    url = new URL(String(input || '').trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (!SOLVEDEXILE_HOSTS.has(url.hostname.toLowerCase())) return null;
  if (url.username || url.password) return null;
  const decodePart = (part) => {
    try {
      return decodeURIComponent(part);
    } catch {
      return '';
    }
  };
  const parts = url.pathname.split('/').filter(Boolean).map(decodePart);
  let kind = '';
  let handle = '';
  let slug = '';

  const hash = url.hash.startsWith('#') ? url.hash.slice(1) : '';
  if (hash) {
    try {
      const hashRef = new URLSearchParams(hash).get('b') || '';
      const slash = hashRef.indexOf('/');
      if (slash > 0) {
        handle = hashRef.slice(0, slash);
        slug = hashRef.slice(slash + 1);
        kind = 'vanity';
      } else if (hashRef) {
        slug = hashRef;
        kind = 'short';
      }
    } catch {
      /* malformed hash: fall through to the pathname */
    }
  }
  if (!kind && parts[0] === 'b' && parts[1]) {
    kind = 'short';
    slug = parts[1];
  } else if (!kind && parts[0] === 'u' && parts[1] && parts[2]) {
    kind = 'vanity';
    handle = parts[1];
    slug = parts[2];
  }
  if (!slug || !validSolvedSlug(slug)) return null;
  if (kind === 'vanity' && !validSolvedSlug(handle)) return null;
  if (kind === 'vanity') {
    return { kind, handle: handle.toLowerCase(), slug: slug.toLowerCase(), url: String(input || '').trim() };
  }
  return { kind: 'short', handle: null, slug: slug.toLowerCase(), url: String(input || '').trim() };
}

function isSolvedBuild(data) {
  return (
    data &&
    typeof data === 'object' &&
    data.v === 1 &&
    (data.game === 1 || data.game === 2) &&
    data.build &&
    typeof data.build === 'object' &&
    data.items &&
    typeof data.items === 'object' &&
    data.skills &&
    typeof data.skills === 'object' &&
    data.trees &&
    typeof data.trees === 'object'
  );
}

/** SolvedExile's own share code: `SEJ1:` + base64url(gzip(JSON)). */
function decodeSolvedCode(code) {
  const text = String(code || '').trim();
  if (!/^SEJ1:/i.test(text)) return { ok: false, message: 'That is not a SolvedExile build code.' };
  if (text.length > MAX_CODE_LENGTH) return { ok: false, message: 'That SolvedExile code is too large.' };
  const compact = text.slice(5).replace(/\s+/g, '');
  if (!compact || !/^[A-Za-z0-9_+/=-]+$/.test(compact)) {
    return { ok: false, message: 'The SolvedExile build code could not be decoded.' };
  }
  let bytes;
  try {
    bytes = Buffer.from(compact.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  } catch {
    return { ok: false, message: 'The SolvedExile build code could not be decoded.' };
  }
  let inflated;
  try {
    inflated = zlib.gunzipSync(bytes, { maxOutputLength: MAX_SOLVED_JSON_LENGTH });
  } catch {
    try {
      inflated = zlib.inflateSync(bytes, { maxOutputLength: MAX_SOLVED_JSON_LENGTH });
    } catch {
      return { ok: false, message: 'The SolvedExile build code could not be decompressed.' };
    }
  }
  let data;
  try {
    data = JSON.parse(inflated.toString('utf8'));
  } catch {
    return { ok: false, message: 'The SolvedExile build code is not valid build data.' };
  }
  if (!isSolvedBuild(data)) {
    return { ok: false, message: 'This SolvedExile build version is not supported yet.' };
  }
  return { ok: true, solved: data };
}

async function fetchSolvedExileShare(ref, { fetchImpl = globalThis.fetch } = {}) {
  if (typeof fetchImpl !== 'function') {
    return { ok: false, message: 'This app cannot fetch SolvedExile links in this environment.' };
  }
  const endpoint =
    ref.kind === 'vanity'
      ? `${SOLVEDEXILE_RPC_ORIGIN}/rest/v1/rpc/get_shared_build_by_handle`
      : `${SOLVEDEXILE_RPC_ORIGIN}/rest/v1/rpc/get_shared_build`;
  const body =
    ref.kind === 'vanity'
      ? { p_handle: ref.handle, p_slug: ref.slug }
      : { p_slug: ref.slug };
  let response;
  try {
    response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        apikey: SOLVEDEXILE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${SOLVEDEXILE_PUBLISHABLE_KEY}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': `Nyxih/${APP_VERSION} (Path of Exile companion; +https://github.com/Kyro-Sohlen/nyxih)`
      },
      body: JSON.stringify(body)
    });
  } catch (error) {
    return { ok: false, message: `Could not fetch SolvedExile: ${error?.message || 'network error'}` };
  }
  if (!response || !response.ok) {
    return {
      ok: false,
      message:
        response?.status === 404
          ? 'That SolvedExile share link does not exist or was unpublished.'
          : `SolvedExile returned ${response ? response.status : 'no response'}. Check the link and try again.`
    };
  }
  let rows;
  try {
    rows = await response.json();
  } catch {
    return { ok: false, message: 'SolvedExile returned an unreadable response.' };
  }
  const row = Array.isArray(rows) ? rows[0] : rows;
  if (!row || typeof row !== 'object' || typeof row.code !== 'string') {
    return { ok: false, message: 'That SolvedExile share link does not exist or was unpublished.' };
  }
  return { ok: true, row };
}

async function decodePobInput(input, { fetchImpl = globalThis.fetch } = {}) {
  const text = String(input || '').trim();
  if (!text) return { ok: false, message: 'Paste a Path of Building code or pobb.in link.' };
  if (text.startsWith('<')) {
    if (!/<PathOfBuilding(?:2)?[\s>]/i.test(text)) {
      return { ok: false, message: 'That XML is not a Path of Building build.' };
    }
    if (text.length > MAX_XML_LENGTH) {
      return { ok: false, message: 'That Path of Building XML is too large.' };
    }
    return { ok: true, xml: text, source: 'xml', url: null };
  }

  const solvedRef = parseSolvedExileUrl(text);
  if (solvedRef) {
    if (!BUILD_SOURCE_ACCESS.solvedExile) {
      return disabledSourceMessage('SolvedExile', 'Open the build in your browser and copy its Path of Building export code here.');
    }
    const fetched = await fetchSolvedExileShare(solvedRef, { fetchImpl });
    if (!fetched.ok) return fetched;
    const row = fetched.row;
    if (/^SEJ1:/i.test(row.code.trim())) {
      const decoded = decodeSolvedCode(row.code);
      if (!decoded.ok) return decoded;
      return {
        ...decoded,
        format: 'solved',
        source: 'solvedexile',
        url: solvedRef.url,
        name: typeof row.name === 'string' ? row.name : '',
        meta: {
          name: typeof row.name === 'string' ? row.name : '',
          summary: row.summary && typeof row.summary === 'object' ? row.summary : null,
          updatedAt: typeof row.updated_at === 'string' ? row.updated_at : null,
          guideUrl: typeof row.guide_url === 'string' ? row.guide_url : null,
          creator: row.creator && typeof row.creator === 'object' ? { code: row.creator.code || '', partner: row.partner || '' } : null
        }
      };
    }
    const decoded = decodePobCode(row.code);
    if (!decoded.ok) return decoded;
    return {
      ...decoded,
      format: 'pob',
      source: 'solvedexile',
      url: solvedRef.url,
      name: typeof row.name === 'string' ? row.name : '',
      summary: row.summary && typeof row.summary === 'object' ? row.summary : null
    };
  }
  if (/^https?:\/\/(?:app\.|www\.)?solvedexile\.com(?:\/|$)/i.test(text)) {
    return { ok: false, message: 'That SolvedExile link is not a supported share link.' };
  }

  if (/^SEJ1:/i.test(text)) {
    const decoded = decodeSolvedCode(text);
    if (!decoded.ok) return decoded;
    return { ...decoded, format: 'solved', source: 'solvedexile-code', url: null, name: '', meta: null };
  }

  const ninjaRef = parsePoeNinjaUrl(text);
  if (ninjaRef) {
    if (!BUILD_SOURCE_ACCESS.poeNinja) {
      return disabledSourceMessage(
        'poe.ninja',
        'Open the character page in your browser, use its Path of Building export button, and paste the export code here.'
      );
    }
    return await fetchPoeNinjaPob(ninjaRef, { fetchImpl });
  }
  if (/^https?:\/\/(?:www\.)?poe\.ninja(?:\/|$)/i.test(text)) {
    if (!BUILD_SOURCE_ACCESS.poeNinja) {
      return disabledSourceMessage(
        'poe.ninja',
        'Open the character page in your browser, use its Path of Building export button, and paste the export code here.'
      );
    }
    return { ok: false, message: 'Paste a poe.ninja PoE2 character page link (…/poe2/builds/<league>/character/<account>/<name> or …/poe2/profile/<account>/<league>/character/<name>).' };
  }

  const mobalyticsRef = parseMobalyticsUrl(text);
  if (mobalyticsRef) {
    if (!BUILD_SOURCE_ACCESS.mobalytics) {
      return disabledSourceMessage(
        'Mobalytics',
        'Open the build guide in your browser, copy its Path of Building export code if it has one, and paste that code here.'
      );
    }
    return await fetchMobalyticsPob(mobalyticsRef, { fetchImpl });
  }
  if (/^https?:\/\/(?:www\.)?mobalytics\.gg(?:\/|$)/i.test(text)) {
    if (!BUILD_SOURCE_ACCESS.mobalytics) {
      return disabledSourceMessage(
        'Mobalytics',
        'Open the build guide in your browser, copy its Path of Building export code if it has one, and paste that code here.'
      );
    }
    return { ok: false, message: 'Paste a public Mobalytics Path of Exile 1 or Path of Exile 2 build guide link.' };
  }

  const maxrollRef = parseMaxrollPlannerUrl(text);
  if (maxrollRef) {
    if (!BUILD_SOURCE_ACCESS.maxroll) {
      return disabledSourceMessage(
        'Maxroll',
        'Open the build guide in your browser, copy its Path of Building export code if it has one, and paste that code here.'
      );
    }
    return await fetchMaxrollPlanner(maxrollRef, { fetchImpl });
  }
  if (/^https?:\/\/(?:www\.)?maxroll\.gg(?:\/|$)/i.test(text)) {
    if (!BUILD_SOURCE_ACCESS.maxroll) {
      return disabledSourceMessage(
        'Maxroll',
        'Open the build guide in your browser, copy its Path of Building export code if it has one, and paste that code here.'
      );
    }
    return { ok: false, message: 'Paste a Maxroll Path of Exile 2 planner share link (…/poe2/planner/<id>).' };
  }

  const pobbTarget = parsePobbTarget(text);
  if (pobbTarget) {
    if (!BUILD_SOURCE_ACCESS.pobbIn) {
      return disabledSourceMessage('pobb.in', 'Open the build in your browser and copy its Path of Building export code here.');
    }
    if (typeof fetchImpl !== 'function') {
      return { ok: false, message: 'This app cannot fetch pobb.in links in this environment.' };
    }
    try {
      // Use the owner-documented public API (/:id/raw or /u/:username/:id/raw)
      // and identify Nyxih with a contact URL in the User-Agent.
      const response = await fetchImpl(`${POBB_ORIGIN}${pobbTarget.rawPath}`, {
        method: 'GET',
        redirect: 'follow',
        headers: {
          Accept: 'text/plain, */*;q=0.1',
          'User-Agent': `Nyxih/${APP_VERSION} (Path of Exile companion; +https://github.com/Kyro-Sohlen/nyxih)`
        }
      });
      if (!response || !response.ok) {
        return {
          ok: false,
          message: `pobb.in returned ${response ? response.status : 'no response'}. Check the link and try again.`
        };
      }
      const code = (await response.text()).trim();
      if (code.length > MAX_CODE_LENGTH) {
        return { ok: false, message: 'The pobb.in build is too large.' };
      }
      const decoded = decodePobCode(code);
      if (!decoded.ok) return decoded;
      return { ...decoded, source: 'pobb.in', url: `${POBB_ORIGIN}${pobbTarget.pagePath}` };
    } catch (error) {
      return { ok: false, message: `Could not fetch pobb.in: ${error?.message || 'network error'}` };
    }
  }

  const decoded = decodePobCode(text);
  if (!decoded.ok) return decoded;
  return { ...decoded, source: 'code', url: null };
}

/** A small clipboard-shaped item for the existing gem price-check pipeline. */
function gemItemText(gem = {}) {
  const name = String(gem.name || '').trim().slice(0, 120);
  if (!name) return '';
  const level = Math.max(1, Math.min(100, Number(gem.level) || 1));
  const quality = Math.max(0, Math.min(100, Number(gem.quality) || 0));
  const support = gem.support === true || /\bsupport\b/i.test(String(gem.gemId || ''));
  const lines = [
    `Item Class: ${support ? 'Support Gems' : 'Skill Gems'}`,
    'Rarity: Gem',
    name,
    '--------',
    `Level: ${level}`,
    `Quality: ${quality}`
  ];
  if (gem.corrupted) lines.push('--------', 'Corrupted');
  return lines.join('\n');
}

function itemHeader(raw) {
  const lines = String(raw || '')
    .replace(/\r/g, '')
    .split('\n')
    .map((line) => line.trim());
  const rarityIndex = lines.findIndex((line) => /^Rarity:/i.test(line));
  const rarity = rarityIndex >= 0
    ? lines[rarityIndex].replace(/^Rarity:\s*/i, '').trim().toLowerCase()
    : 'normal';
  const candidates = lines
    .slice(rarityIndex >= 0 ? rarityIndex + 1 : 0)
    .filter(
      (line) =>
        line &&
        line !== '--------' &&
        !/^Implicits:/i.test(line) &&
        !/^Item Level:/i.test(line) &&
        !/^Requires Level/i.test(line)
    );
  const firstName = candidates[0] || '';
  const second = candidates[1] || '';
  const secondLooksLikeBase =
    Boolean(second) &&
    !/^\d/.test(second) &&
    !/^[+%]/.test(second) &&
    !/^(Adds|Grants|Has|You |Skills |Trigger |Allocates |Corrupted)/i.test(second) &&
    !second.includes('%') &&
    !second.includes(':');
  const needsBase = rarity === 'rare' || rarity === 'magic' || rarity === 'unique';
  return {
    rarity,
    firstName,
    baseType: needsBase ? (secondLooksLikeBase ? second : firstName) : firstName
  };
}

function baseClassMap(game) {
  const normalizedGame = game === 'poe1' ? 'poe1' : 'poe2';
  if (baseClassMaps.has(normalizedGame)) return baseClassMaps.get(normalizedGame);
  const map = new Map();
  // Shipped compact map generated by scripts/build-base-class-map.mjs. The
  // full RePoE exports under data/*/game are development snapshots and are
  // excluded from the installer, so this file is what installed Builds uses.
  try {
    const shipped = path.join(__dirname, '..', '..', 'data', normalizedGame, 'base-classes.json');
    const data = JSON.parse(fs.readFileSync(shipped, 'utf8'));
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      for (const [name, itemClass] of Object.entries(data)) {
        if (typeof name === 'string' && typeof itemClass === 'string') {
          map.set(name.toLowerCase(), itemClass);
        }
      }
    }
    if (map.size) {
      baseClassMaps.set(normalizedGame, map);
      return map;
    }
  } catch {
    /* fall back to development game exports when the compact map is absent */
  }
  try {
    const candidates = [
      path.join(__dirname, '..', '..', 'data', normalizedGame, 'game', 'base_items.min.json'),
      path.join(__dirname, '..', '..', 'data', normalizedGame, 'game', 'base_items.json')
    ];
    const file = candidates.find((candidate) => fs.existsSync(candidate));
    if (file) {
      const data = JSON.parse(fs.readFileSync(file, 'utf8'));
      for (const value of Object.values(data)) {
        if (!value || typeof value !== 'object') continue;
        const name = typeof value.name === 'string' ? value.name.toLowerCase() : '';
        const itemClass = typeof value.item_class === 'string' ? value.item_class : '';
        if (name && itemClass && !map.has(name)) map.set(name, itemClass);
      }
    }
  } catch {
    /* an uncertain class is reported to the user before any search */
  }
  baseClassMaps.set(normalizedGame, map);
  return map;
}

/**
 * PoB's item blocks omit the clipboard's "Item Class:" header. Resolve it from
 * the same local base-item database the price check already ships, then map
 * internal class names (TrapTool, Warstaff, UtilityFlask...) to trade's printed
 * class names. Returns '' when the base is unknown.
 */
function inferPobItemClass(raw, game = 'poe2') {
  const header = itemHeader(raw);
  if (!header.baseType) return '';
  const local = baseClassMap(game).get(header.baseType.toLowerCase()) || '';
  if (!local) return '';
  return LOCAL_CLASS_ALIASES[local] || normalizeClass(local);
}

/**
 * Prepare a PoB item block for the existing price-check parser. Implicits: N
 * is PoB bookkeeping, not a trade modifier. The raw item on screen/copy is not
 * modified; this only builds the text sent to the trade query pipeline.
 */
function preparePobItemText(raw, game = 'poe2') {
  const source = String(raw || '').replace(/\r/g, '').trim();
  if (!source) return { ok: false, message: 'This item has no item text.' };
  const lines = source.split('\n');
  const implicitIndex = lines.findIndex((line) => /^Implicits:\s*\d+\s*$/i.test(line.trim()));
  const addItemClass = (head) => {
    if (head.some((line) => /^Item Class:/i.test(line.trim()))) return head;
    const itemClass = inferPobItemClass(source, game);
    if (!itemClass) return null;
    return [`Item Class: ${itemClass}`, ...head];
  };
  if (implicitIndex >= 0) {
    // PoB prints one flat item block, with no clipboard section dividers. The
    // shared Trade parser starts reading modifiers after the Item Level section;
    // without dividers every rare becomes "no mods" and only uniques still work
    // through their name/layout fallback. Rebuild the clipboard's section shape:
    // header, metadata/properties, then all modifiers.
    const rarityIndex = lines.findIndex((line) => /^Rarity:/i.test(line.trim()));
    const rarity = rarityIndex >= 0 ? lines[rarityIndex].replace(/^Rarity:\s*/i, '').trim().toLowerCase() : '';
    const nameLineCount = ['rare', 'unique', 'magic'].includes(rarity) ? 2 : 1;
    const headerEnd = Math.min(implicitIndex, Math.max(0, rarityIndex + 1 + nameLineCount));
    const head = addItemClass(lines.slice(0, headerEnd));
    if (!head) {
      return {
        ok: false,
        message: 'This item base is not in the local item database yet, so Trade Search cannot classify it.'
      };
    }
    const metadata = lines.slice(headerEnd, implicitIndex).map((line) => {
      const quality = line.trim().match(/^Quality:\s*(\d+)\s*$/i);
      return quality ? `Quality: +${quality[1]}%` : line;
    });
    const modifiers = lines.slice(implicitIndex + 1);
    const sections = [head];
    if (metadata.some((line) => line.trim())) sections.push(metadata);
    if (modifiers.some((line) => line.trim())) sections.push(modifiers);
    return { ok: true, text: sections.map((section) => section.join('\n')).join('\n--------\n') };
  }
  // Already-clipboard-shaped text (or a simple test snippet): keep its layout,
  // only fill in a missing class and drop PoB's bookkeeping marker if present.
  const text = lines.filter((line) => !/^Implicits:\s*\d+\s*$/i.test(line.trim())).join('\n');
  if (/^Item Class:/im.test(text)) return { ok: true, text };
  const itemClass = inferPobItemClass(text, game);
  if (!itemClass) {
    return {
      ok: false,
      message: 'This item base is not in the local item database yet, so Trade Search cannot classify it.'
    };
  }
  return { ok: true, text: `Item Class: ${itemClass}\n${text}` };
}

module.exports = {
  MAX_CODE_LENGTH,
  MAX_XML_LENGTH,
  BUILD_SOURCE_ACCESS,
  parsePobbTarget,
  parsePobbSlug,
  parsePoeNinjaUrl,
  fetchPoeNinjaPob,
  parseMobalyticsUrl,
  fetchMobalyticsPob,
  fetchMobalyticsEquipment,
  mobalyticsEquipmentQuery,
  extractMobalyticsGuideNotes,
  parseMaxrollPlannerUrl,
  fetchMaxrollPlanner,
  decodePobCode,
  decodeSolvedCode,
  parseSolvedExileUrl,
  fetchSolvedExileShare,
  decodePobInput,
  gemItemText,
  inferPobItemClass,
  preparePobItemText
};
