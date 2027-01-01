<p align="center">
  <img src="docs/mark.svg" width="44" alt="HALF//LIGHT mark">
</p>

# HALF//LIGHT — Field Guide

[← Back to README](README.md) · [Under the Hood](TECH.md)

Everything you need to play, with only light spoilers.

## What's inside Vesper-9

- **Eight ASCII districts.** Capsule Row, Night Bazaar, Helix Spire, Glass Gardens, The Underline, Drowned Docks, Static Yard and the gated **Rosen House** (Sector 07) — each with its own palette, tile art, landmarks and synth mood.
- **Rosen House quests.** Get a referral from Juno Kade in Helix Spire after waking a carrier relay, then open the gate east of Pier 9 in Drowned Docks. Inside: Eldon Rosen at reception; Rachael Rosen runs a Voigt-Kampff test; Luba Luft rehearses an aria; John Isidore’s kipple job unlatches Pris Stratton’s hidden back room. Finishing each thread pays credits and adds to your empathy record.
- **Five carrier relays.** Jack a dead relay `◈`, lock its drifting carrier wave twice inside the cyan band, and pull its key. Land in the thin gold centre for a PERFECT lock (+5c, +2 integrity). The keys are SPIN, LANTERN, CONSENT, ROOT and TIDE. All five wake Dead Air Tower.
- **Two ways to teleport.** *Blink* phases up to 6 tiles in your facing direction, straight through walls and water. *Warp* travels between mapped jacks.
- **Ten echo tapes.** Short recovered memories hidden around the city. Most pay 12c; a high-value storm cache in Static Yard pays 36c. Find all ten to unlock a third ending at the tower. One sits in a sealed vault with no door — blink in, blink out.
- **Risk and shortcuts.** The storm cache sits behind a Static Yard hazard belt: cut straight through the static, take the long safe lane, or blink through the cracked `▚` wall into the cache.
- **Locals.** Mama Volt (fixer), Juno Kade (ex-Helix), Moss (seed pirate), K-0 (dockmaster synth), Zero (arcade ghost), six passing faces and MOTHS the cat. Mama has a hot-delivery side job that pays 40c.
- **A city that pushes back.** Red `!` fields in Static Yard drain Integrity. At zero you reboot at your last jack and lose 15c. Vending machines sell nano-stims and one permanent shell upgrade each.
- **Three endings.** Open the feed, take Meridian's deal, or — with all ten tapes — play the whole archive through Dead Air Tower. After any ending, keep wandering or return to title.
- **Version browser & random auto-evolve.** `V` (or the `EVO` chip) lists every version of the city with its summary, trigger and timestamp, and can open any existing build with your saved run. The rewrite request is one click away. Auto-evolve is not tied to deterministic milestones: a relay, echo, conversation, district entry, side job or ending may randomly roll for a question from the city, and only your answer triggers a rewrite. Mutations now default to narrative evolution — new quests, characters, dialogue and consequences — rather than weather/particles/HUD effects. Toggle, cooldowns and pending questions live in `localStorage`.
- **Debug wipe / new run.** `N` (title or play) or the terminal commands `new` / `wipe` clears all `localStorage` data — save, language, sound, auto-evolve state — and starts a clean run. `window.__HL.debugNewRun()` and `.clearAllLocalData()` are available for scripts.
- **Signal feed.** A large panel in the upper-right corner of the world view with the status statistics below it (small corner card on smaller screens) shows an atmospheric SVG scene for the sector you enter or the thing you interact with and keeps it until the next scene replaces it; before any scene it shows current sector, coordinates and static level. It works in English and German.
- **English / Deutsch.** Switch live; all dialogue, logs, objectives, manual and endings follow.

## Controls

| Input | Action |
| --- | --- |
| `WASD` / arrows | **Run** — hold to move |
| `Shift` + direction | **Sprint** — drains Overclock, recharges when you slow down |
| `Q` | **Blink** — phase-teleport up to 6 tiles in your facing direction (1.6s cooldown) |
| `E` / `Space` | **Jack in** — dialogue, relay handshake, vending, Dead Air console |
| `T` | **Warp** — pick a mapped jack |
| `R` | **Pulse scan** — maps jacks within 18m and pings the nearest echo tape |
| `M` | **City schematic** |
| `H` / `?` | **Field manual** |
| `V` | **Versions** — browse existing builds, open one, or request a rewrite |
| `N` | **Wipe + new run** — clears all local data and starts fresh |
| `/` | **Terminal** — `Esc` releases focus, `↑↓` recalls command history |

Touch screens get a D-pad and `BLINK / JACK / WARP / SCAN` buttons. Progress saves automatically in `localStorage` under `halflight.save.v1`; language (`halflight.lang`), sound (`hl.muted`), auto-evolve toggle (`hl.evoAuto`) and auto-evolve state (`halflight.autoevo.v1`) also live there. The title screen offers Resume, Jack In, Wipe + New Run on `N`, and Field Manual.

Terminal commands: `help`, `scan`, `warp <jack>` (e.g. `warp arcade`), `status`, `echoes`, `map`, `manual`, `versions`, `evolve [wish]`, `new` / `wipe`, `whoami`, `about`, `clear`. German aliases such as `hilfe`, `karte`, `handbuch`, `puls` and `neu` work too.

## Good to know

- **Start here:** wake the Spin City relay in Capsule Row, then find Mama Volt in the Night Bazaar.
- **Relay misses are free.** If the wave cursor leaves the cyan band, the counter resets — no damage, no penalty.
- **The tower needs all five keys.** Dead Air Tower is in Static Yard; the `!` hazards are only there.
- **Storm cache:** the door is south of the cache in north-east Static Yard. Safe lanes run around the hazard belt; the amber `▚` crack in the west wall can be blinked through from the narrow alley.
- **Echoes ping.** Press `R` near an echo signature to get its direction and distance.
- **Keep wandering.** After an ending, choosing **Keep Wandering** closes the ending panel so any pending random auto-evolution question can appear; returning to title cancels pending timers.
- **Rosen House gate.** It cannot be walked or blinked past. Wake at least one carrier relay, ask Juno Kade in Helix Spire about the Rosen House, then interact with the `▤` gate at Drowned Docks (grid 184,61). The inner back-room door needs Isidore’s kipple job first.

## Glyph key

| Glyph | Meaning |
| --- | --- |
| `@` | you |
| Badge letters | locals — amber badges are key contacts, violet badges are passing faces |
| `◈` | carrier relay — pink is dark, amber is online |
| `☼` | Dead Air console — red while locked, reverse-video pink when ready |
| `◎` / `○` | mapped jack / unmapped jack |
| `▣` | vending machine |
| `✦` | echo tape |
| `!` | static hazard (Static Yard) |
| `▚` | cracked wall — blink through |
| `≈` `♣` `─│═` | water, trees, and box-drawing roads, rails, piers and buildings |

Lettering printed on a roof is just a sign, not a person. Roof diamonds and window dots are decoration inside solid buildings.

## English / Deutsch

- Switch live on the title screen (`[ DE ] DEUTSCH` / `[ EN ] ENGLISH`) or the top-bar `DE / EN` chip, or open `?lang=de` / `?lang=en`.
- Your choice persists in `localStorage` (`halflight.lang`). Logs and toasts store both languages, so old lines re-render in the new language immediately; the manual, map, HUD, dialogue and endings all reopen or update translated.
- German places: RAUSCHHOF, HELIX-TURM, GLASGÄRTEN, KAPSELZEILE, DIE UNTERLINIE, NACHTBASAR, ERSOFFENE DOCKS. “Static” becomes *Rauschen*; keys are SPIN, LATERNE, KONSENS, WURZEL, FLUT.
- Fonts cover German umlauts, ß and German quotation marks („ “ ‚ ‘ – — …). World signs stay English as art.

## More screenshots

| | |
| :-: | :-: |
| [![City schematic](docs/map.png)](docs/map.png) **City schematic** | [![Relay handshake](docs/pulse.png)](docs/pulse.png) **Relay handshake** |
| [![Mutation request](docs/evo-request.png)](docs/evo-request.png) **EVO request panel** | <img src="docs/mobile.png" width="210" alt="Mobile gameplay"><br>**Touch layout** |

<p align="center">
  <img src="docs/mark.svg" width="28" alt=""><br>
  <sub><i>Vesper-9 does not exist. Any resemblance to your city's night shift is intentional.</i></sub>
</p>
