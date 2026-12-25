$ErrorActionPreference = "Stop"

$repoRoot = $PSScriptRoot
$backendDir = Join-Path $repoRoot "backend"
$venvPython = Join-Path $repoRoot ".venv\Scripts\python.exe"
$python = if (Test-Path $venvPython) { $venvPython } else { "python" }
$backendProcess = $null
$frontendProcess = $null

if (-not (Test-Path (Join-Path $backendDir "requirements.txt"))) {
    Write-Error "Backend requirements were not found at $backendDir."
    exit 1
}

$pythonVersion = [string](& $python --version 2>&1)
if ($LASTEXITCODE -ne 0) {
    Write-Error "Python 3.10+ is required. Install Python and ensure it is on PATH."
    exit 1
}
$versionMatch = [regex]::Match($pythonVersion, "Python (\d+)\.(\d+)")
if (-not $versionMatch.Success) {
    Write-Error "Could not determine the Python version from: $pythonVersion"
    exit 1
}
$pythonMajor = [int]$versionMatch.Groups[1].Value
$pythonMinor = [int]$versionMatch.Groups[2].Value
if ($pythonMajor -lt 3 -or ($pythonMajor -eq 3 -and $pythonMinor -lt 10)) {
    Write-Error "Python 3.10 or newer is required; found $pythonVersion."
    exit 1
}
Write-Host "Using $python ($pythonVersion)"

& $python -c "import fastapi, uvicorn, aiosqlite, astroquery, astropy, numpy, pandas, loguru, pydantic_settings" 2>$null
if ($LASTEXITCODE -ne 0) {
    Write-Error "Backend dependencies are missing. Install them with: $python -m pip install -r `"$backendDir\requirements.txt`""
    exit 1
}

foreach ($port in @(3000, 5000)) {
    $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $port)
    try {
        $listener.Start()
        $listener.Stop()
    }
    catch {
        $listener.Stop()
        Write-Error "Port $port is already in use. Stop that process before starting the project."
        exit 1
    }
}

if (-not (Test-Path (Join-Path $repoRoot "data\gaia_catalog.db"))) {
    Write-Warning "data\gaia_catalog.db is missing; the viewer will use the 20-star sample catalog."
    Write-Host "Build the full local catalog with: $python backend\scripts\download_gaia_catalog.py --mag-limit 7.0 --output data\gaia_catalog.db"
}

try {
    $backendProcess = Start-Process -FilePath $python `
        -ArgumentList "-m uvicorn app:app --host 127.0.0.1 --port 5000" `
        -WorkingDirectory $backendDir -PassThru
    $frontendProcess = Start-Process -FilePath $python `
        -ArgumentList "-m http.server 3000 --bind 127.0.0.1" `
        -WorkingDirectory $repoRoot -PassThru

    $apiReady = $false
    $viewerReady = $false
    for ($attempt = 0; $attempt -lt 30 -and (-not $apiReady -or -not $viewerReady); $attempt++) {
        if (-not $apiReady) {
            try {
                $null = Invoke-RestMethod -Uri "http://127.0.0.1:5000/health" -TimeoutSec 2
                $apiReady = $true
            }
            catch { }
        }
        if (-not $viewerReady) {
            try {
                $response = Invoke-WebRequest -Uri "http://127.0.0.1:3000/viewer/index.html" -UseBasicParsing -TimeoutSec 2
                $viewerReady = $response.StatusCode -eq 200
            }
            catch { }
        }
        if (-not $apiReady -or -not $viewerReady) {
            Start-Sleep -Seconds 1
        }
    }

    if (-not $apiReady -or -not $viewerReady) {
        throw "Startup health checks failed (API: $apiReady; viewer: $viewerReady)."
    }

    Write-Host "`nCosmic-Web Explorer is ready:" -ForegroundColor Green
    Write-Host "  Viewer:   http://localhost:3000/viewer/index.html"
    Write-Host "  API:      http://localhost:5000"
    Write-Host "  Health:   http://localhost:5000/health"
}
catch {
    foreach ($process in @($frontendProcess, $backendProcess)) {
        if ($null -ne $process -and -not $process.HasExited) {
            Stop-Process -Id $process.Id -ErrorAction SilentlyContinue
        }
    }
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
}
