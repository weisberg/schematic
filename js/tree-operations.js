"use strict";

// Outline edits operate on explicit branch edges of appearances on this page.
// A reference link is never a child (but is removed if its endpoint goes away).
function normalizeTreeAppearance(node){
  if (node.type !== "concept" || node.mindMap !== true) delete node.mindMap;
  if (node.mindMap === true) { node.treeRoot = true; delete node.treeDirection; }
  if (node.type !== "concept" || !["left","right"].includes(node.mindMapSide)) delete node.mindMapSide;
  if (node.type !== "concept" || node.treeRoot !== true) delete node.treeRoot;
  if (node.type !== "concept" || !["right","down"].includes(node.treeDirection)) delete node.treeDirection;
}
function treePageRoots(index = driverTreeRenderIndex()){
  const hidden = driverTreeHiddenNodes();
  return [...index.byId.values()].filter(n => !index.parents.has(n.id) && !hidden.has(n.id) && n.mindMap !== true &&
    (n.treeRoot === true || isKpiCard(n) || index.children.has(n.id)));
}
function treeOutlineWalk(node,index = driverTreeRenderIndex()){
  const rows = [], pending = node && index.byId.get(node.id) === node ? [{node,depth:0}] : [];
  while (pending.length){
    const row = pending.pop();
    rows.push(row);
    const children = treeChildren(row.node,index);
    for (let i = children.length-1; i >= 0; i--) pending.push({node:children[i],depth:row.depth+1});
  }
  return rows;
}
// A uniform depth is a property of the visible frontier: folds below it
// remain private to their branches until the author asks to reveal them.
function treeDepthInfo(node,index = driverTreeRenderIndex()){
  if (!node || index.byId.get(node.id) !== node) return null;
  const root = driverTreeRoot(node,index);
  if (root.mindMap || (!root.treeRoot && !isKpiCard(root) && !treeChildren(root,index).length)) return null;
  const org = organizationEffectiveEvaluation(), frames = collapsedFrameHiddenNodeIds(), lens = conditionalLensHiddenNodeIds();
  let editable = true, maxLevels = 1, shown = 1, firstFold = Infinity, depth = 1;
  const pending = [{n:root,level:1,visible:true}];
  while (pending.length){
    const {n,level,visible} = pending.pop(), kids = treeChildren(n,index), edge = index.parentEdges.get(n.id);
    if (n === node) depth = level;
    maxLevels = Math.max(maxLevels,level);
    if (visible){
      shown = Math.max(shown,level);
      if (n.branchCollapsed && kids.length) firstFold = Math.min(firstFold,level);
    }
    if (editable && (org.lockedNodeIds.has(n.id) || org.hiddenNodeIds.has(n.id) ||
        frames.has(n.id) || lens.has(n.id) || (n.pinned === true && n !== root) ||
        (edge && (org.lockedEdgeIds.has(edge.id) || org.hiddenEdgeIds.has(edge.id) || edge.routeMode === "locked"))))
      editable = false;
    for (const child of kids) pending.push({n:child,level:level+1,visible:visible && !n.branchCollapsed});
  }
  return {root,depth,maxLevels,visibleLevels:firstFold < shown ? null : shown,editable};
}
function setTreeVisibleLevels(node,levels){
  const index = driverTreeIndex(), info = treeDepthInfo(node,index);
  if (!info?.editable || (levels !== Infinity &&
      (!Number.isInteger(levels) || levels < 1 || levels > info.maxLevels))) return false;
  const limit = Math.min(levels,info.maxLevels);
  if (limit === info.visibleLevels) return false;
  const pending = [{n:info.root,level:1}], changes = [];
  while (pending.length){
    const {n,level} = pending.pop(), kids = treeChildren(n,index);
    if (!kids.length) continue;
    const fold = level === limit;
    if ((n.branchCollapsed === true) !== fold) changes.push({n,fold});
    if (!fold) for (const child of kids) pending.push({n:child,level:level+1});
  }
  if (!changes.length) return false;
  let focus = singleSelectedNode();
  if (!focus || index.byId.get(focus.id) !== focus || driverTreeRoot(focus,index) !== info.root) focus = node;
  const path = [focus];
  while (treeParent(focus,index)){ focus = treeParent(focus,index); path.push(focus); }
  pushHistory();
  for (const {n,fold} of changes){
    if (fold) n.branchCollapsed = true; else delete n.branchCollapsed;
  }
  applyDriverTreePlacement(driverTreePlacement(info.root,index));
  driverTreeFocus(path[Math.max(0,path.length-limit)],false);
  return true;
}
function exportTreeOutline(node){
  return treeOutlineWalk(node).map(({node:n,depth}) => {
    // Outline is a text interchange format, not the native document format.
    const title = String(n.title || "").replace(/\s*\r?\n\s*/g," ").trim() || "Untitled";
    const escaped = title.startsWith("\\") || TREE_OUTLINE_MARKER.test(title) ? "\\"+title : title;
    return "  ".repeat(depth)+escaped;
  }).join("\n");
}
function branchDeletionPreview(node){
  const index = driverTreeIndex(), nodes = treeOutlineWalk(node,index).map(row => row.node);
  const ids = new Set(nodes.map(n => n.id));
  const edges = state.edges.filter(e => ids.has(e.from) || ids.has(e.to));
  const parent = treeParent(node,index);
  const blocked = !nodes.length || !!(parent && organizationObjectLocked(parent)) ||
    nodes.some(n => n.pinned === true || organizationObjectLocked(n)) || edges.some(organizationObjectLocked);
  return {nodes,edges,blocked};
}
function removeTreeBranch(node){
  const {nodes,edges,blocked} = branchDeletionPreview(node);
  if (blocked){ announce("This branch cannot be removed. Check for pinned nodes or locked items and links."); return false; }
  const root = driverTreeRoot(node,driverTreeRenderIndex()), parent = treeParent(node);
  const ids = new Set(nodes.map(n => n.id)), edgeIds = new Set(edges.map(e => e.id));
  pushHistory();
  state.nodes = state.nodes.filter(n => !ids.has(n.id));
  state.edges = state.edges.filter(e => !edgeIds.has(e.id));
  if (parent){
    const index = driverTreeIndex();
    if (!treeChildren(parent,index).length) delete parent.branchCollapsed;
    if (!treeChildren(root,index).length) root.treeRoot = true;
    applyDriverTreePlacement(driverTreePlacement(root,index));
    setSelection("node",parent.id);
  } else clearSelection();
  // render synchronizes this page's appearances; semantic objects and other
  // pages remain intact, just as for Remove from page.
  render();
  announce(`Removed ${nodes.length} tree node(s) and ${edges.length} link(s) from this page.`);
  return true;
}
