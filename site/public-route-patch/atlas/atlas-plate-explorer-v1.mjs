// Selected flowering specimen with a clickable SVG wire-map: region
// polygons traced over the plant replace the old numbered pins. Modes:
// wire map, transparent, internal anatomy, and an exploded schematic.
// Percent coordinates refer to the full untrimmed PNG.
import { buildPanelModel, RELATED_STRUCTURES, renderConfidenceBadge, renderScienceSections } from './atlas-learning-panel-v1.mjs';
import { renderStructureGallery, buildTopicView, EXTRA_TOPICS, extraTopicById, systemTopic, crossLinksForStructure } from './atlas-structure-gallery-v1.mjs';
import { structureInfo } from './atlas-structure-info-v1.mjs';
import { PLATE_REGIONS, WIRE_MAP_MODES, polygonPoints, regionCentroid, regionsForMode, isMode } from './atlas-wire-map-v1.mjs';

export const PLATE_SLOT_ID = 'ATLAS-REF-005';
// Legacy marker anchors (kept for journey/other consumers); the wire-map
// regions in atlas-wire-map-v1.mjs are the click targets now.
export const PLATE_HOTSPOTS = Object.freeze([
  { id: 'flower-anatomy', x: 50, y: 9, label: 'Top flower (cola)' },
  { id: 'stigma', x: 24, y: 17, label: 'Stigmas' },
  { id: 'trichomes-resin', x: 72, y: 16, label: 'Resin glands' },
  { id: 'bract', x: 44, y: 29, label: 'Bracts' },
  { id: 'sugar-leaf', x: 60, y: 13, label: 'Sugar leaf' },
  { id: 'pistillate-flower', x: 82, y: 36, label: 'Side flower' },
  { id: 'leaf-module', x: 18, y: 45, label: 'Fan leaf' },
  { id: 'petiole', x: 33, y: 51, label: 'Leaf stalk' },
  { id: 'leaflet', x: 71, y: 51, label: 'Leaflets' },
  { id: 'leaf-margin', x: 90, y: 46, label: 'Leaf edge' },
  { id: 'preflower-site', x: 54, y: 39, label: 'Preflower site' },
  { id: 'nodes-branching', x: 49, y: 55, label: 'Node' },
  { id: 'internode', x: 50, y: 47, label: 'Internode' },
  { id: 'stem-vascular', x: 50, y: 64, label: 'Stem' },
  { id: 'root-crown', x: 50, y: 71, label: 'Root crown' },
  { id: 'root-system', x: 49, y: 82, label: 'Root system' },
  { id: 'lateral-root', x: 63, y: 79, label: 'Side roots' },
  { id: 'fine-roots', x: 34, y: 87, label: 'Fine roots' },
  { id: 'root-tip', x: 49, y: 97, label: 'Root tips' },
].map(Object.freeze));
export { PLATE_REGIONS, WIRE_MAP_MODES };

// --- Improve7: numbered annotation pins --------------------------------
// Optional overlay (default off, plate stays clean). Each pin's anchor
// is the measured centroid of its traced wire-map region — a teaching
// guide at the region centre, not an exact anatomical point. Numbers
// are stable (region order) across modes; internal-layer pins only show
// in modes where internal regions are visible/clickable, and anchors
// follow the exploded offset in exploded mode.
//
// --- Improve8: pin cluster declutter -----------------------------------
// Where anchors sit close together (the stem cluster in transparent /
// internal modes) the numbered discs would overlap. Anchors never move:
// declutterPins() moves only the disc, by deterministic iterative
// separation in percent space, and the UI draws a leader line from the
// disc back to a dot on the true centroid. No anatomy is invented — a
// moved disc is a label position, and the caption says so.
// Percent space is aspect-adjusted (the plate is taller than wide, so a
// y percent is a longer pixel distance than an x percent).
export const PIN_ASPECT = 1.5;
export const PIN_MIN_DISTANCE = 6.5;
export function declutterPins(pins, { minDistance = PIN_MIN_DISTANCE, iterations = 300 } = {}) {
  const visible = pins.filter((p) => p.visible);
  const pts = visible.map((p) => ({ x: p.x, y: p.y }));
  const clampDisc = (pt) => {
    pt.x = Math.min(97, Math.max(3, pt.x));
    pt.y = Math.min(98, Math.max(2, pt.y));
  };
  pts.forEach(clampDisc);
  for (let iter = 0; iter < iterations; iter++) {
    // Weak spring back to the anchor, so discs stay near their part.
    pts.forEach((pt, i) => {
      pt.x += (visible[i].x - pt.x) * 0.02;
      pt.y += (visible[i].y - pt.y) * 0.02;
    });
    let moved = 0;
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        let dx = pts[j].x - pts[i].x;
        let dy = (pts[j].y - pts[i].y) * PIN_ASPECT;
        let d = Math.hypot(dx, dy);
        if (d >= minDistance) continue;
        if (d < 1e-6) { // coincident anchors: deterministic split angle
          const angle = i * 2.399963;
          dx = Math.cos(angle); dy = Math.sin(angle); d = 1;
        }
        const push = ((minDistance - d) / 2) * 0.9;
        const ux = dx / d; const uy = dy / d;
        pts[i].x -= ux * push; pts[i].y -= (uy * push) / PIN_ASPECT;
        pts[j].x += ux * push; pts[j].y += (uy * push) / PIN_ASPECT;
        moved += push;
      }
    }
    pts.forEach(clampDisc);
    if (moved < 1e-4) break;
  }
  const discById = new Map(visible.map((p, i) => [p.id, pts[i]]));
  return pins.map((p) => {
    const disc = discById.get(p.id) ?? { x: p.x, y: p.y };
    const offset = Math.hypot(disc.x - p.x, (disc.y - p.y) * PIN_ASPECT);
    return { ...p, discX: disc.x, discY: disc.y, offset, decluttered: offset > 0.8 };
  });
}
export function platePinData(mode = 'wire') {
  const visible = new Set(regionsForMode(mode).map((r) => r.id));
  const anchors = PLATE_REGIONS.map((r, i) => {
    const c = regionCentroid(r);
    const ex = mode === 'exploded' ? r.explode : { dx: 0, dy: 0 };
    // Clamp to the plate so an exploded pin at the very top/bottom edge
    // (shoot apex, root tips) stays on the image.
    const clamp = (v) => Math.min(100, Math.max(0, v));
    return {
      id: r.id, label: r.label, layer: r.layer, number: i + 1,
      centroidX: c.x, centroidY: c.y, x: clamp(c.x + ex.dx), y: clamp(c.y + ex.dy),
      visible: visible.has(r.id),
    };
  });
  // x/y stay the true anchor (centroid, plus exploded offset); discX/
  // discY are the decluttered label positions drawn in the UI.
  return declutterPins(anchors);
}
// --- Improve8: zoom to the selected region ------------------------------
// Pure transform: scale the plate and translate so the selected region
// anchor moves toward the centre, clamped so the scaled plate always
// covers the frame (no empty edges, no page overflow). Percent
// translation is relative to the plate element on each axis.
export const PLATE_ZOOM_SCALE = 1.9;
export function plateZoomTransform(anchor, scale = PLATE_ZOOM_SCALE) {
  const clampT = (v) => Math.min(0, Math.max(100 - 100 * scale, v));
  const tx = clampT(50 - scale * anchor.x);
  const ty = clampT(50 - scale * anchor.y);
  return { scale, tx, ty, css: `translate(${tx}%, ${ty}%) scale(${scale})` };
}


// --- Improve6: find-a-part search, short tours, visited progress -------
// Pure helpers (unit-tested). Copy is reused from structure-info /
// EXTRA_TOPICS / systems.json; synonyms are search words only, not science.
export const ATLAS_TOURS = Object.freeze([
  { id: 'start-here', label: 'Start here', steps: ['root-system', 'stem-vascular', 'leaf-module', 'flower-anatomy', 'trichomes-resin'] },
  { id: 'roots-to-flower', label: 'Roots to flower', steps: ['root-tip', 'fine-roots', 'root-crown', 'nodes-branching', 'axillary-bud', 'preflower-site', 'pistillate-flower', 'bract', 'stigma'] },
  { id: 'flower-close-up', label: 'Flower close-up', steps: ['flower-anatomy', 'bract', 'sugar-leaf', 'stigma', 'ovary-ovule', 'trichomes-resin', 'trichome-gland-head'] },
].map((t) => Object.freeze({ ...t, steps: Object.freeze([...t.steps]) })));
export const SEARCH_SYNONYMS = Object.freeze({
  'flower-anatomy': 'bud cola top flower cluster', 'stigma': 'hairs pistil white hairs',
  'trichomes-resin': 'resin frost crystals glands', 'trichome-gland-head': 'resin head cloudy amber clear',
  'leaf-module': 'fan leaf big leaf', 'petiole': 'leaf stalk stem of leaf', 'leaf-margin': 'leaf edge teeth serrated',
  'leaflet': 'finger leaf blade part', 'stem-vascular': 'stalk trunk plumbing xylem phloem',
  'nodes-branching': 'joint branch point', 'axillary-bud': 'side shoot new branch',
  'apical-meristem': 'growing tip top shoot apex', 'root-system': 'roots underground',
  'fine-roots': 'root hairs absorbing', 'preflower-site': 'sex male female first sign',
  'pistillate-flower': 'female flower', 'bract': 'calyx scale', 'sugar-leaf': 'small leaf in bud',
  'ovary-ovule': 'seed inside egg', 'stomatal-surface': 'pores breathing underside',
  'male-flower-pollen': 'male pollen sacs balls', 'seed-and-germination': 'seed sprout germination',
  'compare-male-female': 'male vs female sex difference', 'compare-indica-sativa': 'indica sativa type difference',
  'compare-seeded-unseeded': 'seeded unseeded seeds inside flower', 'disorders': 'sick yellow spots pests problem deficiency',
  'maturity-signs': 'ready ripe cloudy amber harvest timing signs', 'stipules': 'small spikes leaf base',
});
export const VISITED_KEY = 'dtf.atlas.visited-parts.v1';
export const normalizeSearch = (q) => String(q ?? '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
export function buildSearchIndex({ hotspots = [], systems = [] } = {}) {
  const part = (h) => { const info = structureInfo(h.id);
    return { key: h.id, label: h.label, kind: 'Plant part', synonyms: normalizeSearch(SEARCH_SYNONYMS[h.id] ?? ''), terms: normalizeSearch(`${h.label} ${info?.title ?? ''} ${info?.summary ?? ''} ${SEARCH_SYNONYMS[h.id] ?? ''} ${h.id.replaceAll('-', ' ')}`) }; };
  return [
    ...hotspots.map(part),
    ...EXTRA_TOPICS.map((t) => ({ key: `topic:${t.id}`, label: t.label, kind: 'Topic', synonyms: normalizeSearch(SEARCH_SYNONYMS[t.id] ?? ''), terms: normalizeSearch(`${t.label} ${SEARCH_SYNONYMS[t.id] ?? ''} ${t.id.replaceAll('-', ' ')}`) })),
    ...(systems ?? []).map((sys) => ({ key: `topic:system:${sys.id}`, label: sys.title, kind: 'Plant system', terms: normalizeSearch(`${sys.title} ${sys.summary ?? ''} ${sys.id.replaceAll('-', ' ')}`) })),
    ...ATLAS_TOURS.map((t) => ({ key: `tour:${t.id}`, label: `${t.label} tour`, kind: 'Short tour', terms: normalizeSearch(`${t.label} tour guide path`) })),
  ];
}
export function searchAtlas(index, query, limit = 8) {
  const q = normalizeSearch(query); if (!q) return [];
  const tokens = q.split(' ');
  return index.map((e) => {
    let score = 0; const label = normalizeSearch(e.label);
    if (label === q) score += 100; else if (label.startsWith(q)) score += 60; else if (label.includes(q)) score += 15;
    for (const tok of tokens) {
      if ((e.synonyms ?? '').split(' ').includes(tok)) score += 30;
      else if (label.split(' ').some((w) => w.startsWith(tok))) score += 12;
      else if (e.terms.split(' ').some((w) => w.startsWith(tok))) score += 6;
      else if (e.terms.includes(tok)) score += 2; else score -= 25;
    }
    return { ...e, score };
  }).filter((e) => e.score > 0).sort((a, b) => b.score - a.score || a.label.localeCompare(b.label)).slice(0, limit);
}
export function parseVisited(raw, validIds) {
  try { const v = JSON.parse(raw ?? '[]'); const valid = new Set(validIds);
    return Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === 'string' && valid.has(x)))] : [];
  } catch { return []; }
}
export const markVisited = (list, id) => (list.includes(id) ? [...list] : [...list, id]);
export function shareUrl(href, key) { const u = new URL(href); u.searchParams.set('atlasPart', key); return u.toString(); }

const SVG_NS = 'http://www.w3.org/2000/svg';

export function mountPlateExplorer(host, { loadJSON, evidenceIdFor = (x) => x, context = null, basePath = '/atlas/assets/' } = {}) {
  const doc = host.ownerDocument;
  const el = (tag, cls, text) => { const n = doc.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
  host.replaceChildren();
  const stage = el('div', 'plate-stage');
  const panel = el('section', 'plate-panel');
  panel.setAttribute('aria-live', 'polite');
  panel.setAttribute('aria-label', 'Plant part details');
  host.append(stage, panel);
  let data = null; let lastRegion = null; let selected = null; let mode = 'wire'; let tour = null; let tourReturnFocus = null;
  // Improve8 zoom-to-part state. plateEls is filled once the plate is
  // built; the panel is outside the zoomed frame and never transforms.
  let zoomed = false; let plateEls = null;
  const selectedAnchor = () => (selected && !String(selected).startsWith('topic:')
    ? platePinData(mode).find((p) => p.id === selected && p.visible)
      ?? platePinData(mode).find((p) => p.id === selected)
    : null);
  function updateZoomBtn() {
    if (!plateEls?.zoomBtn) return;
    const anchor = selectedAnchor();
    plateEls.zoomBtn.disabled = !anchor;
    plateEls.zoomBtn.textContent = zoomed ? 'Reset view' : 'Zoom to part';
    plateEls.zoomBtn.classList.toggle('is-on', zoomed);
    plateEls.zoomBtn.setAttribute('aria-pressed', zoomed ? 'true' : 'false');
  }
  function applyZoom() {
    if (!plateEls?.inner) return;
    const anchor = zoomed ? selectedAnchor() : null;
    plateEls.inner.style.transform = anchor ? plateZoomTransform(anchor).css : '';
    plateEls.wrap.classList.toggle('is-zoomed', Boolean(anchor));
    updateZoomBtn();
  }
  function resetZoom() { zoomed = false; applyZoom(); }
  function toggleZoom() {
    if (!selectedAnchor()) return;
    zoomed = !zoomed;
    applyZoom();
    if (host._plateStatus) {
      host._plateStatus.textContent = zoomed
        ? 'Zoomed to the selected part. Reset view or press Escape to see the whole plant.'
        : 'Whole plant view.';
    }
  }
  const params = new URLSearchParams(doc.location?.search ?? '');
  if (isMode(params.get('atlasMode'))) mode = params.get('atlasMode');
  const validPartIds = () => (data?.hotspots ?? []).map((h) => h.id);
  const readVisited = () => { try { return parseVisited(doc.defaultView?.localStorage?.getItem(VISITED_KEY), validPartIds()); } catch { return []; } };
  const writeVisited = (list) => { try { doc.defaultView?.localStorage?.setItem(VISITED_KEY, JSON.stringify(list)); } catch {} };
  function shareButton(key, label) {
    const wrap = el('div', 'plate-share');
    const b = el('button', 'plate-related-btn', 'Copy link to this ' + label); b.type = 'button';
    const note = el('span', 'plate-share-note'); note.setAttribute('aria-live', 'polite');
    b.addEventListener('click', async () => {
      const url = shareUrl(doc.location.href, key);
      try { await doc.defaultView.navigator.clipboard.writeText(url); note.textContent = 'Link copied.'; }
      catch { const ta = el('textarea'); ta.value = url; doc.body.appendChild(ta); ta.select();
        try { doc.execCommand('copy'); note.textContent = 'Link copied.'; } catch { note.textContent = url; } ta.remove(); }
    });
    wrap.append(b, note); return wrap;
  }
  function tourBar() {
    if (!tour) return null;
    const t = ATLAS_TOURS.find((x) => x.id === tour.id); if (!t) return null;
    const bar = el('div', 'plate-tour'); bar.setAttribute('aria-label', `${t.label} tour`);
    const head = el('p', 'plate-tour-head', `${t.label} · Step ${tour.index + 1} of ${t.steps.length}`);
    head.tabIndex = -1;
    const info = structureInfo(t.steps[tour.index]);
    const copy = el('p', 'plate-tour-copy', info?.summary ?? '');
    const row = el('div', 'plate-related');
    const back = el('button', 'plate-related-btn', '← Back'); back.type = 'button'; back.disabled = tour.index === 0;
    back.addEventListener('click', () => stepTour(-1));
    const next = el('button', 'plate-related-btn', tour.index === t.steps.length - 1 ? 'Finish tour' : 'Next →'); next.type = 'button';
    next.addEventListener('click', () => stepTour(1));
    const exit = el('button', 'plate-related-btn', 'Exit tour'); exit.type = 'button';
    exit.addEventListener('click', () => endTour(true));
    row.append(back, next, exit); bar.append(head, copy, row);
    bar._head = head; return bar;
  }
  async function stepTour(delta) {
    const t = ATLAS_TOURS.find((x) => x.id === tour?.id); if (!t) return;
    const next = tour.index + delta;
    if (next >= t.steps.length) { endTour(true, `${t.label} tour finished. Pick any part, search, or start another tour.`); return; }
    tour.index = Math.max(0, next);
    await select(t.steps[tour.index]);
    panel.querySelector('.plate-tour-head')?.focus?.({ preventScroll: true });
  }
  async function startTour(id, btn = null) {
    const t = ATLAS_TOURS.find((x) => x.id === id); if (!t) return;
    tour = { id, index: 0 }; tourReturnFocus = btn;
    await select(t.steps[0]);
    panel.querySelector('.plate-tour-head')?.focus?.({ preventScroll: true });
  }
  function endTour(restoreFocus = false, message = null) {
    const id = tour?.id; tour = null; selected = null; resetZoom(); showIntro(message);
    // Intro re-renders, so restore focus to the new matching tour button.
    if (restoreFocus) (panel.querySelector(`[data-tour="${id}"]`) ?? panel.querySelector('.plate-search-input'))?.focus?.();
  }
  const ready = (async () => {
    const [hot, ana, ev, man, content, sys] = await Promise.all([
      loadJSON('/atlas/data/hotspots-v4.json', { hotspots: [] }),
      loadJSON('/atlas/data/anatomy-registry-v1.json', { structures: [] }),
      loadJSON('/atlas/data/evidence-registry-v1.json', { structures: [] }),
      loadJSON('/atlas/assets/atlas-visual-manifest-v1.json', { slots: [] }),
      loadJSON('/atlas/data/atlas-plate-content-v1.json', { plates: {} }),
      loadJSON('/atlas/data/systems.json', { systems: [] }),
    ]);
    data = { hotspots: hot.hotspots ?? [], anatomy: ana.structures ?? [],
      evidenceById: new Map((ev.structures ?? []).map((e) => [e.structureId, e])),
      manifest: man, content, systems: sys.systems ?? [], evidenceIdFor, context: context?.get ? context.get() : context };
    const fig = el('figure', 'plate-figure');
    const modeBar = el('div', 'plate-mode-bar');
    modeBar.setAttribute('role', 'group');
    modeBar.setAttribute('aria-label', 'Plant view mode');
    const modeNote = el('p', 'plate-mode-note');
    modeNote.setAttribute('aria-live', 'polite');
    const modeBtns = WIRE_MAP_MODES.map((m) => {
      const b = el('button', 'plate-mode-btn', m.label);
      b.type = 'button'; b.dataset.mode = m.id;
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', () => setMode(m.id));
      modeBar.appendChild(b);
      return b;
    });
    // Numbered pins toggle (default off so the plate stays clean).
    let pinsOn = false;
    const pinsBtn = el('button', 'plate-mode-btn plate-pins-toggle', 'Show pins');
    pinsBtn.type = 'button';
    pinsBtn.setAttribute('aria-pressed', 'false');
    pinsBtn.addEventListener('click', () => {
      pinsOn = !pinsOn;
      pinsBtn.textContent = pinsOn ? 'Hide pins' : 'Show pins';
      pinsBtn.classList.toggle('is-on', pinsOn);
      pinsBtn.setAttribute('aria-pressed', pinsOn ? 'true' : 'false');
      updatePins();
    });
    modeBar.appendChild(pinsBtn);
    // Zoom to part / Reset view (44px via .plate-mode-btn). Disabled
    // until a part with a traced region is selected; while zoomed,
    // selecting another part re-centres on it.
    const zoomBtn = el('button', 'plate-mode-btn plate-zoom-toggle', 'Zoom to part');
    zoomBtn.type = 'button';
    zoomBtn.disabled = true;
    zoomBtn.setAttribute('aria-pressed', 'false');
    zoomBtn.addEventListener('click', toggleZoom);
    modeBar.appendChild(zoomBtn);
    const img = el('img', 'plate-img');
    img.alt = 'Flowering cannabis illustration with exposed roots';
    img.width = 1024; img.height = 1536; img.decoding = 'async';
    img.fetchPriority = 'high'; img.loading = 'eager';
    img.style.backgroundColor = '#000';
    img.addEventListener('error', () => {
      img.src = '/wp-content/uploads/2026/12/specimen.png';
    }, { once: true });
    img.src = '/atlas/specimen/specimen.png';
    const wrap = el('div', 'plate-wrap');
    wrap.dataset.mode = mode;
    // Zoom frame: the inner element scales/translates inside the
    // clipped wrap, so zooming never overflows the page or the panel.
    const inner = el('div', 'plate-zoom-inner');
    inner.appendChild(img);
    wrap.appendChild(inner);
    // Wire-map overlay: one polygon per region, small regions painted last
    // so they win clicks where outlines overlap.
    const svg = doc.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'plate-wiremap');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('role', 'group');
    svg.setAttribute('aria-label', 'Clickable wire-map regions of the plant');
    const status = el('p', 'plate-region-status', 'Click a region of the plant.');
    host._plateStatus = status;
    status.setAttribute('aria-live', 'polite');
    for (const r of PLATE_REGIONS) {
      const poly = doc.createElementNS(SVG_NS, 'polygon');
      poly.setAttribute('class', `plate-region plate-region--${r.group} plate-region--${r.layer}`);
      poly.setAttribute('points', polygonPoints(r));
      poly.setAttribute('vector-effect', 'non-scaling-stroke');
      poly.dataset.structure = r.id;
      poly.dataset.layer = r.layer;
      poly.setAttribute('tabindex', '0');
      poly.setAttribute('role', 'button');
      poly.setAttribute('aria-label', `Learn about ${r.label}`);
      poly.setAttribute('aria-expanded', 'false');
      poly.setAttribute('aria-pressed', 'false');
      const title = doc.createElementNS(SVG_NS, 'title');
      title.textContent = r.label;
      poly.appendChild(title);
      const c = regionCentroid(r);
      const text = doc.createElementNS(SVG_NS, 'text');
      text.setAttribute('class', `plate-region-label plate-region-label--${r.layer}`);
      text.setAttribute('x', String(c.x));
      text.setAttribute('y', String(c.y));
      text.setAttribute('text-anchor', 'middle');
      text.textContent = r.label;
      const activate = () => select(r.id, poly);
      poly.addEventListener('click', activate);
      poly.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(); return; }
        // Arrow keys cycle the visible regions (hidden internal regions
        // are skipped); Home/End jump to the first/last visible region.
        const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (step === undefined && e.key !== 'Home' && e.key !== 'End') return;
        e.preventDefault();
        const visible = [...svg.querySelectorAll('.plate-region:not(.is-hidden-region)')];
        if (!visible.length) return;
        const i = visible.indexOf(poly);
        const next = e.key === 'Home' ? visible[0]
          : e.key === 'End' ? visible[visible.length - 1]
          : visible[((i + step) % visible.length + visible.length) % visible.length];
        next.focus();
      });
      const announce = () => { status.textContent = r.label; };
      poly.addEventListener('pointerenter', announce);
      poly.addEventListener('focus', announce);
      svg.append(poly, text);
    }
    inner.appendChild(svg);
    // Leader lines for decluttered pins: from the moved disc back to a
    // dot on the true region centroid. Decorative (aria-hidden); the
    // pin buttons carry the labels.
    const leaders = doc.createElementNS(SVG_NS, 'svg');
    leaders.setAttribute('class', 'plate-pin-leaders');
    leaders.setAttribute('viewBox', '0 0 100 100');
    leaders.setAttribute('preserveAspectRatio', 'none');
    leaders.setAttribute('aria-hidden', 'true');
    leaders.hidden = true;
    const leaderEls = platePinData(mode).map((pin) => {
      const line = doc.createElementNS(SVG_NS, 'line');
      line.setAttribute('class', `plate-pin-leader plate-pin-leader--${pin.layer}`);
      line.setAttribute('vector-effect', 'non-scaling-stroke');
      line.dataset.structure = pin.id;
      // Ellipse radii compensate the non-uniform viewBox scaling so
      // the anchor dot renders round on the taller-than-wide plate.
      const dot = doc.createElementNS(SVG_NS, 'ellipse');
      dot.setAttribute('class', `plate-pin-anchor-dot plate-pin-anchor-dot--${pin.layer}`);
      dot.setAttribute('rx', '0.7');
      dot.setAttribute('ry', '0.47');
      dot.dataset.structure = pin.id;
      leaders.append(line, dot);
      return { line, dot };
    });
    inner.appendChild(leaders);
    // Numbered annotation pins: real buttons in an HTML overlay, one per
    // traced region. The anchor is the region centroid (percent); the
    // disc may be decluttered aside with a leader line back to it.
    // Later (smaller) regions paint on top, matching wire-map hit order.
    const pinsOverlay = el('div', 'plate-pins');
    pinsOverlay.setAttribute('role', 'group');
    pinsOverlay.setAttribute('aria-label', 'Numbered pins for plant parts');
    pinsOverlay.hidden = true;
    const pinBtns = platePinData(mode).map((pin) => {
      const b = el('button', `plate-annotation-pin plate-annotation-pin--${pin.layer}`);
      b.type = 'button';
      b.dataset.structure = pin.id;
      b.dataset.layer = pin.layer;
      b.setAttribute('aria-label', `Pin ${pin.number}: ${pin.label}`);
      const num = el('span', 'plate-annotation-pin-num', String(pin.number));
      num.setAttribute('aria-hidden', 'true');
      b.appendChild(num);
      b.addEventListener('click', () => select(pin.id, b));
      const announce = () => { status.textContent = pin.label; };
      b.addEventListener('pointerenter', announce);
      b.addEventListener('focus', announce);
      pinsOverlay.appendChild(b);
      return b;
    });
    inner.appendChild(pinsOverlay);
    // Pins follow layer visibility and the exploded transform of their
    // region in the current mode; hidden entirely while toggled off.
    // Discs sit at the decluttered position; a leader line and anchor
    // dot mark the true centroid whenever the disc was moved aside.
    function updatePins() {
      pinsOverlay.hidden = !pinsOn;
      leaders.hidden = !pinsOn;
      const pins = platePinData(mode);
      const byId = new Map(pins.map((p) => [p.id, p]));
      for (const b of pinBtns) {
        const pin = byId.get(b.dataset.structure);
        b.hidden = !pinsOn || !pin.visible;
        b.style.left = `${pin.discX}%`;
        b.style.top = `${pin.discY}%`;
        b.classList.toggle('is-decluttered', pin.decluttered);
      }
      pins.forEach((pin, i) => {
        const { line, dot } = leaderEls[i];
        const show = pinsOn && pin.visible && pin.decluttered;
        line.style.display = show ? '' : 'none';
        dot.style.display = show ? '' : 'none';
        line.setAttribute('x1', String(pin.discX));
        line.setAttribute('y1', String(pin.discY));
        line.setAttribute('x2', String(pin.x));
        line.setAttribute('y2', String(pin.y));
        dot.setAttribute('cx', String(pin.x));
        dot.setAttribute('cy', String(pin.y));
      });
    }
    plateEls = { wrap, inner, zoomBtn, updatePins };
    fig.append(modeBar, modeNote, wrap, status);
    const cap = el('figcaption', 'plate-caption',
      'Region outlines are teaching guides traced over the plant, not exact boundaries. Numbered pins (Show pins): the small dot marks the centres of the traced regions; where numbered discs would overlap, a disc is moved aside and a line points back to that centre — teaching guides, not exact anatomy. Zoom to part enlarges the plate around the selected part; Reset view shows the whole plant again. Photorealistic generated imagery, not a photograph; sizes are illustrative. Microscopic parts (trichome head and stalk) open from Related parts and picture pop-ups.');
    fig.appendChild(cap);
    const compare = el('a', 'plate-related-btn', 'Compare flower types');
    compare.href = '/plant-atlas-video/#flower-types';
    fig.appendChild(compare);
    stage.appendChild(fig);
    function setMode(next) {
      mode = next;
      wrap.dataset.mode = mode;
      for (const b of modeBtns) {
        const on = b.dataset.mode === mode;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
      modeNote.textContent = WIRE_MAP_MODES.find((m) => m.id === mode)?.note ?? '';
      for (const poly of svg.querySelectorAll('.plate-region')) {
        const internal = poly.dataset.layer === 'internal';
        const clickable = !internal || mode !== 'wire';
        poly.classList.toggle('is-hidden-region', !clickable);
        poly.setAttribute('tabindex', clickable ? '0' : '-1');
        poly.setAttribute('aria-hidden', clickable ? 'false' : 'true');
        const r = PLATE_REGIONS.find((x) => x.id === poly.dataset.structure);
        const label = poly.nextElementSibling;
        const t = mode === 'exploded' ? `translate(${r.explode.dx} ${r.explode.dy})` : '';
        poly.setAttribute('transform', t);
        if (label?.classList?.contains('plate-region-label')) label.setAttribute('transform', t);
      }
      updatePins();
      if (zoomed) applyZoom(); // re-centre on the anchor in this mode
    }
    host._setPlateMode = setMode;
    setMode(mode);
    showIntro();
    const startPart = params.get('atlasPart');
    const focusPart = startPart ?? params.get('focus');
    if (focusPart?.startsWith('topic:')) showTopic(focusPart.slice(6));
    else if (focusPart && data.hotspots.some((h) => h.id === focusPart)) select(focusPart);
    return data;
  })();
  function journeyButton(id) {
    const b = el('button', 'plate-related-btn', id ? 'Explore close-ups & lessons →' : 'Open guided tour · Roots to flowers →');
    b.type = 'button';
    b.addEventListener('click', async () => {
      b.disabled = true;
      try {
        const { openJourney } = await import('./atlas-journey-v1.mjs');
        if (b.isConnected) openJourney(doc, id);
      } catch {
        b.textContent = 'Lessons unavailable · Retry';
      } finally { b.disabled = false; }
    });
    return b;
  }
  function showIntro(message = null) {
    const picker = el('select', 'plate-part-picker');
    picker.setAttribute('aria-label', 'Find a plant part');
    const first = el('option', null, 'Find a part…'); first.value = '';
    picker.appendChild(first);
    const partGroup = el('optgroup'); partGroup.label = 'Plant parts';
    for (const h of [...(data?.hotspots ?? [])].sort((a, b) => a.label.localeCompare(b.label))) {
      const o = el('option', null, h.label); o.value = h.id; partGroup.appendChild(o);
    }
    picker.appendChild(partGroup);
    // Topics with no clickable region of their own, comparisons,
    // disorders, maturity, and all 16 plant systems.
    const topicGroup = el('optgroup'); topicGroup.label = 'Topics & comparisons';
    for (const t of EXTRA_TOPICS) {
      const o = el('option', null, t.label); o.value = `topic:${t.id}`; topicGroup.appendChild(o);
    }
    picker.appendChild(topicGroup);
    const systemGroup = el('optgroup'); systemGroup.label = 'Plant systems';
    for (const sys of data?.systems ?? []) {
      const o = el('option', null, sys.title); o.value = `topic:system:${sys.id}`; systemGroup.appendChild(o);
    }
    picker.appendChild(systemGroup);
    picker.addEventListener('change', () => {
      if (!picker.value) return;
      if (picker.value.startsWith('topic:')) showTopic(picker.value.slice(6));
      else select(picker.value);
    });
    // Find a part: plain-words search over parts, topics, systems, tours.
    const index = buildSearchIndex({ hotspots: data?.hotspots ?? [], systems: data?.systems ?? [] });
    const visited = readVisited();
    const searchWrap = el('div', 'plate-search');
    const searchLabel = el('label', 'plate-search-label', 'Find a part'); searchLabel.htmlFor = 'atlas-part-search';
    const input = el('input', 'plate-search-input'); input.id = 'atlas-part-search'; input.type = 'search';
    input.placeholder = 'Try: bud, hairs, roots, male, sick leaf…'; input.autocomplete = 'off';
    input.setAttribute('role', 'combobox'); input.setAttribute('aria-expanded', 'false');
    input.setAttribute('aria-controls', 'atlas-search-results'); input.setAttribute('aria-autocomplete', 'list');
    const results = el('div', 'plate-search-results'); results.id = 'atlas-search-results'; results.setAttribute('role', 'listbox');
    const noResult = el('p', 'plate-search-none', 'No match. Try a plain word like leaf, flower, root or resin.'); noResult.hidden = true;
    let resultBtns = [];
    const openKey = (key) => { if (key.startsWith('tour:')) startTour(key.slice(5), input);
      else if (key.startsWith('topic:')) showTopic(key.slice(6)); else select(key); };
    const renderResults = () => {
      const found = searchAtlas(index, input.value);
      results.replaceChildren(); resultBtns = found.map((r) => {
        const b = el('button', 'plate-search-result', `${r.label} · ${r.kind}${visited.includes(r.key) ? ' · opened ✓' : ''}`);
        b.type = 'button'; b.setAttribute('role', 'option'); b.dataset.key = r.key;
        b.addEventListener('click', () => openKey(r.key)); results.appendChild(b); return b;
      });
      noResult.hidden = !(input.value.trim() && !found.length);
      input.setAttribute('aria-expanded', found.length ? 'true' : 'false');
    };
    input.addEventListener('input', renderResults);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' && resultBtns.length) { e.preventDefault(); resultBtns[0].focus(); }
      else if (e.key === 'Enter' && resultBtns.length) { e.preventDefault(); openKey(resultBtns[0].dataset.key); }
      else if (e.key === 'Escape') { input.value = ''; renderResults(); }
    });
    results.addEventListener('keydown', (e) => {
      const i = resultBtns.indexOf(doc.activeElement); if (i < 0) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); resultBtns[Math.min(i + 1, resultBtns.length - 1)].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); (i === 0 ? input : resultBtns[i - 1]).focus(); }
      else if (e.key === 'Escape') { input.value = ''; renderResults(); input.focus(); }
    });
    searchWrap.append(searchLabel, input, results, noResult);
    // Short tours + visited progress (this device only, no account).
    const tourWrap = el('div', 'plate-tours');
    tourWrap.appendChild(el('h4', null, 'Short tours'));
    const tourRow = el('div', 'plate-related');
    for (const t of ATLAS_TOURS) {
      const b = el('button', 'plate-related-btn', `${t.label} (${t.steps.length})`); b.type = 'button'; b.dataset.tour = t.id;
      b.addEventListener('click', () => startTour(t.id, b)); tourRow.appendChild(b);
    }
    tourWrap.appendChild(tourRow);
    const total = validPartIds().length;
    const progress = el('div', 'plate-progress');
    const pHead = el('p', 'plate-progress-head', `Parts you've opened: ${visited.length} of ${total}`);
    const barOuter = el('div', 'plate-progress-bar'); barOuter.setAttribute('role', 'progressbar');
    barOuter.setAttribute('aria-valuemin', '0'); barOuter.setAttribute('aria-valuemax', String(total));
    barOuter.setAttribute('aria-valuenow', String(visited.length)); barOuter.setAttribute('aria-label', 'Parts opened');
    const fill = el('span'); fill.style.width = total ? `${Math.round((visited.length / total) * 100)}%` : '0%';
    barOuter.appendChild(fill);
    progress.append(pHead, barOuter, el('p', 'plate-progress-note', 'Saved on this device only. No account needed.'));
    if (visited.length) {
      const reset = el('button', 'plate-related-btn', 'Reset progress'); reset.type = 'button';
      reset.addEventListener('click', () => { writeVisited([]); showIntro('Progress reset.'); panel.querySelector('.plate-search-input')?.focus?.(); });
      progress.appendChild(reset);
    }
    panel.replaceChildren(
      el('h3', null, 'Click the plant'),
      ...(message ? [el('p', 'plate-tour-done', message)] : []),
      searchWrap, tourWrap, progress, journeyButton(), picker,
      el('p', null, 'Click any outlined region — flower, leaf, stem, node or roots — and this panel expands with its terminology, location, development, function, common identification mistakes, evidence and sources. Switch to Transparent or Internal to click inside parts like the xylem and phloem. Every picture pop-up opens its topics — concepts, growth stage, sex, plant type and plant systems — with more pictures to explore. The picker also opens male flower & pollen, seed & germination, stipules, side-by-side comparisons, disorders and maturity signs.'));
  }
  async function select(id, region = null) {
    await ready;
    if (!data) return null;
    if (context?.get) data.context = context.get();
    const m = buildPanelModel(id, data);
    if (!m) return null;
    selected = id; writeVisited(markVisited(readVisited(), id));
    // Zoom follows selection: re-centre while zoomed; parts with no
    // traced region (microscopic) reset to the whole plant.
    if (PLATE_REGIONS.some((r) => r.id === id)) { updateZoomBtn(); if (zoomed) applyZoom(); }
    else resetZoom();
    try { const u = new URL(doc.location.href); u.searchParams.set('atlasPart', id);
      doc.defaultView?.history?.replaceState(null, '', u); } catch {}
    lastRegion = region ?? host.querySelector(`.plate-region[data-structure="${id}"]`);
    for (const p of host.querySelectorAll('.plate-region')) {
      const on = p.dataset.structure === id;
      p.classList.toggle('is-selected', on);
      p.setAttribute('aria-expanded', on ? 'true' : 'false');
      p.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (on) p.setAttribute('aria-current', 'true'); else p.removeAttribute('aria-current');
      p.nextElementSibling?.classList?.toggle('is-selected', on);
    }
    for (const b of host.querySelectorAll('.plate-annotation-pin')) {
      const on = b.dataset.structure === id;
      b.classList.toggle('is-selected', on);
      if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    }
    if (host._plateStatus) host._plateStatus.textContent = `Selected: ${m.label ?? m.title}`;
    panel.replaceChildren();
    const close = el('button', 'plate-panel-close', '× Close');
    close.type = 'button'; close.setAttribute('aria-label', 'Close part details');
    close.addEventListener('click', closePanel);
    panel.append(close); const tb = tourBar(); if (tb) panel.appendChild(tb);
    panel.append(el('h3', null, m.title), renderConfidenceBadge(doc, m), el('p', 'plate-panel-def', m.definition ?? ''), shareButton(id, 'part'));
    panel.append(journeyButton(id));
    panel.append(el('p', 'plate-panel-note', m.stageNote));
    panel.appendChild(renderStructureGallery(doc, {
      manifest: data.manifest, content: data.content, structureId: id, label: m.label, basePath,
      // Every topic expands here, region or not (microscopic parts have
      // no surface region but still have a full panel).
      onTopic: (topicId) => select(topicId),
      explore: { related: m.related, systems: data.systems, evidenceById: data.evidenceById, lesson: m.route ? { href: m.route, label: `Open the full ${m.label} lesson →` } : null },
      topicLabel: (topicId) => data.hotspots.find((h) => h.id === topicId)?.label ?? structureInfo(topicId)?.title ?? topicId,
    }));
    panel.append(...renderScienceSections(doc, m));
    if (m.related.length) {
      panel.append(el('h4', null, 'Related parts'));
      const row = el('div', 'plate-related');
      for (const rel of m.related) {
        const b = el('button', 'plate-related-btn', rel.label);
        b.type = 'button'; b.dataset.structure = rel.id;
        b.addEventListener('click', () => {
          // Related parts without a surface region still expand here, so
          // microscopic structures are one click away, not a dead end.
          select(rel.id);
        });
        row.appendChild(b);
      }
      panel.appendChild(row);
    }
    if (m.route) {
      const a = el('a', 'plate-lesson', `Open the full ${m.label} lesson →`);
      a.href = m.route; panel.appendChild(a);
    }
    // Cross-links: lesson (above), the tools this part's plant systems
    // already name in systems.json, and its comparison/topic views.
    // Hrefs are copied from that data only, never constructed.
    const cross = crossLinksForStructure(id, { systems: data.systems, hotspots: data.hotspots });
    if (cross.tools.length || cross.topics.length) {
      panel.append(el('h4', null, 'Keep exploring'));
      const row = el('div', 'plate-related plate-cross-links');
      for (const tool of cross.tools.slice(0, 4)) {
        const a = el('a', 'plate-related-btn plate-cross-link', tool.label);
        a.href = tool.href;
        if (tool.note) a.title = tool.note;
        row.appendChild(a);
      }
      for (const topic of cross.topics) {
        const b = el('button', 'plate-related-btn', topic.label);
        b.type = 'button'; b.dataset.topic = topic.id;
        b.addEventListener('click', () => showTopic(topic.id));
        row.appendChild(b);
      }
      panel.appendChild(row);
      for (const tool of cross.tools.slice(0, 4)) {
        if (tool.note) panel.append(el('p', 'plate-cross-link-note', `${tool.label} — ${tool.note}`));
      }
    }
    const reduced = doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    panel.scrollIntoView?.({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
    return m;
  }
  // Topic panel (orphan topics, comparisons, disorders, maturity, and
  // the 16 systems): same view as the picture pop-up, in the panel.
  async function showTopic(key) {
    await ready;
    if (!data) return null;
    const topic = key.startsWith('system:')
      ? systemTopic((data.systems ?? []).find((x) => x.id === key.slice(7)))
      : extraTopicById(key, data.systems ?? []);
    if (!topic) return null;
    selected = `topic:${key}`;
    resetZoom(); // topics have no single region to zoom to
    try { const u = new URL(doc.location.href); u.searchParams.set('atlasPart', `topic:${key}`);
      doc.defaultView?.history?.replaceState(null, '', u); } catch {}
    if (host._plateStatus) host._plateStatus.textContent = `Selected: ${topic.label}`;
    panel.replaceChildren();
    const close = el('button', 'plate-panel-close', '× Close');
    close.type = 'button'; close.setAttribute('aria-label', 'Close topic details');
    close.addEventListener('click', closePanel);
    panel.append(close, shareButton(`topic:${key}`, 'topic'));
    panel.append(...buildTopicView(doc, { manifest: data.manifest, content: data.content, topic,
      systems: data.systems ?? [], evidenceById: data.evidenceById, basePath,
      onStructure: (id) => select(id),
      onTopic: (t) => showTopic(t.kind === 'system' ? `system:${t.id}` : t.id),
      topicLabel: (id) => data.hotspots.find((h) => h.id === id)?.label ?? structureInfo(id)?.title ?? id }));
    const reduced = doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    panel.scrollIntoView?.({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
    return topic;
  }
  function closePanel() {
    tour = null; selected = null; resetZoom();
    for (const p of host.querySelectorAll('.plate-region')) {
      p.classList.remove('is-selected');
      p.setAttribute('aria-expanded', 'false');
      p.setAttribute('aria-pressed', 'false');
      p.removeAttribute('aria-current');
      p.nextElementSibling?.classList?.remove('is-selected');
    }
    for (const b of host.querySelectorAll('.plate-annotation-pin')) {
      b.classList.remove('is-selected');
      b.removeAttribute('aria-current');
    }
    showIntro(); lastRegion?.focus?.();
  }
  const onKey = (e) => {
    if (e.key !== 'Escape' || doc.querySelector('dialog[open]')) return;
    // Escape first resets a zoomed plate, then closes the panel.
    if (zoomed) { resetZoom(); plateEls?.zoomBtn?.focus?.(); return; }
    if (selected) { if (tour) endTour(true); else closePanel(); }
  };
  window.addEventListener('keydown', onKey);
  return { ready, select, showTopic, closePanel, startTour, endTour, readVisited, toggleZoom, resetZoom, isZoomed: () => zoomed, setMode: (m) => host._setPlateMode?.(m), dispose: () => window.removeEventListener('keydown', onKey) };
}

// Plate / 3D toggle: one clear choice, 44px, aria-pressed.
export function mountViewToggle(toggleHost, plateHost, viewport, { initialPlate = true } = {}) {
  const doc = toggleHost.ownerDocument;
  const mk = (label, pressed) => {
    const b = doc.createElement('button');
    b.type = 'button'; b.className = 'atlas-view-btn'; b.textContent = label;
    b.setAttribute('aria-pressed', pressed ? 'true' : 'false');
    return b;
  };
  const plateBtn = mk('Plate view', true);
  const d3Btn = mk('3D view', false);
  toggleHost.replaceChildren(plateBtn, d3Btn);
  const set = (plate) => {
    plateHost.hidden = !plate;
    if (viewport) viewport.hidden = plate;
    plateBtn.setAttribute('aria-pressed', plate ? 'true' : 'false');
    d3Btn.setAttribute('aria-pressed', plate ? 'false' : 'true');
    if (!plate) requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    plateBtn.classList.toggle('is-on', plate);
    d3Btn.classList.toggle('is-on', !plate);
  };
  plateBtn.addEventListener('click', () => set(true));
  d3Btn.addEventListener('click', () => set(false));
  set(initialPlate);
  if (!initialPlate) window.dispatchEvent(new Event('resize'));
  return { set };
}
export { RELATED_STRUCTURES, structureInfo };
