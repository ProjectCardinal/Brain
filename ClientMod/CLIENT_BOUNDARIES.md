# What can change after Neuron ships

The [wardrobe release](WARDROBE.md) supersedes the earlier proposals below for sockets, short pose tracks, combat overlays, server panel templates, death and installation. Use the current protocol for field limits. A new rig topology or an executable authoring format still needs a client update.

Treat the client as the renderer and input layer. Brain owns the rules, a linked Paper node owns the world and distributes the pack, and the player keeps final control of comfort settings. Keep damage, equipment eligibility, cost, hit timing, progression and ownership on the server. A label never grants an ability.

## Content the current client understands

| Change | Where it belongs | Boundary |
|---|---|---|
| Names, relationships, ranks, costs shown by the existing General interface | [General](../Cardinal/general.js) and [weapons](../Cardinal/skills.js) | General spends one point per slot. General references earlier slots in the same track, weapon parents use IDs inside that tree. Cross-tree requirements are not a new visible graph edge. |
| Icon, item fallback, holder tint, effect descriptions | [Appearance](../Cardinal/skill-appearance.json) and the resource pack | A label or art change does not create combat code. Paper must implement actual attribute effects. Keep the old inventory of IDs for saved players. |
| New weapons using the existing skill graph | Brain definitions, Paper hit classification and game rules | Up to 16 trees with 32 visible nodes each, 8 General tracks with 12 ranks each, 16 KiB for the complete mastery snapshot. Whichever limit comes first applies. Field menu shortcuts show three weapons, the full viewer scrolls. |
| Pack models, sounds, biome effects, shader regions and hologram placements | [Scene pack](../SAODungeonServer/SCENES.md) and stage | Use existing world model display, audio and ambience types. Keep assets in the pack. A new renderer, humanoid rig or animation decoder needs client support. |
| Party health, markers, health and XP, clock, brief controller feedback | Signed vitals endpoint and [wire specification](../PROTOCOL_SPEC.md) | The node supplies a complete refresh. Presentation and device output remain local. No packet can request code execution. |
| Server actions and simple menus | Existing stage panels | The client sends an opaque action ID. Validate entitlement, state and cooldown on the game node. Custom interactive controls need a client implementation. |

## Sample content workflow

1. Edit a public row in the appearance file. For Agility, track defaults supply the icon and color, and the first rank adds its effect category. The General graph encodes parent 1 in the second slot. The client names and traces the actual prerequisite.
2. Put a square icon at `Resources/textures/gui/skills/agility.png` in the scene folder. The example winged shoe can be regenerated with `node scripts/agility-icon.js`. If the texture is absent the item for Agility 1 is a rabbit foot. No external icon URLs are accepted.
3. Run the Brain tests, build the scene pack with a new output name and publish the zip and its matching hash. Restart Brain after catalog edits. Connect through a fresh link and confirm a real purchase. A node that uses new behavior needs game code and a test of the actual effect.
4. Call the existing Paper `vitals(player, definition)` method with the complete state, including XP when available. A server can signal a heavy left trigger with the following example. Supply a fresh event ID only for a new cue.

~~~json
{
  "level":16, "xp":55, "hp":3595, "maxHp":4000, "clock":17000,
  "feedback":{"id":1,"left":90,"right":0,"ticks":12,"pulseMs":80}
}
~~~

The server requests 600 ms of resistance at 90% of the player's configured strength and leaves R2 free. Vibration lasts 80 ms if enabled. This is a time-limited constant resistance, not a simulation of pedal travel. Local triggers still react to item use, weapon holding and target lock. Local rumble reports swings and incoming hits. Server feedback can be disabled under Settings → All settings → More settings → Play → DualSense. Physical output depends on controller support and the connection.

## Before a long-lived client release

| Decision for the project owner | Recommended starting choice | What would need client work |
|---|---|---|
| Which character models and animations can servers deliver? | One shared humanoid skeleton with named hand, head and back sockets. Start with idle, walk, attack, block, cast, stagger and death. | A versioned animation player, clip schema, blend priorities, first-person handling and fallback poses. This is the largest remaining gap. |
| How should combat feel? | Preserve player aim. Queue one input, show wind-up and impact cues locally, and let Paper decide the result. | Agree on cancel windows, aim assistance, first-person visibility, vibration and telegraph timing. |
| How much UI should servers design? | Fixed navigation and local settings. Add typed quest, shop, dialogue and party templates backed by server data. | Implement each new template once with keyboard, controller, narration and small-screen behavior. |
| What should be visible during danger? | Pin health at 20%, keep hostile markers, lock and survival controls, suppress secondary Neuron panels. | Decide whether healers need a party override and whether raid mechanics require a pinned warning channel. |
| Which packs can players tolerate? | Publish a lightweight fallback and optional high-detail assets. | Agree on download budget, cache limit, low-graphics textures, missing asset reporting and version changes mid-session. |
| Can a floor add an entirely new mechanic? | Negotiate supported presentation types on join. Refuse required unknown features with a clear message and degrade optional art gracefully. | Extend capability negotiation, include asset revisions, atomic catalog replacement, graph paging and compatibility tests. |
| How will content creators test a release? | Ship a pack linter and a staging room before producing dozens of floors. | Preview animation clips, telegraphs, icon fallbacks, controller mappings and old-client behavior. Use recorded gameplay fixtures alongside backend tests. |

The choices in the last table are proposals. The current client does not stream arbitrary skeletal animation clips, run server scripts, or invent a new UI layout from a packet. Future Minecraft, Fabric and device compatibility changes may require a client release even if all floor content stays server-side.
