import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLine } from '../src/parse.js';

test('reads the lines shown in the report screenshot', () => {
  assert.equal(parseLine('KNEE ANGLE: 1.2 deg'), 'A:1.2');
  assert.equal(parseLine('KNEE ANGLE: 85 deg'), 'A:85');
  assert.equal(parseLine('CALIBRATION SUCCESSFUL'), 'CAL:OK');
  assert.equal(parseLine('Straight leg = 0 degrees'), null);
  assert.equal(parseLine(''), null);
});

test('passes sensor errors through', () => {
  assert.equal(parseLine('Sensor read error'), 'E:Sensor read error');
});
