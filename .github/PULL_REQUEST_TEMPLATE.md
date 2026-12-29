## What

<!-- One-paragraph summary of the change. -->

Fixes #<!-- issue number, or "Relates to #N" -->

## Type

- [ ] fix
- [ ] feat
- [ ] docs
- [ ] chore / CI
- [ ] security

## Checklist (see CONTRIBUTING.md / AGENTS.md)

- [ ] English in repo docs, comments, commits and this PR
- [ ] No secrets committed or printed; demo media shows no keys
- [ ] No third-party official branding used; unofficial-plugin status kept
- [ ] Security-sensitive inputs validated (allowlists), not sanitized by hope
- [ ] `npm run typecheck` and `npm run lint` pass
- [ ] `npm run test:ci` passes (pure suites)
- [ ] `orca plugin test .` passes (full suite) when worker/frame changed
- [ ] `orca plugin validate .` ok; UI changes include `orca plugin shot` evidence
- [ ] i18n: new static strings carry `data-i18n` + DICT entry (EN source, ES translation)

## Evidence

<!-- test counts, validate output, screenshot/shot paths, PR links -->