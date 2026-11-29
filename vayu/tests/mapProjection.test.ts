import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { projectMapCoordinate, unprojectMapPixel } from '../src/lib/mapProjection.ts';

describe('VAYU map coordinate projection', () => {
  it('round-trips a Hyderabad-area coordinate at common map zoom levels', () => {
    const original = { lat: 17.385, lng: 78.4867 };
    for (const zoom of [5, 10, 12, 16]) {
      const pixel = projectMapCoordinate(original.lat, original.lng, zoom);
      const roundTrip = unprojectMapPixel(pixel.x, pixel.y, zoom);
      assert.ok(Math.abs(roundTrip.lat - original.lat) < 0.00002);
      assert.ok(Math.abs(roundTrip.lng - original.lng) < 0.00002);
    }
  });

  it('clamps projection near the Mercator latitude limit', () => {
    const north = projectMapCoordinate(90, 0, 4);
    const south = projectMapCoordinate(-90, 0, 4);
    assert.ok(Number.isFinite(north.x) && Number.isFinite(north.y));
    assert.ok(Number.isFinite(south.x) && Number.isFinite(south.y));
  });
});
