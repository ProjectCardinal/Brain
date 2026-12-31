# Prioritized migration and rollout

## Implementation order

1. Freeze the three inputs. Run Node suites, clean JVM builds and classify the two competing version 3 schemas. Preserve original refs.
2. Remove authority from regular creation. Establish request authentication, policy and replay persistence with an explicit legacy boundary. Keep the Neuron network key independent.
3. Move transfer state into a transaction with ownership, expire stale leases and bound handover. Reject stale nodes before mutation.
4. Share typed Kotlin configuration framing, introduce a Kotlin Paper transport and adapt existing listeners. Verify both packages and actual HTTP interoperability.
5. Reconcile C's equipment and capability rows with B's skill graph. Bring across the planner and safe descriptor behavior. Keep external world effects gated.
6. Verify the combined runtime. Publish the contract, limitations and rollback checklist. No production cutover during this audit.

## Deployment gates

Stop admission and allow active handovers to resolve. Stop writers. Use an SQLite-aware backup including WAL state and retain prior binaries, configuration and separate identity key. Restore into a scratch location. Check integrity and foreign keys before boot, compare player, inventory, skill, capability and reward counts after migration. Never assume version 3 uniquely identifies schema contents.

Stage authenticated endpoints on a private network. Update Brain and every bridge before enabling strict mode. Verify two distinct node identities, failed unauthorized requests, reconnect and expiry, an approved destination and an unavailable destination. Use one bridge per backend. Verify forwarding, account authentication, firewall and proxy compatibility before permitting players. Verify resource pack hash, client policy and active scenes with a real 26.4 profile.

On a failed gate stop traffic, stop writers, restore the pre-upgrade database and the matching binaries and keys as a unit. Do not decrement user_version manually. Reconcile any intervening operations from the audit history before re-opening admission. Do not run the old relay or an old writer against the migrated database.

## Operator configuration for this series

Use Node 24 with node:sqlite, JDK 25, and the Gradle wrapper from the matching Neuron checkout. Keep sibling Brain and Neuron directories. The Paper build takes its tiny shared Kotlin source set from Neuron/protocol/src/main/kotlin. For an alternative path pass -PneuronProtocol=/absolute/path/to/protocol/src/main/kotlin. A checkout of Brain alone cannot build the new JVM adapter. The module is compiled into each separate process, never fetched at runtime.

1. On a new host, run `node scripts/init-config.js` once inside Brain to initialize a private .env or use a secret manager. Existing files are preserved. Verify host ACLs before loading secrets. Run `node --env-file=.env scripts/check-health.js` once the service is listening. In a secret manager generate independent random values of at least 32 bytes per node, encoded as strings. Configure CARDINAL_NODE_SECRETS on Brain as a JSON object whose only keys are main, dungeon and admin. Use different values. Do not set DEV, DEVENV or CARDINAL_SHARED_SECRET in strict mode. Set CARDINAL_ADMIN_APPROVAL_SECRET independently for capability and authority changes. Keep CARDINAL_PROFILING_APPROVAL_SECRET separate as well. Missing approvals deny changes.
2. Provision only the assigned CARDINAL_NODE_SECRET to each Paper process. Configure its node as main or dungeon. Use a private HTTPS origin for remote Brain. The JVM permits plaintext only on loopback. Terminate HTTPS at a hardened internal proxy if needed, preserving method, target, headers and exact body. Block public access to Brain and the backend servers. Do not forward external authentication headers. Disable request body and header logging.
3. For scene publication, supply the admin key as CARDINAL_NODE_SECRET to the operator process alone. Use scripts/neuron-scene.js with --register. Use createClient({node:'admin',nodeKey,approval}) for grants. Never deploy the admin key to Paper. Admin is an API identity, not a Minecraft permission level.
4. Keep one Brain writer. Start Brain, then Paper and the authenticated proxy. Client profile UUID and name must come from online mode or verified modern forwarding. The velocity configuration flag only enables compatibility. It cannot secure a backend. Test a failed transfer and stale release before opening admission.
5. To rotate, drain traffic and stop writers, replace each corresponding key pair on Brain and its node, verify new authentication and revoke the old environment values. Keep the Ed25519 signing key independent. A changed network pin requires explicit player verification and trust reset. Never recycle a compromised pin.
6. DEV=true is for local loopback testing and disables network signing. An isolated older deployment can start with CARDINAL_ALLOW_LEGACY_HTTP=true plus CARDINAL_SHARED_SECRET and no registry. This is a separate transitional deployment with the original broad authority and replay limits. The updated Paper transport requires strict HTTP v2. Legacy signing cannot be negotiated in strict mode. No automatic downgrade. The default executable now refuses unsigned production startup. Existing direct createCardinal callers must configure nodeSecrets to opt into the strict boundary.

### Database and compatibility

Migrations 5–7 add signed request receipts, bridge sessions and the C character tables. Existing C version 3 layouts keep their equipment and revision rows. Historical profiling is initialized by its idempotent bootstrap on open. The earlier A/B version 3 and 4 stores acquire C's columns. Older player or skill identifiers remain valid. Backups contain personal data and should be access-controlled. Delete a stale client jar before installing the new one. No server-side data or operator secrets are bundled into Neuron.

The old Java 1.21.4 C client and relay are preserved in the original archive. Do not install them with this release. The C panel URLs become /internal/neuron/panel and /internal/neuron/panel-action as specified in PROTOCOL_SPEC.md. Commands must use the lease and challenge. Generic skills/unlock now only acknowledges already learned public nodes. Train via server mastery. Imported auxiliary proficiency values are persisted separately and cannot grant a unique. The C dirty flag is retained but B's general autosave still writes all active characters because B also mutates fields outside Player methods. This avoids skipping unmarked changes.

### Local verification

From the common parent on Windows, install the Brain lockfile dependencies with npm ci inside Brain, then run the following from the parent.

~~~powershell
Push-Location Brain
node --test "Cardinal/test/*.test.js"
Pop-Location
./Neuron/gradlew.bat -p Neuron build
./Neuron/gradlew.bat -p Brain/SAODungeonServer/paper build
./Neuron/gradlew.bat -p Brain/ClientMod/floor-test build
./Neuron/gradlew.bat -p Brain/ClientMod/floor-test runClient -PvirtualPad
~~~

Run the Node tests inside Brain if the test runner requires a project-relative path. Use a disposable client game directory for the integrated proof. Gate release on the actual Paper configuration phase, proxy switch, restart, simultaneous connects and one world adapter test. See CHANGELOG for the exact scope of local evidence.
