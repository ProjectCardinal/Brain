# The smithy · design study

Extract the ZIP and open index.html locally. The three examples are disposable. No network, install or save file is required. The included game build is unchanged. The chart compares equal-speed swords with no special traits. Power is an illustrative index, not measured damage.

## Play the decision

1. Enhance the 120/100 starter once. Level 2 keeps 20/120. Try switching between smiths before buying. An enhancement always succeeds when the requirements are met.
2. Select the capped starter. Drop the floor to 5 and try raising the cap. Restore Floor 6, spend one core and enhance. A reforge only opens more levels. A level 10 starter beats a fresh Floor 9 common but loses to a Floor 10 common.
3. Select the rare sword and increase the replacement's level to 2. It edges ahead. Raise the rare's cap, enhance and use Fill next bar between purchases up to level 30. Now the replacement needs level 4. Try 3% floor growth to see the risk of fast gear inflation.

## Proposed rules to playtest

- Each level costs 100 + 20 times the number of previous upgrades. Surplus carries. At a cap, new XP accrual stops once a full bar is available. Existing overflow is safe. Allow multiple eligible purchases in one confirmed quote for convenience. The prototype processes one at a time.
- Start with a cap of 10. One core from 5, 10, 15 or 20 floors above the weapon's origin raises its cap by five at each milestone, up to level 30. The demo clamps the core tier to Floor 100. Decide how to price scarce endgame cores before releasing high-floor items.
- Base = 100 × 1.02^(origin floor − 1), multiplied by 1.25 for the example rare. Add 2% of base per enhancement through level 10, then 1% each. Keep passives separate and compare actual time to defeat enemies by weapon type.
- At current level L, NPC work costs 10L Col. A commissioned smith charges 8L, receives 3L and consumes 5L in supplies. Both produce the same stats. This reduces the currency removed per upgrade. Watch inflation and commission share. Offer a maker's mark and cosmetic finishes to distinguish individual smiths.
- The rare needs 7,920 total XP to reach 25, versus just 360 for a new common to reach 4. A rare can keep its value through a distinctive situational perk, such as stamina returned on a perfect parry. Tune how often normal play earns each upgrade. Test whether the replacement feels too quick before changing the power curve.

## Before production

Brain currently groups inventory by item ID. Give each upgradable weapon a unique persisted ID, level, cap, XP, origin, tuning version and owner. Preserve it through equipment, repair, transfer, trade and reconnect. Character sword mastery stays with the character. Decide whether to allow trading enhanced weapons before enabling market listings.

Award a capped XP pool from server-confirmed encounters, apportioned by meaningful contribution with each weapon. Avoid raw hit counts, overkill, last-hit bonuses and idle farming. Show earned XP, the next stat change, total cost and any cap requirement before confirmation.

Use a server-managed work order so a player never hands over the weapon. Validate ownership, smith qualifications, quote expiry, price, XP, core tier and weapon revision. Commit the upgrade, commission, material use and currency changes in one durable transaction with a unique request ID. Expired orders should release reservations. Test duplicate submission, competing sales and disconnects before enabling trades.

## Verification

Run node --test forge.test.cjs from this folder. Tests read the simulator rules directly and exercise its controls using stand-in elements. See verification.txt for the run. chart.ps1 regenerates balance.png on Windows. These tests do not cover browser rendering, real economy, multiplayer persistence or Minecraft combat.
