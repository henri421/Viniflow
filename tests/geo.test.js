import test from "node:test";
import assert from "node:assert/strict";
import { getMapViewBox, MAP_HEIGHT, MAP_WIDTH, projectLocation } from "../public/js/geo.js";

test("projectLocation utilise une projection équirectangulaire", () => {
  assert.deepEqual(projectLocation({ latitude: 0, longitude: 0 }), { x: 500, y: 250 });
  assert.deepEqual(projectLocation({ latitude: 90, longitude: -180 }), { x: 0, y: 0 });
  assert.deepEqual(projectLocation({ latitude: -90, longitude: 180 }), { x: MAP_WIDTH, y: MAP_HEIGHT });
  assert.equal(projectLocation({ latitude: 91, longitude: 0 }), null);
  assert.equal(projectLocation(null), null);
});

test("getMapViewBox affiche le monde sans localisation", () => {
  assert.deepEqual(getMapViewBox([]), { x: 0, y: 0, width: MAP_WIDTH, height: MAP_HEIGHT });
});

test("getMapViewBox recentre un point et applique le zoom", () => {
  const location = { latitude: 44.8378, longitude: -0.5792 };
  const initial = getMapViewBox([location]);
  const zoomed = getMapViewBox([location], 2);
  assert.equal(initial.width, 200);
  assert.equal(initial.height, 100);
  assert.equal(zoomed.width, 100);
  assert.equal(zoomed.height, 50);
  const point = projectLocation(location);
  assert.ok(point.x >= zoomed.x && point.x <= zoomed.x + zoomed.width);
  assert.ok(point.y >= zoomed.y && point.y <= zoomed.y + zoomed.height);
  assert.equal(getMapViewBox([location], 99).width, 25);
});

test("getMapViewBox contient tous les marqueurs avec une marge", () => {
  const locations = [
    { latitude: 44.8378, longitude: -0.5792 },
    { latitude: 45.764, longitude: 4.8357 },
    { latitude: 40.7128, longitude: -74.006 }
  ];
  const viewBox = getMapViewBox(locations);
  locations.map(projectLocation).forEach((point) => {
    assert.ok(point.x >= viewBox.x && point.x <= viewBox.x + viewBox.width);
    assert.ok(point.y >= viewBox.y && point.y <= viewBox.y + viewBox.height);
  });
});
