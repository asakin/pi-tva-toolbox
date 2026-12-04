# pi-fork-off

Ask several questions from the same point in a [pi](https://pi.dev) conversation. Pi answers them concurrently, saves each question and reply as a labeled branch, and returns you to the conversation you were in.

## Install

```bash
pi install npm:@arielsakin/pi-fork-off
```

Try it without installing:

```bash
pi -e npm:@arielsakin/pi-fork-off
```

Or the whole set: `pi install npm:pi-tva-toolbox`. For a local checkout, see the
[root README](https://github.com/asakin/pi-tva-toolbox#readme).

## Ask questions in parallel

Open `/fork-off` in an idle interactive session. Enter up to six questions, one per line, and press **Ctrl+R**. Each question starts a separate tool-free model turn with the current branch history. The overlay shows progress and an answer preview. **Esc** during inference cancels the batch.

When the questions finish, the overlay shows **Generating branches…** and records the successful replies in the original session. In `/tree`, each opening user turn carries a label such as `🔀 forked off at 2026-12-04 14:22:07`, using the local date and time the batch started. Each assistant message retains its model and usage. The parent conversation stays active. Requests use your configured model provider and may incur charges for each question.

Open `/fork-off` again anywhere in the session to browse previous batches. Use the arrows to preview answers, **Enter** to resume the latest reply in an exploration, **o** to visit its fork point, or **n** to ask new questions here. Failed questions show their error and can be reused at the current point. Pi's native `/tree` can open and continue the completed branches even with the extension disabled.

## Prepare empty branches

Use arguments to create empty labeled branches without running a model. Numbered branches:

```text
/fork-off 3
```

Named branches:

```text
/fork-off redis-cache in-memory no-cache
```

Each branch is labeled with the time it was made, so a set is easy to spot in `/tree`:

```text
🔀 14:22:07 redis-cache
🔀 14:22:07 in-memory
🔀 14:22:07 no-cache
```

Open `/tree`, select a label, and you land inside that branch with the conversation up
to the fork point intact. Type, and the work stays on that branch.

Two things to know in `/tree`:

- Each label has a `[fork-off]` line directly above it (the branch's head entry). Select
  the label, not that line; selecting the head line puts you back at the fork point,
  outside the branch.
- On first entry, pi asks whether to summarize the branch you are leaving, as it does
  for any `/tree` jump. Either answer is fine; the new branches are not affected.

### Empty branch behavior

- **Branches fan out from the current leaf.** Each carries the whole conversation up to
  that point.
- **You stay where you are.** The leaf returns to the fork point, and the session's
  persisted position stays on the branch you forked from, so resuming later does not
  drop you inside the last branch made.
- **Each branch knows what it is.** A hidden entry tells the agent which branch it is on
  and to wait for you. It is in the agent's context, not in the visible transcript.
- **The label marks where a branch starts.** Selecting it always returns to that starting
  point. Once you have worked in a branch, continue it the normal way: navigate to your
  latest message there.
- **Names are whitespace-separated**, so a branch name cannot contain a space. `/fork-off 3`
  (a bare number) always means "three numbered branches", never a branch named `3`.
- **Maximum 20 branches** per invocation.
- Requires a non-empty session.

### Empty branch markers

Each branch is two entries: a head that carries the brief, and the labeled marker below
it that you select. Pi treats selecting a `custom_message` as "rewind and let me retype
this", so it moves the leaf to the selected entry's *parent*. One labeled node per
branch would therefore send you back to the shared fork point instead of into the
branch.

The extension uses Pi’s live session manager to write branches. The command context types this manager as read-only. Batch recording also uses its `appendMessage` method. A context-neutral batch record on the original path preserves the conversation position when reopening the session.

Part of [pi-tva-toolbox](https://github.com/asakin/pi-tva-toolbox): session-tree tools for pi.

## License

[MIT](LICENSE)
