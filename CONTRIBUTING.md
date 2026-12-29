# Contributing

Thanks for helping improve **NaN Usage for Orca**! This repo is international: **all repository
documentation, code comments, commit messages and PR text are in English.** The extension UI is
multilingual (English source, Spanish translation) — see [i18n](#i18n).

These rules apply to **everyone: human contributors and AI agents alike.** Agents must also read
[AGENTS.md](AGENTS.md).

## Ground rules

1. **English everywhere in the repo.** README, docs, comments, commits, PRs, issue comments.
   UI strings go through `src/i18n.ts` (English source + translations), never hardcoded Spanish.
2. **No secrets, ever.** Never commit API keys, tokens, `.env`, `providers.json`, or real
   screenshots that expose a key. Demo media may show aggregate metrics only.
3. **No third-party official branding.** Do not use NaN Builders' official isotype/logo as our
   icon/cover/header. Use the plugin's own distinct mark. State clearly that this is an
   *unofficial community plugin* (manifest `description`, README, cover).
4. **Security-sensitive code is allowlisted.** `modelId` must pass `MODEL_ID_RE` and `agent` must
   be in `LAUNCH_AGENTS` before any command/env injection (`src/launch.ts`). Never interpolate
   remote-derived strings into a shell command unvalidated.
5. **Keep the gates green.** Every change must pass `orca plugin validate .` and
   `orca plugin test .`. Add/extend tests for new logic (pure helpers preferred).
6. **Small, reviewable PRs.** One concern per PR. Link the issue it addresses (`Fixes #N` /
   `Relates to #N`). Include evidence (test counts, validate output, screenshots/shots).

## Workflow

1. Open or pick an issue. Discuss scope there if unclear.
2. Branch from `main`: `feat/…`, `fix/…`, `docs/…`, `chore/…`.
3. Implement + tests. Run:
   ```bash
   orca plugin validate .
   orca plugin test .
   orca plugin dev reload .        # if you need to see it live (new caps → re-approve)
   orca plugin shot local.nan-usage --panel nan-usage   # visual evidence for UI changes
   ```
4. Commit with a conventional prefix (`feat:`, `fix:`, `docs:`, `chore:`, `test:`), English subject.
5. Open a PR against `main`, link the issue, paste evidence (tests pass count, validate ok, shots).
6. After merge, tag a release (`vX.Y.Z`) when the change is user-facing; the directory indexer
   re-reviews tagged releases.

## Vendored Orca types

Orca generates host types into `.orca/types/`, which Orca git-ignores. They are vendored in
`orca-types/` so CI typecheck is reproducible. After an Orca upgrade: run `orca plugin dev reload .`
then copy `.orca/types/*` into `orca-types/` and commit.

## i18n

- English is the source language in `panel.html` and `src/ui.ts`.
- Translatable static nodes carry `data-i18n="key"`; add the key to `DICT` in `src/i18n.ts` with
  `en` (source) and `es` (translation). Dynamic strings use `t(key)`.
- Default language follows `orca.locale`, falling back to English; the header selector overrides
  and persists. Do not hardcode a non-English default.

## Adding a model to the intelligence

Edit `src/model-intel.ts`: add a row (id, name, useCases, tier, rates, badges, blurb in English).
Rates come from `nan.builders/model-guide`; leave `null` when unpublished (effective cost is then
computed from real usage). Uncatalogued models appearing in usage already show as provisional rows.

## Media (demo video / screenshots)

- Regenerate screenshots with `orca plugin shot … --panel nan-usage` (panel-only, not window).
- The demo video is built from frames (`PIL`) + `ffmpeg`; keep captions English and never show secrets.
- Listing screenshots must be ≥1280×800; panel shots are cropped/letterboxed accordingly.

## Code of conduct

Be respectful and constructive. This is a community plugin; assume good faith.