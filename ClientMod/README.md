# Neuron 26.4

The Fabric source, Gradle project and tests live in [ProjectCardinal/Neuron](https://github.com/ProjectCardinal/Neuron). This directory holds installation instructions, the [protocol](protocol-spec.md), the [integration handoff](HANDOFF.md) and the [menu audit](MENU_AUDIT.md).

![Neuron 26.4 title menu in Minecraft](neuron-menu.png)

Experimental client for Minecraft Java **26.4**. The cyan linking animation runs once per launch. After the flight, TOUCH, SIGHT, HEARING, SMELL and TASTE each change to OK. These are visual effects only. No sensor data is collected.

Press Space, Enter or Escape to skip, or set Distortion Effects to zero. Cartridges opens the configured ProjectCardinal server directory after the standard multiplayer warning. Settings opens the ProjectCardinal panel. Close the game with the window controls.

## Settings

The [menu and button audit](MENU_AUDIT.md) lists modified, inaccessible and unmodified controls, including conditional entries.

**Accessibility** keeps the player on the left and groups the 24 Minecraft options on the right. The player fades into a cyan skeleton. Hover or use Tab to focus on an area. Select **All categories** or press Escape to return to the overview. **Back** or Escape from the overview fades back to the player. Set **Motion → Distortion Effects** to zero to skip the fades and zoom.

**Skin** previews your profile's wide or slim model. Toggle any of the seven layers to see it change. Drag the preview or use the arrow buttons to inspect the back. **Front** resets the angle. The cape appears only if the profile supplies one. Main hand changes your preference and the highlighted arm.

Hover over a category or use Tab to link the button to the profile skin. Sound targets the ear, Mouse the forearm, Controls the hand and Video the eye. The title menu and in-game Options share this panel. Use **More settings** for FOV, language, chat, resource packs, online options, telemetry and credits. Sound and Mouse adjust local Minecraft options. No preferences or skin data are sent to Brain.

With Sodium installed, **Video** shows the registered options inside ProjectCardinal. Use the first row to switch mods, the second to select a category and **Prev** or **Next** to browse its settings. **Apply** uses Sodium's validation and save hooks. **Undo**, **Back** and Escape discard unapplied changes. Without Sodium, Video opens Minecraft's own video settings.

Sodium is a compile-only dependency. Install compatible Fabric mods in the client profile to enable their options. This integration targets Sodium 0.9.4 for Minecraft 26.4 and uses its internal configuration model. Recheck the integration before upgrading Sodium. Add-ons and their dependencies are separate downloads.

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

Install Fabric Loader 0.20.1 for Minecraft 26.4 in a separate profile. Put the Neuron jar and Fabric API 0.169.4+26.4 in its `mods` directory. Do not add this client mod to Paper.

## Cartridges

![Rotating PCO cartridges with fictional sample servers](neuron-cartridges.png)

Choose **Cartridges → + Add Server**, enter a name and the public Velocity address, then select **Save**. The port defaults to 25565. Each saved server gets a rotating PCO cartridge. Scroll, use the arrows or A/D, or click a neighboring cartridge to bring it to the center. Setting Distortion Effects to zero stops rotation and sliding.

Choose **Set key** to paste the operator's Base64 Ed25519 public key (SPKI DER) if you left it blank when saving. Until then, the cartridge cannot connect. Select **Connect** or click the centered cartridge to join. Use **Edit** to change or remove an entry. The sample servers pictured above are fictional and are not installed.

For preconfigured profiles, supply `config/neuron-servers.txt`. Each non-comment line contains the display name, public Velocity endpoint including port and public key, separated by vertical bars. Keep the final bar even if the key is blank. Replace the example values with the operator's information.

```text
# Local test proxy
Test world|localhost:25565|REPLACE_WITH_PUBLIC_KEY
```

Directory entries support ASCII DNS names and IPv4. The directory is read when Cartridges opens. A missing, empty or invalid directory offers no connections. There is no fallback to vanilla saved servers, LAN, direct connect or Realms. Quick Play returns to the menu. The server must prove possession of the corresponding Brain signing service on each configuration phase. Trust only keys obtained from the operator. A person who can edit the installation controls its trust list.

**Deployment dependency** — [the Paper and Velocity handoff](HANDOFF.md) describes the required configuration messages. Brain hosts the private signer and server-side reference adapter. A deployed Paper listener and a public endpoint are still required. Ordinary Minecraft servers and older ProjectCardinal nodes will fail the link check.

## Resource packs

This local build sends the installed Fabric mod IDs, names and versions to the server after link verification. It automatically accepts valid server resource packs without a separate consent prompt. Only pin operators you trust. Offers require an HTTPS URL and lowercase 40-character SHA-1. Minecraft handles download, cache, hash checking, application and removal.

The planned HUD, input capture and [System Panel](NEURON_SYSTEM_PANEL.md) are separate features.
