"use strict";

// Build once per opening, not once per keystroke. Keep folds and frame/layer/
// lens visibility intact; visible locked topics may be visited but not edited.
function mindMapNavigatorEntries(){
  const index = driverTreeIndex(), hidden = driverTreeHiddenNodes(), entries = [];
  const title = n => hidden.has(n.id) ? "Hidden topic" : n.title || "Untitled topic";
  for (const root of index.byId.values()){
    if (root.mindMap !== true || index.parents.has(root.id)) continue;
    const pending = [root];
    while (pending.length){
      const node = pending.pop(), parent = index.parents.get(node.id);
      if (!hidden.has(node.id)){
        const context = !parent ? "Central topic" : parent === root ? title(root) : title(root)+" › "+title(parent);
        entries.push({id:node.id,title:title(node),search:title(node).toLocaleLowerCase(),context,root:!parent});
      }
      if (node.branchCollapsed) continue;
      const kids = treeChildren(node,index);
      for (let i=kids.length-1;i>=0;i--) pending.push(kids[i]);
    }
  }
  return entries;
}

function openMindMapNavigator(){
  const existing = document.getElementById("mindMapNavigator");
  if (existing){ existing.querySelector("input").focus(); return true; }
  const opener = document.activeElement, pageId = state.activePageId;
  const dialog = document.createElement("dialog");
  dialog.id = "mindMapNavigator"; dialog.className = "tree-studio map-navigator";
  dialog.setAttribute("aria-labelledby","mindMapNavigatorHeading"); dialog.setAttribute("aria-modal","true");
  dialog.innerHTML = `
    <div class="ts-head"><div><h2 id="mindMapNavigatorHeading">Find a topic</h2>
      <p class="ts-intro">Choose a map or search its visible topics on this page.</p></div>
      <button type="button" id="mindMapNavigatorClose" aria-label="Close topic finder">×</button></div>
    <div class="ts-body"><label class="ts-field"><span class="ts-label">Topic name</span>
      <input id="mindMapNavigatorSearch" type="search" role="combobox" aria-autocomplete="list" aria-expanded="true"
        aria-controls="mindMapNavigatorResults" autocomplete="off" placeholder="Search all mind maps…"></label>
      <p id="mindMapNavigatorStatus" class="ts-summary" role="status" aria-live="polite"></p>
      <div id="mindMapNavigatorResults" role="listbox" aria-label="Matching topics"></div>
      <div class="map-nav-pages" hidden><button type="button" data-step="-1">Previous results</button>
        <button type="button" data-step="1">Next results</button></div>
    </div>`;
  const input = dialog.querySelector("input"), list = dialog.querySelector('[role="listbox"]'),
    status = dialog.querySelector('[role="status"]'), dismiss = dialog.querySelector("button"),
    pages = dialog.querySelector(".map-nav-pages");
  let entries = mindMapNavigatorEntries(), hits = [], active = 0, start = -1;
  const pageSize = 40;
  function close(chosen){
    if (dialog.open && typeof dialog.close === "function") dialog.close();
    dialog.remove();
    (chosen || opener === document.body || !opener?.isConnected ? board : opener).focus();
  }
  function jump(){
    const hit = hits[active], node = hit && nodeById(hit.id);
    if (!node || state.activePageId !== pageId || !isMindMapNode(node,driverTreeIndex()) || driverTreeHiddenNodes().has(node.id)){
      entries = state.activePageId === pageId ? mindMapNavigatorEntries() : [];
      update();
      return;
    }
    close(true); setSelection("node",node.id); render(); centerNode(node.id); board.focus();
    announce("Selected "+(node.title || "Untitled topic"));
  }
  function select(i){
    if (!hits.length){ list.replaceChildren(); input.removeAttribute("aria-activedescendant"); return; }
    active = Math.max(0,Math.min(hits.length-1,i));
    const next = Math.floor(active/pageSize)*pageSize;
    if (start !== next){
      start = next;
      pages.hidden = hits.length <= pageSize;
      pages.firstElementChild.disabled = start === 0;
      pages.lastElementChild.disabled = start+pageSize >= hits.length;
      const fragment = document.createDocumentFragment();
      for (let at = start; at < Math.min(hits.length,start+pageSize); at++){
        const hit = hits[at], item = document.createElement("div"), name = document.createElement("strong"),
          context = document.createElement("small");
        item.id = "map-nav-option-"+at; item.dataset.index = at; item.setAttribute("role","option");
        item.setAttribute("aria-posinset",at+1); item.setAttribute("aria-setsize",hits.length);
        name.textContent = hit.title; context.textContent = hit.context; item.append(name,context);
        fragment.append(item);
      }
      list.replaceChildren(fragment);
    }
    for (const item of list.children) item.setAttribute("aria-selected",String(Number(item.dataset.index) === active));
    const option = list.children[active-start];
    input.setAttribute("aria-activedescendant",option.id);
    option.scrollIntoView?.({block:"nearest"});
  }
  function update(){
    const query = input.value.trim().toLocaleLowerCase();
    hits = entries.filter(item => query ? item.search.includes(query) : item.root);
    status.textContent = hits.length ? hits.length+(query ? hits.length === 1 ? " matching topic" : " matching topics" :
      hits.length === 1 ? " mind map" : " mind maps") :
      query ? "No visible topics match that name." : "No visible mind maps on this page.";
    pages.hidden = true; start = -1; select(0);
  }
  input.addEventListener("input",update);
  list.addEventListener("mousedown",ev=>ev.preventDefault());
  list.addEventListener("click",ev=>{
    const row = ev.target.closest('[role="option"]'); if (!row) return;
    active = Number(row.dataset.index); jump();
  });
  pages.addEventListener("click",ev=>{
    const btn = ev.target.closest("[data-step]"); if (!btn || btn.disabled) return;
    select(start+Number(btn.dataset.step)*pageSize); input.focus();
  });
  dismiss.addEventListener("click",()=>close(false));
  dialog.addEventListener("cancel",ev=>{ ev.preventDefault(); close(false); });
  dialog.addEventListener("keydown",ev=>{
    ev.stopPropagation();
    if (ev.isComposing || ev.keyCode === 229) return;
    if (ev.key === "Escape"){ ev.preventDefault(); close(false); return; }
    if (ev.key === "Tab"){
      const last = pages.hidden ? input : [...pages.querySelectorAll("button:not(:disabled)")].at(-1);
      if (ev.shiftKey && document.activeElement === dismiss){ ev.preventDefault(); last.focus(); }
      else if (!ev.shiftKey && document.activeElement === last){ ev.preventDefault(); dismiss.focus(); }
      return;
    }
    if (ev.target !== input) return;
    if (ev.key === "Enter"){ ev.preventDefault(); if (!ev.repeat && hits.length) jump(); }
    const step = {ArrowDown:1,ArrowUp:-1,PageDown:pageSize,PageUp:-pageSize}[ev.key];
    if (step){ ev.preventDefault(); select(active+step); }
  });
  document.body.append(dialog);
  if (typeof dialog.showModal === "function") dialog.showModal(); else dialog.setAttribute("open","");
  update(); input.focus(); return true;
}
