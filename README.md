# Havenfold

WebGL apartment and shared furniture planner with React, TypeScript, Vite, React Three Fiber, Drei, Zustand and Supabase.

## Run

Requires Node.js 20.19+ or 22.12+. Run:

```sh
npm install
npm run dev
npm run dev:import
npm run build
```

Run `npm run dev` and `npm run dev:import` in separate terminals. The import service is optional for manually entered objects.

### Shared furniture setup

1. Create a Supabase project and enable email/password authentication.
2. In the SQL editor, apply the migrations in order: [`20261211000000_shared_home.sql`](supabase/migrations/20261211000000_shared_home.sql), [`20261211000001_home_plan.sql`](supabase/migrations/20261211000001_home_plan.sql), [`20261211000002_account_plans.sql`](supabase/migrations/20261211000002_account_plans.sql), and [`20261211000003_repair_home_plan.sql`](supabase/migrations/20261211000003_repair_home_plan.sql). Do not rerun migrations already applied.
3. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to the project URL and public anon/publishable key. Never put a service-role key in the frontend. Restart Vite after changing environment values.
4. Sign in, then choose **Draw a home** or join another home using an invitation. New accounts start without a home. A home's owner can generate a single-use invitation valid for seven days under **Furniture & home**.

The drawing editor supports rectangular rooms on a 12 × 12 m grid, exact dimensions, doors, windows, wall thickness and ceiling height. Room geometry can be adjusted before saving; editing a saved plan is not yet supported. Furniture updates are saved to the shared home; reopen or reload to see changes made on another device (realtime updates are not configured). Live database behavior still needs verification against a configured Supabase project.

### One-time import of the existing apartment

The original Maikammer plan is not shown to other accounts or bundled into the production app. To make it available once to its owner:

1. Apply all four migrations above and create the owner's account.
2. In Supabase, open **Authentication → Users** and copy that account's **User UID**. Keep it private.
3. Run `node scripts/prepare-apartment-import.mjs`. Open the generated, git-ignored `supabase/my-apartment-import.sql`, replace `YOUR_USER_ID` with the owner's UID, and run the entire file in the Supabase SQL editor. Do not edit the migration files.
4. Sign in as that user and select **Save apartment** on the homes dashboard. The invitation is claimed once; the owner can then invite others explicitly.

The import snapshot is stored privately in the database, and later changes to the original source model do not automatically update saved homes. The generator will not overwrite an existing import SQL file; move or remove the old generated file before regenerating it from the current source model. Regeneration does not modify any existing saved home.

If `homes.plan` is missing because the account-plans migration was applied before the home-plan migration, run only the repair migration (`20261211000003_repair_home_plan.sql`); it preserves pending imports and restores the required column and permissions.

Add an object by entering its link and measurements in centimetres, or import available metadata and review all measurements. Objects appear as dimensioned blocks rather than detailed 3D models. Adding an object switches to the floor plan and hides labels and dimensions so they do not obstruct dragging; these can be enabled again from the toolbar. Drag the object or use the editor for position, rotation, size and deletion. Objects can overlap walls or fixtures; collision constraints are not implemented.

### Local product-link metadata service

Run `npm run dev:import` alongside `npm run dev`. The service listens only on `127.0.0.1:8787`; Vite proxies `/api` from `http://127.0.0.1:5173`. The static GitHub Pages deployment does not include this server: online link import requires a separately secured same-origin backend. Manual entry remains available with a configured shared home.

Send `POST /api/product-import` with `Content-Type: application/json` and `{"url":"https://example.com/product"}`. Success returns `{"sourceUrl":"...","name":"...","widthCm":120,"heightCm":null,"depthCm":null}`; name and each dimension may be null. Failures return `{"error":{"code":"...","message":"..."}}`: invalid/unsafe URLs (400), unsupported content or no product data (422), upstream HTTP/access errors (502), and timeout (504), among other request errors. Use manual entry when the site is inaccessible or metadata is unavailable; a site's HTTP 403 is reported, not bypassed.

Only explicit Product JSON-LD name, width, height and depth are read; supported dimensions must include cm, mm, m, inches or feet (including their supported schema unit codes). No measurements are inferred from page text, images or unitless values. Redirects and resolved addresses are checked, connections are pinned to public IPs, and requests have size, time and concurrency limits. Only standard HTTP(S) ports are accepted. Run focused tests with `node --test server/product-import.test.mjs`.

The model supports room selection, orbit/pan/zoom, orthographic and perspective views, top-down plan, wall visibility, labels, model dimensions and light/dark themes; dark mode and full walls are the defaults. On phones, rooms appear as a swipeable chip row, details and furniture open as bottom sheets, and walk-through mode shows an on-screen movement pad. The optional X/Z grid uses 1 m spacing and the long-room exterior corner as its origin; it shows model coordinates, not surveyed measurements. Geometry is in src/architecture.ts; all coordinates are metres. The bathroom is approximately 2 m clear from its doorway wall to the fixture wall. The bedroom window is 1.20 × 1.20 m; bedroom and long-room radiators sit in approximate wall recesses. Radiator sizes, the living-room window and balcony door, and bathroom fixtures remain approximate.

## Accuracy

The supplied raster illustration is not to consistent scale. Source area estimates are preserved as reference figures, not represented as measured model totals. The long-room entrance zone beyond the stated 4.58 m to door frame remains approximate. Hall length, kitchen alcove, wall thicknesses, ceiling height and opening offsets are assumptions. Walls outside the kitchen are provisionally 0.40 m thick; kitchen walls retain the 0.18 m assumption. The hallway's clear width is provisionally 1.16 m. The bathroom remains against the living-room wall and extends toward the entrance to align its doorway with the kitchen; its extended dimension is estimated. Door frames are simplified and provisional. Recesses and balcony framing are simplified. North is illustrative. Review the in-app assumptions and individual room notes before further planning. This is not a construction drawing.

## Scope

Shared furniture storage requires a Supabase project; no project or accounts are provisioned by this repository. Purchase tracking, Excel import, realtime updates, and full deployment testing remain pending. No Excel file was supplied. CSS currently supplies the design system; Tailwind/shadcn integration and screen-space ambient occlusion remain pending. Shadows use directional lighting and contact shadows.

## Deployment

The GitHub Actions workflow runs the tests, builds, and deploys to GitHub Pages on every push to `main` (or when triggered manually). The live app is https://dcanpazar.github.io/havenfold/. The build reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from repository secrets; set them with `gh secret set -f .env.local`. Never place service-role credentials in frontend environment variables. In Supabase, add the live URL under **Authentication → URL Configuration** so confirmation emails link to the deployed app. The local-only import server is not deployed by this workflow.

## Verification limitations

The production build and focused tests run locally. Furniture creation, dragging, editing, and import fallback have been exercised with mocked account storage; real shared-account and database behaviour still requires a configured Supabase project. Mobile layout and all interaction combinations are not yet fully verified.

## Door and room correction

Bathroom door centre now aligns with the kitchen door centre across the hall. The living room has been moved away from the apartment entrance, with its doorway opposite the near-centred square-bedroom doorway and a provisional 0.25 m right-hand wall return when entering. Most of the room extends to the left. This interprets the user’s spatial correction; exact room offset still needs confirmation. Balcony and thresholds follow their room positions. Adjust the exported layout object in src/architecture.ts.

Verified: door centre alignment, wall-opening bounds, syntax transpilation, and visual inspection of both 2D and 3D views with no browser errors captured. Production build remains unverified.

Photo references: the user confirmed the first and last photos show the long room. Added a transverse ceiling beam and white window frame/sill, shown in Full walls mode only. Their measurements and beam offset are provisional; edit longRoomDetails in src/architecture.ts. Photo 3 is not assumed to be the long room. No furnishings were added. Both videos have now been visually reviewed; see walkthrough verification below.

## Walkthrough verification

Reviewed visual frames across the full duration of both local clips, with additional half-second-offset samples around doorway transitions. No personal video files are copied into the application or published.

| Reference | Visual evidence | Model implication |
| --- | --- | --- |
| Video 4, 14.91 seconds | 0–3 s: kitchen and its entrance alcove. 5–8 s: turn toward the bathroom. 12–14 s: front entrance and hallway. | Kitchen/bathroom are at opposite sides of the entrance area; retain that relationship. |
| Video 7, 13.04 seconds | 0–1 s: confirmed long room. 2–6.5 s: adjoining hallway and balcony room. 7–9 s: turn across to the square bedroom. | Square-bedroom and living-room doors face each other across the hall. |

Corrected the square-bedroom doorway, previously placed too far toward the kitchen. Its centre now derives from the living-room doorway centre. Added its missing floor threshold and closed the old opening. Room dimensions are retained. The videos establish connections and orientation, not measured wall offsets; 0.25 m living-room return and door widths remain provisional.

Validation: syntax transpilation passed; facing door centres agree; old bedroom opening is closed; kitchen/bathroom alignment remains intact; all openings fit their walls. Full production type-check/build remains unverified.

Browser verification after walkthrough correction: top-down view visibly shows aligned square-bedroom/living-room openings, with the old bedroom opening closed. No browser errors were captured.

## Bedroom doorway position refinement

The user clarified that the square-bedroom doorway is almost in the middle of its hallway-facing wall. The model uses a provisional 50% wall position, leaving 1.25 m on each side of a 0.90 m opening. Both room doorways share this centre. The living room, its walls, thresholds and balcony move 1.225 m toward the bathroom relative to the preceding revision, preserving all room dimensions and the assumed short 0.25 m right-hand return. Adjust layout.bedroomDoorPosition to refine the offset without breaking alignment. This user clarification supersedes the earlier inferred placement near the long room.

Checks: facing door centres match, balcony follows the room, dimensions are preserved, all openings fit, and living room does not overlap bathroom.

## Exterior photo reference

The user identifies the first exterior image as the kitchen/square-bedroom window side and the second as the balcony side; the third is an aerial reference. Treat these as façade-assignment evidence, not measured dimensions. The current model puts kitchen and square-bedroom windows on the same orientation (negative x), and balcony access on negative z. This assumes perpendicular façades; adjacent versus opposite façade relationship still needs confirmation. No geometry has been changed from these exterior images. The subsequent flat-façade clarification removes the kitchen offset; other unmeasured building boundaries remain unresolved.

## Flat exterior façade and shared floor

The user clarified that the ground floor is shared with other apartments and the exterior face shown for the kitchen/bedroom is flat. Removed the invented 0.35 m kitchen setback. Kitchen and square-bedroom window walls now share one continuous exterior wall plane. Kitchen clear dimensions remain 2.99 × 2.23 m; adjoining walls and the entrance alcove move with it. Both opposing door pairs remain aligned.

The viewport now identifies this as an apartment-only model with neighbouring spaces omitted. Its irregular outline does not establish an irregular building envelope or outdoor courtyards. The rest of the building, neighbouring units and common areas are not surveyed or modelled. No building width, overall square outline, or balcony-façade angle was inferred from the cropped images.
