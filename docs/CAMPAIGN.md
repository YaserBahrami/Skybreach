# Sailing the skyways

Select **Campaign** and choose the glowing island. You can scout locked regions with the five world tabs. Finish a mission with any star rating to open the next one. **Next** takes you directly to its briefing. Retry is free.

![The route from Signal Hill to Bramblefoot](qa/highlands.jpg)

## Aiming and defense

Tap or drag to set the crosshair, check the **white ring** for first contact, then press **Fire**. A shell can hit a wall on its way to the crosshair. Switch to **High arc** to drop behind obstacles. The dashed paths show where moving pieces are headed. Movement starts on hold while you aim. It resumes immediately at launch, so lead a moving target. Use **Run time** to wait for an opening and **Hold time** to study it.

Gold rings mark active targets. A blue diamond marks a locked target and a green heart marks an ally. On a Relay, follow the numbered order. On a shielded machine, break the gold generator first. Pause to reread the briefing and check your extra star condition.

| Keyboard | Action |
| --- | --- |
| Arrow keys | Move the crosshair by a quarter tile |
| Shift + arrow | Adjust by 0.05 tile |
| 1 through 6 | Select the corresponding visible shell, from left to right |
| H / Z / T | Switch arc, inspect the field, or run and hold time |
| Space | Fire when focus is on the field |
| Tab and Enter | Reach and activate controls including guard and repair |
| Esc | Pause or dismiss a dialog |

In Defense, Escort and Boss missions, surviving guns fire after your shot settles. **H−2** means an incoming high attack costing two hearts. Each kit can guard every attack in one lane for one turn, or repair up to two hearts. Pick one before firing. Removing or freezing a gun also stops its return fire. A lost ally ends the mission even when the convoy still has hearts.

## Route and arsenal

| Missions | Region | What changes | Guardian |
| --- | --- | --- | --- |
| 1–8 | Emerald Highlands | Two-anchor bridges, rescue, fuses, moving scouts and return fire | Bramblefoot stomps with both feet |
| 9–16 | Sunken Kingdom | Conductive water, crossing ships, harbor salvage and escort duty | The Iron Undertow alternates broadside lanes |
| 17–24 | Frostbound Peaks | Brittle armor, spreading fractures and hanging weights | Hoarfist charges every third volley |
| 25–32 | Ember Dominion | Sparks cross wider gaps and frozen timber interrupts fire | The Brass Wyrm doubles its last vent's damage |
| 33–40 | Celestial Citadel | Shield generators, orbiting relays and layered mechanisms | The Sun Engine rotates its protected firing lane |

**Ball** breaks ordinary stone or timber in one hit. **Bomb** spreads pressure around first contact and can harm allies. **Bolt** passes through up to three pieces, stopping at a shield. **Storm** can jump four more times between nearby conductors, including friendly crews. **Frost** freezes a cluster, stops motion and doubles subsequent non-Frost damage. **Flare** ignites timber and rope, sets off powder and melts ice. Dropping a powder keg can move its blast into range of a mark.

| Goal | How to clear it |
| --- | --- |
| Precision / Hunt | Destroy the marked pieces with the available magazine. Hunt requires intercepting moving pieces. |
| Collapse / Avalanche | Remove the last anchor under a mark, or drop weights onto fixed marks in an avalanche. |
| Rescue / Escort | Protect every ally. Escorts also have a hull to defend from volleys over successive crossings. |
| Defense / Boss | Survive each battery or phase. Your magazine, kits and health carry over. |
| Chain / Kindle | Use powder blasts or spreading fire respectively. These marks resist direct fire. |
| Relay / Demolition | Strike targets in placement order, or clear every piece for demolition. |

## Stars, ore and records

A clear awards one star. Meeting par earns another. The third is for the listed challenge, or finishing within one shot of par when no challenge is listed. **No misses** requires contact on each shot. **Unscathed** requires taking no return-fire damage even if you could repair it. A turn limit applies after the last permitted shot resolves.

The workshop pays one ore per newly earned star. A first boss win grants four more ore and a trail color. Spend three ore for an item's first tier and six for its second. Weapon tiers add 10% direct damage each. Crew tiers add a kit and fortress tiers add a heart to the fort or escort. Every mission has a three-star solution with starting gear. Best shot count and best rating are separate records. The four medals track a one-shot win, ten perfect clears, every star and all five bosses.

Completed missions and purchases save locally. Leaving an unfinished mission starts that mission over next time. A saved duel stays available from **Resume**. Clearing site data removes both kinds of progress.

## Create a mission

Open **Campaign → Workshop → Mission editor**. Copy a shipped mission from the selector, or choose **New**. Editing a template makes a separate copy.

![The visual editor showing Signal Hill and its ammunition budget](qa/editor.jpg)

1. Pick a piece, then tap an empty square. Tap a placed piece to adjust position, health, motion or its target flag. The Mark piece is a target by default. Leave HP blank for the material default.
2. Stacking a piece over a fixed piece links them automatically. Select the upper piece and choose **Link supports** to toggle more anchors by tapping them. Select **Finish links** when done. A piece falls when its last anchor is gone. An empty support list fixes a piece in place.
3. **Add motion** supplies travel amplitudes, period in seconds and phase in radians. Horizontal motion follows a sine wave, vertical motion a cosine wave. Give both nonzero travel for an orbit.
4. Add up to eight waves with at most 64 pieces each. Set the goal, ammunition, par and optional turn limit, extra star and fort health. Each wave needs its own targets unless the objective is Demolition. Place Relay targets in order.
5. **Playtest** runs the draft with base equipment. Fix validation errors before testing. A three-star test records the actual shots, waits, guards and repairs. Return to **Edit** and **Export JSON**. Drafts live in the current page until exported. Changes invalidate the recording. Test runs never pay campaign rewards.
6. **Import JSON** accepts a raw level or a file with `level` and optional `solution` fields. A draft can be structurally valid and still unwinnable. A verified file must also replay to three stars. Import reruns the proof before replacing the current draft. Files are limited to 500,000 bytes.

### Add a verified file to the campaign

Keep existing mission IDs stable. Append a new entry with a unique increasing ID in [levels.ts](../src/campaign/levels.ts) and its action list under the same ID in [solutions.ts](../src/campaign/solutions.ts). The atlas splits longer routes every eight nodes. Use the [Level and Action types](../src/campaign/types.ts) as the schema. World indices are 0–4. The editor labels pieces from one, while JSON support indices start at zero within each wave. A replay wait counts 60 Hz ticks before the shot.

Run `npm test` and the browser checks in [QA](QA.md). The [validator](../src/campaign/validation.ts) rejects broken references, cycles, overlaps of fixed pieces, invalid motion bounds and impossible budgets. The [replay runner](../src/campaign/verify.ts) also rejects illegal actions and turns that fail to settle.
