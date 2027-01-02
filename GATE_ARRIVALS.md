# Arrival banners and teleport gates

Deploy matching Neuron, CardinalBridge and Brain builds. The bridge uses Bukkit events, so the same banner also works without Multiverse. No portal plugin is bundled. The published [Multiverse-Core](https://modrinth.com/plugin/multiverse-core/versions?l=paper) 5.9.0 and [Multiverse-Portals](https://modrinth.com/plugin/multiverse-portals/versions) 5.3.0 releases list Paper 26.4. Verify the actual plugin combination on a staging server before rollout.

## Gates on the same Paper server

1. Register both world names in the bridge's `maps` section. Use `scope: floor` for town and quest footprints. Keep [Brain world overrides](Cardinal/floor-rules.json) consistent. Multiverse world names must match the actual Bukkit names.
2. Give each direction its own trigger. Keep destination worlds loaded, pregenerate the landing chunks and build a clear landing two blocks outside the reverse trigger. Point the player toward the route out. Select the source portal and set [its exact destination](https://mvplugins.org/core/reference/destinations/) from that landing with `/mvp modify destination e:@here`. Repeat in reverse. Start with [portal-cooldown](https://mvplugins.org/portals/reference/configuration-file/) at 1000 ms.
3. Configure portal entry permissions or gate progression checks separately. Recommended levels are advisory. Keep inventory and game mode consistent between worlds. Disable duplicate title actions in other plugins.
4. On world change the bridge cancels the outgoing cinematic, signals a short arrival fade, closes access while Brain resolves the new policy and applies only the newest response. Entering a different numbered floor displays its name and number, followed by the current POI if applicable. Same-world plugin jumps of at least eight blocks get the fade after a next-tick position check. Ordinary movement into a POI needs no teleport event.

The fade takes 14 client ticks and follows the screen effects setting. It cannot hide a prolonged chunk load or remove Minecraft's loading screen. The bridge never performs a second teleport.

## Velocity routes

For a different game server, use a trusted [Multiverse command action](https://mvplugins.org/portals/how-to/configure-portal-actions/) with the fixed command string `console:cardinaltransfer %player% dungeon` (or `main` in reverse). Restrict editing to operators. Enable authenticated Velocity forwarding and the existing bridge transfer setup. This invokes Brain's prepare step before the proxy switch. A raw proxy server action bypasses that step. Target spawn placement still belongs to the destination node. The first arrival on a fresh session prefers a POI and falls back to the floor. A cross-node switch may display the client loading screen.

## Content

Brain reads [arrivals.json](Cardinal/arrivals.json) on startup. The 100-floor manifest supplies floor titles and named anchor footprints. A generated footprint is centered on its anchor, spans its declared chunk dimensions and covers all heights. The first matching custom box wins before generated areas. Coordinates are inclusive. For stacked interiors, specify custom 3D boxes. For example, a complete custom-only configuration for a world mapped to floor 2 could look like this.

```json
{
  "floors": {
    "2": { "name": "The Terraced Uplands", "recommended": 10, "anchors": false },
    "88": { "name": "The Backrooms", "anchors": false }
  },
  "recommended": { "f1-town-0": 1 },
  "worlds": {
    "floor_2": [
      { "name": "West Gate", "min": [-10,60,-8], "max": [10,85,8], "recommended": 10 }
    ]
  }
}
```

Omit a recommendation to show only the name. The sample ratings are editable design defaults. Floor 88 suppresses generated locations. The bridge samples every five server ticks with a two-block exit margin. Only the active label reaches the client. Brief visits between samples can be missed. For scripted crossings, call `CardinalBridge.showArea(player, name, recommendedOrNull)` from a trusted main-thread plugin.

## Messages and checks

Use `CardinalBridge.announce(player, text)` for immediate main-thread messages. Stage `notice` uses the same renderer. Brain's admin `announce` retains its existing recipient, floor, quest and durable mail checks. The latest four live announcements per linked player also travel on the next regular heartbeat, up to roughly 30 seconds later. This display queue is best effort. Offline players retain inbox delivery.

Run the Node tests, both Gradle builds, then `../../../Neuron/gradlew runClient -ParrivalDemo` from `ClientMod/floor-test` to capture the six HUD states with a local Fabric client. For staging, check both portal directions, a denied entry, rapid returns, restricted worlds, first joins, death, low health, reduced effects, inventory preservation and a failed proxy transfer.
