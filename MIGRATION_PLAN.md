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
