// Let a real browser finish Hostinger verification; never spoof or bypass it.
export async function loadApplicationDocument(page, target, { timeoutMs = 30000 } = {}) {
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 60000) throw new Error('Invalid browser navigation timeout');
  const expected = new URL(target);
  let resolveDocument;
  const finalDocument = new Promise(resolve => { resolveDocument = resolve; });
  const timer = setTimeout(() => resolveDocument(null), timeoutMs);
  let observedDocument = null;
  const isApplicationDocument = response => response?.status() === 200 &&
    response.request().isNavigationRequest() && response.frame() === page.mainFrame() &&
    new URL(response.url()).href === expected.href;
  const observe = response => {
    if (isApplicationDocument(response)) {
      observedDocument = response;
      resolveDocument(response);
    }
  };
  // Subscribe before goto: the challenge may reload before goto resolves.
  page.on('response', observe);
  try {
    const initial = await page.goto(expected.href, { waitUntil: 'networkidle2', timeout: timeoutMs });
    if (isApplicationDocument(initial)) return initial;
    const headers = initial?.headers() || {};
    // A normal reload can finish before goto returns the initial challenge response.
    if (initial?.status() === 403 && String(headers.server || '').toLowerCase() === 'hcdn' && observedDocument) return observedDocument;
    const isHostingerChallenge = initial?.status() === 403 &&
      String(headers.server || '').toLowerCase() === 'hcdn' &&
      /^Checking your browser before accessing\b/i.test(await page.title());
    if (!isHostingerChallenge) throw new Error('Application document must return HTTP 200; received ' + (initial?.status() ?? 'no response'));
    const completed = await finalDocument;
    if (!completed) throw new Error('Hostinger browser verification did not reach the expected application with HTTP 200 before the deadline');
    return completed;
  } finally {
    clearTimeout(timer);
    page.off('response', observe);
  }
}
