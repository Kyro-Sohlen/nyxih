/**
 * Local D1-compatible adapter backed by Node's built-in SQLite (Node 22.5+).
 * Used by local tests and dev-server.mjs; production uses the real D1 binding.
 */
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.join(here, '..', 'migrations');

export function createSqliteD1({ file = ':memory:' } = {}) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const raw = new DatabaseSync(file);
  raw.exec('PRAGMA foreign_keys = ON;');
  const files = fs
    .readdirSync(migrationsDir)
    .filter((name) => name.endsWith('.sql'))
    .sort();
  for (const name of files) {
    raw.exec(fs.readFileSync(path.join(migrationsDir, name), 'utf8'));
  }

  return {
    prepare(sql) {
      let params = [];
      const statement = {
        bind(...values) {
          params = values;
          return statement;
        },
        async first() {
          const row = raw.prepare(sql).get(...params);
          return row ? { ...row } : null;
        },
        async all() {
          const rows = raw.prepare(sql).all(...params);
          return { success: true, results: rows.map((row) => ({ ...row })) };
        },
        async run() {
          const info = raw.prepare(sql).run(...params);
          return {
            success: true,
            meta: {
              changes: Number(info.changes) || 0,
              last_row_id: Number(info.lastInsertRowid) || 0
            }
          };
        }
      };
      return statement;
    },
    async exec(sql) {
      raw.exec(sql);
    },
    _raw: raw
  };
}
