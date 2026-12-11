# Schematic JavaScript Architecture

Schematic is a zero-build static application. Production JavaScript is split by responsibility so a
change can be located and reviewed without navigating a single 6,000-line file. This is a physical
decomposition, not a runtime rewrite: the scripts retain the original shared global lexical scope and
behavior.

## Why classic scripts

Direct loading from `file://` is a supported fallback. Browsers apply CORS restrictions to native
module scripts loaded from local files, so converting to `type="module"` would make that supported path
fail. The application therefore uses ordered classic `<script>` tags at the end of `index.html` and
requires no bundler, package installation, or server runtime.

## Required load order

| Order | Script | Responsibility |
|---:|---|---|
| 1 | `js/core.js` | Constants, shared state, themes, selection, history, persistence, recovery, and top-level toolbar state |
| 2 | `js/icon-catalog.js` | Offline Lucide/Font Awesome icon data plus node decoration and link-port validation helpers |
| 3 | `js/geometry.js` | Text measurement, node sizing, containment, anchors, hit testing, and coordinate conversion |
| 4 | `js/render.js` | SVG scaffold, minimap, edge/node paths, and all canvas drawing |
| 5 | `js/routing.js` | Smart-route state, deterministic obstacle routing, route previews, typed ports, bridges, bundles, junctions, and routing commands |
| 6 | `js/model.js` | Node/edge mutations, copy/paste, alignment, layout, and related-node creation |
| 7 | `js/kpi-card.js` | Metric data normalization, card geometry, trend rendering, and canvas controls |
| 8 | `js/driver-tree.js` | Explicit branch hierarchy, visibility, tidy layout, incremental tree editing, and the additive revenue example |
| 9 | `js/mind-map.js` | Explicit mind-map ownership, two-sided branch layout, bulk topic insertion, balancing and protected conversions |
| 10 | `js/tree-outline.js` | Validate indented text and create or append complete hierarchies in one history transaction |
| 11 | `js/tree-operations.js` | Page tree discovery, subtree traversal, outline copying, and guarded branch removal |
| 12 | `js/shape-catalog.js` | Shared catalog, SVG previews and centered insertions for all shape-library entries |
| 13 | `js/interactions.js` | Pointer, wheel, keyboard, inline editing, command palette, and shortcut modal behavior |
| 14 | `js/inspector.js` | Inspector rendering, edge endpoint controls, field/item editors, palettes, and reusable UI controls |
| 15 | `js/io.js` | Open/save, SQL, linting, DDL/CSV import, Mermaid/Markdown/SVG, and PNG export |
| 16 | `js/search.js` | Model-backed search index, structured queries, result navigation, discovery, and safe replacement previews |
| 17 | `js/organization.js` | Object Explorer, layers, explicit groups, effective visibility/locking, organization commands, and export filtering |
| 18 | `js/metadata.js` | Typed property/type registry, formulas, validation, metadata inspector, schema manager, and object table |
| 19 | `js/style-system.js` | Design tokens, reusable classes, offline libraries, templates, component definitions/instances, and shared style provenance |
| 20 | `js/pages.js` | Multi-page identity, canonical objects and relationships, page-local appearances, navigation, discovery, and publication |
| 21 | `js/conditional-formatting.js` | Typed visual rules layered above the style system, saved lenses, legends, and semantic zoom |
| 22 | `js/editing.js` | Capability-driven transforms, style-reference transfer, selection queries, grid/guides, shortcut preferences, and layout preview |
| 23 | `js/history.js` | Durable transactions, portable checkpoints, local automatic retention, visual diff, and restoration |
| 24 | `js/shape-picker.js` | Searchable shape library, placement context, focus and dismissal |
| 25 | `js/shape-placement.js` | Drag a library or ribbon shape to a canvas position |
| 26 | `js/tree-studio.js` | Tree builder interface for outline entry and structural editing; reads the same branch model as the canvas |
| 27 | `js/mind-map-capture.js` | Rapid idea capture, batch validation and branch preview |
| 28 | `js/mind-map-navigator.js` | Find maps and jump to visible topics on the current page |
| 29 | `js/commands.js` | Shared command definitions plus ribbon, quick-access, overflow, and command-palette bindings |
| 30 | `js/context-menu.js` | Node, edge, and blank-canvas context menus |
| 31 | `js/starter-document.js` | Comprehensive starter data and the deterministic performance fixture |
| 32 | `js/debug-api.js` | Stable `window.__T` test/debug façade, constructed only after startup succeeds |
| 33 | `js/runtime.js` | Ordered feature manifest, lifecycle phases, and initial UI synchronization |
| 34 | `js/bootstrap.js` | Minimal application entrypoint |

The order is an architectural contract. Earlier files may declare functions that call later-file
functions, but those calls must not execute until `bootstrap.js` runs after every declaration has
loaded. `runtime.js` is the composition root for lifecycle ordering; only `bootstrap.js` may invoke
that lifecycle.

## Tree authoring

The builder is another view of the canvas, not a separate document to synchronize. A branch is a
parent-to-child link marked `treeBranch: true`; regular links may cross branches without changing
membership. Sibling order is the order of branch links on the active page. Node IDs, not titles,
identify branches, so duplicate names are valid. The root appearance owns the layout direction;
tree roots, sibling order, folds, and coordinates are page-local, while KPI values and names retain
their existing shared-object semantics.

Outline import validates the complete list before allocating an ID or opening a history transaction.
Creating, appending, reordering, or moving a subtree is one undo step. Copy outline transfers names
and hierarchy as text; use the native document format to retain IDs, metric data, styles and links.

The **Trees** ribbon owns hierarchies and KPI driver trees. Its level control folds at a chosen
depth without deleting descendants or overriding the folds below that depth. The **Mind Maps**
ribbon uses the same explicit branch links but a different layout: a root with `mindMap: true`
stays in place, and its immediate children own a `mindMapSide` inherited by their descendants.
Capture grows a map without reassigning existing branches; Balance deliberately redistributes
them by visible subtree height. Finding or fitting a map changes the view, not the document.
The map markers belong to page appearances, not canonical objects. Legacy trees remain trees
unless explicitly converted; ordinary cross-links never determine ownership.

## Lifecycle contract

`startSchematic()` owns one deterministic startup pipeline:

1. Build the static SVG/DOM scaffold and seed the starter document.
2. Normalize optional domain state, adopt the initial page, establish field IDs, and initialize
   durable history.
3. Register core commands, then feature commands in manifest order, then build the ribbon.
4. Bind feature UI in the same manifest order, followed by history UI.
5. Render and synchronize document, accessibility, dialect, snap, autosave, capability, recovery,
   version, and view state.
6. Construct `window.__T` only after startup has completed successfully.

`RUNTIME_FEATURES` is the only feature lifecycle manifest. A feature may provide a command hook, a UI
hook, both, or neither. Missing hooks remain optional, but initializer exceptions are not swallowed.
Do not call another feature's initializer directly or add startup work to a declaration file.

The final files have deliberately narrow roles:

- `starter-document.js` owns sample and benchmark data, not application startup.
- `debug-api.js` owns the stable internal test/debug façade and must not mutate runtime state while
  constructing it.
- `runtime.js` owns composition and lifecycle order, not feature behavior.
- `bootstrap.js` is the entrypoint only and should remain small enough to audit at a glance.

## Placement rules

- Put code in the file owned by its reason to change, not merely where similar syntax exists.
- Keep each script in strict mode; strictness does not carry from one classic script to another.
- Do not add a second startup path or execute cross-file behavior during declaration loading.
- Add optional feature startup hooks to `RUNTIME_FEATURES`; do not grow a second initializer list.
- Preserve existing global symbol names unless a separate behavior-changing migration is approved.
- Keep document schema changes additive and independent from architectural refactors.
- Add new runtime files to `index.html` in dependency order. The test harness reads that same list, so
  a missing file or incorrect order fails `npm test`.
- Keep `window.__T` stable because tests and local debugging use it as the supported internal surface.

## Verification

Run both checks before browser QA:

```sh
for f in js/*.js; do node --check "$f" || exit 1; done
npm test
```

Then load the static app, confirm the starter diagram renders, exercise one state-changing canvas
interaction, and check that the browser console has no warnings or errors.

## Search-index performance contract

Search accepts direct in-place document mutations from tests, imports, and developer tools, so
`refreshSearchIndex()` must scan owner signatures even when no explicit dirty-owner list is available.
Expensive containment, organization, geometry, and metadata context is resolved lazily only after an
owner signature changes. Do not move that context work back into the unconditional scan.
An edit to the shared metadata schema also invalidates existing records, since it can change
whether an otherwise unchanged property is searchable, sensitive, or eligible for replacement.

The release benchmark builds 10,000 nodes and 20,000 edges, mutates one node, and requires the
incremental refresh to report exactly one changed owner in under 100 ms. Reference evidence after the
lifecycle cleanup measured 24.7 ms on the current development machine; retain the threshold and rerun
the full suite when changing indexing or context resolution.

## Smart-routing release benchmark

`window.__T.routingRunBenchmark({sampleLimit:3000, announce:false})` builds deterministic fixtures
without mounting inactive pages. The v1 smart-router release budgets are:

| Fixture | Full route budget | One-link incremental budget | Fixture memory budget |
|---|---:|---:|---:|
| 500 nodes / 1,000 links | < 1,000 ms | < 16 ms | < 1 MB serialized |
| 1,000 nodes / 3,000 links | < 3,000 ms | < 16 ms | < 2 MB serialized |

Reference evidence recorded on 2026-07-24 (Apple M5 Max, arm64, Node 26 geometry harness):

| Fixture | Full measured | Incremental measured | Successful routes | Serialized fixture |
|---|---:|---:|---:|---:|
| 500 / 1,000 | 345.5 ms | 0.34 ms | 1,000 / 1,000 | 134,119 bytes |
| 1,000 / 3,000 | 1,232.4 ms | 0.49 ms | 3,000 / 3,000 | 364,156 bytes |

The browser preview runs the same geometry core in small event-loop batches, so broad work remains
cancelable and saving is not blocked between batches. These numbers are release evidence, not a
portable performance guarantee; rerun the command when the router algorithm or fixture changes.
