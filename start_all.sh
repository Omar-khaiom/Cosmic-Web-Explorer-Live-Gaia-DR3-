#!/usr/bin/env bash
set -Eeuo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$REPO_ROOT"

if [[ -x "$REPO_ROOT/.venv/bin/python" ]]; then
    PYTHON="$REPO_ROOT/.venv/bin/python"
elif command -v python3 >/dev/null 2>&1; then
    PYTHON="$(command -v python3)"
else
    echo "Python 3.10+ is required." >&2
    exit 1
fi

if ! "$PYTHON" -c 'import sys; sys.version_info >= (3, 10) or sys.exit("Python 3.10+ is required.")'; then
    exit 1
fi

if ! "$PYTHON" -c "import fastapi, uvicorn, aiosqlite, astroquery, astropy, numpy, pandas, loguru, pydantic_settings" 2>/dev/null; then
    echo "Backend dependencies are missing. Install them with:" >&2
    echo "  $PYTHON -m pip install -r \"$REPO_ROOT/backend/requirements.txt\"" >&2
    exit 1
fi

if ! "$PYTHON" -c 'import socket, sys
for port in (3000, 5000):
    with socket.socket() as sock:
        try:
            sock.bind(("127.0.0.1", port))
        except OSError:
            print(f"Port {port} is already in use.", file=sys.stderr)
            sys.exit(1)'; then
    echo "Stop the process using the occupied port before starting the project." >&2
    exit 1
fi

if [[ ! -f "$REPO_ROOT/data/gaia_catalog.db" ]]; then
    echo "data/gaia_catalog.db is missing; the viewer will use the 20-star sample catalog."
    echo "Build the full catalog with:"
    echo "  $PYTHON backend/scripts/download_gaia_catalog.py --mag-limit 7.0 --output data/gaia_catalog.db"
fi

BACKEND_PID=""
FRONTEND_PID=""

cleanup() {
    [[ -z "$FRONTEND_PID" ]] || kill "$FRONTEND_PID" 2>/dev/null || true
    [[ -z "$BACKEND_PID" ]] || kill "$BACKEND_PID" 2>/dev/null || true
    [[ -z "$FRONTEND_PID" ]] || wait "$FRONTEND_PID" 2>/dev/null || true
    [[ -z "$BACKEND_PID" ]] || wait "$BACKEND_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

(
    cd "$REPO_ROOT/backend"
    exec "$PYTHON" -m uvicorn app:app --host 127.0.0.1 --port 5000
) &
BACKEND_PID=$!

(
    cd "$REPO_ROOT"
    exec "$PYTHON" -m http.server 3000 --bind 127.0.0.1
) &
FRONTEND_PID=$!

API_READY=false
VIEWER_READY=false
for _ in {1..30}; do
    if curl --silent --fail --max-time 2 http://127.0.0.1:5000/health >/dev/null; then
        API_READY=true
    fi
    if curl --silent --fail --max-time 2 http://127.0.0.1:3000/viewer/index.html >/dev/null; then
        VIEWER_READY=true
    fi
    if [[ "$API_READY" == true && "$VIEWER_READY" == true ]]; then
        break
    fi
    sleep 1
done

if [[ "$API_READY" != true || "$VIEWER_READY" != true ]]; then
    echo "Startup health checks failed (API: $API_READY; viewer: $VIEWER_READY)." >&2
    exit 1
fi

echo "Cosmic-Web Explorer is ready:"
echo "  Viewer: http://localhost:3000/viewer/index.html"
echo "  API:    http://localhost:5000"
echo "  Health: http://localhost:5000/health"
echo "Press Ctrl+C to stop both servers."

wait
