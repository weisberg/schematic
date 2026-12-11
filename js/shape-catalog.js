"use strict";

/* One insertion catalog for the ribbon and canvas menus. Keep the document's
   shape IDs (and their order) canonical; the labels and aliases here are UI. */
const SHAPE_LIBRARY_ITEMS = (() => {
  const aliases = {
    process:"concept idea node rounded rectangle step action task",
    rectangle:"box sharp corners rect",
    decision:"diamond branch condition choice question yes no",
    terminator:"terminator terminal start end stop pill capsule oval",
    data:"data input output i/o io parallelogram",
    document:"document page paper file report wave",
    manualInput:"manual input user entry keyboard",
    triangle:"three sided polygon",
    circle:"round ellipse connector",
    square:"four equal sides box"
  };
  const labels = {terminator:"Start / end", data:"Data"};
  const item = (id,label,group,keywords) => Object.freeze({id,label,group,keywords});
  return Object.freeze([
    ...FLOWCHART_SHAPES.map(([id,label]) => item(id,labels[id] || label,"Shapes",aliases[id] || "")),
    item("text","Text","Content","plain text box heading label annotation title"),
    item("status","Status","Content","progress indicator task state"),
    item("kpi","KPI card","Content","metric indicator driver tree trend sparkline revenue performance mind map"),
    item("note","Rich note","Content","formatted text notes markdown"),
    item("table","Table","Content","database entity schema sql fields data model"),
    item("todo","To-do list","Content","todo to do checklist list tasks checkbox"),
    item("frame","Frame","Containers","area group section container"),
    item("horizontalLane","Horizontal swimlane","Containers","horizontal lane swim lane row"),
    item("verticalLane","Vertical swimlane","Containers","vertical lane swim lane column")
  ]);
})();

function createLibraryItem(id, point = viewCenter()){
  if (!SHAPE_LIBRARY_ITEMS.some(item => item.id === id)) return null;
  // Set the variant before addNodeCentered measures it. A single undo step
  // owns insertion, sizing, selection and the original editable title.
  if (FLOWCHART_SHAPE_SET.has(id)) return addNodeCentered("concept",point,{shape:id});
  if (id === "kpi") return addKpiRoot(point);
  if (id === "horizontalLane" || id === "verticalLane")
    return addNodeCentered("swimlane",point,{orientation:id === "horizontalLane" ? "horizontal" : "vertical"});
  return addNodeCentered(id,point);
}

/* Detached SVGs also work offline. The first path is the silhouette, the
   second its interior marks. Both inherit their ink from the host control. */
const SHAPE_LIBRARY_GLYPHS = {
  process:["M8 6H40Q44 6 44 10V22Q44 26 40 26H8Q4 26 4 22V10Q4 6 8 6Z"],
  rectangle:["M4 6H44V26H4Z"],
  decision:["M24 3L45 16 24 29 3 16Z"],
  terminator:["M14 6H34A10 10 0 0 1 34 26H14A10 10 0 0 1 14 6Z"],
  data:["M12 6H45L36 26H3Z"],
  document:["M6 4H34L42 12V25C30 18 19 32 6 25Z","M34 4V12H42"],
  manualInput:["M5 11L43 4V26H5Z"],
  triangle:["M24 3L44 27H4Z"],
  circle:["M24 3A13 13 0 1 1 24 29A13 13 0 1 1 24 3Z"],
  square:["M12 4H36V28H12Z"],
  kpi:["M7 4H41Q44 4 44 7V25Q44 28 41 28H7Q4 28 4 25V7Q4 4 7 4Z","M9 10H21M9 17H17M22 22L28 17L32 19L39 12"],
  text:["","M6 26L14 6H17L25 26M10 18H21M31 13C39 9 42 14 42 18V26M42 18C28 16 26 27 35 26Q38 26 42 22"],
  status:["M8 6H40Q44 6 44 10V22Q44 26 40 26H8Q4 26 4 22V10Q4 6 8 6Z",
    "M30 7V25M10 16H23M37 13A3 3 0 1 1 37 19A3 3 0 1 1 37 13Z"],
  note:["M8 4H33L40 11V28H8Z","M33 4V11H40M13 14H32M13 18H34M13 22H25"],
  table:["M5 4H43V28H5Z","M5 11H43M5 17H43M5 22H43M18 11V28"],
  todo:["","M5 5H15V15H5ZM7.5 9.5L10 12 14 7M21 10H43M5 19H15V29H5ZM21 24H36"],
  frame:["M4 6H44V27H4Z","M5 7H19V12H5"],
  horizontalLane:["M3 7H45V25H3Z","M11 7V25"],
  verticalLane:["M11 3H37V29H11Z","M11 9H37"]
};
function shapeLibraryIcon(id){
  const svg = el("svg", {class:"shape-glyph",viewBox:"0 0 48 32",width:48,height:32,
    "aria-hidden":"true",focusable:"false",stroke:"currentColor","stroke-width":1.6,
    "stroke-linejoin":"round","stroke-linecap":"round"});
  const [outline,marks] = SHAPE_LIBRARY_GLYPHS[id] || [];
  if (outline) el("path", {d:outline,fill:"var(--shape-glyph-fill, transparent)"}, svg);
  if (marks) el("path", {d:marks,fill:"none"}, svg);
  return svg;
}
