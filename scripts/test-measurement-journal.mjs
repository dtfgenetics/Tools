import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const script = readFileSync(new URL('../site/public-route-patch/assets/thc-measurement-journal-v1.js', import.meta.url), 'utf8');
function fixture({ readDenied = false } = {}) {
  const status = {}, count = {}, input = new EventTarget(), save = new EventTarget(), clear = new EventTarget();
  const nodes = { status, count, input, save, clear };
  let stored = '[{"reading":4}]', rejectWrite = false, savedEvents = 0;
  save.addEventListener('thc:measurement-journal-saved', () => savedEvents++);
  const window = new EventTarget();
  runInNewContext(script, {
    window, Event, document: { getElementById: id => nodes[id] }, confirm: () => true,
    localStorage: {
      getItem() { if (readDenied) throw Error('read denied'); return stored; },
      setItem(_key, data) { if (rejectWrite) throw Error('write denied'); stored = data; },
    },
  });
  const journal = window.THCMeasurementJournal.create({
    storageKey: 'fixture', saveBtnId: 'save', clearBtnId: 'clear', importInputId: 'input',
    statusId: 'status', countId: 'count', columns: [{ key: 'reading', header: 'reading' }],
    getRecord: () => ({ reading: 0 }),
    normalizeRecord: row => ({ reading: Number(row.reading) }),
  });
  return {
    journal, status, count, clear, deny: () => { rejectWrite = true; },
    stored: () => stored, savedEvents: () => savedEvents,
    importOne: async () => {
      input.files = [{ text: async () => 'reading\n9\n' }];
      input.dispatchEvent(new Event('change'));
      await new Promise(resolve => setImmediate(resolve));
    },
  };
}

test('failed save, clear and CSV import preserve the stored and visible log', async () => {
  const f = fixture();
  f.deny();
  f.journal.save();
  assert.match(f.status.textContent, /storage is unavailable/i);
  assert.equal(f.savedEvents(), 0);
  f.clear.dispatchEvent(new Event('click'));
  assert.match(f.status.textContent, /storage is unavailable/i);
  await f.importOne();
  assert.match(f.status.textContent, /storage is unavailable/i);
  assert.equal(f.count.textContent, '1');
  assert.equal(f.journal.getRows()[0].reading, 4);
  assert.equal(f.stored(), '[{"reading":4}]');
});

test('a successful zero reading commits before dispatching the linked save event', () => {
  const f = fixture();
  f.journal.save();
  assert.equal(f.savedEvents(), 1);
  assert.equal(f.count.textContent, '2');
  assert.equal(JSON.parse(f.stored())[1].reading, 0);
});

test('CSV imports and clearing still persist normally', async () => {
  const f = fixture();
  await f.importOne();
  assert.match(f.status.textContent, /Imported 1 valid record/);
  assert.equal(JSON.parse(f.stored())[1].reading, 9);
  f.clear.dispatchEvent(new Event('click'));
  assert.equal(f.stored(), '[]');
  assert.equal(f.count.textContent, '0');
});

test('blocked reads do not risk overwriting an unknown existing log', () => {
  const f = fixture({ readDenied: true });
  assert.match(f.status.textContent, /could not be read/i);
  f.journal.save();
  assert.equal(f.savedEvents(), 0);
  assert.equal(f.stored(), '[{"reading":4}]');
});
