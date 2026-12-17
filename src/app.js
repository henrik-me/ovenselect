(function () {
  'use strict';

  const dataEl = document.getElementById('catalog-data');
  if (!dataEl) return;
  const CATALOG = JSON.parse(dataEl.textContent);
  const OVENS = CATALOG.ovens || [];
  const FEATURES = CATALOG.featureDefinitions || [];

  const STEAM_LABELS = {
    'combi-steam-plumbed': 'Full Combi-Steam (Plumbed Water Line)',
    'combi-steam-tank': 'Full Combi-Steam (Removable Tank)',
    'steam-assist-tank': 'Steam Assist (Built-In Water Tank)',
    'moisture-plus': 'Moisture Plus (Steam Injection)',
    'steam-bake-tray': 'Steam Bake (Removable Water Rack / Tray)',
    'steam-bake-oven-floor': 'Steam Bake (Recessed Oven Floor)'
  };

  const STEAM_RANK = {
    'combi-steam-plumbed': 1,
    'combi-steam-tank': 2,
    'steam-assist-tank': 3,
    'moisture-plus': 4,
    'steam-bake-tray': 5,
    'steam-bake-oven-floor': 6
  };

  const INSTALL_LABELS = {
    'slide-in': 'Slide-In (Front-Control)',
    freestanding: 'Freestanding (Rear-Control)',
    'pro-style': 'Pro-Style (30" Range)',
    'built-in': 'Built-In Wall / Under-Counter'
  };

  const INSTALL_SHORT = {
    'slide-in': 'Slide-In',
    freestanding: 'Freestanding',
    'pro-style': 'Pro-Style',
    'built-in': 'Built-In'
  };

  const INSTALL_ORDER = ['slide-in', 'freestanding', 'pro-style', 'built-in'];
  const DEFAULT_INSTALL_TYPES = ['slide-in', 'freestanding', 'pro-style'];

  const STORAGE_KEY = 'ovenselect_user_state_v1';

  function loadPersisted() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { favorites: [], notes: {} };
      const parsed = JSON.parse(raw);
      return {
        favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
        notes: parsed.notes && typeof parsed.notes === 'object' ? parsed.notes : {}
      };
    } catch {
      return { favorites: [], notes: {} };
    }
  }

  function savePersisted() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          favorites: Array.from(state.favorites),
          notes: state.notes
        })
      );
    } catch {
      // Ignore storage quota / private mode restrictions
    }
  }

  const persisted = loadPersisted();

  const state = {
    cooktop: 'all',
    search: '',
    priceMin: '',
    priceMax: '',
    maxWidth: '',
    minCapacity: '',
    installTypes: new Set(DEFAULT_INSTALL_TYPES),
    steamTypes: new Set(),
    brands: new Set(),
    features: new Set(),
    hasVideoOnly: false,
    favoritesOnly: false,
    sortBy: 'price-asc',
    viewMode: 'cards',
    compareIds: [],
    diffOnly: false,
    favorites: new Set(persisted.favorites),
    notes: persisted.notes,
    cardPhotoIndex: {},
    activeDetailId: null,
    detailPhotoIndex: 0
  };

  const $ = (id) => document.getElementById(id);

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

  function countEnabledFeatures(oven) {
    let n = 0;
    for (const def of FEATURES) {
      if (oven.features && oven.features[def.key]) n++;
    }
    return n;
  }

  function cooktopLabel(type) {
    if (type === 'induction') return 'Induction';
    if (type === 'gas') return 'Gas';
    if (type === 'electric') return 'Electric';
    if (type === 'built-in') return 'Built-In • Any Cooktop';
    return type;
  }

  function installLabel(type) {
    return INSTALL_SHORT[type] || type;
  }

  function getFilteredOvens() {
    const q = state.search.trim().toLowerCase();
    const minP = state.priceMin !== '' ? Number(state.priceMin) : null;
    const maxP = state.priceMax !== '' ? Number(state.priceMax) : null;
    const maxW = state.maxWidth !== '' ? Number(state.maxWidth) : null;
    const minCap = state.minCapacity !== '' ? Number(state.minCapacity) : null;

    const list = OVENS.filter((o) => {
      if (!state.installTypes.has(o.installationType)) return false;
      // Built-in ovens have no cooktop and can be paired with any 30" cooktop when explicitly enabled
      if (state.cooktop !== 'all' && o.cooktopType !== 'built-in') {
        if (state.cooktop === 'gas' && !(o.cooktopType === 'gas' && !o.dualFuel)) return false;
        if (state.cooktop === 'dual-fuel' && !(o.cooktopType === 'gas' && o.dualFuel)) return false;
        if (state.cooktop === 'induction' && o.cooktopType !== 'induction') return false;
        if (state.cooktop === 'electric' && o.cooktopType !== 'electric') return false;
      }
      if (state.favoritesOnly && !state.favorites.has(o.id)) return false;
      if (state.hasVideoOnly && (!o.videos || o.videos.length === 0)) return false;
      if (minP !== null && o.price.street < minP) return false;
      if (maxP !== null && o.price.street > maxP) return false;
      if (maxW !== null && o.dimensions.widthIn > maxW) return false;
      if (minCap !== null && o.dimensions.ovenCapacityCuFt < minCap) return false;
      if (state.steamTypes.size > 0 && !state.steamTypes.has(o.steam.type)) return false;
      if (state.brands.size > 0 && !state.brands.has(o.brand)) return false;

      for (const fk of state.features) {
        if (!o.features || !o.features[fk]) return false;
      }

      if (q) {
        const enabledFeatureLabels = FEATURES.filter((f) => o.features[f.key])
          .map((f) => f.label)
          .join(' ');
        const haystack = [
          o.brand,
          o.model,
          o.name,
          o.installationType,
          INSTALL_LABELS[o.installationType] || '',
          o.cooktopType,
          o.steam.typeLabel,
          o.steam.summary,
          o.cooktop.summary,
          o.specs.convectionType,
          (o.highlights || []).join(' '),
          enabledFeatureLabels
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      switch (state.sortBy) {
        case 'price-asc':
          return a.price.street - b.price.street;
        case 'price-desc':
          return b.price.street - a.price.street;
        case 'capacity-desc':
          return b.dimensions.ovenCapacityCuFt - a.dimensions.ovenCapacityCuFt;
        case 'features-desc':
          return countEnabledFeatures(b) - countEnabledFeatures(a) || a.price.street - b.price.street;
        case 'power-desc':
          return (b.cooktop.powerScore || 0) - (a.cooktop.powerScore || 0) || b.cooktop.maxPowerValue - a.cooktop.maxPowerValue;
        case 'burners-desc':
          return b.cooktop.burnerCount - a.cooktop.burnerCount || a.price.street - b.price.street;
        case 'width-asc':
          return a.dimensions.widthIn - b.dimensions.widthIn;
        case 'steam-rank':
          return (STEAM_RANK[a.steam.type] || 99) - (STEAM_RANK[b.steam.type] || 99) || a.price.street - b.price.street;
        case 'brand-asc':
          return (a.brand + ' ' + a.model).localeCompare(b.brand + ' ' + b.model);
        default:
          return 0;
      }
    });

    return list;
  }

  function buildSidebarFilters() {
    // Installation types
    const installCounts = {};
    for (const o of OVENS) {
      installCounts[o.installationType] = (installCounts[o.installationType] || 0) + 1;
    }
    $('filter-install-types').innerHTML = INSTALL_ORDER.filter((k) => installCounts[k] > 0)
      .map(
        (key) => `
      <label class="checkbox-item">
        <input type="checkbox" data-filter-install="${esc(key)}" ${state.installTypes.has(key) ? 'checked' : ''}>
        <span>${esc(INSTALL_LABELS[key] || key)}</span>
        <span class="item-count">${installCounts[key]}</span>
      </label>`
      )
      .join('');

    // Steam types
    const steamCounts = {};
    for (const o of OVENS) {
      steamCounts[o.steam.type] = (steamCounts[o.steam.type] || 0) + 1;
    }
    const steamKeys = Object.keys(steamCounts).sort((a, b) => (STEAM_RANK[a] || 99) - (STEAM_RANK[b] || 99));
    $('filter-steam-types').innerHTML = steamKeys
      .map(
        (key) => `
      <label class="checkbox-item">
        <input type="checkbox" data-filter-steam="${esc(key)}">
        <span>${esc(STEAM_LABELS[key] || key)}</span>
        <span class="item-count">${steamCounts[key]}</span>
      </label>`
      )
      .join('');

    // Brands
    const brandCounts = {};
    for (const o of OVENS) {
      brandCounts[o.brand] = (brandCounts[o.brand] || 0) + 1;
    }
    const brandList = Object.keys(brandCounts).sort((a, b) => a.localeCompare(b));
    $('filter-brands').innerHTML = brandList
      .map(
        (brand) => `
      <label class="checkbox-item">
        <input type="checkbox" data-filter-brand="${esc(brand)}">
        <span>${esc(brand)}</span>
        <span class="item-count">${brandCounts[brand]}</span>
      </label>`
      )
      .join('');

    // Features grouped by category
    const byCat = new Map();
    for (const f of FEATURES) {
      if (!byCat.has(f.category)) byCat.set(f.category, []);
      byCat.get(f.category).push(f);
    }

    const featCounts = {};
    for (const o of OVENS) {
      for (const f of FEATURES) {
        if (o.features[f.key]) featCounts[f.key] = (featCounts[f.key] || 0) + 1;
      }
    }

    let html = '';
    for (const [cat, defs] of byCat.entries()) {
      html += `<div class="feature-cat-heading">${esc(cat)}</div><div class="checkbox-list">`;
      for (const f of defs) {
        const cnt = featCounts[f.key] || 0;
        html += `
          <label class="checkbox-item" title="${esc(f.description || f.label)}">
            <input type="checkbox" data-filter-feature="${esc(f.key)}">
            <span>${esc(f.label)}</span>
            <span class="item-count">${cnt}</span>
          </label>`;
      }
      html += `</div>`;
    }
    $('filter-features').innerHTML = html;
  }

  function renderCardHtml(oven) {
    const photoIdx = state.cardPhotoIndex[oven.id] || 0;
    const imgs = oven.images || [];
    const activeImg = imgs[photoIdx] || imgs[0] || { url: '', caption: oven.name };
    const isCompared = state.compareIds.includes(oven.id);
    const isSaved = state.favorites.has(oven.id);

    const enabledFeatures = FEATURES.filter((f) => oven.features[f.key]);
    const visibleFeatures = enabledFeatures.slice(0, 7);
    const extraCount = enabledFeatures.length - visibleFeatures.length;

    const thumbHtml = imgs
      .slice(0, 4)
      .map(
        (img, i) => `
      <button type="button" class="thumb-btn ${i === photoIdx ? 'active' : ''}" data-card-thumb="${esc(oven.id)}" data-idx="${i}" title="${esc(img.caption || img.category)}">
        <img src="${esc(img.url)}" alt="${esc(img.caption || img.category)}" loading="lazy" referrerpolicy="no-referrer">
        <span>${esc(img.category)}</span>
      </button>`
      )
      .join('');

    const videoBtn =
      oven.videos && oven.videos.length > 0
        ? `<button type="button" class="video-pill-btn" data-open-detail="${esc(oven.id)}" data-jump-video="1">▶ ${oven.videos.length} Video${oven.videos.length > 1 ? 's' : ''}</button>`
        : '';

    const retailerHtml = (oven.retailers || [])
      .slice(0, 6)
      .map(
        (r) => `
      <a class="retailer-link ${typeof r.price === 'number' ? 'has-price' : ''}" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">
        <span>${esc(r.name)}</span>
        ${typeof r.price === 'number' ? `<strong class="retailer-price">${fmtPrice(r.price)}</strong>` : ''}
        <span aria-hidden="true">↗</span>
      </a>`
      )
      .join('');

    const msrpHtml =
      oven.price.msrp && oven.price.msrp > oven.price.street
        ? `<div class="card-msrp">MSRP ${fmtPrice(oven.price.msrp)}</div>`
        : '';

    return `
    <article class="oven-card ${isCompared ? 'is-compared' : ''}" data-oven-id="${esc(oven.id)}">
      <div class="card-media">
        <div class="card-badges-top">
          <span class="cooktop-badge cooktop-badge-${esc(oven.cooktopType)}">${esc(cooktopLabel(oven.cooktopType))}</span>
          <span class="install-badge">${esc(installLabel(oven.installationType))}</span>
          ${oven.dualFuel ? '<span class="dual-fuel-badge">Dual Fuel</span>' : ''}
        </div>
        <button type="button" class="card-fav-btn ${isSaved ? 'saved' : ''}" data-toggle-fav="${esc(oven.id)}" aria-label="${isSaved ? 'Remove from saved' : 'Save range'}" title="${isSaved ? 'Saved' : 'Save range'}">
          ${isSaved ? '♥' : '♡'}
        </button>
        <div class="card-main-photo-wrap" data-open-detail="${esc(oven.id)}">
          <img class="card-main-photo" src="${esc(activeImg.url)}" alt="${esc(oven.brand + ' ' + oven.model + ' — ' + (activeImg.caption || ''))}" loading="lazy" referrerpolicy="no-referrer">
        </div>
        <div class="card-thumbs">
          ${thumbHtml}
          ${videoBtn}
        </div>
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
          <div class="steam-box-title">♨ ${esc(oven.steam.typeLabel || STEAM_LABELS[oven.steam.type] || 'Steam Bake')}</div>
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
            <span class="spec-cell-label">${oven.installationType === 'built-in' ? 'Mount' : 'Max Power'}</span>
            <span class="spec-cell-val">${esc(oven.installationType === 'built-in' ? (oven.specs.underCounterApproved ? 'Wall / Under-Ctr' : 'Wall Oven') : oven.cooktop.maxPowerLabel)}</span>
          </div>
        </div>

        <div class="dims-line">
          <strong>Size:</strong> ${fmtIn(oven.dimensions.widthIn)} W × ${fmtIn(oven.dimensions.heightIn)} H × ${fmtIn(oven.dimensions.depthWithHandleIn)} D • ${oven.installationType === 'built-in' ? esc(oven.specs.electrical || '240V Built-In') : oven.cooktop.burnerCount + ' burners'}
        </div>

        <div class="feature-pills">
          ${visibleFeatures.map((f) => `<span class="feature-pill">${esc(f.label)}</span>`).join('')}
          ${extraCount > 0 ? `<span class="feature-pill feature-pill-more">+${extraCount} more</span>` : ''}
        </div>

        <div class="retailer-row">
          ${retailerHtml}
        </div>

        <div class="card-footer-actions">
          <label class="compare-check-label ${isCompared ? 'checked' : ''}">
            <input type="checkbox" data-toggle-compare="${esc(oven.id)}" ${isCompared ? 'checked' : ''}>
            <span>Compare</span>
          </label>
          <button type="button" class="btn btn-secondary" data-open-detail="${esc(oven.id)}">
            Details, Photos &amp; Specs
          </button>
          <button type="button" class="btn btn-secondary card-share-btn" data-share-oven="${esc(oven.id)}" title="Copy direct link to ${esc(oven.brand + ' ' + oven.model)}" aria-label="Copy link to ${esc(oven.brand + ' ' + oven.model)}">
            🔗
          </button>
        </div>
      </div>
    </article>`;
  }

  function renderTable(list) {
    const cols = [
      { key: 'brand-asc', label: 'Model', sticky: true },
      { key: null, label: 'Compare' },
      { key: null, label: 'Cooktop' },
      { key: 'steam-rank', label: 'Steam Bake' },
      { key: 'price-asc', label: 'Price' },
      { key: 'capacity-desc', label: 'Capacity' },
      { key: 'width-asc', label: 'Size (W×H×D)' },
      { key: 'burners-desc', label: 'Burners' },
      { key: 'power-desc', label: 'Max Power' },
      { key: 'features-desc', label: 'Features' },
      { key: null, label: 'Air Fry' },
      { key: null, label: 'Temp Probe' },
      { key: null, label: 'Wi-Fi' },
      { key: null, label: 'Buy' }
    ];

    $('spec-table-head').innerHTML = `<tr>${cols
      .map((c) => {
        const cls = [c.sticky ? 'sticky-col' : '', c.key ? 'sortable' : ''].filter(Boolean).join(' ');
        const arrow = c.key && state.sortBy === c.key ? ' ▼' : '';
        return `<th class="${cls}" ${c.key ? `data-table-sort="${c.key}"` : ''}>${esc(c.label)}${arrow}</th>`;
      })
      .join('')}</tr>`;

    $('spec-table-body').innerHTML = list
      .map((o) => {
        const isCompared = state.compareIds.includes(o.id);
        const firstImg = (o.images && o.images[0]) ? o.images[0].url : '';
        const firstRetailer = o.retailers && o.retailers[0];
        return `
        <tr>
          <td class="sticky-col">
            <div class="table-model-cell">
              <img class="table-thumb" src="${esc(firstImg)}" alt="${esc(o.model)}" loading="lazy" referrerpolicy="no-referrer">
              <div>
                <a href="#" data-open-detail="${esc(o.id)}"><strong>${esc(o.brand)} ${esc(o.model)}</strong></a>
                <div style="font-size:0.75rem;color:var(--text-muted)">${esc(o.name)}</div>
              </div>
            </div>
          </td>
          <td>
            <input type="checkbox" style="width:18px;height:18px;accent-color:var(--accent);cursor:pointer" data-toggle-compare="${esc(o.id)}" ${isCompared ? 'checked' : ''} aria-label="Compare ${esc(o.model)}">
          </td>
          <td>
            <span class="cooktop-badge cooktop-badge-${esc(o.cooktopType)}">${esc(cooktopLabel(o.cooktopType))}</span>
            <div style="font-size:0.7rem;margin-top:3px;color:var(--text-muted);font-weight:700">${esc(installLabel(o.installationType))}${o.dualFuel ? ' • Dual Fuel' : ''}</div>
          </td>
          <td>${esc(o.steam.typeLabel || STEAM_LABELS[o.steam.type])}</td>
          <td><strong>${fmtPrice(o.price.street)}</strong></td>
          <td>${o.dimensions.ovenCapacityCuFt} cu. ft.</td>
          <td style="white-space:nowrap">${fmtIn(o.dimensions.widthIn)} × ${fmtIn(o.dimensions.heightIn)} × ${fmtIn(o.dimensions.depthWithHandleIn)}</td>
          <td>${o.cooktop.burnerCount}</td>
          <td style="white-space:nowrap">${esc(o.cooktop.maxPowerLabel)}</td>
          <td><strong>${countEnabledFeatures(o)}</strong> / ${FEATURES.length}</td>
          <td>${o.features.airFry ? '<span class="check-yes">✓</span>' : '<span class="check-no">—</span>'}</td>
          <td>${o.features.tempProbe ? '<span class="check-yes">✓</span>' : '<span class="check-no">—</span>'}</td>
          <td>${o.features.wifiSmart ? '<span class="check-yes">✓</span>' : '<span class="check-no">—</span>'}</td>
          <td>${
            o.retailers && o.retailers.length
              ? `<div style="display:flex;flex-wrap:wrap;gap:4px;min-width:160px">${o.retailers
                  .slice(0, 3)
                  .map(
                    (r) =>
                      `<a class="retailer-link" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${esc(r.name)}${typeof r.price === 'number' ? ' <strong class="retailer-price">' + fmtPrice(r.price) + '</strong>' : ''} ↗</a>`
                  )
                  .join('')}</div>`
              : '—'
          }</td>
        </tr>`;
      })
      .join('');
  }

  function renderActiveFilterChips() {
    const chips = [];
    if (state.search.trim()) chips.push({ label: `Search: "${state.search.trim()}"`, clear: () => { state.search = ''; $('search-input').value = ''; } });
    if (state.priceMin !== '') chips.push({ label: `Min $${state.priceMin}`, clear: () => { state.priceMin = ''; $('price-min').value = ''; } });
    if (state.priceMax !== '') chips.push({ label: `Max $${state.priceMax}`, clear: () => { state.priceMax = ''; $('price-max').value = ''; } });
    if (state.maxWidth !== '') chips.push({ label: `Width ≤ ${state.maxWidth}"`, clear: () => { state.maxWidth = ''; $('max-width').value = ''; } });
    if (state.minCapacity !== '') chips.push({ label: `Cap ≥ ${state.minCapacity} cu ft`, clear: () => { state.minCapacity = ''; $('min-capacity').value = ''; } });
    if (state.installTypes.has('built-in')) {
      chips.push({ label: 'Built-In Included', clear: () => { state.installTypes.delete('built-in'); syncSidebarInputs(); } });
    }
    for (const t of DEFAULT_INSTALL_TYPES) {
      if (!state.installTypes.has(t)) {
        chips.push({ label: `Hiding ${installLabel(t)}`, clear: () => { state.installTypes.add(t); syncSidebarInputs(); } });
      }
    }
    for (const s of state.steamTypes) {
      chips.push({ label: STEAM_LABELS[s] || s, clear: () => { state.steamTypes.delete(s); syncSidebarInputs(); } });
    }
    for (const b of state.brands) {
      chips.push({ label: b, clear: () => { state.brands.delete(b); syncSidebarInputs(); } });
    }
    for (const f of state.features) {
      const def = FEATURES.find((d) => d.key === f);
      chips.push({ label: def ? def.label : f, clear: () => { state.features.delete(f); syncSidebarInputs(); } });
    }
    if (state.hasVideoOnly) chips.push({ label: 'Has Video', clear: () => { state.hasVideoOnly = false; $('filter-has-video').checked = false; } });
    if (state.favoritesOnly) chips.push({ label: 'Saved Only', clear: () => { state.favoritesOnly = false; } });

    const container = $('active-filter-chips');
    container.innerHTML = '';
    for (const c of chips) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'active-chip';
      btn.innerHTML = `${esc(c.label)} <span aria-hidden="true">✕</span>`;
      btn.addEventListener('click', () => {
        c.clear();
        renderAll();
      });
      container.appendChild(btn);
    }

    const badge = $('mobile-filter-badge');
    if (chips.length > 0) {
      badge.textContent = String(chips.length);
      badge.hidden = false;
    } else {
      badge.hidden = true;
    }

    const minDisplay = state.priceMin !== '' ? fmtPrice(Number(state.priceMin)) : '$0';
    const maxDisplay = state.priceMax !== '' ? fmtPrice(Number(state.priceMax)) : 'Any';
    $('price-range-display').textContent = state.priceMin === '' && state.priceMax === '' ? 'Any' : `${minDisplay} – ${maxDisplay}`;
  }

  function renderCompareTray() {
    const tray = $('compare-tray');
    const itemsEl = $('compare-tray-items');
    $('compare-count').textContent = String(state.compareIds.length);

    if (state.compareIds.length === 0) {
      tray.hidden = true;
      return;
    }

    tray.hidden = false;
    itemsEl.innerHTML = state.compareIds
      .map((id) => {
        const o = OVENS.find((x) => x.id === id);
        if (!o) return '';
        const imgUrl = (o.images && o.images[0]) ? o.images[0].url : '';
        return `
        <div class="tray-chip">
          <img src="${esc(imgUrl)}" alt="" referrerpolicy="no-referrer">
          <span>${esc(o.brand)} ${esc(o.model)}</span>
          <button type="button" data-toggle-compare="${esc(o.id)}" aria-label="Remove ${esc(o.model)}">✕</button>
        </div>`;
      })
      .join('');
  }

  function renderCompareModal() {
    const selected = state.compareIds.map((id) => OVENS.find((o) => o.id === id)).filter(Boolean);
    const body = $('compare-matrix-body');

    if (selected.length < 2) {
      body.innerHTML = `<div style="padding:28px;text-align:center"><p>Select at least 2 ranges to compare side by side.</p></div>`;
      return;
    }

    const minPrice = Math.min(...selected.map((o) => o.price.street));
    const maxCap = Math.max(...selected.map((o) => o.dimensions.ovenCapacityCuFt));
    const maxPowerScore = Math.max(...selected.map((o) => o.cooktop.powerScore || 0));
    const maxFeatCount = Math.max(...selected.map((o) => countEnabledFeatures(o)));

    const sections = [
      {
        title: 'Overview & Pricing',
        rows: [
          {
            label: 'Street Price',
            vals: selected.map((o) =>
              o.price.street === minPrice
                ? `<span class="best-val">${fmtPrice(o.price.street)} (Lowest)</span>`
                : `<strong>${fmtPrice(o.price.street)}</strong>`
            ),
            raw: selected.map((o) => o.price.street)
          },
          {
            label: 'MSRP',
            vals: selected.map((o) => (o.price.msrp ? fmtPrice(o.price.msrp) : '—')),
            raw: selected.map((o) => o.price.msrp || '')
          },
          {
            label: 'Installation Type',
            vals: selected.map((o) => `<strong>${esc(INSTALL_LABELS[o.installationType] || o.installationType)}</strong>`),
            raw: selected.map((o) => o.installationType)
          },
          {
            label: 'Cooktop Type',
            vals: selected.map((o) => `<span class="cooktop-badge cooktop-badge-${esc(o.cooktopType)}">${esc(cooktopLabel(o.cooktopType))}</span>${o.dualFuel ? ' <span class="dual-fuel-badge">Dual Fuel</span>' : ''}`),
            raw: selected.map((o) => o.cooktopType + o.dualFuel)
          },
          {
            label: 'Oven Fuel',
            vals: selected.map((o) => (o.ovenFuel === 'electric' ? 'Electric' : 'Gas')),
            raw: selected.map((o) => o.ovenFuel)
          },
          {
            label: 'Steam Bake Type',
            vals: selected.map((o) => `<strong>${esc(o.steam.typeLabel || STEAM_LABELS[o.steam.type])}</strong><div style="font-size:0.78rem;color:var(--text-muted);margin-top:3px">${esc(o.steam.summary)}</div>`),
            raw: selected.map((o) => o.steam.type)
          },
          {
            label: 'Feature Count',
            vals: selected.map((o) => {
              const cnt = countEnabledFeatures(o);
              return cnt === maxFeatCount
                ? `<span class="best-val">${cnt} / ${FEATURES.length} (Most)</span>`
                : `${cnt} / ${FEATURES.length}`;
            }),
            raw: selected.map((o) => countEnabledFeatures(o))
          }
        ]
      },
      {
        title: 'Dimensions & Cooktop Power',
        rows: [
          {
            label: 'Oven Capacity',
            vals: selected.map((o) =>
              o.dimensions.ovenCapacityCuFt === maxCap
                ? `<span class="best-val">${o.dimensions.ovenCapacityCuFt} cu. ft. (Largest)</span>`
                : `${o.dimensions.ovenCapacityCuFt} cu. ft.`
            ),
            raw: selected.map((o) => o.dimensions.ovenCapacityCuFt)
          },
          {
            label: 'Exterior (W × H × D)',
            vals: selected.map((o) => `${fmtIn(o.dimensions.widthIn)} × ${fmtIn(o.dimensions.heightIn)} × ${fmtIn(o.dimensions.depthWithHandleIn)}`),
            raw: selected.map((o) => `${o.dimensions.widthIn}x${o.dimensions.heightIn}x${o.dimensions.depthWithHandleIn}`)
          },
          {
            label: 'Depth (No Handle)',
            vals: selected.map((o) => fmtIn(o.dimensions.depthWithoutHandleIn)),
            raw: selected.map((o) => o.dimensions.depthWithoutHandleIn)
          },
          {
            label: 'Cutout (W × D)',
            vals: selected.map((o) => `${fmtIn(o.dimensions.cutoutWidthIn)} × ${fmtIn(o.dimensions.cutoutDepthIn)}`),
            raw: selected.map((o) => `${o.dimensions.cutoutWidthIn}x${o.dimensions.cutoutDepthIn}`)
          },
          {
            label: 'Burners / Elements',
            vals: selected.map((o) => `${o.cooktop.burnerCount} — ${esc(o.cooktop.summary)}`),
            raw: selected.map((o) => o.cooktop.burnerCount)
          },
          {
            label: 'Max Burner Power',
            vals: selected.map((o) =>
              (o.cooktop.powerScore || 0) === maxPowerScore
                ? `<span class="best-val">${esc(o.cooktop.maxPowerLabel)}</span>`
                : esc(o.cooktop.maxPowerLabel)
            ),
            raw: selected.map((o) => o.cooktop.maxPowerLabel)
          },
          {
            label: 'Convection System',
            vals: selected.map((o) => esc(o.specs.convectionType)),
            raw: selected.map((o) => o.specs.convectionType)
          },
          {
            label: 'Controls',
            vals: selected.map((o) => esc(o.specs.controlType)),
            raw: selected.map((o) => o.specs.controlType)
          },
          {
            label: 'Bottom Drawer',
            vals: selected.map((o) => esc(o.specs.drawerType)),
            raw: selected.map((o) => o.specs.drawerType)
          },
          {
            label: 'Warranty',
            vals: selected.map((o) => esc(o.specs.warranty)),
            raw: selected.map((o) => o.specs.warranty)
          }
        ]
      },
      {
        title: 'Features Comparison',
        rows: FEATURES.map((f) => ({
          label: f.label,
          vals: selected.map((o) => (o.features[f.key] ? '<span class="check-yes">✓ Yes</span>' : '<span class="check-no">— No</span>')),
          raw: selected.map((o) => Boolean(o.features[f.key]))
        }))
      },
      {
        title: 'Where to Buy',
        rows: [
          {
            label: 'Retailer Links & Prices',
            vals: selected.map((o) =>
              `<div style="display:flex;flex-wrap:wrap;gap:6px">${(o.retailers || [])
                .map(
                  (r) =>
                    `<a class="retailer-link" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${esc(r.name)}${typeof r.price === 'number' ? ' <strong class="retailer-price">' + fmtPrice(r.price) + '</strong>' : ''} ↗</a>`
                )
                .join('')}</div>`
            ),
            raw: selected.map((o) => o.id)
          }
        ]
      }
    ];

    const headerCols = selected
      .map((o) => {
        const frontImg = o.images.find((i) => i.category === 'front') || o.images[0];
        const cooktopImg = o.images.find((i) => i.category === 'cooktop') || o.images[1] || frontImg;
        return `
        <th>
          <div class="compare-photo-pair">
            <img src="${esc(frontImg ? frontImg.url : '')}" alt="Front" referrerpolicy="no-referrer">
            <img src="${esc(cooktopImg ? cooktopImg.url : '')}" alt="Cooktop" referrerpolicy="no-referrer">
          </div>
          <div style="font-size:0.74rem;color:var(--text-muted)">${esc(o.brand)} • ${esc(o.model)}</div>
          <div style="font-size:0.9rem;margin:2px 0 6px">${esc(o.name)}</div>
          <button type="button" class="btn btn-ghost btn-sm" data-open-detail="${esc(o.id)}">Open Photos &amp; Video</button>
        </th>`;
      })
      .join('');

    let rowsHtml = '';
    for (const sec of sections) {
      const visibleRows = sec.rows.filter((r) => {
        const allSame = r.raw.every((v) => String(v) === String(r.raw[0]));
        return !state.diffOnly || !allSame;
      });
      if (visibleRows.length === 0) continue;

      rowsHtml += `<tr class="compare-section-row"><td colspan="${selected.length + 1}">${esc(sec.title)}</td></tr>`;
      for (const r of visibleRows) {
        const hasDiff = !r.raw.every((v) => String(v) === String(r.raw[0]));
        rowsHtml += `<tr class="${hasDiff ? 'diff-row' : ''}"><td>${esc(r.label)}</td>${r.vals.map((v) => `<td>${v}</td>`).join('')}</tr>`;
      }
    }

    body.innerHTML = `
      <table class="compare-table">
        <thead>
          <tr>
            <th>Specification</th>
            ${headerCols}
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>`;
  }

  function renderDetailModal(ovenId, jumpToVideo = false) {
    const oven = OVENS.find((o) => o.id === ovenId);
    if (!oven) return;

    state.activeDetailId = ovenId;
    const imgs = oven.images || [];
    if (state.detailPhotoIndex >= imgs.length) state.detailPhotoIndex = 0;
    const activeImg = imgs[state.detailPhotoIndex] || imgs[0] || { url: '', caption: '' };

    $('detail-eyebrow').textContent = `${oven.brand} • Model ${oven.model} • ${installLabel(oven.installationType)} • ${cooktopLabel(oven.cooktopType)}${oven.dualFuel ? ' (Dual Fuel)' : ''}`;
    $('detail-modal-title').textContent = oven.name;

    const canEmbedYoutube = window.location.protocol === 'http:' || window.location.protocol === 'https:';

    const videosHtml =
      oven.videos && oven.videos.length > 0
        ? `<div class="videos-grid">
            ${oven.videos
              .map((v) => {
                if (canEmbedYoutube && v.youtubeId) {
                  return `
                  <div class="video-card">
                    <div class="video-embed-wrap">
                      <iframe src="https://www.youtube-nocookie.com/embed/${esc(v.youtubeId)}" title="${esc(v.title)}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>
                    </div>
                    <div class="video-meta">
                      <span>${esc(v.title)}</span>
                      <a href="${esc(v.url)}" target="_blank" rel="noopener noreferrer">YouTube ↗</a>
                    </div>
                  </div>`;
                }
                const thumb = v.youtubeId ? `https://i.ytimg.com/vi/${esc(v.youtubeId)}/hqdefault.jpg` : '';
                return `
                <div class="video-card">
                  <a class="video-fallback-link" href="${esc(v.url)}" target="_blank" rel="noopener noreferrer">
                    ${thumb ? `<img src="${thumb}" alt="${esc(v.title)}" loading="lazy">` : ''}
                    <span class="video-play-overlay" aria-hidden="true">▶</span>
                  </a>
                  <div class="video-meta">
                    <span>${esc(v.title)}</span>
                    <a href="${esc(v.url)}" target="_blank" rel="noopener noreferrer">Watch ↗</a>
                  </div>
                </div>`;
              })
              .join('')}
          </div>`
        : `<p style="color:var(--text-muted);font-size:0.86rem">No videos linked for this model yet.</p>`;

    const isCompared = state.compareIds.includes(oven.id);
    const isSaved = state.favorites.has(oven.id);

    $('detail-modal-body').innerHTML = `
      <div class="detail-grid">
        <div>
          <div class="gallery-stage">
            ${imgs.length > 1 ? '<button type="button" class="gallery-nav-btn gallery-prev" id="gallery-prev" aria-label="Previous photo">‹</button>' : ''}
            <img id="detail-main-img" src="${esc(activeImg.url)}" alt="${esc(activeImg.caption || oven.name)}" referrerpolicy="no-referrer">
            ${imgs.length > 1 ? '<button type="button" class="gallery-nav-btn gallery-next" id="gallery-next" aria-label="Next photo">›</button>' : ''}
          </div>
          <div class="gallery-caption" id="detail-img-caption">${esc(activeImg.caption || activeImg.category || '')} (${state.detailPhotoIndex + 1} of ${imgs.length})</div>
          <div class="gallery-strip">
            ${imgs
              .map(
                (img, idx) => `
              <button type="button" class="${idx === state.detailPhotoIndex ? 'active' : ''}" data-detail-thumb="${idx}">
                <img src="${esc(img.url)}" alt="${esc(img.caption || img.category)}" loading="lazy" referrerpolicy="no-referrer">
                <span>${esc(img.category)}</span>
              </button>`
              )
              .join('')}
          </div>
        </div>

        <div>
          <div style="display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin-bottom:12px">
            <div>
              <span style="font-size:1.75rem;font-weight:800">${fmtPrice(oven.price.street)}</span>
              ${oven.price.msrp && oven.price.msrp > oven.price.street ? `<span style="margin-left:8px;color:var(--text-muted);text-decoration:line-through">MSRP ${fmtPrice(oven.price.msrp)}</span>` : ''}
            </div>
            <div style="display:flex;gap:8px">
              <button type="button" class="btn btn-secondary btn-sm" data-toggle-fav="${esc(oven.id)}">${isSaved ? '♥ Saved' : '♡ Save'}</button>
              <button type="button" class="btn btn-primary btn-sm" data-toggle-compare="${esc(oven.id)}">${isCompared ? '✓ Comparing' : '+ Compare'}</button>
            </div>
          </div>

          <div class="steam-box" style="margin-bottom:14px">
            <div class="steam-box-title">♨ ${esc(oven.steam.typeLabel || STEAM_LABELS[oven.steam.type])}</div>
            <div class="steam-box-desc">${esc(oven.steam.summary)}</div>
          </div>

          <h3 style="margin:0 0 8px;font-size:0.9rem">Dimensions &amp; Fit</h3>
          <div class="dims-cards">
            <div class="dim-card"><span>Width</span><strong>${fmtIn(oven.dimensions.widthIn)}</strong></div>
            <div class="dim-card"><span>Height</span><strong>${fmtIn(oven.dimensions.heightIn)}</strong></div>
            <div class="dim-card"><span>Depth (w/ Handle)</span><strong>${fmtIn(oven.dimensions.depthWithHandleIn)}</strong></div>
            <div class="dim-card"><span>Depth (No Handle)</span><strong>${fmtIn(oven.dimensions.depthWithoutHandleIn)}</strong></div>
            <div class="dim-card"><span>Cutout (W × D${oven.dimensions.cutoutHeightIn ? ' × H' : ''})</span><strong>${fmtIn(oven.dimensions.cutoutWidthIn)} × ${fmtIn(oven.dimensions.cutoutDepthIn)}${oven.dimensions.cutoutHeightIn ? ' × ' + fmtIn(oven.dimensions.cutoutHeightIn) : ''}</strong></div>
            <div class="dim-card"><span>Oven Capacity</span><strong>${oven.dimensions.ovenCapacityCuFt} cu. ft.</strong></div>
          </div>

          <div class="detail-section">
            <h3>${oven.installationType === 'built-in' ? 'Installation & Core Specs' : 'Cooktop & Core Specs'}</h3>
            <ul style="margin:0;padding-left:18px;font-size:0.86rem;display:grid;gap:4px">
              <li><strong>Install Type:</strong> ${esc(INSTALL_LABELS[oven.installationType] || oven.installationType)}${oven.specs.underCounterApproved ? ' (Under-counter approved)' : ''}</li>
              <li><strong>${oven.installationType === 'built-in' ? 'Cooktop Pairing:' : 'Cooktop:'}</strong> ${oven.installationType === 'built-in' ? esc(oven.cooktop.summary) : `${oven.cooktop.burnerCount} burners • Max ${esc(oven.cooktop.maxPowerLabel)} — ${esc(oven.cooktop.summary)}`}</li>
              ${oven.specs.electrical ? `<li><strong>Electrical:</strong> ${esc(oven.specs.electrical)}</li>` : ''}
              <li><strong>Convection:</strong> ${esc(oven.specs.convectionType)}</li>
              <li><strong>Controls:</strong> ${esc(oven.specs.controlType)}</li>
              <li><strong>Drawer:</strong> ${esc(oven.specs.drawerType)} • <strong>Finish:</strong> ${esc(oven.finish)}</li>
              <li><strong>Warranty:</strong> ${esc(oven.specs.warranty)}</li>
            </ul>
          </div>

          <div class="detail-section">
            <h3>Where to Buy</h3>
            <div style="display:flex;flex-wrap:wrap;gap:8px">
              ${(oven.retailers || [])
                .map(
                  (r) => `<a class="btn btn-secondary btn-sm" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${esc(r.name)}${typeof r.price === 'number' ? ' • ' + fmtPrice(r.price) : ''} ↗</a>`
                )
                .join('')}
            </div>
          </div>
        </div>
      </div>

      ${
        oven.highlights && oven.highlights.length
          ? `<div class="detail-section">
              <h3>Key Highlights</h3>
              <ul style="margin:0;padding-left:18px;font-size:0.88rem;display:grid;gap:4px">
                ${oven.highlights.map((h) => `<li>${esc(h)}</li>`).join('')}
              </ul>
            </div>`
          : ''
      }

      <div class="detail-section">
        <h3>Full Feature Checklist (${countEnabledFeatures(oven)} of ${FEATURES.length})</h3>
        <div class="feature-checklist">
          ${FEATURES.map((f) => {
            const has = Boolean(oven.features[f.key]);
            return `<div class="feature-check-item ${has ? '' : 'missing'}" title="${esc(f.description || '')}">
              <span class="${has ? 'check-yes' : 'check-no'}">${has ? '✓' : '—'}</span>
              <span>${esc(f.label)}</span>
            </div>`;
          }).join('')}
        </div>
      </div>

      <div class="detail-section" id="detail-videos-section">
        <h3>Videos &amp; Walkthroughs</h3>
        ${videosHtml}
      </div>

      <div class="detail-section">
        <h3>Your Notes (saved locally in this browser)</h3>
        <textarea class="notes-textarea" id="detail-notes-input" placeholder="Jot down showroom impressions, delivery lead times, or kitchen fit notes...">${esc(state.notes[oven.id] || '')}</textarea>
      </div>
    `;

    openModal('detail-modal');

    const notesEl = $('detail-notes-input');
    if (notesEl) {
      notesEl.addEventListener('input', () => {
        state.notes[oven.id] = notesEl.value;
        savePersisted();
      });
    }

    if (jumpToVideo) {
      const vidSec = $('detail-videos-section');
      if (vidSec) vidSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function findOvenByKey(key) {
    if (!key) return null;
    const norm = String(key).trim().toLowerCase();
    return (
      OVENS.find((o) => o.id.toLowerCase() === norm) ||
      OVENS.find((o) => o.model.toLowerCase() === norm) ||
      OVENS.find((o) => o.model.replace(/[\s/-]+/g, '').toLowerCase() === norm.replace(/[\s/-]+/g, '')) ||
      null
    );
  }

  function buildShareUrl(paramsObj) {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(paramsObj)) {
      if (v !== undefined && v !== null && v !== '') params.set(k, String(v));
    }
    const qs = params.toString();
    const base = window.location.href.split(/[?#]/)[0];
    if (!qs) return base;
    if (window.location.protocol === 'file:') {
      return `${base}#${qs}`;
    }
    return `${base}?${qs}`;
  }

  function syncUrlState(paramsObj) {
    try {
      const nextUrl = buildShareUrl(paramsObj || {});
      window.history.replaceState(null, '', nextUrl);
    } catch {
      // Ignore history API restrictions in sandboxed viewers
    }
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.hidden = true;
    }, 2800);
  }

  async function copyShareUrl(url, label) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(url);
        showToast(`✓ Copied ${label}`);
        return;
      }
    } catch {
      // Fallback below
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = url;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      if (ok) {
        showToast(`✓ Copied ${label}`);
        return;
      }
    } catch {
      // Final fallback below
    }
    window.prompt('Copy this shareable link:', url);
  }

  function getCompareShareUrl() {
    if (state.compareIds.length === 1) {
      return buildShareUrl({ oven: state.compareIds[0] });
    }
    return buildShareUrl({
      compare: state.compareIds.join(','),
      ...(state.diffOnly ? { diff: '1' } : {})
    });
  }

  function applyInitialDeepLink() {
    const rawSearch = window.location.search ? window.location.search.slice(1) : '';
    const rawHash = window.location.hash ? window.location.hash.slice(1) : '';
    const params = new URLSearchParams(rawSearch || rawHash);

    const compareParam = params.get('compare');
    const ovenParam = params.get('oven');
    const diffParam = params.get('diff');

    if (diffParam === '1' || diffParam === 'true') {
      state.diffOnly = true;
      const diffEl = $('toggle-diff-only');
      if (diffEl) diffEl.checked = true;
    }

    if (compareParam) {
      const ids = [];
      for (const token of compareParam.split(',')) {
        const found = findOvenByKey(token);
        if (found && !ids.includes(found.id) && ids.length < 6) {
          ids.push(found.id);
          if (found.installationType === 'built-in') {
            state.installTypes.add('built-in');
          }
        }
      }
      if (ids.length >= 2) {
        state.compareIds = ids;
        syncSidebarInputs();
        renderAll();
        renderCompareModal();
        openModal('compare-modal');
        return;
      }
      if (ids.length === 1) {
        syncSidebarInputs();
        renderAll();
        renderDetailModal(ids[0]);
        return;
      }
    }

    if (ovenParam) {
      const found = findOvenByKey(ovenParam);
      if (found) {
        if (found.installationType === 'built-in') {
          state.installTypes.add('built-in');
          syncSidebarInputs();
          renderAll();
        }
        renderDetailModal(found.id);
      }
    }
  }

  function openModal(id) {
    $(id).hidden = false;
    document.body.classList.add('modal-open');
    if (id === 'detail-modal' && state.activeDetailId) {
      syncUrlState({ oven: state.activeDetailId });
    } else if (id === 'compare-modal' && state.compareIds.length >= 2) {
      syncUrlState({
        compare: state.compareIds.join(','),
        ...(state.diffOnly ? { diff: '1' } : {})
      });
    }
  }

  function closeModal(id) {
    $(id).hidden = true;
    if ($('compare-modal').hidden && $('detail-modal').hidden) {
      document.body.classList.remove('modal-open');
      syncUrlState({});
    } else if (!$('compare-modal').hidden && state.compareIds.length >= 2) {
      syncUrlState({
        compare: state.compareIds.join(','),
        ...(state.diffOnly ? { diff: '1' } : {})
      });
    }
  }

  function syncSidebarInputs() {
    document.querySelectorAll('[data-filter-install]').forEach((el) => {
      el.checked = state.installTypes.has(el.dataset.filterInstall);
    });
    document.querySelectorAll('[data-filter-steam]').forEach((el) => {
      el.checked = state.steamTypes.has(el.dataset.filterSteam);
    });
    document.querySelectorAll('[data-filter-brand]').forEach((el) => {
      el.checked = state.brands.has(el.dataset.filterBrand);
    });
    document.querySelectorAll('[data-filter-feature]').forEach((el) => {
      el.checked = state.features.has(el.dataset.filterFeature);
    });
    $('filter-has-video').checked = state.hasVideoOnly;
  }

  function resetAllFilters() {
    state.cooktop = 'all';
    state.search = '';
    state.priceMin = '';
    state.priceMax = '';
    state.maxWidth = '';
    state.minCapacity = '';
    state.installTypes = new Set(DEFAULT_INSTALL_TYPES);
    state.steamTypes.clear();
    state.brands.clear();
    state.features.clear();
    state.hasVideoOnly = false;
    state.favoritesOnly = false;

    $('search-input').value = '';
    $('price-min').value = '';
    $('price-max').value = '';
    $('max-width').value = '';
    $('min-capacity').value = '';
    syncSidebarInputs();
    renderAll();
  }

  function renderAll() {
    const filtered = getFilteredOvens();
    const builtInEnabled = state.installTypes.has('built-in');
    const totalBuiltIn = OVENS.filter((o) => o.installationType === 'built-in').length;
    const totalRanges = OVENS.length - totalBuiltIn;

    // Update cooktop tabs
    document.querySelectorAll('.cooktop-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.cooktop === state.cooktop);
    });

    // Update Built-In toggle button
    const biBtn = $('btn-toggle-builtin');
    if (biBtn) {
      biBtn.setAttribute('aria-pressed', String(builtInEnabled));
    }

    // Update saved button
    $('saved-count').textContent = String(state.favorites.size);
    $('btn-favorites-only').setAttribute('aria-pressed', String(state.favoritesOnly));

    // Update view toggle
    document.querySelectorAll('.view-btn').forEach((btn) => {
      const isAct = btn.dataset.view === state.viewMode;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-pressed', String(isAct));
    });

    // Price preset active highlight
    document.querySelectorAll('#price-presets .chip-btn').forEach((btn) => {
      btn.classList.toggle('active', state.priceMax === btn.dataset.maxPrice);
    });

    $('results-count').textContent = builtInEnabled
      ? `Showing ${filtered.length} of ${OVENS.length} ovens (ranges + built-in)`
      : `Showing ${filtered.length} of ${totalRanges} ranges (${totalBuiltIn} built-in hidden by default)`;
    renderActiveFilterChips();

    const empty = filtered.length === 0;
    $('empty-state').hidden = !empty;

    if (empty) {
      $('cards-view').hidden = true;
      $('table-view').hidden = true;
    } else if (state.viewMode === 'table') {
      $('cards-view').hidden = true;
      $('table-view').hidden = false;
      renderTable(filtered);
    } else {
      $('cards-view').hidden = false;
      $('table-view').hidden = true;
      $('cards-grid').innerHTML = filtered.map(renderCardHtml).join('');
    }

    renderCompareTray();
  }

  function openFilterDrawer() {
    $('filter-sidebar').classList.add('open');
    $('drawer-backdrop').hidden = false;
    $('btn-open-filters').setAttribute('aria-expanded', 'true');
  }

  function closeFilterDrawer() {
    $('filter-sidebar').classList.remove('open');
    $('drawer-backdrop').hidden = true;
    $('btn-open-filters').setAttribute('aria-expanded', 'false');
  }

  function toggleCompare(id) {
    const idx = state.compareIds.indexOf(id);
    if (idx >= 0) {
      state.compareIds.splice(idx, 1);
    } else {
      if (state.compareIds.length >= 6) {
        alert('You can compare up to 6 ranges at a time.');
        return;
      }
      state.compareIds.push(id);
    }
    renderAll();
    if (!$('compare-modal').hidden) renderCompareModal();
    if (!$('detail-modal').hidden && state.activeDetailId === id) renderDetailModal(id);
  }

  function toggleFavorite(id) {
    if (state.favorites.has(id)) state.favorites.delete(id);
    else state.favorites.add(id);
    savePersisted();
    renderAll();
    if (!$('detail-modal').hidden && state.activeDetailId === id) renderDetailModal(id);
  }

  function wireEvents() {
    // Cooktop tabs
    $('cooktop-tabs').addEventListener('click', (e) => {
      const btn = e.target.closest('.cooktop-tab');
      if (!btn) return;
      state.cooktop = btn.dataset.cooktop;
      renderAll();
    });

    // View mode
    document.querySelector('.view-toggle').addEventListener('click', (e) => {
      const btn = e.target.closest('.view-btn');
      if (!btn) return;
      state.viewMode = btn.dataset.view;
      renderAll();
    });

    // Built-In toggle button
    const biBtn = $('btn-toggle-builtin');
    if (biBtn) {
      biBtn.addEventListener('click', () => {
        if (state.installTypes.has('built-in')) state.installTypes.delete('built-in');
        else state.installTypes.add('built-in');
        syncSidebarInputs();
        renderAll();
      });
    }

    // Saved filter
    $('btn-favorites-only').addEventListener('click', () => {
      state.favoritesOnly = !state.favoritesOnly;
      renderAll();
    });

    // Export notes
    $('btn-export-notes').addEventListener('click', () => {
      const payload = {
        exportedAt: new Date().toISOString(),
        favorites: Array.from(state.favorites),
        notes: state.notes
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'ovenselect-notes.json';
      a.click();
      URL.revokeObjectURL(url);
    });

    // Drawer controls
    $('btn-open-filters').addEventListener('click', openFilterDrawer);
    $('btn-close-filters').addEventListener('click', closeFilterDrawer);
    $('drawer-backdrop').addEventListener('click', closeFilterDrawer);

    // Search & numeric filters
    $('search-input').addEventListener('input', (e) => {
      state.search = e.target.value;
      renderAll();
    });
    $('price-min').addEventListener('input', (e) => {
      state.priceMin = e.target.value;
      renderAll();
    });
    $('price-max').addEventListener('input', (e) => {
      state.priceMax = e.target.value;
      renderAll();
    });
    $('max-width').addEventListener('input', (e) => {
      state.maxWidth = e.target.value;
      renderAll();
    });
    $('min-capacity').addEventListener('input', (e) => {
      state.minCapacity = e.target.value;
      renderAll();
    });

    // Price presets
    $('price-presets').addEventListener('click', (e) => {
      const btn = e.target.closest('.chip-btn');
      if (!btn) return;
      const val = btn.dataset.maxPrice;
      state.priceMax = state.priceMax === val ? '' : val;
      $('price-max').value = state.priceMax;
      renderAll();
    });

    // Sidebar checkboxes
    $('filter-sidebar').addEventListener('change', (e) => {
      const t = e.target;
      if (t.dataset.filterInstall) {
        if (t.checked) state.installTypes.add(t.dataset.filterInstall);
        else state.installTypes.delete(t.dataset.filterInstall);
        renderAll();
      } else if (t.dataset.filterSteam) {
        if (t.checked) state.steamTypes.add(t.dataset.filterSteam);
        else state.steamTypes.delete(t.dataset.filterSteam);
        renderAll();
      } else if (t.dataset.filterBrand) {
        if (t.checked) state.brands.add(t.dataset.filterBrand);
        else state.brands.delete(t.dataset.filterBrand);
        renderAll();
      } else if (t.dataset.filterFeature) {
        if (t.checked) state.features.add(t.dataset.filterFeature);
        else state.features.delete(t.dataset.filterFeature);
        renderAll();
      } else if (t.id === 'filter-has-video') {
        state.hasVideoOnly = t.checked;
        renderAll();
      }
    });

    // Reset buttons
    $('btn-reset-filters').addEventListener('click', resetAllFilters);
    $('btn-empty-reset').addEventListener('click', resetAllFilters);

    // Sort select
    $('sort-select').addEventListener('change', (e) => {
      state.sortBy = e.target.value;
      renderAll();
    });

    // Compare tray buttons
    $('btn-share-compare-tray').addEventListener('click', () => {
      if (state.compareIds.length === 0) return;
      copyShareUrl(getCompareShareUrl(), `link to ${state.compareIds.length} compared oven${state.compareIds.length > 1 ? 's' : ''}`);
    });
    $('btn-share-compare-modal').addEventListener('click', () => {
      if (state.compareIds.length === 0) return;
      copyShareUrl(getCompareShareUrl(), `comparison link (${state.compareIds.length} ovens)`);
    });
    $('btn-share-detail-modal').addEventListener('click', () => {
      if (!state.activeDetailId) return;
      const o = OVENS.find((x) => x.id === state.activeDetailId);
      copyShareUrl(buildShareUrl({ oven: state.activeDetailId }), o ? `link to ${o.brand} ${o.model}` : 'oven link');
    });
    $('btn-clear-compare').addEventListener('click', () => {
      state.compareIds = [];
      renderAll();
    });
    $('btn-open-compare').addEventListener('click', () => {
      renderCompareModal();
      openModal('compare-modal');
    });
    $('toggle-diff-only').addEventListener('change', (e) => {
      state.diffOnly = e.target.checked;
      renderCompareModal();
      if (!$('compare-modal').hidden && state.compareIds.length >= 2) {
        syncUrlState({
          compare: state.compareIds.join(','),
          ...(state.diffOnly ? { diff: '1' } : {})
        });
      }
    });

    // Delegated clicks across cards, table, modals, tray
    document.body.addEventListener('click', (e) => {
      const closeBtn = e.target.closest('[data-close-modal]');
      if (closeBtn) {
        closeModal(closeBtn.dataset.closeModal);
        return;
      }

      if (e.target.classList.contains('modal-overlay')) {
        closeModal(e.target.id);
        return;
      }

      const thumbBtn = e.target.closest('[data-card-thumb]');
      if (thumbBtn) {
        const id = thumbBtn.dataset.cardThumb;
        state.cardPhotoIndex[id] = Number(thumbBtn.dataset.idx);
        renderAll();
        return;
      }

      const detailThumb = e.target.closest('[data-detail-thumb]');
      if (detailThumb && state.activeDetailId) {
        state.detailPhotoIndex = Number(detailThumb.dataset.detailThumb);
        renderDetailModal(state.activeDetailId);
        return;
      }

      if (e.target.id === 'gallery-prev' && state.activeDetailId) {
        const oven = OVENS.find((o) => o.id === state.activeDetailId);
        const len = oven ? oven.images.length : 1;
        state.detailPhotoIndex = (state.detailPhotoIndex - 1 + len) % len;
        renderDetailModal(state.activeDetailId);
        return;
      }

      if (e.target.id === 'gallery-next' && state.activeDetailId) {
        const oven = OVENS.find((o) => o.id === state.activeDetailId);
        const len = oven ? oven.images.length : 1;
        state.detailPhotoIndex = (state.detailPhotoIndex + 1) % len;
        renderDetailModal(state.activeDetailId);
        return;
      }

      const favBtn = e.target.closest('[data-toggle-fav]');
      if (favBtn) {
        toggleFavorite(favBtn.dataset.toggleFav);
        return;
      }

      const shareOvenBtn = e.target.closest('[data-share-oven]');
      if (shareOvenBtn) {
        const id = shareOvenBtn.dataset.shareOven;
        const o = OVENS.find((x) => x.id === id);
        copyShareUrl(buildShareUrl({ oven: id }), o ? `link to ${o.brand} ${o.model}` : 'oven link');
        return;
      }

      const openDetailBtn = e.target.closest('[data-open-detail]');
      if (openDetailBtn) {
        if (openDetailBtn.tagName === 'A') e.preventDefault();
        state.detailPhotoIndex = 0;
        renderDetailModal(openDetailBtn.dataset.openDetail, openDetailBtn.dataset.jumpVideo === '1');
        return;
      }

      const tableSortTh = e.target.closest('[data-table-sort]');
      if (tableSortTh) {
        state.sortBy = tableSortTh.dataset.tableSort;
        $('sort-select').value = state.sortBy;
        renderAll();
        return;
      }

      // Compare toggle for button elements (checkboxes handled in change listener)
      const cmpBtn = e.target.closest('button[data-toggle-compare]');
      if (cmpBtn) {
        toggleCompare(cmpBtn.dataset.toggleCompare);
      }
    });

    document.body.addEventListener('change', (e) => {
      const cmpInput = e.target.closest('input[data-toggle-compare]');
      if (cmpInput) {
        toggleCompare(cmpInput.dataset.toggleCompare);
      }
    });

    // Escape closes modals / drawer
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!$('detail-modal').hidden) closeModal('detail-modal');
        else if (!$('compare-modal').hidden) closeModal('compare-modal');
        else closeFilterDrawer();
      }
    });
  }

  buildSidebarFilters();
  wireEvents();
  renderAll();
  applyInitialDeepLink();
})();
