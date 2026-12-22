import { getMapViewBox, MAP_HEIGHT, MAP_WIDTH, projectLocation } from "./geo.js";
import { EUROPE } from "./europe.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const CONTINENTS = [
  [[-168, 71], [-150, 70], [-140, 60], [-128, 55], [-124, 42], [-117, 32], [-108, 25], [-97, 18], [-88, 21], [-82, 25], [-80, 32], [-72, 42], [-60, 47], [-55, 55], [-65, 60], [-80, 63], [-95, 70], [-120, 73]],
  [[-52, 59], [-42, 60], [-20, 70], [-25, 82], [-45, 84], [-62, 78], [-58, 68]],
  [[-81, 12], [-70, 10], [-60, 5], [-50, 0], [-35, -8], [-40, -20], [-50, -30], [-55, -40], [-65, -55], [-72, -50], [-75, -35], [-80, -15]],
  [[-10, 36], [-10, 44], [-5, 48], [-5, 58], [5, 58], [10, 70], [30, 71], [45, 68], [60, 70], [90, 76], [120, 73], [160, 70], [178, 65], [170, 55], [160, 52], [145, 45], [140, 35], [122, 30], [120, 22], [108, 20], [105, 10], [100, 5], [95, 10], [90, 22], [80, 8], [75, 10], [70, 25], [60, 25], [55, 35], [45, 30], [40, 40], [30, 40], [25, 35], [15, 40], [10, 44], [5, 43], [0, 40]],
  [[-17, 15], [-5, 36], [10, 37], [25, 32], [35, 30], [43, 12], [51, 10], [45, -12], [35, -25], [25, -35], [15, -34], [5, -25], [-5, -5], [-15, 5]],
  [[113, -22], [122, -15], [132, -12], [142, -10], [153, -25], [150, -38], [135, -43], [118, -35]],
  [[47, -13], [50, -16], [49, -25], [45, -24], [44, -18]],
  [[130, 31], [136, 34], [142, 43], [145, 44], [141, 35], [135, 33]],
  [[166, -35], [174, -36], [178, -42], [172, -47], [166, -45]]
];

const CITIES = [
  ["Paris", 2.35, 48.86], ["Reims", 4.03, 49.26], ["Luxembourg", 6.13, 49.61], ["Strasbourg", 7.75, 48.58],
  ["Dijon", 5.04, 47.32], ["Tours", 0.69, 47.39], ["Lyon", 4.84, 45.76], ["Bordeaux", -0.58, 44.84],
  ["Avignon", 4.81, 43.95], ["Toulouse", 1.44, 43.6], ["Turin", 7.69, 45.07], ["Florence", 11.26, 43.77]
];

function svgElement(tag, attributes = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  Object.entries(attributes).forEach(([name, value]) => node.setAttribute(name, String(value)));
  return node;
}

function projectedPoints(points) {
  return points.map(([longitude, latitude]) => projectLocation({ longitude, latitude }));
}

function addGrid(svg) {
  const grid = svgElement("g", { class: "map-grid", "aria-hidden": "true" });
  for (let longitude = -150; longitude <= 150; longitude += 30) {
    const top = projectLocation({ longitude, latitude: 90 });
    const bottom = projectLocation({ longitude, latitude: -90 });
    grid.append(svgElement("line", { x1: top.x, y1: top.y, x2: bottom.x, y2: bottom.y, "vector-effect": "non-scaling-stroke" }));
  }
  for (let latitude = -60; latitude <= 60; latitude += 30) {
    const left = projectLocation({ longitude: -180, latitude });
    const right = projectLocation({ longitude: 180, latitude });
    grid.append(svgElement("line", { x1: left.x, y1: left.y, x2: right.x, y2: right.y, "vector-effect": "non-scaling-stroke" }));
  }
  svg.append(grid);
}

function addEurope(svg, viewBox) {
  const europe = svgElement("g", { class: "map-land", "aria-hidden": "true" });
  const northWest = projectLocation({ longitude: -12, latitude: 62 });
  const southEast = projectLocation({ longitude: 32, latitude: 36 });
  europe.append(svgElement("rect", { class: "map-ocean", x: northWest.x, y: northWest.y, width: southEast.x - northWest.x, height: southEast.y - northWest.y }));
  EUROPE.forEach((ring) => {
    const points = projectedPoints(ring).map((point) => `${point.x},${point.y}`).join(" ");
    europe.append(svgElement("polygon", { points, "vector-effect": "non-scaling-stroke" }));
  });
  // Villes repères : affichées seulement quand la vue est assez rapprochée pour rester lisible.
  if (viewBox.width <= 100) {
    projectedPoints(CITIES.map(([, longitude, latitude]) => [longitude, latitude])).forEach((point, index) => {
      europe.append(svgElement("circle", { class: "map-city", cx: point.x, cy: point.y, r: viewBox.width * 0.005 }));
      const label = svgElement("text", { class: "map-city-label", x: point.x + viewBox.width * 0.01, y: point.y, "font-size": viewBox.width * 0.03 });
      label.textContent = CITIES[index][0];
      europe.append(label);
    });
  }
  svg.append(europe);
}

function addLand(svg) {
  const land = svgElement("g", { class: "map-land", "aria-hidden": "true" });
  CONTINENTS.forEach((continent) => {
    const points = projectedPoints(continent).map((point) => `${point.x},${point.y}`).join(" ");
    land.append(svgElement("polygon", { points, "vector-effect": "non-scaling-stroke" }));
  });
  svg.append(land);
}

export function createWineMap(wines, options = {}) {
  const interactive = options.interactive ?? true;
  const viewBox = getMapViewBox(wines.map((wine) => wine.location), options.zoom ?? 1);
  const svg = svgElement("svg", {
    class: "map-svg",
    viewBox: `${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`,
    role: "group",
    "aria-label": options.label ?? "Carte des vins goûtés"
  });
  svg.append(svgElement("rect", { class: "map-ocean", x: 0, y: 0, width: MAP_WIDTH, height: MAP_HEIGHT }));
  addGrid(svg);
  addLand(svg);
  addEurope(svg, viewBox);
  const markers = svgElement("g", { class: "map-markers" });
  const radius = viewBox.width * 0.012;
  wines.forEach((wine) => {
    const point = projectLocation(wine.location);
    if (!point) return;
    const selected = wine.id === options.selectedId;
    const marker = svgElement("circle", {
      class: selected ? "map-marker map-marker-selected" : "map-marker",
      cx: point.x,
      cy: point.y,
      r: selected ? radius * 1.45 : radius,
      "stroke-width": Math.max(0.2, viewBox.width * 0.003),
      "data-wine-id": wine.id
    });
    const title = svgElement("title");
    title.textContent = `${wine.name}${wine.vintage ? ` ${wine.vintage}` : ""} — ${wine.location.label || wine.winemaker || wine.region || "Vin goûté"}`;
    if (interactive) {
      const link = svgElement("a", {
        class: "map-marker-link",
        href: `#vin/${encodeURIComponent(wine.id)}`,
        "aria-label": `Voir ${wine.name}`
      });
      link.append(marker, title);
      markers.append(link);
    } else {
      marker.append(title);
      markers.append(marker);
    }
  });
  svg.append(markers);
  return svg;
}
