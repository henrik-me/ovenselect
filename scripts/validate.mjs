import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_PATH = path.resolve(__dirname, '../data/ovens.json');

const VALID_COOKTOPS = new Set(['gas', 'electric', 'induction', 'built-in']);
const VALID_INSTALLATION_TYPES = new Set(['slide-in', 'freestanding', 'pro-style', 'built-in']);
const VALID_OVEN_FUELS = new Set(['gas', 'electric']);
const VALID_STEAM_TYPES = new Set([
  'combi-steam-plumbed',
  'combi-steam-tank',
  'steam-assist-tank',
  'moisture-plus',
  'steam-bake-tray',
  'steam-bake-oven-floor'
]);
const VALID_IMAGE_CATEGORIES = new Set(['front', 'cooktop', 'interior', 'controls', 'extra']);

function isHttpsUrl(str) {
  if (typeof str !== 'string') return false;
  try {
    const u = new URL(str);
    return u.protocol === 'https:';
  } catch {
    return false;
  }
}

export function validateCatalog(data) {
  const errors = [];
  const warnings = [];

  if (!data || typeof data !== 'object') {
    return { errors: ['Catalog root must be a JSON object.'], warnings };
  }

  if (!data.metadata || typeof data.metadata.title !== 'string') {
    errors.push('Missing metadata.title');
  }

  if (!Array.isArray(data.featureDefinitions) || data.featureDefinitions.length === 0) {
    errors.push('featureDefinitions must be a non-empty array');
  }

  const featureKeys = new Set();
  for (const def of data.featureDefinitions || []) {
    if (!def.key || !def.label || !def.category) {
      errors.push(`Invalid feature definition: ${JSON.stringify(def)}`);
      continue;
    }
    if (featureKeys.has(def.key)) {
      errors.push(`Duplicate feature key: ${def.key}`);
    }
    featureKeys.add(def.key);
  }

  if (!Array.isArray(data.ovens) || data.ovens.length === 0) {
    errors.push('ovens must be a non-empty array');
    return { errors, warnings };
  }

  const seenIds = new Set();
  const seenModels = new Set();
  const cooktopCounts = { gas: 0, electric: 0, induction: 0, 'built-in': 0 };
  const installCounts = { 'slide-in': 0, freestanding: 0, 'pro-style': 0, 'built-in': 0 };

  for (const [idx, oven] of data.ovens.entries()) {
    const ctx = `ovens[${idx}] (${oven?.id || oven?.model || 'unknown'})`;

    if (!oven.id || typeof oven.id !== 'string') errors.push(`${ctx}: missing id`);
    else if (seenIds.has(oven.id)) errors.push(`${ctx}: duplicate id "${oven.id}"`);
    else seenIds.add(oven.id);

    if (!oven.brand || !oven.model || !oven.name) {
      errors.push(`${ctx}: missing brand, model, or name`);
    } else if (seenModels.has(oven.model)) {
      errors.push(`${ctx}: duplicate model "${oven.model}"`);
    } else {
      seenModels.add(oven.model);
    }

    if (!VALID_INSTALLATION_TYPES.has(oven.installationType)) {
      errors.push(`${ctx}: invalid installationType "${oven.installationType}"`);
    } else {
      installCounts[oven.installationType]++;
    }

    if (!VALID_COOKTOPS.has(oven.cooktopType)) {
      errors.push(`${ctx}: invalid cooktopType "${oven.cooktopType}"`);
    } else {
      cooktopCounts[oven.cooktopType]++;
    }

    if (oven.installationType === 'built-in' && oven.cooktopType !== 'built-in') {
      errors.push(`${ctx}: built-in ovens must use cooktopType "built-in"`);
    }
    if (oven.installationType !== 'built-in' && oven.cooktopType === 'built-in') {
      errors.push(`${ctx}: range installationType "${oven.installationType}" cannot use cooktopType "built-in"`);
    }

    if (!VALID_OVEN_FUELS.has(oven.ovenFuel)) {
      errors.push(`${ctx}: invalid ovenFuel "${oven.ovenFuel}"`);
    }

    if (!oven.steam || !VALID_STEAM_TYPES.has(oven.steam.type) || !oven.steam.summary) {
      errors.push(`${ctx}: missing or invalid steam bake info (must be real steam bake)`);
    }

    if (!oven.price || typeof oven.price.street !== 'number' || oven.price.street <= 0) {
      errors.push(`${ctx}: missing or invalid price.street`);
    }

    const d = oven.dimensions;
    if (!d || typeof d.widthIn !== 'number' || typeof d.ovenCapacityCuFt !== 'number') {
      errors.push(`${ctx}: missing dimensions.widthIn or ovenCapacityCuFt`);
    } else {
      if (d.widthIn < 28.0 || d.widthIn > 30.75) {
        errors.push(`${ctx}: widthIn ${d.widthIn}" is outside ~30" scope (28.0–30.75")`);
      }
      if (d.ovenCapacityCuFt < 1.0 || d.ovenCapacityCuFt > 8.0) {
        warnings.push(`${ctx}: unusual ovenCapacityCuFt (${d.ovenCapacityCuFt})`);
      }
    }

    if (!oven.cooktop || typeof oven.cooktop.burnerCount !== 'number' || typeof oven.cooktop.maxPowerValue !== 'number') {
      errors.push(`${ctx}: missing cooktop burnerCount or maxPowerValue`);
    }

    if (!oven.features || typeof oven.features !== 'object') {
      errors.push(`${ctx}: missing features object`);
    } else {
      for (const k of featureKeys) {
        if (typeof oven.features[k] !== 'boolean') {
          errors.push(`${ctx}: feature "${k}" must be boolean`);
        }
      }
      for (const k of Object.keys(oven.features)) {
        if (!featureKeys.has(k)) {
          errors.push(`${ctx}: unknown feature key "${k}" not in featureDefinitions`);
        }
      }
    }

    if (!Array.isArray(oven.retailers) || oven.retailers.length === 0) {
      errors.push(`${ctx}: must include at least 1 retailer link`);
    } else {
      for (const r of oven.retailers) {
        if (!r.name || !isHttpsUrl(r.url)) {
          errors.push(`${ctx}: invalid retailer entry ${JSON.stringify(r)}`);
        }
      }
    }

    if (!Array.isArray(oven.images) || oven.images.length < 2) {
      errors.push(`${ctx}: should include at least 2 images`);
    } else {
      const cats = new Set();
      for (const img of oven.images) {
        if (!isHttpsUrl(img.url)) {
          errors.push(`${ctx}: invalid image URL "${img.url}"`);
        }
        if (!VALID_IMAGE_CATEGORIES.has(img.category)) {
          errors.push(`${ctx}: invalid image category "${img.category}"`);
        }
        cats.add(img.category);
      }
      if (!cats.has('front')) warnings.push(`${ctx}: missing "front" image category`);
      if (oven.installationType !== 'built-in' && !cats.has('cooktop')) {
        warnings.push(`${ctx}: missing "cooktop" image category`);
      }
    }

    if (oven.videos) {
      if (!Array.isArray(oven.videos)) {
        errors.push(`${ctx}: videos must be an array`);
      } else {
        for (const v of oven.videos) {
          if (!v.title || !isHttpsUrl(v.url)) {
            errors.push(`${ctx}: invalid video entry ${JSON.stringify(v)}`);
          }
        }
      }
    }
  }

  for (const type of ['gas', 'electric', 'induction']) {
    if (cooktopCounts[type] === 0) {
      warnings.push(`No models found for cooktopType "${type}"`);
    }
  }

  return { errors, warnings, counts: cooktopCounts, installCounts, total: data.ovens.length };
}

async function checkUrl(url, expectImage = false) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
        Accept: expectImage ? 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8' : 'text/html,application/json,*/*;q=0.8'
      }
    });
    const ct = res.headers.get('content-type') || '';
    const ok = res.status === 200;
    if (expectImage) {
      if (!ok) return { ok: false, status: res.status, reason: `Expected 200 OK, got ${res.status}` };
      if (!ct.includes('image/')) return { ok: false, status: res.status, reason: `Non-image content-type: ${ct}` };
      const buf = await res.arrayBuffer();
      if (buf.byteLength < 1500) {
        return { ok: false, status: res.status, reason: `Image suspiciously small (${buf.byteLength} bytes)` };
      }
      return { ok: true, status: res.status, bytes: buf.byteLength, contentType: ct };
    }
    return { ok: res.status >= 200 && res.status < 400, status: res.status, contentType: ct };
  } catch (err) {
    return { ok: false, status: 0, reason: err.name === 'AbortError' ? 'timeout' : err.message };
  } finally {
    clearTimeout(timer);
  }
}

async function runLinkChecks(data) {
  console.log('\nChecking image URLs and YouTube videos...');
  let imageFailures = 0;
  let videoFailures = 0;

  for (const oven of data.ovens) {
    for (const img of oven.images || []) {
      const res = await checkUrl(img.url, true);
      if (!res.ok) {
        imageFailures++;
        console.error(`  [IMG FAIL] ${oven.model} (${img.category}): ${img.url} -> ${res.status} ${res.reason || ''}`);
      } else {
        console.log(`  [IMG OK]   ${oven.model} (${img.category}) [${res.status}]`);
      }
    }
    for (const v of oven.videos || []) {
      if (v.youtubeId) {
        const oembed = `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${v.youtubeId}`)}&format=json`;
        const res = await checkUrl(oembed, false);
        if (!res.ok) {
          videoFailures++;
          console.error(`  [VID FAIL] ${oven.model} (${v.youtubeId}): ${res.status} ${res.reason || ''}`);
        } else {
          console.log(`  [VID OK]   ${oven.model} (${v.youtubeId})`);
        }
      }
    }
  }

  return { imageFailures, videoFailures };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!fs.existsSync(DATA_PATH)) {
    console.error(`Catalog file not found: ${DATA_PATH}`);
    process.exit(1);
  }

  const data = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
  const { errors, warnings, counts, installCounts, total } = validateCatalog(data);

  console.log(
    `Validated ${total} ovens — Ranges (Gas: ${counts.gas}, Electric: ${counts.electric}, Induction: ${counts.induction}) | Install (Slide-In: ${installCounts['slide-in']}, Freestanding: ${installCounts.freestanding}, Pro-Style: ${installCounts['pro-style']}, Built-In: ${installCounts['built-in']})`
  );

  if (warnings.length) {
    console.warn('\nWarnings:');
    for (const w of warnings) console.warn(`  - ${w}`);
  }

  if (errors.length) {
    console.error('\nValidation errors:');
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }

  if (process.argv.includes('--check-links')) {
    const { imageFailures, videoFailures } = await runLinkChecks(data);
    console.log(`\nLink check summary: ${imageFailures} image failure(s), ${videoFailures} video failure(s).`);
    if (imageFailures > 0 || videoFailures > 0) {
      process.exit(1);
    }
  }

  console.log('Catalog validation passed.');
}
