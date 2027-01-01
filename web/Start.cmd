@echo off
cd /d "%~dp0"
where node >nul 2>&1 || (echo Install Node.js 22 or newer first. & pause & exit /b 1)
if not exist duckdb-mvp.wasm if not exist dist\duckdb-mvp.wasm (
 call npm ci || goto missing
 call npm run build || goto missing
)
set WEBTRACE_OPEN=1
node serve.mjs
pause
exit /b
:missing
echo Run npm ci then npm run build in this directory.
pause
