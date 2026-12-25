# Backend API

FastAPI service for the local Gaia DR3 catalog and optional on-demand Gaia Archive queries. Gaia DR3 is a fixed release; archive queries are not live observations.

## Run locally

Install dependencies from the repository root:

```powershell
python -m pip install -r backend\requirements.txt
```

Then start the API from `backend`:

```powershell
Push-Location backend
python -m uvicorn app:app --host 127.0.0.1 --port 5000
Pop-Location
```

The health endpoint is `GET /health`; interactive docs are at `/docs` in development mode.

## Endpoints

| Method | Path | Data source | Purpose |
|---|---|---|---|
| `GET` | `/health` | Local service | Health and cache status |
| `GET` | `/api/stars/bright-catalog` | Local SQLite, or bundled 20-star JSON fallback | Load the full-sky base layer |
| `GET` | `/api/stars/region` | Local SQLite | Search a cone by RA, Dec, radius (degrees), and result limit |
| `POST` | `/api/stars/cone` | Gaia Archive TAP+ | On-demand archive cone query |
| `POST` | `/api/stars/frustum` | Gaia Archive TAP+ | Approximate cone query for a camera direction; not exact frustum culling |

The local database is `data/gaia_catalog.db` at the repository root and is not included in Git. Build it with `backend/scripts/download_gaia_catalog.py`; see the root README for setup instructions. If it is absent, only the small bundled sample is available.

## Tests

From `backend`:

```powershell
python -m unittest discover -s tests -v
```

The API route tests mock the archive service and make no external requests.

## Docker

The root `Dockerfile` installs the pinned backend requirements onto `python:3.12-slim`, copies the app and viewer assets, and runs both services with the repository's process supervisor. From the repository root, build and launch with `docker compose up --build`; the viewer is served on port 3000 and the API on port 5000.
