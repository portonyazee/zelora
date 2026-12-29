import test from 'node:test';
import assert from 'node:assert/strict';
import { bodyShape, checkMeasurements, classify, SHAPES } from '../js/body.js';

test('each shape is found from a typical set of measurements', () => {
  const cases = {
    hourglass: [36, 26, 37], topHourglass: [39, 28, 36], bottomHourglass: [34, 26, 38.5],
    triangle: [34, 31, 38.5], invertedTriangle: [40, 34, 35], rectangle: [34, 29, 35],
  };
  for (const [id, [bust, waist, hips]] of Object.entries(cases)) assert.equal(classify({ bust, waist, hips }), id);
});

test('every plausible input gets a known shape', () => {
  for (let bust = 28; bust <= 60; bust++) for (let waist = 20; waist <= 60; waist++) for (let hips = 28; hips <= 60; hips++) {
    assert.ok(SHAPES[classify({ bust, waist, hips })]);
  }
});

test('borderline measurements list their neighbour, clear ones do not', () => {
  assert.deepEqual(bodyShape({ bust: 86, waist: 76, hips: 88 }), { shape: 'rectangle', near: [] });
  assert.deepEqual(bodyShape({ bust: 88, waist: 65.5, hips: 90 }), { shape: 'rectangle', near: ['hourglass'] });
});

test('missing or implausible values are rejected', () => {
  assert.equal(checkMeasurements({ bust: NaN, waist: 70, hips: 90 }).key, 'bust');
  assert.equal(checkMeasurements({ bust: 88, waist: 27, hips: 90 }).key, 'waist');
  assert.equal(checkMeasurements({ bust: 88, waist: 70, hips: 95 }), null);
});
