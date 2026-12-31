# Security

## Reporting a vulnerability

Open a **private** security advisory on GitHub (Security → Report a vulnerability) or contact the
maintainer privately. Do not file public issues for exploitable bugs.

## Secret handling

- The NaN API key is stored **encrypted** in Orca's plugin secret store (`secrets:own`, OS keyring),
  or read at runtime from `NAN_API_KEY` / Copilot CLI `providers.json`. It is never written to code,
  logs, plugin storage, snapshots or screenshots.
- The panel frame has **no network access** (CSP); only the worker calls the configured API
  endpoint and cached public intelligence sources.
- The key is sent as a Bearer token to whichever endpoint `settings.baseUrl` configures (default
  `https://api.nan.builders/v1`). `sanitizeBaseUrl` only checks the scheme: https, or http on localhost
  for dev; anything else falls back to the default. The host is not restricted, so a custom https
  endpoint receives the key: only configure one you trust.

## Command-injection allowlists (directory review #11)

`modelId` values can originate from provisional rows of the remote `/v1/usage` response (including
with a custom `baseUrl`), so they are **never** interpolated into a shell command unvalidated:

- `MODEL_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/` rejects whitespace, quotes, shell
  metacharacters and a leading `-`.
- `agent` must be in `LAUNCH_AGENTS` (`pi`, `copilot`).
- Both `agent.launchWithModel` (worker) and `launchInjectionFor`/`applyArm` (hook path) reject
  invalid values instead of injecting them. Covered by `src/launch.test.ts`.

## Trust model

The plugin uses the `trusted-worker` profile: its Node worker runs with your user access. Install
only from this repository / its tagged releases and review the requested capabilities at install.