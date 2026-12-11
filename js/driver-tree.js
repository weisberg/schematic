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
  return isKpiCard(node) || (node?.type === "concept" &&
    (node.treeRoot === true || !!treeParent(node) || treeChildren(node).length > 0));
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
function treeDirection(node, index = driverTreeRenderIndex()){
  return driverTreeRoot(node,index)?.treeDirection === "down" ? "down" : "right";
}

/* Measure visible subtrees across the growth axis, then place them one level
   at a time. In a downward tree the breadth is the nodes' widths, not their
   heights: simply rotating the coordinates would overlap wide labels. */
function driverTreePlacement(root, index){
  if (root.mindMap === true) return mindMapPlacement(root,index);
  const down = root.treeDirection === "down", levelGap = down ? 56 : 72, siblingGap = down ? 30 : 22;
  const rows = [], levelSizes = [], pending = [{node:root,depth:0}];
  while (pending.length){
    const {node,depth} = pending.pop();
    const rect = nodeRect(node);
    const kids = node.branchCollapsed === true ? [] : treeChildren(node,index);
    rows.push({node,depth,rect,kids,breadth:down ? rect.w : rect.h});
    levelSizes[depth] = Math.max(levelSizes[depth] || 0,down ? rect.h : rect.w);
    for (let i=kids.length-1;i>=0;i--) pending.push({node:kids[i],depth:depth+1});
  }
  const extents = new Map();
  for (let i=rows.length-1;i>=0;i--){
    const {node,breadth,kids} = rows[i];
    const occupied = kids.reduce((sum,k) => sum+extents.get(k.id),0) +
      Math.max(0,kids.length-1)*siblingGap;
    extents.set(node.id,Math.max(breadth,occupied));
    rows[i].occupied = occupied;
  }
  const levels = [down ? root.y : root.x], centers = new Map([[root.id,down ? rows[0].rect.cx : rows[0].rect.cy]]);
  for (let d=1;d<levelSizes.length;d++) levels[d] = levels[d-1]+levelSizes[d-1]+levelGap;
  return rows.map(({node,depth,breadth,kids,occupied}) => {
    const center = centers.get(node.id);
    let start = center-occupied/2;
    for (const kid of kids){
      const extent = extents.get(kid.id);
      centers.set(kid.id,start+extent/2);
      start += extent+siblingGap;
    }
    if (!depth) return {node,x:root.x,y:root.y};
    return {node,x:down ? center-breadth/2 : levels[depth],y:down ? levels[depth] : center-breadth/2};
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
  if (isMindMapNode(node,index) && !canAddMindMapTopics(node,index)) return false;
  const plan = driverTreePlacement(driverTreeRoot(node,index),index);
  if (!plan.some(p => p.node.pinned !== true && !organizationObjectLocked(p.node) &&
      (p.node.x !== p.x || p.node.y !== p.y))) return false;
  pushHistory();
  applyDriverTreePlacement(plan);
  render();
  return true;
}

function driverTreeHiddenNodes(){
  const hidden = hiddenCanvasNodeIds();
  for (const id of conditionalLensHiddenNodeIds()) hidden.add(id);
  return hidden;
}
function canSetTreeDirection(node, direction, index = driverTreeRenderIndex()){
  if (direction !== "down" && direction !== "right" || !node || index.byId.get(node.id) !== node ||
      !hasTreeTools(node) || isMindMapNode(node,index) || treeDirection(node,index) === direction) return false;
  const root = driverTreeRoot(node,index), hidden = driverTreeHiddenNodes();
  if (hidden.has(node.id) || hidden.has(root.id) || organizationObjectLocked(root) || organizationObjectLocked(node)) return false;
  // The root is the fixed point, so a pin there is harmless. Reject a partial
  // rotation that would strand a fixed descendant or mutate a locked branch.
  const pending = [...treeChildren(root,index)];
  while (pending.length){
    const child = pending.pop();
    if (child.pinned === true || organizationObjectLocked(child) ||
        organizationObjectLocked(index.parentEdges.get(child.id))) return false;
    for (const kid of treeChildren(child,index)) pending.push(kid);
  }
  return true;
}
function setTreeDirection(node, direction){
  const index = driverTreeIndex();
  if (!canSetTreeDirection(node,direction,index)) return false;
  const root = driverTreeRoot(node,index), down = direction === "down";
  pushHistory();
  root.treeRoot = true;
  root.treeDirection = direction;
  const pending = [...treeChildren(root,index)];
  while (pending.length){
    const child = pending.pop(), edge = index.parentEdges.get(child.id);
    // Keep named ports and user-chosen off-axis attachment points intact.
    if (!edge.fromPort && !edge.fromField && (!edge.fromAnchor || edge.fromAnchor === (down ? "mr" : "bc")))
      edge.fromAnchor = down ? "bc" : "mr";
    if (!edge.toPort && !edge.toField && (!edge.toAnchor || edge.toAnchor === (down ? "ml" : "tc")))
      edge.toAnchor = down ? "tc" : "ml";
    for (const kid of treeChildren(child,index)) pending.push(kid);
  }
  applyDriverTreePlacement(driverTreePlacement(root,index));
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
function driverTreeEdge(parent,child,direction = "right"){
  const e = {id:uid(), kind:"link", treeBranch:true, from:parent.id, to:child.id,
    fromAnchor:direction === "down" ? "bc" : "mr", toAnchor:direction === "down" ? "tc" : "ml", label:"", lineStyle:"solid"};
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
  const root = driverTreeRoot(parent,driverTreeIndex());
  if (root.mindMap === true) return mapInsert(parent,["New topic"],after,true)[0] || null;
  pushHistory();
  // A plain concept promoted to a tree remains a tree after its last child
  // is removed, including when the generic canvas Delete command is used.
  if (!organizationObjectLocked(root)) root.treeRoot = true;
  const n = driverTreeNode(parent.kpi ? "New driver" : "New idea",parent,parent,
    parent.kpi ? emptyDriverMetric() : null);
  const edge = driverTreeEdge(parent,n,root.treeDirection);
  const at = after ? state.edges.findIndex(e =>
    e.treeBranch === true && e.kind === "link" && e.from === parent.id && e.to === after.id) : -1;
  if (at < 0) state.edges.push(edge); else state.edges.splice(at+1,0,edge);
  state.nodes.push(n);
  delete parent.branchCollapsed;
  const index = driverTreeIndex();
  applyDriverTreePlacement(driverTreePlacement(root,index));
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
function canInsertTreeParent(node,index = driverTreeRenderIndex()){
  if (!node || index.byId.get(node.id) !== node || isMindMapNode(node,index)) return false;
  const parent = treeParent(node,index), hidden = driverTreeHiddenNodes();
  if (hidden.has(node.id) || (!parent && !hasTreeTools(node)) ||
      (parent && (hidden.has(parent.id) || organizationObjectLocked(parent)))) return false;
  // Wrapping shifts every visible level in the branch. Reject a fixed branch
  // as one operation rather than leaving some descendants at the old level.
  const pending = [node];
  while (pending.length){
    const n = pending.pop(), edge = index.parentEdges.get(n.id);
    if (n.pinned === true || organizationObjectLocked(n) || (edge && organizationObjectLocked(edge)) ||
        (n === node && edge && organizationObjectHidden(edge))) return false;
    for (const child of treeChildren(n,index)) pending.push(child);
  }
  return true;
}
function insertTreeParent(node,title){
  const index = driverTreeIndex();
  title = typeof title === "string" ? title.trim() : "";
  if (!title || title.length > 500 || !canInsertTreeParent(node,index)) return null;
  const oldParent = treeParent(node,index), root = driverTreeRoot(node,index);
  const direction = treeDirection(root,index);
  pushHistory();
  const wrapper = driverTreeNode(title,node,node,isKpiCard(node) ? emptyDriverMetric() : null);
  state.nodes.push(wrapper);
  if (oldParent){
    const incoming = index.parentEdges.get(node.id), slot = state.edges.indexOf(incoming);
    const newEdge = driverTreeEdge(oldParent,wrapper,direction);
    // Keep a named output on its original owner when inserting a level.
    if (incoming.fromPort && nodePortBinding(oldParent,incoming.fromPort,"output")){
      newEdge.fromPort = incoming.fromPort;
      delete newEdge.fromAnchor;
    }
    state.edges.splice(slot,0,newEdge);
    reparentDriverEdge(node,wrapper,index,direction);
  } else {
    wrapper.treeRoot = true;
    wrapper.treeDirection = direction;
    delete node.treeRoot;
    delete node.treeDirection;
    state.edges.push(driverTreeEdge(wrapper,node,direction));
  }
  applyDriverTreePlacement(driverTreePlacement(oldParent ? root : wrapper,driverTreeIndex()));
  driverTreeFocus(wrapper,false);
  return wrapper;
}
function moveTreeTargets(node = singleSelectedNode(), index = driverTreeRenderIndex()){
  const parent = treeParent(node,index), edge = index.parentEdges.get(node?.id);
  if (!parent || !edge || index.byId.get(node.id) !== node || node.pinned === true ||
      organizationObjectHidden(edge) || [node,parent,edge].some(object => organizationObjectLocked(object))) return [];
  const hidden = driverTreeHiddenNodes();
  if (hidden.has(node.id) || hidden.has(parent.id)) return [];
  if (isMindMapNode(node,index) && !canAddMindMapTopics(node,index)) return [];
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
/* Callers validate before opening one undo transaction. Preserve the edge
   itself when reparenting so its presentation and references survive. */
function reparentDriverEdge(node,newParent,index,direction = treeDirection(newParent,index)){
  const edge = index.parentEdges.get(node.id), oldParent = treeParent(node,index);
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
    edge.fromAnchor = direction === "down" ? "bc" : "mr";
  }
  normalizeEdgePortBindings(edge);
  delete newParent.branchCollapsed;
  return edge;
}
function moveTreeBranch(node, newParent){
  const index = driverTreeIndex();
  if (!newParent || !moveTreeTargets(node,index).includes(newParent)) return false;
  const root = driverTreeRoot(node,index), previousSide = mindMapSide(node,index);
  pushHistory();
  reparentDriverEdge(node,newParent,index);
  const updated = driverTreeIndex();
  if (root.mindMap === true){
    // Promoting to the center keeps the topic on its original side. Moving
    // under another topic makes the entire branch inherit that topic's wing.
    if (newParent === root) node.mindMapSide = previousSide;
    else delete node.mindMapSide;
    mapOrientBranch(node,mindMapSide(node,updated),updated);
  }
  applyDriverTreePlacement(driverTreePlacement(root,updated));
  driverTreeFocus(node,false);
  return true;
}
function treeStructureActions(node, index = driverTreeRenderIndex()){
  const actions = {up:false,down:false,indent:false,outdent:false};
  const parent = treeParent(node,index), edge = index.parentEdges.get(node?.id);
  if (!parent || !edge || index.byId.get(node.id) !== node || isMindMapNode(node,index)) return actions;
  const hidden = driverTreeHiddenNodes();
  const writable = n => !!n && !hidden.has(n.id) && !organizationObjectLocked(n);
  const edgeWritable = e => !!e && !organizationObjectLocked(e) && !organizationObjectHidden(e);
  if (node.pinned === true || !writable(node) || !writable(parent) || !edgeWritable(edge)) return actions;
  const siblings = treeChildren(parent,index), pos = siblings.indexOf(node);
  const prev = siblings[pos-1], next = siblings[pos+1], grand = treeParent(parent,index);
  const reorderable = n => writable(n) && n.pinned !== true && edgeWritable(index.parentEdges.get(n.id));
  const eligibleParent = n => writable(n) && (!node.semanticId || n.semanticId !== node.semanticId);
  actions.up = reorderable(prev);
  actions.down = reorderable(next);
  actions.indent = eligibleParent(prev);
  actions.outdent = eligibleParent(grand);
  return actions;
}
function editTreeStructure(node,action){
  const index = driverTreeIndex();
  if (treeStructureActions(node,index)[action] !== true) return false;
  const parent = treeParent(node,index), root = driverTreeRoot(node,index);
  const siblings = treeChildren(parent,index), pos = siblings.indexOf(node);
  const edge = index.parentEdges.get(node.id);
  pushHistory();
  if (action === "up" || action === "down"){
    // Swap just the two sibling slots. Other edges keep their rendering order.
    const target = siblings[pos+(action === "up" ? -1 : 1)];
    const a = state.edges.indexOf(edge), b = state.edges.indexOf(index.parentEdges.get(target.id));
    [state.edges[a],state.edges[b]] = [state.edges[b],state.edges[a]];
  } else {
    const nextParent = action === "indent" ? siblings[pos-1] : treeParent(parent,index);
    const after = action === "indent" ? treeChildren(nextParent,index).at(-1) : parent;
    reparentDriverEdge(node,nextParent,index);
    if (after){
      state.edges.splice(state.edges.indexOf(edge),1);
      state.edges.splice(state.edges.indexOf(index.parentEdges.get(after.id))+1,0,edge);
    }
  }
  applyDriverTreePlacement(driverTreePlacement(root,driverTreeIndex()));
  driverTreeFocus(node,false);
  return true;
}
function toggleTreeBranch(node = singleSelectedNode()){
  if (!node || node.type !== "concept" || !organizationCanMutateObject(node)) return false;
  const index = driverTreeIndex();
  if (!treeChildren(node,index).length) return false;
  if (isMindMapNode(node,index) && !canAddMindMapTopics(node,index)) return false;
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
  positionNewTree(nodes,point);
  state.nodes.push(...nodes);
  state.edges.push(...edges);
  setSelection("node",nodes[0].id);
  render();
  fitNewTree(nodes);
  announce("Added a revenue driver tree. Select a card to edit its metric or add a driver.");
  return nodes[0];
}
