import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { loadApplicationDocument } from './browser-application-navigation.mjs';
const target = 'https://fixture.invalid/vpd-chart/';
function fixture({ status = 200, server = 'hcdn', title = 'Checking your browser before accessing. Just a moment...', transition, beforeReturn = false, initialUrl = target, error } = {}) {
  const page = new EventEmitter();
  const frame = {};
  page.mainFrame = () => frame;
  page.title = async () => title;
  const response = (code, { url = target, main = true, navigation = true } = {}) => ({
    status: () => code, url: () => url, frame: () => main ? frame : {},
    request: () => ({ isNavigationRequest: () => navigation }), headers: () => ({ server })
  });
  const initial = response(status, { url: initialUrl });
  page.goto = async (url, options) => {
    assert.equal(url, target);
    assert.equal(options.waitUntil, 'networkidle2');
    if (error) throw error;
    page.emit('response', initial);
    if (transition) {
      const emit = () => page.emit('response', response(200, transition));
      if (beforeReturn) emit(); else setTimeout(emit, 1);
    }
    return initial;
  };
  return page;
}
test('normal application response is unchanged and listeners are removed', async () => {
  const page = fixture();
  assert.equal((await loadApplicationDocument(page, target)).status(), 200);
  assert.equal(page.listenerCount('response'), 0);
});
test('ordinary Hostinger verification may reload to real application HTTP200', async () => {
  for (const beforeReturn of [false, true]) {
    const page = fixture({ status: 403, transition: {}, beforeReturn, title: beforeReturn ? 'VPD Chart' : undefined });
    assert.equal((await loadApplicationDocument(page, target, { timeoutMs: 100 })).status(), 200);
    assert.equal(page.listenerCount('response'), 0);
  }
});
test('a persistent challenge fails within the deadline', async () => {
  const page = fixture({ status: 403 });
  await assert.rejects(loadApplicationDocument(page, target, { timeoutMs: 5 }), /did not reach/);
  assert.equal(page.listenerCount('response'), 0);
});
test('ordinary forbidden responses and other server failures are not accepted as challenges', async () => {
  for (const options of [{ status: 403, server: 'origin' }, { status: 403, title: 'Access denied' }, { status: 500 }]) {
    await assert.rejects(loadApplicationDocument(fixture(options), target), /must return HTTP 200/);
  }
});
test('another route, origin, subframe or asset cannot satisfy final document verification', async () => {
  for (const transition of [{ url: 'https://other.invalid/vpd-chart/' }, { url: 'https://fixture.invalid/' }, { main: false }, { navigation: false }]) {
    const page = fixture({ status: 403, transition });
    await assert.rejects(loadApplicationDocument(page, target, { timeoutMs: 10 }), /did not reach/);
  }
});
test('an initial HTTP200 at another route does not count as the application', async () => {
  await assert.rejects(loadApplicationDocument(fixture({ initialUrl: 'https://fixture.invalid/login/' }), target), /must return HTTP 200/);
});
test('transport failure propagates and removes observation listeners', async () => {
  const page = fixture({ error: new Error('Connection failed') });
  await assert.rejects(loadApplicationDocument(page, target), /Connection failed/);
  assert.equal(page.listenerCount('response'), 0);
});
