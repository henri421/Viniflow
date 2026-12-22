import test from "node:test";
import assert from "node:assert/strict";
import { createWineMap } from "../public/js/map.js";

class FakeNode {
  constructor(tag) {
    this.tag = tag;
    this.attributes = {};
    this.children = [];
    this.textContent = "";
  }

  setAttribute(name, value) {
    this.attributes[name] = value;
  }

  append(...nodes) {
    this.children.push(...nodes);
  }
}

globalThis.document = {
  createElementNS(namespace, tag) {
    return new FakeNode(tag);
  }
};

function findAll(node, tag) {
  return [
    ...(node.tag === tag ? [node] : []),
    ...node.children.flatMap((child) => findAll(child, tag))
  ];
}

const wine = {
  id: "vin 1",
  name: "Château Example",
  vintage: 2020,
  winemaker: "Famille Example",
  location: { latitude: 44.8378, longitude: -0.5792, label: "Domaine Example" }
};

test("createWineMap crée un marqueur accessible avec un lien encodé", () => {
  const svg = createWineMap([wine], { selectedId: wine.id });
  assert.equal(svg.tag, "svg");
  assert.match(svg.attributes.viewBox, /^/);
  const links = findAll(svg, "a");
  assert.equal(links.length, 1);
  assert.equal(links[0].attributes.href, "#vin/vin%201");
  assert.equal(links[0].attributes["aria-label"], "Voir Château Example");
  const markers = findAll(svg, "circle");
  assert.equal(markers.length, 1);
  assert.equal(markers[0].attributes["data-wine-id"], wine.id);
  assert.match(markers[0].attributes.class, /map-marker-selected/);
  assert.match(findAll(svg, "title")[0].textContent, /Domaine Example/);
  assert.ok(findAll(svg, "polygon").length >= 6);
});

test("createWineMap ignore les lieux invalides et peut désactiver les liens", () => {
  const svg = createWineMap([wine, { ...wine, id: "invalide", location: null }], { interactive: false });
  assert.equal(findAll(svg, "a").length, 0);
  assert.equal(findAll(svg, "circle").length, 1);
});
