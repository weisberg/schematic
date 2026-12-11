"use strict";

// A map is an explicit page appearance, not a guess based on nearby links.
// Only primary topics store a side; all their descendants inherit it.
const MIND_MAP_CAPTURE_MAX = 200, MIND_MAP_TOPIC_MAX = 500;
const MAP_LEVEL_GAP = 68, MAP_TOPIC_GAP = 22;

function isMindMapNode(node,index = driverTreeRenderIndex()){
  return !!node && index.byId.get(node.id) === node && driverTreeRoot(node,index).mindMap === true;
}
function mindMapPrimary(node,index){
  let parent, primary = node;
  while ((parent = treeParent(primary,index))){
    if (!treeParent(parent,index)) return parent.mindMap === true ? primary : null;
    primary = parent;
  }
  return null;
}
function mindMapSide(node,index = driverTreeRenderIndex()){
  if (!node || index.byId.get(node.id) !== node) return null;
  const primary = mindMapPrimary(node,index);
  return primary ? (primary.mindMapSide === "left" ? "left" : "right") : null;
}
function mapOpposite(side){ return side === "left" ? "right" : "left"; }
function mapMeasure(root,index){
  const rows = new Map(), pending = [root];
  while (pending.length){
    const n = pending.pop(), kids = n.branchCollapsed ? [] : treeChildren(n,index);
    rows.set(n.id,{rect:nodeRect(n),kids});
    for (const child of kids) pending.push(child);
  }
  for (const row of [...rows.values()].reverse()){
    row.span = mapStackHeight(row.kids,rows);
    row.height = Math.max(row.rect.h,row.span);
  }
  return rows;
}
function mapStackHeight(nodes,rows){
  return nodes.reduce((sum,n) => sum + rows.get(n.id).height,0) +
    MAP_TOPIC_GAP * Math.max(0,nodes.length-1);
}
function mindMapPlacement(root,index,sides = null,rows = mapMeasure(root,index)){
  const center = rows.get(root.id).rect, result = [{node:root,x:root.x,y:root.y}];
  const primary = rows.get(root.id).kids;
  for (const side of ["right","left"]){
    const topics = primary.filter(n => (sides?.get(n.id) || n.mindMapSide || "right") === side);
    const levels = [side === "right" ? center.x+center.w+MAP_LEVEL_GAP : center.x-MAP_LEVEL_GAP];
    const widths = [], ordered = [];
    function addStack(kids,cy,span,depth){
      let y = cy-span/2;
      for (const n of kids){
        const r = rows.get(n.id);
        ordered.push({n,cy:y+r.height/2,depth});
        widths[depth] = Math.max(widths[depth] || 0,r.rect.w);
        y += r.height+MAP_TOPIC_GAP;
      }
    }
    addStack(topics,center.cy,mapStackHeight(topics,rows),0);
    for (let i=0;i<ordered.length;i++){
      const {n,cy,depth} = ordered[i], row = rows.get(n.id);
      addStack(row.kids,cy,row.span,depth+1);
    }
    for (let i=1;i<widths.length;i++)
      levels[i] = levels[i-1]+(side === "right" ? 1 : -1)*(widths[i-1]+MAP_LEVEL_GAP);
    for (const {n,cy,depth} of ordered){
      const {w,h} = rows.get(n.id).rect;
      result.push({node:n,x:side === "right" ? levels[depth] : levels[depth]-w,y:cy-h/2});
    }
  }
  return result;
}

// Side changes adjust only normal branch attachments. A named port, field,
// or custom attachment on a different axis is the author's choice.
function mapOrientLink(edge,side,fromDown = false){
  if (!edge.fromPort && !edge.fromField && (!edge.fromAnchor || ["ml","mr"].includes(edge.fromAnchor) ||
      (fromDown && edge.fromAnchor === "bc"))) edge.fromAnchor = side === "left" ? "ml" : "mr";
  if (!edge.toPort && !edge.toField && (!edge.toAnchor || ["ml","mr"].includes(edge.toAnchor) ||
      (fromDown && edge.toAnchor === "tc"))) edge.toAnchor = side === "left" ? "mr" : "ml";
}
function mapOrientBranch(primary,side,index,fromDown = false){
  const pending = [primary];
  while (pending.length){
    const node = pending.pop();
    mapOrientLink(index.parentEdges.get(node.id),side,fromDown);
    for (const kid of treeChildren(node,index)) pending.push(kid);
  }
}

// Relayout can affect both wings. If a map contains spatially protected
// content, do not perform a partial operation that could overlap that content.
// Folded topics are fine: their side still matters when they are expanded.
// A render's tools ask about the same root many times; mutations ALWAYS
// pass a fresh index, so this snapshot cache never authorizes a later edit.
const mapPermissionSnapshots = new WeakMap();
function mapWritable(node,index,{convert = false} = {}){
  if (!node || index.byId.get(node.id) !== node) return false;
  const root = driverTreeRoot(node,index);
  if (convert ? root.mindMap === true : root.mindMap !== true) return false;
  // When opening a folded topic, its descendants will still be laid out;
  // the selected topic itself must not be inside somebody else's fold.
  for (let parent = treeParent(node,index); parent; parent = treeParent(parent,index))
    if (parent.branchCollapsed === true) return false;
  const org = organizationEffectiveEvaluation();
  let snapshot = mapPermissionSnapshots.get(index);
  if (!snapshot || snapshot.org !== org){
    snapshot = {org,hiddenByFrame:collapsedFrameHiddenNodeIds(),lens:conditionalLensHiddenNodeIds(),roots:new Map()};
    mapPermissionSnapshots.set(index,snapshot);
  }
  if (snapshot.roots.has(root.id)) return snapshot.roots.get(root.id);
  const pending = [root];
  while (pending.length){
    const n = pending.pop(), edge = index.parentEdges.get(n.id);
    if (org.lockedNodeIds.has(n.id) || org.hiddenNodeIds.has(n.id) || snapshot.hiddenByFrame.has(n.id) || snapshot.lens.has(n.id) ||
        (n.pinned === true && (n !== root || convert)) || (convert && isKpiCard(n)) ||
        (edge && (org.lockedEdgeIds.has(edge.id) || org.hiddenEdgeIds.has(edge.id) || edge.routeMode === "locked"))){
      snapshot.roots.set(root.id,false);
      return false;
    }
    for (const child of treeChildren(n,index)) pending.push(child);
  }
  snapshot.roots.set(root.id,true);
  return true;
}
function canAddMindMapTopics(node,index = driverTreeRenderIndex()){
  return mapWritable(node,index);
}
function canConvertToMindMap(node,index = driverTreeRenderIndex()){
  return mapWritable(node,index,{convert:true});
}
function canFlipMindMapBranch(node,index = driverTreeRenderIndex()){
  return !!treeParent(node,index) && mapWritable(node,index);
}
function canBalanceMindMap(node,index = driverTreeRenderIndex()){
  if (!isMindMapNode(node,index)) return false;
  const root = driverTreeRoot(node,index);
  return !root.branchCollapsed && !!treeChildren(root,index).length && mapWritable(node,index);
}
function mapCurrentLoads(root,index,rows){
  const load = {left:0,right:0};
  for (const n of treeChildren(root,index)){
    const side = n.mindMapSide === "left" ? "left" : "right";
    load[side] += (rows.get(n.id)?.height ?? nodeRect(n).h)+MAP_TOPIC_GAP;
  }
  return load;
}
function mapLighter(load,tie = "right"){
  return load.left === load.right ? tie : load.left < load.right ? "left" : "right";
}
function mapBalancedSides(root,index,rows){
  const primary = [...treeChildren(root,index)];
  const height = n => rows.get(n.id)?.height ?? nodeRect(n).h;
  // Largest subtrees first, preserving author order within each wing and
  // existing side on ties. Repeating Balance on the result is idempotent.
  primary.sort((a,b) => height(b)-height(a));
  const sides = new Map(), load = {left:0,right:0};
  for (const n of primary){
    const side = mapLighter(load,n.mindMapSide === "left" ? "left" : "right");
    sides.set(n.id,side);
    load[side] += height(n)+MAP_TOPIC_GAP;
  }
  return sides;
}
function newMindMap(point = viewCenter()){
  if (!driverTreeActiveLayerWritable() || !point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  pushHistory();
  const root = driverTreeNode("Central idea",point,null,null);
  root.treeRoot = true; root.mindMap = true;
  root.shape = "terminator"; root.fontSize = 18;
  // Reserve room for two generations on either side of a new center. Otherwise
  // a map started next to a tree grows straight back over it on the first paste.
  positionNewTree([root],point,{gutterX:2*(nodeRect(root).w+MAP_LEVEL_GAP),gutterY:3*(nodeRect(root).h+MAP_TOPIC_GAP)});
  state.nodes.push(root);
  driverTreeFocus(root,true);
  return root;
}
function convertToMindMap(node = singleSelectedNode()){
  const index = driverTreeIndex();
  if (!canConvertToMindMap(node,index)) return false;
  const root = driverTreeRoot(node,index), down = root.treeDirection === "down";
  const rows = mapMeasure(root,index), sides = mapBalancedSides(root,index,rows);
  pushHistory();
  root.mindMap = true; root.treeRoot = true; delete root.treeDirection;
  for (const n of treeChildren(root,index)){
    n.mindMapSide = sides.get(n.id);
    mapOrientBranch(n,n.mindMapSide,index,down);
  }
  applyDriverTreePlacement(mindMapPlacement(root,index,sides,rows));
  driverTreeFocus(node,false);
  return true;
}
function mapInsert(parent,titles,after = null,edit = false){
  const index = driverTreeIndex();
  if (!canAddMindMapTopics(after || parent,index) || (after && treeParent(after,index) !== parent) ||
      !Array.isArray(titles) || !titles.length ||
      titles.length > MIND_MAP_CAPTURE_MAX || titles.some(t => typeof t !== "string" || !t.trim() ||
        /[\r\n]/.test(t) || t.trim().length > MIND_MAP_TOPIC_MAX)) return [];
  const root = driverTreeRoot(parent,index), inherited = mindMapSide(parent,index);
  const sameWing = after && mindMapSide(after,index), palette = conceptColors(), added = [], edges = [];
  const at = after ? state.edges.indexOf(index.parentEdges.get(after.id))+1 : state.edges.length;
  pushHistory();
  delete parent.branchCollapsed;
  const load = parent === root ? mapCurrentLoads(root,index,mapMeasure(root,index)) : null;
  for (const title of titles){
    const n = driverTreeNode(title.trim(),parent,parent,null);
    const side = inherited || sameWing || mapLighter(load);
    if (parent === root){
      n.mindMapSide = side;
      // A new main topic begins a color family; its children inherit it.
      if (palette.length) n.color = palette[(treeChildren(root,index).length+added.length+1) % palette.length];
      load[side] += nodeRect(n).h+MAP_TOPIC_GAP;
    }
    const edge = driverTreeEdge(parent,n);
    mapOrientLink(edge,side);
    added.push(n); edges.push(edge);
  }
  state.nodes.push(...added);
  state.edges.splice(at,0,...edges);
  applyDriverTreePlacement(mindMapPlacement(root,driverTreeIndex()));
  driverTreeFocus(edit ? added[0] : parent,edit);
  return added;
}
function addMindMapChild(node = singleSelectedNode()){
  return mapInsert(node,["New topic"],null,true)[0] || null;
}
function addMindMapSibling(node = singleSelectedNode()){
  return mapInsert(treeParent(node,driverTreeIndex()),["New topic"],node,true)[0] || null;
}
function addMindMapIdeas(node,titles){ return mapInsert(node,titles); }
function flipMindMapBranch(node = singleSelectedNode()){
  const index = driverTreeIndex();
  if (!canFlipMindMapBranch(node,index)) return false;
  const primary = mindMapPrimary(node,index), side = mapOpposite(mindMapSide(primary,index));
  pushHistory();
  primary.mindMapSide = side;
  mapOrientBranch(primary,side,index);
  applyDriverTreePlacement(mindMapPlacement(driverTreeRoot(primary,index),index));
  driverTreeFocus(node,false);
  return true;
}
function balanceMindMap(node = singleSelectedNode()){
  const index = driverTreeIndex();
  if (!canBalanceMindMap(node,index)) return false;
  const root = driverTreeRoot(node,index), rows = mapMeasure(root,index);
  const sides = mapBalancedSides(root,index,rows), plan = mindMapPlacement(root,index,sides,rows);
  const changed = treeChildren(root,index).filter(n => (n.mindMapSide || "right") !== sides.get(n.id));
  if (!changed.length && !plan.some(({node:n,x,y}) => n.x !== x || n.y !== y)) return false;
  pushHistory();
  for (const n of changed){
    n.mindMapSide = sides.get(n.id);
    mapOrientBranch(n,n.mindMapSide,index);
  }
  applyDriverTreePlacement(plan);
  driverTreeFocus(node,false);
  return true;
}
