"use strict";

/* The drag payload identifies a stencil, not a document object. Accept it only
   while this editor owns the native drag; text, files and other tabs are not
   insertion sources. Click and keyboard insertion remain ordinary commands. */
function initializeShapePlacementUi(){
  const type = "application/x-schematic-shape";
  const preset = "#ribbonPanelInsert button[data-shape-preview][data-command]";
  const sourceSelector = preset + ", #shapeLibrary button[data-library-item]";
  let active = null;
  const clear = () => {
    active = null;
    document.body.classList.remove("shape-placement-drag");
  };
  for (const button of document.querySelectorAll(preset)) button.draggable = true;
  document.addEventListener("dragstart", event => {
    clear();
    const button = event.target.closest?.(sourceSelector);
    const id = button?.dataset.libraryItem || button?.dataset.shapePreview;
    const transfer = event.dataTransfer;
    if (!transfer || !button?.draggable || button.disabled || !SHAPE_LIBRARY_ITEMS.some(item => item.id === id)) return;
    transfer.effectAllowed = "copy";
    transfer.setData(type, id);
    active = {id};
    const started = active;
    // Wait until the browser has taken its drag image before uncovering the
    // board beneath the picker. Cancelling exposes the unchanged picker.
    requestAnimationFrame(() => {
      if (active === started) document.body.classList.add("shape-placement-drag");
    });
  });
  board.addEventListener("dragover", event => {
    if (!active || !Array.from(event.dataTransfer?.types || []).includes(type)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  });
  board.addEventListener("drop", event => {
    if (!active || event.dataTransfer?.getData(type) !== active.id) return;
    event.preventDefault();
    const itemId = active.id;
    const point = clientToWorld(event.clientX, event.clientY);
    clear();
    closeShapeLibrary(false);
    executeCommand("insertLibraryItem", {itemId,point,source:"canvas-drop"});
  });
  document.addEventListener("dragend", clear);
  window.addEventListener("pagehide", clear);
}
