# MOVO — accessible outdoor-to-indoor navigation

A React + Vite + Tailwind CSS application with Leaflet/OpenStreetMap street maps, OSRM driving routes, Three.js indoor maps, a mobility-aware graph engine, and optional Express/PostgreSQL or Supabase storage. Built from the supplied `MBTA_GTFS.zip`, not invented Howrah floor plans.

## Run locally

Requires Node.js 22 and Python 3.10+ for the GTFS importer.

```powershell
cd D:\MOVO\movo
npm.cmd install
npm.cmd run dev:full
```

Open the Vite URL (normally http://127.0.0.1:5173). `npm.cmd run dev` runs the frontend by itself. Without a working backend/database it uses the bundled indoor graphs. Production builds use bundled data unless browser-safe Supabase settings are configured.

```powershell
npm.cmd test
npm.cmd run build
npm.cmd run preview
```

## Included behavior

Open **Venue data → Manage venues → New venue** to create a station, hospital, airport or mall. Tap the map or enter surveyed coordinates, add named points on numbered floors, then connect them in Paths. Each destination requires a path from an entrance. Supply verified width, slope (rise divided by run), direction, elevator status and bay locations where known. Saving adds the venue to search and indoor planning on this browser. Export a JSON backup before clearing site data. Local edits do not publish to other devices or change the MBTA feed.

During manual indoor guidance, **Position** offers optional device tracking. Live location projects recent fixes with reported accuracy of 8 m or better onto the active segment, subject to segment length and lateral error checks. Two accurate fixes near the next landmark at least a second apart can advance guidance after an observed approach. The selected floor is assumed. Confirm level changes and arrival manually. Walking profiles can instead estimate progress from phone motion at 0.7 m per detected step. These estimates assume travel along the planned path and can drift. Use Manual if readings disagree with signs. Test actual devices at the venue before relying on the estimates.

- The supplied MBTA snapshot through December 12, 2026 covers 275 stations. 98 have indoor graphs with 2,685 nodes, 9,429 internal pathways and two links between Downtown Crossing and Park Street. Search also includes the other 177 stations and 7,756 stops. Select the combined station entry in Indoor only for the connecting passage.
- Wheelchair, limited-walking, visual-impairment, and unrestricted mobility profiles. Escort preference is recorded in-session; no assistance booking is made.
- Drop-off candidate ranking combines OSRM road-network travel time and weighted indoor time/distance. A road travel-time matrix compares entrance approaches before requesting the winning route's full geometry and driving instructions. Destinations and profiles can select different entrances.
- Directed pathway graph search with step, width, slope, closed-facility, and walking-distance constraints. Pareto labels preserve feasible shorter-distance paths when the quickest path exceeds the walking limit. Visual-impairment profiles prefer known tactile paths; this feed does not verify tactile coverage.
- OpenStreetMap tiles with attribution, pan/zoom, GPS pickup, map selection, and coordinate entry. Indoor GTFS pathways overlay the geographic map with selectable levels. Three.js provides a separate multi-level schematic with rotation and zoom.
- Demo cab journey transitions automatically to checkpoint-based indoor instructions. Pause, resume, advance, reset, and replay controls; manual checkpoint IDs or decoded QR values update position on the selected route.
- English, Hindi, and Bengali primary interface text and instructions. Source place names remain unchanged. Browser text-to-speech depends on installed voices. High contrast, large text, keyboard controls, dialog focus management, reduced-motion CSS, and live announcements.
- Import/export versioned venue JSON. Imports are session-only and validated before replacing a venue.
- Elevator outage simulation, strict known-accessibility mode, and designated-drop-off-only mode.

## What is simulated or unverified

The road leg uses OSRM driving geometry, distance, travel time, and instructions from OpenStreetMap data. Times do not include live traffic. The default pickups are clearly marked examples; use GPS, map selection, or coordinates for your own pickup. Use my location sets pickup once. Start watches device GPS in the foreground, sends the starting point and rerouting origins to OSRM, and displays upcoming turns. A sustained deviation triggers a fresh entrance comparison. Stop, opening the home page, and confirming the entrance end tracking. Indoors, confirm each checkpoint manually. Demo playback remains separate. Open /#map to skip the Three.js introduction.

The vehicle animation remains a simulation, now following the returned road geometry. No made-up road line replaces a failed route request. Loading/error states clear stale routes; unreachable entrances are excluded. Pickup points must snap within 250 m of a drivable road; entrance approaches must snap within 80 m. Dashed amber lines represent unverified gaps from selected coordinates to road endpoints, not computed pedestrian paths. Those gaps are excluded from journey time. Curbside stopping legality and accessible curb-to-door movement need separate verification.

GTFS entrances are demo vehicle drop-off candidates, not verified legal curbside bays. Every imported bay has `designated: false`; only change this after validation. Indoor geometry is derived from GTFS node coordinates and level indices, not a surveyed architectural floor plan. Three.js separates levels visually; the vertical scale is illustrative.

No live elevator status, background GPS guidance, BLE/Wi-Fi localization, QR-camera scanning, staff booking, or live traffic integration is claimed. QR values can be entered after external decoding. Facility status is `unknown` unless supplied. Missing width, slope, tactile, and status attributes are disclosed. Strict mode rejects unknown critical values; it may produce no route with this feed. Estimated indoor distances are flagged. Elevator distance is zero when not supplied; its time is sourced or estimated at 45 seconds. Place/sign-based indoor instructions avoid fabricating turns without surveyed geometry. Road instructions are currently English; localized indoor guidance remains available.

## OSM and routing providers

No map API key is required for the default light-use setup:

```dotenv
VITE_OSM_TILE_URL=https://tile.openstreetmap.org/{z}/{x}/{y}.png
VITE_OSRM_URL=https://routing.openstreetmap.de/routed-car
OSRM_URL=https://routing.openstreetmap.de/routed-car
```

`VITE_OSRM_URL` is the browser endpoint; `OSRM_URL` is for the Node API. They must implement OSRM table/route services with driving profile, GeoJSON geometry, and CORS for browser access. Routes are cached in memory for five minutes, identical requests deduplicated, and starts spaced by at least 1.1 seconds per running client. Pickup and destination coordinates are sent to the road provider; mobility preferences stay on-device in the browser planner.

The public services are shared best-effort infrastructure. Before broader production use, configure a dedicated OSRM deployment or provider, central rate limiting/cache across users, and a suitable OSM tile service. Per-browser throttling does not enforce an application-wide limit. Attribution and the map-issue link remain visible; no prefetch/offline tile download is offered. The browser honors tile cache headers. See [OSM tile policy](https://operations.osmfoundation.org/policies/tiles/) and [routing provider policy](https://routing.openstreetmap.de/about.html).

Ordinary browser tests stub external providers. To run the opt-in live check once:

```powershell
$env:MOVO_LIVE_OSM='1'
npx.cmd playwright test tests/browser/osm-live.spec.js
```

Browser tests default to port 5174; set `MOVO_TEST_URL` to your Vite URL if different. The live test checks actual tile/route responses, driving instructions, and indoor overlays. Unit tests cover road-cost ranking, unreachable roads, distant road snaps, malformed geometry, caching, and animation along a polyline.

The feed reports validity through 2026-12-12. Update it before real-world evaluation; facility availability and curbside legality still need verification.

## Add or replace data

Import selected GTFS stations:

```powershell
python scripts/import_gtfs.py ../MBTA_GTFS.zip
python scripts/import_gtfs.py path/to/new-feed.zip --all
```

`--all` replaces `public/data/venues.json` with all stations containing pathways. Use `--out path/to/file.json` to keep a separate output. No application code changes are needed. Rebuild to update deployed bundled data.

For a hospital, mall, or another custom venue, export an existing venue from **Venue data**, follow the schema below, and import the new JSON. Multiple venues can be represented as an array. Use unique node, edge, drop-off, and venue IDs. `platform` is the generic destination node type and can represent a room, ward, or gate.

```json
{
  "schemaVersion": 1,
  "id": "hospital-a",
  "name": "Hospital A",
  "city": "Kolkata",
  "lat": 22.57,
  "lon": 88.36,
  "nodes": [
    {"id":"gate-a","name":"Gate A","kind":"entrance","lat":22.57,"lon":88.36,"level":0,"levelName":"Ground","wheelchair":true},
    {"id":"opd-b","name":"OPD B","kind":"platform","lat":22.5701,"lon":88.36,"level":0,"levelName":"Ground","wheelchair":true}
  ],
  "edges": [
    {"id":"corridor-a","source":"gate-a","target":"opd-b","mode":1,"bidirectional":true,"length":12,"width":1.5,"slope":0,"tactile":true,"status":"open","sign":"OPD B"}
  ],
  "dropoffs": [
    {"id":"bay-a","nodeId":"gate-a","name":"Accessible bay A","lat":22.57,"lon":88.36,"designated":true,"accessible":true,"roadDelaySeconds":0}
  ]
}
```

GTFS pathway modes: 1 walkway (including ramps tagged with slope), 2 stairs, 3 moving sidewalk, 4 escalator, 5 elevator, 6 fare gate, 7 exit gate. Distances and widths are metres, time is seconds, slope is rise/run, lat/lon are geographic degrees. `null` means unknown, never verified. Set `facilityId` consistently across both directions of an elevator to support outages. Closed edges are excluded. Optional `wheelchairLength` and `wheelchairSeconds` take precedence for step-free profiles. Keep levels numeric, and provide a human-readable `levelName`.

## PostgreSQL / Supabase

The existing parent `.env` contains a server-side `DATABASE_URL`, not Supabase browser credentials. It is read only by the Node backend and seed script. It is never included in the Vite bundle. `.env` files are ignored by Git. No automatic migration runs on application start.

For PostgreSQL, set `DATABASE_URL` in `movo/.env` or the existing parent `.env`. For providers requiring TLS, set `DATABASE_SSL=true`; certificate verification remains enabled. After verifying the database target:

```powershell
npm.cmd run db:seed
npm.cmd run dev:full
```

Seeding is transactional and upserts imported graphs into `public.movo_venues`. Existing rows retain their publication state on update. The Node API returns bundled data with a visible source note when the database is unavailable or empty. Endpoints: `GET /api/health`, `GET /api/venues`, `POST /api/route` with `{venueId,target,profile,pickup:{lat,lon},options:{blocked,strict,designatedOnly,maxDistance}}`.

For hosted Supabase, run `supabase/schema.sql` in the SQL editor, then import records through a trusted admin or server. Each row has `id`, `name`, the full `graph` JSON, and `published=true`. Set only these **public** build variables and rebuild:

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLIC_PUBLISHABLE_OR_ANON_KEY
```

The schema enables Row Level Security. Browser clients can select only published venues and have no insert/update/delete policy. Never put a service-role key, database password, or secret key in a `VITE_` variable. The static Sites preview does not host the local Express server; it uses bundled data or the optional Supabase Data API.

## Sources

- Indoor data: the supplied MBTA GTFS archive, with its publisher/version retained per venue.
- [GTFS pathways](https://gtfs.org/getting-started/features/pathways/)
- [MBTA GTFS extensions](https://github.com/mbta/gtfs-documentation/blob/master/reference/gtfs.md)
- [Supabase data security](https://supabase.com/docs/guides/database/secure-data)
- [Tailwind with Vite](https://tailwindcss.com/docs/installation/using-vite)

The source is organized under `src/lib` (routing, data, translations), `src/components` (maps), `server` (API/database), `scripts` (import/seed), and `tests` (routing regression tests).
## Search and navigation orientation

In Edit trip, submit either address field to search Photon (OpenStreetMap), or choose its map button and tap a point. Search queries go to the configured Photon endpoint (`VITE_PHOTON_URL`, default https://photon.komoot.io/api/). The public service is for modest use. Search results and pins preserve the chosen destination. Within 160 m of a known venue or entrance you can opt into its indoor graph. Ordinary road trips skip the station matrix and allow a road endpoint up to 500 m from the destination. Confirm any remaining walking connection separately.

The 2D map follows GPS course outdoors, falling back to the matched road segment. Indoors it follows the next nonzero segment as you confirm checkpoints. The compass switches between follow and north-up. The 3D model is manually controlled. Start uses your current device position instead of the planned pickup.
#   M O V O  
 #   M O V O  
 