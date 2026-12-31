# Floor 99 · Cinder Relay

The adaptive client check captures `red.png` with quiet personal vitals, `xp-pulse.png` after an XP increase, `agility.png` after receiving the server texture, and `critical.png` at 420 of 4000 health. With `-PvirtualPad` it also requires a separate L2 resistance report with R2 released. The older animated recordings below predate the adaptive HUD.

This is a playable integration test for Minecraft 26.4. The fixture builds a platform, loads an original beacon model, spawns a stationary hostile mob and visits two overlapping shader zones. The sample is a small encounter test. A production dungeon still needs terrain, spawns, combat, progression and rewards from its game node.

![The red room with a lock on a husk](proof/lock.png)

[Camera intro](proof/intro.png) · [Red zone](proof/red.png) · [Ice sanctuary](proof/ice.png) · [System menu](proof/system.png) · [Orchid](proof/orchid.png) · [Play settings](proof/play.png) · [Recorded checks](proof/results.txt)

## Repeat the test

Use sibling checkouts named `Neuron` and `Brain`, JDK 25 with keytool, Node 22.5+ and a graphical desktop. Run from the parent folder. On Windows use `./Neuron/gradlew.bat` in place of `./Neuron/gradlew`.

```sh
npm --prefix Brain ci
npm --prefix Brain test
./Neuron/gradlew -p Neuron build
./Neuron/gradlew -p Brain/SAODungeonServer/paper build
./Neuron/gradlew -p Brain/ClientMod/floor-test runClient -PvirtualPad
```

Keep the window focused until it closes. Omit `-PvirtualPad` for the direct target-lock test. Run the [fixture](floor-test) only in its dedicated Gradle project. It writes a fresh world and replaces the test profile's options and theme. It generates a temporary loopback certificate trusted by this JVM only. The test preselects the ephemeral identity because an integrated world has no server list entry. No development switch is added to Neuron.

The fixture drives the packaged client against a local integrated server and private Brain with an in-memory database. It checks the signed challenge, mod policy, HTTPS pack download and cache, loaded model, red effect at (400.5, 4, 294.5), hostile lock, ice at (412, 4, 303) and the Examine action without a stage reset. The disposable fixture seeds Sword 540, Archery 700 and Claymore 350, then submits 12, 21 and 6 hits respectively. The final arrow reports a long-range hit. Neuron checks all three totals, branching prerequisites and exactly one Archery unique. The fixture buys 15 General nodes before opening the menu. It selects Agility, spends one point through the live action channel and checks that Brain confirms the purchase and unlocks the next node for purchase. The [168-frame recording](proof/skill-trees.gif) covers zoom, selecting Sword and Archery on the right, returning to General and opening Sword again. It also switches weapons with the keyboard. No real player save is edited. This simulates the game node reports. Test actual combat events on Paper separately. The SDL test injects R3 and checks adaptive trigger, reset, LED and rumble output. Look for `FLOORCHECK PASS` and captures in `Brain/ClientMod/floor-test/run/screenshots`.

After the party sequence, the fixture queues the default inventory binding. It checks that the field menu leaves the simulation running, releases the cursor, keeps the camera offset bounded without changing player aim, opens Sound and Skill trees, restores mouse look on E and can launch the original creative inventory. Look for [field-settings.png](proof/field-settings.png) and [field-skills.png](proof/field-skills.png) in the same screenshots folder.

Separate bridge tests run the Kotlin HTTP client and mod frame reader against Brain. Separate menu walkthroughs covered plain Fabric and Sodium with extras. Live Paper configuration, Velocity routing and physical USB/Bluetooth feedback still need staging.

Add `"-PperformanceMods=/absolute/path/to/installed/mods"` to the fixture launch to exercise the default profile. The test checks seven jars against the SHA-512 values in Neuron's pack index and loads them on the test classpath. Loom supplies Fabric API. Use a separate instance and leave the fixture's own run/mods clear of duplicate copies. After the finisher the [Citadel gate flyover](proof/citadel.gif) exercises a scheduled, mandatory 230-tick camera path beginning more than 32 blocks away. The fixture uses an integrated server and simulates Paper's world-clock stamp.

### Verifying personal shaders and server priority

The profile run writes a test-only Iris selection to the fixture's own run/config directory. It opens Settings → Shaders, checks that Iris is active, verifies each server effect appears exactly once at the end of the applied list and checks that the server pass clears outdoors. The [personal test pack](floor-test/probe/final.fsh) draws a white patch near the top right of the world view. Only the fixture uses this pack. Production profiles keep the player's selection.

After a successful run, execute `java VerifyLayers.java` from `ClientMod/floor-test` to sample the captured pixels. The [zone transition](proof/shader-layers.gif) shows the patch turning red and then blue. The final outdoor capture must be white again.

The [first-person test](proof/hand-and-items.gif) starts with an empty arm, equips a golden sword and an apple, then swings the sword. The verifier checks both held items above the hotbar for colors beyond the full ice filter's red-channel ceiling while the calibration patch still receives the entire effect. Launch without `-PperformanceMods` for the standalone path. Compare `vanilla-125.png` and `vanilla-202.png` against the corresponding `layers-` frames. The random test profile can change skin color between launches.

## Courtyard capture

After the dungeon checks, the test clears the active scene and moves the same player to daylight. It uses two equipped armor stands as player and criminal stand-ins, a villager for the NPC and a husk for the monster. The two party records are simulated by the test game node. The verified connection receives health snapshots at 3595, 1850, 420 and 3595 out of 4000. Only the 1850 snapshot includes a 12-tick stun. Check that the lightning badge is absent at the start, appears during that stun and clears before the red bar.

[Watch the health transition](proof/health.gif) · [Solo HUD](proof/red.png) · [Party and cursor colors](proof/party.png) · [Active stun](proof/stun.png) · [General](proof/general.png) · [Agility](proof/agility.png) · [Sword](proof/mastery.png) · [Archery with a discovered unique](proof/archery.png) · [Claymore](proof/claymore.png)

## Run a Paper node

1. Use the [operator setup](HANDOFF.md#operator-setup) to start a signed private Brain. Set the unique corresponding `CARDINAL_NODE_SECRET` in each Paper process environment. Keep the signing key on Brain. Use a private network for the service endpoint.
2. Follow the [pack and registration commands](../SAODungeonServer/SCENES.md#try-the-sample). Publish the ZIP unchanged over HTTPS. Copy the generated manifest's `id` and `sha1` to the plugin config. Rebuilding identical inputs produces the same pack. The manifest includes per-file hashes for diagnostics. Minecraft downloads and caches whole ZIPs.
3. Put `SAODungeonServer/paper/build/libs/cardinal-bridge-26.4.jar` in the Paper 26.4 plugins directory. Use [config.yml](../SAODungeonServer/paper/src/main/resources/config.yml) and [stage.json](../SAODungeonServer/example-scene/stage.json) under `plugins/CardinalBridge/`. Replace the three pack placeholders below and restart. Use the [client installation](README.md) on a separate Fabric profile.

```yaml
node: main
brain: http://127.0.0.1:4928
velocity: false
packs:
  - id: 'UUID from manifest'
    url: 'https://your-host.example/floor-99.zip'
    sha1: 'lowercase SHA-1 from manifest'
scene: floor_99
stage: true
```

4. Test direct online-mode Main first. The bridge waits for configuration proof and mod acceptance, then for every required pack to load. A failed pack or a 180-second pack timeout ends the connection. Put a platform beneath the test coordinates. The plugin sends effects and models only. It does not place test blocks or mobs. The sample config applies to every player and refreshes on world change. Disable the static scene and stage for per-instance deployments that use a game plugin to publish their own content.
5. With `cardinal.scene` permission, run `/cardinalscene PlayerName` to resync. Try `/cardinalscene PlayerName boss_room ice` to change one room, then restore it with `/cardinalscene PlayerName boss_room red`. The higher-priority sanctuary still wins. Use **M → Link diagnostics** to inspect the current revision, effect and holograms.
6. For a proxy use authenticated modern forwarding, restrict backend ports to the proxy and set `velocity: true` only on those backends. Set the second node to `dungeon`. Forward the status advertisement and configuration channels and keep a single public address. Verify fresh configuration on each switch, failed transfers, reconnects, stale quits, pack failure and disconnect cleanup. Enable the [Velocity compatibility channel](https://docs.papermc.io/velocity/dev/plugin-messaging/#bungeecord-channel-compatibility) as in [the example](../SAODungeonServer/velocity.toml.example). Test /cardinaltransfer PlayerName dungeon and the return to main with the cardinal.transfer permission. No live proxy is included in this test.

## Integrate the game plugin

Use the [bridge](../SAODungeonServer/paper/src/main/java/org/projectcardinal/bridge/CardinalBridge.java) on the game thread after pack acceptance. `present(player, definition)` publishes a full [Stage v1](../PROTOCOL_SPEC.md#stage-v1) definition for the client's actual world. `edit(player, command)` sends a [scene v2](../SAODungeonServer/SCENES.md) sync or edit. HTTP work queues in order per player. `onAction((player, id) -> ...)` registers the game handler. The default sends a confirmation message. Validate proximity, cooldowns, ownership, instance and permissions again in the game handler before granting anything. The client may forge actions or a mod report.

Call the built-in transfer(player, "dungeon") for the [Connect message](https://docs.papermc.io/paper/dev/plugin-messaging/) or use `prepareTransfer(player, "dungeon", connectProxy)` before a switch. The callback performs the actual connection through your proxy integration. Brain stores a short-lived single-use destination ticket. The receiving node admits the authenticated profile with a fresh lease and repeats the proof. The old node's late release cannot clear the new lease. Use `main` for the return trip. Release leases on disconnect. SQLite stores lease digests and reservations. Paper renews an approved lease every 30 seconds. After Brain restarts, reconnect so that a fresh configuration exchange can rebuild the presentation stream. See [recovery](../PROTOCOL_SPEC.md#handover-semantics).

## Player controls

| Action | Keyboard | DualSense |
| --- | --- | --- |
| Open System | M | Options or touchpad click |
| Lock or release a visible hostile mob | R | R3 |
| Cycle target | V | D-pad right |
| Use a nearby hologram | G | D-pad up |
| Skip an optional intro | M or G | Circle |
| Ultimate cutscene | Plays through | Plays through |
| Play settings | Settings → More settings → Play | D-pad down |
| Walk, look, sprint | Minecraft bindings | Left stick, right stick, L3 |
| Attack, use, select slot | Minecraft bindings | R2, L2, L1/R1 |
| Jump, sneak, swap, inventory | Minecraft bindings | Cross, Circle, Square, Triangle |
| Navigate, accept, cancel | Arrows, Enter, Escape | D-pad, Cross, Circle |

The [Winter Requiem fixture](proof/wardrobe/winter-requiem.gif) disables optional cinematics and attempts to interrupt an ultimate using M, G, the system panel shortcut and, with `-PvirtualPad`, Circle. It checks that the sequence continues, the panel stays closed and the camera returns to the player. The ordinary intro is tested separately for successful skipping.

The server enables lock with `lock: 1`. Acquisition needs line of sight, a hostile non-allied mob within 24 blocks and a direction within 60 degrees. Losing visibility, focus or range releases the target. Attacking requires manual input. Adjust trigger resistance from 0 to 4, rumble, dead zone and look speed in **Play → DualSense**. The status button tests rumble. With virtual controllers or input translation, verify SDL actually detects a DualSense.

Drag HUD groups to move them and right-click to hide them. Open **M → Skill trees** for the [General attribute map](proof/general.png). Select an available node, then **Spend 1 pt** to buy it. Select a weapon on the right to see its horizontal track. General or Escape returns to the map. Every weapon belongs to the same character. Brain stores progress across floors, transfers and reconnects. The game node handles ability execution, inventory transactions and rewards. **Manage slots** uses the native inventory. The display uses pack assets, screen tint, particles and vanilla sky types. It does not load arbitrary model programs or replace the lighting engine.
