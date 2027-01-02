# Local developer tools

## Recovery checkpoint and drill · B201 and B199

From a **stopped or quiesced** development network, obtain a complete SQLite backup (use Brain's backup command) and a completed world archive from the same pause. Put them in one private backup directory. The tool records the supplied pairing. It cannot make live saves simultaneous. Use trusted inputs with simple ASCII filenames, one world archive containing all relevant worlds, and a new manifest path.

```powershell
node tools/recovery.js pair backups/run-1.json cardinal-snapshot.sqlite worlds.zip
node tools/recovery.js drill backups/run-1.json
```

Pair stores SHA-256 digests and filenames. Keep the manifest protected alongside the backups. Checksums detect a mismatched file, and anyone with write access could replace both. Drill validates both digests, checks SQLite integrity and foreign keys on a new temporary copy, migrates it, starts Brain on a random loopback port and exercises a fresh signed admission, link and mod check. It closes the listener and removes the temporary copy. Run it as a standalone process on a private recovery host with sufficient protected temporary storage. Repeat after backups via your own scheduler. Timings distinguish database boot through simulated login from the full check. It does not launch the world archive, verify terrain, simulate Paper or install a periodic task.

## Local asset inspection · X092 and X094

Open [Asset inspector](asset-inspector.html) locally. For PNG sheets enter one name and four pixel coordinates per row (x, y, width, height). Select **Inspect** to check overlaps and transparent padding at each edge. Input limits are 8 MiB, 4096 pixels per side and 256 rectangles. For a Minecraft block JSON or Blockbench file choose **Model pivots** and enter a grip in model units. The two projections and offset table compare element origins in that coordinate system. Nested bone transforms, animation and final in-game poses are outside this check. No upload or external script is used.

## Self-hosting planning · B224

Run `node tools/host-plan.js 16 8 50` for a 16 GiB, eight logical CPU machine and 50 concurrent players. It reserves headroom, divides the remainder between Node, a proxy and two Paper nodes, and warns on tight budgets. These initial estimates are heuristics. They never change launch arguments or guarantee a player count. Profile real workloads before deployment.

Run from the Brain checkout. The tools do not connect to a server, change production data or require an operator account. Python examples use the standard library (3.10+). The JVM inspector uses the project's JDK 25. The fixture generator uses the same Node build as Brain.

## Plugin contracts · X116

```powershell
java tools/PluginContracts.java SAODungeonServer/paper/build/libs/cardinal-bridge-26.4.jar
```

Pass one or more selected local JARs. Filter with `Select-String 'Service|Event'` or save the sorted output to a file. The inspector reads class metadata and bytecode without loading plugin classes. It reports annotated Paper, Velocity and Bungee listeners, Bukkit registration call sites, Java service provider declarations, embedded Maven coordinates and selected Paper/Bukkit YAML fields. An event declaration or registration site does not establish whether a plugin was enabled, which service won at runtime, or whether a registration actually occurred. YAML lines are shown as declared, without resolving versions, substitutions or transitive dependencies.

## Spawn table odds · X098

```powershell
python -B tools/encounters.py odds tools/encounters.example.json 8 hard
```

Each eligible row has a positive integer weight and either a mob ID or another table. Optional inclusive floor ranges and exact difficulty names filter each table before weights are normalized. The example produces moth 7/12, wolf 1/4 and warden 1/6. Repeated paths to the same mob are added using exact fractions. Reachable cycles, missing tables and empty eligible sets fail. This models one draw per table. It is a planning format and does not replace live spawner configuration.

## Near-miss search · X003

```powershell
python -B tools/encounters.py near-miss ./private-replays
```

Scan a dedicated local folder of raw v1 JSON tapes or staff cases, one file at a time. Each match shows the filename, zero-based track, two hit ticks and a seek tick. The subject must survive both consecutive incoming hits below 5% of maximum HP. The tool checks HP on the following observed tick. Multiple hits on one tick, missing post-hit samples, known event loss and sparse staff history are ambiguous and excluded. Use raw recordings since expanded tracks can contain interpolated poses. Apply the same access controls as the underlying archive.

## Terrain seams · X103

```powershell
python -B tools/seams.py tools/seams.example.json edge.svg --tolerance 2
```

Provide existing and incoming edge heights in the same horizontal order, one integer per block. Reverse an opposing edge first if its sample order differs. The output is a new standalone SVG with separate profiles and highlighted vertical gaps. The CLI reports zero-based offsets. The example flags 7 through 10. This compares supplied terrain samples, without modifying any world.

## Disposable progression saves · X114

```powershell
node tools/save-factory.js demo.sqlite tools/character.example.json
```

Use a new filename in an isolated development directory. The CLI creates a fresh SQLite schema and one synthetic offline player, bypassing any default production DB path. Edit the example's floor (1–100), currency (0–100 million), antiParalysis (0–100), and sword, archery and claymore mastery (0–1000 each). Weapon training uses the ordinary progression rules, with ten hits per level. General upgrades are applied in order with normal point costs and prerequisite checks. Privileges, live player IDs and unknown fields are rejected. Existing files and SQLite sidecars are refused. The fixture has no live session or extra permissions.

## Reproduce checks

```powershell
python -B tools/test_tools.py -v
node --test tools/save-factory.test.js
```

The tests compile a temporary plugin fixture and check that its static initializer never runs. They also cover exact odds, invalid graphs, HP thresholds, ambiguous hits, sample alignment, SVG parsing, offline SQLite reload and overwrite refusal.

## Balance lab · B241 through B254

```powershell
python -B tools/balance.py tools/balance.example.json
python -B tools/balance_test.py -v
```

Supply any subset of the example's top-level metric keys in a local JSON file up to 8 MiB. The CLI emits JSON to stdout. The included scenario is entirely synthetic. No production telemetry, ranking changes, rewards, database access or networking are involved. Plan one observation window per file. Use fresh anonymous aliases, never account names or UUIDs. Prepare a separate snapshot per boss, quest or eligible pool where applicable. Except for the accessibility consent field, flags use integer 0 or 1. Rates are fractions from zero to one. Missing estimates are null.

| ID | Inputs and interpretation |
| --- | --- |
| B241 | Each month gives Col income, other sinks and repair demand. Compare current and proposed flat NPC fees against the same initial supply. Unfunded demand is counted and dropped. The pooled model ignores individual liquidity and assumes no behavioral change or player-to-player fee transfers. |
| B242 | One row per eligible player gives attempts and first successful attempt, or null. Players below the chosen horizon without a drop are reported separately. |
| B243 | Each run gives success and skill IDs. The exporter must supply an authoritative public-only skill allowlist. Only successful combinations intersected with that set are counted. Mixed runs sharing a public combination merge. No undiscovered skill should be added to the allowlist. |
| B244 | Each attempt gives participant cohort (first, returning or guide) and completion. Counts are per participation. |
| B245 | Pass `{"weights":{"clears":4,"saves":2},"competitors":[["A",10,{"clears":2,"saves":3}]]}` to calculate alternative scores from raw metrics. All rows need exactly the same metrics. The original pre-scored arrays remain valid. Higher wins. Ties share a rank and skip the next place. |
| B246 | Each job session supplies profession, minutes, gross earnings and costs. Compare time-weighted net earnings over the requested minutes with the best observed alternative. |
| B247 | Each milestone has alternative arrays of required prerequisites. An empty inner array is a starting option. The fixed point is computed with and without guild access, separating impossible cycles from guild-only gates. Unmodeled routes cannot be inferred. |
| B248 | Supply is units per day. Stock carries forward. Price equals baseline times the larger of 1 and demand divided by available units raised to the inverse of elasticity. Use 100 for unit elasticity. A stockout yields null. This scenario omits substitutions and speculation. |
| B249 | Supply one row per eligible player per step, with progression beyond that step and days since last activity. Recent non-advancers stay pending. The inactivity cutoff estimates abandonment. |
| B250 | Supply each activity's reward pool and one owned-rewards array per returning player. Majority means strictly over half own all rewards. |
| B251 | Use one anonymous participant, explicit Boolean consent, control scheme and completion per row. Only true consent counts. Duplicate consenting aliases fail. Schemes below the requested minimum (at least five) are suppressed. Do not publish multiple overlapping slices that allow differencing. |
| B252 | Each period supplies matching cohorts with attempt and failure counts. After-period rates are standardized using original attempt shares. In the example raw failure rises from 18% to 42% while the standardized rate remains 18%. This cannot identify unmeasured causes. |
| B253 | Each upgraded item supplies its upgrade floor and the floor of replacement by a fresh drop, or null if retained. The median uses completed observations only and can understate longevity. |
| B254 | Use the same focal competitor for each matched pair alias. Rows give pair alias, favored starting position, acting first and win. Compare each factor holding the other fixed, then weight complete pairs equally. Report excluded pairs without all four combinations. This is a descriptive comparison without statistical certification. |
## Restore rehearsals and incident review

Run these tools in a private environment using trusted archives and server distributions. The scheduler runs independently of the live service, executes the first rehearsal immediately and measures each subsequent interval after completion.

1. Prepare a dedicated runtime directory with the matching trusted `server.jar`, an existing operator-approved `eula.txt` and any required prewarmed cache, libraries and versions folders. Set `CARDINAL_DRILL_RUNTIME` to its absolute path. Set `CARDINAL_DRILL_JAVA` to a matching JDK executable if needed. Java 25 was used for fixture verification.
2. Place a completed Brain SQLite snapshot and a ZIP containing `world/level.dat` and the rest of the world in a private directory. Run `node tools/recovery.js pair /path/pair.json backup.sqlite world.zip` once per checkpoint. Protect the manifest and replace it atomically when rotating the pair.
3. Run `node tools/recovery.js drill /path/pair.json tools/paper-drill.cjs` for a single test or `node tools/recovery.js schedule /path/pair.json 24 tools/paper-drill.cjs` for a daily test. No production plugins or live server configuration are copied. The optional adapter runs as a trusted operator program, with its own temporary working directory. Use a separate OS account and sandbox for deployment. The built-in probe checks loopback binding, world startup and a successful server list command before stopping the JVM. The signed Brain login runs separately. The two checks do not simulate a live player joining the world. A custom adapter must accept one path to a disposable world snapshot and print a single JSON object with boolean `playable`, `loopback` and `closed` set to true on success.
4. Run `node tools/incidents.js brain=data/logs/cardinal.log dungeon=/path/dungeon.jsonl main=/path/main.jsonl`. Use one timestamped JSON record per line, with ISO time in `time` and either a hexadecimal build in `deployment`, a `pressure` value of high or normal, or ERROR/ALERT in `level`. Brain logs are recognized directly. Other services must export this format. The tool emits only machine fields and the deployment and pressure state surrounding each fault. Synchronize clocks across inputs.
