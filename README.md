# MOVO

### Accessible journeys from street to platform

MOVO is an accessible transit-navigation prototype for Boston. It combines road routing, entrance selection, and indoor station pathways so a journey can continue from a pickup point to a platform.


## Contents

- [What MOVO does](#what-movo-does)
- [Run locally](#run-locally)
- [Data and limitations](#data-and-limitations)
- [Update the transit data](#update-the-transit-data)
- [Storage and deployment](#storage-and-deployment)
- [Providers](#providers)
- [Project layout](#project-layout)

## What MOVO does

- **Plans outdoor-to-indoor journeys.** Compares road approaches to venue entrances, then routes through the selected indoor graph.
- **Accounts for mobility needs.** Offers wheelchair, limited-walking, visual-impairment, and unrestricted profiles, with options for walking distance, known accessibility, elevator outages, and designated drop-offs.
- **Shows the route and its uncertainty.** Uses OpenStreetMap road data and GTFS pathways; unknown accessibility attributes are not treated as verified.
- **Supports venue editing.** Create venues and pathways in the browser, then import or export versioned JSON. Browser edits are local to that browser and do not update the bundled MBTA feed or publish to other devices.
- **Includes guidance tools.** Foreground GPS and step-based progress estimates are optional; indoor checkpoints and arrival require manual confirmation. The interface includes English, Hindi, and Bengali text, keyboard controls, high contrast, and reduced-motion support.

## Run locally

**Requirements:** Node.js 22. Python 3.10+ is needed only to import GTFS data.

```powershell
Set-Location D:\MOVO\movo
npm.cmd ci
npm.cmd run dev:full
```

Open the Vite URL printed in the terminal (normally `http://127.0.0.1:5173`). `dev:full` starts the frontend and Node API. A database is optional; the app can use its bundled venue data.

Useful checks and preview:

```powershell
npm.cmd test
npm.cmd run build
npm.cmd run preview
```

The opt-in live-provider smoke test makes real requests to public map and routing services:

```powershell
$env:MOVO_LIVE_OSM='1'
npx.cmd playwright test tests/browser/osm-live.spec.js
```

Browser tests use port `5174` by default. Set `MOVO_TEST_URL` if the Vite server is running at another URL.

## Data and limitations

The bundled MBTA snapshot is dated **December 12, 2026** and should be updated before real-world evaluation. It contains 275 stations: 98 with indoor graphs (2,685 nodes and 9,429 internal pathways), plus 7,756 other stops. The graph includes two links between Downtown Crossing and Park Street; select the combined station entry in **Indoor only** to use that passage.

Keep these boundaries in mind:

- Indoor pathways come from GTFS coordinates and level indices, not surveyed floor plans. Vertical separation in the 3D view is illustrative.
- Imported drop-off candidates are not verified legal or accessible curbside bays. Imported bays default to `designated: false`; change that only after validation.
- The road leg uses OSRM driving routes, not live traffic or pedestrian routing. Public provider availability and limits apply.
- A pickup must snap within 250 m of a drivable road; an entrance approach must snap within 80 m. Dashed amber gaps are unverified and excluded from journey time.
- GPS guidance runs in the foreground. Indoors, the selected floor is assumed and checkpoints, floor changes, and arrival must be confirmed manually. Motion-based progress can drift.
- Elevator status, widths, slopes, and tactile coverage may be unknown. Strict accessibility mode can return no route when critical data is missing. There is no live elevator feed, background GPS guidance, BLE/Wi-Fi localization, QR-camera scanning, staff booking, or live traffic.

Use the app to explore and test the workflow—not as a substitute for checking current conditions at a venue.

## Update the transit data

Import selected stations from the supplied archive:

```powershell
python scripts/import_gtfs.py ../MBTA_GTFS.zip
```

Import every station with pathways from another feed:

```powershell
python scripts/import_gtfs.py path\to\new-feed.zip --all
```

`--all` replaces `public/data/venues.json`. Use `--out path\to\file.json` to write elsewhere, then rebuild to update a deployment. The importer retains the feed publisher and version with each venue.

Custom venues can be created in **Venue data** or imported as versioned JSON. Multiple venues may be supplied as an array; IDs for venues, nodes, edges, and drop-offs must be unique. A minimal shape is:

```json
{
  "schemaVersion": 1,
  "id": "hospital-a",
  "name": "Hospital A",
  "city": "Kolkata",
  "lat": 22.57,
  "lon": 88.36,
  "nodes": [
    {
      "id": "gate-a",
      "name": "Gate A",
      "kind": "entrance",
      "lat": 22.57,
      "lon": 88.36,
      "level": 0,
      "levelName": "Ground",
      "wheelchair": true
    },
    {
      "id": "opd-b",
      "name": "OPD B",
      "kind": "platform",
      "lat": 22.5701,
      "lon": 88.36,
      "level": 0,
      "levelName": "Ground",
      "wheelchair": true
    }
  ],
  "edges": [
    {
      "id": "corridor-a",
      "source": "gate-a",
      "target": "opd-b",
      "mode": 1,
      "bidirectional": true,
      "length": 12,
      "width": 1.5,
      "slope": 0,
      "tactile": true,
      "status": "open",
      "sign": "OPD B"
    }
  ],
  "dropoffs": [
    {
      "id": "bay-a",
      "nodeId": "gate-a",
      "name": "Accessible bay A",
      "lat": 22.57,
      "lon": 88.36,
      "designated": false,
      "accessible": true,
      "roadDelaySeconds": 0
    }
  ]
}
```

GTFS pathway modes are: 1 walkway, 2 stairs, 3 moving sidewalk, 4 escalator, 5 elevator, 6 fare gate, and 7 exit gate. Distances and widths are metres; slope is rise/run. `null` means unknown, not verified. Use the same `facilityId` in both directions of an elevator to support outage simulation. Closed edges are excluded from routing. Optional `wheelchairLength` and `wheelchairSeconds` override the standard edge values for step-free profiles.

## Storage and deployment

### Optional PostgreSQL backend

Set server-only `DATABASE_URL` and, when needed, `DATABASE_SSL=true` in the project `.env` or its parent `.env`. The Node backend reads these values; they are not browser build variables. To initialize and seed the database:

```powershell
# First review the target database and apply supabase/schema.sql.
npm.cmd run db:seed
```

Seeding is transactional and upserts venue graphs into `public.movo_venues`; existing publication state is retained. The API exposes `GET /api/health`, `GET /api/venues`, and `POST /api/route`. No migration or seed runs automatically at startup.

### Optional hosted Supabase

Run `supabase/schema.sql`, then set the public build variables and rebuild:

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLIC_PUBLISHABLE_OR_ANON_KEY
```

The schema enables row-level security: browser clients can read published venues but cannot insert, update, or delete them. **Never put a service-role key, database password, or other secret in a `VITE_` variable.** Static hosting does not run the local Express API; use bundled data or the Supabase Data API there.

## Providers

The default light-use setup does not require a map API key:

```dotenv
VITE_OSM_TILE_URL=https://tile.openstreetmap.org/{z}/{x}/{y}.png
VITE_OSRM_URL=https://routing.openstreetmap.de/routed-car
OSRM_URL=https://routing.openstreetmap.de/routed-car
```

`VITE_OSRM_URL` is used by the browser; `OSRM_URL` is used by the Node API. Both must support OSRM table and route services, driving profiles, GeoJSON geometry, and browser CORS. Pickup and destination coordinates are sent to the road provider; mobility preferences stay in the browser planner.

The default OSM tile and routing services are shared, best-effort infrastructure. For broader production use, configure suitable dedicated services and application-wide rate limiting. Per-browser throttling is not a global limit. MOVO honors tile cache headers, displays attribution, and does not prefetch or download offline tiles. See the [OSM tile usage policy](https://operations.osmfoundation.org/policies/tiles/) and [routing provider policy](https://routing.openstreetmap.de/about.html).

## Project layout

```text
src/
  components/   map, venue, and journey UI
  lib/          routing, data, localization, and device helpers
  screens.css   application layout and styling
server/         Express API and optional database access
scripts/        GTFS import and database seeding
public/data/    bundled venue graphs and station data
supabase/       database schema
tests/          unit and browser tests
```

## Sources

- Indoor transit data: supplied MBTA GTFS archive; publisher and feed version are retained per venue.
- [GTFS pathways](https://gtfs.org/getting-started/features/pathways/)
- [MBTA GTFS extensions](https://github.com/mbta/gtfs-documentation/blob/master/reference/gtfs.md)
- [Supabase data security](https://supabase.com/docs/guides/database/secure-data)
- [Tailwind CSS with Vite](https://tailwindcss.com/docs/installation/using-vite)
