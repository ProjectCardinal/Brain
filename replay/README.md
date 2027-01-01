# Cardinal Replay

## Minecraft playback

Build the Rust CLI with `cargo build --release --locked`. Create the local `cardinal-replays` directory under the Minecraft game directory. Run `cardinal-replay track flag-CASE.json path/to/cardinal-replays/case.json` for staff cases or `cardinal-replay json recording.json path/to/cardinal-replays/session.json` for voluntary recordings. Both write UTF-8, refuse existing targets and omit staff case metadata. Keep these exports private. Press F8 in a loaded world in Neuron to view the file using Minecraft's renderer.

The older offline HTML inspector remains available for timeline statistics and machines without Minecraft. It is a schematic view. With v1 tracks, Neuron renders recorded relative motion on the currently loaded terrain. A full historic world, original player appearance and unrecorded effects cannot be recovered.

![Synthetic encounter at tick 33](preview.png)

Export the [synthetic encounter](examples/encounter.json) with the command below. The downloadable bundle also includes the prebuilt encounter.html. Open it locally and press Play. Use arrow keys or the ±1 buttons to step. Click an event to jump to its tick. Rotate the camera, change speed or follow one player. All resources are embedded.

## Staff review

See [Admin flags and bounded capture](REVIEW.md) for the separate, disabled-by-default moderation policy. Enabling it starts a short rolling history for covered sessions. The voluntary commands below control only user-requested recordings.

## Voluntary recording on Paper

Use the updated CardinalBridge on a private staging server with its usual authenticated Brain connection. The recorder is part of the bridge. It does not install a second listener plugin or require a Neuron change. Recording is idle until requested.

1. Each participant runs `/cardinalreplay allow`. This gives the server operator permission for one recording started within two minutes. Tell participants who will have access and how long the file will be kept.
2. A sender with `cardinal.replay.record` (operator by default) runs `/cardinalreplay start 45 Alex Sam`. Replace the names with the exact names of online, living participants in one world. The first player's initial location becomes the origin.
3. A participant or operator can run `/cardinalreplay stop`. This also withdraws unused permission. A participant leaving or changing worlds closes the recording. Wait for the save confirmation in the server log. Output is in `plugins/CardinalBridge/replays/capture-*.json`. A .part file means the save has not completed.
4. Process the file on a trusted machine. Leave captures outside source control. Set local access controls and a deletion schedule. Share the HTML only with permission. It contains the full replay. Relative locations, equipment and actions can identify a group even without usernames.

The recorder limits sessions to 1–8 participants, 1–180 seconds at nominal 20 TPS, one session or save per server, and 8,192 events. It samples once per server tick, so server lag changes real elapsed time. There is no cross-server stitch. Start a new recording with fresh consent on the destination.

## Build and replay

Use a current stable Rust toolchain. From Brain/replay run

```sh
cargo test --locked
cargo build --release --locked
target/release/cardinal-replay check examples/encounter.json
target/release/cardinal-replay frame examples/encounter.json 30
target/release/cardinal-replay html examples/encounter.json encounter.local.html
target/release/cardinal-replay json examples/encounter.json > timeline.local.json
```

The bundle contains a Windows x64 executable. From its extracted folder use PowerShell.

```powershell
.\cardinal-replay.exe check .\encounter.json
.\cardinal-replay.exe frame .\encounter.json 30
.\cardinal-replay.exe html .\encounter.json .\my-replay.html
```

The output filename must be new. The CLI refuses unknown fields, unsupported versions, invalid IDs, bad chronology, oversized recordings and out-of-range values. Re-export JSON through the CLI before viewing it. An HTML file from someone else can contain arbitrary scripts.

## Recording v1

Each recording is one UTF-8 JSON object up to 8 MiB. Required keys are version (1), hz (20), duration (final inclusive tick), tracks and actions. Set optional synthetic to true for generated scenarios. It is a display label, never evidence of authenticity.

Tracks are arrays of samples indexed by zero-based participant number. Display names P1, P2, etc. are local to each file. Each track begins at tick 0. Subsequent samples have strictly increasing ticks.

| Sample | Meaning |
| --- | --- |
| t, pos | Integer tick and relative [x,y,z] in thousandths of a block, up to ±100,000 blocks per axis |
| yaw, pitch | Tenths of degrees in ±1800 and ±900 respectively |
| hp, max | Current and maximum health in hundredths of one HP |
| item | Main-hand material ID without metadata |
| flags | Bit 0 crouching, bit 1 sprinting, bit 2 blocking |
| cut | Optional. Snap at the destination sample on respawn or teleport |

Actions use t, actor and kind with optional target, at (relative position), detail and amount. Labels use up to 64 lowercase ASCII ID characters. Sorted ticks preserve input order within a tick. Hit and hand_off require a participant target. Place and break require at. Hit and heal use hundredths of HP. Inventory event amounts are counts. Other events include swing, use, interact, drop, pickup, defeat, respawn, teleport, selection, map_claim and authored ability markers. An approved selection means an advertised action was accepted, without exposing its identifier. Paper does not infer skill names from opaque actions. A hand-off links one dropped entity with a subsequent pickup. Stacks that merge or change identity can lose that association.

Rust expands short gaps of up to ten ticks with integer interpolation and shortest-path yaw. Longer gaps hold the prior sample. Discrete health, posture and equipment change at samples. Hit numbers describe reported damage. A health snapshot remains authoritative even when event amounts differ. Observations after a sample belong to that tick, so health may change on the next sample. Use Replay::frame for repeatable random access. No playback path connects to a live server.

## Evidence and limits

The demo is authored, with three participants and 16 events. Run python examples/encounter.py to regenerate it. The viewer renders a reference grid, simple held-item shapes and recorded block changes. It cannot recover unrecorded terrain, NPC decisions, complete inventories, chat, original skins, exact physics between samples or custom animations. The source contains no client input injection, account automation or reward re-execution.

For a cross-language check, set CARDINAL_REPLAY_TEST_DIR to an existing empty directory and run the Paper Gradle test task with --rerun-tasks. Run `python verify.py target/release/cardinal-replay /path/to/paper-tape.json` using the resulting file. Player two must have hp 1650 at tick 1. This exercises the Kotlin recording format and Rust reader. It does not exercise Bukkit dispatch.

A dedicated smoke test needs a configured Paper server and two consenting player sessions. Check that a missing opt-in blocks start, then capture a hit, a dropped-item pickup, a chart claim, a teleport and a disconnect. Verify player indices, HP and the teleport cut in exported frames. Confirm that disconnect closes the file and rejoining requires new consent. Do not infer a live test result from a compiled plugin or a generated fixture.
