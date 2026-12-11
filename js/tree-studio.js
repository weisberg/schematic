"use strict";

/* The outline is a projection of the current page's branch edges, not a second
   saved document. Only the unsubmitted form and current row live in this UI. */
let treeStudio = null;
function studioEl(tag, cls, text){
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text != null) el.textContent = text;
  return el;
}
function studioButton(label, action, run, opts = {}){
  const b = studioEl("button",opts.className,label);
  b.type = "button"; b.dataset.treeAction = action;
  b.disabled = !!opts.disabled;
  if (opts.tip) b.title = opts.tip;
  b.addEventListener("click", run);
  return b;
}
function studioField(text, control){
  const label = studioEl("label","ts-field");
  label.append(studioEl("span","ts-label",text),control);
  return label;
}
function studioSelect(id, choices, value){
  const select = studioEl("select");
  select.id = id;
  for (const [key,text] of choices){
    const opt = studioEl("option","",text);
    opt.value = key; select.append(opt);
  }
  select.value = value;
  return select;
}
const STUDIO_DIRECTIONS = [["right","Left to right"],["down","Top to bottom"]];
const STUDIO_STARTERS = {
  organization:{label:"Organization chart",kind:"concept",direction:"down",text:"Director\n  Operations\n    Delivery\n    Support\n  Product\n    Design\n    Engineering"},
  decision:{label:"Decision tree",kind:"concept",direction:"down",text:"Launch now?\n  Ready\n    Start rollout\n  Not ready\n    Resolve blockers\n    Reassess"},
  kpi:{label:"KPI breakdown",kind:"kpi",direction:"right",text:"Revenue\n  Customer count\n    New customers\n    Returning customers\n  Revenue per customer\n    Orders per customer\n    Average order value"}
};
function studioMessage(text){
  if (treeStudio) treeStudio.status.textContent = text || "";
}
function studioAbandon(){
  return !treeStudio?.dirty || window.confirm("Discard the unsubmitted text in the tree builder?");
}
function closeTreeStudio(force = false){
  const s = treeStudio;
  if (!s || (!force && !studioAbandon())) return false;
  treeStudio = null;
  if (typeof s.dialog.close === "function" && s.dialog.open) s.dialog.close();
  s.dialog.remove();
  if (s.opener?.isConnected) s.opener.focus();
  return true;
}
function studioHistory(redoing){
  if (!studioAbandon()) return;
  const s = treeStudio, oldRoot = s.rootId, oldRow = s.nodeId;
  if (redoing ? !redoStack.length : !undoStack.length) return;
  // A wrapper root (or a newly added row) can disappear on Undo. Return to
  // a surviving member of this tree rather than sending the user to the picker.
  const relatives = [];
  let current = nodeById(oldRow);
  if (current){
    const index = driverTreeRenderIndex();
    for (let parent = treeParent(current,index); parent; parent = treeParent(parent,index)) relatives.push(parent.id);
    for (const child of treeChildren(current,index)) relatives.push(child.id);
  }
  if (redoing) redo(); else undo();
  // Undo/redo may replace every object on the page. Do not retain stale node references.
  const candidate = nodeById(oldRow) || nodeById(oldRoot) ||
    relatives.map(nodeById).find(Boolean) || singleSelectedNode();
  if (candidate?.type === "concept") studioManage(candidate);
  else studioChoose();
  studioMessage(redoing ? "Change redone." : "Change undone.");
}
function studioFrame(mode, heading, intro){
  const s = treeStudio;
  s.mode = mode; s.dirty = false; s.subform = null; s.entries = null;
  s.dialog.dataset.mode = mode;
  s.heading.textContent = heading;
  s.intro.textContent = intro;
  s.body.replaceChildren(); s.foot.replaceChildren(); studioMessage("");
}
function studioLevels(node){
  const s = treeStudio, info = treeDepthInfo(node);
  if (!info?.editable || info.maxLevels < 2){ closeTreeStudio(true); return false; }
  studioFrame("levels","Show tree levels",`Choose how much of ${info.root.title || "this tree"} to show on the canvas.`);
  const choices = [["1","1 · Root only"]];
  for (let i=2;i<info.maxLevels;i++) choices.push([String(i),`${i} levels`]);
  choices.push(["all",`All ${info.maxLevels} levels`]);
  if (info.visibleLevels === null) choices.unshift(["","Mixed · individual branches folded"]);
  const current = info.visibleLevels === null ? "" : info.visibleLevels === info.maxLevels ? "all" : String(info.visibleLevels);
  const field = studioSelect("treeVisibleLevels",choices,current);
  if (!current) field.options[0].disabled = true;
  s.body.append(studioField("Visible levels",field));
  const apply = studioButton("Apply","apply-levels",() => {
    const target = nodeById(node.id);
    if (!target || !setTreeVisibleLevels(target,field.value === "all" ? Infinity : Number(field.value))){
      studioMessage("The tree could not change. Check for locked or pinned items."); return;
    }
    closeTreeStudio(true); board.focus();
  },{className:"primary",disabled:true});
  field.onchange = () => { apply.disabled = !field.value || field.value === current; };
  s.foot.append(studioButton("Cancel","close-levels",() => closeTreeStudio(true)),apply);
  field.focus();
  return true;
}
function studioFooterHistory(){
  const s = treeStudio, history = studioEl("div","ts-history");
  history.append(
    studioButton("Undo","undo",() => studioHistory(false),{disabled:!undoStack.length,tip:"Undo the last diagram change"}),
    studioButton("Redo","redo",() => studioHistory(true),{disabled:!redoStack.length,tip:"Redo the last diagram change"})
  );
  s.foot.append(history);
}
function studioChoose(){
  const s = treeStudio, roots = treePageRoots();
  studioFrame("choose","Trees on this page","Open an existing hierarchy, or build a new one from an outline.");
  const list = studioEl("div","ts-chooser");
  for (const root of roots){
    const b = studioButton(root.title || "Untitled tree","open",() => studioManage(root));
    b.dataset.treeRoot = root.id;
    const kind = studioEl("small","",isKpiCard(root) ? "KPI tree" : "Hierarchy");
    b.append(kind); list.append(b);
  }
  if (!roots.length) list.append(studioEl("p","ts-help","No trees on this page yet."));
  s.body.append(list); studioFooterHistory();
  const create = studioButton("New tree","new",() => studioComposer(),{className:"primary"});
  s.foot.append(create); (list.querySelector("button") || create).focus();
}
function studioIndentText(input, outdent){
  const value = input.value, start = input.selectionStart, end = input.selectionEnd;
  const leads = value.split("\n").filter(l => l.trim()).map(l => l.match(/^[ \t]*/)[0]);
  const existing = leads.filter(l => l.startsWith(leads[0])).map(l => l.slice(leads[0].length)).find(Boolean);
  const unit = existing?.startsWith("\t") ? "\t" : existing?.startsWith("    ") ? "    " : "  ";
  const from = value.lastIndexOf("\n",Math.max(-1,start-1))+1;
  const to = end > start && value[end-1] === "\n" ? end-1 : end;
  const endOfLine = value.indexOf("\n",to), until = endOfLine < 0 ? value.length : endOfLine;
  const source = value.slice(from,until), lines = source.split("\n");
  const diff = lines.map(line => outdent ? -(line[0] === "\t" ? 1 : Math.min(unit==="\t"?2:unit.length,line.match(/^ */)[0].length)) : unit.length);
  const replacement = lines.map((l,i) => outdent ? l.slice(-diff[i]) : unit+l).join("\n");
  input.setRangeText(replacement,from,until,"preserve");
  const left = Math.max(from,start+diff[0]);
  const right = Math.max(left,end+diff.reduce((a,b) => a+b,0));
  input.setSelectionRange(left,right); input.focus();
  input.dispatchEvent(new Event("input",{bubbles:true}));
}
function studioComposer(parent = null){
  const s = treeStudio, append = !!parent;
  const parentId = parent?.id;
  studioFrame(append ? "append" : "new",append ? "Paste a branch" : "Create a tree",
    append ? `Add these branches under “${parent.title || "Untitled"}”. The rest of your tree stays intact.` :
    "Write one idea per line. Indent to make it a child of the line above.");
  const grid = studioEl("div","ts-compose-grid"), editor = studioEl("div","ts-compose-editor");
  const input = studioEl("textarea","ts-outline-input"); input.id = "treeStudioOutline"; input.spellcheck = false;
  input.placeholder = append ? "New branch\n  First child\n  Second child" : "Root\n  First branch\n    Child\n  Second branch";
  const editBar = studioEl("div","ts-editor-tools");
  editBar.append(studioButton("Indent","text-indent",() => studioIndentText(input,false),{tip:"Indent the selected lines (Alt+Right)"}),
    studioButton("Outdent","text-outdent",() => studioIndentText(input,true),{tip:"Outdent the selected lines (Alt+Left)"}));
  const inputLabel = studioField(append ? "Branch outline" : "Tree outline",input);
  editor.append(editBar,inputLabel);
  const help = studioEl("p","ts-help","Enter continues the level. Alt+→/← indents or outdents. You can also paste a bulleted or numbered outline.");
  help.id = "treeStudioOutlineHelp"; input.setAttribute("aria-describedby",help.id); editor.append(help);
  const kind = studioSelect("treeStudioKind",[["concept","Plain nodes"],["kpi","KPI cards"]],"concept");
  const direction = studioSelect("treeStudioDirection",STUDIO_DIRECTIONS,"right");
  if (!append){
    const settings = studioEl("div","ts-settings");
    settings.append(studioField("Node type",kind),studioField("Layout",direction));
    editor.append(settings);
    const starter = studioSelect("treeStudioStarter",[["","Choose a starter…"],...Object.entries(STUDIO_STARTERS).map(([k,v])=>[k,v.label])],"");
    editor.append(studioField("Optional starting point",starter));
    starter.addEventListener("change",() => {
      const item = STUDIO_STARTERS[starter.value]; starter.value = "";
      if (!item || (input.value.trim() && !window.confirm("Replace this outline with the starter?"))) return;
      input.value = item.text; kind.value = item.kind; direction.value = item.direction;
      input.dispatchEvent(new Event("input",{bubbles:true})); input.focus();
    });
  }
  const preview = studioEl("section","ts-preview");
  preview.append(studioEl("h3","ts-section-title","Outline preview"));
  const summary = studioEl("p","ts-summary"); summary.id = "treeStudioValidation"; summary.setAttribute("aria-live","polite");
  const rows = studioEl("div","ts-preview-rows");
  preview.append(summary,rows); grid.append(editor,preview); s.body.append(grid);
  const back = studioButton(append ? "Cancel" : "Existing trees","back",() => {
    if (!studioAbandon()) return;
    if (append && nodeById(parentId)) studioManage(nodeById(parentId)); else studioChoose();
  });
  const submit = studioButton(append ? "Add branches" : "Create tree","apply",() => {
    const dest = append && nodeById(parentId);
    if (append && !dest){ studioMessage("The destination is no longer on this page."); return; }
    const result = createTreeFromOutline(input.value,append ? {parent:dest} : {kind:kind.value,direction:direction.value,point:s.point});
    if (!result.ok){ studioMessage(result.error || "The outline could not be inserted."); return; }
    studioManage(append ? result.added[0] : result.root);
    studioMessage(`${append ? "Added" : "Created"} ${result.added.length} node${result.added.length === 1 ? "" : "s"}.`);
  },{className:"primary"});
  submit.id = "treeStudioApply"; s.foot.append(back,submit);
  function update(){
    const data = parseTreeOutline(input.value,{append}), blank = !input.value.trim();
    submit.disabled = !data.ok || blank;
    input.setAttribute("aria-invalid",String(!blank && !data.ok));
    summary.classList.toggle("ts-invalid",!blank && !data.ok);
    rows.replaceChildren();
    if (blank){ summary.textContent = "Your hierarchy will appear here as you type."; return; }
    if (!data.ok){
      summary.textContent = (data.line && !/line \d/i.test(data.error) ? `Line ${data.line}: ` : "")+data.error;
      return;
    }
    const levels = data.rows.reduce((max,r) => Math.max(max,r.depth+1),0);
    summary.textContent = `${data.rows.length} node${data.rows.length===1?"":"s"} · ${levels} level${levels===1?"":"s"}`;
    const fragment = document.createDocumentFragment();
    for (const row of data.rows){
      const line = studioEl("div","ts-preview-line");
      line.style.setProperty("--ts-depth",Math.min(row.depth,12));
      line.append(studioEl("span","ts-dot"),studioEl("span","ts-row-title",row.title));
      fragment.append(line);
    }
    rows.append(fragment);
  }
  input.addEventListener("input",() => { s.dirty = !!input.value.trim(); update(); });
  input.addEventListener("keydown",ev => {
    if (ev.isComposing) return;
    if (ev.key === "Enter"){
      ev.preventDefault();
      if (ev.ctrlKey || ev.metaKey){ if (!submit.disabled) submit.click(); return; }
      const before = input.value.slice(0,input.selectionStart);
      const indent = before.slice(before.lastIndexOf("\n")+1).match(/^[ \t]*/)[0];
      input.setRangeText("\n"+indent,input.selectionStart,input.selectionEnd,"end");
      input.dispatchEvent(new Event("input",{bubbles:true}));
    } else if (ev.altKey && (ev.key === "ArrowRight" || ev.key === "ArrowLeft")){
      ev.preventDefault(); studioIndentText(input,ev.key === "ArrowLeft");
    }
  });
  update(); input.focus();
}

function studioVisible(node){
  return !hiddenCanvasNodeIds().has(node.id) && !conditionalLensHiddenNodeIds().has(node.id);
}
function studioManage(node, focus = true){
  if (!node || !nodeById(node.id) || node.type !== "concept" || isMindMapNode(node)){ studioChoose(); return; }
  const s = treeStudio, idx = driverTreeIndex(), root = driverTreeRoot(node,idx);
  const scroll = s.mode === "manage" && s.rootId === root.id ? s.body.querySelector("#treeStudioRows")?.scrollTop || 0 : 0;
  const query = s.mode === "manage" && s.rootId === root.id ? s.findQuery || "" : "";
  studioFrame("manage",root.title || "Untitled tree","Edit the hierarchy here. Each change also updates the diagram.");
  s.rootId = root.id; s.nodeId = node.id; s.entries = new Map();
  const top = studioEl("div","ts-manage-top");
  const stats = studioEl("div","ts-summary");
  const direction = studioSelect("treeStudioDirection",STUDIO_DIRECTIONS,root.treeDirection === "down" ? "down" : "right");
  direction.setAttribute("aria-label","Tree layout");
  direction.disabled = !canSetTreeDirection(root,direction.value === "right" ? "down" : "right");
  direction.onchange = () => {
    if (!studioAbandon()){ direction.value = root.treeDirection === "down" ? "down" : "right"; return; }
    if (!setTreeDirection(root,direction.value)) studioMessage("This tree cannot change layout while protected.");
    studioManage(nodeById(s.nodeId) || root);
  };
  top.append(stats,studioField("Layout",direction));
  const grid = studioEl("div","ts-manage-grid"), nav = studioEl("div","ts-navigator");
  const tree = studioEl("div","ts-rows"); tree.id = "treeStudioRows";
  tree.setAttribute("role","tree"); tree.setAttribute("aria-label","Branch hierarchy");
  const pane = studioEl("section","ts-actions"); pane.id = "treeStudioActions";
  const stack = [{n:root,depth:0,hidden:false}], fragment = document.createDocumentFragment();
  while (stack.length){
    const {n,depth,hidden} = stack.pop(), kids = treeChildren(n,idx);
    const row = studioEl("button","ts-row"); row.type = "button"; row.dataset.treeId = n.id;
    row.setAttribute("role","treeitem"); row.setAttribute("aria-level",depth+1);
    row.setAttribute("aria-selected",String(n.id === node.id)); row.tabIndex = n.id === node.id ? 0 : -1;
    row.style.setProperty("--ts-depth",Math.min(12,depth));
    row.append(studioEl("span","ts-dot"),studioEl("span","ts-row-title",n.title || "Untitled"));
    if (hidden || (n.branchCollapsed && kids.length)) row.append(studioEl("small","ts-note",hidden ? "Hidden on canvas" : "Folded on canvas"));
    fragment.append(row); s.entries.set(n.id,row);
    for (let i=kids.length-1;i>=0;i--) stack.push({n:kids[i],depth:depth+1,hidden:hidden || n.branchCollapsed === true});
  }
  tree.append(fragment); stats.textContent = `${s.entries.size} node${s.entries.size===1?"":"s"} · ${isKpiCard(root)?"KPI tree":"Hierarchy"}`;
  tree.addEventListener("click",ev => {
    const row = ev.target.closest("[data-tree-id]"); if (row) studioSelectRow(row.dataset.treeId);
  });
  tree.addEventListener("keydown",studioRowKeys);
  nav.append(studioFindBar(query),tree); grid.append(nav,pane); s.body.append(top,grid);
  studioFooterHistory();
  const footButtons = studioEl("div","ts-inline");
  footButtons.append(studioButton("All trees","list",() => { if (studioAbandon()) studioChoose(); }),
    studioButton("View on canvas","finish",() => {
      const n = nodeById(s.nodeId);
      if (!studioAbandon()) return;
      closeTreeStudio(true);
      if (n && studioVisible(n)) driverTreeFocus(n,false); else driverTreeFocus(root,false);
      board.focus();
    },{className:"primary"}));
  s.foot.append(footButtons); tree.scrollTop = scroll;
  studioRowActions(node);
  if (focus) studioFocusRow();
}
function studioFindBar(query){
  const s = treeStudio, bar = studioEl("div","ts-find"), field = studioEl("input");
  field.id = "treeStudioFind"; field.type = "search"; field.value = query; field.placeholder = "Find a node…";
  field.setAttribute("aria-label","Find a node in this tree");
  const count = studioEl("span","ts-find-status"); count.setAttribute("aria-live","polite");
  let matches = [];
  const jump = backwards => {
    if (!matches.length) return;
    const at = matches.indexOf(s.nodeId), next = at < 0 ? backwards ? matches.length-1 : 0 :
      (at + (backwards?-1:1) + matches.length) % matches.length;
    studioSelectRow(matches[next]); field.focus();
  };
  const prev = studioButton("↑","previous-match",()=>jump(true),{tip:"Previous matching node"});
  const next = studioButton("↓","next-match",()=>jump(false),{tip:"Next matching node"});
  prev.setAttribute("aria-label","Previous matching node"); next.setAttribute("aria-label","Next matching node");
  function update(){
    s.findQuery = field.value;
    const needle = field.value.trim().toLocaleLowerCase(); matches = [];
    for (const [id,row] of s.entries){
      const match = !!needle && row.querySelector(".ts-row-title").textContent.toLocaleLowerCase().includes(needle);
      if (match){ matches.push(id); row.dataset.findMatch = "true"; } else delete row.dataset.findMatch;
    }
    prev.disabled = next.disabled = !matches.length;
    count.textContent = needle ? `${matches.length} hit${matches.length===1?"":"s"}` : "";
  }
  field.addEventListener("input",update);
  field.addEventListener("keydown",ev=>{
    if (ev.key === "Enter"){ ev.preventDefault(); jump(ev.shiftKey); }
    if (ev.key === "Escape" && field.value){ ev.preventDefault(); ev.stopPropagation(); field.value = ""; update(); }
  });
  bar.append(field,count,prev,next); update(); return bar;
}
function studioFocusRow(){
  const row = treeStudio?.entries?.get(treeStudio.nodeId);
  if (row){ row.focus({preventScroll:true}); row.scrollIntoView?.({block:"nearest"}); }
}
function studioSelectRow(id){
  const s = treeStudio, n = nodeById(id);
  if (!n || !s.entries.has(id)) return;
  if (!studioAbandon()){ studioFocusRow(); return; }
  const prev = s.entries.get(s.nodeId);
  if (prev){ prev.tabIndex = -1; prev.setAttribute("aria-selected","false"); }
  s.nodeId = id; s.dirty = false; s.subform = null;
  const row = s.entries.get(id);
  row.tabIndex = 0; row.setAttribute("aria-selected","true");
  studioRowActions(n); studioFocusRow();
}
function studioRowActions(n){
  const s = treeStudio, pane = s.body.querySelector("#treeStudioActions");
  const idx = driverTreeRenderIndex(), parent = treeParent(n,idx), allowed = treeStructureActions(n,idx);
  const writable = studioVisible(n) && !organizationObjectLocked(n);
  pane.replaceChildren();
  const head = studioEl("div","ts-selected");
  head.append(studioEl("span","ts-label","Selected branch"),studioEl("h3","",n.title || "Untitled"),
    studioEl("small","ts-help",parent ? "Parent: "+(parent.title || "Untitled") : "Root of this tree"));
  pane.append(head);
  const grow = studioEl("div","ts-btn-grid"), arrange = studioEl("div","ts-btn-grid");
  const action = (label,key,run,disabled,tip) => studioButton(label,key,run,{disabled,tip});
  grow.append(action("Add child","child",() => studioNameForm("child"),!writable,"Insert adds a child"),
    action("Add sibling","sibling",() => studioNameForm("sibling"),!writable || !parent || organizationObjectLocked(parent),"Shift+Enter adds a sibling"),
    action("Insert parent","parent",() => studioNameForm("parent"),!canInsertTreeParent(n,idx),"Add a level above this branch or give the entire tree a new root"),
    action("Rename","rename",() => studioNameForm("rename"),!writable,"Enter renames the selected row"),
    action("Paste branch…","paste",() => { if (studioAbandon()) studioComposer(n); },!writable,"Paste one or more branches under this node"));
  for (const [key,label,tip] of [["up","Move up","Alt+↑"],["down","Move down","Alt+↓"],["outdent","Outdent","Alt+←"],["indent","Indent","Alt+→"]])
    arrange.append(action(label,key,() => { if (studioAbandon() && editTreeStructure(n,key)) studioManage(nodeById(n.id)); },!allowed[key],tip));
  arrange.append(action("Move to…","move-to",() => studioMoveForm(n),!writable || !parent,
    "Choose a new parent anywhere in this tree; descendants follow this branch"));
  pane.append(studioEl("h4","ts-section-title","Branch"),grow,studioEl("h4","ts-section-title","Move subtree"),arrange);
  const extra = studioEl("div","ts-secondary");
  if (treeChildren(n,idx).length) extra.append(action(n.branchCollapsed ? "Expand on canvas" : "Fold on canvas","fold",() => {
    if (studioAbandon() && toggleTreeBranch(n)) studioManage(nodeById(n.id));
  },!writable,"Show or hide descendants on the canvas; retain them in the outline"));
  extra.append(action("Copy outline","copy",() => studioCopy(n),false,"Copy this branch and descendants as indented text"),
    action("Delete branch…","delete",() => studioDelete(n),!writable,"Delete this branch, including descendants and attached links"));
  pane.append(extra);
  const form = studioEl("div","ts-subform"); form.id = "treeStudioBranchForm"; pane.append(form);
}
function studioNameForm(action){
  const s = treeStudio, n = nodeById(s.nodeId);
  if (!n || !studioAbandon()) return;
  const slot = s.body.querySelector("#treeStudioBranchForm");
  slot.replaceChildren(); s.subform = action; s.dirty = false;
  const input = studioEl("input"); input.id = "treeStudioName"; input.maxLength = 500;
  if (action === "rename") input.value = n.title || "";
  const original = input.value;
  const label = {child:"Child name",sibling:"Sibling name",parent:"Parent name",rename:"Branch name"}[action];
  const buttons = studioEl("div","ts-inline"), submit = studioButton(action === "rename" ? "Save name" : action === "parent" ? "Insert parent" : "Add "+action,"save-name",() => {
    const title = input.value.trim();
    if (!title || !organizationCanMutateObject(n)) return;
    if (action === "rename"){
      if (title !== n.title){
        pushHistory(); n.title = title; styleMarkComponentOverride(n,"title",true);
        const idx = driverTreeIndex();
        applyDriverTreePlacement(driverTreePlacement(driverTreeRoot(n,idx),idx));
        render();
      }
      studioManage(n); return;
    }
    if (action === "parent"){
      const result = insertTreeParent(n,title);
      if (result){ studioManage(result); studioMessage("Inserted a parent above this branch."); }
      else studioMessage("Cannot insert a parent above this branch.");
      return;
    }
    const result = createTreeFromOutline(title,{parent:action === "child" ? n : treeParent(n),after:action === "sibling" ? n : null,literal:true});
    if (result.ok){ studioManage(result.added[0]); studioMessage("Added "+action+"."); }
    else studioMessage(result.error || "Cannot add this branch.");
  },{className:"primary"});
  submit.id = "treeStudioSaveName";
  const cancel = () => { s.dirty = false; s.subform = null; slot.replaceChildren(); studioFocusRow(); };
  buttons.append(studioButton("Cancel","cancel-name",cancel),submit);
  slot.append(studioField(label,input),buttons); submit.disabled = !input.value.trim();
  input.addEventListener("input",() => { submit.disabled = !input.value.trim(); s.dirty = input.value !== original; });
  input.addEventListener("keydown",ev => {
    if (ev.key === "Enter" && !ev.isComposing){ ev.preventDefault(); if (!submit.disabled) submit.click(); }
    if (ev.key === "Escape"){ ev.preventDefault(); ev.stopPropagation(); cancel(); }
  });
  input.focus(); input.select(); input.scrollIntoView?.({block:"nearest"});
}
function studioMoveForm(n){
  if (!studioAbandon()) return;
  const s = treeStudio, idx = driverTreeRenderIndex(), targets = moveTreeTargets(n,idx);
  const slot = s.body.querySelector("#treeStudioBranchForm");
  s.subform = "move-to"; s.dirty = false; slot.replaceChildren();
  const cancel = () => { s.subform = null; slot.replaceChildren(); studioFocusRow(); };
  const close = studioButton(targets.length ? "Cancel" : "Close","cancel-move",cancel);
  if (!targets.length){ slot.append(studioEl("p","ts-help","No other eligible parent on this tree."),close); close.focus(); return; }
  const dest = studioSelect("treeStudioMoveTarget",[["","Choose a node…"]],"");
  for (const opt of treeMoveOptions(targets,idx)) dest.append(opt);
  const apply = studioButton("Move branch","apply-move",() => {
    const parent = nodeById(dest.value);
    if (parent && moveTreeBranch(n,parent)){ studioManage(n); studioMessage(`Moved under ${parent.title || "Untitled"}.`); }
    else studioMessage("Choose another parent. This destination is no longer available.");
  },{className:"primary",disabled:true});
  dest.addEventListener("change",()=>{ apply.disabled = !dest.value; });
  dest.onkeydown = ev => { if (ev.key === "Escape"){ ev.preventDefault(); ev.stopPropagation(); cancel(); } };
  const buttons = studioEl("div","ts-inline"); buttons.append(close,apply);
  slot.append(studioField("New parent",dest),buttons); dest.focus(); dest.scrollIntoView?.({block:"nearest"});
}
async function studioCopy(n){
  const s = treeStudio, text = exportTreeOutline(n);
  if (!text || !studioAbandon()) return;
  try {
    await navigator.clipboard.writeText(text);
    if (s === treeStudio) studioMessage("Branch outline copied.");
  } catch {
    if (s !== treeStudio || s.mode !== "manage" || s.nodeId !== n.id) return;
    const area = studioEl("textarea"); area.value = text; area.readOnly = true; area.rows = 4;
    s.body.querySelector("#treeStudioBranchForm").replaceChildren(studioField("Copy this outline",area));
    area.focus(); area.select(); studioMessage("Select and copy the outline.");
  }
}
function studioDelete(node){
  const preview = branchDeletionPreview(node);
  if (!preview || preview.blocked){ studioMessage("Unlock the branch and its attached links before deleting it."); return; }
  const count = list => Array.isArray(list) ? list.length : typeof list === "number" ? list : list?.size || 0;
  const nodes = count(preview.nodes), links = count(preview.edges), parent = treeParent(node);
  if (!window.confirm(`Delete “${node.title || "Untitled"}” and its descendants? This removes ${nodes} node${nodes===1?"":"s"} and ${links} attached link${links===1?"":"s"}. You can undo this change.`)) return;
  if (!removeTreeBranch(node)){ studioMessage("This branch could not be deleted."); return; }
  if (parent && nodeById(parent.id)) studioManage(nodeById(parent.id)); else studioChoose();
  studioMessage("Branch deleted. Undo is available.");
}
function studioRowKeys(ev){
  if (!ev.target.closest("[data-tree-id]")) return;
  const s = treeStudio, key = ev.key, n = nodeById(s.nodeId);
  if (!n || ev.ctrlKey || ev.metaKey) return;
  if (ev.altKey){
    const action = {ArrowUp:"up",ArrowDown:"down",ArrowLeft:"outdent",ArrowRight:"indent"}[key];
    if (action){ ev.preventDefault(); s.body.querySelector(`[data-tree-action="${action}"]`)?.click(); }
    return;
  }
  const ids = [...s.entries.keys()], at = ids.indexOf(s.nodeId);
  const id = key === "ArrowUp" ? ids[Math.max(0,at-1)] : key === "ArrowDown" ? ids[Math.min(ids.length-1,at+1)] :
    key === "Home" ? ids[0] : key === "End" ? ids[ids.length-1] :
    key === "ArrowLeft" ? treeParent(n)?.id : key === "ArrowRight" ? treeChildren(n)[0]?.id : null;
  if (id){ ev.preventDefault(); studioSelectRow(id); return; }
  const action = key === "Enter" ? ev.shiftKey ? "sibling" : "rename" : key === "Insert" ? "child" : null;
  if (action){ ev.preventDefault(); s.body.querySelector(`[data-tree-action="${action}"]`)?.click(); }
}
function openTreeStudio({mode, node = singleSelectedNode(), point} = {}){
  if (treeStudio){ treeStudio.dialog.focus(); return true; }
  closeInlineEditor(true);
  const opener = document.activeElement;
  const dialog = studioEl("dialog","tree-studio"); dialog.id = "treeStudio";
  dialog.setAttribute("role","dialog"); dialog.setAttribute("aria-modal","true");
  dialog.setAttribute("aria-labelledby","treeStudioHeading"); dialog.tabIndex = -1;
  const head = studioEl("div","ts-head"), titles = studioEl("div");
  const eyebrow = studioEl("div","ts-eyebrow","Tree builder");
  const heading = studioEl("h2"); heading.id = "treeStudioHeading";
  const intro = studioEl("p","ts-intro"); titles.append(eyebrow,heading,intro);
  const close = studioButton("×","close",() => closeTreeStudio(),{tip:"Close tree builder"});
  close.setAttribute("aria-label","Close tree builder"); head.append(titles,close);
  const body = studioEl("div","ts-body"), footer = studioEl("div","ts-footer"), foot = studioEl("div","ts-footer-actions");
  const status = studioEl("p","ts-status"); status.setAttribute("role","status");
  footer.append(status,foot); dialog.append(head,body,footer); document.body.append(dialog);
  treeStudio = {dialog,opener,heading,intro,body,foot,status,point};
  if (typeof dialog.showModal === "function") dialog.showModal(); else dialog.setAttribute("open","");
  dialog.addEventListener("cancel",ev => { ev.preventDefault(); closeTreeStudio(); });
  dialog.addEventListener("keydown",ev => {
    ev.stopPropagation(); // The canvas must not handle keystrokes in the builder.
    if (ev.key === "Escape"){ ev.preventDefault(); closeTreeStudio(); return; }
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "f" && treeStudio.mode === "manage"){
      ev.preventDefault();
      const field = dialog.querySelector("#treeStudioFind");
      field.focus(); field.select(); return;
    }
    const typing = ev.target.matches("input,textarea,select");
    if (!typing && (ev.ctrlKey || ev.metaKey) && ["z","y"].includes(ev.key.toLowerCase()) && ["choose","manage"].includes(treeStudio.mode)){
      ev.preventDefault(); studioHistory(ev.shiftKey || ev.key.toLowerCase() === "y"); return;
    }
    if (ev.key !== "Tab") return;
    const focusable = [...dialog.querySelectorAll("button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled)")].filter(el => el.tabIndex >= 0);
    if (ev.shiftKey && document.activeElement === focusable[0]){ ev.preventDefault(); focusable.at(-1)?.focus(); }
    else if (!ev.shiftKey && document.activeElement === focusable.at(-1)){ ev.preventDefault(); focusable[0]?.focus(); }
  });
  if (mode === "levels") return studioLevels(node);
  if (mode === "new") studioComposer();
  else if (node?.type === "concept" && !isMindMapNode(node)) studioManage(node);
  else if (treePageRoots().length) studioChoose();
  else studioComposer();
  return true;
}
