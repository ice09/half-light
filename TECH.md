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
  press V / EVO / evolve [wish]  ──▶  POST /api/evolve  ──▶ validate ──▶  opencode run --standalone
  or first relay / all relays /            │  (schema, limits, JS compile,     --model opencode-go/deepseek-v4.1-flash
  noodle delivery / all tapes /            │   forbidden APIs)                              │
  any ending                               ▼                                                ▼
                                     lineage.json + _v(N+1)/index.html  ◀──  { name, summary_*,
                                           │  cumulative CSS + JS layers             ticker_*, css, js }
                                           ▼
  /_v(N+1)/?evo=1  ◀── redirect ──  served statically; save + language auto-resume
```

**What is `_v1`?** On the first successful evolution the daemon writes `_v1/index.html` next to `server.mjs` (gitignored). It starts from the fresh base `index.html` and injects a manifest (`window.__HL_EVOLUTION`), the cumulative CSS, and each layer's JS wrapped in `try/catch`. `_v2` contains `_v1`'s layer plus its own, and so on. Old versions stay served at `/_vN/`.

**What is `?evo=1`?** A client flag that makes the loaded version auto-resume the saved run immediately instead of waiting at the title screen. If there is no save, it stays on the title. The daemon ignores the query string.

### Triggers

| Trigger | Fires when |
| --- | --- |
| `manual` | `V`, the `EVO` chip, or `evolve [wish]` — optional free-text directive (up to 400 chars in the UI) |
| `first_relay` | The first carrier relay comes online |
| `all_relays` | All five relays are live |
| `side_done` | Mama's noodles reach K-0 at Pier 9 |
| `all_tapes` | The tenth echo tape is collected |
| `ending_open` / `ending_deal` / `ending_true` | An ending is reached; queued after you choose **Keep Wandering** (returning to title cancels it) |

Automatic triggers queue behind open overlays and fire after the dialogue or ending closes. Each trigger is remembered in the save (`flags.evoAuto`) so it won't loop forever. In `file://` or when the daemon is unreachable, auto-evolution is skipped/no-ops and the game keeps playing.

### API for mutation layers

Generated JS is validated as a function body and runs once after boot with `window.HALF_LIGHT_EVO`:

```js
HALF_LIGHT_EVO.on('relay', ({ id, count }) => { /* ... */ });
HALF_LIGHT_EVO.pick('English text', 'Deutscher Text');
HALF_LIGHT_EVO.log('A line in the terminal', 'EVO');
HALF_LIGHT_EVO.toast('A transient broadcast');
HALF_LIGHT_EVO.state;                    // live save state
HALF_LIGHT_EVO.manifest;                 // version, summary, ticker, lineage
HALF_LIGHT_EVO.api.addStyle('id', css);
HALF_LIGHT_EVO.api.addOverlay('id', html);
```

Events: `ready`, `start`, `step`, `district`, `relay`, `echo`, `blink`, `warp`, `scan`, `dialogue`, `interact`, `side`, `ending`, `overlay`, `langchange`, `milestone`, `evolutionStart`, `evolutionError`, `evolutionUnavailable`. Extra API helpers: `HALF_LIGHT_EVO.once`, `.lang`, `.version`, `.api.removeStyle`, `.api.removeOverlay`, `.api.root`, `.api.viewport`, `.api.grid`, `.api.logEl`.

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
| `EVOLVE_TIMEOUT_MS` | `240000` | Model call deadline (real calls can take 1–3 minutes) |
| `EVOLVE_MAX_VERSIONS` | `999` | Cap on generated versions |
| `EVOLVE_ROOT` | daemon folder | Alternative directory for versions and `lineage.json` |

### Auth

`server.mjs` does not store or read API keys itself. It spawns `opencode run` with the inherited environment, so either:

1. Sign in with an OpenCode Go account: `opencode auth login` → OpenCode, or
2. Pass a Console/Go API key when starting the daemon: `OPENCODE_API_KEY="..." node server.mjs`.

The key/account needs an active OpenCode Go entitlement; otherwise the provider rejects the request with 403. Never put the key in the browser client, URL, or committed files.

### Guardrails

Requests are size-limited and validated; model output is coerced to length limits, must compile as a function body, and is rejected if it includes closing `<style>`/`<script>` tags or forbidden APIs (`fetch`, `XMLHttpRequest`, `WebSocket`, `localStorage`, `document.cookie`, navigation, `eval`, `new Function`, …). CSS cannot reference external URLs. Invalid output gets one correction retry. Generated layers are still model-written code running in the game's origin, so run the daemon as a local tool you trust and inspect `_vN/` if you're curious.

A live daemon run against `opencode-go/deepseek-v4.1-flash` took ~169 s and produced a valid `_v1` layer that loaded with the saved state and no page errors; the default timeout was raised to 240 s afterward.

## Under the hood

```text
index.html          single-file build (open this)
server.mjs          self-modification daemon — static server + POST /api/evolve
src/shell.html      app shell + title markup
src/style.css       CRT design system, responsive + reduced-motion
src/game.js         world generator, content, i18n, evolution client, loop, audio, save, UI
fonts/              Plex 400/500/600 (Latin + German), VT323 Latin, HL Symbols (0.6em fallback)
build.mjs           inlines CSS, JS and fonts into index.html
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
node test/evolution.mjs    # EN/DE switch, mock daemon, _v1 redirect/auto-resume, auto milestone -> _v2
```

World check: **19,301** walkable tiles reachable from the start; all 5 relays, 11 NPCs, 7 vending machines, the tower console, all 8 jacks and 9 of 10 echoes are reachable on foot; echo `e10` in the vault is reachable only by blinking. `evolution.mjs` runs the daemon in a temporary copy with `EVOLVE_MOCK=1`, so it leaves the repo clean and doesn't touch any existing versions.

## Credits

Fonts: **IBM Plex Mono** (© IBM, SIL OFL 1.1), **VT323** (© VT323 Project Authors, SIL OFL 1.1), **HL Symbols** (subset of DejaVu Sans Mono, Bitstream Vera / DejaVu license). Full notes in [`fonts/LICENSE.md`](fonts/LICENSE.md). Everything else is hand-built vanilla web code with no runtime dependencies.

<p align="center">
  <img src="docs/mark.svg" width="28" alt=""><br>
  <sub><i>Vesper-9 does not exist. Any resemblance to your city's night shift is intentional.</i></sub>
</p>
