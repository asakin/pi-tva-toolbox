# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html). All packages in this repository share one version and move in lockstep.

## [Unreleased]

## [0.1.1] - 2026-12-04

- pi-pluck's README shows an animated demo.
- Releases publish straight to npm through trusted publishing, without a manual staging approval.

## [0.1.0] - 2026-12-04

- `/fork-off` can answer a batch of questions in parallel and save each reply as a branch in the original session.
- The toolbox, its four extensions, and the shared library are licensed under MIT.

### pi-tva-toolbox
- First release of the umbrella package, bundling pi-fresh, pi-fork-off, pi-pluck, and pi-time-heist.

### pi-fresh
- `/fresh [label]` (alias `/clear [label]`): rewind the active branch to before its first user message, optionally carry over a branch summary, and keep the old branch labeled in `/tree`.

### pi-fork-off
- `/fork-off`: fork one point of a session into several labeled branches.

### pi-pluck
- `/pluck`: hide the turns matching a regex on the active branch; `/unpluck` restores them.

### pi-time-heist
- `/heist`: fork a session from any point in its tree into a different working directory.

### @arielsakin/pi-tva-lib
- Shared internals for the extensions. Trace logging to `~/.pi/agent/tva.log` is opt-in via `PI_TVA_DEBUG=1`.

[Unreleased]: https://github.com/asakin/pi-tva-toolbox/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/asakin/pi-tva-toolbox/releases/tag/v0.1.0
