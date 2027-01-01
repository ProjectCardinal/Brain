# Authoring and diagnostics

## Export Blockbench locators

Name an equipment locator `head:crown`, `back:cloak`, or another pair using chest, waist, left or right. Position it in the socket's local frame in pixels. A block is 16 pixels. Nested group transforms must be applied before export. From the Brain directory, run the following command with the actor's UUID.

```sh
node tools/studio-exchange.js anchors crown.bbmodel 00000000-0000-4000-8000-000000000001
```

Paste the exported object into the stage's avatars array. The tool validates it with the production stage encoder. Pair it with the matching Neuron client for anchor offsets.

## Stage regression cases

```sh
node tools/studio-exchange.js issue fixture.json expected.json new-case
node new-case/reproduce.cjs .
```

The first command accepts a stage definition and its expected encoded state at revision one. It writes the input, observed and expected states, runner and issue brief only for a failing case. Use sanitized synthetic fixtures. Review the output before sharing it.

## Virtual time

Inside a Node test worker, create a clock with `const clock=require('./tools/test-clock').withClock('2026-09-07T23:59:59Z')` before creating an ephemeral Brain. Call `clock.midnight()` or `clock.advance(milliseconds)`. Always register `t.after(()=>clock.close())`. These controls affect JavaScript Date and mock timers in that worker. They do not change the OS clock, SQLite functions or any remote host.

## Live Paper inspection

In an isolated Studio environment with studio-enabled turned on, run `cardinallens` from the server console. It lists pending jobs, active workers, registered services and listener totals for each plugin. Recent lifecycle samples include the bridge's enable duration and a sample one tick after other plugins stop. Run `cardinallens PluginName` for live provider types, dependency versions and event signatures on registered listener classes. The static JAR inspector remains useful for offline review. To measure repeated third-party startup durations, a cooperating plugin can bracket its own onEnable with `bridge.studioProfiler().begin(this)` and `end(this)` when the profiler is present. Uninstrumented startup durations and work outside Bukkit’s scheduler are unavailable. It never triggers a plugin reload.
