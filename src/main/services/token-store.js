'use strict';

/**
 * Services token storage.
 *
 * The service token is the only secret the bridge owns. It is written to
 * `<userData>/services-token.bin` encrypted with Electron `safeStorage`
 * (DPAPI on Windows). If `safeStorage` is unavailable, linking fails with a
 * clear error instead of ever writing plaintext.
 *
 * `NYXIH_SERVICES_TOKEN` is a test-only override: it supplies a bearer token in
 * memory and is never written to disk. `clear()` suppresses an env override for
 * the rest of the process so local unlink works in tests too.
 */

const fs = require('node:fs');
const path = require('node:path');

const TOKEN_FILE = 'services-token.bin';
const ENV_KEY = 'NYXIH_SERVICES_TOKEN';
// Backend tokens are `nxs_` + 64 hex chars; allow other opaque test tokens too
// as long as they are a single printable token.
const TOKEN_RE = /^[A-Za-z0-9._~+/=-]{8,256}$/;

function isUsableToken(value) {
  if (typeof value !== 'string') return false;
  const token = value.trim();
  return TOKEN_RE.test(token);
}

function createTokenStore({
  safeStorage = null,
  userDataDir = '',
  env = process.env || {},
  fileName = TOKEN_FILE,
  fsImpl = fs,
  memoryOnly = false
} = {}) {
  const tokenPath = userDataDir ? path.join(userDataDir, fileName) : '';
  // A test override may be supplied via env or injected directly.
  let envSuppressed = false;
  let memoryToken = '';
  let memorySource = '';

  function readEnvToken() {
    if (envSuppressed) return '';
    const raw = env && typeof env === 'object' ? env[ENV_KEY] : '';
    if (!isUsableToken(raw)) return '';
    return raw.trim();
  }

  function safeStorageAvailable() {
    try {
      return Boolean(
        safeStorage &&
          typeof safeStorage.isEncryptionAvailable === 'function' &&
          safeStorage.isEncryptionAvailable() &&
          typeof safeStorage.encryptString === 'function' &&
          typeof safeStorage.decryptString === 'function'
      );
    } catch {
      return false;
    }
  }

  /** Can a new token be persisted safely? */
  function canStore() {
    if (memoryOnly) return true;
    return Boolean(tokenPath) && safeStorageAvailable();
  }

  function readStoredToken() {
    if (memoryOnly) return '';
    if (!tokenPath) return '';
    let encrypted = null;
    try {
      encrypted = fsImpl.readFileSync(tokenPath);
    } catch {
      return '';
    }
    if (!encrypted || !encrypted.length) return '';
    if (!safeStorageAvailable()) return '';
    try {
      const plain = safeStorage.decryptString(Buffer.isBuffer(encrypted) ? encrypted : Buffer.from(encrypted));
      const token = typeof plain === 'string' ? plain.trim() : '';
      return isUsableToken(token) ? token : '';
    } catch {
      return '';
    }
  }

  /** Current bearer token, or ''. Never logs it. */
  function getToken() {
    const fromEnv = readEnvToken();
    if (fromEnv) return fromEnv;
    if (memoryToken) return memoryToken;
    return readStoredToken();
  }

  function source() {
    if (readEnvToken()) return 'env';
    if (memoryToken) return memorySource || 'memory';
    if (readStoredToken()) return 'file';
    return '';
  }

  function hasStoredToken() {
    return Boolean(readStoredToken());
  }

  /**
   * Persist a token encrypted. Returns `{ok:true}` or `{ok:false, error}`.
   * The env override is never written to disk; if it is active and the same
   * token is set, it stays in memory only.
   */
  function setToken(value) {
    const token = typeof value === 'string' ? value.trim() : '';
    if (!isUsableToken(token)) {
      return {
        ok: false,
        error: { code: 'invalid_token', message: 'Services returned an invalid token, so linking was stopped.' }
      };
    }
    if (memoryOnly) {
      memoryToken = token;
      memorySource = 'memory';
      return { ok: true, persisted: false };
    }
    const activeEnv = readEnvToken();
    if (activeEnv && activeEnv === token) {
      // Test override: keep it in memory only, never persist.
      memoryToken = '';
      memorySource = '';
      return { ok: true, persisted: false };
    }
    if (!safeStorageAvailable()) {
      return {
        ok: false,
        error: {
          code: 'secure_storage_unavailable',
          message:
            'Secure token storage is unavailable on this system, so the Services identity cannot be linked safely.'
        }
      };
    }
    if (!tokenPath) {
      return {
        ok: false,
        error: { code: 'secure_storage_unavailable', message: 'No writable app data folder for the Services token.' }
      };
    }
    let encrypted;
    try {
      encrypted = safeStorage.encryptString(token);
    } catch {
      return {
        ok: false,
        error: {
          code: 'secure_storage_failed',
          message: 'Could not encrypt the Services token. Linking was stopped.'
        }
      };
    }
    if (!encrypted || !encrypted.length) {
      return {
        ok: false,
        error: { code: 'secure_storage_failed', message: 'Could not encrypt the Services token.' }
      };
    }
    const tmp = `${tokenPath}.tmp`;
    try {
      fsImpl.mkdirSync(path.dirname(tokenPath), { recursive: true });
      fsImpl.writeFileSync(tmp, Buffer.isBuffer(encrypted) ? encrypted : Buffer.from(encrypted), { mode: 0o600 });
      fsImpl.renameSync(tmp, tokenPath);
    } catch {
      try {
        fsImpl.rmSync(tmp, { force: true });
      } catch {
        /* best effort cleanup */
      }
      return {
        ok: false,
        error: { code: 'token_write_failed', message: 'Could not store the Services token on disk.' }
      };
    }
    memoryToken = '';
    memorySource = '';
    return { ok: true, persisted: true };
  }

  /** Remove the stored token and suppress an env override for this process. */
  function clear() {
    envSuppressed = Boolean(readEnvToken());
    memoryToken = '';
    memorySource = '';
    if (!memoryOnly && tokenPath) {
      try {
        fsImpl.rmSync(tokenPath, { force: true });
      } catch {
        /* already gone / read-only */
      }
      try {
        fsImpl.rmSync(`${tokenPath}.tmp`, { force: true });
      } catch {
        /* best effort */
      }
    }
  }

  /** Inject a token for tests/SMOKE without touching disk or env. */
  function setMemoryToken(value) {
    const token = typeof value === 'string' ? value.trim() : '';
    if (isUsableToken(token)) {
      memoryToken = token;
      memorySource = 'memory';
    } else {
      memoryToken = '';
      memorySource = '';
    }
  }

  return {
    getToken,
    hasStoredToken,
    canStore,
    safeStorageAvailable,
    setToken,
    clear,
    source,
    setMemoryToken,
    tokenPath
  };
}

module.exports = {
  TOKEN_FILE,
  ENV_KEY,
  TOKEN_RE,
  isUsableToken,
  createTokenStore
};
