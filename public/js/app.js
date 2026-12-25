import { deleteWine, listWines, saveWine, saveWines } from "./db.js";
import { BackupError, MAX_BACKUP_BYTES, mergeWines, parseBackup, serializeBackup } from "./backup.js";
import { analyzeLabel, optimizeImage } from "./scanner.js";
import { createWineMap } from "./map.js";
import { analyzeWithKey } from "./mistral.js";
import { enrichScanPayload } from "./catalog.js";
import { readSharedText } from "./share.js";
import { findAppellationLocation, parseLabelText } from "./label.js";
import {
  COMMON_AROMAS,
  filterAndSortWines,
  formatRating,
  getWineStats,
  normalizeAromas,
  normalizeLocation,
  normalizeSearch,
  validateWine,
  wineFromForm,
  wineTypeLabel
} from "./wine.js";

const byId = (id) => document.getElementById(id);
// GitHub Pages ne sert que des fichiers statiques : la route /api/scan n’y existe pas.
// En ligne, la reconnaissance exige la clé Mistral personnelle enregistrée sur l’appareil.
const ONLINE = window.location.hostname.endsWith(".github.io");
const KEY_STORAGE = "viniflow-mistral-key";
const apiKey = () => (ONLINE ? localStorage.getItem(KEY_STORAGE) ?? "" : "");
const ocrAvailable = () => !ONLINE || Boolean(apiKey());
const views = {
  historique: byId("history-view"),
  carte: byId("map-view"),
  scanner: byId("scanner-view"),
  nouveau: byId("form-view"),
  vin: byId("detail-view"),
  modifier: byId("form-view")
};
const shortDateFormatter = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const longDateFormatter = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" });
const state = {
  wines: [],
  query: "",
  type: "all",
  formPhoto: null,
  formExisting: null,
  formPhotoRequest: 0,
  locationRequest: 0,
  prefill: null,
  autoLocation: null,
  scanImage: null,
  scanRequest: 0,
  mapZoom: 1,
  toastTimer: null
};
const FORM_FIELD_IDS = {
  name: "wine-name",
  vintage: "wine-vintage",
  tastedAt: "wine-tasted-at",
  rating: "wine-rating",
  location: "wine-latitude"
};

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function icon(name, className = "icon") {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", className);
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", `#${name}`);
  svg.append(use);
  return svg;
}

function setMessage(node, message = "", type = "") {
  node.textContent = message;
  if (type) node.dataset.type = type;
  else node.removeAttribute("data-type");
}

function localToday() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function formatDate(value, long = false) {
  if (!value) return "Date non renseignée";
  const date = new Date(`${value}T00:00:00Z`);
  return (long ? longDateFormatter : shortDateFormatter).format(date);
}

function showToast(message) {
  const toast = byId("toast");
  window.clearTimeout(state.toastTimer);
  toast.textContent = message;
  toast.hidden = false;
  state.toastTimer = window.setTimeout(() => {
    toast.hidden = true;
  }, 3800);
}

function navigate(route) {
  const hash = `#${route}`;
  if (window.location.hash === hash) renderRoute();
  else window.location.hash = hash;
}

function readRoute() {
  const parts = (window.location.hash.slice(1) || "historique").split("/");
  let id = null;
  try {
    id = parts[1] ? decodeURIComponent(parts[1]) : null;
  } catch {
    id = null;
  }
  return { name: views[parts[0]] ? parts[0] : "historique", id };
}

function setActiveView(name) {
  Object.values(views).forEach((view) => {
    view.hidden = true;
  });
  views[name].hidden = false;
  const navigationName = name === "vin" || name === "modifier" ? "historique" : name;
  document.querySelectorAll("[data-nav]").forEach((link) => {
    if (link.dataset.nav === navigationName) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
}

function renderRoute() {
  const route = readRoute();
  setActiveView(route.name);
  if (route.name === "historique") {
    document.title = "Viniflow — Mes vins goûtés";
    renderHistory();
  } else if (route.name === "carte") {
    document.title = "La carte de mes vins — Viniflow";
    state.mapZoom = 1;
    renderMap(route.id);
  } else if (route.name === "scanner") {
    document.title = "Scanner une étiquette — Viniflow";
    resetScanner();
  } else if (route.name === "nouveau") {
    document.title = "Ajouter un vin — Viniflow";
    const prefill = state.prefill;
    state.prefill = null;
    openForm(null, prefill);
  } else if (route.name === "modifier" && route.id) {
    const wine = state.wines.find((item) => item.id === route.id);
    if (!wine) {
      showToast("Ce vin n’existe plus dans le répertoire.");
      navigate("historique");
      return;
    }
    document.title = `Modifier ${wine.name} — Viniflow`;
    openForm(wine);
  } else if (route.name === "vin" && route.id) {
    const wine = state.wines.find((item) => item.id === route.id);
    if (!wine) {
      showToast("Ce vin n’existe plus dans le répertoire.");
      navigate("historique");
      return;
    }
    document.title = `${wine.name} — Viniflow`;
    renderDetail(wine);
  } else {
    navigate("historique");
    return;
  }
  byId("main-content").focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

async function refreshWines() {
  state.wines = await listWines();
  const route = readRoute();
  if (route.name === "historique") renderHistory();
  if (route.name === "carte") renderMap(route.id);
}

function renderHistory() {
  const stats = getWineStats(state.wines);
  byId("stat-total").textContent = stats.total;
  byId("stat-regions").textContent = stats.regions;
  byId("stat-grapes").textContent = stats.grapes;
  const wines = filterAndSortWines(state.wines, state.query, state.type);
  byId("result-count").textContent = `${wines.length} ${wines.length === 1 ? "vin" : "vins"}${wines.length !== state.wines.length ? ` sur ${state.wines.length}` : ""}`;
  const list = byId("wine-list");
  list.replaceChildren(...wines.map(createWineCard));
  list.hidden = wines.length === 0;
  const empty = byId("empty-state");
  empty.hidden = wines.length > 0;
  if (!wines.length) {
    const hasWines = state.wines.length > 0;
    byId("empty-title").textContent = hasWines ? "Aucun vin ne correspond à votre recherche" : "Votre répertoire attend sa première bouteille";
    byId("empty-text").textContent = hasWines ? "Essayez un autre nom, cépage ou type de vin." : "Scannez une étiquette ou ajoutez un vin manuellement pour commencer votre historique.";
    byId("empty-action").hidden = hasWines;
  }
}

function createWineCard(wine) {
  const card = element("article", "wine-card");
  const link = element("a");
  link.href = `#vin/${encodeURIComponent(wine.id)}`;
  link.setAttribute("aria-label", `Voir ${wine.name}`);
  const photo = element("div", "wine-photo");
  if (wine.photo) {
    const image = element("img");
    image.src = wine.photo;
    image.alt = "";
    image.loading = "lazy";
    photo.append(image);
  } else {
    photo.append(icon("icon-bottle"));
  }
  const content = element("div", "wine-card-content");
  const titleRow = element("div", "wine-card-title");
  titleRow.append(element("h3", "", wine.name), element("span", "vintage-badge", wine.vintage ?? "N.V."));
  const producer = element("p", "wine-producer", wine.winemaker || "Vigneron non renseigné");
  const location = [wine.appellation || wine.region, wine.country].filter(Boolean).join(" · ") || "Région non renseignée";
  const meta = element("p", "wine-meta", location);
  const grapes = element("p", "wine-grapes", wine.grapes?.length ? `Cépages : ${wine.grapes.join(", ")}` : "Cépages non renseignés");
  const footer = element("div", "wine-card-footer");
  footer.append(element("span", "", formatDate(wine.tastedAt)), element("span", "type-badge", wineTypeLabel(wine.wineType)));
  content.append(titleRow, producer, meta, grapes, footer);
  link.append(photo, content);
  card.append(link);
  return card;
}

function renderMap(selectedId = null) {
  const wines = filterAndSortWines(state.wines.filter((wine) => normalizeLocation(wine.location)));
  byId("map-count").textContent = `${wines.length} ${wines.length === 1 ? "vin cartographié" : "vins cartographiés"}`;
  byId("map-content").hidden = wines.length === 0;
  byId("map-empty").hidden = wines.length > 0;
  byId("map-zoom-out").disabled = state.mapZoom <= 1;
  byId("map-zoom-in").disabled = state.mapZoom >= 8;
  byId("map-zoom-reset").disabled = state.mapZoom === 1;
  if (!wines.length) {
    byId("main-map").replaceChildren();
    byId("map-list").replaceChildren();
    return;
  }
  byId("main-map").replaceChildren(createWineMap(wines, {
    zoom: state.mapZoom,
    selectedId,
    label: `${wines.length} vins placés sur la carte`
  }));
  byId("map-list").replaceChildren(...wines.map(createWineCard));
}

function setMapZoom(zoom) {
  state.mapZoom = Math.min(8, Math.max(1, zoom));
  renderMap(readRoute().id);
}

function showScanMode(mode) {
  byId("scan-picker").hidden = mode !== "picker";
  byId("scan-preview").hidden = mode !== "preview";
  byId("scan-loading").hidden = mode !== "loading";
  byId("camera-input").disabled = mode === "loading";
  byId("gallery-input").disabled = mode === "loading";
  byId("analyze-button").disabled = mode === "loading";
}

function resetScanner() {
  state.scanRequest += 1;
  state.scanImage = null;
  state.prefill = null;
  byId("camera-input").value = "";
  byId("gallery-input").value = "";
  byId("scan-image").removeAttribute("src");
  byId("scan-manual-button").hidden = true;
  byId("ocr-text-details").hidden = true;
  setMessage(byId("scan-message"));
  showScanMode("picker");
}

async function handleScanFile(file) {
  if (!file) return;
  const request = ++state.scanRequest;
  byId("scan-loading-title").textContent = "Préparation de la photo…";
  byId("scan-loading-text").textContent = "L’image est réduite avant son envoi.";
  byId("scan-manual-button").hidden = true;
  setMessage(byId("scan-message"));
  showScanMode("loading");
  try {
    const optimized = await optimizeImage(file);
    if (request !== state.scanRequest) return;
    state.scanImage = optimized;
    if (!ocrAvailable()) {
      // Sans reconnaissance, il n’y a rien à analyser : la photo rejoint directement la fiche.
      showToast("Photo ajoutée à la fiche.");
      continueScanManually();
      return;
    }
    byId("scan-image").src = optimized;
    byId("scan-manual-button").hidden = false;
    setMessage(byId("scan-message"), "Photo prête. Lancez l’analyse ou continuez sans OCR.");
    showScanMode("preview");
    analyzeScan(); // La photo suffit : l’analyse démarre sans autre appui.
  } catch (error) {
    if (request !== state.scanRequest) return;
    state.scanImage = null;
    setMessage(byId("scan-message"), error.message, "error");
    showScanMode("picker");
  }
}

async function analyzeScan() {
  if (!ocrAvailable() || !state.scanImage) return;
  const request = ++state.scanRequest;
  byId("scan-loading-title").textContent = "Lecture de l’étiquette…";
  byId("scan-loading-text").textContent = "La reconnaissance peut prendre quelques secondes.";
  byId("scan-manual-button").hidden = true;
  byId("ocr-text-details").hidden = true;
  setMessage(byId("scan-message"));
  showScanMode("loading");
  try {
    const scanned = ONLINE ? await analyzeWithKey(state.scanImage, apiKey()) : await analyzeLabel(state.scanImage);
    let payload = scanned;
    try {
      payload = await enrichScanPayload(scanned);
    } catch {}
    if (request !== state.scanRequest) return;
    state.prefill = {
      ...payload.fields,
      grapes: Array.isArray(payload.fields.grapes) ? payload.fields.grapes.join(", ") : payload.fields.grapes,
      photo: state.scanImage,
      fromScan: true,
      ocrText: payload.ocrText,
      catalogMatch: payload.catalogMatch ?? null
    };
    showToast(payload.catalogMatch ? `Cuvée ${payload.catalogMatch.name} trouvée dans le catalogue : vérifiez la fiche.` : "Étiquette analysée : vérifiez les champs préremplis.");
    navigate("nouveau");
  } catch (error) {
    if (request !== state.scanRequest) return;
    byId("scan-manual-button").hidden = false;
    setMessage(byId("scan-message"), `${error.message} Vous pouvez réessayer ou continuer manuellement.`, "error");
    showScanMode("preview");
    byId("scan-manual-button").scrollIntoView({ block: "center" });
  }
}

function updateKeySettings() {
  if (!ONLINE) return;
  const active = Boolean(apiKey());
  byId("key-settings").hidden = false;
  byId("key-summary").textContent = active ? "Reconnaissance activée (gérer la clé)" : "Activer la reconnaissance automatique";
  byId("remove-key").hidden = !active;
  byId("scanner-intro").textContent = active
    ? "Photographiez l’étiquette : Mistral lit le texte et le catalogue complète les cuvées connues. Vérifiez avant d’enregistrer."
    : "Sans clé Mistral, sur Android, utilise Google Lens puis Partager → Viniflow, ou colle le texte dans la fiche.";
}

function saveKey(value) {
  if (value) localStorage.setItem(KEY_STORAGE, value);
  else localStorage.removeItem(KEY_STORAGE);
  byId("api-key").value = "";
  byId("key-settings").open = false;
  updateKeySettings();
  showToast(value ? "Clé enregistrée sur cet appareil." : "Clé supprimée de cet appareil.");
}

function continueScanManually() {
  state.prefill = state.scanImage ? { photo: state.scanImage, fromScan: false } : null;
  navigate("nouveau");
}

function clearFormErrors() {
  Object.entries(FORM_FIELD_IDS).forEach(([name, id]) => {
    byId(id).removeAttribute("aria-invalid");
    byId(`${name}-error`).textContent = "";
  });
}

function showFormErrors(errors) {
  clearFormErrors();
  Object.entries(errors).forEach(([name, message]) => {
    const input = byId(FORM_FIELD_IDS[name]);
    input.setAttribute("aria-invalid", "true");
    byId(`${name}-error`).textContent = message;
  });
  const firstField = Object.keys(errors)[0];
  if (firstField) byId(FORM_FIELD_IDS[firstField]).focus();
}

function updateAromaSuggestions() {
  const selected = normalizeAromas(byId("wine-aromas").value).map(normalizeSearch);
  byId("aroma-suggestions").querySelectorAll("button").forEach((button) => {
    button.setAttribute("aria-pressed", String(selected.includes(normalizeSearch(button.dataset.aroma))));
  });
}

function toggleAroma(aroma) {
  const input = byId("wine-aromas");
  const aromas = normalizeAromas(input.value);
  const index = aromas.findIndex((item) => normalizeSearch(item) === normalizeSearch(aroma));
  if (index >= 0) aromas.splice(index, 1);
  else if (aromas.length < 20) aromas.push(aroma);
  input.value = aromas.join(", ");
  updateAromaSuggestions();
}

function initAromaSuggestions() {
  const container = byId("aroma-suggestions");
  COMMON_AROMAS.forEach((aroma) => {
    const button = element("button", "aroma-suggestion", aroma);
    button.type = "button";
    button.dataset.aroma = aroma;
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => toggleAroma(aroma));
    container.append(button);
  });
  updateAromaSuggestions();
}

function updateFormPhoto() {
  const hasPhoto = Boolean(state.formPhoto);
  const image = byId("form-photo-image");
  image.hidden = !hasPhoto;
  byId("form-photo-placeholder").hidden = hasPhoto;
  byId("remove-photo").hidden = !hasPhoto;
  if (hasPhoto) image.src = state.formPhoto;
  else image.removeAttribute("src");
}

function showCatalogMatch(catalogMatch, defaultDescription) {
  byId("form-description").textContent = catalogMatch ? "Cette cuvée correspond à une entrée du catalogue. Vérifiez chaque information avant d’enregistrer." : defaultDescription;
  byId("form-reference").hidden = !catalogMatch;
  byId("form-reference-text").textContent = catalogMatch ? `${catalogMatch.name} · ${catalogMatch.winemaker}. Champs complétés depuis le catalogue GitHub, sans remplacer les informations déjà lues.` : "";
}

function openForm(existing = null, prefill = null) {
  const source = existing ?? prefill ?? {};
  const form = byId("wine-form");
  form.reset();
  state.formExisting = existing;
  state.formPhoto = source.photo ?? null;
  state.formPhotoRequest += 1;
  state.locationRequest += 1;
  byId("wine-id").value = existing?.id ?? "";
  byId("wine-name").value = source.name ?? "";
  byId("wine-vintage").value = source.vintage ?? "";
  byId("wine-type").value = source.wineType ?? "";
  byId("wine-grapes").value = Array.isArray(source.grapes) ? source.grapes.join(", ") : source.grapes ?? "";
  byId("wine-winemaker").value = source.winemaker ?? "";
  byId("wine-appellation").value = source.appellation ?? "";
  byId("wine-region").value = source.region ?? "";
  byId("wine-country").value = source.country ?? "";
  byId("wine-vineyard").value = source.vineyard ?? "";
  byId("wine-hillside").value = source.hillside ?? "";
  byId("wine-tasted-at").value = source.tastedAt || localToday();
  byId("wine-rating").value = source.rating ?? "";
  byId("wine-aromas").value = Array.isArray(source.aromas) ? source.aromas.join(", ") : source.aromas ?? "";
  byId("wine-taste-notes").value = source.tasteNotes ?? "";
  byId("wine-location-label").value = source.location?.label ?? "";
  byId("wine-latitude").value = source.location?.latitude ?? "";
  byId("wine-longitude").value = source.location?.longitude ?? "";
  byId("location-message").textContent = "";
  byId("geolocate-button").disabled = false;
  updateAromaSuggestions();
  byId("form-title").textContent = existing ? "Modifier ce vin" : prefill?.fromScan ? "Vérifier le vin scanné" : "Ajouter un vin";
  byId("form-eyebrow").textContent = existing ? "Mon répertoire" : prefill?.fromScan ? "Étiquette scannée" : "Nouvelle dégustation";
  const defaultDescription = existing ? "Modifiez les informations puis enregistrez les changements." : prefill?.fromScan ? "Les informations détectées sont préremplies. Vérifiez-les et complétez les champs manquants." : "Renseignez les informations que vous connaissez. Seul le nom est obligatoire.";
  const catalogMatch = prefill?.catalogMatch ?? null;
  showCatalogMatch(catalogMatch, defaultDescription);
  byId("form-back").href = existing ? `#vin/${encodeURIComponent(existing.id)}` : "#historique";
  byId("save-button").disabled = false;
  byId("save-button").textContent = existing ? "Enregistrer les modifications" : "Enregistrer dans mon répertoire";
  byId("form-ocr-details").hidden = !prefill?.ocrText;
  byId("form-ocr-text").textContent = prefill?.ocrText ?? "";
  state.autoLocation = null;
  placeFromName();
  if (catalogMatch && source.location) byId("location-message").textContent = "Position approximative issue du catalogue. Vous pouvez la modifier.";
  byId("label-text").value = "";
  byId("label-message").textContent = "";
  byId("label-paste").open = !ocrAvailable() && !existing;
  clearFormErrors();
  setMessage(byId("form-message"));
  updateFormPhoto();
}

function placeFromName() {
  const inputs = [byId("wine-location-label"), byId("wine-latitude"), byId("wine-longitude")];
  const current = inputs.map((input) => input.value).join("|");
  // Une position saisie à la main ou par géolocalisation n’est jamais remplacée.
  if (current !== "||" && current !== state.autoLocation) return false;
  const location = findAppellationLocation(byId("wine-name").value);
  const values = location ? [location.label, String(location.latitude), String(location.longitude)] : ["", "", ""];
  inputs.forEach((input, index) => { input.value = values[index]; });
  state.autoLocation = location ? inputs.map((input) => input.value).join("|") : null;
  byId("location-message").textContent = location ? "Position placée d’après l’appellation. Vous pouvez la modifier." : "";
  return Boolean(location);
}

async function applyLabelText() {
  const button = byId("label-apply");
  button.disabled = true;
  try {
    const text = byId("label-text").value;
    if (!text.trim()) {
      byId("label-message").textContent = "Colle d’abord le texte reconnu par ton téléphone.";
      return;
    }
    let fields = parseLabelText(text);
    let catalogMatch = null;
    byId("label-message").textContent = "Lecture du texte et recherche dans le catalogue…";
    try {
      const enriched = await enrichScanPayload({ fields, ocrText: text });
      fields = enriched.fields;
      catalogMatch = enriched.catalogMatch;
    } catch {}
    const targets = {
      name: ["wine-name", "nom"],
      vintage: ["wine-vintage", "année"],
      wineType: ["wine-type", "type"],
      grapes: ["wine-grapes", "cépages"],
      winemaker: ["wine-winemaker", "vigneron"],
      appellation: ["wine-appellation", "appellation"],
      region: ["wine-region", "région"],
      country: ["wine-country", "pays"],
      vineyard: ["wine-vineyard", "vignoble"],
      hillside: ["wine-hillside", "versant"]
    };
    const filled = [];
    for (const [key, [id, label]] of Object.entries(targets)) {
      const input = byId(id);
      const value = fields[key];
      const empty = Array.isArray(value) ? value.length === 0 : !value;
      if (empty || input.value.trim()) continue;
      input.value = Array.isArray(value) ? value.join(", ") : value;
      filled.push(label);
    }
    const locationInputs = [byId("wine-location-label"), byId("wine-latitude"), byId("wine-longitude")];
    const currentLocation = locationInputs.map((input) => input.value).join("|");
    if (currentLocation === "||" && fields.location) {
      const values = [fields.location.label, String(fields.location.latitude), String(fields.location.longitude)];
      locationInputs.forEach((input, index) => { input.value = values[index]; });
      state.autoLocation = locationInputs.map((input) => input.value).join("|");
      byId("location-message").textContent = "Position approximative issue du catalogue. Vous pouvez la modifier.";
      filled.push("position sur la carte");
    } else if (placeFromName()) {
      filled.push("position sur la carte");
    }
    const defaultDescription = state.formExisting ? "Modifiez les informations puis enregistrez les changements." : "Les informations extraites du texte sont préremplies. Vérifiez-les et complétez les champs manquants.";
    showCatalogMatch(catalogMatch, defaultDescription);
    byId("label-message").textContent = filled.length
      ? `Champs remplis : ${filled.join(", ")}. Vérifiez-les et complétez le reste.`
      : "Aucun champ vide n’a pu être rempli avec ce texte. Complétez la fiche à la main.";
  } finally {
    button.disabled = false;
  }
}

async function handleFormPhoto(file) {
  if (!file) return;
  const request = ++state.formPhotoRequest;
  const saveButton = byId("save-button");
  saveButton.disabled = true;
  setMessage(byId("form-message"), "Préparation de la photo…");
  try {
    const optimized = await optimizeImage(file);
    if (request !== state.formPhotoRequest) return;
    state.formPhoto = optimized;
    updateFormPhoto();
    setMessage(byId("form-message"));
  } catch (error) {
    if (request !== state.formPhotoRequest) return;
    setMessage(byId("form-message"), error.message, "error");
  } finally {
    if (request === state.formPhotoRequest) saveButton.disabled = false;
  }
}

async function geolocateWine() {
  const message = byId("location-message");
  if (!navigator.geolocation) {
    message.textContent = "La géolocalisation n’est pas disponible dans ce navigateur. Saisissez les coordonnées manuellement.";
    return;
  }
  const request = ++state.locationRequest;
  const button = byId("geolocate-button");
  button.disabled = true;
  message.textContent = "Demande de votre position en cours…";
  try {
    const position = await new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 15000, maximumAge: 300000 });
    });
    if (request !== state.locationRequest) return;
    byId("wine-latitude").value = position.coords.latitude.toFixed(6);
    byId("wine-longitude").value = position.coords.longitude.toFixed(6);
    const label = byId("wine-location-label");
    if (!label.value.trim()) label.value = [byId("wine-winemaker").value.trim(), byId("wine-region").value.trim()].filter(Boolean).join(" · ");
    byId("wine-latitude").removeAttribute("aria-invalid");
    byId("wine-longitude").removeAttribute("aria-invalid");
    byId("location-error").textContent = "";
    message.textContent = "Position ajoutée à la fiche. Vérifiez-la avant d’enregistrer.";
  } catch (error) {
    if (request !== state.locationRequest) return;
    const messages = {
      1: "Autorisation refusée. Vous pouvez saisir les coordonnées manuellement.",
      2: "Position indisponible. Réessayez ou saisissez les coordonnées manuellement.",
      3: "La demande de position a expiré. Réessayez ou saisissez les coordonnées manuellement."
    };
    message.textContent = messages[error.code] ?? "Impossible d’obtenir la position. Saisissez les coordonnées manuellement.";
  } finally {
    if (request === state.locationRequest) button.disabled = false;
  }
}

async function handleFormSubmit(event) {
  event.preventDefault();
  const formData = {
    name: byId("wine-name").value,
    vintage: byId("wine-vintage").value,
    wineType: byId("wine-type").value,
    grapes: byId("wine-grapes").value,
    winemaker: byId("wine-winemaker").value,
    appellation: byId("wine-appellation").value,
    region: byId("wine-region").value,
    country: byId("wine-country").value,
    vineyard: byId("wine-vineyard").value,
    hillside: byId("wine-hillside").value,
    tastedAt: byId("wine-tasted-at").value,
    rating: byId("wine-rating").value,
    aromas: byId("wine-aromas").value,
    tasteNotes: byId("wine-taste-notes").value,
    locationLabel: byId("wine-location-label").value,
    latitude: byId("wine-latitude").value,
    longitude: byId("wine-longitude").value,
    photo: state.formPhoto
  };
  const errors = validateWine(formData);
  if (Object.keys(errors).length) {
    showFormErrors(errors);
    return;
  }
  clearFormErrors();
  const saveButton = byId("save-button");
  saveButton.disabled = true;
  saveButton.textContent = "Enregistrement…";
  setMessage(byId("form-message"));
  try {
    const wine = wineFromForm(formData, state.formExisting);
    await saveWine(wine);
    await refreshWines();
    showToast(state.formExisting ? "Les modifications sont enregistrées." : "Le vin rejoint votre historique.");
    navigate(`vin/${encodeURIComponent(wine.id)}`);
  } catch (error) {
    setMessage(byId("form-message"), "L’enregistrement a échoué. Vérifiez que le stockage local est autorisé, puis réessayez.", "error");
    saveButton.disabled = false;
    saveButton.textContent = state.formExisting ? "Enregistrer les modifications" : "Enregistrer dans mon répertoire";
  }
}

function addDetailItem(list, label, value) {
  const wrapper = element("div");
  wrapper.append(element("dt", "", label), element("dd", "", value || "Non renseigné"));
  list.append(wrapper);
}

function renderDetail(wine) {
  const card = element("article", "detail-card");
  const photo = element("div", "detail-photo");
  if (wine.photo) {
    const image = element("img");
    image.src = wine.photo;
    image.alt = `Étiquette de ${wine.name}`;
    photo.append(image);
  } else {
    photo.append(icon("icon-bottle"));
  }
  const content = element("div", "detail-content");
  content.append(element("p", "eyebrow", wineTypeLabel(wine.wineType)));
  const titleRow = element("div", "detail-title-row");
  titleRow.append(element("h1", "", wine.name), element("span", "vintage-badge", wine.vintage ?? "N.V."));
  content.append(titleRow, element("p", "detail-producer", wine.winemaker || "Vigneron non renseigné"));
  const details = element("dl", "detail-grid");
  addDetailItem(details, "Année", wine.vintage ? String(wine.vintage) : "");
  addDetailItem(details, "Appellation", wine.appellation);
  addDetailItem(details, "Région", wine.region);
  addDetailItem(details, "Vigneron", wine.winemaker);
  addDetailItem(details, "Vignoble / lieu-dit", wine.vineyard);
  addDetailItem(details, "Versant / coteau", wine.hillside);
  addDetailItem(details, "Pays", wine.country);
  content.append(details);
  const grapesSection = element("section", "detail-section");
  grapesSection.append(element("h2", "", "Cépages"));
  if (wine.grapes?.length) {
    const list = element("ul", "grape-list");
    wine.grapes.forEach((grape) => list.append(element("li", "", grape)));
    grapesSection.append(list);
  } else {
    grapesSection.append(element("p", "", "Cépages non renseignés."));
  }
  const tastingSection = element("section", "detail-section");
  const rating = wine.rating ? `${"★".repeat(wine.rating)}${"☆".repeat(5 - wine.rating)} · ${formatRating(wine.rating)}` : formatRating(wine.rating);
  tastingSection.append(
    element("h2", "", "Dégustation"),
    element("p", "", formatDate(wine.tastedAt, true)),
    element("p", "detail-rating", rating)
  );
  const aromaSection = element("section", "detail-section");
  aromaSection.append(element("h2", "", "Arômes détectés"));
  if (wine.aromas?.length) {
    const list = element("ul", "grape-list aroma-list");
    wine.aromas.forEach((aroma) => list.append(element("li", "", aroma)));
    aromaSection.append(list);
  } else {
    aromaSection.append(element("p", "", "Aucun arôme renseigné."));
  }
  const tasteSection = element("section", "detail-section");
  tasteSection.append(
    element("h2", "", "Impression de goût"),
    element("p", "taste-notes", wine.tasteNotes || "Aucun commentaire de dégustation.")
  );
  const location = normalizeLocation(wine.location);
  let locationSection = null;
  if (location) {
    locationSection = element("section", "detail-section detail-location");
    const label = location.label || [wine.winemaker, wine.region, wine.country].filter(Boolean).join(" · ") || "Lieu de dégustation";
    const map = element("div", "detail-map");
    map.append(createWineMap([wine], { interactive: false, label: `Carte de ${label}` }));
    const mapLink = element("a", "detail-map-link", "Voir sur la carte");
    mapLink.href = `#carte/${encodeURIComponent(wine.id)}`;
    locationSection.append(
      element("h2", "", "Lieu sur la carte"),
      element("p", "detail-location-label", label),
      map,
      element("p", "detail-coordinates", `${location.latitude.toFixed(5)}, ${location.longitude.toFixed(5)}`),
      mapLink
    );
  }
  const actions = element("div", "detail-actions");
  const edit = element("a", "button button-secondary");
  edit.href = `#modifier/${encodeURIComponent(wine.id)}`;
  edit.append(icon("icon-edit"), document.createTextNode("Modifier"));
  const remove = element("button", "button button-secondary delete-button");
  remove.type = "button";
  remove.append(icon("icon-trash"), document.createTextNode("Supprimer"));
  remove.addEventListener("click", () => removeWine(wine, remove));
  actions.append(edit, remove);
  content.append(grapesSection, tastingSection, aromaSection, tasteSection);
  if (locationSection) content.append(locationSection);
  content.append(actions);
  card.append(photo, content);
  byId("wine-detail").replaceChildren(card);
}

async function removeWine(wine, button) {
  if (!window.confirm(`Supprimer « ${wine.name} » de votre historique ? Cette action est définitive.`)) return;
  button.disabled = true;
  try {
    await deleteWine(wine.id);
    await refreshWines();
    showToast("Le vin a été supprimé de l’historique.");
    navigate("historique");
  } catch {
    button.disabled = false;
    showToast("La suppression a échoué. Réessayez.");
  }
}

function setBackupBusy(busy) {
  byId("export-backup").disabled = busy;
  byId("import-backup").disabled = busy;
}

function exportBackup() {
  const message = byId("backup-message");
  if (!state.wines.length) {
    setMessage(message, "Ajoute au moins un vin avant de créer une sauvegarde.", "error");
    return;
  }
  try {
    const blob = new Blob([serializeBackup(state.wines)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = element("a");
    link.href = url;
    link.download = `viniflow-${localToday()}.json`;
    link.hidden = true;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage(message, `Sauvegarde de ${state.wines.length} ${state.wines.length === 1 ? "vin" : "vins"} téléchargée. Conserve ce fichier dans un endroit sûr.`);
  } catch {
    setMessage(message, "Le téléchargement a échoué. Vérifiez les autorisations de téléchargement du navigateur.", "error");
  }
}

async function importBackup(file) {
  if (!file) return;
  const message = byId("backup-message");
  setBackupBusy(true);
  setMessage(message, "Lecture et validation de la sauvegarde…");
  let saved = false;
  try {
    if (file.size > MAX_BACKUP_BYTES) throw new BackupError("La sauvegarde dépasse la taille maximale de 100 Mo.");
    const imported = parseBackup(await file.text());
    const merge = mergeWines(state.wines, imported);
    if (!merge.added.length) {
      setMessage(message, imported.length ? `Aucune nouvelle fiche à importer : ${merge.skipped} ${merge.skipped === 1 ? "doublon ignoré" : "doublons ignorés"}.` : "Cette sauvegarde ne contient aucune fiche.");
      return;
    }
    const duplicates = merge.skipped ? `${merge.skipped} ${merge.skipped === 1 ? "doublon sera ignoré" : "doublons seront ignorés"}.\n` : "";
    const confirmed = window.confirm(`Importer ${merge.added.length} ${merge.added.length === 1 ? "fiche" : "fiches"} ?\n\n${duplicates}Tes fiches existantes ne seront pas modifiées.`);
    if (!confirmed) {
      setMessage(message, "Import annulé. Aucune fiche n’a été ajoutée.");
      return;
    }
    setMessage(message, `Enregistrement de ${merge.added.length} ${merge.added.length === 1 ? "fiche" : "fiches"}…`);
    await saveWines(merge.added);
    saved = true;
    await refreshWines();
    const duplicatesResult = merge.skipped ? ` ${merge.skipped} ${merge.skipped === 1 ? "doublon ignoré" : "doublons ignorés"}.` : "";
    setMessage(message, `${merge.added.length} ${merge.added.length === 1 ? "fiche importée" : "fiches importées"}.${duplicatesResult}`);
    showToast("La sauvegarde a été importée dans ton historique.");
  } catch (error) {
    if (saved) setMessage(message, "Les fiches ont été enregistrées, mais la liste n’a pas pu être actualisée. Recharge l’historique.", "error");
    else setMessage(message, error instanceof BackupError ? error.message : "L’import a échoué. Aucune fiche n’a été ajoutée.", "error");
  } finally {
    setBackupBusy(false);
  }
}

function bindEvents() {
  byId("export-backup").addEventListener("click", exportBackup);
  byId("import-backup").addEventListener("change", (event) => {
    const file = event.target.files[0];
    event.target.value = "";
    importBackup(file);
  });
  byId("geolocate-button").addEventListener("click", geolocateWine);
  byId("map-zoom-in").addEventListener("click", () => setMapZoom(state.mapZoom * 2));
  byId("map-zoom-out").addEventListener("click", () => setMapZoom(state.mapZoom / 2));
  byId("map-zoom-reset").addEventListener("click", () => setMapZoom(1));
  byId("wine-aromas").addEventListener("input", updateAromaSuggestions);
  byId("search-input").addEventListener("input", (event) => {
    state.query = event.target.value;
    renderHistory();
  });
  byId("type-filter").addEventListener("change", (event) => {
    state.type = event.target.value;
    renderHistory();
  });
  byId("camera-input").addEventListener("change", (event) => {
    handleScanFile(event.target.files[0]);
    event.target.value = "";
  });
  byId("gallery-input").addEventListener("change", (event) => {
    handleScanFile(event.target.files[0]);
    event.target.value = "";
  });
  byId("analyze-button").addEventListener("click", analyzeScan);
  byId("wine-name").addEventListener("change", placeFromName);
  byId("label-apply").addEventListener("click", applyLabelText);
  byId("save-key").addEventListener("click", () => {
    const value = byId("api-key").value.trim();
    if (value) saveKey(value);
  });
  byId("remove-key").addEventListener("click", () => saveKey(""));
  updateKeySettings();
  byId("retake-button").addEventListener("click", resetScanner);
  byId("scan-manual-button").addEventListener("click", continueScanManually);
  byId("wine-form").addEventListener("submit", handleFormSubmit);
  byId("form-photo-input").addEventListener("change", (event) => {
    handleFormPhoto(event.target.files[0]);
    event.target.value = "";
  });
  byId("remove-photo").addEventListener("click", () => {
    state.formPhotoRequest += 1;
    state.formPhoto = null;
    byId("save-button").disabled = false;
    setMessage(byId("form-message"));
    updateFormPhoto();
  });
  byId("wine-form").addEventListener("input", (event) => {
    const names = {
      "wine-name": "name",
      "wine-vintage": "vintage",
      "wine-tasted-at": "tastedAt",
      "wine-rating": "rating",
      "wine-latitude": "location",
      "wine-longitude": "location"
    };
    const name = names[event.target.id];
    if (name) {
      if (name === "location") {
        byId("wine-latitude").removeAttribute("aria-invalid");
        byId("wine-longitude").removeAttribute("aria-invalid");
      } else {
        event.target.removeAttribute("aria-invalid");
      }
      byId(`${name}-error`).textContent = "";
    }
  });
  window.addEventListener("hashchange", renderRoute);
  window.addEventListener("offline", () => showToast("Mode hors ligne : l’historique reste disponible ; l’OCR Mistral nécessite une connexion."));
}

async function consumeSharedText() {
  const shareUrl = window.location.href;
  const id = new URLSearchParams(window.location.search).get("share");
  if (!id) return null;
  window.history.replaceState(null, "", `${window.location.pathname}${window.location.hash}`);
  try {
    const text = await readSharedText(id, shareUrl);
    if (!text) throw new Error("Texte partagé introuvable.");
    return text;
  } catch {
    showToast("Le texte partagé n’a pas pu être lu. Réessaie depuis Google Lens.");
    return null;
  }
}

async function init() {
  const sharedText = await consumeSharedText();
  byId("wine-vintage").max = String(new Date().getFullYear() + 1);
  initAromaSuggestions();
  bindEvents();
  if (sharedText) window.history.replaceState(null, "", `${window.location.pathname}#nouveau`);
  else if (!window.location.hash) window.history.replaceState(null, "", "#historique");
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
  }
  try {
    await refreshWines();
  } catch {
    showToast("Le stockage local est indisponible. Autorisez-le dans votre navigateur pour enregistrer des vins.");
  }
  renderRoute();
  if (sharedText) {
    byId("label-text").value = sharedText;
    byId("label-paste").open = true;
    await applyLabelText();
    showToast("Texte reçu : vérifie la fiche avant de l’enregistrer.");
  }
}

init();
