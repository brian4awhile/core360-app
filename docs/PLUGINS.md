# Design plug-ins: SketchUp and Polycam

Brian, Dec 16 2026: SketchUp is already in use and joins CORE360 as a plug-in. Polycam is set up as a plug-in for now while both are studied for deeper integration.

## What is built (study stage)

1. **Models and scans on each project.** Project page → "Models and scans (SketchUp, Polycam)": paste a share link (Polycam capture, Trimble Connect / SketchUp, Drive), title, type (3D model, Scan, Floor plan, Takeoff), date and measured floor area in SF. The app guesses the source from the link. Links only, no file storage; removing keeps the row (`removed_at`) and writes `audit_log`. Table `design_file`.
2. **Settings → Design plug-ins.** Shows each plug-in's status and how to use it.
3. **CORE360 Link for SketchUp** (`plugins/sketchup`). A small Ruby extension:
   - *Extensions → CORE360 Link → Tag selection with CORE360 product ID*: stores a product ID (hub tab 4.2, e.g. `P0745`) and CORE division (e.g. `03.02`) on selected groups/components.
   - *Export CORE360 takeoff (CSV)*: walks the model and writes `product_id, core_division, item, measure, quantity, unit, material, sketchup_tag` rows: face area in SF and instance counts, grouped by product ID, material and SketchUp tag. Offline; sends nothing.
   - Install: zip `core360_link.rb` and the `core360_link/` folder into `core360_link.rbz`, then SketchUp → Extensions → Extension Manager → Install Extension. Desktop SketchUp only (SketchUp for Web does not run Ruby extensions). Not yet tried inside SketchUp.

## SENERGY360's Polycam plan: Basic (Brian, Dec 16 2026)
- Has: mesh exports (OBJ, DAE, FBX, GLTF, STL, USDZ, PLY), private share links, Polycam's SketchUp import extension (needs desktop SketchUp, i.e. SketchUp Pro).
- Does not have: 2D floor plans, measurement tools, point clouds, IFC (Business plan) or the API (Enterprise).
- So on Basic the workflow is: scan in Polycam → paste the share link on the project → import the mesh into SketchUp → model over it → measure and tag in SketchUp → CORE360 Link takeoff CSV gives the areas. The floor-area field on the project is typed from SketchUp, not read from Polycam.

## What Polycam and SketchUp offer (checked Dec 16 2026)

- **Polycam → SketchUp today:** Polycam's own "Import from Polycam" SketchUp extension lists the Polycam library inside SketchUp and imports scans. No build needed. https://poly.cam/tools/sketchup
- **Polycam exports:** meshes (OBJ, DAE, FBX, GLTF/GLB, STL, USDZ) on Basic; 2D floor plans (PDF, DXF, SVG, PNG, CSV), IFC (BIM) and point clouds (LAS, PLY, PTS, XYZ) need Business or Enterprise. https://learn.poly.cam/hc/en-us/articles/27756102599572
- **Polycam API:** Content Management API (list captures, download exports incl. floor plan DXF/IFC/JSON/CSV report, webhooks on `capture.created`) is an Enterprise-plan add-on. Paid, so not connected; needs Brian's OK. https://poly.cam/docs/api
- **SketchUp:** desktop extensions are Ruby (`UI::HtmlDialog` for panels, attribute dictionaries for data on components). https://ruby.sketchup.com/

## Next steps to decide after the study
- Import the CORE360 Link takeoff CSV into a project and price rows from hub 3.1 / materials 4.2 (ties to the estimator module and PDF takeoffs).
- Read a Polycam floor plan CSV/JSON report into room areas (needs the Business plan; not on Basic).
- Show GLB scans in a 3D viewer on the project page (needs file storage, a paid-service decision).
- Polycam API with webhooks so new captures appear on the project automatically (Enterprise plan).
