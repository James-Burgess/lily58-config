# Design System — Keys

Zen, TUI-flavoured interface for the local keyboard keymap editor.
Built on **Catppuccin Mocha**. One monospace face, flat surfaces, tiny
radii, colour only where it carries meaning, no eyebrows.

This document is the single source of truth for the visual language.
When a style conflicts with it, the style is wrong.

---

## 0. Philosophy

- **Beautiful is better than ugly.** Quiet, calm, deliberate.
- **Flat is better than nested.** No gradients, no shadows, no blur, no
  depth tricks. Surfaces are distinguished by tone, not elevation.
- **Colour is meaning.** Every hue maps to a behaviour class or a state.
  Decoration never borrows a semantic colour.
- **Text first.** The editor is a tool for a craftsperson. It reads like a
  terminal: lowercase, monospace, dense but breathable.
- **No eyebrows.** No tiny uppercase tracked labels above sections. Section
  titles are plain lowercase text.
- **Small radii.** 4 px default, 6 px for dialogs. Nothing round except
  status dots and badges.
- **One face.** JetBrains Mono everywhere, including buttons and inputs.

---

## 1. Style architecture

Three stylesheets plus one inline page. Load order on editor pages:

1. `editor/shared/theme.css` — Catppuccin Mocha tokens + base zen skin
   (loaded first; the reusable design system).
2. `editor/shared/editor.css` — editor-specific structure/layout only
   (loaded second; overrides base where needed).
3. `editor/shared/firmware.css` — firmware panel (loaded last; uses host
   tokens).

`editor/landing.html` carries its own inline `<style>` that duplicates a
subset of the above. It should be migrated to the shared files (see §11).

### Ownership

| File | Owns | Must not contain |
|---|---|---|
| `editor.css` | Box model, display, grid/flex layout, spacing, responsive breakpoints, base element resets. | Colour values, gradients, shadows, font-family overrides, radii beyond tokens. |
| `theme.css` | Design tokens (`:root`), colour, typography, radii, the zen skin overrides (sidebar, header, keys, panels, dialogs, inspector, firmware overrides), motion. | Layout geometry that belongs to `editor.css`. |
| `firmware.css` | Firmware panel layout + its own component geometry. | Its own colour palette — consume `var(--…)` host tokens only. |
| `landing.html` inline | Page-specific layout only. | Any colour or token redefinition. |

### Overlap rule

`theme.css` is the **skin**; `editor.css` is the **skeleton**. A property
should live in exactly one of them. Where both currently define the same
selector (`.key`, `.panel`, `.status`, …), the skeleton keeps geometry and
the skin keeps colour, border, radius, shadow. Values in `editor.css` that
duplicate a skin concern are to be deleted, not "kept for safety".

---

## 2. Tokens

All tokens are defined in `theme.css :root` and map the editors' legacy
names onto Catppuccin Mocha. New code must use these names, never hex.

### 2.1 Catppuccin Mocha palette

```
--rosewater  #f5e0dc   --flamingo   #f2cdcd   --pink       #f5c2e7
--mauve      #cba6f7   --red        #f38ba8   --maroon     #eba0ac
--peach      #fab387   --yellow     #f9e2af   --green      #a6e3a1
--teal       #94e2d5   --sky        #89dceb   --sapphire   #74c7ec
--blue       #89b4fa   --lavender   #b4befe
--ctp-text   #cdd6f4   --subtext1   #bac2de   --subtext0   #a6adc8
--overlay2   #9399b2   --overlay1   #7f849c   --overlay0   #6c7086
--surface2   #585b70   --surface1   #45475a   --surface0   #313244
--base       #1e1e2e   --mantle     #181825   --crust      #11111b
```

### 2.2 Semantic tokens (use these in components)

```
--bg        var(--base)        page background
--bg-2      var(--mantle)      raised surface (sidebar, inspector)
--panel     var(--mantle)      panel background
--panel-2   var(--surface0)    control background
--border    var(--surface0)    default border
--border-2  var(--surface1)    stronger border
--text      var(--ctp-text)     primary text
--muted     var(--subtext0)     secondary text
--faint     var(--overlay0)     tertiary / disabled text
--accent    var(--mauve)       primary accent (interactive)
--accent-2  var(--mauve)       accent hover
--ok        var(--green)       success
--warn      var(--yellow)      caution
--error     var(--red)         danger / error
--key-bg    var(--surface0)    keycap background
--key-edge  var(--surface1)    keycap border
--key-text  var(--ctp-text)    keycap text
--shadow    none               (no shadows in zen)
--mono      'JetBrains Mono', 'Berkeley Mono', 'SF Mono', ui-monospace,
            SFMono-Regular, Menlo, Consolas, monospace
--radius    4px
```

### 2.3 Firmware tokens

`firmware.css` exposes `--fw-*` variables that default to the host tokens
with hex fallbacks for non-themed pages. On themed pages they resolve to
the Mocha tokens. Prefer the host tokens (`--panel`, `--accent`, …) in new
firmware markup; the `--fw-*` layer exists only for portability.

### 2.4 Layout constants

```
--bar       34px   config switcher bar height
sidebar     188px  (theme override; 200px in skeleton)
inspector   clamp(360px, 30vw, 460px)
status      left 212px, right 28px, bottom 16px
```

---

## 3. Typography

- **Family:** `var(--mono)` everywhere. No sans-serif anywhere, including
  `body`, `button`, `input`, `select`, `textarea`, `code`, `kbd`.
- **Base size:** 13 px, line-height 1.55.
- **Weights:** 400 (body), 500 (names), 700 (titles / primary buttons).
  Avoid 600; the theme normalises to 500/700.
- **Case:** lowercase by default for UI chrome (`text-transform: lowercase`
  on `h1`, `.nav-item`, `button`, `.layer-name`, `.dlg-head h3`, …).
  Key labels keep their natural case.
- **Ligatures:** `font-variant-ligatures: none`.
- **Letter spacing:** 0 for headings. Uppercase tracking (`0.5px`–`0.6px`)
  is permitted only for the firmware method badge and keycap code labels,
  and should be removed where possible.
- **Selection:** `background: color-mix(in srgb, var(--mauve) 35%, transparent)`.

---

## 4. Colour & meaning

Colour is never decorative. The mapping is fixed:

| Token | Meaning |
|---|---|
| `--mauve` / `--accent` | Primary interaction: active nav, focus ring, editing key, primary button. |
| `--green` / `--ok` | Success, built firmware, mouse keys. |
| `--yellow` / `--warn` | Caution, stale/out-of-date, power keys. |
| `--red` / `--error` | Danger, remove, error states. |
| `--peach` | Code text, hold-tap keys. |
| `--blue` | Modifier keys. |
| `--teal` | Bluetooth keys. |
| `--pink` | Hold-tap. |
| `--sky` | Word keys. |
| `--maroon` | Light keys. |

Surfaces: `--base` (page) → `--mantle` (sidebar/panel) → `--surface0`
(control) → `--surface1` (border/hover). Never invent a new surface tone.

---

## 5. Layout

- **App grid:** `188px 1fr auto` — sidebar, content, inspector.
- **Config bar:** sticky top, 34 px, `--crust` background, holds config
  switcher links.
- **Sidebar / inspector:** sticky, top offset by `--bar`, height
  `calc(100vh - var(--bar))`.
- **Header:** sticky below the bar, no border, no backdrop blur.
- **Main:** `padding: 18px 28px 90px`.
- **Status toast:** fixed bottom strip, `--crust` background, 1 px border.
- **Responsive:** single column below 760 px; sidebar becomes a horizontal
  strip, inspector becomes a full-screen overlay.

No gradients on `body`. No radial backgrounds.

---

## 6. Components

### 6.1 Buttons

- Transparent background, 1 px `--surface1` border, `--radius`, lowercase.
- Hover: `--surface0` background, `--surface2` border, `--text` colour.
- No `translateY` on press (flat). Disabled: 0.35 opacity.
- `.primary`: `--mauve` fill, `--crust` text, bold. Hover → `--lavender`.
- `.icon-btn`: 28×28, no padding.
- `.fw-btn`, `.fw-btn.primary`, `.fw-btn.danger`: firmware-panel variants;
  prefer the base `button` classes where possible.

### 6.2 Keys (keycaps)

Behaviour class sets `--c`; surface and border derive from it.

- Base: `--surface0` background, `--surface0` border, `--radius`, no shadow.
- Behaviour keys: 9 % tinted background, 30 % tinted border, coloured text.
- Transparent/trans/none/sys: `--mantle` background, muted text.
- Hover: `--mauve` border, 8 % mauve tint background, no transform.
- Editing/selected: `--mauve` border + 1 px ring, 14 % mauve tint.
- Empty slot: transparent, no border, disabled.

### 6.3 Panels & settings

- `.panel`: transparent, no border, no radius, no padding, max 680 px.
  (Settings live inline, not in cards.)
- `.setting`: 8/10 px padding, `--radius`. Hover → `--surface0`.
- Inputs/selects: `--mantle` background, `--surface0` border, `--radius`.
  Focus → `--mauve` border, no outline.

### 6.4 Dialogs

- Overlay: `rgba(17,17,27,0.8)`, no blur.
- Dialog: `--mantle` background, 1 px `--surface1`, 6 px radius, no shadow.
- Headings lowercase. No pop animation beyond a 0.14 s fade.

### 6.5 Status toast

- `--crust` background, 1 px `--surface1`, `--radius`.
- `.ok` → green border + text. `.error` → red.

### 6.6 Inspector

- Right panel, `--mantle` background, no left border.
- Preview cap, encoder, keycaps: `--base` background, 1 px `--surface0`.
- Tabs: bottom-border style, active tab mauve with mauve underline.
- Behaviour cards/pills: transparent, 1 px `--surface0`, no shadow;
  selected → 12 % mauve tint + mauve border.

### 6.7 Firmware panel

- Cards: transparent, 1 px `--surface0`, `--radius`.
- Badges: 2 px radius, outlined, no fill (ok/warn/off).
- Targets: 1 px `--surface0`, waiting/detected/working → mauve border, no
  glow.
- Log: `--crust` background, monospace.

### 6.8 Tooltip

- `--crust` background, `--subtext1` text, 1 px `--surface1`, `--radius`,
  no shadow, 11 px.

---

## 7. Behaviour colour palette (keys)

Each behaviour class sets `--c` and the surface/border/text derive from
it. The legend swatches (`.sw`) mirror these.

| Class | Token | Hue |
|---|---|---|
| `.mod` | `--blue` | blue |
| `.nav` | `--mauve` | mauve |
| `.layer` | `--peach` | peach |
| `.bt` | `--teal` | teal |
| `.power` | `--yellow` | yellow |
| `.holdtap` | `--pink` | pink |
| `.word` | `--sky` | sky |
| `.light` | `--maroon` | maroon |
| `.mouse` | `--green` | green |
| `.trans` / `.none` / `.sys` | `--surface2` | neutral |

---

## 8. Motion

- Durations: 0.10–0.14 s for UI, 0.18 s for view fade.
- Easing: `ease`.
- Reduced motion: `prefers-reduced-motion: reduce` disables all animation
  and transition.
- No transforms on hover/press except where the skeleton already had them
  (to be removed — see §11). Zen is still.

---

## 9. Accessibility

- Focus: 1 px `--mauve` outline, 2 px offset (`:focus-visible`).
- Inputs on focus: border → `--mauve`, no outline (the border carries it).
- Contrast: Mocha `--text` on `--base` / `--mantle` / `--surface0`.
- Reduced motion respected.
- Tooltips via `data-tip`, single floating element.

---

## 10. Zen rules (do / don't)

**Do**

- Use tokens, never hex, in component CSS.
- Keep one property owner per selector (skeleton vs. skin).
- Lowercase UI chrome.
- Flat surfaces: distinguish by tone.
- Let colour carry meaning only.

**Don't**

- Add gradients, shadows, blur, or elevation.
- Add uppercase tracked eyebrows.
- Use sans-serif anywhere.
- Invent new colours or surfaces.
- Duplicate a token in `editor.css` or `firmware.css`.
- Add `translateY` hover/press motion.
- Round corners beyond 6 px.

---

## 11. Overlap cleanup (action items)

The current codebase has styles crossed over between `editor.css`,
`theme.css`, `firmware.css` and `landing.html`. Resolve as follows:

1. **`editor.css`** — delete every colour, gradient, shadow, font-family
   and radius value that `theme.css` already defines. Keep geometry,
   display, spacing, responsive rules. Remove the `--key-top` token
   (unused after flattening) and the `--shadow` usage.
2. **`theme.css`** — keep as the sole skin. Remove duplicate layout
   overrides that merely restate `editor.css` geometry where the skeleton
   already matches (e.g. `.app` grid columns are restated; keep only the
   zen-specific 188 px override or move it to the skeleton).
3. **`firmware.css`** — drop the `--fw-*` fallback hex values and the
   parallel `:hover`/`.primary` overrides that restate `theme.css`. Consume
   host tokens directly (`var(--panel)`, `var(--accent)`, …).
4. **`landing.html`** — remove the inline `<style>` colour block; link
   `theme.css` (and a minimal landing layout file or a shared landing
   stylesheet) instead. Reuse the shared tokens.
5. **`LAYER_COLORS`** in `shell.mjs` — hex values (`#6cb2ff`, …) should
   be derived from behaviour tokens or CSS variables; currently they bypass
   the theme. Either expose them as tokens or read from CSS.
6. **`editor.css` `.key` behaviour tints** — the gradient fills are
   overridden by `theme.css` but still shipped. Delete the gradient rules;
   keep only structural positioning (`.key` is `position: absolute`).
7. **Consolidate radii** — `editor.css` uses 7/8/9/10/12/14/16 px radii
   throughout; theme flattens to `--radius` (4 px) and 6 px. Remove the
   larger radii from the skeleton so components inherit the skin.

Status: items 1, 3, 4, 5, 6, 7 applied (skin properties removed from
`editor.css`/`firmware.css`, `landing.html` re-tokenised, imports reordered
to theme → editor → firmware, `LAYER_COLORS` now reads `--layer-*` tokens).
Item 2 (theme layout de-dup) remains. The design itself is settled in
§0–§10.
