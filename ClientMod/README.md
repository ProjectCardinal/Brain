# Neuron 26.4

![Neuron 26.4 title menu in Minecraft](neuron-menu.png)

Experimental client for Minecraft Java **26.4**. The cyan linking animation runs once per launch. After the flight, TOUCH, SIGHT, HEARING, SMELL and TASTE each change to OK. These are visual effects only. No sensor data is collected.

Press Space, Enter or Escape to skip, or set Distortion Effects to zero. Cartridges opens the configured ProjectCardinal server directory after the standard multiplayer warning. Settings opens Minecraft's options. Close the game with the window controls.

## Build and install

Use JDK 25. From `ClientMod`, run `./gradlew build` (Windows `gradlew.bat build`). This runs the link and directory tests and produces `build/libs/neuron-26.4.jar`. Use `./gradlew runClient` for a development launch.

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

**Deployment dependency** — [the Paper and Velocity handoff](HANDOFF.md) describes the required configuration messages. This repository has the Fabric client, private Brain signer and a server-side reference adapter. It does not contain a deployed Paper listener or a public endpoint. Ordinary Minecraft servers and older ProjectCardinal nodes will fail the link check.

## Resource packs

After verification the server can offer standard Minecraft packs with an HTTPS URL and lowercase 40-character SHA-1. Minecraft handles the prompt, download, cache, hash check, application and removal. The hash is Minecraft's content identifier. Server trust comes from the pinned link key. Approve packs only from operators you trust. This client has no separate downloader, code installer or Brain credentials.

The planned HUD, input capture and [System Panel](NEURON_SYSTEM_PANEL.md) are separate features.
