import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateCatalog } from './validate.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DATA_PATH = path.join(ROOT, 'data', 'ovens.json');
const TEMPLATE_PATH = path.join(ROOT, 'src', 'template.html');
const STYLES_PATH = path.join(ROOT, 'src', 'styles.css');
const SCRIPT_PATH = path.join(ROOT, 'src', 'app.js');
const DIST_DIR = path.join(ROOT, 'dist');
const OUT_FILE = path.join(DIST_DIR, 'index.html');

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtPrice(val) {
  if (typeof val !== 'number' || Number.isNaN(val)) return '—';
  return '$' + val.toLocaleString('en-US', { maximumFractionDigits: 0 });
}

function fmtIn(val) {
  if (typeof val !== 'number' || Number.isNaN(val)) return '—';
  return Number(val.toFixed(3)).toString() + '"';
}

function cooktopLabel(type) {
  if (type === 'induction') return 'Induction';
  if (type === 'gas') return 'Gas';
  if (type === 'electric') return 'Electric';
  if (type === 'built-in') return 'Built-In (Any Cooktop)';
  return type;
}

function installLabel(type) {
  if (type === 'slide-in') return 'Slide-In';
  if (type === 'freestanding') return 'Freestanding';
  if (type === 'pro-style') return 'Pro-Style';
  if (type === 'built-in') return 'Built-In';
  return type;
}

/**
 * Pre-renders default floor-standing range cards directly into the HTML
 * (Built-In ovens are filtered out by default) so even JS-disabled viewers
 * display all default ranges, photos, specs, dimensions, and buy/video links.
 */
function prerenderCards(catalog) {
  const features = catalog.featureDefinitions || [];
  const sorted = catalog.ovens
    .filter((o) => o.installationType !== 'built-in')
    .sort((a, b) => a.price.street - b.price.street);

  return sorted
    .map((oven) => {
      const frontImg = oven.images.find((i) => i.category === 'front') || oven.images[0];
      const cooktopImg = oven.images.find((i) => i.category === 'cooktop') || oven.images[1];
      const enabledFeatures = features.filter((f) => oven.features[f.key]);
      const msrpHtml =
        oven.price.msrp && oven.price.msrp > oven.price.street
          ? `<div class="card-msrp">MSRP ${fmtPrice(oven.price.msrp)}</div>`
          : '';

      return `
      <article class="oven-card" data-oven-id="${esc(oven.id)}">
        <div class="card-media">
          <div class="card-badges-top">
            <span class="cooktop-badge cooktop-badge-${esc(oven.cooktopType)}">${esc(cooktopLabel(oven.cooktopType))}</span>
            <span class="install-badge">${esc(installLabel(oven.installationType))}</span>
            ${oven.dualFuel ? '<span class="dual-fuel-badge">Dual Fuel</span>' : ''}
          </div>
          <div class="card-main-photo-wrap">
            <img class="card-main-photo" src="${esc(frontImg ? frontImg.url : '')}" alt="${esc(oven.brand + ' ' + oven.model)}" loading="lazy" referrerpolicy="no-referrer">
          </div>
          ${
            cooktopImg
              ? `<div class="card-thumbs">
                  <span class="thumb-btn active"><img src="${esc(frontImg.url)}" alt="Front" loading="lazy" referrerpolicy="no-referrer"><span>front</span></span>
                  <span class="thumb-btn"><img src="${esc(cooktopImg.url)}" alt="Cooktop" loading="lazy" referrerpolicy="no-referrer"><span>${esc(cooktopImg.category)}</span></span>
                  ${oven.videos && oven.videos.length ? `<a class="video-pill-btn" href="${esc(oven.videos[0].url)}" target="_blank" rel="noopener noreferrer">▶ Video</a>` : ''}
                </div>`
              : ''
          }
        </div>
        <div class="card-body">
          <div class="card-header-row">
            <div>
              <div class="card-brand-model">${esc(oven.brand)} <span class="model-code">${esc(oven.model)}</span></div>
              <h3 class="card-title">${esc(oven.name)}</h3>
            </div>
            <div class="card-price-block">
              <div class="card-price">${fmtPrice(oven.price.street)}</div>
              ${msrpHtml}
            </div>
          </div>
          <div class="steam-box">
            <div class="steam-box-title">♨ ${esc(oven.steam.typeLabel)}</div>
            <div class="steam-box-desc">${esc(oven.steam.summary)}</div>
          </div>
          <div class="specs-grid">
            <div class="spec-cell">
              <span class="spec-cell-label">Capacity</span>
              <span class="spec-cell-val">${oven.dimensions.ovenCapacityCuFt} cu. ft.</span>
            </div>
            <div class="spec-cell">
              <span class="spec-cell-label">Width</span>
              <span class="spec-cell-val">${fmtIn(oven.dimensions.widthIn)}</span>
            </div>
            <div class="spec-cell">
              <span class="spec-cell-label">Max Power</span>
              <span class="spec-cell-val">${esc(oven.cooktop.maxPowerLabel)}</span>
            </div>
          </div>
          <div class="dims-line">
            <strong>Size:</strong> ${fmtIn(oven.dimensions.widthIn)} W × ${fmtIn(oven.dimensions.heightIn)} H × ${fmtIn(oven.dimensions.depthWithHandleIn)} D • ${oven.cooktop.burnerCount} burners
          </div>
          <div class="feature-pills">
            ${enabledFeatures.map((f) => `<span class="feature-pill">${esc(f.label)}</span>`).join('')}
          </div>
          <div class="retailer-row">
            ${oven.retailers
              .map(
                (r) =>
                  `<a class="retailer-link" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${esc(r.name)}${typeof r.price === 'number' ? ' <strong class="retailer-price">' + fmtPrice(r.price) + '</strong>' : ''} ↗</a>`
              )
              .join('')}
          </div>
        </div>
      </article>`;
    })
    .join('\n');
}

export function build() {
  const catalog = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
  const { errors, counts, installCounts, total } = validateCatalog(catalog);
  if (errors.length > 0) {
    console.error('Build aborted due to catalog validation errors:');
    for (const e of errors) console.error('  -', e);
    process.exit(1);
  }

  const template = fs.readFileSync(TEMPLATE_PATH, 'utf8');
  const styles = fs.readFileSync(STYLES_PATH, 'utf8');
  const script = fs.readFileSync(SCRIPT_PATH, 'utf8');

  const rangeCount = total - (installCounts['built-in'] || 0);
  const dualFuelCount = catalog.ovens.filter((o) => o.cooktopType === 'gas' && o.dualFuel).length;
  const gasOnlyCount = counts.gas - dualFuelCount;
  // Escape < sequences safely when embedding JSON inside a script tag
  const safeJson = JSON.stringify(catalog).replace(/</g, '\\u003c');

  const html = template
    .replaceAll('{{TITLE}}', () => esc(catalog.metadata.title))
    .replaceAll('{{TOTAL_COUNT}}', () => String(total))
    .replaceAll('{{RANGE_COUNT}}', () => String(rangeCount))
    .replaceAll('{{COUNT_INDUCTION}}', () => String(counts.induction))
    .replaceAll('{{COUNT_GAS_ONLY}}', () => String(gasOnlyCount))
    .replaceAll('{{COUNT_DUAL_FUEL}}', () => String(dualFuelCount))
    .replaceAll('{{COUNT_ELECTRIC}}', () => String(counts.electric))
    .replaceAll('{{COUNT_BUILTIN}}', () => String(installCounts['built-in'] || 0))
    .replaceAll('{{LAST_UPDATED}}', () => esc(catalog.metadata.lastUpdated))
    .replace('{{STYLES}}', () => styles)
    .replace('{{PRERENDERED_CARDS}}', () => prerenderCards(catalog))
    .replace('{{CATALOG_JSON}}', () => safeJson)
    .replace('{{SCRIPT}}', () => script);

  fs.mkdirSync(DIST_DIR, { recursive: true });
  fs.writeFileSync(OUT_FILE, html, 'utf8');

  const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
  console.log(`Built standalone HTML: ${OUT_FILE} (${kb} KB, ${total} ranges)`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  build();
}
