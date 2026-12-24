@echo off
rem Double-click to start Watch Kit on Windows (needs Node.js 18+, nodejs.org). Close this window to stop it.
cd /d "%~dp0"
where node >nul 2>nul || (echo Watch Kit needs Node.js 18 or newer: https://nodejs.org & pause & exit /b 1)
start "" http://localhost:4400
node server.mjs %*
