# OvenSelect — 30" Slide-In Steam-Bake Range Finder

A data-driven, standalone comparison tool for **~30" slide-in ranges with verified steam bake functionality** across **Induction**, **Gas / Dual Fuel**, and **Electric** cooktops.

- **Live site (Desktop, iPad & iPhone):** https://henrik-me.github.io/ovenselect/
- **Standalone offline build:** `npm run build` compiles everything into a single self-contained `dist/index.html` (~217 KB, zero external JS/CSS dependencies).

## Features

- **Cooktop selector:** Instant toggle between **All**, **Induction**, **Gas & Dual Fuel**, and **Electric** with live counts.
- **Verified Steam Bake focus:** Curated 18-model catalog (6 Induction, 6 Gas/Dual Fuel, 6 Electric) excluding steam-clean-only ovens, categorized by real steam mechanism:
  - *Moisture Plus (Automated Steam Injection)*
  - *Steam Bake (Removable Water Rack / Tray)*
  - *Steam Bake (Recessed Oven Floor)*
- **Dynamic filtering & multi-field sorting:** Filter by keyword, price range (with presets), steam type, max width, min oven capacity, brand, video availability, and every structured feature (`True Convection`, `Air Fry`, `Steam Roast`, `Stone-Baked Pizza`, `Bread Proof`, `Temp Probe`, `Bridge/Griddle`, `Wi-Fi`, `Physical Knobs`, `Dual Fuel`, etc.). Sort by price, oven capacity, max burner power, burner count, width, feature count, steam tier, or brand.
- **Card Grid & Sortable Spec Table:** Switch between visual cards (with inline **Front / Cooktop / Interior / Controls** thumbnail switcher) and a sticky-column sortable specification table.
- **Side-by-side comparison:** Compare 2–6 ranges with **"Show differences only"** toggle, dual Front + Cooktop photo headers, and automatic highlights for lowest price, largest capacity, highest power, and most features.
- **Photos, Videos, Dimensions & Retailer Links:** Full gallery lightbox, YouTube walkthroughs/reviews (embedded over HTTPS, automatic clickable thumbnail fallback over `file://`), exterior/cutout dimensions, personal notes (`localStorage` + JSON export), and direct buy links.

## Prerequisites

- **Git**
- **Node.js** v20+ (tested on Node v22; **zero npm dependencies required**)

## Local Setup & Commands

```bash
git clone https://github.com/henrik-me/ovenselect.git
cd ovenselect

# Validate data/ovens.json schema and 30" steam-bake invariants
npm run validate

# Validate schema + live-check every product image (200 OK) and YouTube video (oEmbed)
npm run check-links

# Compile the standalone single-file HTML into dist/index.html
npm run build

# Run automated schema and standalone build verification tests
npm test
```

After `npm run build`, open `dist/index.html` directly in any desktop browser, or serve `dist/` locally.

## Repository Structure

```text
ovenselect/
├── .github/workflows/
│   └── deploy-pages.yml   # Automated validate -> build -> test -> GitHub Pages deploy
├── data/
│   └── ovens.json         # Structured catalog of 18 verified ~30" steam-bake ranges
├── scripts/
│   ├── validate.mjs       # Schema validator and live image/YouTube link checker
│   ├── build.mjs          # Zero-dependency pre-rendering single-file HTML compiler
│   └── test.mjs           # Automated unit & build verification tests
├── src/
│   ├── template.html      # Semantic HTML shell with pre-rendered static fallback slot
│   ├── styles.css         # Responsive styles for Windows/Mac desktop, iPad, and iPhone
│   └── app.js             # Filtering, sorting, table view, comparison matrix & modals
├── dist/                  # Compiled standalone HTML output (gitignored)
├── package.json
└── README.md
```

## Adding or Updating Models

1. Edit `data/ovens.json` (follow the existing entry structure and `featureDefinitions` keys).
2. Run `npm run check-links` to verify schema rules, width bounds (`29.0"–30.75"`), image availability, and YouTube links.
3. Run `npm test` to rebuild `dist/index.html` and verify the output.
4. Push to `main` — GitHub Actions automatically validates, builds, tests, and publishes to GitHub Pages.

## Responsive Design, Email & iPad Notes

- **Windows / Mac Desktop:** Sticky left filter sidebar, multi-column card grid or full sortable spec table, and wide comparison matrix.
- **iPad (Portrait & Landscape):** Touch-friendly controls, slide-over filter drawer in portrait mode, 2-column card grid, and horizontally scrollable comparison tables with sticky model columns.
- **iPhone:** 2×2 cooktop selector, single-column cards, bottom-sheet modals, and swipeable comparison matrix.
- **Email & Offline HTML Fallback:** `scripts/build.mjs` pre-renders the full oven catalog HTML directly into `dist/index.html` at build time. Even in JS-disabled viewers (such as Apple Mail / iPadOS Quick Look attachment previews), all models, photos, specs, dimensions, and buy links remain visible. For full interactive filtering, comparison, and embedded YouTube videos on iPad/iPhone, share the **GitHub Pages URL**.

