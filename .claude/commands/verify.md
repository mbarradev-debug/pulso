---
description: Run the 5 checks from AGENTS.md in order and stop at the first failure
allowed-tools: Bash(npm run lint), Bash(npx tsc --noEmit), Bash(npm run test), Bash(npm run test:e2e), Bash(npm run build)
---

Run the checks that AGENTS.md requires before a change is done, one at a time and in this order:

1. `npm run lint`
2. `npx tsc --noEmit`
3. `npm run test`
4. `npm run test:e2e`
5. `npm run build`

Rules:

- Run each command on its own. Do not chain them with `&&` or run them in parallel.
- Stop at the first command that fails. Do not run the remaining ones and do not try to fix anything.
- Do not change any file.

Then report:

- A list of the 5 checks, each marked passed, failed or not run.
- For a failure: the command, its exit code, and the relevant lines of its output (the first errors, not the whole log), with the file and line when the output gives them.
- One final line: "All 5 checks passed" or "Stopped at <check>".
