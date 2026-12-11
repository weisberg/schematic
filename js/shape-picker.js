"use strict";

/* One picker serves the ribbon, keyboard and canvas menu. Only a canvas
   invocation supplies a world point; viewport placement uses client units. */
const shapePicker = (() => {
  const groups = ["Shapes", "Content", "Containers"];
  let panel, search, filters, results, status;
  let invocation = null, filter = "All";

  function position(){
    if (!invocation) return;
    const viewport = window.visualViewport;
    const x = viewport?.offsetLeft || 0, y = viewport?.offsetTop || 0;
    const w = viewport?.width || window.innerWidth, h = viewport?.height || window.innerHeight;
    const gap = 8, width = Math.min(430, w - gap * 2);
    const {anchor} = invocation;
    const rect = anchor?.getBoundingClientRect?.();
    const atX = rect?.left ?? anchor?.x ?? x + gap;
    const ribbonBottom = anchor?.closest?.("#appHeader")?.getBoundingClientRect().bottom;
    const atY = rect?.bottom ?? anchor?.y ?? y + gap;
    // Prefer to leave the ribbon visible. At the bottom of the canvas or with
    // an onscreen keyboard, move the picker up so its controls stay usable.
    const preferredTop = ribbonBottom != null && y + h - ribbonBottom > 300 ? ribbonBottom : atY;
    const available = Math.max(0, h - 2 * gap);
    const below = y + h - gap - (preferredTop + 5);
    const above = (rect?.top ?? atY) - 5 - (y + gap);
    const opensAbove = below < 355 && above > below && above >= Math.min(355,available);
    const room = opensAbove ? Math.min(660, above) : Math.min(660, Math.max(Math.min(355, available), below));
    const top = opensAbove ? (rect?.top ?? atY) - 5 - room :
      Math.max(y + gap, Math.min(preferredTop + 5, y + h - gap - room));
    panel.style.left = Math.max(x + gap, Math.min(atX, x + w - width - gap)) + "px";
    panel.style.top = top + "px";
    panel.style.width = width + "px";
    panel.style.maxHeight = room + "px";
  }

  function normalize(text){
    return String(text).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  }
  function renderResults(){
    const query = normalize(search.value), words = query.split(" ").filter(Boolean);
    const matches = SHAPE_LIBRARY_ITEMS.filter(item => {
      if (filter !== "All" && item.group !== filter) return false;
      const haystack = normalize([item.label, item.id, item.keywords, item.group].join(" "));
      return words.every(word => haystack.includes(word));
    });
    // Native names outrank aliases: Enter on "Rectangle" should insert a
    // rectangle, even though the rounded process also matches that query.
    if (query){
      const rank = item => {
        const label = normalize(item.label);
        return label === query ? 0 : label.startsWith(query) ? 1 : label.includes(query) ? 2 : 3;
      };
      matches.sort((a,b) => rank(a) - rank(b));
    }
    for (const button of filters.children)
      button.setAttribute("aria-pressed", String(button.dataset.libraryGroup === filter));
    results.replaceChildren();
    let first = true;
    for (const group of new Set(matches.map(item => item.group))){
      const section = document.createElement("section");
      const heading = document.createElement("h3");
      heading.textContent = group;
      const grid = document.createElement("div");
      grid.className = "shape-library-grid";
      for (const item of matches.filter(item => item.group === group)){
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.libraryItem = item.id;
        button.draggable = true;
        button.title = "Add " + item.label + " · drag onto the canvas to place";
        button.tabIndex = first ? 0 : -1;
        first = false;
        const caption = document.createElement("span");
        caption.textContent = item.label;
        button.append(shapeLibraryIcon(item.id), caption);
        grid.appendChild(button);
      }
      section.append(heading, grid);
      results.appendChild(section);
    }
    if (!matches.length){
      const empty = document.createElement("div");
      empty.className = "shape-library-empty";
      const message = document.createElement("p");
      message.textContent = "No matching shapes";
      const reset = document.createElement("button");
      reset.type = "button";
      reset.textContent = "Show all shapes";
      reset.addEventListener("click", () => {
        filter = "All"; search.value = ""; renderResults(); search.focus();
      });
      empty.append(message, reset);
      results.appendChild(empty);
    }
    status.textContent = matches.length + (matches.length === 1 ? " item" : " items");
    results.scrollTop = 0;
  }

  function close(restoreFocus = true){
    if (!invocation) return;
    const {launcher} = invocation;
    invocation = null;
    panel.hidden = true;
    launcher?.setAttribute("aria-expanded", "false");
    if (restoreFocus) (launcher?.isConnected ? launcher : document.getElementById("board"))?.focus();
  }
  function insert(id){
    const point = invocation?.point;
    close(false); // addNode owns focus after insertion, including inline naming.
    executeCommand("insertLibraryItem", {itemId:id, point});
  }
  function setTileFocus(button){
    if (!button) return;
    results.querySelector('[data-library-item][tabindex="0"]')?.setAttribute("tabindex","-1");
    button.tabIndex = 0;
    button.focus({preventScroll:true});
    button.scrollIntoView?.({block:"nearest", inline:"nearest"});
  }
  function keydown(event){
    // This is an editor within the canvas app. Do not route typing, Space,
    // deletion or arrows to the canvas's document-level command handlers.
    event.stopPropagation();
    if (event.isComposing) return;
    if (event.key === "Escape"){ event.preventDefault(); close(); return; }
    const tiles = [...results.querySelectorAll("[data-library-item]")];
    const target = event.target;
    if (target === search && (event.key === "Enter" || event.key === "ArrowDown")){
      event.preventDefault();
      if (tiles.length) event.key === "Enter" ? insert(tiles[0].dataset.libraryItem) : setTileFocus(tiles[0]);
    } else if (target.dataset.libraryGroup){
      const buttons = [...filters.children], index = buttons.indexOf(target);
      const next = {ArrowLeft:index-1, ArrowRight:index+1, Home:0, End:buttons.length-1}[event.key];
      if (next != null){
        event.preventDefault();
        const button = buttons[(next + buttons.length) % buttons.length];
        button.focus(); button.click();
      } else if (event.key === "ArrowDown" || event.key === "ArrowUp"){
        event.preventDefault();
        event.key === "ArrowUp" ? search.focus() : setTileFocus(tiles[0]);
      }
    } else if (tiles.includes(target)){
      const index = tiles.indexOf(target);
      const next = {ArrowRight:index+1, ArrowLeft:index-1, Home:0, End:tiles.length-1}[event.key];
      if (next != null){
        event.preventDefault();
        setTileFocus(tiles[Math.max(0, Math.min(tiles.length-1,next))]);
      } else if (event.key === "ArrowUp" || event.key === "ArrowDown"){
        // Each group starts a fresh grid row, including after a short last row.
        const columns = Number(getComputedStyle(results).getPropertyValue("--shape-columns")) || 3;
        const rows = [];
        for (const grid of results.querySelectorAll(".shape-library-grid")){
          const items = [...grid.children];
          for (let i=0; i<items.length; i+=columns) rows.push(items.slice(i,i+columns));
        }
        const row = rows.findIndex(items => items.includes(target));
        const adjacent = rows[row + (event.key === "ArrowUp" ? -1 : 1)];
        event.preventDefault();
        if (adjacent) setTileFocus(adjacent[Math.min(rows[row].indexOf(target),adjacent.length-1)]);
        else if (event.key === "ArrowUp") search.focus();
      }
    }
    // This is a nonmodal popover. Leave the gallery at its Tab boundaries
    // without sending focus to the browser chrome (the panel is body-mounted).
    if (event.key === "Tab"){
      const stops = [...panel.querySelectorAll('button:not([tabindex="-1"]),input')];
      if ((!event.shiftKey && target === stops.at(-1)) || (event.shiftKey && target === stops[0])){
        event.preventDefault();
        close();
      }
    }
  }

  function initialize(){
    if (panel) return;
    panel = document.createElement("div");
    panel.id = "shapeLibrary";
    panel.hidden = true;
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-labelledby", "shapeLibraryTitle");
    panel.innerHTML = `
      <div class="shape-library-controls">
        <div class="shape-library-heading">
          <h2 id="shapeLibraryTitle" tabindex="-1">Add shape</h2>
          <button type="button" aria-label="Close shape library" class="shape-library-close">
            <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10m0-10L5 15"/></svg>
          </button>
        </div>
        <label class="shape-library-search">
          <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.4" cy="8.4" r="5.5"/><path d="m12.5 12.5 4.4 4.4"/></svg>
          <input type="search" id="shapeLibrarySearch" aria-label="Search shapes" placeholder="Search shapes…" autocomplete="off" aria-controls="shapeLibraryResults">
        </label>
        <div class="shape-library-filters" role="group" aria-label="Shape categories"></div>
      </div>
      <div id="shapeLibraryResults" class="shape-library-results"></div>
      <p class="shape-library-hint"></p>
      <span class="visually-hidden" role="status" aria-live="polite"></span>`;
    document.body.appendChild(panel);
    search = panel.querySelector("input");
    filters = panel.querySelector(".shape-library-filters");
    results = panel.querySelector(".shape-library-results");
    status = panel.querySelector("[role=status]");
    for (const group of ["All", ...groups]){
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.libraryGroup = group;
      button.textContent = group;
      button.addEventListener("click", () => { filter = group; renderResults(); });
      filters.appendChild(button);
    }
    panel.querySelector(".shape-library-close").addEventListener("click", () => close());
    search.addEventListener("input", renderResults);
    results.addEventListener("click", event => {
      const tile = event.target.closest("[data-library-item]");
      if (tile) insert(tile.dataset.libraryItem);
    });
    panel.addEventListener("keydown", keydown);
    document.addEventListener("pointerdown", event => {
      if (invocation && !panel.contains(event.target) && !invocation.launcher?.contains(event.target)) close(false);
    }, true);
    document.addEventListener("focusin", event => {
      if (invocation && !panel.contains(event.target) && event.target !== invocation.launcher) close(false);
    });
    window.addEventListener("resize", position);
    window.visualViewport?.addEventListener("resize", position);
    window.visualViewport?.addEventListener("scroll", position);
  }
  function open({anchor, point} = {}){
    initialize();
    const fallback = document.querySelector('[data-command="openShapeLibrary"]');
    anchor ??= fallback;
    const launcher = anchor?.isConnected && anchor.focus ? anchor : null;
    if (invocation){
      const toggle = launcher && invocation.launcher === launcher;
      close(!!toggle);
      if (toggle) return;
    }
    invocation = {launcher, anchor, point};
    launcher?.setAttribute("aria-expanded","true");
    filter = "All"; search.value = "";
    panel.querySelector(".shape-library-hint").textContent =
      point ? "Click to add here · Drag onto canvas" : "Click to add at center · Drag onto canvas";
    renderResults();
    panel.hidden = false;
    position();
    // Tapping Add shape should initially show the library, not the phone's
    // software keyboard over the available shapes.
    const first = window.matchMedia?.("(pointer: coarse)").matches ? panel.querySelector("h2") : search;
    first.focus({preventScroll:true});
  }
  return {initialize, open, close};
})();

function initializeShapePickerUi(){ shapePicker.initialize(); }
function openShapeLibrary(options){ shapePicker.open(options); }
function closeShapeLibrary(restoreFocus = true){ shapePicker.close(restoreFocus); }
