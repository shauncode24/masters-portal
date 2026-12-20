@echo off
rem Reads the hosted app's uploads on this computer. Stop it with Ctrl+C.
cd /d "%~dp0"
api\.venv\Scripts\python scripts\hosted_worker.py %*
