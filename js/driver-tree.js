"use strict";

/* Tree ownership is explicit. References, arrows, and other ordinary diagram
   links are never parents, even when they point between two metric cards. */
function driverTreeIndex(nodes = state.nodes, edges = state.edges){
  const byId = new Map(nodes.filter(n => n.type === "concept").map(n => [n.id,n]));
  const parents = new Map(), children = new Map(), parentEdges = new Map();
  for (const e of edges){
    if (e.treeBranch !== true || e.kind !== "link" || e.from === e.to ||
        !byId.has(e.from) || !byId.has(e.to) || parents.has(e.to)) continue;
    parents.set(e.to,byId.get(e.from));
    parentEdges.set(e.to,e);
  }
  // Be forgiving of malformed imports without ever hiding an entire cycle.
  const done = new Set();
  for (const id of parents.keys()){
    let current = id;
    const path = new Set();
    while (parents.has(current) && !done.has(current)){
      if (path.has(current)){
        parents.delete(current);
        parentEdges.delete(current);
        break;
      }
      path.add(current);
      current = parents.get(current).id;
    }
    for (const seen of path) done.add(seen);
  }
  for (const [id,parent] of parents){
    if (!children.has(parent.id)) children.set(parent.id,[]);
    children.get(parent.id).push(byId.get(id));
  }
  return {byId, parents, children, parentEdges};
}

// Rendering can ask about every card. Reuse one forest during a render;
// command handlers always take a fresh index before editing document state.
let driverTreeRenderCache = null;
function driverTreeRenderIndex(){
  const tick = renderStats.full;
  const c = driverTreeRenderCache;
  if (!c || c.tick !== tick || c.nodes !== state.nodes || c.edges !== state.edges ||
      c.nodeCount !== state.nodes.length || c.edgeCount !== state.edges.length){
    driverTreeRenderCache = {tick, nodes:state.nodes, edges:state.edges,
      nodeCount:state.nodes.length, edgeCount:state.edges.length, index:driverTreeIndex()};
  }
  return driverTreeRenderCache.index;
}
function treeChildren(node, index = driverTreeRenderIndex()){
  return node ? index.children.get(node.id) || [] : [];
}
function treeParent(node, index = driverTreeRenderIndex()){
  return node ? index.parents.get(node.id) || null : null;
}
function hasTreeTools(node){
  return isKpiCard(node) || (node?.type === "concept" && (!!treeParent(node) || treeChildren(node).length > 0));
}
function treeHiddenNodeIds(index, nodes = state.nodes){
  const hidden = new Set(), pending = [];
  const folded = nodes.filter(n => n.type === "concept" && n.branchCollapsed === true);
  if (!folded.length) return hidden;
  index ||= driverTreeRenderIndex();
  for (const n of folded) for (const child of treeChildren(n,index)) pending.push(child);
  while (pending.length){
    const n = pending.pop();
    if (hidden.has(n.id)) continue;
    hidden.add(n.id);
    for (const child of treeChildren(n,index)) pending.push(child);
  }
  return hidden;
}
function driverTreeRoot(node, index){
  while (treeParent(node,index)) node = treeParent(node,index);
  return node;
}

/* Measure visible subtrees bottom-up, then assign one column per depth.
   Node dimensions (including custom widths) determine the columns; a large
   subtree gets more space without pushing its siblings on top of each other. */
function driverTreePlacement(root, index){
  const horizontalGap = 72, verticalGap = 22;
  const rows = [], widths = [], pending = [{node:root,depth:0}];
  while (pending.length){
    const {node,depth} = pending.pop();
    const rect = nodeRect(node);
    const kids = node.branchCollapsed === true ? [] : treeChildren(node,index);
    rows.push({node,depth,rect,kids});
    widths[depth] = Math.max(widths[depth] || 0,rect.w);
    for (let i=kids.length-1;i>=0;i--) pending.push({node:kids[i],depth:depth+1});
  }
  const heights = new Map();
  for (let i=rows.length-1;i>=0;i--){
    const {node,rect,kids} = rows[i];
    const occupied = kids.reduce((sum,k) => sum+heights.get(k.id),0) +
      Math.max(0,kids.length-1)*verticalGap;
    heights.set(node.id,Math.max(rect.h,occupied));
    rows[i].occupied = occupied;
  }
  const x = [root.x], centers = new Map([[root.id,rows[0].rect.cy]]);
  for (let d=1;d<widths.length;d++) x[d] = x[d-1]+widths[d-1]+horizontalGap;
  return rows.map(({node,depth,rect,kids,occupied}) => {
    const center = centers.get(node.id);
    let top = center-occupied/2;
    for (const kid of kids){
      const h = heights.get(kid.id);
      centers.set(kid.id,top+h/2);
      top += h+verticalGap;
    }
    return {node,x:x[depth],y:center-rect.h/2};
  });
}
function applyDriverTreePlacement(placement){
  // Pinned/locked nodes may already have bespoke placement. They keep their
  // exact coordinates, including when their siblings are rearranged.
  for (const {node,x,y} of placement){
    if (node.pinned !== true && !organizationObjectLocked(node)){
      node.x = x;
      node.y = y;
    }
  }
}
function arrangeDriverTree(node = singleSelectedNode()){
  if (!node || node.type !== "concept" || !organizationCanMutateObject(node)) return false;
  const index = driverTreeIndex();
  const plan = driverTreePlacement(driverTreeRoot(node,index),index);
  if (!plan.some(p => p.node.pinned !== true && !organizationObjectLocked(p.node) &&
      (p.node.x !== p.x || p.node.y !== p.y))) return false;
  pushHistory();
  applyDriverTreePlacement(plan);
  render();
  return true;
}

function driverTreeActiveLayerWritable(){
  const layer = organizationLayerById(ensureOrganization().activeLayerId);
  if (!layer.locked && !layer.hidden) return true;
  announce("Choose a visible, unlocked layer for the new tree.");
  return false;
}
function driverTreeNode(title, point, parent, metric){
  const n = {id:uid(), type:"concept", x:point.x, y:point.y, title, notes:""};
  if (metric) n.kpi = metric;
  if (parent?.color) n.color = parent.color;
  else if (!metric) n.color = conceptColors()[0];
  if (parent){
    organizationSetObjectLayer(n,organizationObjectLayerId(parent));
    if (parent.groupId) n.groupId = parent.groupId;
  } else organizationAssignActiveLayer(n);
  return n;
}
function driverTreeEdge(parent,child){
  const e = {id:uid(), kind:"link", treeBranch:true, from:parent.id, to:child.id,
    fromAnchor:"mr", toAnchor:"ml", label:"", lineStyle:"solid"};
  organizationSetObjectLayer(e,organizationObjectLayerId(parent));
  if (parent.groupId) e.groupId = parent.groupId;
  return e;
}
function emptyDriverMetric(){
  return {value:"",change:null,series:[],direction:"up"};
}
function driverTreeFocus(node, edit){
  setSelection("node",node.id);
  render();
  const r = nodeRect(node), b = board.getBoundingClientRect();
  if (view.x+r.x*view.k < 8 || view.y+r.y*view.k < 8 ||
      view.x+(r.x+r.w)*view.k > b.width-8 || view.y+(r.y+r.h)*view.k > b.height-8)
    centerNode(node.id);
  if (edit) startInlineEditor("node",node.id);
}
function addKpiRoot(point = viewCenter()){
  if (!driverTreeActiveLayerWritable()) return null;
  pushHistory();
  const n = driverTreeNode("Headline KPI",point,null,emptyDriverMetric());
  const r = nodeRect(n);
  n.x -= r.w/2; n.y -= r.h/2;
  state.nodes.push(n);
  driverTreeFocus(n,true);
  return n;
}
function insertTreeChild(parent,after){
  if (!parent || parent.type !== "concept" || !organizationCanMutateObject(parent)) return null;
  pushHistory();
  const n = driverTreeNode(parent.kpi ? "New driver" : "New idea",parent,parent,
    parent.kpi ? emptyDriverMetric() : null);
  const edge = driverTreeEdge(parent,n);
  const at = after ? state.edges.findIndex(e =>
    e.treeBranch === true && e.kind === "link" && e.from === parent.id && e.to === after.id) : -1;
  if (at < 0) state.edges.push(edge); else state.edges.splice(at+1,0,edge);
  state.nodes.push(n);
  delete parent.branchCollapsed;
  const index = driverTreeIndex();
  applyDriverTreePlacement(driverTreePlacement(driverTreeRoot(parent,index),index));
  driverTreeFocus(n,true);
  return n;
}
function addTreeChild(parent = singleSelectedNode()){
  return insertTreeChild(parent,null);
}
function addTreeSibling(node = singleSelectedNode()){
  if (!node || !organizationCanMutateObject(node)) return null;
  return insertTreeChild(treeParent(node,driverTreeIndex()),node);
}
function moveTreeTargets(node = singleSelectedNode(), index = driverTreeRenderIndex()){
  const parent = treeParent(node,index), edge = index.parentEdges.get(node?.id);
  if (!parent || !edge || index.byId.get(node.id) !== node ||
      [node,parent,edge].some(object => organizationObjectLocked(object))) return [];
  const hidden = hiddenCanvasNodeIds();
  for (const id of conditionalLensHiddenNodeIds()) hidden.add(id);
  if (hidden.has(node.id)) return [];
  const result = [], stack = [driverTreeRoot(parent,index)];
  while (stack.length){
    const possible = stack.pop();
    // Skip this entire subtree in one step: descendants cannot become parents.
    if (possible === node) continue;
    if (possible !== parent && !hidden.has(possible.id) && !organizationObjectLocked(possible) &&
        (!possible.semanticId || possible.semanticId !== node.semanticId)) result.push(possible);
    if (possible.branchCollapsed === true) continue;
    const kids = treeChildren(possible,index);
    for (let i=kids.length-1;i>=0;i--) stack.push(kids[i]);
  }
  return result;
}
function moveTreeBranch(node, newParent){
  const index = driverTreeIndex();
  if (!newParent || !moveTreeTargets(node,index).includes(newParent)) return false;
  const edge = index.parentEdges.get(node.id), oldParent = treeParent(node,index);
  const root = driverTreeRoot(oldParent,index);
  pushHistory();
  // An edge appearance is page-local but its canonical endpoints are shared.
  // Fork only an actually shared relationship when its semantic source changes;
  // otherwise keep both edge and relationship IDs. Other pages remain intact.
  if (edge.relationshipId && oldParent.semanticId !== newParent.semanticId &&
      state.pages.some(page => page.edges.some(other =>
        other.id !== edge.id && other.relationshipId === edge.relationshipId)))
    edge.relationshipId = pagesNewId("relationship");
  edge.from = newParent.id;
  if (edge.fromPort && !nodePortBinding(newParent,edge.fromPort,"output")){
    delete edge.fromPort;
    delete edge.fromPortUnresolved;
    edge.fromAnchor = "mr";
  }
  normalizeEdgePortBindings(edge);
  delete newParent.branchCollapsed;
  applyDriverTreePlacement(driverTreePlacement(root,driverTreeIndex()));
  driverTreeFocus(node,false);
  return true;
}
function toggleTreeBranch(node = singleSelectedNode()){
  if (!node || node.type !== "concept" || !organizationCanMutateObject(node)) return false;
  const index = driverTreeIndex();
  if (!treeChildren(node,index).length) return false;
  pushHistory();
  if (node.branchCollapsed === true) delete node.branchCollapsed;
  else node.branchCollapsed = true;
  applyDriverTreePlacement(driverTreePlacement(driverTreeRoot(node,index),index));
  setSelection("node",node.id);
  render();
  return true;
}

/* Standalone, editable example. Sibling revenues sum to their parent; the
   series are illustrative historical observations, not computed formulas. */
const KPI_REVENUE_EXAMPLE = [
  [-1,"Total revenue",550,8.4, [458,473,469,498,490,515,510,535,526,550]],
  [0,"East region",187,12.6, [148,150,147,158,164,159,170,172,168,187]],
  [0,"Midwest region",183,6.7, [151,156,152,162,158,165,172,169,179,183]],
  [0,"West region",180,5.8, [159,167,170,178,168,175,168,180,179,180]],
  [1,"Consumer",122,13.5, [92,96,93,101,105,101,111,112,110,122]],
  [1,"Industrials",65,10.9, [56,54,54,57,59,58,59,60,58,65]],
  [2,"New business",112,8.1, [88,90,89,95,93,99,104,102,109,112]],
  [2,"Existing business",71,4.6, [63,66,63,67,65,66,68,67,70,71]],
  [3,"Direct sales",96,1.7, [85,90,91,95,89,94,91,95,95,96]],
  [3,"Channel partners",84,10.9, [74,77,79,83,79,81,77,85,84,84]],
  [4,"Digital sales",74,27.8, [42,46,45,51,54,51,62,63,61,74]],
  [4,"Retail sales",48,-3.2, [50,50,48,50,51,50,49,49,49,48]]
];
function createKpiExample(point = viewCenter()){
  if (!driverTreeActiveLayerWritable()) return null;
  pushHistory();
  const nodes = [], edges = [];
  for (const [parentIndex,title,value,change,series] of KPI_REVENUE_EXAMPLE){
    const parent = nodes[parentIndex];
    const node = driverTreeNode(title,point,parent,
      {value:"$"+value+"M",change,series:[...series],direction:"up"});
    nodes.push(node);
    if (parent) edges.push(driverTreeEdge(parent,node));
  }
  const index = driverTreeIndex(nodes,edges);
  for (const {node,x,y} of driverTreePlacement(nodes[0],index)){
    node.x = x; node.y = y;
  }
  const bounds = documentBounds(nodes);
  // Center on the requested point if clear; otherwise place the example just
  // to the right of existing content instead of covering the current diagram.
  let dx = point.x-bounds.cx;
  const dy = point.y-bounds.cy, pad = 64;
  const y = bounds.y+dy;
  const neighbors = state.nodes.map(nodeVisualRect).filter(r =>
    r.y < y+bounds.h+pad && r.y+r.h > y-pad);
  if (neighbors.some(r => r.x < bounds.x+dx+bounds.w+pad && r.x+r.w > bounds.x+dx-pad)){
    dx = neighbors.reduce((max,r) => Math.max(max,r.x+r.w),-Infinity)+pad-bounds.x;
  }
  for (const n of nodes){ n.x += dx; n.y += dy; }
  state.nodes.push(...nodes);
  state.edges.push(...edges);
  setSelection("node",nodes[0].id);
  render();
  const b = board.getBoundingClientRect();
  view.k = Math.max(.2,Math.min(1.25,(b.width-64)/bounds.w,(b.height-64)/bounds.h));
  view.x = b.width/2-(bounds.cx+dx)*view.k;
  view.y = b.height/2-(bounds.cy+dy)*view.k;
  applyView();
  announce("Added a revenue driver tree. Select a card to edit its metric or add a driver.");
  return nodes[0];
}
