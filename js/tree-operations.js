"use strict";

// Outline edits operate on explicit branch edges of appearances on this page.
// A reference link is never a child (but is removed if its endpoint goes away).
function normalizeTreeAppearance(node){
  if (node.type !== "concept" || node.treeRoot !== true) delete node.treeRoot;
  if (node.type !== "concept" || !["right","down"].includes(node.treeDirection)) delete node.treeDirection;
}
function treePageRoots(index = driverTreeRenderIndex()){
  const hidden = driverTreeHiddenNodes();
  return [...index.byId.values()].filter(n => !index.parents.has(n.id) && !hidden.has(n.id) &&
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
