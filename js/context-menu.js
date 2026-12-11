"use strict";

/* ------------------------ Context menu ---------------------------- */
const ctxMenu = document.createElement("div");
ctxMenu.id = "ctxMenu";
ctxMenu.setAttribute("role", "menu");
document.body.appendChild(ctxMenu);
let ctxAnchor, ctxHover;

function hideCtx(){
  clearTimeout(ctxHover);
  ctxMenu.style.display = "none";
  ctxMenu.replaceChildren();
  ctxAnchor = null;
}
function ctxCurrentPanel(){
  return ctxMenu.querySelector(".ctx-current") || ctxMenu;
}
// Only two surfaces are ever needed: the fixed root and one adjacent detail
// pane. Deeper paths reuse that pane. On a phone the whole menu drills down.
function fitCtxMenu(){
  if (!ctxAnchor) return;
  const gap = 6, width = ctxMenu.offsetWidth, viewport = window.innerWidth;
  const clamp = (v,max) => Math.max(gap,Math.min(v,max-gap));
  const left = clamp(ctxAnchor.x + width + gap <= viewport ? ctxAnchor.x : ctxAnchor.x-width,viewport-width);
  const top = clamp(ctxAnchor.y,window.innerHeight-ctxMenu.offsetHeight);
  ctxMenu.style.left = left+"px";
  ctxMenu.style.top = top+"px";
  const right = left + width;
  const paneWidth = Math.min(302,viewport-2*gap);
  const opensLeft = right+paneWidth+gap > viewport && left >= paneWidth+gap;
  const stacked = !opensLeft && right+paneWidth+gap > viewport;
  ctxMenu.classList.toggle("ctx-stacked",stacked);
  const panel = ctxCurrentPanel();
  if (panel === ctxMenu) return;
  panel.style.width = (stacked ? width : paneWidth)+"px";
  const trigger = ctxMenu.querySelector(":scope > details[open] > summary");
  const baseY = stacked ? top : (trigger?.getBoundingClientRect().top ?? top)-5;
  panel.style.left = (stacked ? left : opensLeft ? left-paneWidth : right)+"px";
  panel.style.top = clamp(baseY,window.innerHeight-panel.offsetHeight)+"px";
}
function ctxPanelItems(panel){
  return [...panel.querySelectorAll("button:enabled,summary,select:enabled,input:enabled,textarea:enabled")].filter(item =>
    !item.closest("[hidden]") && item.closest(".ctxgroupbody,.ctxsubmenubody,#ctxMenu") === panel);
}
function ctxSyncPanel(){
  let panel = ctxMenu;
  for (const old of ctxMenu.querySelectorAll(".ctx-current")) old.classList.remove("ctx-current");
  while (true){
    const details = panel.querySelector(":scope > details[open]");
    if (!details) break;
    panel = details.lastElementChild;
  }
  if (panel !== ctxMenu) panel.classList.add("ctx-current");
  fitCtxMenu();
  return panel;
}
function ctxEnter(details, focus = true){
  clearTimeout(ctxHover);
  const parent = details.parentElement;
  for (const sibling of parent.querySelectorAll(":scope > details[open]")){
    if (sibling !== details) ctxCloseBranch(sibling);
  }
  // Re-entering an open top-level action returns to its own choices.
  for (const nested of details.lastElementChild.querySelectorAll(":scope > details[open]"))
    ctxCloseBranch(nested);
  details.open = true;
  details.firstElementChild.setAttribute("aria-expanded","true");
  const panel = ctxSyncPanel();
  if (focus){
    const first = ctxPanelItems(panel).find(item => !item.classList.contains("ctx-back"));
    (first || panel.firstElementChild).focus({preventScroll:true});
  }
}
function ctxCloseBranch(details){
  for (const branch of [details,...details.querySelectorAll("details[open]")]){
    branch.open = false;
    branch.firstElementChild.setAttribute("aria-expanded","false");
  }
}
function ctxBack(){
  clearTimeout(ctxHover);
  const panel = ctxCurrentPanel();
  if (panel === ctxMenu){
    hideCtx(); board.focus({preventScroll:true}); return;
  }
  const owner = panel.parentElement;
  ctxCloseBranch(owner);
  ctxSyncPanel();
  owner.firstElementChild.focus({preventScroll:true});
}
function showCtx(x, y, build){
  hideCtx();
  build(ctxMenu);
  ctxAnchor = {x, y};
  ctxMenu.style.display = "block";
  ctxMenu.scrollTop = 0;
  fitCtxMenu();
  const primary = ctxMenu.querySelector(":scope > .ctxitem:not(:disabled)") || ctxPanelItems(ctxMenu)[0];
  primary?.focus({preventScroll:true});
}
function contextIcon(kind){
  const svg = document.createElementNS(SVGNS, "svg");
  svg.setAttribute("viewBox", "0 0 20 20");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("ctxicon");
  const shape = document.createElementNS(SVGNS, kind === "edge" ? "path" : "rect");
  if (kind === "edge"){
    shape.setAttribute("d", "M3 4c7 0 7 12 14 12M3 4l3-2M3 4l2 3M17 16l-3-2M17 16l-2 2");
    shape.setAttribute("fill", "none");
  } else {
    shape.setAttribute("x", "3"); shape.setAttribute("y", "4");
    shape.setAttribute("width", "14"); shape.setAttribute("height", "12"); shape.setAttribute("rx", "3");
    shape.setAttribute("fill", "none");
  }
  shape.setAttribute("stroke", "currentColor");
  shape.setAttribute("stroke-width", "1.4");
  shape.setAttribute("stroke-linecap", "round");
  shape.setAttribute("stroke-linejoin", "round");
  svg.appendChild(shape);
  return svg;
}
const CTX_GLYPHS = {
  add:"M4 12h16M12 4v16",
  group:"M3 3h12v12H3zM9 9h12v12H9z",
  table:"M3 4h18v16H3zM3 9h18M3 14h18M10 9v11",
  todo:"M3 6l2 2 3-4m-5 9 2 2 3-4m3-5h10m-10 7h10M3 20h18",
  status:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM8 12l3 3 5-6",
  copy:"M8 8h11v12H8zM5 16H3V3h11v2",
  cut:"M9 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0M9 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0M8.5 8.5 20 20M8.5 15.5 20 4",
  duplicate:"M8 8h13v13H8zM5 16H3V3h12v2M11 14.5h7m-3.5-3.5v7",
  delete:"M3 6h18m-12 0V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7",
  edit:"m4 16 12-12 4 4L8 20l-5 1zM14 6l4 4",
  swap:"M3 7h18l-4-4m4 14H3l4 4",
  link:"M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2",
  tree:"M9 3h6v5H9zM3 16h6v5H3zM15 16h6v5h-6zM12 8v4M6 16v-4h12v4",
  map:"M10 10h4v4h-4zM3 3h5v4H3zM16 3h5v4h-5zM3 17h5v4H3zM16 17h5v4h-5zM8 7l2 3m4 0 2-3M8 17l2-3m4 0 2 3",
  create:"M4 4h7v7H4zM4 14h7v7H4zM14 4h7v7h-7zM14 17.5h7M17.5 14v7",
  fit:"M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6M8 9h8v6H8z",
  paste:"M8 5H5v16h14V5h-3M9 3h6v5H9zM9 12h6m-6 4h6",
  appearance:"M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 2-2c0-2-2-2-2-4s2-2 4-2h1a3 3 0 0 0 3-3c0-4-4-7-9-7ZM7 11h.5M10 7h.5M15 7h.5M7 15h.5",
  arrange:"M4 3v18M8 5h12v5H8zM8 14h8v5H8z",
  organization:"m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5",
  discover:"M16 10a6 6 0 1 1-12 0 6 6 0 1 1 12 0Zm-2 4 7 7",
  more:"M5 11a1 1 0 1 1 0 2 1 1 0 1 1 0-2Zm7 0a1 1 0 1 1 0 2 1 1 0 1 1 0-2Zm7 0a1 1 0 1 1 0 2 1 1 0 1 1 0-2Z",
  routing:"M3 4h5v5H3zM16 15h5v5h-5zM8 6.5h4v11h4",
  line:"M3 5h18M3 12h7m4 0h7M3 19h2m6 0h2m6 0h2",
  label:"M4 8V4h16v4m-8-4v16m-4 0h8",
  layout:"M3 4h18v16H3zM3 10h18M10 10v10",
  selection:"M3 7V3h4m4 0h3m4 0h3v4M3 11v3m0 3v4h4m4-10 9 4-4 1-1 4z",
  view:"M2 12Q12-3 22 12 12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0"
};
function ctxGlyph(name){
  const d = CTX_GLYPHS[name];
  if (!d) return null;
  const icon = el("svg",{viewBox:"0 0 24 24",class:"ctx-glyph","aria-hidden":"true",focusable:"false",
    fill:"none",stroke:"currentColor","stroke-width":1.7,"stroke-linecap":"round","stroke-linejoin":"round"});
  el("path",{d},icon);
  return icon;
}
function ctxHeader(parent, kind, title, subtitle){
  parent.dataset.context = kind;
  parent.setAttribute("aria-label", `${kind === "edge" ? "Edge" : kind === "canvas" ? "Canvas" : "Node"} actions: ${title}`);
  const header = document.createElement("div");
  header.className = "ctxhead";
  header.appendChild(kind === "canvas" ? ctxGlyph("layout") : contextIcon(kind));
  const copy = document.createElement("div");
  const type = document.createElement("small");
  type.textContent = subtitle || (kind === "edge" ? "Link" : kind === "canvas" ? "Canvas" : "Node");
  const name = document.createElement("strong");
  name.textContent = title;
  name.title = title;
  copy.append(type, name);
  header.appendChild(copy);
  parent.appendChild(header);
}
function ctxDisclosure(parent, key, label, build, opts = {}, className = "ctxgroup"){
  const details = document.createElement("details");
  details.className = className;
  details.setAttribute(className === "ctxsubmenu" ? "data-ctx-submenu" : "data-ctx-group", key);
  const summary = document.createElement("summary");
  summary.setAttribute("role","menuitem");
  summary.setAttribute("aria-haspopup","menu");
  summary.setAttribute("aria-expanded","false");
  const text = document.createElement("span");
  text.textContent = label;
  const icon = ctxGlyph(opts.icon || key.split(":").at(-1));
  if (icon) summary.append(icon);
  summary.append(text,disclosureChevron());
  const body = document.createElement("div");
  body.className = className === "ctxsubmenu" ? "ctxsubmenubody" : "ctxgroupbody";
  body.setAttribute("role","menu");
  body.setAttribute("aria-label",label);
  const back = document.createElement("button");
  back.className = "ctx-back";
  back.setAttribute("role","menuitem");
  back.setAttribute("aria-label","Back from "+label);
  back.append(disclosureChevron(),label);
  back.addEventListener("click",ctxBack);
  body.append(back);
  build(body);
  details.append(summary,body);
  summary.addEventListener("click",event => {
    event.preventDefault();
    ctxEnter(details);
  });
  // Native toggles also occur through accessibility APIs and programmatic
  // activation. Synchronize those without reopening an abandoned menu.
  details.addEventListener("toggle",() => {
    if (!ctxMenu.contains(details)) return;
    if (details.open && summary.getAttribute("aria-expanded") !== "true") ctxEnter(details,false);
    else if (!details.open && summary.getAttribute("aria-expanded") !== "false"){
      ctxCloseBranch(details);
      ctxSyncPanel();
    }
  });
  if (parent === ctxMenu){
    summary.addEventListener("pointerenter",event => {
      if (event.pointerType !== "mouse" || ctxMenu.classList.contains("ctx-stacked")) return;
      clearTimeout(ctxHover);
      ctxHover = setTimeout(() => {
        if (!ctxMenu.contains(details) || details.open || !summary.matches(":hover")) return;
        if (ctxCurrentPanel() !== ctxMenu && ctxCurrentPanel().contains(document.activeElement)) summary.focus({preventScroll:true});
        ctxEnter(details,false);
      },190);
    });
    summary.addEventListener("pointerleave",() => clearTimeout(ctxHover));
  }
  parent.appendChild(details);
  return details;
}
function ctxGroup(parent, key, label, build, opts = {}){
  return ctxDisclosure(parent, key, label, build, opts, "ctxgroup");
}
function ctxSubmenu(parent, key, label, build, opts = {}){
  return ctxDisclosure(parent, key, label, build, opts, "ctxsubmenu");
}
function ctxItem(parent, label, fn, opts = {}){
  const b = document.createElement("button");
  b.className = "ctxitem" + (opts.danger ? " danger" : "");
  b.setAttribute("role", "menuitem");
  if (opts.action) b.setAttribute("data-ctx-action", opts.action);
  if (opts.pressed != null) b.setAttribute("aria-pressed", String(!!opts.pressed));
  if (opts.disabled){
    b.disabled = true;
    b.setAttribute("aria-disabled", "true");
  }
  const s = document.createElement("span");
  s.textContent = label;
  const icon = ctxGlyph(opts.icon || opts.action);
  if (icon) b.appendChild(icon);
  b.appendChild(s);
  if (opts.kbd){
    const k = document.createElement("kbd");
    k.textContent = opts.kbd;
    b.appendChild(k);
  }
  b.addEventListener("click", () => { hideCtx(); fn(); });
  parent.appendChild(b);
  return b;
}
function ctxCommand(parent,id,opts = {}){
  const command = commandDefinition(id);
  const shortcut = commandShortcut(command);
  const kbd = shortcut ? editingDisplayShortcut(shortcut) : "";
  const label = opts.label || commandLabel(command);
  const quick = parent.classList.contains("ctxquick");
  const button = ctxItem(parent,label,() => executeCommand(id,{source:"context",point:opts.point}),
    {action:id,disabled:!commandIsEnabled(command),kbd:quick ? "" : kbd,...opts});
  button.title = button.disabled ? commandDisabledReason(command) :
    (opts.title || label) + (kbd ? " ("+kbd+")" : "");
  return button;
}
function ctxQuick(parent){
  const row = document.createElement("div");
  row.className = "ctxquick";
  row.setAttribute("role","group");
  row.setAttribute("aria-label","Quick actions");
  parent.append(row);
  return row;
}
function ctxRemove(parent,count){
  const label = count > 1 ? "Remove "+count : "Remove";
  const title = "Remove "+(count > 1 ? count+" selected items" : "this item")+" from this page only";
  ctxCommand(parent,"delete",{label,title,danger:true}).setAttribute("aria-label",title);
}
function ctxSep(parent){
  const d = document.createElement("div");
  d.className = "sep";
  parent.appendChild(d);
}
function ctxLabel(parent, txt){
  const d = document.createElement("div");
  d.className = "ctxlabel";
  d.textContent = txt;
  parent.appendChild(d);
}
function ctxSwatches(parent, colors, current, apply){
  parent.appendChild(swatches(colors, current, apply, {
    context:true,
    open:true,
    persist:false
  }));
}
function ctxColorOverride(parent, colors, explicit, fallback, apply, reset, opts = {}){
  parent.appendChild(colorOverrideControl(colors, explicit, fallback, apply, reset, {
    ...opts,
    context:true,
    open:true,
    persist:false
  }));
}
/* compact font-size stepper for the context menu */
function ctxSizeRow(parent, n, targets = [n]){
  const isC = n.type === "concept", isNote = n.type === "note", isText = n.type === "text", isStatus = n.type === "status";
  const cur = nodeTextSize(n);
  const wrap = document.createElement("div");
  wrap.className = "swrow";
  wrap.appendChild(sizeStepper(cur, isC ? 9 : isNote || isText || isStatus ? 10 : 8, isText || isStatus ? 72 : isC ? 48 : 28, isC || isNote || isText || isStatus ? 1 : 0.5,
    (v, commit) => {
      pushHistory(targets.length > 1 ? "fs:multi" : "fs:"+n.id);
      for (const t of targets)
        formattingSetManualValue(t,"fontSize",clampNodeTextSize(t,v));
      commit ? render() : drawOnly();
    }, {context:true}));
  parent.appendChild(wrap);
}
/* Standard concept symbols, kept compact enough to fit the right-click menu. */
function ctxShapeRow(parent, n, targets = [n]){
  if (isKpiCard(n) || (n.type !== "concept" && n.type !== "text")) return;
  const matching = targets.filter(t => t.type === n.type && !isKpiCard(t));
  if (!matching.length) return;
  const options = n.type === "text" ? TEXT_BOX_SHAPES : FLOWCHART_SHAPES;
  const current = n.type === "text" ? textBoxShape(n) : conceptShape(n);
  const row = document.createElement("div");
  row.className = "shaperow";
  for (const [shape, label] of options){
    const b = document.createElement("button");
    b.append(shapeLibraryIcon(shape === "none" ? "text" : shape),label);
    b.title = label;
    b.setAttribute("data-shape-option", shape);
    b.setAttribute("aria-pressed", String(current === shape));
    if (current === shape) b.className = "on";
    b.addEventListener("click", () => {
      hideCtx();
      pushHistory(matching.length > 1 ? "shape:multi" : "shape:" + n.id);
      for (const target of matching){
        if (target.type === "text") setTextBoxShape(target, shape);
        else setConceptShape(target, shape);
      }
      render();
    });
    row.appendChild(b);
  }
  parent.appendChild(row);
}

/* Toolbar dropdown commands share the context-menu mutation functions, but use
   a calmer desktop-menu hierarchy. Color and font-size controls intentionally
   remain in the inspector and right-click menus. */
function menuCommand(parent, label, fn, opts = {}){
  const button = document.createElement("button");
  button.type = "button";
  button.className = "menucommand" + (opts.danger ? " dangerbtn" : "");
  button.setAttribute("role", "menuitem");
  if (opts.action) button.setAttribute("data-menu-action", opts.action);
  if (opts.pressed != null) button.setAttribute("aria-pressed", String(!!opts.pressed));
  if (opts.disabled){
    button.disabled = true;
    button.setAttribute("aria-disabled", "true");
  }
  const text = document.createElement("span");
  text.textContent = label;
  button.appendChild(text);
  if (opts.hint){
    const hint = document.createElement("kbd");
    hint.textContent = opts.hint;
    button.appendChild(hint);
  }
  button.addEventListener("click", fn);
  parent.appendChild(button);
  return button;
}
function menuSeparator(parent){
  const separator = document.createElement("div");
  separator.className = "menusep";
  separator.setAttribute("role", "separator");
  parent.appendChild(separator);
}
function menuLabel(parent, label){
  const heading = document.createElement("div");
  heading.className = "menulabel";
  heading.textContent = label;
  parent.appendChild(heading);
}
function menuSubmenu(parent, key, label, build, opts = {}){
  const details = document.createElement("details");
  details.className = "menusubmenu";
  details.setAttribute("data-menu-submenu", key);
  if (opts.disabled) details.classList.add("disabled");
  const summary = document.createElement("summary");
  summary.setAttribute("role", "menuitem");
  summary.setAttribute("aria-haspopup", "true");
  summary.setAttribute("aria-expanded", "false");
  if (opts.disabled) summary.setAttribute("aria-disabled", "true");
  const text = document.createElement("span");
  text.textContent = label;
  summary.append(text, disclosureChevron());
  const body = document.createElement("div");
  body.className = "menusubbody";
  body.setAttribute("role", "group");
  build(body);
  details.append(summary, body);
  details.addEventListener("toggle", () => {
    if (opts.disabled && details.open){ details.open = false; return; }
    summary.setAttribute("aria-expanded", String(details.open));
    if (!details.open) return;
    for (const sibling of parent.children){
      if (sibling !== details && sibling.classList && sibling.classList.contains("menusubmenu")) sibling.open = false;
    }
  });
  parent.appendChild(details);
  return details;
}
function menuContextHeader(parent, kind, title, count = 1){
  const header = document.createElement("div");
  header.className = "menucontext";
  header.appendChild(contextIcon(kind));
  const copy = document.createElement("div");
  const type = document.createElement("small");
  type.textContent = kind === "edge" ? "Link selected" : count > 1 ? `${count} nodes selected` : "Node selected";
  const name = document.createElement("strong");
  name.textContent = title || "Untitled";
  copy.append(type, name);
  header.appendChild(copy);
  parent.appendChild(header);
}
function menuControl(parent, label, control){
  const wrap = document.createElement("div");
  wrap.className = "menucontrol";
  const title = document.createElement("label");
  title.textContent = label;
  wrap.append(title, control);
  parent.appendChild(wrap);
  return wrap;
}
function nodeKindLabel(n){
  if (!n) return "Node";
  if (isKpiCard(n)) return "KPI card";
  return n.type === "concept" ? "Concept" : n.type === "frame" ? "Frame"
    : n.type === "swimlane" ? "Swimlane" : n.type === "todo" ? "To-do list"
    : n.type === "note" ? "Rich note" : n.type === "text" ? "Plain text"
    : n.type === "status" ? "Status node" : "Table";
}
function buildNodeSelectionDropdown(panel, primary, targets){
  menuContextHeader(panel, "node", targets.length > 1 ? primary.title : `${nodeKindLabel(primary)} · ${primary.title || "Untitled"}`, targets.length);
  if (targets.length === 1 && hasTreeTools(primary))
    menuSubmenu(panel,"selection-tree",isMindMapNode(primary) ? "Mind map" : "Tree",body => treeMenuCommands(body,primary,menuCommand));

  menuSubmenu(panel, "selection-content", "Content", body => {
    menuCommand(body, targets.length > 1 ? `Edit primary: ${primary.title || "Untitled"}`
      : primary.type === "text" || primary.type === "status" ? "Edit text" : "Edit title",
      () => startInlineEditor("node", primary.id), {hint:"↵", action:"edit-primary"});
    if (primary.type === "note")
      menuCommand(body, "Edit note content", () => { setSelection("node", primary.id); render(); focusNoteInput(); },
        {action:"edit-note-content"});
    if (!isStructuralNode(primary))
      menuCommand(body, "Add linked concept", () => executeCommand("addChild"),
        {hint:"Tab", action:"add-linked"});
  });

  menuSubmenu(panel, "selection-discover", "Discover", body => {
    menuCommand(body, targets.length > 1 ? "Find references to primary" : "Find references",
      () => {
        setSelection("node", primary.id);
        render();
        executeCommand("searchReferences");
      }, {action:"search-references"});
    menuCommand(body, "Find connected objects", () => executeCommand("searchConnected"),
      {action:"search-connected"});
    if (typeof openEditingSelectionStudio === "function")
      menuCommand(body, "Select by…", () => executeCommand("selectionStudio"),
        {action:"selection-studio"});
    if (targets.length){
      menuCommand(body, "Add predecessors", () => executeCommand("selectPredecessors"),
        {action:"select-predecessors"});
      menuCommand(body, "Add successors", () => executeCommand("selectSuccessors"),
        {action:"select-successors"});
      menuCommand(body, "Select attached links", () => executeCommand("selectAttachedLinks"),
        {action:"select-attached-links"});
    }
  });
  if (typeof buildPagesNodeDropdown === "function")
    buildPagesNodeDropdown(panel,primary,targets);

  if (typeof editingCopyStyle === "function") menuSubmenu(panel, "selection-editing", "Edit appearance & geometry", body => {
    menuCommand(body, "Copy style", () => executeCommand("copyStyle"), {action:"copy-style"});
    menuCommand(body, "Paste style", () => executeCommand("pasteStyle"), {action:"paste-style"});
    menuCommand(body, "Format painter", () => executeCommand("formatPainter"), {action:"format-painter"});
    if (!isStructuralNode(primary)){
      menuSeparator(body);
      menuCommand(body, "Rotate left 90°", () => executeCommand("rotateLeft"), {action:"rotate-left"});
      menuCommand(body, "Rotate right 90°", () => executeCommand("rotateRight"), {action:"rotate-right"});
      menuCommand(body, "Exact rotation…", () => executeCommand("rotateExact"), {action:"rotate-exact"});
      menuCommand(body, "Flip horizontally", () => executeCommand("flipHorizontal"), {action:"flip-horizontal"});
      menuCommand(body, "Flip vertically", () => executeCommand("flipVertical"), {action:"flip-vertical"});
      menuCommand(body, primary.pinned === true ? "Unpin from layout" : "Pin for layout",
        () => executeCommand("togglePin"), {action:"toggle-pin"});
    }
    if (targets.length >= 2){
      menuSeparator(body);
      menuCommand(body, "Preview layout…", () => executeCommand("layoutPreview"), {action:"layout-preview"});
    }
    menuCommand(body, "Snap selection to grid", () => executeCommand("snapSelectionGrid"),
      {action:"snap-selection-grid"});
  });

  if (primary.type === "table") menuSubmenu(panel, "selection-table", "Table tools", body => {
    menuCommand(body, "Add related table (1:N)", () => addRelatedTable(primary.id), {action:"add-related-table"});
    menuCommand(body, primary.collapsed ? "Expand fields" : "Collapse fields", () => {
      pushHistory(); primary.collapsed = !primary.collapsed; render();
    }, {action:"toggle-table-collapse"});
    menuCommand(body, "Add field", () => {
      pushHistory();
      primary.fields.push({id:uid(), name:"field_" + (primary.fields.length + 1),
        type:"VARCHAR(255)", pk:false, fk:false, nullable:true});
      render();
    }, {action:"add-field"});
  });

  if (primary.type === "todo") menuSubmenu(panel, "selection-list", "List tools", body => {
    menuCommand(body, primary.collapsed ? "Expand items" : "Collapse items", () => {
      pushHistory(); primary.collapsed = !primary.collapsed; render();
    }, {action:"toggle-list-collapse"});
    menuCommand(body, "Add item", () => addTodoItem(primary), {action:"add-todo-item"});
  });

  if (primary.type === "frame") menuSubmenu(panel, "selection-frame", "Frame", body => {
    const frames = targets.filter(target => target.type === "frame");
    const next = primary.collapsed !== true;
    menuCommand(body, next ? "Collapse with contents" : "Expand with contents", () => {
      const changed = frames.filter(frame => (frame.collapsed === true) !== next);
      if (!changed.length) return;
      pushHistory();
      for (const frame of changed) setFrameCollapsed(frame, next, {history:false, select:false, render:false});
      render();
    }, {action:"toggle-frame-collapse"});
  });

  if (primary.type === "status") menuSubmenu(panel, "selection-status", "Status", body => {
    const statusTargets = targets.filter(target => target.type === "status");
    menuLabel(body, "Status label");
    for (const label of statusOptions()) menuCommand(body, label, () => {
      if (statusTargets.every(target => target.status === label)) return;
      pushHistory();
      for (const target of statusTargets) target.status = label;
      render();
    }, {pressed:primary.status === label, action:"status-" + label.toLowerCase().replace(/[^a-z0-9]+/g, "-")});
    menuSeparator(body);
    menuLabel(body, "Indicator side");
    for (const [side, label] of [["left","Left"],["right","Right"]]) menuCommand(body, label, () => {
      if (statusTargets.every(target => target.statusSide === side)) return;
      pushHistory();
      for (const target of statusTargets) target.statusSide = side;
      render();
    }, {pressed:primary.statusSide === side, action:"status-side-" + side});
  });

  if ((primary.type === "concept" && !isKpiCard(primary)) || primary.type === "text") menuSubmenu(panel, "selection-shape", "Shape", body => {
    const matching = targets.filter(target => target.type === primary.type && !isKpiCard(target));
    const options = primary.type === "text" ? TEXT_BOX_SHAPES : FLOWCHART_SHAPES;
    const current = primary.type === "text" ? textBoxShape(primary) : conceptShape(primary);
    for (const [shape, label] of options) menuCommand(body, label, () => {
      pushHistory(matching.length > 1 ? "shape:multi" : "shape:" + primary.id);
      for (const target of matching){
        if (target.type === "text") setTextBoxShape(target, shape); else setConceptShape(target, shape);
      }
      render();
    }, {pressed:current === shape, action:"shape-" + shape});
  });

  if (primary.type === "text" || primary.type === "status") menuSubmenu(panel, "selection-width", "Text box width", body => {
    const matching = targets.filter(target => target.type === primary.type);
    const minimum = primary.type === "status" ? 180 : 80;
    const fallback = primary.type === "status" ? STATUS_W_DEFAULT : TEXT_W_DEFAULT;
    const stepper = sizeStepper(primary.w || fallback, minimum, 720, 20, (value, commit) => {
      pushHistory(matching.length > 1 ? "menu-width:multi" : "menu-width:" + primary.id);
      for (const target of matching) target.w = value;
      drawOnly();
      if (commit) renderInspector();
    }, {ariaLabel:primary.type === "status" ? "Status node width" : "Maximum text width"});
    menuControl(body, "Width", stepper).setAttribute("data-menu-stay-open", "true");
  });

  if (primary.type === "swimlane") menuSubmenu(panel, "selection-orientation", "Orientation", body => {
    const lanes = targets.filter(target => target.type === "swimlane");
    for (const [orientation, label] of [["horizontal","Horizontal lane"],["vertical","Vertical lane"]])
      menuCommand(body, label, () => {
        const changed = lanes.filter(lane => swimlaneOrientation(lane) !== orientation);
        if (!changed.length) return;
        pushHistory(lanes.length > 1 ? "lane-orientation:multi" : "lane-orientation:" + primary.id);
        for (const lane of changed) setSwimlaneOrientation(lane, orientation);
        render();
      }, {pressed:swimlaneOrientation(primary) === orientation, action:"orientation-" + orientation});
  });
}
function buildEdgeSelectionDropdown(panel, edge){
  const from = nodeById(edge.from), to = nodeById(edge.to);
  menuContextHeader(panel, "edge", `${from ? from.title : "Unknown"} → ${to ? to.title : "Unknown"}`);
  const touchesLinkOnlyNode = linkOnlyNode(from) || linkOnlyNode(to);

  menuSubmenu(panel, "selection-relationship", "Relationship", body => {
    if (!touchesLinkOnlyNode){
      menuLabel(body, "Relation type");
      for (const [kind, label] of [["link","Link"],["1:1","1:1"],["1:N","1:N"],["N:M","N:M"]])
        menuCommand(body, label, () => {
          if (edge.kind === kind) return;
          pushHistory(); edge.kind = kind; render();
        }, {pressed:edge.kind === kind, action:"edge-kind-" + kind.replace(/[^a-z0-9]+/gi, "-")});
      menuSeparator(body);
    }
    menuControl(body, "Relationship label", edgeRelationshipSelect(edge));
  });

  menuSubmenu(panel, "selection-label", "Label", body => {
    menuCommand(body, "Edit label text", () => startInlineEditor("edge", edge.id), {hint:"↵", action:"edit-edge-label"});
  });

  menuSubmenu(panel, "selection-line", "Line", body => {
    menuLabel(body, "Arrowheads");
    for (const [key, label] of [["startArrow","Start arrow"],["endArrow","End arrow"]])
      menuCommand(body, label, () => {
        pushHistory(); setEdgeArrow(edge, key, !edge[key]); render();
      }, {pressed:edge[key] === true, action:key === "startArrow" ? "start-arrow" : "end-arrow"});
    menuSeparator(body);
    menuLabel(body, "Style");
    for (const [style, label] of [["solid","Solid"],["dash","Dashed"],["dot","Dotted"]])
      menuCommand(body, label, () => {
        if (edgeLineStyle(edge) === style) return;
        pushHistory(); formattingSetManualValue(edge,"lineStyle",style); render();
      }, {pressed:edgeLineStyle(edge) === style, action:"line-style-" + style});
    menuSeparator(body);
    const width = sizeStepper(edgeLineWidth(edge), 1, 8, .5, (value, commit) => {
      pushHistory("menu-edge-width:" + edge.id);
      formattingSetManualValue(edge,"lineWidth",value);
      drawOnly();
      if (commit) renderInspector();
    }, {ariaLabel:"Line width"});
    menuControl(body, "Line width", width).setAttribute("data-menu-stay-open", "true");
  });

  menuSubmenu(panel, "selection-routing", "Routing", body => {
    for (const [routing, label] of [["curve","Curved"],["ortho","Orthogonal"]]) menuCommand(body, label, () => {
      if ((edge.routing || "curve") === routing) return;
      pushHistory();
      if (routing === "ortho") edge.routing = "ortho";
      else {
        delete edge.routing;
        setOrthoCornerStyle(edge, "rounded");
      }
      render();
    }, {pressed:(edge.routing || "curve") === routing, action:"routing-" + routing});
    if (edge.routing === "ortho"){
      menuSeparator(body);
      menuLabel(body, "Corners");
      for (const [style, label] of [["rounded","Rounded"],["square","Square"]])
        menuCommand(body, label, () => {
          if (orthoCornerStyle(edge) === style) return;
          pushHistory();
          setOrthoCornerStyle(edge, style);
          render();
        }, {pressed:orthoCornerStyle(edge) === style, action:"ortho-corners-" + style});
      if (hasCustomOrthoBend(edge)){
        menuSeparator(body);
        menuCommand(body, "Reset all corners to automatic", () => resetOrthoBend(edge),
          {action:"reset-waypoint"});
      }
    }
  });
  if (typeof editingCopyStyle === "function") menuSubmenu(panel, "selection-edge-style-transfer", "Style transfer", body => {
    menuCommand(body, "Copy link style", () => executeCommand("copyStyle"), {action:"copy-style"});
    menuCommand(body, "Paste link style", () => executeCommand("pasteStyle"), {action:"paste-style"});
    menuCommand(body, "Format painter", () => executeCommand("formatPainter"), {action:"format-painter"});
  });

  menuSeparator(panel);
  menuCommand(panel, "Swap direction", () => {
    pushHistory(); swapEdgeDirection(edge); render();
  }, {action:"swap-edge"});
}
function setMenuDisabled(id, disabled){
  const control = document.getElementById(id);
  if (!control) return;
  control.disabled = !!disabled;
  control.setAttribute("aria-disabled", String(!!disabled));
}
function setMenuSubmenuDisabled(key, disabled){
  const submenu = document.querySelector(`#arrangeMenu [data-menu-submenu="${key}"]`);
  if (!submenu) return;
  submenu.classList.toggle("disabled", !!disabled);
  const summary = submenu.querySelector(":scope > summary");
  if (summary) summary.setAttribute("aria-disabled", String(!!disabled));
  if (disabled) submenu.open = false;
}
function updateDropdownMenus(){
  const nodeIds = selectionIds("node");
  const edgeIds = selectionIds("edge");
  const hasNodeSelection = nodeIds.length > 0;
  const hasSelection = hasNodeSelection || edgeIds.length > 0;
  const nodes = hasNodeSelection ? selectedNodes() : [];
  const primaryNode = nodes[0] || null;
  const primaryEdge = edgeIds.length ? edgeById(edgeIds[0]) : null;

  if (typeof updateCommandStates === "function") updateCommandStates();

  const selectionButton = document.getElementById("btnSelectionMenu");
  const selectionPanel = document.getElementById("selectionMenuPanel");
  if (!selectionButton || !selectionPanel) return;
  const selectionCount = nodes.length || edgeIds.length;
  const nodeKind = isKpiCard(primaryNode) ? "KPI card" : primaryNode && ({
    concept:"Concept", text:"Text", status:"Status", note:"Note", table:"Table",
    todo:"To-do", frame:"Frame", swimlane:"Swimlane"
  }[primaryNode.type] || "Node");
  const selectionKind = primaryEdge ? "Link" : selectionCount > 1 ? `${selectionCount} items` :
    nodeKind || "Selection";
  if (typeof setRibbonSelectionAvailable === "function")
    setRibbonSelectionAvailable(hasSelection, `Selection · ${selectionKind}`);
  selectionPanel.innerHTML = "";
  if (primaryNode) buildNodeSelectionDropdown(selectionPanel, primaryNode, nodes);
  else if (primaryEdge) buildEdgeSelectionDropdown(selectionPanel, primaryEdge);
  else {
    const empty = document.createElement("div");
    empty.className = "menuempty";
    empty.textContent = "Select a node or link to see its commands.";
    selectionPanel.appendChild(empty);
  }
}

function treeMenuCommands(panel, node, item){
  const ids = treeSurfaceCommands(node);
  if (isKpiCard(node)) ids.push("editKpiCard");
  for (const id of ids){
    const cmd = commandDefinition(id);
    item(panel,commandLabel(cmd),() => executeCommand(id),{action:id,disabled:!commandIsEnabled(cmd)});
  }
}
function ctxDiscover(menu,kind,node){
  ctxGroup(menu,kind+":discover","Find related",panel => {
    if (node) ctxItem(panel,selectionCount("node") > 1 ? "Find references to this node" : "Find references",() => {
      setSelection("node",node.id); render(); executeCommand("searchReferences");
    },{action:"search-references"});
    ctxCommand(panel,"searchConnected",{label:"Find connected objects",action:"search-connected"});
  });
}
function ctxLocked(menu,kind,node,targets){
  const hint = document.createElement("div");
  hint.className = "ctxhint";
  hint.textContent = targets.length > 1 ? "Selection includes locked items." :
    node.locked ? "Locked. Unlock in Organization to edit." : "Locked by a parent or layer. Check Object Explorer.";
  menu.append(hint);
  if (kind === "node") buildOrganizationNodeContext(menu,node,targets);
  else buildOrganizationEdgeContext(menu,node);
  ctxDiscover(menu,kind,kind === "node" ? node : null);
}
function ctxStyleTransfer(parent,kind){
  ctxGroup(parent,kind+":style-transfer","Style transfer",panel => {
    ctxCommand(panel,"copyStyle",{action:"copy-style"});
    ctxCommand(panel,"pasteStyle",{action:"paste-style"});
    ctxCommand(panel,"formatPainter",{action:"format-painter"});
    ctxCommand(panel,"formatPainterPersistent",{action:"format-painter-persistent"});
  });
}
function nodeMenu(n, x, y){
  const targets = isSelected("node", n.id) ? selectedNodes() : [n];
  const applyToTargets = (fn) => {
    for (const t of targets) fn(t);
  };
  showCtx(x, y, m => {
    const single = targets.length === 1;
    const type = isMindMapNode(n) ? "Mind-map topic" : hasTreeTools(n) && !isKpiCard(n) ? "Tree node" : nodeKindLabel(n);
    ctxHeader(m,"node",single ? n.title || "Untitled" : `${targets.length} nodes selected`,single ? type : "Selection");
    if (targets.some(organizationObjectLocked)) return ctxLocked(m,"node",n,targets);
    const quick = ctxQuick(m);
    for (const id of ["cut","copy","duplicate"]) ctxCommand(quick,id);
    ctxRemove(quick,targets.length);
    if (!single){
      ctxCommand(m,"groupSelection",{label:"Group selection",icon:"group"});
    } else {
      ctxItem(m, n.type === "text" || n.type === "status" ? "Edit text" : "Edit title",
        () => startInlineEditor("node",n.id),{action:"edit-title",icon:"edit"});
      if (n.type === "note") ctxItem(m,"Edit note content",() => {
        setSelection("node",n.id); render(); focusNoteInput();
      },{icon:"label"});
      if (hasTreeTools(n)){
        const map = isMindMapNode(n);
        ctxCommand(m,map ? "addMindMapChild" : "addTreeChild",{icon:"link",kbd:"Tab"});
        ctxGroup(m,"node:tree",map ? "Mind map" : "Tree",body => {
          for (const id of treeSurfaceCommands(n)){
            if (id !== "addMindMapChild" && id !== "addTreeChild") ctxCommand(body,id);
          }
          if (isKpiCard(n)) ctxCommand(body,"editKpiCard");
          if (!map) ctxCommand(body,"showTreeLevels");
        },{icon:map ? "map" : "tree"});
      } else if (!isStructuralNode(n)){
        ctxCommand(m,"addChild",{action:"add-linked",label:"Add linked concept",icon:"link"});
      }
      if (n.type === "table") ctxGroup(m, "node:content:table", "Table tools", sub => {
        ctxItem(sub, "Add related table (1:N)", () => addRelatedTable(n.id));
        ctxItem(sub, n.collapsed ? "Expand fields" : "Collapse fields", () => {
          pushHistory();
          n.collapsed = !n.collapsed;
          render();
        });
        ctxItem(sub, "Add field", () => {
          pushHistory();
          n.fields.push({id: uid(), name:"field_" + (n.fields.length+1),
                         type:"VARCHAR(255)", pk:false, fk:false, nullable:true});
          render();
        });
      });
      if (n.type === "todo") ctxGroup(m, "node:content:todo", "List tools", sub => {
        ctxItem(sub, n.collapsed ? "Expand items" : "Collapse items", () => {
          pushHistory();
          n.collapsed = !n.collapsed;
          render();
        });
        ctxItem(sub, "Add item", () => addTodoItem(n));
      });
    }
    if (n.type === "frame"){
      const frames = targets.filter(target => target.type === "frame");
      const next = n.collapsed !== true;
      ctxItem(m, next ? "Collapse with contents" : "Expand with contents", () => {
        const changed = frames.filter(frame => (frame.collapsed === true) !== next);
        if (!changed.length) return;
        pushHistory();
        for (const frame of changed) setFrameCollapsed(frame, next, {history:false, select:false, render:false});
        render();
      }, {action:"toggle-frame-collapse",icon:"layout"});
    }
    if (n.type === "status") ctxGroup(m, "node:content:status", "Change status", sub => {
      const statusTargets = targets.filter(target => target.type === "status");
      ctxLabel(sub, "Status label");
      for (const label of statusOptions()){
        ctxItem(sub, (n.status === label ? "✓ " : "") + label, () => {
          if (statusTargets.every(target => target.status === label)) return;
          pushHistory();
          for (const target of statusTargets) target.status = label;
          render();
        }, {action:"status-" + label.toLowerCase().replace(/[^a-z0-9]+/g, "-")});
      }
      ctxSep(sub);
      ctxLabel(sub, "Indicator side");
      for (const [side, label] of [["left","Left"],["right","Right"]]){
        ctxItem(sub, (n.statusSide === side ? "✓ " : "") + label, () => {
          if (statusTargets.every(target => target.statusSide === side)) return;
          pushHistory();
          for (const target of statusTargets) target.statusSide = side;
          render();
        }, {action:"status-side-" + side});
      }
    });
    ctxSep(m);
    ctxGroup(m, "node:appearance", "Appearance", panel => {
      const palette = [...new Set([...conceptColors(), ...tableColors()])];
      const fillLabel = n.type === "swimlane" ? "Body background" : n.type === "text" ? "Shape background"
        : n.type === "status" ? "Background"
        : n.type === "concept" ? "Fill color" : n.type === "frame" ? "Frame color"
        : n.type === "todo" ? "List color" : n.type === "note" ? "Note color" : "Header color";
      ctxSubmenu(panel, "node:appearance:fill", fillLabel, sub => {
        ctxSwatches(sub, n.type === "swimlane" ? palette
          : (n.type === "concept" || n.type === "text" || n.type === "status" || n.type === "todo" || n.type === "note")
            ? conceptColors() : tableColors(), n.color,
          (c, commit) => {
            pushHistory(targets.length > 1 ? "color:multi" : "color:"+n.id);
            applyToTargets(t => { formattingSetManualValue(t,"fill",c); });
            commit ? render() : drawOnly();
          });
      });
      if (n.type === "swimlane"){
        ctxSubmenu(panel, "node:appearance:lane-title", "Title background", sub => {
          ctxSwatches(sub, palette, n.titleColor || SWIMLANE_DEFAULT.titleColor,
            (c, commit) => {
              pushHistory(targets.length > 1 ? "lane-title:multi" : "lane-title:"+n.id);
              applyToTargets(t => {
                if (t.type === "swimlane") formattingSetManualValue(t,"titleBandColor",c);
              });
              commit ? render() : drawOnly();
            });
        });
      }
      if ((n.type === "concept" && !isKpiCard(n)) || n.type === "text"){
        ctxSubmenu(panel, "node:appearance:shape", "Shape", sub => ctxShapeRow(sub, n, targets));
      }
      if (!isStructuralNode(n)){
        ctxSubmenu(panel, "node:appearance:text", "Text", sub => {
          if (n.type === "text" || n.type === "status"){
            ctxLabel(sub, n.type === "status" ? "Width" : "Maximum width");
            const widthRow = document.createElement("div");
            widthRow.className = "swrow";
            widthRow.appendChild(sizeStepper(n.w || (n.type === "status" ? STATUS_W_DEFAULT : TEXT_W_DEFAULT),
              n.type === "status" ? 180 : 80, 720, 20,
              (v, commit) => {
                pushHistory(targets.length > 1 ? "size:multi" : "size:"+n.id);
                applyToTargets(t => { if (t.type === n.type) t.w = v; });
                commit ? render() : drawOnly();
              }, {context:true,ariaLabel:n.type === "status" ? "Status node width" : "Maximum width"}));
            sub.appendChild(widthRow);
          }
          ctxLabel(sub, "Text size");
          ctxSizeRow(sub, n, targets);
          ctxLabel(sub, "Text color");
          ctxSwatches(sub, fontColors(), n.fontColor || "#16232F",
            (c, commit) => {
              pushHistory(targets.length > 1 ? "fc:multi" : "fc:"+n.id);
              applyToTargets(t => { formattingSetManualValue(t,"textColor",c); });
              commit ? render() : drawOnly();
            });
        });
      }
      if (n.type === "swimlane") ctxSubmenu(panel, "node:appearance:orientation", "Orientation", sub => {
        for (const [orientation, label] of [["horizontal","Horizontal lane"],["vertical","Vertical lane"]]){
          ctxItem(sub, (swimlaneOrientation(n) === orientation ? "✓ " : "") + label, () => {
            const lanes = targets.filter(t => t.type === "swimlane" && swimlaneOrientation(t) !== orientation);
            if (!lanes.length) return;
            pushHistory(targets.length > 1 ? "lane-orientation:multi" : "lane-orientation:"+n.id);
            for (const lane of lanes) setSwimlaneOrientation(lane, orientation);
            render();
          });
        }
      });
    });
    ctxGroup(m, "node:arrange", single ? "Arrange & size" : "Align, distribute & size", panel => {
      ctxSubmenu(panel, "node:arrange:size", "Size", sub => {
        ctxItem(sub, "Reset size", resetSelectionSizes,
          {action:"reset-size", disabled:!targets.some(hasForcedNodeSize)});
        if (targets.length >= 2){
          ctxSep(sub);
          ctxLabel(sub, "Match selected widths");
          ctxItem(sub, "Scale to smallest", () => matchSelectionWidths("smallest"),
            {action:"width-smallest"});
          ctxItem(sub, "Scale to largest", () => matchSelectionWidths("largest"),
            {action:"width-largest"});
          ctxItem(sub, "Scale to average", () => matchSelectionWidths("average"),
            {action:"width-average"});
          if (typeof matchSelectionHeights === "function"){
            ctxSep(sub);
            ctxLabel(sub, "Match selected heights");
            ctxItem(sub, "Smallest height", () => matchSelectionHeights("smallest"),
              {action:"height-smallest"});
            ctxItem(sub, "Largest height", () => matchSelectionHeights("largest"),
              {action:"height-largest"});
            ctxItem(sub, "Average height", () => matchSelectionHeights("average"),
              {action:"height-average"});
            ctxSep(sub);
            ctxLabel(sub, "Match complete size");
            ctxItem(sub, "Smallest full size", () => matchSelectionSizes("smallest"),
              {action:"size-smallest"});
            ctxItem(sub, "Largest full size", () => matchSelectionSizes("largest"),
              {action:"size-largest"});
            ctxItem(sub, "Average full size", () => matchSelectionSizes("average"),
              {action:"size-average"});
          }
        }
        if (typeof resetNodeHeight === "function"){
          ctxSep(sub);
          ctxItem(sub, "Reset width", () => resetSelectionSizes("width"),
            {action:"reset-width", disabled:!targets.some(target => manualNodeWidth(target) != null)});
          ctxItem(sub, "Reset height", () => resetSelectionSizes("height"),
            {action:"reset-height", disabled:!targets.some(target => manualNodeHeight(target) != null)});
        }
      });
      if (targets.length >= 2){
        ctxSubmenu(panel, "node:arrange:align", "Align", sub => {
          ctxItem(sub, "Align left", () => alignSelection("left"));
          ctxItem(sub, "Align right", () => alignSelection("right"));
          ctxItem(sub, "Align top", () => alignSelection("top"));
          ctxItem(sub, "Align bottom", () => alignSelection("bottom"));
          ctxItem(sub, "Center horizontally", () => alignSelection("centerX"));
          ctxItem(sub, "Center vertically", () => alignSelection("centerY"));
        });
        if (targets.length > 2) ctxSubmenu(panel, "node:arrange:distribute", "Distribute", sub => {
          ctxItem(sub, "Distribute horizontally", () => alignSelection("distributeX"));
          ctxItem(sub, "Distribute vertically", () => alignSelection("distributeY"));
        });
      }
      ctxSubmenu(panel, "node:arrange:layer", "Layer order", sub => {
        ctxItem(sub, "Bring to front", () => reorderNodes(targets, true));
        ctxItem(sub, "Send to back",   () => reorderNodes(targets, false));
      });
      if (typeof editingRotateSelection === "function" && !isStructuralNode(n))
        ctxSubmenu(panel, "node:arrange:transform", "Transform", sub => {
          ctxItem(sub, "Rotate left 90°", () => executeCommand("rotateLeft"), {action:"rotate-left"});
          ctxItem(sub, "Rotate right 90°", () => executeCommand("rotateRight"), {action:"rotate-right"});
          ctxItem(sub, "Exact rotation…", () => executeCommand("rotateExact"), {action:"rotate-exact"});
          ctxItem(sub, "Flip horizontally", () => executeCommand("flipHorizontal"), {action:"flip-horizontal"});
          ctxItem(sub, "Flip vertically", () => executeCommand("flipVertical"), {action:"flip-vertical"});
          ctxItem(sub, n.pinned === true ? "Unpin from layout" : "Pin for layout",
            () => executeCommand("togglePin"), {action:"toggle-pin"});
          if (targets.length >= 2)
            ctxItem(sub, "Preview layout…", () => executeCommand("layoutPreview"), {action:"layout-preview"});
        });
      if (typeof editingSnapSelectionToGrid === "function")
        ctxItem(panel, "Snap selection to grid", () => executeCommand("snapSelectionGrid"),
          {action:"snap-selection-grid"});
    });
    buildOrganizationNodeContext(m,n,targets);
    ctxDiscover(m,"node",n);
    ctxSep(m);
    ctxGroup(m,"node:more","More tools",panel => {
      ctxStyleTransfer(panel,"node");
      buildStyleNodeContext(panel,n,targets);
      buildFormattingNodeContext(panel,n,targets);
      buildRoutingNodeContext(panel,n,targets);
      buildMetadataNodeContext(panel,n,targets);
      buildPagesNodeContext(panel,n,targets);
    });
  });
}
function edgeMenu(e, x, y){
  const a = nodeById(e.from), b = nodeById(e.to);
  const touchesLinkOnlyNode = linkOnlyNode(a) || linkOnlyNode(b);
  showCtx(x, y, m => {
    const targets = isSelected("edge",e.id) ? selectionIds("edge").map(edgeById).filter(Boolean) : [e];
    const title = `${a.title || "Untitled"} → ${b.title || "Untitled"}`;
    ctxHeader(m,"edge",title,targets.length > 1 ? `${targets.length} links selected · editing this link` :
      e.treeBranch ? "Branch link" : "Link");
    if (targets.some(organizationObjectLocked)) return ctxLocked(m,"edge",e,targets);
    const quick = ctxQuick(m);
    ctxItem(quick,"Edit label",() => startInlineEditor("edge",e.id),{action:"edit-label",icon:"edit"});
    if (!e.treeBranch) ctxItem(quick,"Swap direction",() => routingSwapEndpoints(e),{action:"swap-direction",icon:"swap"});
    ctxRemove(quick,targets.length);
    ctxGroup(m, "edge:relationship", "Relationship", panel => {
      if (!touchesLinkOnlyNode && !e.treeBranch){
        ctxLabel(panel, "Relation type");
        const row = document.createElement("div");
        row.className = "kindrow";
        for (const k of ["link","1:1","1:N","N:M"]){
          const btn = document.createElement("button");
          btn.textContent = k;
          if (e.kind === k) btn.className = "on";
          btn.addEventListener("click", () => { hideCtx(); pushHistory(); e.kind = k; render(); });
          row.appendChild(btn);
        }
        panel.appendChild(row);
      }
      ctxLabel(panel, "Relationship preset");
      const relationshipRow = document.createElement("div");
      relationshipRow.className = "swrow";
      relationshipRow.appendChild(edgeRelationshipSelect(e, {
        close:hideCtx,
        onCustom:() => startInlineEditor("edge", e.id)
      }));
      panel.appendChild(relationshipRow);
    },{icon:"link"});
    ctxGroup(m, "edge:label", "Label colors", panel => {
      ctxSubmenu(panel, "edge:label:text-color", "Text color", sub => {
        ctxColorOverride(sub, fontColors(), e.labelTextColor, edgeLineColor(e),
          (c, commit) => {
            pushHistory("edge-label-text:"+e.id);
            formattingSetManualValue(e,"labelTextColor",c);
            commit ? render() : drawOnly();
          }, () => {
            pushHistory();
            delete e.labelTextColor;
            formattingClearManualOverride(e,"labelTextColor");
            render();
          }, {inheritLabel:"link color", action:"inherit-label-text", key:"label-text"});
      });
      ctxSubmenu(panel, "edge:label:background", "Background color", sub => {
        ctxColorOverride(sub, conceptColors(), e.labelBackgroundColor, themeColors().labelBg,
          (c, commit) => {
            pushHistory("edge-label-background:"+e.id);
            formattingSetManualValue(e,"labelBackgroundColor",c);
            commit ? render() : drawOnly();
          }, () => {
            pushHistory();
            delete e.labelBackgroundColor;
            formattingClearManualOverride(e,"labelBackgroundColor");
            render();
          }, {inheritLabel:"canvas background", action:"inherit-label-background", key:"label-background"});
      });
    });
    ctxGroup(m, "edge:line", "Line & arrows", panel => {
      ctxSubmenu(panel, "edge:line:arrows", "Arrowheads", sub => {
        const arrowRow = document.createElement("div");
        arrowRow.className = "kindrow";
        for (const [key, label] of [["startArrow","Start"],["endArrow","End"]]){
          const btn = document.createElement("button");
          btn.textContent = label;
          btn.setAttribute("data-edge-arrow-toggle", key === "startArrow" ? "start" : "end");
          if (e[key]) btn.className = "on";
          btn.addEventListener("click", () => {
            hideCtx();
            pushHistory();
            setEdgeArrow(e, key, !e[key]);
            render();
          });
          arrowRow.appendChild(btn);
        }
        sub.appendChild(arrowRow);
      });
      ctxSubmenu(panel, "edge:line:style", "Style and width", sub => {
        ctxLabel(sub, "Style");
        const styleRow = document.createElement("div");
        styleRow.className = "swrow";
        styleRow.appendChild(edgeStyleSelect(e, null, {close:hideCtx}));
        sub.appendChild(styleRow);
        ctxLabel(sub, "Width");
        const widthRow = document.createElement("div");
        widthRow.className = "swrow";
        widthRow.appendChild(sizeStepper(edgeLineWidth(e), 1, 8, .5,
          (v, commit) => {
            pushHistory("edge-width:"+e.id);
            formattingSetManualValue(e,"lineWidth",v);
            if (commit){ hideCtx(); render(); } else drawOnly();
          }, {context:true,ariaLabel:"Line width"}));
        sub.appendChild(widthRow);
      });
      ctxSubmenu(panel, "edge:line:color", "Color", sub => {
        ctxSwatches(sub, tableColors(), edgeLineColor(e),
          (c, commit) => {
            pushHistory("edge-color:"+e.id);
            formattingSetManualValue(e,"lineColor",c);
            commit ? render() : drawOnly();
          });
      });
    });
    ctxGroup(m, "edge:routing", "Routing", panel => {
      const routeRow = document.createElement("div");
      routeRow.className = "kindrow";
      for (const k of ["curve","ortho"]){
        const button = document.createElement("button");
        button.textContent = k === "curve" ? "Curve" : "Ortho";
        if ((e.routing || "curve") === k) button.className = "on";
        button.addEventListener("click", () => {
          hideCtx();
          pushHistory();
          if (k === "ortho") e.routing = "ortho";
          else {
            delete e.routing;
            setOrthoCornerStyle(e, "rounded");
          }
          render();
        });
        routeRow.appendChild(button);
      }
      panel.appendChild(routeRow);
      if (e.routing === "ortho"){
        ctxLabel(panel, "Corners");
        const cornerRow = document.createElement("div");
        cornerRow.className = "kindrow";
        for (const [value, label] of [["rounded","Rounded"],["square","Square"]]){
          const button = document.createElement("button");
          button.textContent = label;
          if (orthoCornerStyle(e) === value) button.className = "on";
          button.addEventListener("click", () => {
            hideCtx();
            if (orthoCornerStyle(e) === value) return;
            pushHistory();
            setOrthoCornerStyle(e, value);
            render();
          });
          cornerRow.appendChild(button);
        }
        panel.appendChild(cornerRow);
        ctxLabel(panel, "Corner handles");
        const note = document.createElement("div");
        note.className = "ctxhint";
        note.textContent = "Drag any square corner handle; end handles stay orthogonal.";
        panel.appendChild(note);
        if (hasCustomOrthoBend(e))
          ctxItem(panel, "Reset all to automatic", () => resetOrthoBend(e));
      }
    });
    ctxSep(m);
    buildOrganizationEdgeContext(m,e);
    ctxDiscover(m,"edge");
    ctxGroup(m,"edge:more","More tools",panel => {
      buildRoutingEdgeContext(panel,e);
      ctxStyleTransfer(panel,"edge");
      buildStyleEdgeContext(panel,e);
      buildFormattingEdgeContext(panel,e);
      buildMetadataEdgeContext(panel,e);
      buildPagesEdgeContext(panel,e);
    });
  });
}
function canvasMenu(w, x, y){
  showCtx(x, y, m => {
    ctxHeader(m,"canvas",pagesActivePage()?.name || "Current page");
    const opener = ctxItem(m, "Add shape…", () =>
      executeCommand("openShapeLibrary", {point:w, anchor:{x,y}, source:"canvas-context"}),
      {action:"add-shape",icon:"add",kbd:commandShortcut(commandDefinition("openShapeLibrary"))});
    opener.classList.add("ctx-add-shape");
    opener.setAttribute("aria-haspopup", "dialog");
    opener.setAttribute("aria-controls", "shapeLibrary");
    ctxGroup(m, "canvas:create", "Quick add", panel => {
      for (const itemId of ["process","decision","text","note","status","table"]){
        const item = SHAPE_LIBRARY_ITEMS.find(entry => entry.id === itemId);
        const button = ctxItem(panel, item.label, () => executeCommand("insertLibraryItem", {itemId, point:w, source:"canvas-context"}),
          {action:"add-" + (itemId === "process" ? "concept" : itemId)});
        button.prepend(shapeLibraryIcon(itemId));
      }
    },{icon:"create"});
    ctxCommand(m,"newTreeOutline",{icon:"tree",point:w}).setAttribute("aria-haspopup","dialog");
    ctxCommand(m,"addMindMapRoot",{icon:"map",point:w});
    if (commandHasClipboard()) ctxCommand(m,"paste",{label:"Paste here",action:"paste-here",icon:"paste",point:w,kbd:""});
    ctxSep(m);
    ctxCommand(m,"fit");
    ctxGroup(m, "canvas:layout", "Layout", panel => {
      ctxItem(panel, "Tree layout", () => executeCommand("layoutTree"), {action:"layout-tree"});
      ctxItem(panel, "Schema layout", () => executeCommand("layoutSchema"), {action:"layout-schema"});
      ctxItem(panel, "Clean up to grid", () => executeCommand("cleanupGrid"), {action:"cleanup-grid"});
      ctxItem(panel, "Snap to grid", () => executeCommand("toggleSnap"),
        {action:"toggle-snap", pressed:snapToGrid});
      if (typeof openEditingLayoutPreview === "function")
        ctxItem(panel, "Preview layout…", () => executeCommand("layoutPreview"),
          {action:"layout-preview", disabled:selectedNodes().length < 2});
      if (typeof openEditingGuideManager === "function"){
        ctxItem(panel, "Grid, rulers & guides…", () => executeCommand("guideManager"),
          {action:"guide-manager"});
        ctxItem(panel, "Show rulers", () => executeCommand("toggleRulers"),
          {action:"toggle-rulers", pressed:editingRulersVisible()});
        ctxItem(panel, "Clear manual guides", () => executeCommand("clearGuides"),
          {action:"clear-guides", disabled:editingGuides(true).length === 0});
      }
    });
    if (typeof openEditingSelectionStudio === "function") ctxGroup(m, "canvas:selection", "Selection", panel => {
      ctxItem(panel, "Select by…", () => executeCommand("selectionStudio"), {action:"selection-studio"});
      ctxItem(panel, "Invert visible selection", () => executeCommand("invertSelection"),
        {action:"invert-selection"});
      ctxSubmenu(panel, "canvas:selection:gesture", "Drag selection mode", sub => {
        for (const [mode,label] of [["contain","Full containment"],["intersect","Intersecting objects"],["lasso","Freeform lasso"]])
          ctxItem(sub, label, () => setEditingSelectionMode(mode),
            {action:"selection-mode-"+mode, pressed:editingSelectionMode === mode});
      });
    });
    ctxGroup(m, "canvas:view", "View", panel => {
      ctxCommand(panel,"search",{label:"Search diagram"});
      ctxSubmenu(panel, "canvas:view:discover", "Discover", sub => {
        ctxItem(sub, "Find hidden or collapsed", () => executeCommand("searchHidden"), {action:"search-hidden"});
        ctxItem(sub, "Find duplicate names", () => executeCommand("searchDuplicates"), {action:"search-duplicates"});
        ctxItem(sub, "Find off-canvas objects", openOffCanvasSearch, {action:"search-offcanvas"});
      });
      ctxSep(panel);
      ctxItem(panel, "Actual size (100%)", () => executeCommand("actualSize"), {action:"zoom-actual"});
      ctxSep(panel);
      ctxItem(panel, "Zoom in", () => executeCommand("zoomIn"), {action:"zoom-in"});
      ctxItem(panel, "Zoom out", () => executeCommand("zoomOut"), {action:"zoom-out"});
    });
    ctxSep(m);
    ctxGroup(m,"canvas:more","More tools",panel => {
      buildOrganizationCanvasContext(panel);
      buildPagesCanvasContext(panel);
      buildStyleCanvasContext(panel);
      buildFormattingCanvasContext(panel);
      buildRoutingCanvasContext(panel);
      buildMetadataCanvasContext(panel);
    });
  });
}

ctxMenu.addEventListener("keydown", event => {
  // Keep diagram shortcuts out of all menus, including native form controls.
  event.stopPropagation();
  clearTimeout(ctxHover);
  if (event.defaultPrevented || event.isComposing) return;
  const target = event.target, key = event.key;
  if (key === "Escape"){
    event.preventDefault(); ctxBack(); return;
  }
  const panel = target.closest(".ctxgroupbody,.ctxsubmenubody,#ctxMenu");
  const native = target.matches("input,select,textarea,[contenteditable]");
  if (native && key !== "Tab") return;
  if (key === "ArrowRight" && target.tagName === "SUMMARY"){
    event.preventDefault(); ctxEnter(target.parentElement); return;
  }
  if (key === "ArrowLeft" && ctxCurrentPanel() !== ctxMenu){
    event.preventDefault(); ctxBack(); return;
  }
  if (!["ArrowDown","ArrowUp","Home","End","Tab"].includes(key)){
    if (key === "Delete" || key === "Backspace" || ((event.ctrlKey || event.metaKey) && key.toLowerCase() === "d"))
      event.preventDefault();
    return;
  }
  const items = ctxPanelItems(panel);
  const index = items.indexOf(target);
  if (index < 0) return;
  const step = key === "ArrowUp" || (key === "Tab" && event.shiftKey) ? -1 : 1;
  if (key === "Tab" && !items[index+step]){
    hideCtx(); board.focus({preventScroll:true}); return;
  }
  event.preventDefault();
  if (panel === ctxMenu && ctxCurrentPanel() !== ctxMenu) ctxBack();
  const next = key === "Home" ? 0 : key === "End" ? items.length-1 : (index+step+items.length)%items.length;
  items[next].focus();
});

// A mouse selection normally leaves focus on the body; keyboard users may
// have focused the SVG instead. Do not intercept other controls' native menus.
window.addEventListener("keydown",ev => {
  if (ev.defaultPrevented || (ev.target !== board && ev.target !== document.body) ||
      !(ev.key === "ContextMenu" || (ev.shiftKey && ev.key === "F10"))) return;
  ev.preventDefault();
  const node = firstSelectedNode(), edge = edgeById(firstSelectionId("edge"));
  const hit = node || edge;
  const element = hit && [...board.querySelectorAll(node ? "[data-node]" : "[data-edge]")]
    .find(item => (node ? item.dataset.node : item.dataset.edge) === hit.id);
  const box = (element || board).getBoundingClientRect();
  const x = box.left+box.width/2, y = box.top+box.height/2;
  if (node) nodeMenu(node,x,y);
  else if (edge) edgeMenu(edge,x,y);
  else canvasMenu(clientToWorld(x,y),x,y);
});
function openBoardContext(target,x,y){
  const nodeEl = target.closest("[data-node]");
  const edgeEl = target.closest("[data-edge],[data-edgegrip],[data-edgebend],[data-route-waypoint-edge]");
  if (nodeEl){
    const n = nodeById(nodeEl.dataset.node);
    if (!n) return;
    if (!isSelected("node", n.id)) setSelection("node", n.id);
    render();
    nodeMenu(n,x,y);
  } else if (edgeEl){
    const e = edgeById(edgeEl.dataset.edge || edgeEl.dataset.edgegrip || edgeEl.dataset.edgebend || edgeEl.dataset.routeWaypointEdge);
    if (!e) return;
    if (!isSelected("edge",e.id)) setSelection("edge",e.id);
    render();
    edgeMenu(e,x,y);
  } else {
    canvasMenu(clientToWorld(x,y),x,y);
  }
}
board.addEventListener("contextmenu", ev => {
  ev.preventDefault();
  clearLongPress();
  openBoardContext(ev.target,ev.clientX,ev.clientY);
});
window.addEventListener("pointerdown", ev => {
  if (ctxMenu.style.display === "block" && !ctxMenu.contains(ev.target)) hideCtx();
}, true);
window.addEventListener("resize",fitCtxMenu);
window.addEventListener("blur", hideCtx);
ctxMenu.addEventListener("contextmenu",ev => { if (!ev.target.matches("input,textarea")) ev.preventDefault(); });
ctxMenu.addEventListener("scroll",fitCtxMenu,{passive:true});
board.addEventListener("wheel", hideCtx, { passive:true });
