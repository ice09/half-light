<p align="center">
  <img src="docs/logo.svg" alt="HALF//LIGHT — a terminal-scale cyberpunk open world" width="900">
</p>

<p align="center">
  <a href="#screenshots"><img src="docs/badge-version.svg" alt="v0.9.3"></a>
  <a href="#start-in-10-seconds"><img src="docs/badge-single-file.svg" alt="Single HTML file"></a>
  <a href="TECH.md#under-the-hood"><img src="docs/badge-no-deps.svg" alt="No dependencies"></a>
  <a href="DETAILS.md#english--deutsch"><img src="docs/badge-bilingual.svg" alt="English / Deutsch"></a>
  <a href="TECH.md#self-modification"><img src="docs/badge-self-modifying.svg" alt="Self-modifying"></a>
</p>

<p align="center">
  <b>Vesper-9 runs on five carrier relays and one polite lie.</b><br>
  Boot the relays. Recover the keys. Decide what the city remembers.<br>
  Then press a button and ask the city to rewrite itself.
</p>

![HALF//LIGHT gameplay](docs/gameplay.png)

**HALF//LIGHT** is a terminal-scale cyberpunk open world that fits in one HTML file. Explore a hand-built ASCII city of 24,640 tiles, wake five dead relays, collect ten echo tapes, meet the locals, and choose one of three endings — all rendered as live text in a CRT terminal frame.

It runs offline with zero dependencies. With the optional local daemon, a button press hands your save, your directive and the city's history to `opencode-go/deepseek-v4.1-flash`, which writes the next version of the game to `_vN/index.html` and drops you back in with your progress intact.

## Start in 10 seconds

**Just play:** open [`index.html`](index.html) in a browser. That's it.

**With self-modification:**

```sh
node server.mjs                 # http://127.0.0.1:8787
EVOLVE_MOCK=1 node server.mjs   # deterministic demo mutations, no model call
```

Open **http://127.0.0.1:8787**, then press **`V`** (or click **EVO**, or type `evolve [wish]`). The daemon needs the `opencode` CLI on your `PATH`; sign in with `opencode auth login` or pass `OPENCODE_API_KEY=... node server.mjs`. Model defaults to `opencode-go/deepseek-v4.1-flash`.

Prefer German? Toggle `DE / EN` on the title screen or top bar, or open `?lang=de`.

## What makes it cool

- **◈ A real city made of text.** Seven districts, eight warp jacks, five carrier relays, ten hidden echo tapes, three endings — plus secrets like a room with no door.
- **☼ Relays you tune by hand.** Lock a drifting carrier wave twice inside the cyan band; hit the thin gold centre for a PERFECT lock (+5c, +2 integrity) and a key wakes part of the grid.
- **✦ Risk, shortcuts and a hidden way in.** A triple-payout storm cache sits behind a Static Yard hazard belt — cut through, take the long safe lane, or find the cracked `▚` wall and blink through.
- **✦ Locals, not quest logs.** Mama Volt, Juno Kade, Moss, K-0, Zero, six passing faces and MOTHS the cat. Mama has warm noodles that need delivering.
- **V Rewrite the city.** Ask for a second moon, neon rain, or whatever you like. Versions accumulate (`_v1`, `_v2`, …), auto-resume your save, and can also trigger on milestones: first relay, all relays, noodle delivery, all ten tapes, and every ending.
- **EN / DE.** Natural German for the whole interface, dialogue, logs and endings — switchable live and remembered.
- **No install, no build, no network.** One HTML file for play; one small Node file for mutations. Works on desktop and touch screens.

## Controls

`WASD` / arrows run · `Shift` sprint · `E` / `Space` jack in · `Q` blink · `T` warp · `R` scan · `M` map · `H` manual · `V` EVO · `/` terminal

## Screenshots

| | |
| :-: | :-: |
| [![Title screen](docs/title.png)](docs/title.png) **Title screen** | [![Mutation result](docs/evolution.png)](docs/evolution.png) **Press V · `_v1` rewritten and resumed** |
| [![German UI](docs/gameplay-de.png)](docs/gameplay-de.png) **Live German switch** | [![True ending](docs/ending.png)](docs/ending.png) **The all-ten-tapes ending** |

More captures: [city map](docs/map.png) · [relay handshake](docs/pulse.png) · [mutation request](docs/evo-request.png) · [mobile](docs/mobile.png) — all in [`docs/`](docs/).

## Keep reading

- **[Field Guide → `DETAILS.md`](DETAILS.md)** — controls, terminal commands, world guide, glyph key, German notes, more screenshots.
- **[Under the Hood → `TECH.md`](TECH.md)** — self-modification API, daemon setup and guardrails, project layout, fonts, checks.

<p align="center">
  <img src="docs/mark.svg" width="32" alt="HALF//LIGHT mark"><br>
  <sub><i>Vesper-9 does not exist. Any resemblance to your city's night shift is intentional.</i></sub>
</p>
