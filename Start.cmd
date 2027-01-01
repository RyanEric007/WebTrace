@echo off
setlocal
cd /d "%~dp0" || exit /b 1
where uv >nul 2>&1 || (
 echo Install uv first, then reopen this launcher.
 echo https://docs.astral.sh/uv/
 pause
 exit /b 1
)
uv sync --locked || goto failed
uv run --locked playwright install chromium --only-shell || goto failed
uv run --locked streamlit run app.py --server.address 127.0.0.1 --server.port 8501
if errorlevel 1 goto failed
exit /b 0
:failed
echo WebTrace could not start. Review the error above.
pause
exit /b 1
