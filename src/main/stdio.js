'use strict';

/**
 * Diagnostic output must never take down the app.
 *
 * A packaged Windows build can inherit a stdout/stderr pipe from the process
 * that launched it. When that reader exits (notably during an update/restart),
 * the next console write emits EPIPE on the stream. Node treats an unhandled
 * stream error as an uncaught exception, which Electron presents as the
 * "A JavaScript error occurred in the main process" dialog.
 *
 * Keep listeners installed for the lifetime of the process. We deliberately do
 * not log the failure: writing to the same broken stream would recurse.
 */
function guardProcessOutput(streams = [process.stdout, process.stderr]) {
  for (const stream of streams) {
    if (!stream || typeof stream.on !== 'function') continue;
    stream.on('error', () => {
      /* stdout/stderr are diagnostics only; a closed reader must not crash Nyxih. */
    });
  }
}

module.exports = { guardProcessOutput };
