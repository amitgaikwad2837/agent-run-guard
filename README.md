# agent-run-guard

A small demo of one idea: when work runs unattended, don't take a step's word that it succeeded.

Each step has a command (`run`) and a separate verification (`check`).

- Both succeed: the step is recorded and the next one starts.
- Either fails: it retries up to `retries` times, then stops.
- `run` exits with code 3: it stops immediately and waits for a person.
- Every attempt goes into `.guard/journal.jsonl`. Running again skips steps that already passed, unless they were edited.

## Try it

Needs Node 22.6 or newer. No dependencies.

    npm test
    npm run example

The example stops on purpose at its second step. A step's command can be anything, including a call to a coding agent.

Commands run in the system shell (`cmd.exe` on Windows, `/bin/sh` elsewhere). The example and tests use `node -e` so they behave the same on both.

## Limits

This is a proof of concept, not a production harness. It runs shell commands with your own permissions, so only run plans you have read, ideally inside a container. No parallel steps, sandboxing or remote control yet.

## License

MIT
