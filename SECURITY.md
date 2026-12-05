# Security

## Reporting a vulnerability

Report it privately through GitHub's private vulnerability reporting on this repository, or by email to asakin@gmail.com. Do not open a public issue for something exploitable. You will get an acknowledgement within 7 days.

Only the latest release receives fixes. A fix ships as a patch release of the affected package and of the pi-tva-toolbox umbrella.

## What the extensions can do

These extensions run inside pi with the full permissions of the user who started it. pi has no sandbox; an extension is ordinary TypeScript executed by the pi process (see pi's security.md). Install only what you have read.

- pi-fresh, pi-fork-off, pi-pluck: append entries to the current session file through pi's SessionManager. Nothing is deleted.
- pi-time-heist: creates a new session file in pi's session store for the directory you choose. The source session is not modified. Nothing is written inside the target working directory.
- `/fork-off` sends each question and its branch context to the configured model provider. Workers start with tools disabled.
- No extension collects or sends telemetry. pi-time-heist writes a local trace to `~/.pi/agent/tva.log` only when `PI_TVA_DEBUG=1` is set.

## Scope

In scope: an extension reading, writing, or deleting files it is not documented to touch; session content causing an extension to write outside the session store or execute commands; a documented safety check (the pluck confirmation, for example) that can be bypassed.

Out of scope: that extensions run unsandboxed; prompt injection reaching the model; data loss from a documented destructive command used as documented; vulnerabilities in pi itself (report those to earendil-works/pi-mono).
