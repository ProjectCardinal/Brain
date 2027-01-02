# Brain operations log

For the local operations timeline set `CARDINAL_BUILD_ID` to the deployed Git commit (7–40 hexadecimal digits). Brain logs the build at startup, heap pressure crossings at 85% with recovery at 70%, and verified request timestamp differences of at least 24 seconds within the 30-second authentication window. Clock alerts are limited to one per node per minute. Offset includes transit delay. This single-service log contains neither full infrastructure metrics nor a cluster-wide deployment history.

Start Brain with `npm start`. By default the process writes to the terminal and to `data/logs/cardinal.log` relative to its working directory. New files contain one JSON object per line with UTC time, severity and a controlled message. Embedded callers can opt in by calling `require('./Cardinal/logger').configureLogs()` once before starting the listener.

| Environment setting | Default | Behavior |
| --- | --- | --- |
| CARDINAL_LOG_FILE | ./data/logs/cardinal.log | Use a private, dedicated file per Brain process. Use `off` for terminal only. |
| CARDINAL_LOG_MAX_BYTES | 5242880 | Per-file limit from 4096 to 1073741824 bytes. |
| CARDINAL_LOG_KEEP | 3 | Number of numbered archives to keep, from 1 to 20. |

Invalid numeric settings fall back to their defaults. At capacity the writer moves the active file to `.1` and shifts older copies up one slot. The default budget is 20 MiB for four full files. Lowering the retention count does not remove archives that are already beyond the new range. Protect the destination with local permissions and never point it at data files, keys, a network share or a directory shared with untrusted accounts. New directories request mode 0700 and files 0600 on POSIX systems. Set appropriate Windows ACLs separately.

Watch events with `Get-Content -LiteralPath .\data\logs\cardinal.log -Tail 20 -Wait` in PowerShell or `tail -F data/logs/cardinal.log` on Linux. After rotation PowerShell may require reopening the file. The authenticated `/health` response's `logging` object reports the current state, queued bytes, dropped file records and failed write batches. Counters reset on process restart.

The file writer serializes asynchronous batches of up to 64 KiB using a 256 KiB pending record budget. Pressure drops excess records and emits a terminal warning. A failed open, rotation or write switches to terminal logging and permits a new file attempt on the first event after 30 seconds. Check directory permissions, free space and archive locks. Keep a separate durable audit record for actions that require one. Sudden crashes, forced termination or storage errors can lose recent diagnostic events.

HTTP 500 responses include `X-Cardinal-Incident`. Look up that identifier to find a route template and, when available, a system error code and source location. Log fixed messages and counts only. Call `log.failure('Autosave failed', error)` for failures. Avoid logging request data, names, credentials, error messages or stack traces. The formatter drops objects and filters common credential markers as a secondary precaution. Intro animations stay out of the operations file.

Autosave, profiling, audit cleanup, token cleanup, backup and optional startup checks report failures independently. An unsuccessful request can fail while the listener keeps running. Shutdown on SIGINT or SIGTERM stops admission and allows up to three seconds for open connections, then saves and closes SQLite and allows up to two seconds for log delivery. A failed bind, failed boot, uncaught exception or unhandled rejection exits nonzero. Unknown process faults skip saving potentially inconsistent in-memory state. Configure a supervisor to restart after reviewing persistent failures.

Run `node --test Cardinal/test/logging.test.js` to check pressure, retention, retry, redaction, error isolation and a failed listener in a child process.
