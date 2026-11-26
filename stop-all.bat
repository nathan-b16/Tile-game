@echo off
rem Stops what start-all.bat started: the Supabase backend and the website window.
rem (Stop the app with Ctrl+C in its window. Saved data stays in Docker for next time.)
setlocal
cd /d "%~dp0"

echo Stopping the Supabase backend...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\supabase.ps1" stop

echo Closing the website window...
taskkill /fi "WINDOWTITLE eq Twirly Tiles website*" /t /f >nul 2>&1

echo Done.
