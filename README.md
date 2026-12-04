# pi-tva-toolbox

[![npm](https://img.shields.io/npm/v/pi-tva-toolbox)](https://www.npmjs.com/package/pi-tva-toolbox) [![CI](https://github.com/asakin/pi-tva-toolbox/actions/workflows/ci.yml/badge.svg)](https://github.com/asakin/pi-tva-toolbox/actions/workflows/ci.yml) [![pi](https://img.shields.io/badge/pi-1.x-blue)](https://pi.dev) [![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)

pi-tva-toolbox — Tree · Versions · Alternatives. Session-tree tools for
[pi](https://pi.dev), the terminal coding agent.

pi keeps every session as a tree of branches (`/tree`). These tools rewind, fan out,
forget, and move those branches: rewinding a session to its first message, forking one
point into several labeled branches, forgetting selected turns on the active branch, and
forking a branch into a different working directory.

Requires pi 1.x and Node >= 22.19. Nothing leaves your machine: no extension in this
toolbox collects or sends telemetry, and none makes network requests.

Vocabulary: a *session tree* is the whole history of a session; a *branch* is one path
through it; the *active branch* is the one the model sees; a *turn* is one user message
and the reply to it; *rewind* moves the active branch back to an earlier point; *fork*
starts a new branch from a point.

## Extensions

| Extension | Trigger | What it does |
| --- | --- | --- |
| [pi-time-heist](extensions/pi-time-heist) | fork, then `/heist` | Fork a session from any point in its tree into a *different* working directory |
| [pi-fork-off](extensions/pi-fork-off) | `/fork-off` | Fork one point into several labeled branches, to explore in parallel |
| [pi-pluck](extensions/pi-pluck) | `/pluck` | Forget every turn matching a regex on the active branch (one note appended, nothing cloned or deleted); `/unpluck` restores |
| [pi-fresh](extensions/pi-fresh) | `/fresh`, `/clear` | Start a fresh branch at the root of the session, optionally with a label and branch summary |

## Install

The whole toolbox, one package:

```bash
pi install npm:pi-tva-toolbox
```

Or any extension on its own — each is published separately under `@arielsakin`:

```bash
pi install npm:@arielsakin/pi-time-heist
pi install npm:@arielsakin/pi-fork-off
pi install npm:@arielsakin/pi-pluck
pi install npm:@arielsakin/pi-fresh
```

Or straight from git (the toolbox):

```bash
pi install git:github.com/asakin/pi-tva-toolbox
```

To load only some of the toolbox's extensions, use the object form in your settings:

```json
{
  "packages": [
    {
      "source": "npm:pi-tva-toolbox",
      "extensions": ["node_modules/@arielsakin/pi-time-heist/src/index.ts"]
    }
  ]
}
```

## Development

### Layout

This repo contains four extensions, the umbrella package, and a shared library. Every tool under
`extensions/` is its own npm workspace and npm package (`@arielsakin/pi-*`), and the
root `pi-tva-toolbox` is an umbrella that depends on all of them, bundles them
(`bundleDependencies`), and points `pi.extensions` at
`node_modules/@arielsakin/<tool>/src/index.ts`. Shared internals live in `lib/`
(`@arielsakin/pi-tva-lib`, TypeScript source, a plain runtime dependency of
pi-time-heist).

Why an umbrella rather than one package: each tool stays installable and versionable
on its own, while `pi install npm:pi-tva-toolbox` gives the whole set in one step.
The pack test (`scripts/pack.test.mjs`) keeps the two in agreement by checking that
every `pi.extensions` path and every bundled package is inside the umbrella tarball.

In the checkout, `npm install` symlinks every workspace into `node_modules/`, so the
root's `node_modules/...` paths resolve to the live sources. Run it before the
path-install below.

### Local install

Do not symlink into `~/.pi/agent/extensions/`. Path-install the checkout so pi loads it
as a package (no copy; edits are live):

```bash
# from the repo root
pi install "$(pwd)"
pi list
```

pi stores the path relative to `~/.pi/agent/settings.json`, so `pi list` shows a
`../../...` line followed by the resolved absolute path. That is normal.

Then `/reload` in pi (or restart) so the listed extensions load.

To reset and redo:

```bash
pi remove "$(pwd)"
pi install "$(pwd)"
```

### Day-to-day

```bash
npm install
npm run check      # typecheck lib/ and every workspace
npm test           # node --test in every workspace, plus the pack test
```

Extensions are plain TypeScript, loaded by pi through jiti. There is no build step.

To ship a new tool: add the workspace under `extensions/`, add it to the root
`dependencies` + `bundleDependencies`, and append its entry path to the root
`pi.extensions` array.

### Release

All packages move in lockstep:

```bash
npm run version:set 0.1.0   # root, lib, every extension, and every internal pin
```

Commit, push `main`, and push tag `v0.1.0`. `.github/workflows/publish.yml` checks
the tag against the version, runs check + test, then stages the lib, each extension,
and the umbrella via `npm stage publish` (skipping any package whose version is
already on the registry). Approve each staged release with `npm stage approve`
(lib first, then the extensions, then the umbrella), and create the GitHub release.

The first bootstrap publish of every package (`0.0.0`) is manual, because each
package's trusted publisher is configured in its own npmjs.com settings, which exist
only once the package does:

1. `npm run version:set 0.0.0`, then `npm ci --ignore-scripts && npm run check && npm test`.
2. `npm publish -w lib`, then `npm publish -w extensions/<tool>` for each extension,
   then `npm publish` at the root for the umbrella.
3. On npmjs.com, add the GitHub Actions trusted publisher (`publish.yml`, both
   optional action checkboxes unticked) to each package's settings.
4. Bump to `0.1.0` (`npm run version:set 0.1.0`), update `CHANGELOG.md`, commit,
   push `main` and tag `v0.1.0`, approve the staged releases, and unpublish the
   `0.0.0` and `0.0.0-stage` placeholders.

## License

[MIT](LICENSE)
