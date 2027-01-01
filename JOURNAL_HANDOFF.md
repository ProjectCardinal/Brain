# Neuron field journal integration

## Compatibility

These optional metadata fields extend existing v1 stage and vitals payloads. They describe presentation only. Retain authoritative permission, inventory, transaction and combat checks on the server. Existing payload size and connection validation still apply.

## Vitals

Use the bridge's existing `vitals` method. Include a complete party snapshot after changes and refresh it at least every 20 seconds. Omitted `party` means no party update. Send an empty list when the player leaves. Use distinct names of up to 32 characters and at most one leader. The eight-member limit still applies. The server supplies all badges. An offline member must remain in the list until removed from the party. The client retains their latest observed health, dims it and excludes stale data from healing priority after 30 seconds.

```json
{
  "party": [
    {"name":"River","hp":80,"maxHp":120,"floor":"F2","instance":"west","guest":true,"online":true},
    {"name":"Ash","hp":40,"maxHp":120,"floor":"F1","leader":true}
  ]
}
```

## Stage

* Optional `rewards` on a panel row contains up to 32 objects, each with a vanilla material path and a positive count up to 4096. For example, `[{"item":"iron_ingot","count":65}]`. Neuron estimates slot usage before the user acts. This display cannot grant an item. Metadata-dependent stacking or custom stack limits require a separate server check.
* Set `backAccessory` to true on an avatar with a `slots.back` model to preserve the player's cape and attach the model as a rigid accessory. Default behavior treats the back model as a cape replacement. Existing anchors still apply. The client fitting room performs approximate cape clearance checks.
* `trail` still uses the stage's local particle name. Neuron samples the animated first-person and world hand socket when a local swing is rendered. Out-of-date samples and absent geometry suppress the effect.

## Equipment

Expose `projectcardinal:item_id` as a stable string in item custom data or Bukkit persistent data. Use one to 80 ASCII letters, digits, dots, underscores or hyphens. The development studio assigns unique IDs to unstackable samples. The ID only keys local history and labels. Never use it as proof of ownership. Identical stackable items should stay stackable.

To show smithing overflow, expose integer `projectcardinal:xp` and `projectcardinal:threshold` fields alongside the identifier. A positive threshold and enough XP display the single-upgrade remainder. No payment or mutation is performed here.

## Chat

Declare bound chat types `projectcardinal:party` and `projectcardinal:guild` on the server when using player chat channels. Prefixes in the message text cannot assign a channel. Ordinary player and system messages remain separate. For item links use standard `show_item` hover components. Replies are normal editable drafts. Public @mentions do not establish a private channel. No chat archive is uploaded.
