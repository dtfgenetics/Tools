// Per-structure expanded learning panel: click structure -> plate, definition,
// function, representation (marker vs modeled), evidence tier/citations, lesson link.
import { getApprovedVisuals, renderVisualSlotCard } from './atlas-visual-assets-v1.mjs';
export const REPRESENTATION_LABELS = {
  'direct-3d': 'Modeled in 3D (illustrative geometry, not a scan)',
  'semantic-3d-anchor': 'Marker location only — tissue not separately modeled',
  'micro-reference': 'Location marker — detail is microscopic, see plate',
};
export function buildPanelModel(id, { hotspots = [], anatomy = [], evidenceById = new Map(), evidenceIdFor = (x) => x, manifest = null } = {}) {
  const hotspot = hotspots.find((h) => h.id === id);
  if (!hotspot) return null;
  const reg = anatomy.find((a) => a.id === id);
  const entry = evidenceById.get(evidenceIdFor(id));
  const plates = manifest ? getApprovedVisuals(manifest, id) : [];
  return {
    id, label: hotspot.label, detail: hotspot.detail, copy: hotspot.copy, route: hotspot.route,
    representation: reg?.representation ?? null,
    representationLabel: REPRESENTATION_LABELS[reg?.representation] ?? 'Representation not registered',
    limitation: reg?.limitation ?? null,
    tier: entry?.evidenceTier ?? null, reviewStatus: entry?.reviewStatus ?? 'unreviewed',
    notes: entry?.notes ?? null,
    citations: (entry?.sources ?? []).map((s) => s.citation).filter(Boolean),
    plate: plates[0] ?? null, plateCount: plates.length,
  };
}
export function mountLearningPanel(host, { loadJSON, evidenceIdFor } = {}) {
  host.setAttribute('aria-live', 'polite');
  let data = null;
  const ready = (async () => {
    const [hot, ana, ev, man, content] = await Promise.all([
      loadJSON('/atlas/data/hotspots-v4.json', { hotspots: [] }),
      loadJSON('/atlas/data/anatomy-registry-v1.json', { structures: [] }),
      loadJSON('/atlas/data/evidence-registry-v1.json', { structures: [] }),
      loadJSON('/atlas/assets/atlas-visual-manifest-v1.json', { slots: [] }),
      loadJSON('/atlas/data/atlas-plate-content-v1.json', { plates: {} }),
    ]);
    data = { hotspots: hot.hotspots ?? [], anatomy: ana.structures ?? [],
      evidenceById: new Map((ev.structures ?? []).map((e) => [e.structureId, e])),
      manifest: man, content, evidenceIdFor };
    return data;
  })();
  async function show(id) {
    await ready;
    const m = buildPanelModel(id, data);
    if (!m) { host.hidden = true; return null; }
    host.replaceChildren();
    const close = document.createElement('button');
    close.type = 'button'; close.className = 'atlas-panel-close'; close.textContent = 'Close';
    close.setAttribute('aria-label', 'Close learning panel');
    close.addEventListener('click', () => { host.hidden = true; });
    const h = document.createElement('h3'); h.textContent = m.label;
    const detail = document.createElement('p'); detail.className = 'atlas-panel-detail'; detail.textContent = m.detail ?? '';
    const copy = document.createElement('p'); copy.textContent = m.copy ?? '';
    const rep = document.createElement('p'); rep.className = 'atlas-panel-representation';
    rep.textContent = m.representationLabel + (m.limitation ? ` ${m.limitation}` : '');
    host.append(close, h, detail, copy, rep);
    if (m.plate) {
      const card = renderVisualSlotCard({...m.plate, payloadFile:null}, document, data.content.plates?.[m.plate.slotId], '/atlas/assets/'); // no heavy b64 decode in panel; gallery handles payload
      if (card) host.appendChild(card);
    } else {
      const p = document.createElement('p'); p.textContent = 'No approved plate for this structure yet.'; host.appendChild(p);
    }
    if (m.tier) {
      const p = document.createElement('p'); p.className = 'atlas-panel-evidence';
      p.textContent = `Evidence: ${m.tier.replace(/_/g, ' ')} · review ${m.reviewStatus}` + (m.notes ? ` — ${m.notes}` : '');
      host.appendChild(p);
    }
    if (m.citations.length) {
      const ul = document.createElement('ul'); ul.className = 'atlas-panel-citations';
      for (const c of m.citations) { const li = document.createElement('li'); li.textContent = c; ul.appendChild(li); }
      host.appendChild(ul);
    }
    if (m.route) {
      const a = document.createElement('a'); a.href = m.route; a.textContent = `Open ${m.label} lesson →`;
      host.appendChild(a);
    }
    host.hidden = false;
    return m;
  }
  const onSelection = (e) => { if (e.detail?.id && e.detail.id !== 'whole') show(e.detail.id); };
  const onKey = (e) => { if (e.key === 'Escape') host.hidden = true; };
  window.addEventListener('plant-atlas:selection', onSelection);
  host.addEventListener('keydown', onKey);
  return { show, ready, dispose() { window.removeEventListener('plant-atlas:selection', onSelection); host.removeEventListener('keydown', onKey); } };
}
