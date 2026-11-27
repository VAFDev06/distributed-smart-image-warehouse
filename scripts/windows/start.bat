@echo off
setlocal enabledelayedexpansion

title Smart Image Warehouse - Local Quick Start

echo ============================================================================
echo   Smart Image Warehouse - Windows Local Development Startup
echo ============================================================================
echo.

REM Resolve repository root (two levels above scripts\windows)
set "SCRIPT_DIR=%~dp0"
for %%I in ("%SCRIPT_DIR%..\..") do set "REPO_ROOT=%%~fI"
cd /d "%REPO_ROOT%"

REM 1. Check Docker installation
echo [1/7] Checking Docker CLI installation...
where docker >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Docker CLI was not found on PATH.
    echo         Please install Docker Desktop for Windows from https://www.docker.com/products/docker-desktop/
    exit /b 1
)

REM 2. Check Docker Engine daemon
echo [2/7] Checking Docker Engine status...
docker info >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Docker Engine is not running or unreachable.
    echo         Please start Docker Desktop and wait until it reports "Engine running".
    exit /b 1
)

REM 3. Check Docker Compose
echo [3/7] Checking Docker Compose availability...
docker compose version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Docker Compose plugin ("docker compose") is not available.
    echo         Please update Docker Desktop to a version that includes Compose v2.
    exit /b 1
)

REM 4. Check required .env file
echo [4/7] Checking environment configuration (.env)...
if not exist ".env" (
    if not exist ".env.example" (
        echo [ERROR] Neither .env nor .env.example exists in %REPO_ROOT%.
        exit /b 1
    )
    echo.
    echo [NOTICE] No .env file was found in the repository root.
    set /p "CREATE_ENV=Create .env from .env.example now? [Y/N]: "
    if /i "!CREATE_ENV!"=="Y" (
        copy ".env.example" ".env" >nul
        echo [OK] Created .env from .env.example.
        echo [IMPORTANT] Review .env and replace placeholder passwords/tokens before public exposure.
    ) else (
        echo [ABORTED] Startup cancelled. Create .env from .env.example and re-run start.bat.
        exit /b 1
    )
)

REM 5. Validate Compose configuration
echo [5/7] Validating Docker Compose configuration...
docker compose config -q
if errorlevel 1 (
    echo [ERROR] docker-compose.yml validation failed. Check your .env values and Compose syntax.
    exit /b 1
)
echo [OK] Compose configuration is valid.

REM 6. Start local all-in-one development services
echo [6/7] Starting Smart Image Warehouse local stack...
echo       (Note: Local stack runs single-host dev containers rather than the 4-node Linux topology.)
docker compose up -d --build
if errorlevel 1 (
    echo [ERROR] Failed to start one or more containers. Run "docker compose logs" for details.
    exit /b 1
)

REM 7. Display status
echo.
echo [7/7] Current Service Status:
echo ----------------------------------------------------------------------------
docker compose ps
echo ----------------------------------------------------------------------------
echo.
echo   Web App (Gateway):   http://localhost
echo   Backend Health:      http://localhost/healthz
echo   MinIO Console:       http://127.0.0.1:9001
echo   RabbitMQ Console:    http://127.0.0.1:15672
echo.
echo   To stop safely (preserving all data volumes), run: scripts\windows\stop.bat
echo   To inspect live status, run:                        scripts\windows\status.bat
echo.
endlocal
exit /b 0
