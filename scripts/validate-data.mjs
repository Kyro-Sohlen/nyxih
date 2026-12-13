#!/usr/bin/env node

/**
 * Validates the campaign JSON files against the documented schema 2 shape.
 *
 * Usage: npm run validate:data
 * Exit code 1 on any error, so it can gate a commit or a release.
 */

import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const DATA_DIR = join(ROOT, 'data');

const errors = [];
const warnings = [];

function fail(file, message) {
  errors.push(`${file}: ${message}`);
}

function warn(file, message) {
  warnings.push(`${file}: ${message}`);
}

function checkString(file, value, label) {
  if (typeof value !== 'string' || value.trim() === '') {
    fail(file, `${label} must be a non-empty string`);
    return false;
  }
  return true;
}

function checkGuide(file, zone, actId) {
  const label = `${actId}/${zone.name}`;
  if (zone.guide === undefined) {
    if (zone.objectives === undefined) fail(file, `${label}: needs guide or objectives`);
  } else {
  if (!Array.isArray(zone.guide)) {
    fail(file, `${label}: guide must be an array`);
    return;
  }
  for (const step of zone.guide) {
    checkString(file, step.title, `${label}: guide[].title`);
    if (step.optional !== undefined && typeof step.optional !== 'boolean') {
      fail(file, `${label}: guide[].optional must be a boolean`);
    }
    if (step.rewardText !== undefined && typeof step.rewardText !== 'string') {
      fail(file, `${label}: guide[].rewardText must be a string`);
    }
  }
  }
  if (zone.objectives !== undefined) {
    if (!Array.isArray(zone.objectives)) {
      fail(file, `${label}: objectives must be an array`);
      return;
    }
    for (const objective of zone.objectives) {
      checkString(file, objective.id, `${label}: objectives[].id`);
      checkString(file, objective.text, `${label}: objectives[].text`);
      if (objective.type !== undefined) checkString(file, objective.type, `${label}: objectives[].type`);
      if (objective.optional !== undefined && typeof objective.optional !== 'boolean') {
        fail(file, `${label}: objectives[].optional must be a boolean`);
      }
    }
  }
}

function validate(file, data) {
  if (data.schemaVersion !== 2) fail(file, 'schemaVersion must be 2');
  if (data.game !== 'poe1' && data.game !== 'poe2') fail(file, 'game must be "poe1" or "poe2"');
  checkString(file, data.dataVersion, 'dataVersion');
  if (typeof data.verified !== 'boolean') fail(file, 'verified must be a boolean');
  if (data.notes !== undefined) checkString(file, data.notes, 'notes');
  if (!Array.isArray(data.acts)) return fail(file, 'acts must be an array');

  const actIds = new Set();
  const zoneNames = new Set();

  for (const act of data.acts) {
    if (!checkString(file, act.id, 'act.id')) continue;
    checkString(file, act.name, `${act.id}.name`);
    if (actIds.has(act.id)) fail(file, `duplicate act id "${act.id}"`);
    actIds.add(act.id);

    if (!Array.isArray(act.zones)) {
      fail(file, `${act.id}.zones must be an array`);
      continue;
    }
    for (const zone of act.zones) {
      if (!checkString(file, zone.name, `${act.id}.zones[].name`)) continue;
      const key = String(zone.name).toLowerCase();
      if (zoneNames.has(key)) warn(file, `duplicate zone name "${zone.name}"`);
      zoneNames.add(key);
      checkGuide(file, zone, act.id);
    }
  }

  if (data.labs !== undefined) {
    if (!Array.isArray(data.labs)) fail(file, 'labs must be an array');
    else {
      for (const lab of data.labs) {
        checkString(file, lab.id, 'labs[].id');
        checkString(file, lab.name, 'labs[].name');
      }
    }
  }

  if (data.game === 'poe2' && data.acts.length < 6) {
    warn(file, 'PoE 2 campaign has fewer than six acts');
  }
}

const files = readdirSync(DATA_DIR).filter((name) => name.endsWith('-campaign.json'));
if (files.length === 0) fail('data', 'no *-campaign.json files found');

for (const file of files) {
  const full = join(DATA_DIR, file);
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(full, 'utf8'));
  } catch (error) {
    fail(file, `invalid JSON — ${error.message}`);
    continue;
  }
  validate(file, parsed);
}

for (const line of warnings) console.warn(`warn  ${line}`);
for (const line of errors) console.error(`error ${line}`);

if (errors.length) {
  console.error(`\n${errors.length} error(s), ${warnings.length} warning(s)`);
  process.exit(1);
}

console.log(`ok    ${files.length} file(s) valid, ${warnings.length} warning(s)`);
