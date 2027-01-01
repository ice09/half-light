<p align="center">
  <img src="docs/mark.svg" width="44" alt="HALF//LIGHT mark">
</p>

# HALF//LIGHT — Under the Hood

[← Back to README](README.md) · [Field Guide](DETAILS.md)

## Self-modification

The daemon is a single-file Node server with one JSON endpoint. The browser builds the prompt, including the current run state, trigger, language, directive and lineage; the server wraps it with the mutation contract, asks the model for one validated JSON layer, and writes a new version.

```text
  YOU / MILESTONE                         server.mjs                                opencode CLI
  ───────────────                         ──────────                                ────────────
  V / EVO → versions browser ─┐
  evolve [wish] ──────────────┼──▶  POST /api/evolve  ──▶ validate ──▶  opencode run (background service)
  or first relay / all relays /            │  (schema, limits, JS compile,     --model opencode-go/deepseek-v4.1-flash
  noodle delivery / all tapes /            │   forbidden APIs)                              │
  any ending                               ▼                                                ▼
                                     lineage.json + _v(N+1)/index.html  ◀──  { name, summary_*,
                                           │  cumulative CSS + JS layers             ticker_*, css, js }
                                           ▼
  /_v(N+1)/?evo=1  ◀── redirect ──  served statically; save + language auto-resume
```

**What is `_v1`?** On the first successful evolution the daemon writes `_v1/index.html` next to `server.mjs` (gitignored). It starts from the fresh base `index.html` and injects a manifest (`window.__HL_EVOLUTION`), the cumulative CSS, and each layer's JS wrapped in `try/catch`. `_v2` contains `_v1`'s layer plus its own, and so on. Old versions stay served at `/_vN/`.

**Version allocation never overwrites.** The server owns the version number, not the page: startup merges `lineage.json` with the highest existing `_vN` directory (`initLineage`), every request picks the first unused version via `findFreeVersion`, and the new directory is claimed with an atomic non-recursive `mkdir` that retries on `EEXIST`. Opening the base `index.html` or an older `/_vN/` build can therefore request a rewrite safely—the modal loads `/api/evolve` `status` and displays the server's real `nextVersion` instead of guessing `EVO.version + 1`.

**What is `?evo=1`?** A client flag that makes the loaded version auto-resume the saved run immediately instead of waiting at the title screen. If there is no save, it stays on the title. The daemon ignores the query string.

### Versions browser (`V` / `EVO`)

`openVersionsModal()` lists the base build and every `_vN` from the manifest or daemon `/api/evolve` status, with name, summary, trigger label, timestamp, current marker, and an `OPEN` link to `/_vN/?evo=1` (or `?evo=1` for the base). Opening a version saves first. The modal also shows the auto-evolve toggle, status and cooldown, and its primary action opens the rewrite request (`openEvolutionModal()`). The terminal `evolve [wish]` command still jumps straight to the request modal; `versions` opens the browser.

### Triggers

| Trigger | Fires when |
| --- | --- |
| `manual` | Rewrite button in the versions browser, or `evolve [wish]` — optional free-text directive (up to 400 chars in the UI) |
| `auto_relay` | Random pulse after activating a carrier relay — prompts a new person/faction/quest consequence tied to that relay |
| `auto_echo` | Random pulse after recovering an echo tape — prompts a clue/character/follow-up quest from the memory |
| `auto_dialogue` | Random pulse after a conversation — prompts a follow-up lead, relationship shift or new character |
| `auto_district` | Random pulse after entering a new district — prompts a local story hook, character or quest lead |
| `auto_side` | Random pulse after completing the noodle delivery — prompts a follow-up involving Mama Volt, K-0 or the docks |
| `auto_ending` | Random pulse after reaching an ending — prompts a post-ending epilogue beat or story thread |

Legacy `first_relay`, `all_relays`, `side_done`, `all_tapes` and `ending_*` triggers remain recognised by the prompt builder for older manifests, but the client no longer fires them deterministically. Instead, `maybeAutoEvolve(kind, info)` rolls against per-action chances (`relay` 32%, `echo` 24%, `side` 50%, `dialogue` 16%, `district` 9%, `ending` 55%) only when auto-evolve is ON, the daemon is reachable over HTTP, no question is pending, and both a 120 s post-evolution gap and `cooldownUntil` have elapsed. A successful roll opens the localized **“The city asks…”** modal (queued behind open overlays) with two answers: accept starts `startEvolution('auto_<kind>', { auto: true, directive })` with a narrative directive tied to the player action, decline closes it and sets a 60–120 s cooldown.

**Narrative-first mutation contract:** both `server.mjs` (`MUTATION_BRIEF`) and the client prompt (`buildMutationPrompt`, `evoTriggerBrief`, `autoDirective`) now explicitly require every mutation to add or advance a story element — a quest/objective, character/NPC voice, dialogue branch, rumor, faction/relationship consequence or place lore — rather than a pure weather/particle/HUD/animation layer. Prompts forbid persistent viewport HUDs, fullscreen/particle layers, continuous CSS animations and timer loops; custom quest state goes in `E.state.flags.<key>`; new limits are `css <= 5000`, `js <= 9000` and JS-only (CSS-only mutations rejected); `setInterval` and `requestAnimationFrame` are added to the forbidden JS APIs. This keeps cumulative layers lighter and steers auto-evolution toward storyline additions (portraits/visuals are optional, not the goal).

All auto-evolve persistence lives in `localStorage`: `hl.evoAuto` (`'0'` disables) and `halflight.autoevo.v1` (`cooldownUntil`, `lastEvolveAt`, `lastQuestionAt`, `pending`, `rolls`, `accepted`, `declined`). Nothing is stored in the game save, and the old `flags.evoAuto` milestone map is gone. Pending questions survive reloads and reopen after the next start; the toggle stops rolls and drops a pending question. In `file://` auto-evolve is disabled.

### Wipe local data / new run

`N` on the title or in play, the terminal commands `new` / `wipe`, `window.__HL.debugNewRun()` or `window.__HL.clearAllLocalData()` are the debug reset path. `debugNewRun()` calls `localStorage.clear()` + `sessionStorage.clear()`, resets in-memory language/sound/auto state, and starts a fresh run (`startGame(false)` writes only the new save afterwards).

### API for mutation layers

Generated JS is validated as a function body and runs once after boot with `window.HALF_LIGHT_EVO`:

```js
HALF_LIGHT_EVO.on('relay', ({ id, count }) => { /* ... */ });
HALF_LIGHT_EVO.pick('English text', 'Deutscher Text');
HALF_LIGHT_EVO.log('A line in the terminal', 'EVO');
HALF_LIGHT_EVO.toast('A transient broadcast');
HALF_LIGHT_EVO.state;                    // live save state (relays/echoes are objects)
HALF_LIGHT_EVO.manifest;                 // version, summary, ticker, lineage
HALF_LIGHT_EVO.api.district;             // current district id or null
HALF_LIGHT_EVO.api.relays;               // active relay count 0-5
HALF_LIGHT_EVO.api.echoes;               // collected echo count 0-10
HALF_LIGHT_EVO.api.addStyle('id', css);
HALF_LIGHT_EVO.api.addOverlay('id', html);
```

Events: `ready`, `start`, `step`, `district`, `relay`, `echo`, `blink`, `warp`, `scan`, `dialogue`, `interact`, `side`, `ending`, `overlay`, `langchange`, `autoPrompt`, `evolutionStart`, `evolutionError`, `evolutionUnavailable`. Extra API helpers: `HALF_LIGHT_EVO.once`, `.lang`, `.version`, `.api.removeStyle`, `.api.removeOverlay`, `.api.root`, `.api.viewport`, `.api.grid`, `.api.logEl`. A `start` listener registered while already in play (for example by a mutation script on `/_vN/?evo=1`) is replayed once with `{ resume: true, replay: true }`, so mutation effects activate on resume instead of waiting for the player to leave and re-enter. Server-side validation rejects mutation JS that reads `state.district` or coerces `relays`/`echoes` with `Number()`; HUD layers inside `#viewport` must use `z-index >= 10` and stay left of `.art-dock` via `--art-dock`.

### Endpoint

```sh
# health / status
curl -s http://127.0.0.1:8787/api/evolve \
  -H 'content-type: application/json' \
  -d '{"action":"status"}'

# evolve (the browser does this for you)
# {"action":"evolve","trigger":"manual","lang":"de","prompt":"...","directive":"...","context":{...}}
```

The response includes `version`, `dir` (`_vN`), `url` (`/_vN/?evo=1`), `name`, `summary_en`, `summary_de`, `ticker_en`, `ticker_de`, `mock`, `model`, `elapsedMs` and the updated lineage.

### Daemon environment

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `8787` | HTTP port |
| `HOST` | `127.0.0.1` | Bind address (loopback only by default) |
| `EVOLVE_MODEL` | `opencode-go/deepseek-v4.1-flash` | Model passed to `opencode run` |
| `EVOLVE_MOCK` | unset | `1` = deterministic local mutations, no model call |
| `OPENCODE_BIN` | `opencode` | CLI binary |
| `OPENCODE_API_KEY` | unset | Forwarded to the child CLI if you authenticate by key |
| `EVOLVE_TIMEOUT_MS` | `900000` | Model call deadline (ambitious mutations can take 10+ minutes) |
| `EVOLVE_MAX_VERSIONS` | `999` | Cap on generated versions |
| `EVOLVE_ROOT` | daemon folder | Alternative directory for versions and `lineage.json` |
| `EVOLVE_DEFAULT_VERSION` | `5` | Version served at `/` (`0` serves the seed/base `index.html`); `/index.html` always serves the seed base and `/_vN/` serves a specific version |

### Auth

`server.mjs` does not store or read API keys itself. It spawns `opencode run` with the inherited environment, so either:

1. Sign in with an OpenCode Go account: `opencode auth login` → OpenCode, or
2. Pass a Console/Go API key when starting the daemon: `OPENCODE_API_KEY="..." node server.mjs`.

The key/account needs an active OpenCode Go entitlement; otherwise the provider rejects the request with 403. Never put the key in the browser client, URL, or committed files.

### Guardrails

Requests are size-limited and validated; model output is coerced to length limits (`css` 5000, `js` 9000), must compile as a function body, requires `js` for story layers, and is rejected if it includes closing `<style>`/`<script>` tags or forbidden APIs (`fetch`, `XMLHttpRequest`, `WebSocket`, `localStorage`, `document.cookie`, navigation, `eval`, `new Function`, `setInterval`, `requestAnimationFrame`, …). CSS cannot reference external URLs. Invalid output gets one correction retry. Generated layers are still model-written code running in the game's origin, so run the daemon as a local tool you trust and inspect `_vN/` if you're curious.

A live daemon run against `opencode-go/deepseek-v4.1-flash` took ~169 s for a normal mutation; a large quest-rewrite response (19.8k JSON chars, 7.3k output tokens) took ~615 s, so the default timeout is 900 s (client fetch 960 s). `opencode run` deliberately does not use `--standalone`, so requests go through the shared OpenCode background service and show up in the OpenCode console. If a background session outlives a client kill, its finished reply can still be read from the OpenCode session store.

### Rosen House (Sector 07)

`DISTRICTS` includes `rosen` (`rect:[184,45,197,77]`, checked before `docks` in `districtAt`); `generateWorld()` skips `baseFloor` for it to preserve the seeded RNG layout and calls `drawRosenQuarter()` after the dock compounds. The block is a 14×33 walled interior with a lobby, two north rooms, a kipple room and a latched back room. `ROSEN_GATE` (184,61) and `ROSEN_DOOR` (191,72) are solid `▤` tiles backed by `isLockedEntity`/`getInteractableAt`; `rosenGatedTile()` also stops `doBlink()` from phasing inside before the flag is set. `syncRosenWorldFlags()` re-applies the tiles from `S.flags.rosen` on start/reset. The gate needs `flags.rosen.pass` from Juno Kade (`talkJunoRosen`, available after one relay); the inner door needs `flags.rosen.isidore` from Isidore's kipple quest. NPCs: `rachael`, `luba`, `eldon`, `isidore`, `pris`, each with dialogue branches and localized text; quest bits live in `S.flags.rosen` and are merged in `normalizeSave()`. Map rendering adds the dashed `mp-rosen` district rect, `ROSEN` label and `mp-rosen-gate` state marker; `art/sector-rosen.svg` provides the Signal Feed scene.

## Signal feed (SVG scenes)

On wide screens (`min-width: 1000px`, `min-height: 600px`) the signal feed is a large panel docked in the upper-right corner of the world view: the viewport reserves a `--art-dock` column (300px, 332px at 1300px+, 392px at 1600px+), the ASCII grid is centered in the remaining left area via `fitViewport()`, and the art panel sits with the former top-bar statistics (`#statusbar`) relocated directly below it in a compact 2-column grid (`placeStatusBar()` swaps it back above the layout below the breakpoint). Below 700px height the card and stat rows compress slightly so the dock still fits inside the viewport. Below the breakpoint it falls back to a corner card (top-right on mobile). It has two states:

- **Scene:** triggered when a new sector is entered (`sector-<id>`) or when the player interacts with the world (`interact-relay`, `interact-npc`, `interact-vending`, `interact-tower`, `interact-echo`). The SVG slides in and stays displayed until another scene replaces it (calling `HALF_LIGHT_ART.idle()` resets it to telemetry). Interactions that open a modal are queued and appear as soon as the modal closes, so the scene is actually visible during play.
- **Idle telemetry:** when no scene is active, the same card shows the current sector code/name/description, grid coordinates and static percentage.

Pre-rendered SVGs live in [`art/`](art/) and are inlined into `index.html` by `build.mjs` as `ART_LIBRARY`, so they work offline and inside `_vN` builds. Each file is a self-contained 240×132 SVG using only vector shapes, gradients and patterns (no scripts, external fonts or bitmaps). The local cache is sanitized with `DOMParser` before insertion: scripts, foreignObject, images, anchors, event-handler attributes and external `url(...)`/`href` references are stripped.

### Future realtime endpoint seam

For now the client uses the bundled scenes. A future server endpoint can generate SVGs on the fly without changing the game loop:

```js
// before or after boot; {id} is replaced with the scene id, otherwise ?id= is appended
window.HALF_LIGHT_ART_ENDPOINT = '/api/art/{id}';
// or at runtime:
window.HALF_LIGHT_ART.setEndpoint('/api/art/{id}');
```

The client shows the bundled scene immediately, then fetches the scene from the endpoint (`GET`, `Accept: image/svg+xml`, no-store, 3 s timeout). A valid returned SVG replaces the art in place; any HTTP/parse/sanitize failure silently keeps the pre-rendered fallback. Scenes can also be registered at runtime:

```js
HALF_LIGHT_ART.register('sector-helix', '<svg viewBox="0 0 240 132">…</svg>');
HALF_LIGHT_ART.show('interact-relay');
HALF_LIGHT_ART.idle();
```

Public API: `window.HALF_LIGHT_ART = { show(id), idle(), register(id, svg), setEndpoint(url), endpoint, current, mode, scenes }`. All 12 bundled scenes are listed by `HALF_LIGHT_ART.scenes`. The card is `#signal-card` in `src/shell.html`; scene ids map to `art/<id>.svg`.

## Under the hood

```text
index.html          single-file build (open this)
server.mjs          self-modification daemon — static server + POST /api/evolve
src/shell.html      app shell + title markup
src/style.css       CRT design system, responsive + reduced-motion
src/game.js         world generator, content, i18n, evolution client, loop, audio, save, UI
fonts/              Plex 400/500/600 (Latin + German), VT323 Latin, HL Symbols (0.6em fallback)
art/                12 pre-rendered 240×132 SVG scenes (7 sectors + 5 interactions), inlined by build
build.mjs           inlines CSS, JS, fonts and art/*.svg into index.html
docs/               screenshots, logo.svg, mark.svg, badges
test/               Playwright checks
```

- **Build:** edit `src/*` or `fonts/*`, then run `node build.mjs`. It embeds fonts as base64 and writes `index.html`.
- **World:** generated deterministically from a seed — 220×112 tiles, only the viewport is streamed into the DOM.
- **Storage:** saves live in `localStorage` under `halflight.save.v1`; language under `halflight.lang`; sound mute under `hl.muted`; auto-evolution toggle under `hl.evoAuto`.
- **Audio:** tiny WebAudio synth — low city drone, sparse pentatonic sequencer, terminal blips. `SND` toggles mute.
- **World touches:** Static Yard's north-east storm cache is a walled nook with a gold-value echo, a three-row `!` hazard belt in front, safe lanes west/east, and a cracked `▚` west wall for a blink shortcut; the relay handshake has a centered gold PERFECT band (+5c, +2 integrity per perfect lock).
- **Rendering:** every grid symbol is covered by an embedded font at exactly **0.6em** advance: IBM Plex Mono for Latin/German text and punctuation, HL Symbols (DejaVu Sans Mono subset) normalized to 0.6em for arrows, box-drawing, blocks and geometric symbols. Every `.grid-row` is a fixed-height box, so columns never drift on machines without DejaVu.
- **Logo assets:** [`docs/logo.svg`](docs/logo.svg) is the banner lockup; [`docs/mark.svg`](docs/mark.svg) is the standalone diamond mark. Both are editable SVG with no external assets. Local badges live at `docs/badge-*.svg`.

<details>
<summary><b>Terminal ASCII wordmark</b></summary>

```text
█ █ ▄▀█ █   ███   █   ███ ▄▀▀ █ █ ███
███ █▀█ █   ██    █    █  █ █ ███  █
█ █ █ █ ███ █     ███ ███ ▀▀▀ █ █  █
```
</details>

## Checks

The tests use Playwright (optional). `test/_pw.mjs` uses a local `playwright` install if available, otherwise falls back to the toolbox copy; set `CHROME_PATH` to point at a Chromium binary.

```sh
node test/glyphs.mjs       # every world glyph advances exactly 0.6em (incl. German chars); fixed row heights
node test/layout.mjs       # 15 viewports × fresh/mid-game states: no grid, bar, sidebar or title overflow
node test/worldcheck.mjs   # BFS: every POI reachable, vault echo blink-only, hazards present
node test/gameplay.mjs     # full run: movement, blink, warp, relays, dialogue, ending, save/resume
node test/extra.mjs        # hazard/blackout, perfect/normal pulse locks, storm cache + blink shortcut, all 10 tapes, third ending, sound
node test/mobile.mjs       # 390×844 touch input checks
node test/evolution.mjs    # EN/DE, mock daemon, versions browser, random auto question -> _v2, wipe on N, overwrite guard
node test/rosen.mjs        # Sector 07 Rosen House: gate/referral, blink guard, 5 NPCs + quests, inner door, map, DE strings
node test/signal-art.mjs   # signal feed: sector/interaction SVGs, idle telemetry, overlay deferral, sanitizer, future endpoint fallback
```

World check: **18,839** walkable tiles reachable from the start (the locked Rosen House block is excluded until its gate opens); all 5 relays, the 11 outer NPCs, 7 vending machines, the tower console, all 8 jacks and 9 of 10 echoes are reachable on foot; echo `e10` in the vault is reachable only by blinking. The 5 Rosen House residents are reachable once the referral gate (and, for Pris, the Isidore-latched back room) is opened. `evolution.mjs` runs the daemon in a temporary copy with `EVOLVE_MOCK=1`, so it leaves the repo clean and doesn't touch any existing versions.

## Credits

Fonts: **IBM Plex Mono** (© IBM, SIL OFL 1.1), **VT323** (© VT323 Project Authors, SIL OFL 1.1), **HL Symbols** (subset of DejaVu Sans Mono, Bitstream Vera / DejaVu license). Full notes in [`fonts/LICENSE.md`](fonts/LICENSE.md). Everything else is hand-built vanilla web code with no runtime dependencies.

<p align="center">
  <img src="docs/mark.svg" width="28" alt=""><br>
  <sub><i>Vesper-9 does not exist. Any resemblance to your city's night shift is intentional.</i></sub>
</p>
