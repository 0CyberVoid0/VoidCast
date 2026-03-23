# ◈ VoidCast Theme System

VoidCast ships with 4 cyberpunk themes. Themes can be switched instantly via the ⚙ gear icon in the header.

---

## Themes

### Void Purple (Default)

| Token | Hex | Usage |
|---|---|---|
| black | `#05000a` | Deepest background |
| deep | `#0a0012` | Primary background |
| dark | `#110020` | Card/surface background |
| purple | `#2d1b69` | Accent surfaces |
| violet | `#7b2dff` | Primary accent |
| glow | `#9945ff` | Glow effects |
| gray | `#8580a0` | Subtext |
| cyan | `#00ffd5` | Secondary accent |
| highlight | `#ff00aa` | Chat highlight / special |

### Neon Toxin

| Token | Hex | Usage |
|---|---|---|
| black | `#000a04` | Deepest background |
| deep | `#001208` | Primary background |
| dark | `#002010` | Card/surface background |
| purple | `#0a4d2e` | Accent surfaces |
| violet | `#00ff88` | Primary accent |
| glow | `#39ff8e` | Glow effects |
| gray | `#80a090` | Subtext |
| cyan | `#00ffd5` | Secondary accent |
| highlight | `#ffcc00` | Chat highlight / special |

### Blood Circuit

| Token | Hex | Usage |
|---|---|---|
| black | `#0a0000` | Deepest background |
| deep | `#120004` | Primary background |
| dark | `#200008` | Card/surface background |
| purple | `#691b2d` | Accent surfaces |
| violet | `#ff2d5b` | Primary accent |
| glow | `#ff4570` | Glow effects |
| gray | `#a08085` | Subtext |
| cyan | `#ff8844` | Secondary accent |
| highlight | `#ffaa00` | Chat highlight / special |

### Ghost Wire

| Token | Hex | Usage |
|---|---|---|
| black | `#050508` | Deepest background |
| deep | `#0a0a10` | Primary background |
| dark | `#101018` | Card/surface background |
| purple | `#2a2a45` | Accent surfaces |
| violet | `#8888cc` | Primary accent |
| glow | `#aaaaee` | Glow effects |
| gray | `#808090` | Subtext |
| cyan | `#ccccff` | Secondary accent |
| highlight | `#ffffff` | Chat highlight / special |

---

## CSS Custom Properties

All theme colors are applied as CSS custom properties on `:root`:

```css
--void-black      /* Deepest background */
--void-deep       /* Primary background */
--void-dark       /* Card/surface background */
--void-accent     /* Accent surfaces (maps to theme "purple") */
--void-violet     /* Primary accent color */
--void-glow       /* Glow/emission effects */
--void-gray       /* Muted/subtext color */
--void-cyan       /* Secondary accent / text highlight */
--void-highlight  /* Chat highlight / special elements */
```

### Usage in CSS
```css
.my-element {
  background: var(--void-dark);
  color: var(--void-cyan);
  border-color: var(--void-violet);
  box-shadow: 0 0 10px var(--void-glow);
}
```

### Usage in Tailwind
```html
<div class="bg-void-dark text-void-cyan border-void-violet">...</div>
```

---

## Creating Custom Themes

1. Edit `frontend/src/lib/themes.ts`
2. Add a new theme object to the `themes` array:

```ts
{
  id: "my-theme",
  name: "My Theme",
  label: "My Theme",
  colors: {
    black: "#...",
    deep: "#...",
    dark: "#...",
    purple: "#...",
    violet: "#...",
    glow: "#...",
    gray: "#...",
    cyan: "#...",
    highlight: "#...",
  },
}
```

3. Rebuild the frontend: `npm run build`

**Tips:**
- Keep `black`, `deep`, `dark` as very dark background shades
- `violet` and `glow` should be vibrant — they're used for accents and emissions
- `gray` should be readable against dark backgrounds (aim for 4.5:1 contrast)
- Test with the theme switcher for live preview

---

<!-- Screenshot placeholders -->
<!-- ![Void Purple Theme](screenshots/theme-void-purple.png) -->
<!-- ![Neon Toxin Theme](screenshots/theme-neon-toxin.png) -->
<!-- ![Blood Circuit Theme](screenshots/theme-blood-circuit.png) -->
<!-- ![Ghost Wire Theme](screenshots/theme-ghost-wire.png) -->
