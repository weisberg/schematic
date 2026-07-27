"use strict";

/* --------------------------- Seed data ---------------------------- */
function seed(){
  if (typeof defaultOrganization === "function") state.organization = defaultOrganization();
  if (typeof defaultMetadata === "function") state.metadata = defaultMetadata();
  delete state.editing;
  if (typeof organizationIsolation !== "undefined") organizationIsolation = null;
  const N = (o) => { o.id = uid(); state.nodes.push(o); return o.id; };
  const E = (from, to, kind, label, fromField, toField, options = {}) => {
    const e = {id: uid(), from, to, kind, label: label||""};
    if (fromField) e.fromField = fromField;
    if (toField)   e.toField   = toField;
    Object.assign(e, options);
    state.edges.push(e);
    return e.id;
  };

  /* Four independent panels make the starter readable at Fit: strategy and
     ports, data modeling, visual primitives, and delivery/link styling. */
  const strategy = N({type:"concept", x:70, y:155, title:"Loyalty program launch",
    notes:"Q3 initiative — north star: repeat purchase rate.", color:"#FFE9A8"});
  const tiers = N({type:"concept", x:70, y:280, title:"Tiered rewards", shape:"rectangle",
    subtitle:"Benefits configuration", icon:"fa:flag", notes:"", color:"#CFE8FF"});
  const referral = N({type:"concept", x:70, y:390, title:"Referral engine",
    shape:"data", subtitle:"Invite loop", icon:"lucide:workflow", notes:"", color:"#CFE8FF"});
  const measure = N({type:"concept", x:315, y:225, title:"Measurement plan",
    portsEnabled:true,
    inputPorts:[{id:"events", label:"Events"}, {id:"targets", label:"Targets"}],
    outputPorts:[{id:"metrics", label:"Metrics"}, {id:"decision", label:"Decision"}],
    notes:"Holdout design + CUPED on pre-period spend.", color:"#D8F3DC"});
  const kpi = N({type:"concept", x:575, y:135, title:"Repeat purchase rate", shape:"circle",
    subtitle:"North-star KPI", icon:"lucide:chart-no-axes-column-increasing", color:"#D8F3DC"});
  const gate = N({type:"concept", x:565, y:340, title:"Launch gate?", shape:"decision",
    subtitle:"Approve or iterate", color:"#FBE8EC"});

  E(strategy, tiers, "link", "Contains", null, null, {
    fromAnchor:"bc", toAnchor:"tc", endArrow:true, lineStyle:"solid"
  });
  E(tiers, referral, "link", "Implements", null, null, {
    fromAnchor:"bc", toAnchor:"tc", endArrow:true
  });
  E(strategy, measure, "link", "Depends on", null, null, {
    fromAnchor:"mr", toPort:"events"
  });
  E(tiers, measure, "link", "Measures", null, null, {
    fromAnchor:"mr", toPort:"targets", endArrow:true, lineColor:"#2456E6"
  });
  E(measure, kpi, "link", "Produces", null, null, {
    fromPort:"metrics", toAnchor:"ml", routing:"ortho", orthoCorner:"square",
    orthoX:550, orthoY:175, endArrow:true, lineColor:"#007873",
    lineWidth:2.5, lineStyle:"solid", labelPosition:.68
  });
  E(measure, gate, "link", "drives", null, null, {
    fromPort:"decision", toAnchor:"ml", endArrow:true, lineColor:"#C20029"
  });

  const customers = N({type:"table", x:815, y:145, title:"customers", color:"#16232F", notes:"", fields:[
    {id:"f_cust_pk",   name:"customer_id", type:"SERIAL", pk:true,  fk:false, nullable:false,
     comment:"stable source identifier"},
    {id:"f_cust_tenant",name:"tenant_id",  type:"INT", pk:false, fk:false, nullable:false,
     comment:"composite partition key"},
    {id:"f_cust_email",name:"email",       type:"VARCHAR(255)", pk:false, fk:false, nullable:false,
     unique:true, index:true},
    {id:"f_cust_tier", name:"tier",        type:"VARCHAR(20)",  pk:false, fk:false, nullable:true},
    {id:"f_cust_join", name:"joined_at",   type:"TIMESTAMP",    pk:false, fk:false, nullable:false,
     default:"CURRENT_TIMESTAMP"}]});
  const orders = N({type:"table", x:1060, y:145, title:"orders", color:"#2456E6", notes:"", fields:[
    {id:"f_ord_pk",   name:"order_id",    type:"SERIAL", pk:true,  fk:false, nullable:false},
    {id:"f_ord_cust", name:"customer_id", type:"INT",    pk:false, fk:true,  nullable:false},
    {id:"f_ord_total",name:"total",       type:"DECIMAL(12,2)", pk:false, fk:false, nullable:false},
    {id:"f_ord_ts",   name:"placed_at",   type:"TIMESTAMP",     pk:false, fk:false, nullable:false}]});
  const rewards = N({type:"table", x:815, y:335, title:"reward_events", color:"#1E7A4F", notes:"", fields:[
    {id:"f_rw_pk",   name:"event_id",    type:"SERIAL", pk:true,  fk:false, nullable:false},
    {id:"f_rw_tenant",name:"tenant_id",   type:"INT",    pk:false, fk:true,  nullable:false},
    {id:"f_rw_cust", name:"customer_id", type:"INT",    pk:false, fk:true,  nullable:false},
    {id:"f_rw_pts",  name:"points",      type:"INT",    pk:false, fk:false, nullable:false},
    {id:"f_rw_why",  name:"reason",      type:"VARCHAR(50)", pk:false, fk:false, nullable:true}]});
  const audit = N({type:"table", x:1310, y:155, title:"audit_log", color:"#6B7683", notes:"",
    modifierClassIds:["class-deprecated"],
    collapsed:true, fields:[
      {id:"f_audit_pk", name:"audit_id", type:"BIGINT", pk:true, fk:false, nullable:false},
      {id:"f_audit_actor", name:"actor", type:"VARCHAR(80)", pk:false, fk:false, nullable:false}
    ]});
  const orderRewards = N({type:"table", x:1090, y:440, title:"orders_reward_events",
    color:"#8A3FA8", notes:"N:M junction", collapsed:true, fields:[
      {id:"f_ore_order", name:"order_id", type:"INT", pk:true, fk:true, nullable:false},
      {id:"f_ore_event", name:"event_id", type:"INT", pk:true, fk:true, nullable:false}
    ]});

  E(customers, orders,  "1:N", "", "f_cust_pk", "f_ord_cust");
  E(customers, rewards, "1:N", "", "f_cust_pk", "f_rw_cust", {pairs:[
    {fromField:"f_cust_pk", toField:"f_rw_cust"},
    {fromField:"f_cust_tenant", toField:"f_rw_tenant"}
  ]});
  E(orders, rewards, "N:M", "earns", null, null, {
    fromAnchor:"bc", toAnchor:"tr", lineColor:"#8A3FA8", lineStyle:"dot",
    labelPosition:.62
  });
  E(orders, audit, "1:1", "Writes to", null, null, {
    fromAnchor:"hr", toAnchor:"hl", lineColor:"#6B7683"
  });
  E(orders, orderRewards, "1:N", "", "f_ord_pk", "f_ore_order");
  E(rewards, orderRewards, "1:N", "", "f_rw_pk", "f_ore_event");

  /* Structural nodes are added after their content so they remain easy to
     discover in the seed while render() paints each container behind it. */
  N({type:"text", x:38, y:12, title:"Loyalty program system map", fontSize:30,
     fontColor:"#16232F", color:"#CFE8FF", w:520});
  N({type:"frame", x:30, y:75, title:"Strategy & experiments", color:"#007873", w:720, h:450,
     borderEnabled:true, borderWidth:2, borderColor:"#007873"});
  N({type:"swimlane", orientation:"horizontal", x:780, y:75, title:"Data model",
     color:"#E7F4F3", titleColor:"#007873", w:840, h:450});

  N({type:"text", x:60, y:635, title:"Exact 220 × 84 px",
    shape:"rectangle", color:"#00787333", fontColor:"#16232F", fontSize:17,
    manualWidth:true, w:220, manualHeight:true, h:84, wrapText:false,
    textMarginTop:12, textMarginRight:18, textMarginBottom:12, textMarginLeft:18});
  const manual = N({type:"concept", x:320, y:620, title:"Manual intake", shape:"manualInput",
    subtitle:"Operator supplied", icon:"fa:keyboard", color:"#CFE8FF"});
  const triangle = N({type:"concept", x:545, y:610, title:"Risk signal", shape:"triangle",
    subtitle:"Threshold alert", color:"#FBE8EC"});
  const square = N({type:"concept", x:70, y:800, title:"KPI tile", shape:"square",
    subtitle:"Compact metric", color:"#D8F3DC"});
  const readout = N({type:"concept", x:285, y:800, title:"Experiment readout", shape:"document",
    subtitle:"Portable decision brief", icon:"fa:circle-info", color:"#FFE9A8"});
  const legacy = N({type:"concept", x:520, y:850, title:"Legacy cohort analysis",
    shape:"rectangle", subtitle:"Hidden with its frame", color:"#E4E7EC"});
  N({type:"frame", x:500, y:790, title:"Archived workstream", color:"#6B7683",
    w:220, h:145, collapsed:true, borderEnabled:true, borderWidth:2, borderColor:"#6B7683"});
  N({type:"frame", x:30, y:555, title:"Visual primitives", color:"#C20029", w:720, h:415,
    borderEnabled:true, borderWidth:4, borderColor:"#C20029"});

  E(manual, triangle, "link", "Validates", null, null, {
    fromAnchor:"mr", toAnchor:"ml", endArrow:true, lineColor:"#C20029"
  });
  E(square, readout, "link", "Produces", null, null, {
    fromAnchor:"mr", toAnchor:"ml", startArrow:true, endArrow:true,
    lineColor:"#C20029", lineWidth:3, lineStyle:"solid"
  });
  E(readout, legacy, "link", "References", null, null, {
    fromAnchor:"mr", toAnchor:"ml", lineColor:"#6B7683"
  });

  const evidence = N({type:"note", x:830, y:605, title:"Launch decision",
    styleClassId:"class-annotation",
     content:"## Why this matters\n- **Hypothesis:** tiers increase repeat orders\n- [x] Define the holdout\n- [ ] Review guardrails\n`owner: Growth + Data`",
     color:"#FFE9A8", fontSize:13, w:220});
  const approval = N({type:"status", x:1115, y:610, title:"Launch approval",
     subtitle:"Executive decision", icon:"emoji:🚦", status:"In progress",
     statusSide:"right", color:"#CFE8FF", fontSize:16, w:250});
  const review = N({type:"status", x:1110, y:750, title:"Release checkpoint",
    subtitle:"Owner: Growth Ops", icon:"emoji:👀", status:"Blocked", statusSide:"left",
    color:"#C2002933", fontSize:16, w:250});
  const checklist = N({type:"todo", x:1390, y:595, title:"Launch readiness", notes:"",
     color:"#E9E2F8", w:190, items:[
       {id:"i_release_design", text:"Approve experiment design", done:true},
       {id:"i_release_events", text:"Validate tracking events"},
       {id:"i_release_readout", text:"Schedule results readout"}
     ]});
  const intake = N({type:"concept", x:850, y:880, title:"Event intake", shape:"data",
    subtitle:"Input events", icon:"fa:bolt", color:"#CFE8FF"});
  const engine = N({type:"concept", x:1080, y:880, title:"Rules engine",
    subtitle:"Scoring + eligibility", icon:"emoji:⚙️", color:"#FFE9A8"});
  const decisionApi = N({type:"concept", x:1285, y:880, title:"Decision API", shape:"terminator",
    styleClassId:"class-primary-system",
    subtitle:"Output decision", icon:"lucide:rocket", color:"#D8F3DC"});

  E(evidence, approval, "link", "Supports", null, null, {
    fromAnchor:"mr", toAnchor:"ml", endArrow:true, lineColor:"#007873", lineStyle:"solid"
  });
  E(approval, checklist, "link", "Triggers", null, "i_release_events", {
    fromAnchor:"mr", routing:"ortho", endArrow:true,
    orthoX:1380, orthoY:680,
    lineColor:"#007873", lineWidth:2.5, lineStyle:"dot",
    labelTextColor:"#FFFFFF", labelBackgroundColor:"#C20029", labelPosition:.66
  });
  E(intake, engine, "link", "Reads from", null, null, {
    fromAnchor:"mr", toAnchor:"ml", endArrow:true, lineColor:"#2456E6"
  });
  E(engine, decisionApi, "link", "Calculates", null, null, {
    fromAnchor:"mr", toAnchor:"ml", startArrow:true, endArrow:true,
    lineColor:"#8A3FA8", lineWidth:3, lineStyle:"solid", labelPosition:.64,
    labelTextColor:"#FFFFFF", labelBackgroundColor:"#007873"
  });
  N({type:"swimlane", orientation:"vertical", x:780, y:555, title:"Delivery & links",
     color:"#FBE8EC", titleColor:"#C20029", w:840, h:415});

  /* Typed metadata is represented independently from shape and color. The
     starter uses enough schema to make the Model tools discoverable without
     turning the canvas into a schema tutorial. */
  if (typeof normalizeMetadata === "function"){
    state.metadata = normalizeMetadata({
      schemaVersion:1,
      properties:[
        {id:"p-owner",name:"Owner",description:"Accountable person or team",type:"person",
         scope:"canonical",appliesTo:["node"],order:0},
        {id:"p-environment",name:"Environment",type:"enum",scope:"canonical",appliesTo:["node"],
         options:[{id:"production",label:"Production"},{id:"sandbox",label:"Sandbox"}],order:1},
        {id:"p-criticality",name:"Criticality",type:"enum",scope:"canonical",appliesTo:["node"],
         options:[{id:"low",label:"Low"},{id:"medium",label:"Medium"},{id:"high",label:"High"}],order:2},
        {id:"p-reviewed",name:"Last reviewed",type:"date",scope:"canonical",appliesTo:["node"],order:3},
        {id:"p-degree",name:"Relationship count",description:"Inbound plus outbound links",
         type:"formula",scope:"derived",appliesTo:["node"],formula:"countIn() + countOut()",order:4},
        {id:"p-confidence",name:"Confidence",type:"number",scope:"canonical",appliesTo:["edge"],
         min:0,max:100,precision:0,unit:"percent",order:5},
        {id:"p-source",name:"Source repository",type:"url",scope:"external",appliesTo:["node"],
         readOnly:true,sourceAuthority:"external",syncDirection:"inbound",order:6},
        {id:"p-classification",name:"Data classification",type:"enum",scope:"canonical",
         appliesTo:["node"],sensitive:true,
         options:[{id:"internal",label:"Internal"},{id:"restricted",label:"Restricted"}],order:7}
      ],
      objectTypes:[
        {id:"ot-service",name:"Service",description:"Deployed product or platform capability",
         propertyIds:["p-owner","p-environment","p-criticality","p-reviewed","p-degree","p-source"],
         requiredPropertyIds:["p-owner","p-environment"],defaultIcon:"lucide:server"},
        {id:"ot-experiment",name:"Experiment",propertyIds:["p-owner","p-reviewed","p-degree"],
         requiredPropertyIds:["p-owner"]},
        {id:"ot-metric",name:"Metric",propertyIds:["p-owner","p-criticality","p-degree"],
         requiredPropertyIds:["p-owner"],defaultShape:"circle"},
        {id:"ot-dataset",name:"Dataset",propertyIds:["p-owner","p-classification","p-degree"],
         requiredPropertyIds:["p-owner"]}
      ],
      relationshipTypes:[
        {id:"rt-depends",name:"Depends on",description:"Execution dependency",
         propertyIds:["p-confidence"],allowedSourceTypeIds:["ot-service"],
         allowedTargetTypeIds:["ot-experiment"]}
      ]
    });
    const assign = (id, semanticTypeId, properties) => {
      const object = state.nodes.find(node => node.id === id);
      if (!object) return;
      object.semanticTypeId = semanticTypeId;
      object.properties = properties;
      object.propertyProvenance = Object.fromEntries(
        Object.keys(properties).map(propertyId => [propertyId,{origin:"manual"}])
      );
    };
    assign(strategy,"ot-service",{
      "p-owner":{id:"growth",label:"Growth team"},"p-environment":"production",
      "p-criticality":"high","p-reviewed":"2026-07-24"
    });
    assign(measure,"ot-experiment",{
      "p-owner":{id:"measurement",label:"Measurement team"},"p-reviewed":"2026-07-22"
    });
    assign(kpi,"ot-metric",{
      "p-owner":{id:"analytics",label:"Analytics"},"p-criticality":"high"
    });
    for (const id of [customers,orders,rewards,audit,orderRewards])
      assign(id,"ot-dataset",{"p-owner":{id:"data-platform",label:"Data platform"},
        "p-classification":"internal"});
    const dependency = state.edges.find(edge => edge.from === strategy && edge.to === measure);
    if (dependency){
      dependency.semanticTypeId = "rt-depends";
      dependency.properties = {"p-confidence":85};
      dependency.propertyProvenance = {"p-confidence":{origin:"manual"}};
    }
  }
  if (typeof normalizeConditionalFormatting === "function"){
    state.formatting = normalizeConditionalFormatting({
      schemaVersion:1,
      rules:[
        {
          id:"rule-blocked-work",name:"Blocked work warning",enabled:true,target:"status",
          scope:{kind:"document"},priority:90,stopProcessing:false,
          condition:{op:"all",children:[
            {op:"predicate",field:"status",comparator:"equals",value:"Blocked"}
          ]},
          actions:[
            {property:"borderColor",value:"#C20029"},{property:"borderWidth",value:4},
            {property:"borderStyle",value:"dash"},{property:"badge",value:"Blocked"},
            {property:"badgeColor",value:"#C20029"}
          ],
          description:"Make blocked work visible without replacing its underlying node color.",
          legendLabel:"Blocked work",accessibilityText:"Blocked status with a dashed warning border."
        },
        {
          id:"rule-critical-system",name:"Critical system indicator",enabled:true,target:"node",
          scope:{kind:"document"},priority:70,
          condition:{op:"all",children:[
            {op:"predicate",field:"property:p-criticality",comparator:"equals",value:"high"}
          ]},
          actions:[
            {property:"borderColor",value:"#B05A00"},{property:"borderWidth",value:3},
            {property:"badge",value:"Critical"},{property:"badgeColor",value:"#B05A00"}
          ],
          description:"Identify high-criticality semantic objects with a non-color-only badge.",
          legendLabel:"High criticality",accessibilityText:"High criticality object."
        },
        {
          id:"rule-strong-confidence",name:"High-confidence relationship",enabled:true,target:"edge",
          scope:{kind:"document"},priority:50,
          condition:{op:"all",children:[
            {op:"predicate",field:"property:p-confidence",comparator:"greaterOrEqual",value:80}
          ]},
          actions:[
            {property:"lineColor",value:"#007873"},{property:"lineWidth",value:3},
            {property:"lineStyle",value:"solid"}
          ],
          description:"Represent strongly supported typed relationships with a heavier solid line.",
          legendLabel:"Confidence ≥ 80%",accessibilityText:"High-confidence relationship."
        },
        {
          id:"rule-missing-metadata",name:"Missing required metadata",enabled:true,target:"node",
          scope:{kind:"document"},priority:80,
          condition:{op:"all",children:[
            {op:"predicate",field:"missingRequiredCount",comparator:"greaterThan",value:0}
          ]},
          actions:[
            {property:"badge",value:"Needs metadata"},{property:"badgeColor",value:"#8A3FA8"},
            {property:"borderStyle",value:"dot"}
          ],
          description:"Surface incomplete required metadata without changing semantic values.",
          legendLabel:"Missing metadata",accessibilityText:"One or more required properties are missing."
        }
      ],
      lenses:[
        {
          id:"lens-operational-risk",name:"Operational risk",enabled:true,
          description:"Keep blocked work, critical objects, and one hop of connected context visible.",
          condition:{op:"any",children:[
            {op:"predicate",field:"status",comparator:"equals",value:"Blocked"},
            {op:"predicate",field:"blockedPredecessorCount",comparator:"greaterThan",value:0},
            {op:"predicate",field:"property:p-criticality",comparator:"equals",value:"high"}
          ]},
          nonmatchTreatment:"ghost",contextDirection:"both",contextHops:1,
          ruleIds:["rule-blocked-work","rule-critical-system","rule-missing-metadata"],
          scope:{kind:"document"},legendTitle:"Operational risk legend"
        }
      ]
    });
  }
}
function perfSeed(n = 500){
  state.nodes = [];
  state.edges = [];
  state.nextId = 1;
  if (typeof defaultOrganization === "function") state.organization = defaultOrganization();
  if (typeof defaultMetadata === "function") state.metadata = defaultMetadata();
  if (typeof defaultStyleSystem === "function") state.styles = defaultStyleSystem();
  if (typeof defaultConditionalFormatting === "function")
    state.formatting = defaultConditionalFormatting();
  if (typeof organizationIsolation !== "undefined") organizationIsolation = null;
  clearSelection();
  for (let i = 0; i < n; i++){
    state.nodes.push({ id:uid(), type:"table", x:(i%25)*230, y:Math.floor(i/25)*130,
      title:"bench_" + i, color:tableColors()[i % tableColors().length], notes:"",
      fields:[{id:uid(), name:"id", type:"INT", pk:true, fk:false, nullable:false},
              {id:uid(), name:"value", type:"VARCHAR(255)", pk:false, fk:false, nullable:true}] });
  }
  render();
  fitView();
}
