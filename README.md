# Cosmic-Web Explorer — Gaia DR3

An interactive Three.js star viewer with a local-horizon sky chart. It uses Gaia DR3, a fixed catalog release—not live telescope observations.

## What the app currently does

- Loads up to 100,000 quality-filtered Gaia DR3 sources into the main 3D viewer, then merges the local bright-star catalog (21,329 stars brighter than magnitude 7) so familiar/named stars remain available. The prepared bright catalog database is ignored by Git and must be downloaded separately.
- Queries sky regions from that same local catalog. Region navigation does not fetch deeper stars unless the local database itself contains them.
- Provides optional Gaia Archive cone/frustum API routes. These are on-demand queries of archived data; the frustum route is currently an approximate cone query, not exact camera-frustum culling.
- Adds a top-down Milky Way atlas reusing the main Gaia sample, 199 measured VLBI maser/parallax anchors from Reid et al. (2019), and a separate published logarithmic-spiral model. The Gaia sample is magnitude-limited and incomplete; direct inverse-parallax distances do not make it a complete or uniformly dense Galaxy census. If the atlas sample cannot load, the main viewer explicitly reports that it is showing only the bright catalog.
- Includes star search/details, coordinate-frame controls, and Sky Tonight. Sky Tonight uses the loaded catalog and approximate solar-system positions.
- Bundles Three.js r188 as a local ES module; the viewer does not depend on a CDN at runtime.
- Falls back to the bundled 20-star sample when the local bright catalog is absent and the Gaia atlas API is unavailable.

## Requirements

- Python 3.10 or newer
- Network access for dependency installation, Gaia catalog downloads, and optional Gaia Archive queries

## Quick start

### Windows PowerShell

From the repository root:

```powershell
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
.\start_all.ps1
```

Or run `start_all.bat`. The launcher starts the API on port 5000 and the static viewer on port 3000, then verifies both health endpoints. It exits with an error if dependencies are missing or either port is occupied.

### Linux or macOS

From the repository root:

```bash
python3 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
chmod +x start_all.sh
./start_all.sh
```

Open <http://localhost:3000/viewer/index.html>. API health is at <http://localhost:5000/health>; interactive API docs are at <http://localhost:5000/docs>.

## Run with Docker

Build a self-contained image from the included Python base and start both services:

```powershell
docker compose up --build
```

Open <http://localhost:3000/viewer/index.html>; the API is at <http://localhost:5000>. Compose exposes both ports and checks that the API and viewer respond. To stop the services, run `docker compose down`.

## Download the full local catalog

Without `data/gaia_catalog.db`, the app uses the 20-star fallback. To build the local Gaia DR3 catalog, run this from the repository root; the download requires internet access and may take several minutes:

```powershell
.\.venv\Scripts\python.exe backend\scripts\download_gaia_catalog.py --mag-limit 7.0 --output data\gaia_catalog.db
```

Linux/macOS:

```bash
.venv/bin/python backend/scripts/download_gaia_catalog.py --mag-limit 7.0 --output data/gaia_catalog.db
```

Restart the backend after downloading. The generated database is intentionally excluded from Git.

## API overview

- `GET /health` — service and cache status
- `GET /api/stars/bright-catalog?mag_limit=7` — local catalog base layer
- `GET /api/stars/region?ra=266.4&dec=-29&radius=5&limit=1000` — local catalog cone search; radius is in degrees
- `GET /api/stars/galaxy-atlas?max_stars=100000` — bundled all-sky random-index Gaia DR3 sample from MAST TAP; queries MAST if the bundle is missing
- `GET /api/stars/local-neighborhood?radius_pc=1000&max_stars=100000` — quality-filtered Gaia DR3 sample around the Sun; distance is derived from parallax
- `POST /api/stars/cone` — on-demand Gaia Archive cone query
- `POST /api/stars/frustum` — approximate Gaia Archive cone query for a view direction

The main 3D viewer and the top-down atlas use a bundled Gaia DR3 TAP sample from the MAST mirror (`dbo.gaia_source`) rather than ESA TAP+, which serves the existing cone/frustum routes. The compressed sample is `data/gaia_dr3_atlas_sample.csv.gz`; if it is absent, the API can query MAST directly. Its selection is `random_index < 1,650,000`, `G < 17`, parallax S/N ≥ 5, and RUWE < 1.4, returning up to 100,000 sources. The bundled pull contains 99,136 stars; its median inverse-parallax distance was about 1.8 kpc, and only 89 were beyond 10 kpc. The main 3D layer also merges the local bright catalog, deduplicated by Gaia source ID. The 3D point shader dims distant stars but keeps nonzero opacity beyond 600 pc so the global sample remains visible; verify the rendered canvas as well as the HUD count when changing this layer. These figures illustrate why the Gaia layer alone does not densely map the far side of the Galaxy. The map adds the 199 high-mass star-forming-region VLBI parallax measurements in [Reid et al. (2019)](https://content.cld.iop.org/journals/0004-637X/885/2/131/revision1/apjab4a11t1_mrt.txt) as a distinct tracer layer. The five logarithmic arm curves use the published fit in [Denyshchenko et al. (2023)](https://arxiv.org/abs/2308.14021); they remain a model overlay, not observed Gaia star classifications or a direct map of arm membership.

## Development checks

```powershell
Push-Location backend
..\.venv\Scripts\python.exe -m unittest discover -s tests -v
Pop-Location
```
