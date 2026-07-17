---
name: release
description: Defines the UniTools pre-release checklist, covering build, icons, permissions, installer testing, Windows and Linux compatibility, version bump, and changelog generation. Use when preparing, packaging, or shipping a release or new version.
---

# Release

Before release:

Build

Check icons

Check permissions

Test installer

Test Windows

Test Linux compatibility

Update version

Generate changelog

## Auto-update (signed releases)

The app self-updates via the Tauri updater plugin (see
`src-tauri/src/updater/`). Every release must be **signed** or clients reject it.

1. **Bump the version** in both `package.json` and `src-tauri/tauri.conf.json`
   (they must match — the updater compares against `tauri.conf.json`'s version).
2. **Sign at build time** by exporting the private key before `tauri build`:
   - `TAURI_SIGNING_PRIVATE_KEY` = contents of `src-tauri/.tauri/unitools.key`
     (or `TAURI_SIGNING_PRIVATE_KEY_PATH` pointing at it).
   - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` = the key password (empty for the dev
     key). The private key is **git-ignored** — never commit it; store it as a
     CI secret for automated releases. The matching **public** key already lives
     in `tauri.conf.json` → `plugins.updater.pubkey`.
3. `createUpdaterArtifacts` is on, so the build emits a `.sig` next to each
   installer (NSIS `-setup.exe` / MSI).
4. **Publish** the installers + their `.sig` files to a GitHub release and add a
   `latest.json` manifest (version, notes, per-platform `url` + `signature`).
   The updater endpoint in `tauri.conf.json` points at
   `.../releases/latest/download/latest.json` — update the `UniTools/UniTools`
   owner/repo placeholder to the real repository.
5. Verify: a previous build should detect the new release from **About → Check
   for updates**, download, verify the signature and relaunch.
