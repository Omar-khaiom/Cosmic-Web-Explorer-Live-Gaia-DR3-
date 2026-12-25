# Cosmic-Web Explorer — Gaia DR3

An interactive Three.js star viewer with a local-horizon sky chart. It uses Gaia DR3, a fixed catalog release—not live telescope observations.

## What the app currently does

- Loads a local SQLite catalog for its full-sky bright-star layer. The prepared local database contains 21,329 Gaia DR3 stars brighter than magnitude 7; it is ignored by Git and must be downloaded separately.
- Queries sky regions from that same local catalog. Region navigation does not fetch deeper stars unless the local database itself contains them.
- Provides optional Gaia Archive cone/frustum API routes. These are on-demand queries of archived data; the frustum route is currently an approximate cone query, not exact camera-frustum culling.
- Includes star search/details, coordinate-frame controls, and Sky Tonight. Sky Tonight uses the loaded catalog and approximate solar-system positions.
- Bundles Three.js r188 as a local ES module; the viewer does not depend on a CDN at runtime.
- Falls back to the bundled 20-star sample when the SQLite catalog is absent.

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
- `POST /api/stars/cone` — on-demand Gaia Archive cone query
- `POST /api/stars/frustum` — approximate Gaia Archive cone query for a view direction

Archive queries require a working Gaia TAP+ connection. The viewer's regular catalog and region requests use the local database instead.

## Development checks

```powershell
Push-Location backend
..\.venv\Scripts\python.exe -m unittest discover -s tests -v
Pop-Location
```
