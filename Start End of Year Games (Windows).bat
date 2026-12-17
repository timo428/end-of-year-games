@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js fehlt: https://nodejs.org & start https://nodejs.org & pause & exit /b)
start "" http://localhost:8080
node server.js
