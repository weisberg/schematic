"use strict";

/* Outlines describe hierarchy, never diagram coordinates or arbitrary links.
   Duplicate titles are intentional: positions in the outline, not names,
   identify parents. Build a complete, validated plan before allocating IDs. */
const TREE_OUTLINE_LIMITS = Object.freeze({rows:500, levels:32, title:500, characters:320000});
const TREE_OUTLINE_MARKER = /^(?:[-*+•]|\d+[.)])(?:\s+|$)/u;

function parseTreeOutline(text, {append = false, literal = false} = {}){
  const fail = (error,line = null) => ({ok:false, rows:[], error, line});
  if (typeof text !== "string" || !text.trim()) return fail("Enter a title for at least one node.");
  if (text.length > TREE_OUTLINE_LIMITS.characters) return fail("This outline is too large to import at once.");
  if (literal){
    const title = text.trim();
    if (/[\r\n]/.test(title)) return fail("Enter a single node name on one line.",1);
    if (title.length > TREE_OUTLINE_LIMITS.title) return fail("Use at most 500 characters for the title.",1);
    return {ok:true, rows:[{depth:0,title}], error:"", line:null};
  }
  const lines = text.replace(/^\uFEFF/,"").split(/\r\n?|\n/);
  const rows = [];
  let baseline = null, spaceUnit = 0, lastDepth = -1;
  for (let i=0; i<lines.length; i++){
    const line = lines[i];
    if (!line.trim()) continue;
    const indent = line.match(/^[ \t]*/)[0];
    // Text copied out of a nested list may already have an outer indent.
    // Strip exactly that common prefix, not the meaningful inner levels.
    if (baseline === null) baseline = indent;
    if (!indent.startsWith(baseline)) return fail("Indent this line relative to the first node.",i+1);
    const nested = indent.slice(baseline.length);
    const tabs = nested.length - nested.replace(/\t/g,"").length;
    const spaces = nested.length - tabs;
    if (spaces && !spaceUnit){
      if (spaces !== 2 && spaces !== 4) return fail("Use two or four spaces, or one tab, for each level.",i+1);
      spaceUnit = spaces;
    }
    if (spaces && spaces % spaceUnit !== 0)
      return fail(`Inconsistent indentation. Use ${spaceUnit} spaces or one tab per level.`,i+1);
    const depth = tabs + (spaces ? spaces/spaceUnit : 0);
    if (depth > lastDepth+1) return fail("A level was skipped. Indent only one level below the preceding node.",i+1);
    if (depth >= TREE_OUTLINE_LIMITS.levels) return fail("Use at most 32 levels in one outline.",i+1);
    if (!append && rows.length && depth === 0)
      return fail("A new tree needs one root. Indent this line beneath it.",i+1);
    let title = line.slice(indent.length).trim();
    if (title.startsWith("\\") && (title[1] === "\\" || TREE_OUTLINE_MARKER.test(title.slice(1))))
      title = title.slice(1);
    else title = title.replace(TREE_OUTLINE_MARKER,"").trim();
    if (!title) return fail("Give this node a title after its list marker.",i+1);
    if (title.length > TREE_OUTLINE_LIMITS.title) return fail("Use at most 500 characters for a node title.",i+1);
    if (rows.length === TREE_OUTLINE_LIMITS.rows) return fail("Add at most 500 nodes at a time.",i+1);
    rows.push({depth,title});
    lastDepth = depth;
  }
  return {ok:true, rows, error:"", line:null};
}

// A new tree is placed as a unit. Leave room for existing items and do not
// move them, even if a pasted hierarchy is much wider than the viewport.
function positionNewTree(nodes,point,{gutterX=0,gutterY=0} = {}){
  const bounds = documentBounds(nodes);
  if (!bounds) return;
  const pad = 64;
  const w = bounds.w+2*gutterX, h = bounds.h+2*gutterY;
  let left = point.x-w/2;
  const top = point.y-h/2;
  const neighbors = [];
  for (const node of state.nodes){
    const r = nodeVisualRect(node);
    if (r.y < top+h+pad && r.y+r.h > top-pad && r.x+r.w+pad > left) neighbors.push(r);
  }
  // Skip only obstructing neighbors. A distant island of existing content
  // must not push a new tree thousands of pixels past a perfectly usable gap.
  neighbors.sort((a,b) => a.x-b.x);
  for (const r of neighbors){
    if (r.x >= left+w+pad) break;
    left = Math.max(left,r.x+r.w+pad);
  }
  for (const node of nodes){ node.x += left+gutterX-bounds.x; node.y += top+gutterY-bounds.y; }
}
function fitNewTree(nodes){
  const bounds = documentBounds(nodes), b = board.getBoundingClientRect();
  if (!bounds || !b.width || !b.height) return;
  view.k = Math.max(.2,Math.min(1.25,(b.width-64)/bounds.w,(b.height-64)/bounds.h));
  view.x = b.width/2-bounds.cx*view.k;
  view.y = b.height/2-bounds.cy*view.k;
  // At the minimum zoom a large outline cannot always fit. Keep its root in
  // sight instead of opening on an arbitrary, potentially empty middle.
  const first = nodeVisualRect(nodes[0]);
  const insetX = Math.min(32,b.width/4), insetY = Math.min(32,b.height/4);
  const keepVisible = (offset,start,size,viewport,inset) => Math.max(inset-start*view.k,
    Math.min(offset,viewport-inset-(start+size)*view.k));
  view.x = keepVisible(view.x,first.x,first.w,b.width,insetX);
  view.y = keepVisible(view.y,first.y,first.h,b.height,insetY);
  applyView();
}

function createTreeFromOutline(text, {parent = null, after = null, kind = "concept",
                                     direction = "right", point = null, literal = false} = {}){
  const fail = (error,line = null) => ({ok:false,root:null,added:[],error,line});
  const parsed = parseTreeOutline(text,{append:parent != null,literal});
  if (!parsed.ok) return fail(parsed.error,parsed.line);
  let root = null, insertAt = state.edges.length;
  if (parent != null){
    const index = driverTreeIndex();
    if (index.byId.get(parent.id) !== parent) return fail("Choose an existing concept or KPI card on this page.");
    if (isMindMapNode(parent,index)) return fail("Use the Mind Maps tools to add topics to a map.");
    if (!organizationCanMutateObject(parent,false)) return fail("Unlock the parent before adding branches.");
    if (driverTreeHiddenNodes().has(parent.id)) return fail("Reveal the parent before adding branches.");
    root = driverTreeRoot(parent,index);
    direction = treeDirection(root,index);
    kind = isKpiCard(parent) ? "kpi" : "concept";
    if (after != null){
      if (index.byId.get(after.id) !== after || treeParent(after,index) !== parent)
        return fail("Choose a sibling directly under the destination parent.");
      const edge = index.parentEdges.get(after.id);
      insertAt = state.edges.indexOf(edge)+1;
    }
  } else {
    if (after != null) return fail("Choose a parent before inserting a sibling.");
    if (kind !== "concept" && kind !== "kpi") return fail("Choose regular nodes or KPI cards.");
    if (direction !== "right" && direction !== "down") return fail("Choose a supported tree direction.");
    if (!driverTreeActiveLayerWritable()) return fail("Choose a visible, unlocked layer for the tree.");
  }
  point = point || (parent ? {x:parent.x,y:parent.y} : viewCenter());
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return fail("Choose a valid canvas position.");
  pushHistory();
  const added = [], edges = [], path = [];
  for (const {depth,title} of parsed.rows){
    const owner = depth ? path[depth-1] : parent;
    const node = driverTreeNode(title,point,owner,kind === "kpi" ? emptyDriverMetric() : null);
    if (owner) edges.push(driverTreeEdge(owner,node,direction));
    else {
      root = node;
      root.treeRoot = true;
      root.treeDirection = direction;
    }
    path[depth] = node;
    added.push(node);
  }
  if (!parent){
    const index = driverTreeIndex(added,edges);
    for (const {node,x,y} of driverTreePlacement(root,index)){ node.x = x; node.y = y; }
    positionNewTree(added,point);
  }
  state.nodes.push(...added);
  state.edges.splice(insertAt,0,...edges);
  if (parent){
    // Once used as a tree, a plain concept remains an editable root even if
    // its only branch is later removed with a general canvas command.
    if (!organizationObjectLocked(root)) root.treeRoot = true;
    delete parent.branchCollapsed;
    applyDriverTreePlacement(driverTreePlacement(root,driverTreeIndex()));
    driverTreeFocus(added[0],false);
  } else {
    setSelection("node",root.id);
    render();
    fitNewTree(added);
  }
  announce(`${parent ? "Added" : "Created a tree with"} ${added.length} node${added.length===1 ? "" : "s"}${parent ? " under "+parent.title : ""}.`);
  return {ok:true,root,added,error:"",line:null};
}
