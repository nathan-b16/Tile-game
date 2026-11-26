@echo off
rem Starts everything for local development:
rem   1. Docker Desktop (if it isn't running yet)
rem   2. Supabase backend  - API http://127.0.0.1:54321, emails http://127.0.0.1:54324, admin http://127.0.0.1:54323
rem   3. Website           - http://localhost:5055  (own window)
rem   4. The app (Expo)    - in this window: QR code for your phone, press w for the web version
rem Run from anywhere:  C:\apps\SqColor\start-all.bat      Stop with: stop-all.bat
setlocal
cd /d "%~dp0"

echo.
echo [1/4] Docker...
docker info >nul 2>&1
if not errorlevel 1 goto docker_ok
echo       Starting Docker Desktop, this can take a minute...
start "" "%ProgramFiles%\Docker\Docker\Docker Desktop.exe"
:wait_docker
timeout /t 3 /nobreak >nul
docker info >nul 2>&1
if errorlevel 1 goto wait_docker
:docker_ok
echo       Docker is running.

echo.
echo [2/4] Supabase backend...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\supabase.ps1" status >nul 2>&1
if not errorlevel 1 goto supabase_ok
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\supabase.ps1" start
if not errorlevel 1 goto supabase_ok
echo       Supabase did not start. See the messages above.
pause
exit /b 1
:supabase_ok
echo       Supabase is running.

echo.
echo [3/4] Website on http://localhost:5055 ...
start "Twirly Tiles website" /d "%~dp0" cmd /k node web\tools\serve.cjs web 5055

echo.
echo ============================================================
echo   Website            http://localhost:5055
echo   Sign-in emails     http://127.0.0.1:54324   (codes arrive here; emptied on restart)
echo   Database admin     http://127.0.0.1:54323
echo   Backend API        http://127.0.0.1:54321
echo ============================================================

echo.
echo [4/4] The app (Expo)...
echo       Scan the QR code with Expo Go, or press w to open it in the browser.
echo.
call npx expo start
