import test from 'node:test';
import assert from 'node:assert/strict';
import { addReading, newSession } from '../src/reps.js';

const run = (angles, target) => angles.reduce((s, a) => addReading(s, a, target), newSession());

test('counts a rep only after bending and straightening', () => {
  assert.equal(run([0, 40, 88], 90).reps, 0);
  assert.equal(run([0, 40, 88, 40, 5], 90).reps, 1);
  assert.equal(run([0, 90, 5, 90, 5], 90).reps, 2);
});

test('does not double count wobble near the target', () => {
  assert.equal(run([0, 86, 82, 87, 83, 90, 5], 90).reps, 1);
});

test('does not count a bend short of the target', () => {
  const s = run([0, 60, 5], 90);
  assert.equal(s.reps, 0);
  assert.equal(s.max, 60);
});

test('works with a small target', () => {
  assert.equal(run([0, 20, 2], 20).reps, 1);
});
