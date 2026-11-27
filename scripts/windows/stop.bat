@echo off
setlocal

title Smart Image Warehouse - Safe Stop

echo ============================================================================
echo   Smart Image Warehouse - Stopping Local Stack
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

echo Stopping containers gracefully (persistent database, storage, and queue volumes are preserved)...
docker compose down
if errorlevel 1 (
    echo [ERROR] Failed to stop Docker Compose stack.
    exit /b 1
)

echo.
echo [OK] Smart Image Warehouse stopped cleanly. Persistent volumes were NOT deleted.
endlocal
exit /b 0
