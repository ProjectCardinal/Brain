# Staff review for Cardinal Replay

A flag preserves recent Paper observations for human review. It cannot prove a cheat, cancel damage, change inventories or punish players. The flag is the trigger. There is no automatic detection running on connected players.

![Simulated contact in the offline inspector](review-preview.png)

## Server setup

1. Use the matching CardinalBridge JAR on a staging Paper node with its normal Brain configuration. The moderation path adds no per-tick request to Brain, database write, client upload or Rust process in the JVM. No Neuron update is needed.
2. Publish the scope of moderation, who can review files and when you delete them. Restrict access to the plugin data directory and exported files at the OS level. Use a separate private directory per server. Anyone able to edit the JSON can alter evidence. Files are neither signed nor encrypted.
3. The shipped default is off. To opt in, set this in the bridge's config.yml and restart the node.

```yaml
review:
  enabled: true
```

4. There are no automatic join, flag, start or end messages to recorded players. Direct command replies go to the sender. The allow and stop commands control only voluntary recordings. Limit `cardinal.replay.review` to trusted staff (operators by default).
5. Run `/cardinalreplay status`. Check writer readiness, covered count, skipped joins, declined reservations, available file slots, busy jobs, saved files and errors. A declined reservation here means storage or writer pressure. Cooldowns and missing coverage have separate replies.
6. Run `/cardinalreplay flag Alex combat`. Categories are `combat`, `movement`, `interaction`, and `other`. Record the returned random case ID, subject, reviewer and reason in a private staff ticket. Acceptance reserves capacity. Confirm a successful save in the log before relying on it. Server command logs may contain names.

## Where the work happens

| Stage | Limit per Paper node | Behavior under pressure |
| --- | --- | --- |
| Unflagged histories | First 128 covered sessions, 52 pose slots and 128 event slots each | Older observations roll off. Extra joins are skipped until a later join or world entry with capacity. Check status before promising coverage. |
| Sampling | One of four balanced groups each tick, plus flagged players | Up to 32 routine snapshots and four extra active tracks per tick. Join, flag and buffer reset also sample immediately. The flag itself has an observed pose. |
| Case | Up to 200 ticks before, 200 ticks after | Before the flag the pose spacing is four ticks. Afterward it is one. At 20 TPS that gives about ten seconds on each side. Only available history survives. Disconnect, world change or shutdown finishes early. No stitching across nodes. |
| Actions | At most 12 per subject per tick, 128 before and 256 after | Pre-flag ring overwrites oldest. Full post-flag storage drops new actions. The viewer marks in-window loss. Event listeners still have dispatch cost even when full. |
| Admission | One flag per 20 ticks per server, one per 1,200 ticks per covered entry | Four reservations total cover active tails, queued jobs and the current write. Refuse additional flags without waiting for storage. Leaving or changing worlds creates a fresh entry. |
| Disk | Single background writer, 256 KiB per case, 128 file slots | Up to 32 MiB of case contents in a dedicated empty spool. Startup counts all entries including partial files. No automatic purge. Archive or expire files per policy, then restart to reclaim slots. Exported HTML needs a separate quota. |
| Rust | One case at a time, maximum 128 directory entries per invocation | Run separately on demand or schedule a single non-overlapping job. Never spawn a worker for each event. |

Paper reads player state on its main thread. After capture, an isolated window belongs to the writer. Only that worker converts it to relative coordinates, serializes JSON and publishes a finished file from a .part file. Disk failure stops new reservations until restart. An out-of-range case (over 100,000 blocks relative on one axis) fails individually. Shutdown waits up to two seconds for this writer. A crash can lose memory-only data and leave partial files.

## Review offline

From the Windows bundle open `review.html` for the synthetic case or `short.html` for an interrupted example. To regenerate a review in a new file or process a server directory, use these commands. On another OS build with `cargo build --release --locked` in replay and use the resulting binary.

```powershell
.\cardinal-replay.exe report review.json
.\cardinal-replay.exe review review.json new-review.html
.\cardinal-replay.exe inbox .\plugins\CardinalBridge\reviews .\private-staff-reviews
```

The inbox consumes only finished flag-<case ID>.json files. It leaves originals untouched, checks the filename against the envelope, skips existing HTML, and reports failures while continuing past malformed cases. Use separate trusted directories and one exporter. Inspect stale .part files before retrying. Avoid running exports on a CPU or disk that is already saturated.

Review v1 wraps one replay track, relative milliblock coordinates, elapsed milliseconds per real sample, special movement ticks, flag tick, UTC flag time, case ID, category, ping at flag, loss and end status. Only a transient server lookup uses player UUIDs. The file omits names, account IDs, chat, absolute coordinates and item metadata. Timestamps, actions and relative motion can still identify people. Keep exports private.

Use the bookmarks to inspect the peak count of swing events in a rolling 20-tick window and the largest observed horizontal step after the flag. The latter skips cuts, dead samples, flagged movement modes (flight, vehicle, glide, swim or riptide), and sample intervals outside 25–80 ms. Slow intervals exceed 80 ms per tick on average. The thresholds are data-quality filters. Playback interpolates sparse samples at nominal 20 Hz. Events can occur between poses. The contact marker is the other player's location when Paper handled PvP damage, including projectile hits. It cannot measure attack reach.

Reviewers can also examine held material, HP, orientation, stance, healing, item use, pickups, drops, blocks, interactions, selection, chart claims, deaths and teleport cuts. Coverage is limited to subscribed server events. Raw input, terrain, complete opponent tracks, exact latency over time and skill-specific allowances are unavailable. Knockback, lag, buffs and legitimate abilities can produce large movements. A swing is not necessarily a hit. Always corroborate with other evidence.

## Verification and next stage

Run `cargo test --locked`, then `cargo run --release --locked --example review_bench`. Set CARDINAL_REPLAY_TEST_DIR to an existing private scratch directory and run the Paper Gradle tests with --rerun-tasks. From replay run `python verify.py target/release/cardinal-replay <scratch>/paper-tape.json <scratch>/review-case.json`. The Kotlin test emits a synthetic case. The committed example differs only by its explicit simulation label.

A local synthetic run allocated 1,694,344 bytes to construct 128 windows. Over 12,000 measured iterations (384,000 poses plus actions), the p99 buffer update was 0.019 ms per simulated tick. The Rust release probe parsed, summarized and rendered a 30,285-byte case in 0.4831 ms median and 0.8628 ms p99 across 2,000 iterations in memory. These probes exclude Bukkit API calls, scheduler, real networking, filesystem throughput and live server load. Neither measures TPS or total heap.

Before production, compare disabled, enabled, and four simultaneous cases under matching gameplay load. Track p50/p95/p99 server milliseconds per tick, TPS, GC pauses, heap, disk latency, saved and lost cases. Test reconnects, teleport, world transfer, missing permissions, slow disk, full spool and shutdown. Reduce coverage or disable the feature if tail latency regresses. Keep a human in the loop. Future automatic alerts should reuse the same bounded flag admission and include server-issued ability, movement and knockback context before evaluating any rule.
