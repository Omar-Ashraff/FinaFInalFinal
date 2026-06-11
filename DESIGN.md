# Design

Captured from `frontend/src/index.css` and the CSS-module components. All values are live tokens; edit there, not here.

## Theme

Dual theme via `[data-theme]` attribute on `<html>`, persisted in `localStorage` (`markestate_dark_mode`). Light is the default. Both themes use warm-tinted neutrals (brown/sand undertones), never pure gray.

## Color

| Role | Light | Dark |
|---|---|---|
| Accent (teal) | `#0E8B8B` | `#10B8B8` |
| Accent light | `#0FAAAA` | `#14D4D4` |
| Accent dim (fills) | `rgba(14,139,139,0.12)` | `rgba(16,184,184,0.14)` |
| Accent text | `#0A6B6B` | `#10B8B8` |
| Background | `#FFFFFF` | `#0C0C0C` |
| Background mid | `#F7F4F0` | `#141414` |
| Card | `#FAFAF8` | `#1C1C1C` |
| Text primary | `#1A1410` | `#EDE9E3` |
| Text secondary | `#5A4A3A` | `#B8A898` |
| Text muted | `#8A7A6A` | `#7A6E64` |
| Border | `rgba(196,180,154,0.3)` | `rgba(255,255,255,0.08)` |

Color strategy: **restrained**. Teal accent stays ≤10% of any screen; carries status, links, primary buttons, and active states. Success `#059669`-family, warning `#D97706`-family, error `#e53e3e`-family appear in small badges only.

## Typography

- **Display / headings**: `'Bebas Neue', sans-serif`, wide letter-spacing (`0.08–0.12em`), often uppercase. Used for page titles ("RUN THE PIPELINE") and brand marks.
- **Body / UI**: `'DM Sans', 'Helvetica Neue', sans-serif`. Sizes in px: 10 (chips/labels, uppercase + letter-spaced), 11–12 (secondary), 13–14 (body), 16+ (emphasis).
- Hierarchy comes from the Bebas/DM Sans contrast plus weight (400/600/700), not from many size steps.

## Spacing & Layout

- Page containers: max-width 960–1200px, centered, `padding: 80px 24px`.
- Card padding: 14–18px. Gaps: 6/8/12/16/18px.
- Border radius is small and squared: 2–4px (chips may use 10–12px pills). No large rounded corners.

## Components

- **Cards**: 1px `var(--border)` border, `var(--bg-card)` fill, 3–4px radius. Accent via a 3px left border on featured items (legacy pattern; do not extend it to new components).
- **Buttons**: primary = solid `var(--accent)` white text; secondary = transparent with 1px border, muted text. Small sizes (font 10–12px, padding 4–12px).
- **Status chips**: 10px uppercase text, dim tinted background, pill radius.
- **Navbar**: sticky, translucent `var(--bg-nav)`, brand mark = 20px teal square with "M".
- **Footer**: brand mark + "Multi-Agent Marketing Framework · NGU 2025".

## Motion

- Theme transition: `background 0.3s ease, color 0.3s ease` on body.
- Shared keyframes: `shimmerSlide` (loading shimmer), `pulseGlow` (live status dots).
- Pipeline progress animates step-by-step; keep durations 150–300ms, ease-out.

## Voice

Analyst voice: concise, data-first, no exclamation marks. Labels in Title Case or UPPERCASE (chips); messages in sentence case.
