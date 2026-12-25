// atlas-visual-assets-v1.mjs — visual slot loader. Refuses unapproved/disabled slots.
export function getApprovedVisuals(manifest) {
  return (manifest?.slots ?? []).filter(s => s.approvalStatus === 'approved' && s.enabled === true);
}
export function renderVisualSlotCard(slot, doc = globalThis.document) {
  if (!slot || slot.approvalStatus !== 'approved' || slot.enabled !== true) return null;
  const fig = doc.createElement('figure');
  fig.className = 'atlas-visual-slot';
  fig.dataset.slotId = slot.slotId;
  const img = doc.createElement('img');
  img.src = `assets/${slot.fileName}`;
  img.alt = slot.alt ?? '';
  img.width = slot.widthPx; img.height = slot.heightPx;
  img.loading = 'lazy';
  fig.appendChild(img);
  if (slot.scaleOverlay) {
    // Accessible HTML/SVG scale indicator, never baked into the image.
    const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', slot.scaleOverlay.label ?? 'Scale bar');
    svg.setAttribute('viewBox', '0 0 100 10');
    const line = doc.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1','0'); line.setAttribute('x2','100');
    line.setAttribute('y1','5'); line.setAttribute('y2','5');
    line.setAttribute('stroke','currentColor');
    svg.appendChild(line);
    fig.appendChild(svg);
  }
  const cap = doc.createElement('figcaption');
  cap.textContent = slot.title ?? slot.slotId;
  fig.appendChild(cap);
  return fig;
}
export default getApprovedVisuals;
