import { deleteWine, listWines, saveWine } from "./db.js";
import { analyzeLabel, optimizeImage } from "./scanner.js";
import {
  filterAndSortWines,
  getWineStats,
  validateWine,
  wineFromForm,
  wineTypeLabel
} from "./wine.js";

const byId = (id) => document.getElementById(id);
const views = {
  historique: byId("history-view"),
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
  prefill: null,
  scanImage: null,
  scanRequest: 0,
  toastTimer: null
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
  if (readRoute().name === "historique") renderHistory();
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
  const location = [wine.region, wine.country].filter(Boolean).join(" · ") || "Région non renseignée";
  const meta = element("p", "wine-meta", location);
  const grapes = element("p", "wine-grapes", wine.grapes?.length ? `Cépages : ${wine.grapes.join(", ")}` : "Cépages non renseignés");
  const footer = element("div", "wine-card-footer");
  footer.append(element("span", "", formatDate(wine.tastedAt)), element("span", "type-badge", wineTypeLabel(wine.wineType)));
  content.append(titleRow, producer, meta, grapes, footer);
  link.append(photo, content);
  card.append(link);
  return card;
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
    byId("scan-image").src = optimized;
    byId("scan-manual-button").hidden = false;
    setMessage(byId("scan-message"), "Photo prête. Lancez l’analyse ou continuez sans OCR.");
    showScanMode("preview");
  } catch (error) {
    if (request !== state.scanRequest) return;
    state.scanImage = null;
    setMessage(byId("scan-message"), error.message, "error");
    showScanMode("picker");
  }
}

async function analyzeScan() {
  if (!state.scanImage) return;
  const request = ++state.scanRequest;
  byId("scan-loading-title").textContent = "Lecture de l’étiquette…";
  byId("scan-loading-text").textContent = "La reconnaissance peut prendre quelques secondes.";
  byId("scan-manual-button").hidden = true;
  byId("ocr-text-details").hidden = true;
  setMessage(byId("scan-message"));
  showScanMode("loading");
  try {
    const payload = await analyzeLabel(state.scanImage);
    if (request !== state.scanRequest) return;
    state.prefill = {
      ...payload.fields,
      grapes: Array.isArray(payload.fields.grapes) ? payload.fields.grapes.join(", ") : payload.fields.grapes,
      photo: state.scanImage,
      fromScan: true,
      ocrText: payload.ocrText
    };
    showToast("Étiquette analysée : vérifiez les champs préremplis.");
    navigate("nouveau");
  } catch (error) {
    if (request !== state.scanRequest) return;
    byId("scan-manual-button").hidden = false;
    setMessage(byId("scan-message"), `${error.message} Vous pouvez réessayer ou continuer manuellement.`, "error");
    showScanMode("preview");
  }
}

function continueScanManually() {
  state.prefill = state.scanImage ? { photo: state.scanImage, fromScan: false } : null;
  navigate("nouveau");
}

function clearFormErrors() {
  const fields = {
    name: byId("wine-name"),
    vintage: byId("wine-vintage"),
    tastedAt: byId("wine-tasted-at")
  };
  Object.entries(fields).forEach(([name, input]) => {
    input.removeAttribute("aria-invalid");
    byId(`${name}-error`).textContent = "";
  });
}

function showFormErrors(errors) {
  clearFormErrors();
  Object.entries(errors).forEach(([name, message]) => {
    const input = byId(name === "name" ? "wine-name" : name === "vintage" ? "wine-vintage" : "wine-tasted-at");
    input.setAttribute("aria-invalid", "true");
    byId(`${name}-error`).textContent = message;
  });
  const firstField = Object.keys(errors)[0];
  if (firstField) byId(firstField === "name" ? "wine-name" : firstField === "vintage" ? "wine-vintage" : "wine-tasted-at").focus();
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

function openForm(existing = null, prefill = null) {
  const source = existing ?? prefill ?? {};
  const form = byId("wine-form");
  form.reset();
  state.formExisting = existing;
  state.formPhoto = source.photo ?? null;
  state.formPhotoRequest += 1;
  byId("wine-id").value = existing?.id ?? "";
  byId("wine-name").value = source.name ?? "";
  byId("wine-vintage").value = source.vintage ?? "";
  byId("wine-type").value = source.wineType ?? "";
  byId("wine-grapes").value = Array.isArray(source.grapes) ? source.grapes.join(", ") : source.grapes ?? "";
  byId("wine-winemaker").value = source.winemaker ?? "";
  byId("wine-region").value = source.region ?? "";
  byId("wine-country").value = source.country ?? "";
  byId("wine-tasted-at").value = source.tastedAt || localToday();
  byId("form-title").textContent = existing ? "Modifier ce vin" : prefill?.fromScan ? "Vérifier le vin scanné" : "Ajouter un vin";
  byId("form-eyebrow").textContent = existing ? "Mon répertoire" : prefill?.fromScan ? "Étiquette scannée" : "Nouvelle dégustation";
  byId("form-description").textContent = existing ? "Modifiez les informations puis enregistrez les changements." : prefill?.fromScan ? "Les informations détectées sont préremplies. Vérifiez-les et complétez les champs manquants." : "Renseignez les informations que vous connaissez. Seul le nom est obligatoire.";
  byId("form-back").href = existing ? `#vin/${encodeURIComponent(existing.id)}` : "#historique";
  byId("save-button").disabled = false;
  byId("save-button").textContent = existing ? "Enregistrer les modifications" : "Enregistrer dans mon répertoire";
  byId("form-ocr-details").hidden = !prefill?.ocrText;
  byId("form-ocr-text").textContent = prefill?.ocrText ?? "";
  clearFormErrors();
  setMessage(byId("form-message"));
  updateFormPhoto();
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

async function handleFormSubmit(event) {
  event.preventDefault();
  const formData = {
    name: byId("wine-name").value,
    vintage: byId("wine-vintage").value,
    wineType: byId("wine-type").value,
    grapes: byId("wine-grapes").value,
    winemaker: byId("wine-winemaker").value,
    region: byId("wine-region").value,
    country: byId("wine-country").value,
    tastedAt: byId("wine-tasted-at").value,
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
  addDetailItem(details, "Région", wine.region);
  addDetailItem(details, "Vigneron", wine.winemaker);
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
  tastingSection.append(element("h2", "", "Dégustation"), element("p", "", formatDate(wine.tastedAt, true)));
  const actions = element("div", "detail-actions");
  const edit = element("a", "button button-secondary");
  edit.href = `#modifier/${encodeURIComponent(wine.id)}`;
  edit.append(icon("icon-edit"), document.createTextNode("Modifier"));
  const remove = element("button", "button button-secondary delete-button");
  remove.type = "button";
  remove.append(icon("icon-trash"), document.createTextNode("Supprimer"));
  remove.addEventListener("click", () => removeWine(wine, remove));
  actions.append(edit, remove);
  content.append(grapesSection, tastingSection, actions);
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

function bindEvents() {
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
    const names = { "wine-name": "name", "wine-vintage": "vintage", "wine-tasted-at": "tastedAt" };
    const name = names[event.target.id];
    if (name) {
      event.target.removeAttribute("aria-invalid");
      byId(`${name}-error`).textContent = "";
    }
  });
  window.addEventListener("hashchange", renderRoute);
  window.addEventListener("offline", () => showToast("Mode hors ligne : l’historique reste disponible, mais l’OCR nécessite une connexion."));
}

async function init() {
  byId("wine-vintage").max = String(new Date().getFullYear() + 1);
  bindEvents();
  if (!window.location.hash) window.history.replaceState(null, "", "#historique");
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
  }
  try {
    await refreshWines();
  } catch {
    showToast("Le stockage local est indisponible. Autorisez-le dans votre navigateur pour enregistrer des vins.");
  }
  renderRoute();
}

init();
