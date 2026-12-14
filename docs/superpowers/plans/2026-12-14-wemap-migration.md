# Wemap Basemap Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Leaflet map and Esri World Light Gray basemap with the WeMap Web SDK (`wemap-gl-js`) and a WeMap vector basemap, keeping every Map page behaviour unchanged.

**Architecture:** WeMap's SDK is a Mapbox GL JS fork, not Leaflet, and its docs show no raster tile URL and no Leaflet plugin. The migration is therefore a rewrite of the five Leaflet files under `frontend/src/components/map/` plus `MapPage.tsx`, behind the same component props. GeoJSON polygons become GL fill and line layers with per-feature colours baked into feature properties. The backend and all API contracts do not change.

**Tech Stack:** `wemap-gl-js` (npm), React 19, Vite, Playwright.

**Spec:** None. The request is the user's message of 2026-12-14: "tôi đã có key của wemap rồi, chuẩn bị kế hoạch để chuyển sang dùng wemap". Facts about the SDK come from https://docs.wemap.asia/vi/web-sdk and its guides pages.

## Global Constraints

- Work on a new branch `feature/wemap-basemap` created from `main`. Never work on `main`. `docs/data_sources.md` has an unrelated uncommitted change on `feature/google-login`; do not carry it over.
- Never commit unless the user asks. This plan has checkpoints, not commit steps. Commit messages, when asked, carry no `Co-Authored-By` and no Claude attribution (project rule overrides the default).
- No code comments, no `#` comments in `.env.example`.
- Code, identifiers, docs in English. Every visible string Vietnamese.
- The map shows exactly one attribution line crediting WeMap or OpenStreetMap (basemap), OpenStreetMap (parks), MIT boundaries and WorldPop (CC BY 4.0).
- The token comes from `VITE_WEMAP_ACCESS_TOKEN`. Only `.env.example` is committed, with an empty value.
- Do not add dependencies other than `wemap-gl-js`. Remove `leaflet`, `react-leaflet`, `@types/leaflet` at the end.
- Project CLAUDE.md currently says "Leaflet / React Leaflet" and allows MapLibre only if Leaflet is too slow. This migration is a user decision and overrides it; Task 6 updates CLAUDE.md.
- Zoom levels shift by one: Mapbox GL zoom = Leaflet zoom - 1 (512 px tiles). Coordinates are `[lng, lat]`.

## Review Focus

- Missing or invalid token: the map shows a Vietnamese error panel, not a blank canvas. Test pins it in Task 1.
- Browser without WebGL: the same error panel with a WebGL message. Test pins it in Task 1.
- React StrictMode double mount: exactly one map instance, no orphan layers or sources after unmount. Test pins it in Task 2.
- Fast province switching (existing test): the previous province's communes disappear while new ones load. Task 3 keeps this test, rewritten for the new feature count attribute.
- Popup and tooltip HTML with names containing `&`, `<`, quotes: escaped. Task 2 and 4 tests pin it.
- 390 px viewport: selecting a province fits bounds with the mobile padding and the info panel does not cover the selection. Task 5 pins it in `layout.spec.ts`.

---

## Open items the user must settle

1. Confirm the key is from wemap.asia (docs.wemap.asia). `getwemap.com` is a different French product with different APIs. This plan assumes wemap.asia.
2. Token exposure: a Vite token is public in the browser. If the WeMap console offers a domain allowlist, restrict the key to `localhost:5173` and the Vercel domain. The docs read for this plan do not mention one, quota or pricing.
3. Basemap look: `wemap://osm-bright/style.json` is the only documented style and is more colourful than the current Light Gray. Task 1 checks that choropleth fills stay readable. If not, the fallback is a muted style from the style selector, or desaturating the basemap layers with `setPaintProperty`.

## File Structure

| File | Change | Responsibility |
|---|---|---|
| `frontend/src/components/map/ProvinceMap.tsx` | rewrite | Create and destroy the `wemapgl.Map`, expose it through context, show token and WebGL errors, render the attribution line |
| `frontend/src/components/map/MapContext.ts` | create | `MapContext`, `useMapInstance(): wemapgl.Map` |
| `frontend/src/components/map/mapStyle.ts` | create | `PathStyle` type and the Vietnam constants (center, bounds, zooms) |
| `frontend/src/components/map/BoundaryLayer.tsx` | rewrite | Province and commune polygons: source, fill, line, hover, click, tooltip, fit to selection |
| `frontend/src/components/map/CommuneLayer.tsx` | rewrite | Thin wrapper over `BoundaryLayer` with a layer `minzoom` |
| `frontend/src/components/map/PointLayer.tsx` | rewrite | Circle layer with click popups |
| `frontend/src/pages/MapPage.tsx` | modify | Swap `PathOptions` for `PathStyle` only |
| `frontend/src/index.css` | modify | Replace Leaflet CSS import and rules with `wemap-gl.css` and the attribution rule |
| `frontend/vite.config.ts` | modify | Replace the `leaflet` chunk group with `wemap` |
| `frontend/playwright.config.ts` | modify | Chromium launch args for software WebGL |
| `frontend/e2e/map.spec.ts`, `auth.spec.ts` | modify | Replace Leaflet selectors |
| `frontend/.env.example`, `README.md`, `docs/architecture.md`, `docs/data_sources.md`, `CLAUDE.md` | modify | Token, stack and attribution text |

---

### Task 1: Spike, map shell and token handling

**Files:**
- Modify: `frontend/package.json` (add `wemap-gl-js`), `frontend/.env.example`, `frontend/src/index.css`, `frontend/playwright.config.ts`, `frontend/e2e/auth.spec.ts:9`
- Create: `frontend/src/components/map/MapContext.ts`, `frontend/src/components/map/mapStyle.ts`
- Rewrite: `frontend/src/components/map/ProvinceMap.tsx`
- Test: `frontend/e2e/map.spec.ts` (new tests at the top)

**Interfaces:**
- Produces: `ProvinceMap({ children }: { children?: ReactNode }): JSX.Element`, same props as today. Renders a `div[data-testid="map"]` that sets `data-ready="true"` once the style has loaded. `useMapInstance(): wemapgl.Map` throws outside `ProvinceMap`. `PathStyle = { color?: string; weight?: number; fillColor?: string; fillOpacity?: number }`. Constants `VIETNAM_CENTER: [number, number] = [106.5, 16.2]`, `VIETNAM_BOUNDS = [[98, 6], [117, 25]]`, `MIN_ZOOM = 4`, `MAX_ZOOM = 12`, `INITIAL_ZOOM = 5`.

- [ ] **Step 1: Create the branch and install**

Run: `git checkout main && git checkout -b feature/wemap-basemap`, then in `frontend/`: `npm install wemap-gl-js`.
Expected: `package.json` lists `wemap-gl-js`. Note the installed version in the worklog; the docs do not state one.

- [ ] **Step 2: Spike checklist, decision gate**

Write a throwaway `frontend/spike.html` plus script, outside `src/`, using the token. Confirm each item against the real SDK and record the answers in `worklog.md`:
1. `import { Map } from 'wemap-gl-js/esm'` works under Vite and types resolve.
2. `new Map({ accessToken, container, style: 'wemap://osm-bright/style.json', center, zoom, minZoom, maxZoom, maxBounds })` renders Vietnam.
3. `Popup`, `NavigationControl`, `AttributionControl`, `addSource` with `type: 'geojson'` and `promoteId`, `setFeatureState`, `queryRenderedFeatures`, `fitBounds` exist.
4. The default attribution text, and whether `new AttributionControl({ compact: false, customAttribution })` can replace it with one line.
5. The first `symbol` layer id in the loaded style (`map.getStyle().layers.find(l => l.type === 'symbol')`), used as `beforeId` so labels stay above polygons.
6. A province fill at opacity 0.8 over this basemap is readable.
7. A token error produces an `error` event on the map with a 401 status.

Gate: if 1 to 3 fail, stop and report to the user. The fallback is keeping Leaflet and only swapping tiles, which needs a raster URL the user must get from WeMap support. Delete `spike.html` afterwards.

- [ ] **Step 3: Write the failing tests**

In `frontend/e2e/map.spec.ts` add:

```ts
test('the map canvas becomes ready', async ({ page, watch }) => {
  await page.goto('/')
  await expect(page.getByTestId('map')).toHaveAttribute('data-ready', 'true')
})

test('an invalid token shows a Vietnamese error panel', async ({ page, watch }) => {
  await page.route('**/apis.wemap.asia/**', (route) => route.fulfill({ status: 401, body: '{}' }))
  await page.goto('/')
  await expect(page.getByText('Không tải được bản đồ nền')).toBeVisible()
})
```

In `frontend/e2e/auth.spec.ts:9` replace `.leaflet-container` with `getByTestId('map')`.

- [ ] **Step 4: Run to see them fail**

Run: `npx playwright test e2e/map.spec.ts -g "canvas becomes ready|invalid token" --project=desktop`
Expected: FAIL, no `data-testid="map"`.

- [ ] **Step 5: Implement `ProvinceMap`, `MapContext`, `mapStyle`**

`ProvinceMap` creates the map in `useEffect` with the constants above, `style: 'wemap://osm-bright/style.json'` (or the style chosen in the spike), `attributionControl: false`, then adds `NavigationControl({ showCompass: false })` at `bottom-left` and the single custom attribution line (same text as today with "Nền: WeMap" replacing "Nền: Esri"). It sets `ready` state on `load`, and on the map `error` event or a missing `VITE_WEMAP_ACCESS_TOKEN` renders `<StatusPanel tone="error">Không tải được bản đồ nền...</StatusPanel>`. If `wemapgl.supported()` is false the panel says the browser does not support WebGL. Cleanup calls `map.remove()`. Children render only when `ready`.

- [ ] **Step 6: CSS, env and Playwright**

`index.css`: replace `@import "leaflet/dist/leaflet.css"` with `@import "wemap-gl-js/dist/wemap-gl.css"` (confirm the exact path in `node_modules` during the spike), port the rules at `.leaflet-container` and `.leaflet-control-attribution` to the `.mapboxgl-*` equivalents. `.env.example`: add `VITE_WEMAP_ACCESS_TOKEN=`. `playwright.config.ts`: add `launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }` to both projects. User puts the real key in `frontend/.env`.

- [ ] **Step 7: Run tests to see them pass**

Run: `npx playwright test e2e/map.spec.ts e2e/auth.spec.ts --project=desktop -g "canvas becomes ready|invalid token|signed"`
Expected: PASS. `npm run build` also passes type checking (the old Leaflet layers still compile because they are untouched until Task 2; if `ProvinceMap` children typing breaks them, they are rewritten next).

---

### Task 2: Province polygons (`BoundaryLayer`)

**Files:**
- Rewrite: `frontend/src/components/map/BoundaryLayer.tsx`
- Modify: `frontend/src/pages/MapPage.tsx:1,37,43,191,199` (type import only)
- Test: `frontend/e2e/map.spec.ts`

**Interfaces:**
- Consumes: `useMapInstance`, `PathStyle` from Task 1.
- Produces: `BoundaryLayer<P extends object>(props)` with the existing props, except `styleFor: (properties: P, selected: boolean) => PathStyle`, and a new `layerId: string` (default `'provinces'`), `minZoom?: number`. It sets `data-<layerId>-features` on the map container to the feature count of its source (this is what tests read). `tooltipFor` still returns an HTML string.

- [ ] **Step 1: Write the failing tests**

```ts
test('province polygons render and selecting one fits the map', async ({ page, watch }) => {
  await page.goto('/')
  await expect(page.getByTestId('map')).toHaveAttribute('data-provinces-features', '34')
  await page.getByLabel('Khu vực').selectOption('24')
  await expect(page.getByTestId('map')).toHaveAttribute('data-selected-province', '24')
})
```

Add a unit-level check by reusing the escape test through the tooltip: stub `/geojson/provinces` with `page.route` returning one province named `A & <b>B</b>` and assert hovering the polygon (via `page.mouse.move` to the map centre) shows the text literally, with no `<b>` element in the tooltip.

- [ ] **Step 2: Run to see them fail**

Run: `npx playwright test e2e/map.spec.ts -g "province polygons|literally" --project=desktop`
Expected: FAIL, attribute missing.

- [ ] **Step 3: Implement `BoundaryLayer`**

On mount (map ready) add source `layerId` as GeoJSON with `promoteId` set from `getId`. Before adding, write baked style properties into each feature copy: `_fill`, `_stroke`, `_width`, `_opacity` from `styleFor(properties, id === selectedId)`. Add a `fill` layer (`fill-color ['get','_fill']`, `fill-opacity ['get','_opacity']`) and a `line` layer (`line-color`, `line-width` from properties, plus a feature-state `hover` bump to `2.5`), both inserted before the first symbol layer found in the spike. When `data`, `styleFor` or `selectedId` change, rebuild the baked collection and call `source.setData`. Click handler on the fill layer calls `onSelect`; `mousemove` and `mouseleave` set hover state and a sticky `Popup({ closeButton: false, closeOnClick: false })` with `setHTML(tooltipFor(properties))`. Fit: `map.fitBounds(bounds of selected feature, { padding: { top: 40, left: wide ? 290 : 20, ... }, maxZoom: 9 })`, with the same wide and narrow padding numbers as the Leaflet version, bounds computed from the feature coordinates. Cleanup removes layers then source, and the popup. `raiseSelected` becomes moving the selected outline: keep a third `line` layer filtered on the selected id so it draws on top.

- [ ] **Step 4: Update `MapPage.tsx`**

Replace `import type { PathOptions } from 'leaflet'` with `import type { PathStyle } from '../components/map/mapStyle'` and rename the type at the four uses. No other change.

- [ ] **Step 5: Run tests to see them pass**

Run: `npx playwright test e2e/map.spec.ts --project=desktop`
Expected: the new tests and the unchanged search, layer, overlay and panel tests PASS. The commune count test still fails until Task 3.

---

### Task 3: Commune polygons

**Files:**
- Rewrite: `frontend/src/components/map/CommuneLayer.tsx`
- Modify: `frontend/e2e/map.spec.ts:120-134`

**Interfaces:**
- Consumes: `BoundaryLayer` with `layerId="communes"` and `minZoom`.
- Produces: `COMMUNE_MIN_ZOOM = 7` (was 8 in Leaflet zoom). `CommuneLayer` keeps its props, with `styleFor` typed `PathStyle`.

- [ ] **Step 1: Rewrite the existing test first**

Replace the two `path.leaflet-interactive` counts in "switching province drops the previous province communes" with reads of `data-communes-features` on `getByTestId('map')`: after Bắc Ninh loads record `n`, after selecting province `31` while the request is delayed expect the attribute to be `0` (or absent), then after load expect a positive number different from `n`.

- [ ] **Step 2: Run to see it fail**

Run: `npx playwright test e2e/map.spec.ts -g "drops the previous province" --project=desktop`
Expected: FAIL, attribute never set.

- [ ] **Step 3: Implement**

`CommuneLayer` renders `BoundaryLayer` with `layerId="communes"`, `getId` on `commune_code`, `fitSelected={false}`, and passes `minZoom={forceVisible ? 0 : COMMUNE_MIN_ZOOM}` so the layer, not React state, hides it. Drop the `useMapEvents` zoom state. MapPage keeps `key={selectedCode}` so a province change remounts the layer and clears the source.

- [ ] **Step 4: Run tests to see them pass**

Run: `npx playwright test e2e/map.spec.ts --project=desktop`
Expected: all PASS. Manually check the layer switch (density, gap, score) on Bắc Ninh recolours the communes and that 3,321-polygon pans stay smooth on Hồ Chí Minh.

---

### Task 4: Park and housing points

**Files:**
- Rewrite: `frontend/src/components/map/PointLayer.tsx`
- Test: `frontend/e2e/map.spec.ts`

**Interfaces:**
- Consumes: `useMapInstance`.
- Produces: `PointLayer` with unchanged props (`data`, `color`, `radius`, `renderPopup`) plus `layerId: string`. It sets `data-<layerId>-features` like `BoundaryLayer`.

- [ ] **Step 1: Write the failing test**

```ts
test('park points render and a click opens the park popup', async ({ page, request, watch }) => {
  const parks = await getJson<Page<unknown>>(request, '/parks?province=24&page_size=500')
  await page.goto('/?province=24')
  await expect(page.getByTestId('map')).toHaveAttribute('data-parks-features', String(parks.total))
})
```

Add a second test that stubs `/geojson/parks` with a park named `X & <i>Y</i>` and asserts the popup text is literal after clicking the point (use `map` event via `page.mouse.click` at the projected position exposed as `data-first-park-x` and `-y` attributes only if `import.meta.env.MODE !== 'production'`, otherwise query `queryRenderedFeatures` through a dev-only `window.__viwhiMap`; choose the attribute approach to avoid globals).

- [ ] **Step 2: Run to see it fail**

Run: `npx playwright test e2e/map.spec.ts -g "park points" --project=desktop`
Expected: FAIL.

- [ ] **Step 3: Implement**

Source plus `circle` layer: `circle-radius` from `radius`, `circle-color` from `color`, white stroke width 1.5, opacity 0.95, placed above the polygon layers. On click, create one `Popup`, `setDOMContent` on a detached `div`, and render `renderPopup(properties)` into it with `createPortal` from a small state holder inside the component (properties are the clicked feature's; Mapbox stringifies nested values, so read flat properties only, which the API already gives). Pointer cursor on hover. Cleanup removes popup, layer, source.

- [ ] **Step 4: Run tests to see them pass**

Run: `npx playwright test e2e/map.spec.ts --project=desktop`
Expected: PASS.

---

### Task 5: Mobile, bundle and full run

**Files:**
- Modify: `frontend/e2e/layout.spec.ts` (only if it references Leaflet; grep first), `frontend/vite.config.ts:16`

- [ ] **Step 1: Chunking**

Replace the `leaflet` group with `{ name: 'wemap', test: /node_modules[\\/]wemap-gl-js[\\/]/, priority: 20 }`. Run `npm run build`. Expected: succeeds, and the `wemap` chunk is listed. Note its gzip size next to the old `leaflet` chunk in `worklog.md`; GL is larger, so confirm the Map route is the only one loading it.

- [ ] **Step 2: Mobile check**

Add to `layout.spec.ts` (mobile project) a test that opens `/?province=24` at 390x844 and asserts `data-ready="true"`, the info panel is visible, and no horizontal scroll (`document.documentElement.scrollWidth <= 390`). Run: `npx playwright test --project=mobile`. Expected: PASS.

- [ ] **Step 3: Full suite**

Run, with the API on 8010: `npm run test:e2e`. Expected: every desktop and mobile spec PASS. Take desktop and mobile screenshots of `/?province=24&layer=score` and look at them: labels above fills, legend legible, attribution is one line.

---

### Task 6: Remove Leaflet, update docs and deployment

**Files:**
- Modify: `frontend/package.json`, `frontend/index.html` if it links Leaflet CSS, `README.md`, `docs/architecture.md`, `docs/data_sources.md`, `CLAUDE.md`, `worklog.md`

- [ ] **Step 1: Remove dependencies**

Run in `frontend/`: `npm uninstall leaflet react-leaflet @types/leaflet`. Then `grep -ri leaflet frontend/src frontend/e2e frontend/vite.config.ts` must return nothing. Run `npm run build`. Expected: PASS.

- [ ] **Step 2: Docs**

`docs/data_sources.md`: replace the Esri basemap entry with the WeMap entry (provider, terms URL, licence as stated by WeMap, access date, "basemap only, no data derived from it"). If the licence or terms cannot be found, record that and tell the user. `docs/architecture.md` and `README.md`: stack and the `VITE_WEMAP_ACCESS_TOKEN` variable. `CLAUDE.md`: replace Leaflet / React Leaflet with WeMap GL JS (`wemap-gl-js`) in Stack, update the Map description in Interface, drop the sentence about MapLibre as a fallback, change "Esri" in the attribution rule, and update the Playwright selector note.

- [ ] **Step 3: Deployment**

Add `VITE_WEMAP_ACCESS_TOKEN` to the Vercel project for Preview and Production (the repo has Vercel scripts from `feature/national-coverage`; use the vercel:env skill). Redeploy. Expected: the deployed Map page loads tiles. This step publishes a public key and touches a shared service, so ask the user before running it.

- [ ] **Step 4: Final check**

Run: `npm run build` and `npm run test:e2e` once more from a clean `node_modules` state (`npm ci`). Expected: PASS.

---

## Self-review

- Spec coverage: basemap swap (Task 1), province, commune and point layers (2 to 4), tests and bundle (5), cleanup, docs, env, deployment (6). Search, panels and the legend do not touch the map library and are covered by the unchanged tests.
- Interface names match across tasks: `PathStyle`, `useMapInstance`, `layerId`, `data-<layerId>-features`, `COMMUNE_MIN_ZOOM`.
- Known risk: every SDK detail except the init snippet is unverified until the Task 1 spike. Tasks 2 to 4 describe Mapbox GL calls the SDK says it supports "mostly"; adjust them to what the spike records.
