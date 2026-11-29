import assert from 'node:assert/strict';
import {parseXYZ} from './xyz-parser.mjs';
const atoms=parseXYZ('2\nexample\nC 0 0 0\nO 1.2 0 0\n');
assert.equal(atoms.length,2);
assert.equal(atoms[1].elem,'O');
assert.equal(atoms[1].x,1.2);
assert.throws(()=>parseXYZ('2\nexample\nC 0 0 0'));
assert.throws(()=>parseXYZ('1\nexample\nC NaN 0 0'));
assert.throws(()=>parseXYZ('1\nexample\nC 0 0 0\n1\nnext\nO 0 0 0'));
