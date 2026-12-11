"use strict";

/* Application lifecycle
   ---------------------
   Feature files declare behavior; this file is the single composition root
   that decides when optional feature hooks run. Keep phase order stable:
   commands must exist before the ribbon is built, and feature UI bindings
   must exist before the first render. */
function runtimeFeature(id, initializeCommands, initializeUi){
  return Object.freeze({
    id,
    initializeCommands: typeof initializeCommands === "function" ? initializeCommands : null,
    initializeUi: typeof initializeUi === "function" ? initializeUi : null
  });
}

const RUNTIME_FEATURES = Object.freeze([
  runtimeFeature("shape-library", null, initializeShapePickerUi),
  runtimeFeature("shape-placement", null, initializeShapePlacementUi),
  runtimeFeature(
    "routing",
    typeof initializeRoutingCommands === "function" ? initializeRoutingCommands : null,
    typeof initializeRoutingUi === "function" ? initializeRoutingUi : null
  ),
  runtimeFeature(
    "pages",
    typeof initializePagesCommands === "function" ? initializePagesCommands : null,
    typeof initializePagesUi === "function" ? initializePagesUi : null
  ),
  runtimeFeature(
    "editing",
    typeof initializeEditingCommands === "function" ? initializeEditingCommands : null,
    typeof initializeEditingUi === "function" ? initializeEditingUi : null
  ),
  runtimeFeature(
    "organization",
    typeof initializeOrganizationCommands === "function" ? initializeOrganizationCommands : null,
    typeof initializeOrganizationUi === "function" ? initializeOrganizationUi : null
  ),
  runtimeFeature(
    "metadata",
    typeof initializeMetadataCommands === "function" ? initializeMetadataCommands : null,
    typeof initializeMetadataUi === "function" ? initializeMetadataUi : null
  ),
  runtimeFeature(
    "style-system",
    typeof initializeStyleSystemCommands === "function" ? initializeStyleSystemCommands : null,
    typeof initializeStyleSystemUi === "function" ? initializeStyleSystemUi : null
  ),
  runtimeFeature(
    "conditional-formatting",
    typeof initializeFormattingCommands === "function" ? initializeFormattingCommands : null,
    typeof initializeFormattingUi === "function" ? initializeFormattingUi : null
  )
]);

function runRuntimeFeaturePhase(phase){
  for (const feature of RUNTIME_FEATURES){
    const hook = feature[phase];
    if (hook) hook();
  }
}

function initializeRuntimeModel(){
  if (typeof ensureOrganization === "function") ensureOrganization();
  if (typeof ensureMetadata === "function") ensureMetadata();
  if (typeof ensureStyleSystem === "function") ensureStyleSystem();
  if (typeof ensureConditionalFormatting === "function") ensureConditionalFormatting();
  if (typeof ensureEditingSettings === "function") ensureEditingSettings({write:false});
  if (typeof pagesInitializeFromCurrent === "function") pagesInitializeFromCurrent();
  ensureFieldIds();
  if (typeof initializeHistory === "function") initializeHistory();
}

function initializeRuntimeCommands(){
  initializeCommands();
  runRuntimeFeaturePhase("initializeCommands");
  setupRibbon();
}

function initializeRuntimeUi(){
  runRuntimeFeaturePhase("initializeUi");
  if (typeof initializeHistoryUi === "function") initializeHistoryUi();
}

function synchronizeInitialUi(){
  render();
  syncHistoryButtons();
  updateDocLabel();
  syncAriaLabels();
  updateDialectControls();
  updateSnapControl();
  updateAutoSaveControl();

  const versionEl = document.getElementById("appVersion");
  if (versionEl){
    versionEl.textContent = APP_VERSION;
    versionEl.title = "Schematic " + APP_VERSION;
  }

  showCapabilityBanner();
  maybeShowRecovery();
  requestAnimationFrame(fitView);
  window.addEventListener("resize", () => {/* view persists; nothing needed */});
}

function startSchematic(){
  buildScaffold();
  seed();
  initializeRuntimeModel();
  initializeRuntimeCommands();
  initializeRuntimeUi();
  synchronizeInitialUi();
  window.__T = createSchematicDebugApi();
}
