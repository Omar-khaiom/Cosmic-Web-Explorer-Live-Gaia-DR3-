#!/usr/bin/env python3
"""Run the API and static viewer as supervised container processes."""
import os
import signal
import subprocess
import sys
import threading
import time
from pathlib import Path


APP_ROOT = Path("/app")
BACKEND_ROOT = APP_ROOT / "backend"
shutdown_requested = threading.Event()


def request_shutdown(_signal_number, _frame):
    shutdown_requested.set()


def stop_processes(processes):
    for process in processes:
        if process.poll() is None:
            process.terminate()

    deadline = time.monotonic() + 10
    for process in processes:
        if process.poll() is None:
            try:
                process.wait(timeout=max(0, deadline - time.monotonic()))
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()


def main():
    if not BACKEND_ROOT.is_dir() or not (APP_ROOT / "viewer").is_dir():
        print("Backend or viewer directory is missing under /app.", file=sys.stderr)
        return 1

    signal.signal(signal.SIGTERM, request_shutdown)
    signal.signal(signal.SIGINT, request_shutdown)

    processes = []
    try:
        backend = subprocess.Popen(
            [
                sys.executable,
                "-m",
                "uvicorn",
                "app:app",
                "--host",
                "0.0.0.0",
                "--port",
                "5000",
                "--log-level",
                os.environ.get("LOG_LEVEL", "info").lower(),
            ],
            cwd=BACKEND_ROOT,
        )
        processes.append(backend)

        frontend = subprocess.Popen(
            [
                sys.executable,
                "-m",
                "http.server",
                "3000",
                "--bind",
                "0.0.0.0",
                "--directory",
                str(APP_ROOT),
            ],
            cwd=APP_ROOT,
        )
        processes.append(frontend)
        print(
            f"Started API (PID {backend.pid}) and viewer (PID {frontend.pid}).",
            flush=True,
        )

        while not shutdown_requested.wait(1):
            for name, process in (("API", backend), ("viewer", frontend)):
                exit_code = process.poll()
                if exit_code is not None:
                    print(
                        f"{name} exited unexpectedly with status {exit_code}.",
                        file=sys.stderr,
                        flush=True,
                    )
                    return exit_code or 1
        return 0
    except OSError as error:
        print(f"Could not start container services: {error}", file=sys.stderr)
        return 1
    finally:
        stop_processes(processes)


if __name__ == "__main__":
    raise SystemExit(main())
