import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const main = fs.readFileSync(new URL('../src/main/main.js', import.meta.url), 'utf8');

test('the global mouse hook keeps ownership of a lens drag once it starts', () => {
  // Native in-game drags are driven by the global hook; DOM pointer events are
  // only a fallback when the hook missed the press. Letting the DOM start clear
  // lensDrag made the lens follow sparse pointermove events slowly.
  const iconDrag = main.slice(main.indexOf('iconDrag: (payload)'), main.indexOf('closePrice,', main.indexOf('iconDrag: (payload)')));
  assert.match(iconDrag, /if \(payload\.phase === 'start'\) \{/);
  assert.match(iconDrag, /if \(lensDrag\) \{\s*iconDomDrag = null;\s*return;\s*\}/);
  assert.match(iconDrag, /if \(!iconDomDrag\) return;/);
  assert.doesNotMatch(iconDrag, /lensDrag = null/);
  // If the DOM fallback already started, the global hook takes over on the
  // same press instead of running two loops or getting stuck on stale state.
  // The press object (normal and hit-test-verified) is built in beginLensGesture.
  assert.match(
    main,
    /iconDomDrag = null;\s*\n\s*const press = \{[\s\S]*?\n  \};\s*\n\s*lensDrag = press;/
  );
});

test('overlap resolution never yanks the lens away while it is being dragged', () => {
  assert.match(main, /function resolveLensGuideOverlapInner\(\{ allowMoveLens = true \} = \{\}\)/);
  assert.match(main, /if \(!allowMoveLens\) return;/);
  assert.doesNotMatch(main, /placeGuideToggle|guideToggleWindow/);
  assert.match(main, /const dragging = Boolean\(lensDrag \|\| iconDomDrag \|\| surfaceDrag\);/);
  assert.match(main, /resolveLensGuideOverlap\(\{ allowMoveLens: !dragging \}\);/);
  // Settle on release through every drag path (hook, cursor fallback, DOM).
  assert.match(main, /if \(lensMoved\) resolveLensGuideOverlap\(\);/);
  assert.match(main, /if \(!moved\) toggleCompanion\(\);\s*\n\s*else resolveLensGuideOverlap\(\);/);
  assert.match(main, /iconDomDrag = null;\s*\n\s*resolveLensGuideOverlap\(\);/);
});
