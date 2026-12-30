# Neuron 26.4 • Wardrobe and combat presentation

The distribution ZIP includes current captures in **proof-Wardrobe**, previous reference shots in **proof-Adaptive-Neuron**, the simulator in **Smithy**, and the client, Paper plugin and Floor 99 resource pack in **Builds**. Use the client with Fabric API. Replace the previous Neuron and bridge JARs. Update Brain, publish the matching asset ZIP on HTTPS and use its manifest for the pack entry on Paper. Follow ClientMod/FLOOR_99.md for prerequisites. Never install the fixture mod on a real profile.

## What to author

* Use the player's existing wide or slim skin rig. Equipment definitions on the game server assign visual sockets. A hat attaches at the top of the head, a cape at the upper back. A missing back model leaves the native cape intact. The back attachment rotates with the torso and responds to cape sway. It is a rigid model. Plan the hem around armor, sneaking and elytra. The remaining sockets are chest, waist, left and right. Hand sockets are additive wrist ornaments. Keep held weapons in the normal item slots. Equipment wear does not change these meshes.
* Look at SAODungeonServer/encounter.js. Call wardrobe(playerUUID) for an example stage and replace its avatars with the appearances of players visible to that viewer. Call outfit(playerUUID, equippedDefinitions, weapon) using authoritative items with a visual field such as {"slot":"back","model":"tidecloak"}. On equip, unequip or a tracking change, publish a refreshed snapshot. A virtual cloak belongs in slots.back. No helmet swap or client-derived entitlement is needed. Integrators must supply the equipped definitions for their game. Generic Minecraft items have no implicit cloak tag.
* Author local cuboids in the project's asset namespace. The sample generator is scripts/wardrobe-demo.js. Model coordinates are in sixteenths of a block, centered on (8,8,8). For a cloak, place the collar at center and extend downward. The game resolves vanilla texture names. No Mojang image files are required in the content pack.
* Set a skill's model in Cardinal/skill-appearance.json to render a pack item in the skill viewer. Keep its texture or item fallback. The example uses crescent on Horizontal Arc. Agility remains a pixel icon. GUI item rendering respects the model's display transform.
* For normal combat the renderer adds motion on top of Minecraft's swing. Use sword, axe, thrust or claymore for a server override. Otherwise held item type determines motion. The camera, hit checks and server attack cadence stay unchanged. Set Screen Effects to zero to disable added motion.
* For an ultimate, generate per-viewer stages with finisher(actorUUID, targetFeet, role). Both attacker and victim stages set `ultimate: true`. Neuron suppresses the skip hint and ignores M, G, Circle and panel shortcuts during the sequence, even with optional cinematics off. Zero Screen Effects holds the opening shot. Choose an opening view that clearly frames the target. The final key sets the duration. See [directed cinematics](HANDOFF.md#shipping-a-city-or-boss-introduction) for first-view policy and group scheduling.
* Winter Requiem uses a sequence of cuts, a distant figure, an outstretched arm and a red shard effect. The example faces world +Z. Rotate and translate the path to the encounter and keep it inside loaded chunks. This example starts on receipt. The game plugin must check line of sight, eligibility, PvP rules, resources and target validity, schedule the actual result on server time and return the normal stage. Never accept death or damage from a cinematic. Publish a replacement stage for a canceled ability. Use the updated Brain and Neuron together. Earlier clients ignore the flag.
* Add typed shop, quest, party and dialogue rows to the M panel. The actions return opaque identifiers. Revalidate each transaction in the game plugin. The example shop does not take payment or grant items.

## Operations

**Save & install** saves a new cartridge and starts the normal authenticated connection. The signed trust prompt precedes mod reporting and pack offers. The bridge announces the required pack count. Neuron holds the play screen until Paper receives successful application of every pack. Disconnect is available. Canceled trust, failed assets and timeouts can be retried by connecting to the saved cartridge. The same check runs on every join so updates and cleared caches require no special path. The lock occurs during the linked session. There is no unauthenticated background fetch or persistent offline unlock. Older bridges lack the new progress message.

With CANON set to false, the linked death screen enables Respawn after one second. With CANON set to true it offers only Disconnect. The bridge ends a death-respawn session even for a client requesting a vanilla respawn. Disable immediate respawn on the world. Cross-node permanent elimination and rejoin policy remain the game operator's responsibility. This change never deletes a character. Hardcore worlds retain their native flow when CANON is off.

## Reproduce

Use JDK 25, Node 22.5+ and a desktop. From the sibling checkouts' parent run the following commands, using gradlew.bat on Windows.

~~~sh
npm --prefix Brain ci
npm --prefix Brain test
./Neuron/gradlew -p Neuron build
./Neuron/gradlew -p Brain/SAODungeonServer/paper build
./Neuron/gradlew -p Brain/ClientMod/floor-test runClient
~~~

The integrated fixture uses an in-memory Brain, local HTTPS pack host, a fresh world and scripted inputs. Its test code is isolated from the release mod. The live Paper configuration path, remote clients and physical hardware require separate staging.
