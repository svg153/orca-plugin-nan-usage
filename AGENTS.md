# Agent instructions

Rules for **AI coding agents** working in this repository. Humans: see [CONTRIBUTING.md](CONTRIBUTING.md).
These rules are mandatory and mirror the human workflow so every contributor behaves the same way.

## Read first

1. [CONTRIBUTING.md](CONTRIBUTING.md) — workflow, ground rules, i18n, media.
2. [SECURITY.md](SECURITY.md) — secret handling and the injection allowlists.
3. `orca-plugin.json` — manifest, capabilities, contributions, `engines.orca`.

## Hard rules

- **English only** for repo docs, code comments, commits, PRs and issue comments. UI strings via
  `src/i18n.ts` (English source). Never hardcode Spanish as the default.
- **Never commit or print secrets** (API keys, tokens, `.env`, `providers.json`). Redact in logs.
  Demo media may show aggregate metrics but never a key.
- **Never use NaN Builders' official logo/isotype** as our icon/cover/header. Keep the plugin's own
  distinct mark and the "unofficial community plugin" disclaimer in manifest + README.
- **Never interpolate unvalidated remote strings into commands.** `modelId` must pass
  `MODEL_ID_RE`; `agent` must be in `LAUNCH_AGENTS` (`src/launch.ts`). Reject, don't sanitize-by-hope.
- **Do not suppress types** (`as any`, `@ts-ignore`) or delete failing tests to go green.
- **Do not commit directly to `main`.** Branch → PR → review → merge. Link the issue.

## Required verification before claiming done

```bash
orca plugin validate .    # must print ok
orca plugin test .        # all tests pass; report the count
```
For UI changes also capture visual evidence:
```bash
orca plugin dev reload .
orca plugin shot local.nan-usage --panel nan-usage
```
New capabilities/hooks change the approval fingerprint: `dev reload` prints `--approve <fp>`;
approval is a human decision — surface it, don't assume it.

## Scope discipline

- One concern per PR. Prefer pure helpers in `src/*.ts` with unit tests over logic inside the frame.
- The panel frame has **no network and no `node:*`**; keep DOM logic in `src/ui.ts`, pure math in
  `src/view.ts` / `format.ts` / `model-intel.ts` / `launch.ts`.
- `orca plugin check` does not render `html` panels; use `shot` for visual verification.
- Respect `engines.orca` gates when using newer manifest fields / host methods.

## Reporting

When you finish, report: what changed, test count, validate result, PR link, and (for UI) shot paths.
If you addressed a directory-review issue, comment on it with the release tag + evidence and mention
the reviewer.