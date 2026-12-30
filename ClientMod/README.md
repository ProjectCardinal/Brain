# Neuron 26.4

The Kotlin/JVM Fabric client, Gradle project and tests live in [ProjectCardinal/Neuron](https://github.com/ProjectCardinal/Neuron). This directory holds installation instructions, the [protocol](../PROTOCOL_SPEC.md), the [integration handoff](HANDOFF.md) and the [menu audit](MENU_AUDIT.md).

![Neuron 26.4 title menu in Minecraft](neuron-menu.png)

Experimental client for Minecraft Java **26.4**. The linking animation runs once per launch. After the flight, TOUCH, SIGHT, HEARING, SMELL and TASTE each change to OK. These are visual effects only. No sensor data is collected.

Press Space, Enter or Escape to skip, or set Distortion Effects to zero. Cartridges opens the ProjectCardinal server directory directly. Neuron skips Minecraft's Third-Party Online Play notice without changing your vanilla preference. You still approve each new ProjectCardinal network on first connection. Settings opens the ProjectCardinal panel. Close the game with the window controls.

## First launch and themes

The first animation uses cyan. After it finishes or you skip it, [select a landscape](neuron-themes.png) and choose **Continue**. **Neuron** is the default cyan theme. **MonoChrome** uses black and silver, **Neon Green** uses bright green on dark panels, **Sunset** uses peach and pink on plum, and **Orchid** blends pink into purple.

![Five themes with Orchid selected](proof/orchid.png)

Open **Settings → Themes** to preview a different palette. **Apply** saves the change. **Cancel** or Escape keeps your previous choice. The same skyline appears on Home and behind your character in [Settings](proof/settings.png). The palette covers Neuron menus, player effects and the next startup animation. Your skin and native Minecraft screens keep their colors.

Neuron saves the choice locally in `config/neuron-theme.txt`. Later launches go from the animation straight to Home. A missing or invalid file brings the picker back. If saving fails, choose **Use for session** to continue until the next launch.

## Settings

See the [skin preview](proof/skin.png), [accessibility overview](proof/accessibility.png), [keyboard](proof/controls.png) and [behavior settings](proof/behavior.png). The [menu and button audit](MENU_AUDIT.md) lists modified, inaccessible and unmodified controls, including conditional entries.

**Accessibility** keeps the player on the left and groups the 24 Minecraft options on the right. The player fades into Minecraft’s skeleton. The preview uses the current resource pack’s skeleton texture. Hover or use Tab to focus on an area. Select **All categories** or press Escape to return to the overview. **Back** or Escape from the overview fades back to the player. Set **Motion → Distortion Effects** to zero to skip the fades and zoom.

**Skin** previews your profile's wide or slim model. Hover over a layer or focus it with the keyboard to turn the player toward that detail. **Cape** shows the back, sleeves and pant legs show their respective sides, and **Hat** and **Jacket** face forward. Toggle any layer to see it change. The cape appears only if your profile supplies one. The preview holds the last angle when you move away. Drag or use the arrows for manual rotation, or choose **Front** to reset. Zero Distortion Effects switches views instantly. Main hand changes your preference and highlights the selected arm.

Hover over a category or use Tab to link the button to the profile skin. Sound targets the ear, Mouse the forearm, Controls the hand and Video the eye. The title menu and in-game Options share this panel. Use **More settings** for FOV, language, chat, resource packs, online options, telemetry and credits. Sound and Mouse adjust local Minecraft options. No preferences or skin data are sent to Brain.

With Sodium installed, **Video** shows the registered options inside ProjectCardinal. Use the first row to switch mods, the second to select a category and **Prev** or **Next** to browse its settings. **Apply** uses Sodium's validation and save hooks. **Undo**, **Back** and Escape discard unapplied changes. Without Sodium, Video opens Minecraft's own video settings.

The default profile installs Sodium 0.9.4, Lithium 0.27.1, FerriteCore 9.0.0, Distant Horizons 3.5.0, Entity Culling 1.12.3, Ixeris 4.7.1 and Iris 1.12.5 with Fabric API 0.169.4 for Minecraft 26.4. The profile pins downloads from Modrinth. Test the Video panel before upgrading Sodium because it uses Sodium's internal configuration model. Distant Horizons displays previously explored terrain or data from a compatible provider. Paper does not automatically send distant terrain.

Choose **Settings → Shaders** to open Iris and select a personal pack. Iris is optional for standalone clients. Neuron keeps the active personal pack in place when a server applies a post-effect. The server controls the last world effects, before GUI rendering. Servers cannot select local Iris packs.

## Build and install

Use JDK 25 and a separate checkout of [Neuron](https://github.com/ProjectCardinal/Neuron). While [Neuron PR #1](https://github.com/ProjectCardinal/Neuron/pull/1) is under review, use the following commands to build its branch.

```sh
git clone https://github.com/ProjectCardinal/Neuron.git
cd Neuron
git fetch origin pull/1/head
git switch --detach FETCH_HEAD
./gradlew build
```

After the PR merges, build from Neuron's main branch and skip the fetch and detached checkout. Run Gradle from the Neuron repository root. On Windows use `.\gradlew.bat build`. This runs the link, directory, menu coverage and preview tests and produces `build/libs/neuron-26.4.jar`. Use `./gradlew runClient` for a development launch.

**Default install** — Import `build/distributions/neuron-26.4.mrpack` into a compatible launcher as a new instance. It contains Neuron and downloads the pinned mods on installation. For custom profiles, install Fabric Loader 0.20.1 for Minecraft 26.4, the standalone Neuron jar and Fabric API 0.169.4+26.4 instead. The standalone jar bundles Kotlin and leaves performance mods to the user. Do not add the profile to Paper.

### Working on the client

Open Neuron as a Gradle project with JDK 25. Gradle provides the Kotlin 2.4.20 compiler. Start in `src/main/kotlin/org/projectcardinal/neuron` for client logic. Keep mixins and accessors in Java and delegate to the Kotlin client.

| Area | Starting points |
| --- | --- |
| Startup, themes and settings | `LinkScreen.kt`, `ThemeScreen.kt`, `SettingsScreen.kt` and `RigScreen.kt` |
| Landscape artwork and shared controls | `tools/landscape.mjs`, `ThemeArt.kt`, `DeckScreen.kt` and `Theme.kt` |
| Server directory and connection | `Cartridge.kt`, `ServersScreen.kt`, `Neuron.kt`, `Link.kt` and `ModReport.kt` |
| Dungeon effects and holograms | `SceneStream.kt` decodes updates, `DungeonScene.kt` selects nearby objects and `ScenePlayer.kt` applies them in Minecraft |
| Minecraft and Sodium hooks | `src/main/java/org/projectcardinal/neuron/mixin/` and `src/main/resources/neuron.mixins.json` |

The five 640 × 360 panoramas ship in the JAR. To change the artwork, edit `tools/landscape.mjs` in Neuron and run `node tools/landscape.mjs` with Node 24. Commit the regenerated PNGs in `src/main/resources/assets/neuron/textures/gui/`. Building or playing needs no Node installation.

Run `./gradlew test` for the Java and Kotlin regression suites, including the panorama packaging check. Test the built JAR in both a plain Fabric profile and one with Sodium installed when changing video hooks.

### Bundled client mod

The Neuron JAR includes Aizistral's [No Chat Restrictions 1.5.0 for Fabric](https://modrinth.com/mod/no-chat-restrictions/version/zF8Tc7MC) ([source and license](https://github.com/Aizistral-Studios/No-Chat-Restrictions/tree/26.4.X)). No separate installation is needed.

**Enabled by default**, this mod can make multiplayer and chat available even when account settings restrict them on the client. It also disables client telemetry and the profanity filter by default. It does not change the server's rules or Neuron's network verification.

To retain the standard account checks, close Minecraft, set `enableMod` to `false` in `config/NoChatRestrictions.json` and restart. Fabric still loads the bundled mod and includes it in the inventory shared with approved networks.

## Cartridges

![PCO cartridges for three offline test addresses](neuron-cartridges.png)

The [empty library](proof/empty.png) opens the server editor when you select the blank cartridge. Each saved server gets a landscape cover based on its position in the library. A selected server can supply its own icon. The cartridge [makes one turn as it slides into place](proof/cartridges.gif), then rests at a slight angle with a gentle sway.

Choose **Cartridges → + Add Server**. Enter a name and the public server address, then select **Save**. The port defaults to 25565. Use the mouse wheel, arrow keys, A/D or a neighboring cartridge to change selection. Zero Distortion Effects stops rotation and sliding.

**Connect** starts network discovery. On the first visit, check the address and network ID with the host before selecting **Trust network**. Cancel leaves the cartridge untrusted. Only a successful signed exchange saves the identity. Reconnecting, changing floors and moving between instances behind the same public proxy do not require another prompt when the network identity matches.

**Edit** lets you rename or remove the cartridge. A rename keeps trust. A different host or port starts a new trust decision. An identity change blocks the connection. Check with the host first. After a confirmed rotation, choose **Edit → Forget trust**, confirm and reconnect. Removing a cartridge also forgets its identity.

For preconfigured profiles, add a display name and public endpoint to `config/neuron-servers.txt` using two fields per row.

```text
# One public address per network
Test world|localhost:25565
```

Neuron records the verified public identity as a third field automatically. Existing three-field entries work with matching v2 networks. The file is local to this profile. Do not distribute your profile's trust records as a public server list. Addresses support ASCII DNS names and IPv4. Quick Play, direct connections, Realms and external transfer redirects remain unavailable.

The selected cartridge checks Minecraft's server status after scrolling stops. **First Visit** indicates a compatible advertisement, **Link Ready** a matching remembered ID. Other states include **Synchronizing**, **Outdated**, **Incompatible**, **Identity Changed** and **Offline**. Server status can be missing or inaccurate. Connect still performs the full exchange. See the [public protocol](../PROTOCOL_SPEC.md).

Install the [Paper bridge](FLOOR_99.md#run-a-paper-node) on each backend and configure the [private Brain service](HANDOFF.md). Test proxy forwarding before opening a public endpoint. Ordinary Minecraft servers and older ProjectCardinal nodes will fail the link check.

## Resource packs

Neuron sends the installed Fabric mod IDs, names and versions to the server after link verification. It automatically accepts valid server resource packs without a separate consent prompt. Approve only networks you trust. Offers require an HTTPS URL and lowercase 40-character SHA-1. Minecraft handles download, cache, hash checking, application and removal.

## Dungeon scenes

After the server pack loads, a compatible node can send a dungeon-wide effect, prioritized room effects and positioned holograms. Neuron switches effects locally as you move. A boss phase can change one shader without replacing every hologram. Set **Accessibility → Motion → Distortion Effects** to zero for instant changes. Leaving the level clears the scene.

Scene v2 supports 4,096 objects per snapshot and shows up to 128 nearby models within 128 blocks. See the [server setup, example pack and integration instructions](../SAODungeonServer/SCENES.md) and [public binary layout](../PROTOCOL_SPEC.md#scene-v2). A connected game-node plugin is required.

## One character, many skills

Press **M → Skill trees** to open the General map. Strength, Agility, Vitality, Dexterity, Defence and Stability apply across all weapons. The centre star is free. Follow a line to a node marked with a plus, select it, then choose **Spend 1 pt**. A node with two incoming paths needs both parents. Purchases are permanent on this character. You start with one point and gain one for every 15 total weapon levels, up to 60 points including spent points.

![General attribute map](proof/general.png)

[Watch the in-game purchase and weapon transitions](proof/skill-trees.gif)

Select Sword, Archery or Claymore on the right to zoom through the map into a horizontal track. Progress runs from left to right. Hover or select a skill to trace its prerequisites. Weapon skills unlock through training and cost no General points. Discovered uniques have a separate gold lane and keep their requirements hidden. Each weapon keeps its progress when you switch.

Scroll or use + and − to zoom, drag to pan and use **Fit** to reset. Scroll long descriptions or the side list separately. Use the arrows or D-pad to select a node and Enter or Cross to buy it. Q/E and L1/R1 change tracks. **General** or Escape returns to your previous map view. Zero Distortion Effects skips the zoom animation. Older servers without General data open directly on a weapon track.

![Sword map showing two paths converging at Light Blade](proof/mastery.png)

## In-world status

The stepped gauge shows your health and current level. Green means above half health, yellow means above 20% through 50% and red means 20% or less. The number updates immediately while the fill eases toward it. Set **Accessibility → Motion → Distortion Effects** to zero for instant updates. A lightning badge appears only while the server reports a stun. Party members appear below you. The bottom-left clock uses a 24-hour display. Move or hide the clock and health bars separately in the HUD editor.

Overhead triangles are green for players, orange for criminals, yellow for NPCs and red for monsters. Dark red distinguishes stronger enemies. The server supplies party membership, criminal status and optional RPG health, level and local time.

![Recorded damage and healing in the test courtyard](proof/health.gif)

## Play and controller settings

Open **Settings → More settings → Play** to position and resize the HUD, switch to compact mode, adjust server audio, disable optional cinematics or set up DualSense. Ultimate abilities always play through. Set Screen Effects to zero for a fixed view during ultimates. **Downloads** on the same More settings page lists known server packs and lets you confirm cache removal while disconnected. Cartridges display the server icon and description when available.

Press **M** in a linked world for your character, stats, inventory, equipment, skills, diagnostics and server panels. Use **R** to lock a visible hostile mob when enabled by the server, **V** to cycle and **G** to interact. See [gamepad mappings and screenshots](FLOOR_99.md). Gameplay permissions stay on the server. The [administrative panel](NEURON_SYSTEM_PANEL.md) and anti-paralysis input protocol are still proposals.
