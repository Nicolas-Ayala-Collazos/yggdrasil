@echo off
setlocal
set PYTHONUTF8=1
if exist "%~dp0.venv\Scripts\python.exe" (
    "%~dp0.venv\Scripts\python.exe" "%~dp0scripts\plataforma.py"
) else (
    python "%~dp0scripts\plataforma.py"
)
if errorlevel 1 pause
