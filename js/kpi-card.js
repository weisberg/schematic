"use strict";

/* KPI cards are ordinary connectable concepts with optional metric data. */
function isKpiCard(n){
  return !!n && n.type === "concept" && !!n.kpi && typeof n.kpi === "object" && !Array.isArray(n.kpi);
}
function normalizeKpi(raw){
  raw = raw && typeof raw === "object" ? raw : {};
  const finite = value => {
    if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  };
  const value = typeof raw.value === "string" || typeof raw.value === "number" && Number.isFinite(raw.value)
    ? String(raw.value).trim().slice(0,80) : "";
  const series = [];
  if (Array.isArray(raw.series)){
    for (let i=raw.series.length-1; i>=0 && series.length<120; i--){
      const point = finite(raw.series[i]);
      if (point !== null) series.push(point);
    }
    series.reverse();
  }
  return {value, change:finite(raw.change), series, direction:raw.direction === "down" ? "down" : "up"};
}

const KPI_CARD_FONT = "Archivo, sans-serif";
function kpiCardLayout(n){
  const w = manualNodeWidth(n) ?? 200;
  const fixedHeight = manualNodeHeight(n);
  const titleSize = Math.min(conceptFont(n), fixedHeight == null ? 48 : Math.max(9, fixedHeight*.24));
  const pad = w < 130 ? 9 : 15;
  const font = `600 ${titleSize}px ${KPI_CARD_FONT}`;
  const titleWidth = Math.max(16,w-pad-52);
  const lines = limitedWrappedLines(n.title || "Untitled metric",font,titleWidth,
    fixedHeight != null && fixedHeight < 95 ? 1 : 2);
  const valueSize = Math.min(Math.round(titleSize*2),fixedHeight == null ? 72 : Math.max(12,fixedHeight*.38));
  const titleY = titleSize+5, titleStep = titleSize*1.2;
  const titleBottom = titleY + (lines.length-1)*titleStep;
  const valueY = titleBottom + valueSize + 5;
  const stacked = w < 150;
  const h = fixedHeight ?? Math.max(96,Math.ceil(valueY + 42 + (stacked ? 26 : 0)));
  return {w,h,pad,lines,titleWidth,titleSize,titleY,titleStep,valueSize,valueY,stacked};
}
function kpiCardSize(n){
  const {w,h} = kpiCardLayout(n);
  return {w,h};
}
function kpiText(g,x,y,value,attrs){
  const elem = el("text",{x,y,"font-family":KPI_CARD_FONT,"pointer-events":"none",...attrs},g);
  elem.textContent = value;
  return elem;
}
function kpiChangeLabel(value){
  if (value === 0) return "0%";
  const abs = Math.abs(value);
  const formatted = abs < .01 ? "<0.01" : abs >= 1e6 ? abs.toExponential(1) :
    String(Math.round(abs*100)/100);
  return (value < 0 ? "−" : "+")+formatted+"%";
}
function kpiTrendColors(good,dark){
  if (good == null) return dark ? {ink:"#B4C2D2",bg:"#283544"} : {ink:"#526172",bg:"#EDF1F5"};
  if (good) return dark ? {ink:"#88DFBA",bg:"#1E3E35"} : {ink:"#156347",bg:"#DEF3E7"};
  return dark ? {ink:"#FFB2A8",bg:"#4D3034"} : {ink:"#983C39",bg:"#FAE8E6"};
}
function drawKpiSparkline(g,series,x,y,w,h,color){
  if (!series.length || w < 12 || h < 7) return;
  // Scale first so opposite-signed values near Number.MAX_VALUE do not overflow.
  const scale = Math.max(...series.map(Math.abs)) || 1;
  const scaled = series.map(v => v/scale);
  const lo = Math.min(...scaled), hi = Math.max(...scaled);
  const pts = scaled.map((v,i) => [
    x+(scaled.length===1 ? w/2 : w*i/(scaled.length-1)), y+(hi===lo ? h/2 : h*(1-(v-lo)/(hi-lo)))]);
  const path = pts.map(([px,py],i) => `${i?"L":"M"}${px.toFixed(2)},${py.toFixed(2)}`).join(" ");
  const spark = el("g",{"data-kpi-sparkline":"1","pointer-events":"none"},g);
  if (pts.length > 1){
    el("path",{d:`${path} V${y+h+2} H${x} Z`,fill:color,"fill-opacity":".12"},spark);
    el("path",{d:path,fill:"none",stroke:color,"stroke-width":1.7,
      "stroke-linecap":"round","stroke-linejoin":"round"},spark);
  }
  const [cx,cy] = pts[pts.length-1];
  el("circle",{cx,cy,r:2.2,fill:color},spark);
}
function drawKpiCard(g,n,selected,t){
  const {w,h,pad,lines,titleSize,titleY,titleStep,valueSize,valueY,stacked} = kpiCardLayout(n);
  const {value,change,series,direction} = normalizeKpi(n.kpi);
  const fill = n.color || t.tableFill;
  const ink = n.fontColor || autoInk(fill,t);
  const root = !treeParent(n);
  const dark = relativeLuminance(normalizeHex(fill) || t.tableFill) < .1791;
  const defaultLine = dark ? "#566679" : "#B9C4D0";
  // The comparison can refer to a different period than the plotted history.
  // Color each by its own movement; stationary series and zero changes stay neutral.
  const favorable = delta => !delta ? null : (delta>0)===(direction!=="down");
  const {ink:badgeInk,bg} = kpiTrendColors(favorable(change),dark);
  const movement = series.length > 1 ? series[series.length-1]-series[0] : 0;
  const sparkInk = kpiTrendColors(favorable(movement),dark).ink;
  const label = change == null ? "" : kpiChangeLabel(change);
  const description = [n.title || "Untitled metric",value || "No value",
    label && `Change: ${label}`, series.length && `Trend: ${series.length} observations, ${series[0]} to ${series[series.length-1]}`]
    .filter(Boolean).join(". ");
  g.setAttribute("data-kpi-card","1");
  g.setAttribute("aria-label",description);
  el("title",{},g).textContent = description;
  el("rect",{width:w,height:h,rx:9,fill,stroke:selected || root ? t.accent : defaultLine,
    "stroke-width":selected ? 2.4 : root ? 1.5 : 1.2,"data-node-outline":"1","data-node-fill":"1"},g);
  if (root) el("path",{d:`M2.5 9 V${h-9}`,fill:"none",stroke:t.accent,
    "stroke-width":3,"stroke-linecap":"round"},g);
  lines.forEach((line,i) => kpiText(g,pad,titleY+i*titleStep,line,{fill:ink,"fill-opacity":.82,
    "font-size":titleSize,"font-weight":600,"data-kpi-title":"1"}));
  const displayValue = value || "—";
  const valueWidth = w-pad*2-3;
  const valueFont = `700 ${valueSize}px ${KPI_CARD_FONT}`;
  const fitted = Math.min(valueSize,Math.max(11,valueSize*valueWidth/Math.max(1,textW(displayValue,valueFont))));
  const valueText = truncate(displayValue,valueWidth,`700 ${fitted}px ${KPI_CARD_FONT}`);
  const baseline = Math.min(valueY,h-4);
  kpiText(g,pad,baseline,valueText,{fill:ink,"font-weight":700,"font-size":fitted,"data-kpi-value":"1"});

  if (baseline+20 < h){
    const cy = stacked ? baseline+16 : h-19;
    let badgeW = 0;
    if (label){
      const badgeSize = 11, mark = change!==0 ? 12 : 0;
      const room = w-2*pad;
      const short = truncate(label,Math.max(12,room-14-mark),`700 ${badgeSize}px ${KPI_CARD_FONT}`);
      badgeW = Math.min(room,textW(short,`700 ${badgeSize}px ${KPI_CARD_FONT}`)+14+mark);
      const badge = el("g",{"data-kpi-change":"1"},g);
      el("rect",{x:pad,y:cy-9,width:badgeW,height:18,rx:5,fill:bg},badge);
      if (mark){
        const x=pad+7,y=cy+(change>0 ? 3 : -3),d=change>0 ? -1 : 1;
        el("path",{d:`M${x},${y} l7,${d*6} m-4,0 h4 v${-d*4}`,fill:"none",
          stroke:badgeInk,"stroke-width":1.3,"stroke-linecap":"round","stroke-linejoin":"round"},badge);
      }
      kpiText(badge,pad+7+mark,cy+3.7,short,{fill:badgeInk,"font-weight":700,"font-size":badgeSize});
    }
    const sparkW = Math.min(72,w-2*pad-(stacked ? 0 : badgeW+(badgeW ? 10 : 0)));
    if (!stacked || !label || cy+22 < h)
      drawKpiSparkline(g,series,w-pad-sparkW,h-29,sparkW,17,sparkInk);
  }
}
function drawKpiControls(g,n,r,t){
  const control = (action,x,y,label,expanded) => {
    const button = el("g",{"data-driver-action":action,"data-driver-node":n.id,
      transform:`translate(${x},${y})`,role:"button",tabindex:"0",cursor:"pointer",
      "aria-label":label,...(expanded == null ? {} : {"aria-expanded":String(expanded)})},g);
    el("title",{},button).textContent = label;
    el("circle",{r:12,fill:"transparent"},button);
    if (action==="add") el("circle",{r:8.5,fill:t.panel,stroke:t.accent,"stroke-width":1.2},button);
    const glyph = action==="add" ? "M-3.3 0 H3.3 M0 -3.3 V3.3" : action==="edit" ?
      "M-4 4 L-3.3 1.3 L2.2 -4.2 Q2.8 -4.8 3.4 -4.2 L4.2 -3.4 Q4.8 -2.8 4.2 -2.2 L-1.3 3.3 Z M1.4 -3.4 L3.4 -1.4" :
      expanded ? "M1.5 -3 L-1.5 0 L1.5 3" : "M-1.5 -3 L1.5 0 L-1.5 3";
    el("path",{d:glyph,fill:"none",
      stroke:action==="add" ? t.accent : autoInk(n.color || t.tableFill,t),
      "stroke-opacity":action==="add" ? 1 : .62,"stroke-width":action==="edit" ? 1.25 : 1.5,
      "stroke-linecap":"round","stroke-linejoin":"round"},button);
  };
  const title = n.title || "Untitled metric";
  const hasChildren = treeChildren(n).length>0;
  control("edit",r.w-(hasChildren ? 38 : 16),16,`Edit metric ${title}`);
  control("add",r.w,r.h/2,`Add driver to ${title}`);
  if (hasChildren) control("toggle",r.w-16,16,
    `${n.branchCollapsed ? "Expand" : "Collapse"} drivers of ${title}`,!n.branchCollapsed);
}
