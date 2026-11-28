# CHROMA

**A build-free, browser-based color palette studio with OKLCH color science, CIEDE2000 movie-palette matching, Matter.js gradient tags, and an interactive honey-fluid background.**

CHROMA turns 1–8 input colors into a complete working palette system: monochromatic ramps, analogous explorations, a 36-type gradient lab, optimization passes, cinematic matches, application scenarios, and ready-to-use interface themes. Everything runs locally in the browser — no framework, no build step, no CDN, no backend. Matter.js is vendored locally for the gradient physics.

The UI copy is currently in Chinese; the project structure and documentation are English-first.

![CHROMA hero](preview/desktop-hero.png)
![PNG palette export](preview/palette.png)

## Why CHROMA

Most palette generators stop at “here are some colors that look nice together.” CHROMA treats color as a system:

- **A real color model** — OKLCH for perceptual lightness, chroma, and hue, with automatic sRGB gamut mapping.
- **A real anchor rule** — the first input color is never silently altered. In cinematic matching it is preserved byte-for-byte as a HEX value.
- **A real film reference** — 180 movie/scene palettes, matched with CIEDE2000 rather than naive RGB distance.
- **A real interface layer** — the generated colors are also rendered as interface themes, application scenes, copy-ready HEX values, and per-palette PNG cards.
- **A quiet, tactile background** — a neutral honey-fluid field with a localized accent spotlight, not a full-screen rainbow.

## Highlights at a glance

| Area | What it does |
| --- | --- |
| Input | 1–8 HEX colors, comma/space separated, with presets, randomizer, and a flip-card HSV hue-ring + SV-square picker in the base-color card |
| Monochromatic | Five-step tonal ramps per input color |
| Analogous | Mind-map explorer with wide, forward, backward, narrow, and soft-highlight branches |
| Gradients | 36 types in 5 groups: foundational, fluid/optical, material/light, atmosphere/texture, digital/geometry; Matter.js gravity tags |
| Harmonizer | Three coordinated alternatives with a harmony score and one-click apply |
| Cinematic | 180 film/scene palettes, CIEDE2000 matching, up to 3 results, exact anchor preservation |
| Applications | Nine ranked use cases from 14 scene models, based on hue, lightness, chroma, and contrast |
| Interface themes | Light/dark site themes generated from the current accent |
| PNG export | Per-palette 1600×600 color card with five equal swatches and HEX values; every download gets a unique filename |
| Background | WebGL neutral honey fluid + pointer spotlight + native scrolling |
| Accessibility | Keyboard controls, focus states, responsive layout, reduced-motion support |

## Cinematic matching

The cinematic module is not a template that repaints the input color. It is a search against a fixed reference set:

1. Convert the user's colors from sRGB to **CIELAB** (D65).
2. Compare every selected color against every swatch in the reference set with **CIEDE2000**.
3. Use the first selected color as the **anchor**. It always keeps its exact HEX value — no hue, lightness, or saturation adjustment.
4. Rank reference palettes primarily by anchor distance, with a secondary term for the other selected colors.
5. Return up to **3 distinct films** whose anchor distance is within **ΔE2000 12**.
6. Preserve additional selected colors by writing them into distinct unused swatches when possible. The anchor always wins its nearest swatch.
7. If the anchor is farther than the threshold from every palette, show no film cards at all instead of forcing a misleading match.

Each result card shows:

- the matched film, year, and representative scene;
- the five-color film palette;
- a solid ring around the anchor swatch and dashed rings around other preserved input colors;
- the anchor's ΔE2000 value;
- per-swatch HEX copy and a single **Export PNG** action for that film palette.

The threshold is configurable in `cinematic.js`:

```js
const MATCH_THRESHOLD = 12;
const MATCH_LIMIT = 3;
```

### Reference data

- **30 core palettes** adapted from [filmpalettes](https://rdrr.io/github/enield/filmpalettes/), based on Esquire's “50 Iconic Films and Their Color Palettes.”
- **150 additional palettes** built from [heritage film palettes](https://github.com/exponential-decay/binary-numbers), supplementary filmpalettes entries, and curated classic-film color sets.
- Total: **180 palettes × 5 colors**.

Scene labels are representative rather than frame-exact. The color palettes are intended as a creative reference, not as a canonical color-grading spec.

![Cinematic matcher — dark](preview/cinematic-dark.png)
![Cinematic matcher — light](preview/cinematic-light.png)

## Gradient lab

The gradient section is a small physics playground rather than a static recipe list:

- **36 types across 5 consolidated groups**:
  - Foundation: linear, radial.
  - Fluid / Optical: freeform, liquid, mesh, aurora, wave, holographic, iridescent, prismatic, opal.
  - Material / Light: chrome, metallic, glass, neon, glow, solar, bloom, duotone, gradient overlay.
  - Atmosphere / Texture: dreamy, smoke, fog, ethereal, grainy, noise, halftone, dither.
  - Digital / Geometry: pixel, glitch, RGB, scanline, contour, pattern, geometric, gradient map.
- The left rail is a mind-map tree of the 5 groups; clicking a group swaps the right-hand tags and drops them from above.
- Tags drop in a randomized one-at-a-time sequence, each in a distributed lane, with restitution `0.5` for a visible bounce; friction `0.28` and sleeping keep the settled stacks from micro-jittering.
- Invisible walls on the bottom and both sides keep the tags inside the stage so they can stack.
- On desktop, the tags can be dragged and pushed with the mouse; Matter's mouse constraint handles collisions.
- On touch devices, Matter's drag constraint is not attached, so a finger can scroll the page from anywhere in the stage.
- The simulation pauses when the section is offscreen.
- A lower-fps loop runs on touch devices.
- Each tag is a frosted-glass DOM card: translucent gradient wash, refraction rim, specular glare, inner glass stroke, and centered type at the lower edge.
- Hovering a tag reveals a PNG export button in its top-right corner; it exports the card's gradient as a 1600×600 image (not a set of color chips) with a unique `chroma-gradient-*.png` filename.
- Hovering a tag also applies a 3D tilt of at most **15°** with a **800px** perspective; on pointer leave, the tilt returns over **0.4s**.
- Cards use compact Chinese titles and category labels; the text sits at the lower center of the card.

![Gradient gravity lab](preview/gradient-lab.png)

## The background

The background is intentionally separate from the palette data:

- A **WebGL honey-fluid field** rendered at a capped internal resolution.
- **Neutral by default** — the selected accent color is not poured across the whole page.
- On pointer movement, a small accent **spotlight** and a low-intensity local fluid drag appear.
- On pointer stop, the accent fades back to neutral.
- Slow, thick flow with soft ridge highlights; the fluid layer adds no procedural film grain.
- The fluid layer itself draws no grid, ripple rings, or cursor marker. A faint static page grid and a page-level grain texture remain as separate design surfaces.
- Light theme uses a light fluid field, never a black block.
- Scroll snapping is disabled so native wheel/touch momentum is not interrupted.
- The fluid pauses while the page is scrolling on all devices, not only touch.
- On touch devices the fluid renders at a lower internal resolution and 30 fps, and the fixed header blur, page grid, and page noise layers are removed.

## Color science

- **OKLCH** for perceptual color operations.
- sRGB **gamut mapping** by chroma reduction when an OKLCH color falls outside gamut.
- **CIELAB** conversion from sRGB for perceptual distance.
- **CIEDE2000** implementation for the cinematic matcher.
- HSL/HSB helpers for the photographic and cinematic-derived palettes.
- WCAG relative luminance and contrast ratio for readability and application scoring.
- Hue-circular averaging and standard deviation for the harmonizer's coordination score.

## Tech stack

- **HTML5 + CSS + vanilla JavaScript**
- **WebGL 1** for the interactive background
- **Matter.js 0.20** vendored locally for the gradient physics lab
- No npm install, no bundler, no CDN
- Matter.js is the only third-party runtime library
- No external fonts or icon packs
- Data is embedded as plain JavaScript arrays

## Getting started

Open the project directly:

```text
index.html
```

Or serve it locally:

```bash
git clone <your-repository-url>
cd chroma-lab
python -m http.server 8099
```

Then open:

```text
http://127.0.0.1:8099
```

No install or build command is required.

## Usage

- Enter HEX values (3- or 6-digit, comma/space separated, up to 8), then press Enter or click **Generate**.
- The first color is the primary/anchor color. Click another chip to promote it.
- Use the analogous explorer to switch the base color and inspect five branch recipes.
- Copy any swatch's HEX by clicking it.
- Use **HSV 取色** below the base-color chips: the liquid-glass card flips in 3D and enlarges into a hue ring with an inner saturation/value square. Its flowing border follows the selected color; drag the ring for hue, drag the square for saturation/value, then add the color.
- Click the image/PNG action on a palette card to download that card's palette as a 1600×600 color card: five equal swatches, each HEX on a dark strip below; filenames are unique so new exports never overwrite older ones.
- In the cinematic section, use **导出 PNG** on each matched film card.
- In the gradient lab, hover a tag and use the top-right button to export its gradient as a unique `chroma-gradient-*.png`; on touch devices, tap the same button and scroll freely inside the stage.
- Apply the harmonizer result back into the console with one click.
- Toggle light/dark interface themes from the interface section.
- `Ctrl / Cmd + Enter` generates.

## Project structure

```text
chroma-lab/
├── index.html          # Page structure and sections
├── styles.css          # Visual system, themes, responsive layout
├── matter.min.js       # Vendored Matter.js physics engine
├── app.js              # Color engine, palettes, UI interactions, PNG exports
├── cinematic.js        # Core film data + CIELAB / CIEDE2000 matcher
├── cinematic-extra.js  # 150 additional film/scene palettes
├── fluid.js            # WebGL honey-fluid background and pointer spotlight
├── preview/            # README screenshots
└── README.md
```

## Design notes

- The layout is built around a dark editorial surface with a warm accent and a cool secondary.
- Cards use restrained borders, local hover light, and subtle depth rather than heavy shadows.
- The cinematic section deliberately uses a shared input strip and up to three compact film cards, so the anchor relationship stays legible.
- Motion is used for feedback, not decoration: background fluid, card tilt, reveal, and copy confirmation.
- `prefers-reduced-motion` disables non-essential animation.

## Browser support

Recent versions of Chrome, Edge, Firefox, and Safari.

The UI works without WebGL; if a WebGL context is unavailable, the background canvas is removed rather than leaving a broken surface.

## Performance

- Cinematic matching is 180 × 5 CIEDE2000 comparisons per generation — negligible for a local static page.
- The background renders at a capped internal resolution and is paused when the tab is hidden.
- Touch devices use a lower-resolution, 30 fps fluid loop that skips GPU work during active scrolling.
- Scroll snapping is disabled and the fluid pauses during active scrolling, keeping wheel/touch scrolling responsive.
- No network requests are needed after the page loads.

## Constraints

- Static local data; there is no backend, account system, or persistence.
- Film scene labels are representative.
- The interface language is Chinese.
- The cinematic threshold and result limit are intentionally simple constants rather than user-facing controls.
- No license file is currently included; add one before redistributing the project.

## Credits

- Core film palette data adapted from [filmpalettes](https://rdrr.io/github/enield/filmpalettes/), based on Esquire's “50 Iconic Films and Their Color Palettes.”
- Additional heritage film palettes from [exponential-decay/binary-numbers](https://github.com/exponential-decay/binary-numbers).
- Color science references: OKLab/OKLCH by Björn Ottosson; CIEDE2000 by the CIE.
- [Matter.js](https://brm.io/matter-js/) by Liam Brummitt, MIT licensed, vendored as `matter.min.js`.
- Built as a self-contained front-end experiment. No affiliation with the films, studios, or palette sources referenced.

## Repository description

> A build-free color palette studio with OKLCH color science, CIEDE2000 movie-palette matching, Matter.js gradient tags, and an interactive honey-fluid WebGL background.

Suggested GitHub topics:

`color-palette` · `color-theory` · `oklch` · `ciede2000` · `webgl` · `vanilla-javascript` · `design-tools` · `cinema` · `frontend`
