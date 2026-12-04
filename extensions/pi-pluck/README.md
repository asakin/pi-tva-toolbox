# pi-pluck

`/pluck regex` forgets the turns of a [pi](https://pi.dev) session that match a regex,
without rewriting the session: one note is appended to the active branch, and from
then on the matching turns leave the model's window. They stay in the session file;
`/unpluck` brings them back.

![pi-pluck demo](pi-pluck-demo.gif)

## Install

```bash
pi install npm:pi-pluck
```

Try it without installing:

```bash
pi -e npm:pi-pluck
```

Or the whole set: `pi install npm:pi-tva-toolbox`. For a local checkout, see the
[root README](https://github.com/asakin/pi-tva-toolbox#readme).

## Usage

```text
/pluck commit <-- Forgets all the turns that include the word commit
/pluck banana <-- Forgets all the turns that include the word banana
/unpluck      <-- return one or more of the forgotten turns to context in the next turn
```

**Nothing moves**: chat remains on the same leaf, and the  
next request the model sees is the same conversation minus the forgotten turns. 

The note carries a label, `plucked N/M /pattern/i HH:MM`, that marks where the pluck
happened. `/tree` hides plain notes by default; press Ctrl+O to switch the filter to
labeled-only (or all) and the label shows.



## Limitations

- **Compaction footer.** pi computes the compaction summary's file list before
extensions shape the input, so that footer may still mention files touched in
forgotten turns. The summary text itself is generated from the shaped input.
- **Branch summaries are not shaped.** The summary pi writes when you jump between
branches in `/tree` is built from the raw branch and can mention forgotten turns.
- **Whole turns only.** There is no way to forget a single assistant reply or tool
result while keeping the user prompt that led to it.

## Development

```bash
npm test        # node --test, from this workspace or the repo root
npm run check   # tsc --noEmit
```

Tests use plain entry fixtures and the `@earendil-works/pi-coding-agent` types
(resolved via your `pi` install). Only public extension APIs are used:
`pi.appendEntry` to write notes, `pi.setLabel` for the `/tree` label, and the
`context` / `session_before_compact` events to shape what the model reads.

Part of [pi-tva-toolbox](https://github.com/asakin/pi-tva-toolbox): session-tree tools for pi.

## License

[MIT](LICENSE)
