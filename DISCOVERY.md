# Discovery ledger

A and B are pinned Brain main and pull/2. C is the supplied archive. N is the separate Neuron checkout used by B. All paths relative to each root.


## History review

- **52368559** Build the Neuron 26.4 Fabric linking menu and verify ProjectCardinal sessions — patch 604b8e01c703. Changed line indicators build 5, network 28, tests 41, identity 54
  - `M .gitignore`, `M Cardinal/app.js`, `M Cardinal/client.js`, `M Cardinal/test/cardinal.http.test.js`, `A ClientMod/.gitignore`, `A ClientMod/HANDOFF.md`, `A ClientMod/README.md`, `A ClientMod/build.gradle`, `A ClientMod/gradle/wrapper/gradle-wrapper.jar`, `A ClientMod/gradle/wrapper/gradle-wrapper.properties`, `A ClientMod/gradlew`, `A ClientMod/gradlew.bat`, `A ClientMod/neuron-menu.png`, `M ClientMod/protocol-spec.md`, `A ClientMod/settings.gradle`, `A ClientMod/src/main/java/org/projectcardinal/neuron/Directory.java`, `A ClientMod/src/main/java/org/projectcardinal/neuron/Gateway.java`, `A ClientMod/src/main/java/org/projectcardinal/neuron/Link.java`, `A ClientMod/src/main/java/org/projectcardinal/neuron/LinkScreen.java`, `A ClientMod/src/main/java/org/projectcardinal/neuron/Neuron.java`, `A ClientMod/src/main/java/org/projectcardinal/neuron/ServersScreen.java`, `A ClientMod/src/main/java/org/projectcardinal/neuron/mixin/ConfigurationMixin.java`, `A ClientMod/src/main/java/org/projectcardinal/neuron/mixin/ConnectMixin.java`, `A ClientMod/src/main/java/org/projectcardinal/neuron/mixin/MenuMixin.java`, `A ClientMod/src/main/java/org/projectcardinal/neuron/mixin/PackMixin.java`, `A ClientMod/src/main/java/org/projectcardinal/neuron/mixin/QuickPlayMixin.java`, `A ClientMod/src/main/java/org/projectcardinal/neuron/mixin/ServerAccess.java`, `A ClientMod/src/main/resources/fabric.mod.json`, `A ClientMod/src/main/resources/neuron.mixins.json`, `A ClientMod/src/test/java/org/projectcardinal/neuron/LinkTest.java`, `M PLAN_AND_TODOS.md`, `M README.md`, `M index.js`, `A scripts/neuron-key.js`
- **066899a5** Animate a cyan launch tunnel and label the server directory Cartridges — patch 1d2640ffccca. Changed line indicators build 0, network 0, tests 0, identity 0
  - `M ClientMod/README.md`, `M ClientMod/neuron-menu.png`, `A ClientMod/src/main/java/org/projectcardinal/neuron/LinkFlight.java`, `M ClientMod/src/main/java/org/projectcardinal/neuron/LinkScreen.java`, `M ClientMod/src/main/java/org/projectcardinal/neuron/ServersScreen.java`, `A ClientMod/src/main/resources/assets/neuron/textures/gui/beam.png`, `A ClientMod/src/main/resources/assets/neuron/textures/gui/halo.png`, `A ClientMod/src/main/resources/assets/neuron/textures/gui/orbit.png`, `M README.md`
- **977c1748** Show five staggered sense confirmations during Neuron startup — patch a79d5a09441d. Changed line indicators build 0, network 0, tests 0, identity 0
  - `M ClientMod/README.md`, `M ClientMod/src/main/java/org/projectcardinal/neuron/LinkFlight.java`, `M ClientMod/src/main/java/org/projectcardinal/neuron/LinkScreen.java`
- **e0366c56** Browse ProjectCardinal servers as rotating PCO cartridges and edit them in game — patch b11981fc7e72. Changed line indicators build 0, network 9, tests 17, identity 6
  - `M ClientMod/README.md`, `A ClientMod/neuron-cartridges.png`, `A ClientMod/src/main/java/org/projectcardinal/neuron/Cartridge.java`, `A ClientMod/src/main/java/org/projectcardinal/neuron/DeckScreen.java`, `M ClientMod/src/main/java/org/projectcardinal/neuron/Directory.java`, `M ClientMod/src/main/java/org/projectcardinal/neuron/Gateway.java`, `A ClientMod/src/main/java/org/projectcardinal/neuron/ServerEditor.java`, `M ClientMod/src/main/java/org/projectcardinal/neuron/ServersScreen.java`, `A ClientMod/src/test/java/org/projectcardinal/neuron/DirectoryTest.java`
- **c7f5352e** Move the Fabric build and client to ProjectCardinal/Neuron and retain Brain handoffs — patch dc33f62689de. Changed line indicators build 6, network 21, tests 41, identity 20
  - `M .gitignore`, `D ClientMod/.gitignore`, `M ClientMod/HANDOFF.md`, `A ClientMod/MENU_AUDIT.md`, `M ClientMod/README.md`, `D ClientMod/build.gradle`, `D ClientMod/gradle/wrapper/gradle-wrapper.jar`, `D ClientMod/gradle/wrapper/gradle-wrapper.properties`, `D ClientMod/gradlew`, `D ClientMod/gradlew.bat`, `D ClientMod/settings.gradle`, `D ClientMod/src/main/java/org/projectcardinal/neuron/Cartridge.java`, `D ClientMod/src/main/java/org/projectcardinal/neuron/DeckScreen.java`, `D ClientMod/src/main/java/org/projectcardinal/neuron/Directory.java`, `D ClientMod/src/main/java/org/projectcardinal/neuron/Gateway.java`, `D ClientMod/src/main/java/org/projectcardinal/neuron/Link.java`, `D ClientMod/src/main/java/org/projectcardinal/neuron/LinkFlight.java`, `D ClientMod/src/main/java/org/projectcardinal/neuron/LinkScreen.java`, `D ClientMod/src/main/java/org/projectcardinal/neuron/Neuron.java`, `D ClientMod/src/main/java/org/projectcardinal/neuron/ServerEditor.java`, `D ClientMod/src/main/java/org/projectcardinal/neuron/ServersScreen.java`, `D ClientMod/src/main/java/org/projectcardinal/neuron/mixin/ConfigurationMixin.java`, `D ClientMod/src/main/java/org/projectcardinal/neuron/mixin/ConnectMixin.java`, `D ClientMod/src/main/java/org/projectcardinal/neuron/mixin/MenuMixin.java`, `D ClientMod/src/main/java/org/projectcardinal/neuron/mixin/PackMixin.java`, `D ClientMod/src/main/java/org/projectcardinal/neuron/mixin/QuickPlayMixin.java`, `D ClientMod/src/main/java/org/projectcardinal/neuron/mixin/ServerAccess.java`, `D ClientMod/src/main/resources/assets/neuron/textures/gui/beam.png`, `D ClientMod/src/main/resources/assets/neuron/textures/gui/halo.png`, `D ClientMod/src/main/resources/assets/neuron/textures/gui/orbit.png`, `D ClientMod/src/main/resources/fabric.mod.json`, `D ClientMod/src/main/resources/neuron.mixins.json`, `D ClientMod/src/test/java/org/projectcardinal/neuron/DirectoryTest.java`, `D ClientMod/src/test/java/org/projectcardinal/neuron/LinkTest.java`, `M README.md`
- **43a909a5** Check Neuron mod inventories and provide scene packet helpers and bridge instructions — patch 40fcc90d1dcf. Changed line indicators build 1, network 13, tests 37, identity 15
  - `M Cardinal/app.js`, `M Cardinal/client.js`, `A Cardinal/neuron.js`, `M Cardinal/test/cardinal.http.test.js`, `A Cardinal/test/neuron.test.js`, `M ClientMod/HANDOFF.md`, `M README.md`
- **e0725bc6** Provision self-hosted network identities and publish the Neuron v2 handshake — patch b3f0a3435b04. Changed line indicators build 2, network 17, tests 21, identity 40
  - `M Cardinal/app.js`, `M Cardinal/client.js`, `A Cardinal/neuron-identity.js`, `M Cardinal/test/cardinal.http.test.js`, `A Cardinal/test/neuron-identity.test.js`, `M ClientMod/HANDOFF.md`, `M ClientMod/MENU_AUDIT.md`, `M ClientMod/README.md`, `M ClientMod/protocol-spec.md`, `M README.md`, `M index.js`, `M scripts/neuron-key.js`
- **cdfbd17a** Document automatic Skin preview angles and manual controls — patch 3cb0e6422ad6. Changed line indicators build 0, network 0, tests 0, identity 0
  - `M ClientMod/MENU_AUDIT.md`, `M ClientMod/README.md`
- **1f58ed8d** Document Neuron first-launch themes and update the menu audit — patch 56ab864e45a1. Changed line indicators build 0, network 0, tests 0, identity 0
  - `M ClientMod/MENU_AUDIT.md`, `M ClientMod/README.md`, `A ClientMod/neuron-themes.png`, `M README.md`
- **4903d347** Document direct Cartridges navigation and bundled client mod defaults — patch bbb50dcede85. Changed line indicators build 0, network 0, tests 0, identity 0
  - `M ClientMod/HANDOFF.md`, `M ClientMod/MENU_AUDIT.md`, `M ClientMod/README.md`
- **68e2a9d5** Supply the existing approval fixture for the hurdle profiling test — patch ffadda6eea3e. Changed line indicators build 0, network 0, tests 0, identity 0
  - `M Cardinal/test/profiling.test.js`
- **df42477a** Register dungeon scenes and deliver per-player v2 frames with adapters, demo pack and integration guide — patch 49cf48edecab. Changed line indicators build 2, network 54, tests 39, identity 29
  - `M Cardinal/app.js`, `M Cardinal/client.js`, `M Cardinal/db.js`, `A Cardinal/scenes.js`, `M Cardinal/test/cardinal.http.test.js`, `A Cardinal/test/scenes.test.js`, `M ClientMod/HANDOFF.md`, `M ClientMod/README.md`, `M ClientMod/protocol-spec.md`, `M README.md`, `M SAODungeonServer/README.md`, `A SAODungeonServer/SCENES.md`, `A SAODungeonServer/bridge/DungeonScenes.java`, `A SAODungeonServer/example-scene/Resources/items/xyz.json`, `A SAODungeonServer/example-scene/Resources/models/item/xyz.json`, `A SAODungeonServer/example-scene/Shaders/post_effect/dusk.json`, `A SAODungeonServer/example-scene/Shaders/post_effect/ice.json`, `A SAODungeonServer/example-scene/Shaders/post_effect/red.json`, `A SAODungeonServer/example-scene/floor_99.json`, `M SAOMainServer/README.md`, `M instructions_for_team.md`, `A scripts/neuron-scene.js`
- **cbbca297** Document the Kotlin client layout, runtime and inventory impact — patch 238c8c43e481. Changed line indicators build 1, network 1, tests 0, identity 0
  - `M ClientMod/HANDOFF.md`, `M ClientMod/README.md`
- **93f52c57** Document Java mixin locations for the Kotlin Neuron client — patch 7df009c2e945. Changed line indicators build 0, network 0, tests 0, identity 0
  - `M ClientMod/HANDOFF.md`, `M ClientMod/README.md`
- **506ba670** Bridge Paper and Velocity to signed stages and prove Floor 99 in Minecraft — patch d0dc048b14a5. Changed line indicators build 12, network 107, tests 60, identity 57
  - `M Cardinal/app.js`, `M Cardinal/client.js`, `A Cardinal/stage.js`, `A Cardinal/test/stage.test.js`, `A ClientMod/FLOOR_99.md`, `M ClientMod/HANDOFF.md`, `M ClientMod/MENU_AUDIT.md`, `M ClientMod/README.md`, `A ClientMod/floor-test/.gitignore`, `A ClientMod/floor-test/build.gradle`, `A ClientMod/floor-test/fixture.cjs`, `A ClientMod/floor-test/settings.gradle`, `A ClientMod/floor-test/src/main/java/check/FloorCheck.java`, `A ClientMod/floor-test/src/main/java/check/PackHost.java`, `A ClientMod/floor-test/src/main/java/check/VirtualPad.java`, `A ClientMod/floor-test/src/main/resources/fabric.mod.json`, `A ClientMod/proof/ice.png`, `A ClientMod/proof/intro.png`, `A ClientMod/proof/lock.png`, `A ClientMod/proof/orchid.png`, `A ClientMod/proof/play.png`, `A ClientMod/proof/red.png`, `A ClientMod/proof/results.txt`, `A ClientMod/proof/system.png`, `M ClientMod/protocol-spec.md`, `M README.md`, `M SAODungeonServer/SCENES.md`, `A SAODungeonServer/example-scene/Resources/sounds.json`, `A SAODungeonServer/example-scene/stage.json`, `A SAODungeonServer/paper/.gitignore`, `A SAODungeonServer/paper/build.gradle`, `A SAODungeonServer/paper/settings.gradle`, `A SAODungeonServer/paper/src/main/java/org/projectcardinal/bridge/CardinalBridge.java`, `A SAODungeonServer/paper/src/main/java/org/projectcardinal/bridge/CardinalHttp.java`, `A SAODungeonServer/paper/src/main/java/org/projectcardinal/bridge/ModFrames.java`, `A SAODungeonServer/paper/src/main/java/org/projectcardinal/bridge/ProxySwitch.java`, `A SAODungeonServer/paper/src/main/resources/config.yml`, `A SAODungeonServer/paper/src/main/resources/plugin.yml`, `A SAODungeonServer/paper/src/test/java/org/projectcardinal/bridge/BridgeTest.java`, `A SAODungeonServer/paper/src/test/node/brain.cjs`, `M SAODungeonServer/velocity.toml.example`, `M scripts/neuron-scene.js`
- **3bdc8d85** Persist Sword, Archery and Claymore on one player across nodes and levels — patch b577e4c4a633. Changed line indicators build 0, network 27, tests 35, identity 21
  - `M Cardinal/app.js`, `M Cardinal/client.js`, `M Cardinal/skills.js`, `M Cardinal/stage.js`, `M Cardinal/test/stage.test.js`, `M ClientMod/FLOOR_99.md`, `M ClientMod/HANDOFF.md`, `M ClientMod/MENU_AUDIT.md`, `M ClientMod/README.md`, `M ClientMod/floor-test/fixture.cjs`, `M ClientMod/floor-test/src/main/java/check/FloorCheck.java`, `A ClientMod/proof/archery.png`, `M ClientMod/proof/ice.png`, `M ClientMod/proof/intro.png`, `M ClientMod/proof/lock.png`, `A ClientMod/proof/mastery.png`, `M ClientMod/proof/red.png`, `M ClientMod/proof/results.txt`, `M ClientMod/proof/system.png`, `M ClientMod/protocol-spec.md`, `M PLAN_AND_TODOS.md`, `M SAODungeonServer/example-scene/stage.json`, `M SAODungeonServer/paper/src/main/java/org/projectcardinal/bridge/CardinalBridge.java`, `M SAODungeonServer/paper/src/test/java/org/projectcardinal/bridge/BridgeTest.java`
- **38a9f21c** Send visible skill graphs and live status, award nine unique skills and document the Floor 99 proof — patch 12ff9e1fe088. Changed line indicators build 1, network 31, tests 38, identity 29
  - `M Cardinal/app.js`, `M Cardinal/client.js`, `M Cardinal/skills.js`, `M Cardinal/stage.js`, `A Cardinal/test/skill-map.test.js`, `M Cardinal/test/stage.test.js`, `M ClientMod/FLOOR_99.md`, `M ClientMod/HANDOFF.md`, `M ClientMod/MENU_AUDIT.md`, `M ClientMod/README.md`, `M ClientMod/floor-test/fixture.cjs`, `M ClientMod/floor-test/src/main/java/check/FloorCheck.java`, `M ClientMod/proof/archery.png`, `A ClientMod/proof/claymore.png`, `A ClientMod/proof/health.gif`, `M ClientMod/proof/ice.png`, `M ClientMod/proof/intro.png`, `M ClientMod/proof/lock.png`, `M ClientMod/proof/mastery.png`, `A ClientMod/proof/party.png`, `M ClientMod/proof/red.png`, `M ClientMod/proof/results.txt`, `M ClientMod/proof/system.png`, `M ClientMod/protocol-spec.md`, `M SAODungeonServer/paper/src/main/java/org/projectcardinal/bridge/CardinalBridge.java`
- **44ce0c9d** Send skill dependencies without positions or unique unlock rules and support timed stuns — patch 41f75a6f9799. Changed line indicators build 0, network 0, tests 15, identity 0
  - `M Cardinal/skills.js`, `M Cardinal/stage.js`, `M Cardinal/test/skill-map.test.js`, `M Cardinal/test/stage.test.js`, `M ClientMod/FLOOR_99.md`, `M ClientMod/HANDOFF.md`, `M ClientMod/MENU_AUDIT.md`, `M ClientMod/README.md`, `M ClientMod/floor-test/src/main/java/check/FloorCheck.java`, `M ClientMod/proof/archery.png`, `M ClientMod/proof/claymore.png`, `M ClientMod/proof/health.gif`, `M ClientMod/proof/ice.png`, `M ClientMod/proof/intro.png`, `M ClientMod/proof/lock.png`, `M ClientMod/proof/mastery.png`, `M ClientMod/proof/party.png`, `M ClientMod/proof/red.png`, `A ClientMod/proof/stun.png`, `M ClientMod/proof/system.png`, `M ClientMod/protocol-spec.md`
- **b1350d37** Document the anatomy viewer and capture in-game rotation and weapon paths — patch 316420b79cce. Changed line indicators build 0, network 0, tests 6, identity 2
  - `M ClientMod/FLOOR_99.md`, `M ClientMod/HANDOFF.md`, `M ClientMod/MENU_AUDIT.md`, `M ClientMod/README.md`, `M ClientMod/floor-test/src/main/java/check/FloorCheck.java`, `M ClientMod/floor-test/src/main/java/check/VirtualPad.java`, `M ClientMod/proof/archery.png`, `M ClientMod/proof/claymore.png`, `M ClientMod/proof/mastery.png`
- **2fadfa10** Document vertebra routes and test bone selection, camera zoom and side navigation — patch c42e9cd43160. Changed line indicators build 0, network 0, tests 5, identity 2
  - `M ClientMod/FLOOR_99.md`, `M ClientMod/HANDOFF.md`, `M ClientMod/MENU_AUDIT.md`, `M ClientMod/README.md`, `M ClientMod/floor-test/src/main/java/check/FloorCheck.java`, `M ClientMod/proof/archery.png`, `M ClientMod/proof/claymore.png`, `M ClientMod/proof/mastery.png`, `A ClientMod/proof/skeleton.png`
- **11d5da07** Exercise upright skeleton picking and record skull inspection in Floor 99 — patch 6d54abcb18a2. Changed line indicators build 0, network 0, tests 1, identity 2
  - `M ClientMod/FLOOR_99.md`, `M ClientMod/floor-test/src/main/java/check/FloorCheck.java`, `M ClientMod/proof/archery.png`, `M ClientMod/proof/claymore.png`, `M ClientMod/proof/mastery.png`, `A ClientMod/proof/profile.png`, `M ClientMod/proof/skeleton.png`, `A ClientMod/proof/skull.png`
- **51e6f2b1** Document the illustrated Neuron menus and refresh in-game previews — patch 15cc2d88f6e3. Changed line indicators build 0, network 0, tests 0, identity 0
  - `M ClientMod/HANDOFF.md`, `M ClientMod/MENU_AUDIT.md`, `M ClientMod/README.md`, `M ClientMod/neuron-cartridges.png`, `M ClientMod/neuron-menu.png`, `M ClientMod/neuron-themes.png`, `A ClientMod/proof/accessibility.png`, `M ClientMod/proof/archery.png`, `A ClientMod/proof/behavior.png`, `A ClientMod/proof/cartridges.gif`, `M ClientMod/proof/claymore.png`, `A ClientMod/proof/controls.png`, `A ClientMod/proof/empty.png`, `M ClientMod/proof/health.gif`, `M ClientMod/proof/ice.png`, `M ClientMod/proof/intro.png`, `M ClientMod/proof/lock.png`, `M ClientMod/proof/mastery.png`, `M ClientMod/proof/orchid.png`, `M ClientMod/proof/party.png`, `M ClientMod/proof/play.png`, `M ClientMod/proof/profile.png`, `M ClientMod/proof/red.png`, `A ClientMod/proof/settings.png`, `M ClientMod/proof/skeleton.png`, `A ClientMod/proof/skin.png`, `M ClientMod/proof/skull.png`, `M ClientMod/proof/stun.png`, `M ClientMod/proof/system.png`
- **688bef2b** Persist shared General upgrades and apply them through the Paper bridge — patch c7e7c9a9802b. Changed line indicators build 0, network 19, tests 33, identity 15
  - `M Cardinal/app.js`, `M Cardinal/client.js`, `A Cardinal/general.js`, `M Cardinal/test/skill-map.test.js`, `M Cardinal/test/stage.test.js`, `M ClientMod/FLOOR_99.md`, `M ClientMod/HANDOFF.md`, `M ClientMod/MENU_AUDIT.md`, `M ClientMod/README.md`, `M ClientMod/floor-test/fixture.cjs`, `M ClientMod/floor-test/src/main/java/check/FloorCheck.java`, `M ClientMod/proof/accessibility.png`, `A ClientMod/proof/agility.png`, `M ClientMod/proof/archery.png`, `M ClientMod/proof/claymore.png`, `A ClientMod/proof/general.png`, `M ClientMod/proof/mastery.png`, `M ClientMod/proof/results.txt`, `A ClientMod/proof/skill-trees.gif`, `A ClientMod/proof/vision.png`, `M ClientMod/protocol-spec.md`, `M SAODungeonServer/paper/src/main/java/org/projectcardinal/bridge/CardinalBridge.java`

## Net diff

Binary patch SHA-256 79c734e664c6fd8bae4eadb3f228ac46810b4a028c7040323a90a569131b3118. 91 files changed, 4208 insertions(+), 29 deletions(-).
- M .gitignore  +5 / -0
- M Cardinal/app.js  +245 / -2
- M Cardinal/client.js  +75 / -0
- M Cardinal/db.js  +18 / -0
- A Cardinal/general.js  +52 / -0
- A Cardinal/neuron-identity.js  +38 / -0
- A Cardinal/neuron.js  +87 / -0
- A Cardinal/scenes.js  +194 / -0
- M Cardinal/skills.js  +117 / -18
- A Cardinal/stage.js  +125 / -0
- M Cardinal/test/cardinal.http.test.js  +186 / -2
- A Cardinal/test/neuron-identity.test.js  +36 / -0
- A Cardinal/test/neuron.test.js  +71 / -0
- M Cardinal/test/profiling.test.js  +1 / -1
- A Cardinal/test/scenes.test.js  +62 / -0
- A Cardinal/test/skill-map.test.js  +132 / -0
- A Cardinal/test/stage.test.js  +126 / -0
- A ClientMod/FLOOR_99.md  +78 / -0
- A ClientMod/HANDOFF.md  +178 / -0
- A ClientMod/MENU_AUDIT.md  +135 / -0
- A ClientMod/README.md  +136 / -0
- A ClientMod/floor-test/.gitignore  +3 / -0
- A ClientMod/floor-test/build.gradle  +53 / -0
- A ClientMod/floor-test/fixture.cjs  +78 / -0
- A ClientMod/floor-test/settings.gradle  +7 / -0
- A ClientMod/floor-test/src/main/java/check/FloorCheck.java  +381 / -0
- A ClientMod/floor-test/src/main/java/check/PackHost.java  +37 / -0
- A ClientMod/floor-test/src/main/java/check/VirtualPad.java  +66 / -0
- A ClientMod/floor-test/src/main/resources/fabric.mod.json  +1 / -0
- A ClientMod/neuron-cartridges.png  +- / --
- A ClientMod/neuron-menu.png  +- / --
- A ClientMod/neuron-themes.png  +- / --
- A ClientMod/proof/accessibility.png  +- / --
- A ClientMod/proof/agility.png  +- / --
- A ClientMod/proof/archery.png  +- / --
- A ClientMod/proof/behavior.png  +- / --
- A ClientMod/proof/cartridges.gif  +- / --
- A ClientMod/proof/claymore.png  +- / --
- A ClientMod/proof/controls.png  +- / --
- A ClientMod/proof/empty.png  +- / --
- A ClientMod/proof/general.png  +- / --
- A ClientMod/proof/health.gif  +- / --
- A ClientMod/proof/ice.png  +- / --
- A ClientMod/proof/intro.png  +- / --
- A ClientMod/proof/lock.png  +- / --
- A ClientMod/proof/mastery.png  +- / --
- A ClientMod/proof/orchid.png  +- / --
- A ClientMod/proof/party.png  +- / --
- A ClientMod/proof/play.png  +- / --
- A ClientMod/proof/profile.png  +- / --
- A ClientMod/proof/red.png  +- / --
- A ClientMod/proof/results.txt  +15 / -0
- A ClientMod/proof/settings.png  +- / --
- A ClientMod/proof/skeleton.png  +- / --
- A ClientMod/proof/skill-trees.gif  +- / --
- A ClientMod/proof/skin.png  +- / --
- A ClientMod/proof/skull.png  +- / --
- A ClientMod/proof/stun.png  +- / --
- A ClientMod/proof/system.png  +- / --
- A ClientMod/proof/vision.png  +- / --
- M ClientMod/protocol-spec.md  +196 / -2
- M PLAN_AND_TODOS.md  +3 / -1
- M README.md  +10 / -1
- M SAODungeonServer/README.md  +4 / -0
- A SAODungeonServer/SCENES.md  +121 / -0
- A SAODungeonServer/bridge/DungeonScenes.java  +92 / -0
- A SAODungeonServer/example-scene/Resources/items/xyz.json  +3 / -0
- A SAODungeonServer/example-scene/Resources/models/item/xyz.json  +33 / -0
- A SAODungeonServer/example-scene/Resources/sounds.json  +18 / -0
- A SAODungeonServer/example-scene/Shaders/post_effect/dusk.json  +19 / -0
- A SAODungeonServer/example-scene/Shaders/post_effect/ice.json  +19 / -0
- A SAODungeonServer/example-scene/Shaders/post_effect/red.json  +19 / -0
- A SAODungeonServer/example-scene/floor_99.json  +34 / -0
- A SAODungeonServer/example-scene/stage.json  +139 / -0
- A SAODungeonServer/paper/.gitignore  +2 / -0
- A SAODungeonServer/paper/build.gradle  +24 / -0
- A SAODungeonServer/paper/settings.gradle  +1 / -0
- A SAODungeonServer/paper/src/main/java/org/projectcardinal/bridge/CardinalBridge.java  +398 / -0
- A SAODungeonServer/paper/src/main/java/org/projectcardinal/bridge/CardinalHttp.java  +60 / -0
- A SAODungeonServer/paper/src/main/java/org/projectcardinal/bridge/ModFrames.java  +26 / -0
- A SAODungeonServer/paper/src/main/java/org/projectcardinal/bridge/ProxySwitch.java  +21 / -0
- A SAODungeonServer/paper/src/main/resources/config.yml  +11 / -0
- A SAODungeonServer/paper/src/main/resources/plugin.yml  +19 / -0
- A SAODungeonServer/paper/src/test/java/org/projectcardinal/bridge/BridgeTest.java  +73 / -0
- A SAODungeonServer/paper/src/test/node/brain.cjs  +13 / -0
- M SAODungeonServer/velocity.toml.example  +4 / -0
- M SAOMainServer/README.md  +3 / -1
- M index.js  +8 / -1
- M instructions_for_team.md  +4 / -0
- A scripts/neuron-key.js  +13 / -0
- A scripts/neuron-scene.js  +80 / -0

## Source correspondence

Archive SHA-256 c295323ea2a2664dbcf7da3f86b4386838396eb803b1427f9c700b0aa9dc34e6. 1334 entries. 1139 dependency entries. Excluded private state, editor data, vendored packages, caches and compiled outputs.
SHA-256 prefixes after CRLF normalization. Identical values are candidates for reuse. Blank cells indicate absence.

Path | A | B | C
---|---|---|---
`.github/workflows/test.yml` | 8192e818cf | 8192e818cf | 
`.gitignore` | 2b7fb02c19 | 1a88309534 | 39a898605d
`.vscode/tasks.json` |  | c84edfd743 | 
`CROSS_WORLD_ADDENDUM.md` | 623d4ceef1 | 623d4ceef1 | 623d4ceef1
`Cardinal/PROFILING.md` | fadb91f51c | fadb91f51c | 8e997ac65f
`Cardinal/anchors.js` | cc70188c4a | cc70188c4a | cc70188c4a
`Cardinal/app.js` | 636459534d | 67225008bb | 6aeda54584
`Cardinal/auth.js` | 09fcb85f0e | 09fcb85f0e | 54d408e861
`Cardinal/client.js` | 3a18b05474 | a046a5877a | b6bf4e620f
`Cardinal/db.js` | f34fdf8b7d | 62d5736426 | 515829f126
`Cardinal/game.js` | 20a9ea1f9d | 20a9ea1f9d | d46e50471c
`Cardinal/general.js` |  | 394b528c35 | 
`Cardinal/intro.js` | a020913ad5 | a020913ad5 | a020913ad5
`Cardinal/neuron-identity.js` |  | ee6831e2d1 | 
`Cardinal/neuron.js` |  | 4c45bf28e4 | 
`Cardinal/player.js` | dd8b55c135 | dd8b55c135 | 5c6d613bdc
`Cardinal/plugin-checks.js` | 51e27ee61a | 51e27ee61a | 
`Cardinal/profiling-advanced.js` | 18c4d68526 | 18c4d68526 | 
`Cardinal/profiling.js` | e14903b65b | e14903b65b | 
`Cardinal/scenes.js` |  | 419ace882f | 
`Cardinal/server.js` | 1116e44c5d | 1116e44c5d | babe66305e
`Cardinal/skills.js` | 8333d6ea2c | 867f58ae86 | e83b285dad
`Cardinal/stage.js` |  | d403650002 | 
`Cardinal/systemPanel.js` |  |  | 30a781f87e
`Cardinal/test/cardinal.core.test.js` | 1ab2897857 | 1ab2897857 | dd806e2594
`Cardinal/test/cardinal.http.test.js` | f2b2812dc1 | 7d9d3fbc7b | f2b2812dc1
`Cardinal/test/cardinal.test.js` | a8648d53e2 | a8648d53e2 | a8648d53e2
`Cardinal/test/neuron-identity.test.js` |  | 13c38cd9af | 
`Cardinal/test/neuron.test.js` |  | b5fba5717f | 
`Cardinal/test/profiling.test.js` | 9a262ebc62 | a07aeb6ccf | 
`Cardinal/test/relay.test.js` |  |  | f682a2af9f
`Cardinal/test/scenes.test.js` |  | 2b67683829 | 
`Cardinal/test/skill-map.test.js` |  | e382aa000e | 
`Cardinal/test/stage.test.js` |  | 76e479853d | 
`Cardinal/util.js` | 5b11f5a90c | 5b11f5a90c | 5b11f5a90c
`Cardinal/worldgen.js` |  |  | f9f4af8211
`ClientMod/FLOOR_99.md` |  | e6d0986da1 | 
`ClientMod/HANDOFF.md` |  | 841940cf8b | 
`ClientMod/MENU_AUDIT.md` |  | c837b05b32 | 
`ClientMod/NEURON_SYSTEM_PANEL.md` | 9e0a1b08f5 | 9e0a1b08f5 | 9e0a1b08f5
`ClientMod/Neuron/README.md` |  |  | 75ff68dda4
`ClientMod/Neuron/build.gradle.kts` |  |  | 79424ddb09
`ClientMod/Neuron/gradle.properties` |  |  | 84ecd34339
`ClientMod/Neuron/settings.gradle.kts` |  |  | 5cdde024b0
`ClientMod/Neuron/src/main/java/dev/projectcardinal/neuron/NeuronClient.java` |  |  | 5299d0b1e9
`ClientMod/Neuron/src/main/java/dev/projectcardinal/neuron/NeuronNetwork.java` |  |  | 71bc3abc1e
`ClientMod/Neuron/src/main/java/dev/projectcardinal/neuron/StruggleInputTracker.java` |  |  | 5f2df772b4
`ClientMod/Neuron/src/main/java/dev/projectcardinal/neuron/SystemPanelState.java` |  |  | 616cee269c
`ClientMod/Neuron/src/main/resources/fabric.mod.json` |  |  | aedbf25598
`ClientMod/README.md` |  | b2f900c9df | 
`ClientMod/floor-test/.gitignore` |  | 07ebb1a51a | 
`ClientMod/floor-test/build.gradle` |  | 577847ed54 | 
`ClientMod/floor-test/fixture.cjs` |  | 55440008e5 | 
`ClientMod/floor-test/settings.gradle` |  | 85aea9c4af | 
`ClientMod/floor-test/src/main/java/check/FloorCheck.java` |  | 6a8611e9f5 | 
`ClientMod/floor-test/src/main/java/check/PackHost.java` |  | 69b0920b1c | 
`ClientMod/floor-test/src/main/java/check/VirtualPad.java` |  | 67f4fe72bc | 
`ClientMod/floor-test/src/main/resources/fabric.mod.json` |  | 6df42c3d6a | 
`ClientMod/neuron-cartridges.png` |  | 515e4ea15a | 
`ClientMod/neuron-menu.png` |  | a42952f868 | 
`ClientMod/neuron-themes.png` |  | bc2f103f0e | 
`ClientMod/proof/accessibility.png` |  | f07754ea84 | 
`ClientMod/proof/agility.png` |  | 65f147b3cf | 
`ClientMod/proof/archery.png` |  | 984a539902 | 
`ClientMod/proof/behavior.png` |  | facf031aec | 
`ClientMod/proof/cartridges.gif` |  | 69dd5ba042 | 
`ClientMod/proof/claymore.png` |  | e9456c0ab2 | 
`ClientMod/proof/controls.png` |  | 8ed6d7deb4 | 
`ClientMod/proof/empty.png` |  | ab4696aa1b | 
`ClientMod/proof/general.png` |  | bf5990f969 | 
`ClientMod/proof/health.gif` |  | 372fd193b8 | 
`ClientMod/proof/ice.png` |  | 35f4742fb1 | 
`ClientMod/proof/intro.png` |  | 4f2eb7146a | 
`ClientMod/proof/lock.png` |  | 0ac9b7505a | 
`ClientMod/proof/mastery.png` |  | 6ab0ff6a21 | 
`ClientMod/proof/orchid.png` |  | 1d29e9bf9c | 
`ClientMod/proof/party.png` |  | 032e2db127 | 
`ClientMod/proof/play.png` |  | 7b3a2d0e5c | 
`ClientMod/proof/profile.png` |  | c4fa4424b3 | 
`ClientMod/proof/red.png` |  | 8ffcb112a3 | 
`ClientMod/proof/results.txt` |  | 3ec3e07f57 | 
`ClientMod/proof/settings.png` |  | 0b36fa5e41 | 
`ClientMod/proof/skeleton.png` |  | aeba02578e | 
`ClientMod/proof/skill-trees.gif` |  | 4a5541f1bc | 
`ClientMod/proof/skin.png` |  | 63934eac8a | 
`ClientMod/proof/skull.png` |  | 2ed9f77108 | 
`ClientMod/proof/stun.png` |  | 0e16a888e2 | 
`ClientMod/proof/system.png` |  | 25116f61cc | 
`ClientMod/proof/vision.png` |  | c7754ccbcd | 
`ClientMod/protocol-spec.md` | 71d90f4c4e | aff3bdb572 | 71d90f4c4e
`DEPLOYMENT.md` |  |  | d22a18ea4f
`PLAN_AND_TODOS.md` | afecf6bfda | f11385a1b4 | 8ba85feff5
`README.md` | cfc82bb054 | eb893304ea | 18595e03a7
`SAODungeonServer/README.md` | e0d66126b4 | cc0f3d2e4a | e0d66126b4
`SAODungeonServer/SCENES.md` |  | 3e308b76ba | 
`SAODungeonServer/bridge/DungeonScenes.java` |  | 1053a711b8 | 
`SAODungeonServer/example-scene/Resources/items/xyz.json` |  | 21c5c1301f | 
`SAODungeonServer/example-scene/Resources/models/item/xyz.json` |  | 74bc9e0180 | 
`SAODungeonServer/example-scene/Resources/sounds.json` |  | 142743a3b9 | 
`SAODungeonServer/example-scene/Shaders/post_effect/dusk.json` |  | 9019203fb5 | 
`SAODungeonServer/example-scene/Shaders/post_effect/ice.json` |  | 83d9f8dfff | 
`SAODungeonServer/example-scene/Shaders/post_effect/red.json` |  | 5878d991e9 | 
`SAODungeonServer/example-scene/floor_99.json` |  | 1d92bfbe51 | 
`SAODungeonServer/example-scene/stage.json` |  | 4fa0c837dc | 
`SAODungeonServer/paper/.gitignore` |  | 8c14e5ce2a | 
`SAODungeonServer/paper/build.gradle` |  | 803b9c118b | 
`SAODungeonServer/paper/settings.gradle` |  | 352dd051ba | 
`SAODungeonServer/paper/src/main/java/org/projectcardinal/bridge/CardinalBridge.java` |  | 14bf172054 | 
`SAODungeonServer/paper/src/main/java/org/projectcardinal/bridge/CardinalHttp.java` |  | 5e5cb3e9a0 | 
`SAODungeonServer/paper/src/main/java/org/projectcardinal/bridge/ModFrames.java` |  | 6a38495348 | 
`SAODungeonServer/paper/src/main/java/org/projectcardinal/bridge/ProxySwitch.java` |  | d7705d89d9 | 
`SAODungeonServer/paper/src/main/resources/config.yml` |  | 380312f096 | 
`SAODungeonServer/paper/src/main/resources/plugin.yml` |  | 0b15a17727 | 
`SAODungeonServer/paper/src/test/java/org/projectcardinal/bridge/BridgeTest.java` |  | 95e070ecf0 | 
`SAODungeonServer/paper/src/test/node/brain.cjs` |  | 0e684f13a6 | 
`SAODungeonServer/velocity.toml.example` | 68fcbd97a2 | 04d13a8faf | 68fcbd97a2
`SAOMainServer/PaperBridge/README.md` |  |  | 3d49ca2cfc
`SAOMainServer/PaperBridge/build.gradle.kts` |  |  | 1141f2e240
`SAOMainServer/PaperBridge/gradle.properties` |  |  | 49680c4751
`SAOMainServer/PaperBridge/settings.gradle.kts` |  |  | f4fc75e1c9
`SAOMainServer/PaperBridge/src/main/java/dev/projectcardinal/bridge/AnchorStampService.java` |  |  | ba57665072
`SAOMainServer/PaperBridge/src/main/java/dev/projectcardinal/bridge/CardinalHttpClient.java` |  |  | 1aed6c3929
`SAOMainServer/PaperBridge/src/main/java/dev/projectcardinal/bridge/NeuronRelayListener.java` |  |  | 79cf1d9886
`SAOMainServer/PaperBridge/src/main/java/dev/projectcardinal/bridge/PaperBridgePlugin.java` |  |  | 9a68cc9a8e
`SAOMainServer/PaperBridge/src/main/java/dev/projectcardinal/bridge/StruggleRateLimiter.java` |  |  | 6dd0c456bb
`SAOMainServer/PaperBridge/src/main/resources/config.yml` |  |  | 3447da5aa0
`SAOMainServer/PaperBridge/src/main/resources/plugin.yml` |  |  | f641467670
`SAOMainServer/README.md` | 0ecc36479f | 79de120359 | 0ecc36479f
`SAOMainServer/anchors-all-100-floors.json` | 55468e52b0 | 55468e52b0 | 55468e52b0
`SAOMainServer/anchors.json` | 8c93eb41de | 8c93eb41de | 8c93eb41de
`createHash.js` |  |  | 1f683c8c94
`egC.js` | d460823684 | d460823684 | f05afbf376
`index.js` | 1e60b14b08 | 2be5daff4c | 29147b0eda
`instructions_for_team.md` | eadb3c9fa6 | 4ded12dfa3 | 
`jsconfig.json` | 948771087e | 948771087e | 948771087e
`lat.js` |  |  | c5230f4bb2
`package-lock.json` | c4a3fd1857 | c4a3fd1857 | e0202197f6
`package.json` | cc57b39d42 | cc57b39d42 | c4ec0f0d8f
`references/community_floor_research.md` | 035ed293ed | 035ed293ed | 035ed293ed
`references/cross_world_systems.md` | f13225c15f | f13225c15f | f13225c15f
`references/floor_biomes.json` | a3be0b832e | a3be0b832e | a3be0b832e
`references/floor_biomes.md` | 6ffc6de23b | 6ffc6de23b | 6ffc6de23b
`references/original_bosses.md` | 80acc4ca68 | 80acc4ca68 | 80acc4ca68
`references/original_cross_world_utility_skills.md` | c5dc457631 | c5dc457631 | c5dc457631
`references/original_mobs.md` | 55ee088128 | 55ee088128 | 55ee088128
`references/original_noncombat_items.md` | 8c42d2b631 | 8c42d2b631 | 8c42d2b631
`references/original_stats.md` | 1d6cff4728 | 1d6cff4728 | 1d6cff4728
`references/original_utility_skills.md` | 2e14fd4cdb | 2e14fd4cdb | 2e14fd4cdb
`references/sources.csv` | 3dc769c626 | 3dc769c626 | 3dc769c626
`references/visual_sources.md` | 5b944e11e7 | 5b944e11e7 | 5b944e11e7
`references/wiki_items.md` | d47aa43657 | d47aa43657 | d47aa43657
`references/wiki_levels.md` | d8a0c7fae3 | d8a0c7fae3 | d8a0c7fae3
`references/wiki_skills.md` | c67b35db48 | c67b35db48 | c67b35db48
`scripts/apply-floor-names.js` | 88eb9d0e75 | 88eb9d0e75 | 88eb9d0e75
`scripts/backup-db.js` | f173eecabc | f173eecabc | f173eecabc
`scripts/gen-secret.js` | 5f2223249b | 5f2223249b | 5f2223249b
`scripts/neuron-key.js` |  | 5a847fdf61 | 
`scripts/neuron-scene.js` |  | 3c41402b50 | 
`scripts/validate-anchors.js` | 65ab54aba5 | 65ab54aba5 | 65ab54aba5
`setup.sh` | 2259f6a211 | 2259f6a211 | 2259f6a211

## Separate Neuron b62cc50d86689c7918676f889ad2d21e98c61a40

- .gitattributes 10d6607008
- .gitignore b4e2d6687e
- README.md b1084a8198
- build.gradle 7119008e0d
- gradle/wrapper/gradle-wrapper.jar 6183447794
- gradle/wrapper/gradle-wrapper.properties b07c62c32d
- gradlew a5a5c199ba
- gradlew.bat 59328c7a17
- settings.gradle 311dec290b
- src/main/java/org/projectcardinal/neuron/mixin/AtmosphereMixin.java d17b1b3188
- src/main/java/org/projectcardinal/neuron/mixin/CameraMixin.java 22ad88f1b4
- src/main/java/org/projectcardinal/neuron/mixin/ConfigurationMixin.java 4ba24f1a98
- src/main/java/org/projectcardinal/neuron/mixin/ConnectMixin.java 3704fd6881
- src/main/java/org/projectcardinal/neuron/mixin/CycleStyleMixin.java 4401137721
- src/main/java/org/projectcardinal/neuron/mixin/FogMixin.java 8ca7c0b4cf
- src/main/java/org/projectcardinal/neuron/mixin/LoadingMixin.java c038bf9f7d
- src/main/java/org/projectcardinal/neuron/mixin/MenuMixin.java aa9c3a83d0
- src/main/java/org/projectcardinal/neuron/mixin/OptionSliderMixin.java 9743825e84
- src/main/java/org/projectcardinal/neuron/mixin/OptionsParent.java 94e865e8f2
- src/main/java/org/projectcardinal/neuron/mixin/PackMixin.java ed75cd35f7
- src/main/java/org/projectcardinal/neuron/mixin/PreviewMixin.java 620a412d9d
- src/main/java/org/projectcardinal/neuron/mixin/QuickPlayMixin.java 955b05d5fe
- src/main/java/org/projectcardinal/neuron/mixin/ServerAccess.java ddb7de3d18
- src/main/java/org/projectcardinal/neuron/mixin/SkyMixin.java 18255c8cb6
- src/main/java/org/projectcardinal/neuron/mixin/SodiumMenuMixin.java d9cf5ad0b1
- src/main/java/org/projectcardinal/neuron/mixin/WeatherMixin.java 155b2dac7a
- src/main/kotlin/org/projectcardinal/neuron/AccessibilityPanel.kt cc02d9998e
- src/main/kotlin/org/projectcardinal/neuron/Atmosphere.kt b0cf3ebb28
- src/main/kotlin/org/projectcardinal/neuron/Cartridge.kt 47ec25cb1c
- src/main/kotlin/org/projectcardinal/neuron/ConnectionState.kt 64bd112a0b
- src/main/kotlin/org/projectcardinal/neuron/ControlsPanel.kt b75d4eaa09
- src/main/kotlin/org/projectcardinal/neuron/DeckScreen.kt c8dffed042
- src/main/kotlin/org/projectcardinal/neuron/Directory.kt 7593eecdc5
- src/main/kotlin/org/projectcardinal/neuron/DualSense.kt 1df5e34ce8
- src/main/kotlin/org/projectcardinal/neuron/DungeonScene.kt a11961386b
- src/main/kotlin/org/projectcardinal/neuron/Gateway.kt 15d41e976b
- src/main/kotlin/org/projectcardinal/neuron/General.kt 37d0cf63ef
- src/main/kotlin/org/projectcardinal/neuron/HudEditor.kt 0d37f9aba4
- src/main/kotlin/org/projectcardinal/neuron/InputMath.kt 871588743c
- src/main/kotlin/org/projectcardinal/neuron/InputPanel.kt ee8b33aa5d
- src/main/kotlin/org/projectcardinal/neuron/Link.kt f161255651
- src/main/kotlin/org/projectcardinal/neuron/LinkFlight.kt 31533ea0bc
- src/main/kotlin/org/projectcardinal/neuron/LinkScreen.kt fa84cf2b2a
- src/main/kotlin/org/projectcardinal/neuron/Mastery.kt 18c674fab8
- src/main/kotlin/org/projectcardinal/neuron/ModReport.kt e0d9c44dcb
- src/main/kotlin/org/projectcardinal/neuron/NetworkStatus.kt c2e381ad1b
- src/main/kotlin/org/projectcardinal/neuron/Neuron.kt 4ef6bdcf78
- src/main/kotlin/org/projectcardinal/neuron/PanelSlider.kt b9e4de85af
- src/main/kotlin/org/projectcardinal/neuron/Play.kt 907fdf75af
- src/main/kotlin/org/projectcardinal/neuron/PlayOptions.kt 9cc7649b31
- src/main/kotlin/org/projectcardinal/neuron/PlayerRig.kt bafcb29264
- src/main/kotlin/org/projectcardinal/neuron/PreviewModel.kt e562a1c4d0
- src/main/kotlin/org/projectcardinal/neuron/PreviewMotion.kt c256a9d389
- src/main/kotlin/org/projectcardinal/neuron/Projections.kt 1be62cbe1b
- src/main/kotlin/org/projectcardinal/neuron/RigScreen.kt 2ccb0698c0
- src/main/kotlin/org/projectcardinal/neuron/Scene.kt 944b9b5d20
- src/main/kotlin/org/projectcardinal/neuron/SceneFade.kt f0e788e91c
- src/main/kotlin/org/projectcardinal/neuron/ScenePlayer.kt 588455415f
- src/main/kotlin/org/projectcardinal/neuron/SceneStream.kt c5c40a0290
- src/main/kotlin/org/projectcardinal/neuron/ServerEditor.kt 4fbde1d859
- src/main/kotlin/org/projectcardinal/neuron/ServersScreen.kt 33169fbb34
- src/main/kotlin/org/projectcardinal/neuron/SettingsScreen.kt 4d4735387e
- src/main/kotlin/org/projectcardinal/neuron/SkillMap.kt 7b693faca4
- src/main/kotlin/org/projectcardinal/neuron/SkillProjection.kt 7718178e6c
- src/main/kotlin/org/projectcardinal/neuron/SkinPanel.kt 5acf3b3a5b
- src/main/kotlin/org/projectcardinal/neuron/SkinRotation.kt 3131d23a7f
- src/main/kotlin/org/projectcardinal/neuron/Soundscape.kt 24a9738c80
- src/main/kotlin/org/projectcardinal/neuron/Stage.kt f1b85c3857
- src/main/kotlin/org/projectcardinal/neuron/StageData.kt c02264b099
- src/main/kotlin/org/projectcardinal/neuron/StatusOverlay.kt 03c3d63049
- src/main/kotlin/org/projectcardinal/neuron/SystemPanel.kt bb32a8257b
- src/main/kotlin/org/projectcardinal/neuron/TargetLock.kt 7e70047578
- src/main/kotlin/org/projectcardinal/neuron/Theme.kt d1502710ef
- src/main/kotlin/org/projectcardinal/neuron/ThemeArt.kt 8233b19d56
- src/main/kotlin/org/projectcardinal/neuron/ThemePreference.kt 0918925e71
- src/main/kotlin/org/projectcardinal/neuron/ThemeScreen.kt ce27c78355
- src/main/kotlin/org/projectcardinal/neuron/VideoPanel.kt f8f6555ee9
- src/main/kotlin/org/projectcardinal/neuron/VitalState.kt ed475af2ca
- src/main/resources/assets/neuron/lang/en_us.json 79c332401f
- src/main/resources/assets/neuron/textures/gui/beam.png 0b44a40071
- src/main/resources/assets/neuron/textures/gui/halo.png 731d00c7e5
- src/main/resources/assets/neuron/textures/gui/monochrome.png d80af1de32
- src/main/resources/assets/neuron/textures/gui/neon_green.png 96096ed575
- src/main/resources/assets/neuron/textures/gui/neuron.png 0ee73eb3fb
- src/main/resources/assets/neuron/textures/gui/orbit.png 6e87604448
- src/main/resources/assets/neuron/textures/gui/orchid.png 0aee689cf3
- src/main/resources/assets/neuron/textures/gui/sunset.png a9f0415cec
- src/main/resources/fabric.mod.json 8622087e58
- src/main/resources/neuron.mixins.json 9851f957bb
- src/test/java/org/projectcardinal/neuron/BundledModsTest.java 04bad5259f
- src/test/java/org/projectcardinal/neuron/DirectoryTest.java 98da01d84c
- src/test/java/org/projectcardinal/neuron/LinkTest.java ff31f67dfb
- src/test/java/org/projectcardinal/neuron/MenuCoverageTest.java 50b0a1c5fb
- src/test/java/org/projectcardinal/neuron/PreviewTest.java ec2419e920
- src/test/java/org/projectcardinal/neuron/SceneStreamTest.java 6a194fbc36
- src/test/java/org/projectcardinal/neuron/SkinRotationTest.java ec83bf5648
- src/test/java/org/projectcardinal/neuron/ThemePreferenceTest.java 04b764d56d
- src/test/kotlin/org/projectcardinal/neuron/KotlinPackagingTest.kt 9809615c36
- src/test/kotlin/org/projectcardinal/neuron/PlayTest.kt 950d968a01
- src/test/kotlin/org/projectcardinal/neuron/SkillProjectionTest.kt f12a5b4813
- tools/landscape.mjs e38d81393d

## A interfaces and maintenance markers

- **Cardinal/PROFILING.md** 3 not implemented, 118 not implemented
- **Cardinal/app.js** 13 require('node:crypto, 14 require('express, 23 require('./game, 24 require('./player, 25 require('./server, 26 require('./anchors, 27 require('./skills, 28 require('./auth, 29 require('./util, 217 app.get('/health, 234 app.post('/internal/telemetry/events, 244 app.get('/internal/profiling/snapshots, 254 app.get('/internal/profiling/snapshots/:snapshotId, 260 app.get('/internal/profiling/events, 272 app.get('/internal/profiling/threat-profile, 294 app.get('/internal/profiling/struggle, 295 app.get('/internal/profiling/series/:dimension/:id, 296 app.post('/internal/profiling/hurdles, 297 app.get('/internal/profiling/hurdles, 298 app.post('/internal/profiling/proposals, 299 app.post('/internal/profiling/proposals/:proposalId/approve, 300 app.post('/internal/profiling/proposals/:proposalId/apply, 301 app.post('/internal/profiling/adaptive-balancing/kill-switch, 302 app.post('/internal/profiling/floor100/seal, 303 app.get('/internal/profiling/floor100/seal, 305 app.post('/internal/mobs/definitions, 313 app.get('/internal/mobs/definitions/:mobId, 319 app.post('/internal/mobs/skills, 327 app.get('/internal/mobs/skills, 342 app.post('/internal/backup, 354 app.get('/items, 358 app.post('/items, 378 app.delete('/items/:id, 395 app.post('/items/cleanup, 413 app.get('/players, 417 app.post('/players, 434 app.get('/players/:uuid, 442 app.patch('/players/:uuid, 485 app.post('/players/:uuid/join, 501 app.post('/players/:uuid/quit, 512 app.delete('/players/:uuid, 527 app.get('/players/:uuid/audit, 537 app.post('/players/:uuid/inventory/grant, 557 app.post('/players/:uuid/inventory/remove, 579 app.post('/players/:uuid/status/paralysis-struggle, 590 app.post('/players/:uuid/combat/reaction, 602 app.get('/skills/tree, 606 app.get('/skills/dual-blades-holder, 611 app.get('/server/vars, 615 app.put('/server/vars/:key, 632 app.delete('/server/vars/:key, 644 app.post('/internal/transfer-token, 669 app.post('/internal/consume-transfer-token, 714 app.post('/bosses/clear, 728 app.get('/bosses/clears, 738 app.post('/internal/dungeon/complete
- **Cardinal/auth.js** 16 require('node:crypto
- **Cardinal/client.js** 8 require('./Cardinal/client, 15 require('./auth, 27 process.env.CARDINAL_URL, 28 process.env.CARDINAL_SHARED_SECRET
- **Cardinal/db.js** 17 require('node:fs, 18 require('node:path, 19 require('node:sqlite, 20 require('./profiling, 21 require('./profiling-advanced, 23 process.env.CARDINAL_DB_PATH, 39 CREATE TABLE IF NOT EXISTS items, 50 CREATE TABLE IF NOT EXISTS players, 64 CREATE TABLE IF NOT EXISTS inventory, 73 CREATE TABLE IF NOT EXISTS player_skills, 82 CREATE TABLE IF NOT EXISTS server_variables, 88 CREATE TABLE IF NOT EXISTS transfer_tokens, 107 CREATE TABLE IF NOT EXISTS audit_log, 117 CREATE TABLE IF NOT EXISTS boss_clears, 128 CREATE TABLE IF NOT EXISTS reward_claims
- **Cardinal/game.js** 187 TODO, 190 placeholder
- **Cardinal/intro.js** 9 require('node:crypto, 10 require('./util
- **Cardinal/player.js** 7 TODO, 11 TODO, 14 require('./game, 15 require('./server, 20 require('./skills, 22 process.env.CARDINAL_MAX_INVENTORY_SLOTS
- **Cardinal/plugin-checks.js** 10 TODO, 18 TODO, 26 TODO
- **Cardinal/profiling-advanced.js** 2 require('node:crypto, 12 process.env.CARDINAL_PROFILING_APPROVAL_SECRET, 14 CREATE TABLE IF NOT EXISTS hurdle_registry, 15 CREATE TABLE IF NOT EXISTS profiling_audit, 16 CREATE TABLE IF NOT EXISTS adjustment_proposals, 17 CREATE TABLE IF NOT EXISTS profiling_settings, 18 CREATE TABLE IF NOT EXISTS floor100_skill_seals
- **Cardinal/profiling.js** 11 require('node:crypto, 91 CREATE TABLE IF NOT EXISTS telemetry_events, 112 CREATE TABLE IF NOT EXISTS mob_definitions, 120 CREATE TABLE IF NOT EXISTS mob_skill_definitions, 131 CREATE TABLE IF NOT EXISTS profiling_snapshots, 141 CREATE TABLE IF NOT EXISTS floor_sessions, 143 CREATE TABLE IF NOT EXISTS profiling_meta
- **Cardinal/server.js** 9 process.env.CARDINAL_MAX_PLAYERS
- **Cardinal/skills.js** 8 TODO, 10 TODO, 14 TODO
- **Cardinal/test/cardinal.core.test.js** 3 require('node:test, 4 require('node:assert/strict, 5 require('node:fs, 6 require('node:os, 7 require('node:path, 8 require('node:sqlite, 10 require('../game, 11 require('../player, 12 require('../server, 13 require('../db, 14 require('../util, 15 require('../auth, 16 require('../skills, 21 test, 30 test, 39 test, 54 test, 63 test, 73 test, 82 test, 93 test, 106 test, 117 test, 143 test, 159 test, 180 test, 203 no-op, 210 test
- **Cardinal/test/cardinal.http.test.js** 3 require('node:test, 4 require('node:assert/strict, 5 require('node:fs, 6 require('node:os, 7 require('node:path, 9 require('../db, 10 require('../app, 11 require('../client, 12 require('../auth, 13 require('../game, 47 test, 65 test, 74 test, 87 test, 110 test, 139 test, 155 test, 207 test, 223 test, 235 test, 251 test
- **Cardinal/test/cardinal.test.js** 3 require('node:test, 4 require('node:assert/strict, 5 require('../game, 6 require('../player, 7 require('../server, 8 require('../skills, 10 test, 20 test, 33 test, 38 test, 39 require('../db, 67 test, 82 test, 83 require('node:fs, 84 require('node:os, 85 require('node:path, 86 require('../db
- **Cardinal/test/profiling.test.js** 3 require('node:test, 4 require('node:assert/strict, 5 require('node:fs, 6 require('node:os, 7 require('node:path, 8 require('node:sqlite, 9 require('../profiling, 10 require('../profiling-advanced, 23 test, 37 test, 48 test, 72 test, 94 test, 103 placeholder, 111 test, 125 test, 138 test, 157 test, 172 test, 181 test, 202 test, 215 test, 234 test, 260 test, 270 test, 271 require('../plugin-checks
- **Cardinal/util.js** 43 process.env.DEV
- **ClientMod/NEURON_SYSTEM_PANEL.md** 1 TODO, 3 TODO, 60 TODO, 180 projectcardinal:system_panel_open, 181 projectcardinal:system_panel_update, 182 projectcardinal:system_panel_close, 183 projectcardinal:system_action_result, 187 projectcardinal:system_panel_request, 188 projectcardinal:system_action_request, 217 TODO
- **ClientMod/protocol-spec.md** 10 projectcardinal:status, 12 projectcardinal:struggle, 23 projectcardinal:system_panel_open, 24 projectcardinal:system_panel_update, 25 projectcardinal:system_panel_close, 26 projectcardinal:system_action_result, 30 projectcardinal:system_action_request, 31 projectcardinal:system_panel_request
- **PLAN_AND_TODOS.md** 1 TODOs
- **egC.js** 18 require('./Cardinal/client, 19 require('./Cardinal/game, 20 require('./Cardinal/player, 23 process.env.CARDINAL_SHARED_SECRET
- **index.js** 14 require('./Cardinal/db, 15 require('./Cardinal/app, 16 require('./Cardinal/intro, 17 require('./Cardinal/util, 18 require('node:child_process, 20 process.env.CARDINAL_HOST, 21 process.env.CARDINAL_PORT, 22 process.env.CARDINAL_SHARED_SECRET, 23 process.env.CARDINAL_AUTOSAVE_SEC, 24 process.env.CARDINAL_BACKUP_INTERVAL_HOURS, 25 process.env.CARDINAL_BACKUP_KEEP, 27 process.env.DEV, 27 process.env.DEVENV, 35 process.env.CARDINAL_DEBUG_AUTH, 36 process.env.DUAL_BLADES_MIN_SAMPLES, 38 process.env.CARDINAL_MAX_DUNGEON_COL, 47 process.env.CARDINAL_INTRO
- **instructions_for_team.md** 20 not implemented, 39 TODOs, 760 not yet
- jsconfig.json has non-strict JSON
- **references/floor_biomes.json** 177 placeholder, 1627 placeholder
- **references/floor_biomes.md** 23 placeholder, 73 placeholder, 129 placeholder
- **scripts/apply-floor-names.js** 10 require('node:fs, 11 require('node:path, 72 placeholder
- **scripts/backup-db.js** 13 require('node:path, 14 require('../Cardinal/db, 16 process.env.CARDINAL_BACKUP_KEEP, 17 process.env.CARDINAL_BACKUP_DIR
- **scripts/gen-secret.js** 5 require('node:crypto
- **scripts/validate-anchors.js** 13 require('node:fs, 14 require('node:path, 15 require('../Cardinal/anchors, 18 process.env.ANCHOR_MARGIN, 68 placeholder
- **setup.sh** 14 require('crypto

## B interfaces and maintenance markers

- **Cardinal/PROFILING.md** 3 not implemented, 118 not implemented
- **Cardinal/app.js** 13 require('node:crypto, 14 require('express, 23 require('./game, 24 require('./player, 25 require('./server, 26 require('./anchors, 27 require('./general, 28 require('./skills, 29 require('./auth, 30 require('./neuron, 31 require('./stage, 32 require('./scenes, 33 require('./neuron-identity, 34 require('./util, 71 process.env.NEURON_BLOCKED_MODS, 232 app.get('/health, 249 app.post('/internal/telemetry/events, 259 app.get('/internal/profiling/snapshots, 269 app.get('/internal/profiling/snapshots/:snapshotId, 275 app.get('/internal/profiling/events, 287 app.get('/internal/profiling/threat-profile, 309 app.get('/internal/profiling/struggle, 310 app.get('/internal/profiling/series/:dimension/:id, 311 app.post('/internal/profiling/hurdles, 312 app.get('/internal/profiling/hurdles, 313 app.post('/internal/profiling/proposals, 314 app.post('/internal/profiling/proposals/:proposalId/approve, 315 app.post('/internal/profiling/proposals/:proposalId/apply, 316 app.post('/internal/profiling/adaptive-balancing/kill-switch, 317 app.post('/internal/profiling/floor100/seal, 318 app.get('/internal/profiling/floor100/seal, 320 app.post('/internal/mobs/definitions, 328 app.get('/internal/mobs/definitions/:mobId, 334 app.post('/internal/mobs/skills, 342 app.get('/internal/mobs/skills, 357 app.post('/internal/backup, 369 app.get('/items, 373 app.post('/items, 393 app.delete('/items/:id, 410 app.post('/items/cleanup, 428 app.get('/players, 432 app.post('/players, 449 app.get('/players/:uuid, 457 app.patch('/players/:uuid, 500 app.post('/players/:uuid/join, 520 app.get('/internal/neuron/identity, 529 app.post('/internal/neuron/admit, 561 app.post('/internal/neuron/, 589 app.post('/internal/neuron/link, 602 projectcardinal:link/v2/26, 602 projectcardinal:link/v1/26, 616 app.post('/internal/neuron/mods, 638 app.post('/internal/neuron/scenes/register, 649 app.post('/internal/neuron/scene, 668 app.post('/internal/neuron/, 718 projectcardinal:mastery, 733 app.post('/players/:uuid/quit, 747 app.delete('/players/:uuid, 766 app.get('/players/:uuid/audit, 776 app.post('/players/:uuid/inventory/grant, 796 app.post('/players/:uuid/inventory/remove, 818 app.post('/players/:uuid/status/paralysis-struggle, 829 app.post('/players/:uuid/combat/reaction, 841 app.get('/skills/tree, 845 app.get('/skills/dual-blades-holder, 850 app.get('/server/vars, 854 app.put('/server/vars/:key, 871 app.delete('/server/vars/:key, 883 app.post('/internal/transfer-token, 909 app.post('/internal/consume-transfer-token, 957 app.post('/bosses/clear, 971 app.get('/bosses/clears, 981 app.post('/internal/dungeon/complete
- **Cardinal/auth.js** 16 require('node:crypto
- **Cardinal/client.js** 8 require('./Cardinal/client, 15 require('./auth, 16 require('./scenes, 28 process.env.CARDINAL_URL, 29 process.env.CARDINAL_SHARED_SECRET
- **Cardinal/db.js** 19 require('node:fs, 20 require('node:path, 21 require('node:sqlite, 22 require('./profiling, 23 require('./profiling-advanced, 25 process.env.CARDINAL_DB_PATH, 41 CREATE TABLE IF NOT EXISTS items, 52 CREATE TABLE IF NOT EXISTS players, 66 CREATE TABLE IF NOT EXISTS inventory, 75 CREATE TABLE IF NOT EXISTS player_skills, 84 CREATE TABLE IF NOT EXISTS server_variables, 90 CREATE TABLE IF NOT EXISTS transfer_tokens, 109 CREATE TABLE IF NOT EXISTS audit_log, 119 CREATE TABLE IF NOT EXISTS boss_clears, 130 CREATE TABLE IF NOT EXISTS reward_claims, 149 CREATE TABLE IF NOT EXISTS neuron_scenes
- **Cardinal/game.js** 187 TODO, 190 placeholder
- **Cardinal/intro.js** 9 require('node:crypto, 10 require('./util
- **Cardinal/neuron-identity.js** 3 require('node:crypto, 4 require('node:fs, 5 require('node:path
- **Cardinal/player.js** 7 TODO, 11 TODO, 14 require('./game, 15 require('./server, 20 require('./skills, 22 process.env.CARDINAL_MAX_INVENTORY_SLOTS
- **Cardinal/plugin-checks.js** 10 TODO, 18 TODO, 26 TODO
- **Cardinal/profiling-advanced.js** 2 require('node:crypto, 12 process.env.CARDINAL_PROFILING_APPROVAL_SECRET, 14 CREATE TABLE IF NOT EXISTS hurdle_registry, 15 CREATE TABLE IF NOT EXISTS profiling_audit, 16 CREATE TABLE IF NOT EXISTS adjustment_proposals, 17 CREATE TABLE IF NOT EXISTS profiling_settings, 18 CREATE TABLE IF NOT EXISTS floor100_skill_seals
- **Cardinal/profiling.js** 11 require('node:crypto, 91 CREATE TABLE IF NOT EXISTS telemetry_events, 112 CREATE TABLE IF NOT EXISTS mob_definitions, 120 CREATE TABLE IF NOT EXISTS mob_skill_definitions, 131 CREATE TABLE IF NOT EXISTS profiling_snapshots, 141 CREATE TABLE IF NOT EXISTS floor_sessions, 143 CREATE TABLE IF NOT EXISTS profiling_meta
- **Cardinal/scenes.js** 4 projectcardinal:scene_v2
- **Cardinal/server.js** 9 process.env.CARDINAL_MAX_PLAYERS
- **Cardinal/stage.js** 82 projectcardinal:stage, 122 projectcardinal:vitals
- **Cardinal/test/cardinal.core.test.js** 3 require('node:test, 4 require('node:assert/strict, 5 require('node:fs, 6 require('node:os, 7 require('node:path, 8 require('node:sqlite, 10 require('../game, 11 require('../player, 12 require('../server, 13 require('../db, 14 require('../util, 15 require('../auth, 16 require('../skills, 21 test, 30 test, 39 test, 54 test, 63 test, 73 test, 82 test, 93 test, 106 test, 117 test, 143 test, 159 test, 180 test, 203 no-op, 210 test
- **Cardinal/test/cardinal.http.test.js** 3 require('node:test, 4 require('node:assert/strict, 5 require('node:fs, 6 require('node:os, 7 require('node:path, 8 require('node:crypto, 10 require('../db, 11 require('../app, 12 require('../client, 13 require('../auth, 14 require('../game, 48 test, 66 test, 89 projectcardinal:link/v1/26, 101 test, 124 projectcardinal:link/v2/26, 134 test, 181 test, 186 require('../../SAODungeonServer/example-scene/floor_99.json, 201 projectcardinal:scene_v2, 235 test, 249 test, 258 test, 271 test, 294 test, 323 test, 339 test, 391 test, 407 test, 419 test, 435 test
- **Cardinal/test/cardinal.test.js** 3 require('node:test, 4 require('node:assert/strict, 5 require('../game, 6 require('../player, 7 require('../server, 8 require('../skills, 10 test, 20 test, 33 test, 38 test, 39 require('../db, 67 test, 82 test, 83 require('node:fs, 84 require('node:os, 85 require('node:path, 86 require('../db
- **Cardinal/test/neuron-identity.test.js** 3 require('node:test, 4 require('node:assert/strict, 5 require('node:fs, 6 require('node:path, 7 require('node:os, 8 require('../neuron-identity, 16 test, 30 test
- **Cardinal/test/neuron.test.js** 3 require('node:test, 4 require('node:assert/strict, 5 require('../neuron, 16 test, 29 test, 42 projectcardinal:floor_99, 45 test, 62 test
- **Cardinal/test/profiling.test.js** 3 require('node:test, 4 require('node:assert/strict, 5 require('node:fs, 6 require('node:os, 7 require('node:path, 8 require('node:sqlite, 9 require('../profiling, 10 require('../profiling-advanced, 23 test, 37 test, 48 test, 72 test, 94 test, 103 placeholder, 111 test, 125 test, 138 test, 157 test, 172 test, 181 test, 202 test, 215 test, 234 test, 260 test, 270 test, 271 require('../plugin-checks
- **Cardinal/test/scenes.test.js** 3 require('node:test, 4 require('node:assert/strict, 5 require('../scenes, 6 require('../../SAODungeonServer/example-scene/floor_99.json, 12 test, 27 test, 43 test
- **Cardinal/test/skill-map.test.js** 2 require('node:test, 3 require('node:assert/strict, 4 require('node:crypto, 5 require('../db, 6 require('../app, 7 require('../client, 8 require('../skills, 9 require('../general, 11 test, 36 test, 62 test, 78 test
- **Cardinal/test/stage.test.js** 2 require('node:test, 3 require('node:assert/strict, 4 require('node:crypto, 5 require('../db, 6 require('../app, 7 require('../client, 8 require('../stage, 9 require('../../SAODungeonServer/example-scene/stage.json, 11 test, 32 test, 33 require('../skills, 49 test, 95 projectcardinal:vitals, 109 projectcardinal:stage, 123 require('../skills
- **Cardinal/util.js** 43 process.env.DEV
- **ClientMod/HANDOFF.md** 36 projectcardinal:weapon, 87 projectcardinal:link, 101 projectcardinal:mods, 114 require('./Cardinal/neuron, 147 projectcardinal:scene, 164 projectcardinal:floor_99
- **ClientMod/NEURON_SYSTEM_PANEL.md** 1 TODO, 3 TODO, 60 TODO, 180 projectcardinal:system_panel_open, 181 projectcardinal:system_panel_update, 182 projectcardinal:system_panel_close, 183 projectcardinal:system_action_result, 187 projectcardinal:system_panel_request, 188 projectcardinal:system_action_request, 217 TODO
- **ClientMod/floor-test/fixture.cjs** 2 require('../../Cardinal/db, 3 require('../../Cardinal/app, 4 require('../../Cardinal/client, 5 require('../../Cardinal/neuron, 6 require('../../SAODungeonServer/example-scene/floor_99.json, 7 require('node:crypto, 19 require('node:readline, 39 require('../../SAODungeonServer/example-scene/stage.json
- **ClientMod/protocol-spec.md** 17 projectcardinal:link, 32 projectcardinal:link/v2/26, 42 projectcardinal:mods, 56 projectcardinal:scene, 71 projectcardinal:scene_v2, 109 projectcardinal:stage, 130 projectcardinal:action, 146 projectcardinal:mastery, 171 projectcardinal:action, 181 projectcardinal:vitals, 204 projectcardinal:status, 206 projectcardinal:struggle, 217 projectcardinal:system_panel_open, 218 projectcardinal:system_panel_update, 219 projectcardinal:system_panel_close, 220 projectcardinal:system_action_result, 224 projectcardinal:system_action_request, 225 projectcardinal:system_panel_request
- **PLAN_AND_TODOS.md** 1 TODOs
- **SAODungeonServer/SCENES.md** 56 projectcardinal:scene_v2
- **SAODungeonServer/bridge/DungeonScenes.java** 19 projectcardinal:scene_v2
- **SAODungeonServer/example-scene/Resources/items/xyz.json** 2 projectcardinal:item/xyz
- **SAODungeonServer/paper/src/main/java/org/projectcardinal/bridge/CardinalBridge.java** 31 projectcardinal:link, 31 projectcardinal:mods, 32 projectcardinal:vitals, 32 projectcardinal:mastery, 32 projectcardinal:action, 32 projectcardinal:stage, 62 System.getenv("CARDINAL_SHARED_SECRET, 284 projectcardinal:weapon
- **SAODungeonServer/paper/src/test/java/org/projectcardinal/bridge/BridgeTest.java** 16 test, 26 test, 35 test, 59 projectcardinal:mastery
- **SAODungeonServer/paper/src/test/node/brain.cjs** 1 require('../../../../../Cardinal/db, 2 require('../../../../../Cardinal/app, 3 require('node:crypto
- **egC.js** 18 require('./Cardinal/client, 19 require('./Cardinal/game, 20 require('./Cardinal/player, 23 process.env.CARDINAL_SHARED_SECRET
- **index.js** 14 require('./Cardinal/neuron-identity, 15 require('./Cardinal/db, 16 require('./Cardinal/app, 17 require('./Cardinal/intro, 18 require('./Cardinal/util, 19 require('node:child_process, 21 process.env.CARDINAL_HOST, 22 process.env.CARDINAL_PORT, 23 process.env.CARDINAL_SHARED_SECRET, 24 process.env.CARDINAL_AUTOSAVE_SEC, 25 process.env.CARDINAL_BACKUP_INTERVAL_HOURS, 26 process.env.CARDINAL_BACKUP_KEEP, 28 process.env.DEV, 28 process.env.DEVENV, 32 process.env.NEURON_KEY_FILE, 33 process.env.NEURON_ENABLED, 42 process.env.CARDINAL_DEBUG_AUTH, 43 process.env.DUAL_BLADES_MIN_SAMPLES, 45 process.env.CARDINAL_MAX_DUNGEON_COL, 54 process.env.CARDINAL_INTRO
- **instructions_for_team.md** 20 not implemented, 39 TODOs, 764 not yet
- jsconfig.json has non-strict JSON
- **references/floor_biomes.json** 177 placeholder, 1627 placeholder
- **references/floor_biomes.md** 23 placeholder, 73 placeholder, 129 placeholder
- **scripts/apply-floor-names.js** 10 require('node:fs, 11 require('node:path, 72 placeholder
- **scripts/backup-db.js** 13 require('node:path, 14 require('../Cardinal/db, 16 process.env.CARDINAL_BACKUP_KEEP, 17 process.env.CARDINAL_BACKUP_DIR
- **scripts/gen-secret.js** 5 require('node:crypto
- **scripts/neuron-key.js** 4 require('node:crypto, 5 require('node:fs, 13 require('../Cardinal/neuron-identity
- **scripts/neuron-scene.js** 3 require('node:fs, 4 require('node:path, 5 require('node:os, 6 require('node:child_process, 7 require('node:crypto, 8 require('../Cardinal/scenes, 9 require('../Cardinal/client, 75 process.env.CARDINAL_SHARED_SECRET
- **scripts/validate-anchors.js** 13 require('node:fs, 14 require('node:path, 15 require('../Cardinal/anchors, 18 process.env.ANCHOR_MARGIN, 68 placeholder
- **setup.sh** 14 require('crypto

## C interfaces and maintenance markers

- **Cardinal/app.js** 13 require('node:crypto, 14 require('express, 23 require('./game, 24 require('./player, 25 require('./server, 26 require('./anchors, 27 require('./skills, 28 require('./auth, 34 require('./systemPanel, 35 require('./worldgen, 36 require('./util, 272 app.get('/health, 287 app.post('/internal/backup, 299 app.get('/items, 303 app.post('/items, 323 app.delete('/items/:id, 340 app.post('/items/cleanup, 368 app.get('/players, 372 app.post('/players, 389 app.get('/players/:uuid, 397 app.patch('/players/:uuid, 440 app.post('/players/:uuid/join, 456 app.post('/players/:uuid/quit, 467 app.delete('/players/:uuid, 482 app.get('/players/:uuid/audit, 492 app.post('/internal/authority/grant, 520 app.post('/internal/capabilities/grant, 546 app.post('/internal/capabilities/revoke, 573 app.get('/internal/players/:uuid/system-panel, 590 app.post('/internal/players/:uuid/system-panel/action, 608 app.get('/internal/worldgen/floor/:floor/anchors, 621 app.post('/players/:uuid/equipment/equip, 640 app.post('/players/:uuid/equipment/unequip, 659 app.post('/players/:uuid/proficiency, 672 app.post('/players/:uuid/skills/unlock, 692 app.post('/players/:uuid/inventory/grant, 712 app.post('/players/:uuid/inventory/remove, 734 app.post('/players/:uuid/status/paralysis-struggle, 750 app.post('/players/:uuid/combat/reaction, 762 app.get('/skills/tree, 766 app.get('/skills/dual-blades-holder, 771 app.get('/server/vars, 775 app.put('/server/vars/:key, 792 app.delete('/server/vars/:key, 804 app.post('/internal/transfer-token, 829 app.post('/internal/consume-transfer-token, 879 app.post('/bosses/clear, 893 app.get('/bosses/clears, 903 app.post('/internal/dungeon/complete
- **Cardinal/auth.js** 17 require('node:crypto
- **Cardinal/client.js** 8 require('./Cardinal/client, 18 require('./auth, 30 process.env.CARDINAL_URL, 31 process.env.CARDINAL_SHARED_SECRET
- **Cardinal/db.js** 18 require('node:fs, 19 require('node:path, 20 require('node:sqlite, 22 process.env.CARDINAL_DB_PATH, 38 CREATE TABLE IF NOT EXISTS items, 49 CREATE TABLE IF NOT EXISTS players, 63 CREATE TABLE IF NOT EXISTS inventory, 72 CREATE TABLE IF NOT EXISTS player_skills, 81 CREATE TABLE IF NOT EXISTS server_variables, 87 CREATE TABLE IF NOT EXISTS transfer_tokens, 106 CREATE TABLE IF NOT EXISTS audit_log, 116 CREATE TABLE IF NOT EXISTS boss_clears, 127 CREATE TABLE IF NOT EXISTS reward_claims, 141 CREATE TABLE IF NOT EXISTS player_proficiency, 149 CREATE TABLE IF NOT EXISTS player_equipment, 158 CREATE TABLE IF NOT EXISTS player_capabilities, 166 CREATE TABLE IF NOT EXISTS system_panel_requests
- **Cardinal/intro.js** 9 require('node:crypto, 10 require('./util
- **Cardinal/player.js** 13 require('./game, 14 require('./server, 21 require('./skills, 23 process.env.CARDINAL_MAX_INVENTORY_SLOTS
- **Cardinal/server.js** 9 process.env.CARDINAL_MAX_PLAYERS
- **Cardinal/systemPanel.js** 16 require('./game, 17 require('./anchors, 25 projectcardinal:status, 26 projectcardinal:struggle, 27 projectcardinal:system_panel_open, 28 projectcardinal:system_panel_update, 29 projectcardinal:system_panel_close, 30 projectcardinal:system_panel_request, 31 projectcardinal:system_action_request, 32 projectcardinal:system_action_result, 511 not implemented
- **Cardinal/test/cardinal.core.test.js** 3 require('node:test, 4 require('node:assert/strict, 5 require('node:fs, 6 require('node:os, 7 require('node:path, 8 require('node:sqlite, 10 require('../game, 11 require('../player, 12 require('../server, 13 require('../db, 14 require('../util, 15 require('../auth, 16 require('../skills, 21 test, 30 test, 39 test, 53 test, 62 test, 72 test, 81 test, 92 test, 105 test, 116 test, 142 test, 158 test, 179 test, 202 no-op, 209 test
- **Cardinal/test/cardinal.http.test.js** 3 require('node:test, 4 require('node:assert/strict, 5 require('node:fs, 6 require('node:os, 7 require('node:path, 9 require('../db, 10 require('../app, 11 require('../client, 12 require('../auth, 13 require('../game, 47 test, 65 test, 74 test, 87 test, 110 test, 139 test, 155 test, 207 test, 223 test, 235 test, 251 test
- **Cardinal/test/cardinal.test.js** 3 require('node:test, 4 require('node:assert/strict, 5 require('../game, 6 require('../player, 7 require('../server, 8 require('../skills, 10 test, 20 test, 33 test, 38 test, 39 require('../db, 67 test, 82 test, 83 require('node:fs, 84 require('node:os, 85 require('node:path, 86 require('../db
- **Cardinal/test/relay.test.js** 3 require('node:test, 4 require('node:assert/strict, 5 require('node:fs, 6 require('node:os, 7 require('node:path, 9 require('../db, 10 require('../app, 11 require('../client, 12 require('../worldgen, 98 test, 111 test, 143 test, 274 test, 291 test, 332 test, 363 test
- **Cardinal/util.js** 43 process.env.DEV
- **Cardinal/worldgen.js** 12 require('node:fs, 13 require('node:path, 14 require('./anchors
- **ClientMod/NEURON_SYSTEM_PANEL.md** 1 TODO, 3 TODO, 60 TODO, 180 projectcardinal:system_panel_open, 181 projectcardinal:system_panel_update, 182 projectcardinal:system_panel_close, 183 projectcardinal:system_action_result, 187 projectcardinal:system_panel_request, 188 projectcardinal:system_action_request, 217 TODO
- **ClientMod/Neuron/README.md** 1 Scaffold
- **ClientMod/Neuron/src/main/java/dev/projectcardinal/neuron/SystemPanelState.java** 17 projectcardinal:system_action_result
- **ClientMod/protocol-spec.md** 10 projectcardinal:status, 12 projectcardinal:struggle, 23 projectcardinal:system_panel_open, 24 projectcardinal:system_panel_update, 25 projectcardinal:system_panel_close, 26 projectcardinal:system_action_result, 30 projectcardinal:system_action_request, 31 projectcardinal:system_panel_request
- **PLAN_AND_TODOS.md** 1 TODOs, 30 scaffold, 36 scaffold
- **SAOMainServer/PaperBridge/README.md** 17 scaffold
- **SAOMainServer/PaperBridge/src/main/java/dev/projectcardinal/bridge/NeuronRelayListener.java** 30 projectcardinal:status, 31 projectcardinal:struggle, 32 projectcardinal:system_panel_open, 33 projectcardinal:system_panel_update, 34 projectcardinal:system_panel_close, 35 projectcardinal:system_panel_request, 36 projectcardinal:system_action_request, 37 projectcardinal:system_action_result, 235 TODO
- **SAOMainServer/PaperBridge/src/main/java/dev/projectcardinal/bridge/PaperBridgePlugin.java** 37 System.getenv("CARDINAL_NODE_SECRET
- **createHash.js** 1 require('crypto, 3 require('crypto, 4 require('crypto
- **egC.js** 18 require('./Cardinal/client, 19 require('./Cardinal/game, 20 require('./Cardinal/player, 23 process.env.CARDINAL_SHARED_SECRET
- **index.js** 14 require('./Cardinal/db, 15 require('./Cardinal/app, 16 require('./Cardinal/intro, 17 require('./Cardinal/util, 18 require('node:child_process, 20 process.env.CARDINAL_HOST, 21 process.env.CARDINAL_PORT, 22 process.env.CARDINAL_SHARED_SECRET, 23 process.env.CARDINAL_NODE_SECRETS, 24 process.env.CARDINAL_ADMIN_APPROVAL_SECRET, 25 process.env.CARDINAL_AUTOSAVE_SEC, 26 process.env.CARDINAL_BACKUP_INTERVAL_HOURS, 27 process.env.CARDINAL_BACKUP_KEEP, 29 process.env.DEV, 29 process.env.DEVENV, 39 process.env.CARDINAL_DEBUG_AUTH, 40 process.env.DUAL_BLADES_MIN_SAMPLES, 42 process.env.CARDINAL_MAX_DUNGEON_COL, 52 process.env.CARDINAL_INTRO
- jsconfig.json has non-strict JSON
- **references/floor_biomes.json** 177 placeholder, 1627 placeholder
- **references/floor_biomes.md** 23 placeholder, 73 placeholder, 129 placeholder
- **scripts/apply-floor-names.js** 10 require('node:fs, 11 require('node:path, 72 placeholder
- **scripts/backup-db.js** 13 require('node:path, 14 require('../Cardinal/db, 16 process.env.CARDINAL_BACKUP_KEEP, 17 process.env.CARDINAL_BACKUP_DIR
- **scripts/gen-secret.js** 5 require('node:crypto
- **scripts/validate-anchors.js** 13 require('node:fs, 14 require('node:path, 15 require('../Cardinal/anchors, 18 process.env.ANCHOR_MARGIN, 68 placeholder
- **setup.sh** 14 require('crypto

## N interfaces and maintenance markers

- **src/main/kotlin/org/projectcardinal/neuron/Link.kt** 69 projectcardinal:link/v2/26
- **src/main/kotlin/org/projectcardinal/neuron/Play.kt** 43 asset("status")
- **src/main/kotlin/org/projectcardinal/neuron/ScenePlayer.kt** 33 asset("scene"), 100 asset("scene_transition")
- **src/main/kotlin/org/projectcardinal/neuron/Stage.kt** 29 asset("vitals"), 30 asset("mastery"), 38 asset("stage"), 39 asset("action")
- **src/test/java/org/projectcardinal/neuron/BundledModsTest.java** 20 test
- **src/test/java/org/projectcardinal/neuron/DirectoryTest.java** 15 test, 36 test, 54 test
- **src/test/java/org/projectcardinal/neuron/LinkTest.java** 40 projectcardinal:link/v2/26, 45 test, 72 test, 94 test, 108 test, 119 test, 132 test
- **src/test/java/org/projectcardinal/neuron/MenuCoverageTest.java** 36 test, 42 test
- **src/test/java/org/projectcardinal/neuron/PreviewTest.java** 16 test, 33 test, 44 test, 62 test
- **src/test/java/org/projectcardinal/neuron/SceneStreamTest.java** 35 test, 67 test, 104 test, 117 test, 129 test
- **src/test/java/org/projectcardinal/neuron/SkinRotationTest.java** 11 test, 18 test, 27 test, 38 test
- **src/test/java/org/projectcardinal/neuron/ThemePreferenceTest.java** 15 test, 22 test, 33 test, 42 test, 54 test
- **src/test/kotlin/org/projectcardinal/neuron/KotlinPackagingTest.kt** 12 test, 27 test
- **src/test/kotlin/org/projectcardinal/neuron/PlayTest.kt** 11 test, 18 test, 30 test, 35 test, 45 test, 50 test, 61 test, 72 test, 89 test, 101 test, 109 test, 123 test, 131 test
- **src/test/kotlin/org/projectcardinal/neuron/SkillProjectionTest.kt** 18 test, 37 test, 52 test
