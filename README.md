# OvenSelect — 30" Slide-In Steam-Bake Range Finder

A data-driven comparison tool for **~30" slide-in ranges with steam bake functionality** across **gas, electric, and induction** cooktops, compiled into a standalone single-file HTML page.

## Goals & Features

- **Cooktop selector:** Switch between Gas, Electric, and Induction.
- **Steam-bake focus:** Distinguishes true steam bake / steam assist from steam-clean-only ovens.
- **Dynamic filtering & multi-field sorting:** Filter by cooktop, brand, price, dimensions, and structured features; sort across specs and price.
- **Side-by-side comparison:** Select multiple models to compare specs, dimensions, and prices with difference highlighting.
- **Media & purchase links:** Multi-angle photos (oven, cooktop, interior, controls), video demos/reviews, exterior/cutout dimensions, and retailer links.

## Prerequisites

- **Git**
- **Node.js** (v22+ recommended) and **npm**

## Planned Structure

```text
ovenselect/
├── data/          # Structured appliance catalog (JSON)
├── scripts/       # Validation and standalone HTML build scripts
├── src/           # UI source (HTML template, CSS, JS/TS)
├── dist/          # Compiled standalone HTML output (gitignored)
└── README.md
```

## Email & iPad Compatibility Notes

- **Standalone HTML file:** Compiles CSS, JS, and product data into a single `.html` file that opens locally on desktop browsers (`file://`).
- **Pre-rendered fallback (progressive enhancement):** The build should pre-render the catalog HTML directly into the output file so that JS-disabled viewers (such as Apple Mail / iPadOS Quick Look attachment previews) still display all ovens, images, specs, prices, and clickable links.
- **iPad interactivity:** iPadOS Quick Look blocks JavaScript inside emailed `.html` attachments and restricts local `file://` execution. For full interactive filtering, sorting, comparison, and embedded YouTube videos on an iPad, host the compiled HTML via a URL (e.g., **GitHub Pages**) and email the link.
- **Email delivery:** Some corporate/webmail filters flag raw `.html` attachments containing `<script>` tags; zipping the file (`.zip`) or sending a hosted URL avoids attachment filtering.

## Setup

Setup and build commands will be expanded here as the project scaffold and build pipeline are added.
