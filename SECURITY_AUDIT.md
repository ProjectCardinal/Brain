# Defensive review and threat model

## Trust boundaries

A player controls client bytes, mods and local storage. The game server authenticates the Minecraft profile directly or through correctly configured Velocity modern forwarding. Brain signs network challenges. Paper authenticates to Brain. Administrators and the SQLite host are separate trust roots. A compromised game node can lie about events it is entitled to report. Neither client inventory nor node HMAC proves a human's identity. Require network isolation, verified forwarding and control over game-node plugins. For independently provable admission across untrusted nodes a separate identity service or proxy-issued audience-bound assertions would be necessary.

## Baseline findings and required controls

|Priority|Observed implementation|Defensive decision and regression target|
|---|---|---|
|P0|A and B use one secret for all callers. C supports individual keys. auth.js authenticates neither method nor request target.|Add versioned node-specific signing, including method, exact target, timestamp, nonce and raw body. Fail closed on unregistered nodes. Keep any shared mode explicitly isolated.|
|P0|A and B include authority in PLAYER_CREATE_FIELDS. Profiling approval controls are independent.|Strip authority on creation. Only an operator with separate approval may grant privileges. Enforce roles before routing.|
|P0|A and B accept local unsigned calls in absence of credentials. B permits a protocol 1 signature even though v2 creates scenes.|Require explicit development mode at the executable boundary. Require v2 on strict nodes. Test invalid signatures, unsupported versions and stale challenges.|
|P0|B releases, reserves and expires leases in process. Token consumption can precede route authorization.|Validate owner and destination first. Persist reservations with expiry and single-use ownership transition. Exercise restart, cancellation, expiry, concurrent prepare, stale release and rollback.|
|P1|B scenes track node and challenge. A restarted process loses these references.|Reauthenticate and republish from registered definitions. A stored lease alone must never authorize an action.|
|P1|B action messages have a byte limit and a local interval. C filters fields and throttles struggle.|Select typed fields, reject invalid frames, enforce finite budgets at both ingress layers. Rate-limit initial connections outside the application too.|
|P1|C revisions, confirmations and idempotency protect panel commands but expiry is supplied by the requester and C trusts the relay.|Use server-issued short-lived descriptors and authenticated session context. Bind receipts to caller and action. Keep high-impact external effects disabled until acknowledgements exist.|
|P1|B and C have partial token fragments, UUIDs, names and exception messages in operational logs.|Remove credential fragments and personal data. Keep structured privileged audit records access-controlled, encrypted in backups and subject to a retention policy.|
|P1|B status fingerprints are learned from the server. Key rollover without an external trust registry cannot rule out substitution.|Respect the self-hosted trust model. Back up Ed25519 private material outside the repository, limit filesystem access, rotate deliberately and distribute expected fingerprints via trusted channels.|
|P2|Pack status and inventory claims originate at clients. A pack digest in Minecraft is a content selector.|Restrict pack origins, HTTPS and size. Keep rewards, role decisions and hit validation on trusted servers.|

Operational references include [PaperMC backend isolation](https://docs.papermc.io/velocity/security/), [Velocity plugin messaging](https://docs.papermc.io/velocity/dev/plugin-messaging/), [OWASP REST controls](https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html) and [SQLite transaction behavior](https://www.sqlite.org/lang_transaction.html). This review is a source and local functional assessment. No external network or production server was probed. See CHANGELOG for implemented controls and residual gaps.
