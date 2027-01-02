import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawn } from 'node:child_process';

const guard = path.resolve('src/main/stdio.js');

/** Run a noisy child and close the read end of its stdout after the first chunk. */
function closedPipeChild(useGuard) {
  return new Promise((resolve) => {
    const requireGuard = useGuard
      ? `require(${JSON.stringify(guard)}).guardProcessOutput();`
      : '';
    const code =
      requireGuard +
      "let n=0; const t=setInterval(()=>{ process.stdout.write('tick '+n+'\\n'); if(++n>=80) clearInterval(t); },2);";
    const child = spawn(process.execPath, ['-e', code], { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    let dropped = false;
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.stdout.on('data', () => {
      if (dropped) return;
      dropped = true;
      child.stdout.destroy();
    });
    child.on('exit', (exitCode, signal) => resolve({ exitCode, signal, stderr }));
  });
}

test('a reader closing stdout after an update restart cannot cause an unhandled EPIPE', async () => {
  const unguarded = await closedPipeChild(false);
  assert.notEqual(unguarded.exitCode, 0, 'the reproduction really triggers an unhandled closed-pipe write');
  assert.match(unguarded.stderr, /EPIPE/);
  const guarded = await closedPipeChild(true);
  assert.equal(guarded.signal, null);
  assert.equal(guarded.exitCode, 0, 'the guarded process finishes normally after its diagnostic reader exits');
  assert.doesNotMatch(guarded.stderr, /EPIPE|Unhandled 'error' event/);
});
