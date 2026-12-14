# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html). All packages in this repository share one version and move in lockstep.

## [Unreleased]

## [0.1.2] - 2026-12-14

### pi-time-heist
- `/heist` works with pi 1.8.0 and later. It failed with `ENOENT` when the target directory had no sessions yet, because pi no longer creates a session directory before writing to it.

## [0.1.1] - 2026-12-04

No code changes.

### pi-pluck
- The README shows a demo of `/pluck`.

## [0.1.0] - 2026-12-04

First release.

### pi-tva-toolbox
- Umbrella package bundling pi-fresh, pi-fork-off, pi-pluck, and pi-time-heist.

### pi-fresh
- `/fresh [label]` (alias `/clear [label]`): rewind the active branch to before its first user message, optionally carry over a branch summary, and keep the old branch labeled in `/tree`.

### pi-fork-off
- `/fork-off`: ask several questions from one point in a session; they are answered in parallel and each question and reply is saved as a labeled branch.

### pi-pluck
- `/pluck`: hide the turns matching a regex on the active branch; `/unpluck` restores them.

### pi-time-heist
- `/heist`: fork a session from any point in its tree into a different working directory.
- `PI_TVA_DEBUG=1` writes a trace to `~/.pi/agent/tva.log`.

[Unreleased]: https://github.com/asakin/pi-tva-toolbox/compare/v0.1.2...HEAD
[0.1.2]: https://github.com/asakin/pi-tva-toolbox/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/asakin/pi-tva-toolbox/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/asakin/pi-tva-toolbox/releases/tag/v0.1.0
