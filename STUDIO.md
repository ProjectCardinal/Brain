# Development studio

This is an authoring environment for an isolated development network. It has no facility for promoting a draft or transferring a sample to production.

## Bring up a workspace

1. Use separate development worlds, player saves, plugin directory, node credentials and database. Never mount production saves on this server. Back up the existing development database before the schema 10 upgrade.
2. Configure authenticated Brain as usual through `node scripts/init-config.js`. Use your private environment file and the existing per-node secrets. Set `NODE_ENV=development`, `CARDINAL_STUDIO_ENABLED=true`, `CARDINAL_DB_PATH=./data/studio.sqlite` and `NEURON_ENABLED=true`. Leave `DEV`, `DEVENV`, shared secrets and unsigned HTTP disabled. The legacy development switch skips authentication and cannot be used for Studio.
3. Install the matching Paper bridge. Set `studio-enabled: true` only in the isolated plugin's config.yml. Keep online mode or authenticated modern proxy forwarding. The bridge only needs its own node key. Never give it the admin key or approval secret.
4. Use the existing signed admin client with the separate approval credential to grant the registered development player System authority (999). Run `node --env-file=.env scripts/studio-authority.js <account-uuid> 999` locally from Brain. This grants the highest existing account privilege, including any other rights attached to it. Use a dedicated development account. To revoke, use the same command with its previous numeric level. No automatic grants occur.
5. Reconnect in Neuron. Open **M → Development studio** or **E → World → System → Development studio**. Choose a category, New, edit fields, then Create. Save a mob before choosing it as a dungeon boss. Use the sample action to place one saved item, armor piece or accessory in your own free inventory slot. Only the requesting online session can receive it.

## Contract

An approved v2 Paper connection uses the existing signed, lease-bound POST `/internal/neuron/studio`. Paper supplies uuid and nonce from the connection. Brain checks its environment, owning node, active lease, approved nonce and current System authority on every call. Client data is contained in request. Studio is optional and leaves the normal handshake unchanged.

Paper sends the initial open request after assets are ready. Only a successful reply enables Neuron. Raw UTF-8 JSON uses `projectcardinal:studio_request` (up to 4096 bytes) and `projectcardinal:studio` (up to 30000 bytes). Only one request may be outstanding per Paper session, with a 250 ms minimum interval. Version 1 examples follow.

```json
{"v":1,"op":"list"}
{"v":1,"op":"save","entry":{"kind":"item","id":"test_blade","name":"Test Blade","revision":0,"material":"iron_sword","damage":7}}
{"v":1,"op":"give","kind":"item","id":"test_blade","revision":1}
```

Save with revision zero to create. Editing requires the latest returned revision. A successful save increments it. Replies include v, ok, op and the full entries array. A validation failure includes v, ok false and error. Paper consumes the internal sample field and never accepts a client-specified stack or delivery target. A sample audit logs authorization, which may precede a full inventory or disconnect. Check inventory before retrying.

All entries require kind, id, name and revision. IDs start with a lowercase letter, contain lowercase ASCII letters, digits and underscores, and fit in 32 characters. Names have up to 48 plain characters. Vanilla IDs omit the namespace. Brain validates shapes and bounds. Paper checks its registered materials and mob species.

| Kind | Additional fields | What works today |
| --- | --- | --- |
| item | material, damage 0–1000 | Native sample with configured attack bonus |
| accessory | material, slot ring/neck/back/face, bonus 0–1000 | Tagged sample and lore. No new wearable slots or runtime bonus |
| armor | material, slot head/chest/legs/feet, defense 0–1000 | Native sample with an armor modifier for that slot. Choose a matching wearable material |
| skill | icon, cooldown 0–72000 ticks, power 0–1000 | Editable definition and icon |
| mob | species, health 1–100000, damage 0–1000 | Editable definition and boss reference |
| dungeon | floor 1–100, partySize 1–40, boss | Editable definition referencing a saved mob |

The development catalog stores up to 60 current records per database, keyed by kind and ID. Each write and its audit event share a transaction. The catalog is distinct from player inventory and production content. Skill execution, mob AI, spawning, dungeon generation and automatic production publication remain separate integration tasks. Development items persist in the development world's player data. Keep that world and all inventories isolated.

## Recovery

Disable both switches and restart to turn off Studio. Keep schema 10 or restore the matching pre-upgrade backup for an older Brain. For errors, inspect the private [operations log](Cardinal/LOGGING.md) and audit trail. Never put database files or logs into a release bundle.
