# Stable rollback backups

Known-good builds are kept both in git and as an offline, self-contained
snapshot outside the repo. Backups are not stored in git (the installed copy
and installers are hundreds of MB).

## 0.108.0 — Services is online (captured 2026-12-16, before window-focus work)

| Item | Value |
| --- | --- |
| Backup folder | `C:\AI\Projects\Nyxih-backups\0.108.0-stable-2026-12-16\` |
| Snapshot size | ~2.2 GB (2,457 files + checksum manifest) |
| App commit | `92b4d7b8d131b6932a3610e04445802d9ecfad48` |
| Git rollback refs | branch `stable/0.108.0`, annotated tag `stable-0.108.0` (pushed to origin) |
| Release tag | `v0.108.0` (commit `751fe44`; installers built from it) |
| Backend at capture | Worker 0.1.1, deployment `dd1d22c6-47c5-427d-a6f0-e0533c9ce851` |

Contents:

- `installed\nyxih-0.108.0\` — exact copy of the installed app directory.
- `release\` — setup/portable installers, `latest.yml`, blockmap, release notes.
- `source\nyxih-0.108.0-source.zip` — tracked source at `92b4d7b`.
- `git\nyxih-0.108.0-all-history.bundle` — full git history, all branches and tags.
- `backend\` — D1 SQL snapshot, Worker deployment history, backend IDs/commands.
- `userdata\` — non-secret user settings snapshot (no logs, caches or tokens).
- `RESTORE.md` — restore steps for app, source and backend.
- `SHA256SUMS.txt` — SHA-256 for every other file in the snapshot.

The Services token file did not exist at capture time (no identity was linked),
and the admin token is deliberately kept outside the backup at
`%APPDATA%\Nyxih\services-admin-token.txt`.

### Quick rollback

1. Stop Nyxih.
2. Run `release\Nyxih-0.108.0-setup.exe` (or copy `installed\nyxih-0.108.0\*`
   to `%LOCALAPPDATA%\Programs\nyxih\`).
3. For source: `git checkout stable/0.108.0` (or clone the bundle and check out
   the branch).
4. Backend: `npx wrangler rollback dd1d22c6-47c5-427d-a6f0-e0533c9ce851` for
   Worker code; D1 rows are restored separately from the SQL snapshot.

Full details live in the backup's `RESTORE.md`; never copy secrets or tokens
into the repo.
