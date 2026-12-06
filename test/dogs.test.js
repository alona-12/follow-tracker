// The avatar picker must be deterministic so each person keeps the same dog.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../extension/src/content/dogs.js', import.meta.url), 'utf8');
const sandbox = {};
sandbox.globalThis = sandbox;
runInNewContext(source, sandbox);
const { hash } = sandbox.FollowTracker.dogs;

test('hash is stable for the same seed', () => {
  assert.equal(hash('123456789'), hash('123456789'));
});

test('hash spreads different seeds', () => {
  const values = new Set(Array.from({ length: 1000 }, (_, i) => hash(String(1e9 + i)) % 8));
  assert.equal(values.size, 8);
});
