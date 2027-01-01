# Isolating Floor 88

Use a separate Bukkit world for the Backrooms. Deploy matching Brain, Paper bridge and Neuron builds. Configure [Cardinal/floor-rules.json](Cardinal/floor-rules.json) before starting Brain. Restart Brain and reconnect players after changing it. No database migration is required.

The shipped aliases are `backrooms`, `floor_88`, `labyrinth_88` and `boss_88`. For a custom world, add its exact Bukkit name to `worlds` with value 88. The bridge also sends a floor from its existing `maps` config when present. Conflicting values fail the connection. For unmapped worlds Brain falls back to the character's saved floor, which can differ from the actual location. Map each entry, exit, dungeon and lobby explicitly. Same-world regions are outside this version.

## Rules

Each floor entry requires all four booleans and one shader. Normal floors default to unrestricted with `none`. A rule for 88 produces the following response.

```json
{"v":1,"floor":88,"atlas":false,"chat":false,"social":false,"publishing":false,"shader":"greyscale"}
```

| Switch | Effect when disabled |
|---|---|
| atlas | Brain rejects surveys, study, reads, pins, copies, publishing and claims, including access to this floor from another floor. Paper stops exploration updates and blocks map crafting and use. Neuron closes Atlas and clears local charts. Previously saved discoveries remain intact. |
| chat | Paper cancels outgoing chat and removes isolated listeners from normal player chat. Neuron suppresses normal player chat. System messages and emergency controls remain available. |
| social | Brain denies inbox access, invitations, guild duties, duel and party operations, direct trade, bequests, repair mandates and shipment actions. It hides party panels and party vitals. Neuron clears the roster and local inbox. Block and privacy requests remain available. |
| publishing | Brain denies chart publishing, copies, pins, exhibit and reference views. Paper blocks editing signs and books and putting books on lecterns. Neuron disables postcard export. |

With chat or social disabled the only player commands allowed are bare `/spawn`, `/stuck` and `/help`. These commands must already exist and be safe on the server. Paper checks standard whispers to isolated players, including selectors and namespaced commands. While an isolated listener is online, broadcast emotes and team messages are blocked on that Paper server. These controls do not remove or withdraw existing player content.

## Rendering

Use `greyscale` for continuous luminance or `black_white` for two-tone ordered dithering. Both ship in Neuron. Choose one in Brain's floor rules or use the same name in a stage's environment shader. A floor effect goes last in Neuron's world chain. The HUD retains its normal colors. Set `none` to remove the floor override. No new asset downloads are needed after installing this Neuron build.

## Trust and integration

Brain makes the decision from a signed, leased game node. Paper reports location, handles local events and caches the decision for async chat. It denies access while waiting and disconnects on a failed lookup. Neuron handles presentation. A modified client cannot authorize an Atlas write. The server trusts the configured game node to report the correct world. Older nodes without the v1 capability use saved-floor fallback and cannot enforce world-based isolation reliably.

Paper plugins should call `CardinalBridge.floorRules(player)` on the server thread before sending or accepting chat, notes, maps or social actions. Check both participants. Add equivalent checks to proxy commands, voice plugins and custom message channels before enabling them. Disable third-party maps and keep vanilla filled maps out of the world if passive map updates matter. There is no standalone wiki service here. The policy cannot control external wikis, screenshots, player-owned devices, caches from other mods, Discord or communication through world edits.

## Checks

Run `node --test Cardinal/test/floor-policy.test.js` from Brain. Run the Paper and Neuron Gradle builds with both checkouts side by side. From `ClientMod/floor-test`, run `../../../Neuron/gradlew runClient -Pfloor88Demo` after building Neuron. The integrated Fabric test sends an ephemeral Brain response, previews the alternate shader by changing only the fixture's shader field, then requests normal access. The screenshots show a test courtyard. This harness does not launch Paper.

For a deployment check use two real clients on Paper. Move one into the mapped world, try two-way chat, commands, invitations, item claims and Atlas, then return to a mapped lobby and repeat. Repeat across all proxy routes and installed chat plugins.
