import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateCatalog } from './validate.mjs';
import { build } from './build.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DATA_PATH = path.join(ROOT, 'data', 'ovens.json');
const DIST_HTML = path.join(ROOT, 'dist', 'index.html');

test('catalog passes strict schema validation across all cooktop and installation types', () => {
  const data = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
  const result = validateCatalog(data);
  assert.deepEqual(result.errors, [], `Validation errors: ${result.errors.join('; ')}`);
  assert.ok(result.counts.gas > 0, 'Expected at least 1 gas/dual-fuel model');
  assert.ok(result.counts.electric > 0, 'Expected at least 1 electric model');
  assert.ok(result.counts.induction > 0, 'Expected at least 1 induction model');
  assert.ok(result.installCounts['slide-in'] > 0, 'Expected slide-in ranges');
  assert.ok(result.installCounts.freestanding > 0, 'Expected freestanding ranges');
  assert.ok(result.installCounts['built-in'] > 0, 'Expected built-in steam ovens');
  for (const oven of data.ovens) {
    assert.ok(
      oven.dimensions.widthIn >= 28.0 && oven.dimensions.widthIn <= 30.75,
      `${oven.model} width ${oven.dimensions.widthIn}" out of ~30" range`
    );
    assert.equal(
      /downdraft/i.test(oven.name + ' ' + (oven.cooktop?.summary || '')),
      false,
      `${oven.model} should not be a downdraft model`
    );
  }
});

test('standalone HTML build compiles cleanly with default built-in exclusion and valid inline script', () => {
  build();
  assert.ok(fs.existsSync(DIST_HTML), 'dist/index.html should exist');
  const html = fs.readFileSync(DIST_HTML, 'utf8');
  const data = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));

  // No leftover template tokens
  assert.equal(/\{\{[A-Z0-9_]+\}\}/.test(html), false, 'Found unresolved template placeholder');

  // Truly standalone (no external stylesheet or script tags)
  assert.equal(/<link[^>]+rel=["']stylesheet["']/i.test(html), false, 'Should not depend on external CSS');
  assert.equal(/<script[^>]+src=/i.test(html), false, 'Should not depend on external JS');

  // Viewport & responsive iPad/iPhone breakpoints present
  assert.ok(html.includes('viewport-fit=cover'), 'Expected iOS/iPadOS viewport-fit=cover meta');
  assert.ok(html.includes('@media (max-width: 1024px)'), 'Expected iPad portrait breakpoint');
  assert.ok(html.includes('@media (max-width: 640px)'), 'Expected iPhone breakpoint');

  // Pre-rendered HTML includes ranges and filters out built-in ovens by default
  const cardsSection = html.match(/<div class="cards-grid" id="cards-grid">([\s\S]*?)<\/div>\s*<\/section>/);
  assert.ok(cardsSection, 'cards-grid container should exist');
  for (const oven of data.ovens) {
    const presentInPrerender = cardsSection[1].includes(`data-oven-id="${oven.id}"`);
    if (oven.installationType === 'built-in') {
      assert.equal(presentInPrerender, false, `Built-in ${oven.id} should be filtered out by default`);
    } else {
      assert.equal(presentInPrerender, true, `Range ${oven.id} should be pre-rendered`);
    }
  }

  // Embedded catalog JSON parses identically and includes all ranges + built-in models
  const jsonMatch = html.match(/<script id="catalog-data" type="application\/json">([\s\S]*?)<\/script>/);
  assert.ok(jsonMatch, 'Embedded catalog-data script tag should exist');
  const parsed = JSON.parse(jsonMatch[1]);
  assert.equal(parsed.ovens.length, data.ovens.length);

  // Inline app JS parses without syntax errors and keeps built-in off by default
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 1, 'Expected one inline application script block');
  assert.doesNotThrow(() => new Function(scripts[0][1]), 'Inline JS must parse cleanly');
  assert.ok(
    scripts[0][1].includes("DEFAULT_INSTALL_TYPES = ['slide-in', 'freestanding', 'pro-style']"),
    'Default install types should exclude built-in'
  );

  // Shareable deep-linking controls & logic included
  assert.ok(html.includes('id="btn-share-compare-tray"'), 'Expected tray Copy Link button');
  assert.ok(html.includes('id="btn-share-compare-modal"'), 'Expected comparison modal Copy Comparison Link button');
  assert.ok(html.includes('id="btn-share-detail-modal"'), 'Expected detail modal Copy Link button');
  assert.ok(scripts[0][1].includes('applyInitialDeepLink()'), 'Expected deep-link bootstrap on page load');
});
