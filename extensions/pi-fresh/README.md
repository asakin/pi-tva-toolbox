# pi-fresh

`/fresh [label]` (alias: `/clear [label]`) rewinds the current branch of a
[pi](https://pi.dev) session to before its first user message and starts a new branch
there. The context is cleared (or optionally seeded with a branch summary); the old
branch stays in `/tree`.

## Install

```bash
pi install npm:@arielsakin/pi-fresh
```

Try it without installing:

```bash
pi -e npm:@arielsakin/pi-fresh
```

Or the whole set: `pi install npm:pi-tva-toolbox`. For a local checkout, see the
[root README](https://github.com/asakin/pi-tva-toolbox#readme).

## Usage

```text
/fresh
/fresh auth-bug
/clear
/clear auth-bug
```

From any point in a session. Works on any branch of the tree; the rewind targets the
first user message of the branch you are on.

- Prompts **Summarize branch?** with the same choices as `/tree`: **No summary**,
  **Summarize**, or **Summarize with custom prompt**.
- The old branch stays in the tree, one `/tree` jump away.
- The first user message of the archived branch is labeled `⌛ <label> HH:MM` (or
  `⌛ fresh HH:MM` when no label is given). Repeated runs update the same label.
- The editor is left empty; the seed prompt stays labeled in `/tree`.

Pi's `/new` starts a separate session file; `/fresh` stays in the current one. If a
future pi ships a built-in `/clear`, pi reports the conflict on the alias at startup
while `/fresh` continues to work.

Part of [pi-tva-toolbox](https://github.com/asakin/pi-tva-toolbox): session-tree tools for pi.

## License

[MIT](LICENSE)
