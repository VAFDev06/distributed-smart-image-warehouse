@echo off
setlocal

title Smart Image Warehouse - Service Status

echo ============================================================================
echo   Smart Image Warehouse - Service Status
echo ============================================================================
echo.

set "SCRIPT_DIR=%~dp0"
for %%I in ("%SCRIPT_DIR%..\..") do set "REPO_ROOT=%%~fI"
cd /d "%REPO_ROOT%"

where docker >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Docker CLI is not installed or not on PATH.
    exit /b 1
)

docker info >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Docker Engine is not running.
    exit /b 1
)

echo [Containers]
docker compose ps
echo.

where curl >nul 2>&1
if not errorlevel 1 (
    echo [Gateway Health Check: http://localhost/healthz]
    curl -sS --max-time 4 http://localhost/healthz
    echo.
    echo.
) else (
    echo [INFO] curl not found; skipping HTTP health probe.
)

endlocal
exit /b 0
