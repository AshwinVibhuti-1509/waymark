# WAYMARK — Physical Signage Design Specification (WM-01D)

## 1. Design Philosophy

The WAYMARK physical signage language draws from **architectural wayfinding** (clear spatial hierarchy, approach-dependent directional logic), **Swiss International Typographic Style** (strict grid alignment, grotesque sans-serif clarity, left-aligned scanning), and **temporary exhibition graphics** (fast printing on standard ISO office/plotter paper without specialized fabrication).

Every sign is treated as a **compiled artifact** of the venue graph: it displays only verified labels, explicit accessibility badges, revision metadata, and stable face/node identifiers so floor volunteers can audit, hang, and replace individual sheets without ambiguity.

## 2. Visual System Standards

### Typography
- **Primary Typeface**: Neo-grotesque / geometric sans-serif (`Helvetica Neue`, `Inter`, or `Liberation Sans` fallback for offline PDF/SVG printing).
- **Monospace Metadata**: `JetBrains Mono`, `Consolas`, or system `monospace` for Face IDs, Node IDs, Revision numbers, and mounting specifications.
- **Minimum Viewing Legibility** (at 25 mm cap-height per 10 m viewing distance rule):
  - Primary destination labels on A3 directional signs: `34–42 pt` Bold (`~12–15 mm` cap height, legible from `4–6 m`).
  - Destination confirmation headers on A4 signs: `56–64 pt` ExtraBold (`~20–22 mm` cap height, legible from `8–10 m`).
  - Secondary building/floor qualifiers: `16–18 pt` Medium.
  - Revision / Face ID footer: `11–13 pt` Monospace (for organizer verification at arm's length).

### High-Contrast Color Palette (WCAG AAA / Print-Safe)
| Role | Hex | Usage | Contrast Pair |
| :--- | :--- | :--- | :--- |
| **Ink Primary** | `#111111` | Primary text, arrow blocks, header bars | `#FFFFFF` (`18.9:1`) |
| **Paper Surface** | `#FFFFFF` | Sign body background (low toner consumption) | `#111111` (`18.9:1`) |
| **Waymark Signal Amber** | `#F59E0B` | Event eyebrow, "You Are Here" floor badge, destination edge stripe | `#111111` (`9.4:1`) |
| **Step-Free Sky Blue** | `#0284C7` | Confirmed step-free badges and lift/ramp headers | `#FFFFFF` (`4.55:1` large bold) |
| **Closure Alert Crimson** | `#B91C1C` | Temporary closure headers and detour alert frames | `#FFFFFF` (`6.5:1`) |
| **Neutral Structural Rule** | `#E4E4E7` / `#F4F4F5` | Row dividers, metadata footers, reserved QR placeholder zones | `#3F3F46` (`9.2:1`) |

> **Monochrome Print Fallback**: All semantic states use explicit text labels (`STEP-FREE`, `CORRIDOR CLOSED`, `L1`, `G`) and distinct structural borders so every sign remains 100% legible even when printed in black-and-white laser print.

## 3. Consistent Arrow Semantics

Arrows are enclosed in high-contrast square `#111111` tiles with crisp `#FFFFFF` strokes and map directly to `RelativeTurn` in `src/contracts/units.ts`:

| `RelativeTurn` | Arrow Orientation | Meaning to Approaching Visitor |
| :--- | :--- | :--- |
| `straight` | Vertical Up (`↑`) | Continue straight ahead (never "go upstairs"; floor changes always carry explicit `L1`/`G` + `LIFT`/`STAIRS`/`RAMP` text). |
| `slight-left` / `slight-right` | `45°` Up-Left (`↖`) / Up-Right (`↗`) | Bear left or right at a fork. |
| `left` / `right` | Horizontal Left (`←`) / Right (`→`) | Turn 90° left or right at this junction. |
| `sharp-left` / `sharp-right` | `135°` Down-Left (`↙`) / Down-Right (`↘`) | Sharp turn back-left or back-right. |
| `u-turn` | Reversing Hook (`↩`) | Turn around (used primarily on closure/detour notices). |

**Row Ordering Rule**: Directional rows are stacked top-to-bottom in scanning priority: **Straight (`↑`) → Left (`↖`, `←`) → Right (`↗`, `→`) → Down/Back (`↩`)**.

## 4. QR Code Reservation Policy (No Decorative QR Codes)

- **Strict Prohibition**: Static design templates and documentation specimens must **never** include fake, decorative, or placeholder-encoded QR matrices that look scannable.
- **Explicit Reserved Zone**: Every sign template that carries a checkpoint or notice QR code defines a dashed bounding box labeled `RESERVED QR PAYLOAD ZONE` specifying:
  - Minimum physical print size: **60 × 60 mm** (checkpoint signs) or **45 × 45 mm** (directories).
  - Quiet zone: **>= 4 modules** (minimum **8 mm** clear border around the matrix).
  - Error correction target when populated by WAYMARK Studio: **Level M or Q** (`qrcode` package in `package.json`).
  - Only WAYMARK Studio may populate this box at export time with a verified `waymark` checkpoint URL/payload.

## 5. Sign Types, Print Dimensions & Mounting Recommendations

Six SVG specimens implementing these exact rules are bundled in `docs/wm-01d/signage-specimens/`:

| Sign Type | Specimen File | ISO Print Format | Physical Size | Mounting Height (Centerline) | Placement Rule |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1. Directional Sign** | `sign-directional.svg` | **A3 Landscape** | `420 × 297 mm` | `1500 mm` above floor | Perpendicular to the visitor's `Approach` heading at junctions (`n-north-east-jct`, `n-plaza-hub`, etc.). |
| **2. Floor-Transition Sign** | `sign-floor-transition.svg` | **A4 Portrait** | `210 × 297 mm` | `1450 mm` above floor | Directly beside lift call buttons, ramp entries, and stairwell doors (`n-east-lift-0`, `n-north-ramp-0`). |
| **3. Destination Confirmation** | `sign-destination.svg` | **A4 Landscape** | `297 × 210 mm` | `1550 mm` above floor | Adjacent to room/hall entry door frame (`dest-hack-arena`, `dest-workshop-alpha`, etc.). |
| **4. Checkpoint Sign** | `sign-checkpoint.svg` | **A4 Portrait** | `210 × 297 mm` | `1350–1400 mm` (wheelchair-accessible scan height) | At each `Checkpoint` node oriented to match `checkpoint.facing` (`cp-registration`, `cp-main-gate`, etc.). |
| **5. Building Directory** | `sign-directory.svg` | **A1 or A2 Portrait** | `594 × 841 mm` (A1) / `420 × 594 mm` (A2) | `1450 mm` above floor | Main building foyers (`n-north-atrium`, `n-east-foyer`, `n-south-foyer`). |
| **6. Temporary Closure Notice** | `sign-closure.svg` | **A4 Portrait** | `210 × 297 mm` | `1400 mm` on stanchion / barrier tape | Posted at both ends of a closed edge (`n-north-east-jct` and `n-east-west-door` in Scenario D). |

### Recommended Print Materials (Temporary Events)
- **Indoor walls/glass**: `170–200 gsm` matte uncoated paper (eliminates overhead fluorescent glare) affixed with removable painter's tape or acrylic sign sleeves.
- **Outdoor Central Plaza**: Laminated `200 gsm` matte pouch on weighted A-frame stands or rigid 5 mm foamboard.
