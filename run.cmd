@echo off
rem Starts the whole app on this computer. Stop it with Ctrl+C.
setlocal
cd /d "%~dp0"

if not exist .env (
  echo .env is missing. See "Run it on your computer" in README.md.
  exit /b 1
)

rem A dev or preview server left running would answer http://localhost:5173 instead.
netstat -ano -p tcpv6 | findstr /r /c:"\[::1\]:5173 .*LISTENING" >nul
if not errorlevel 1 (
  echo Another program is using port 5173, probably "npm run dev" or "npm run preview".
  echo Close it, then run this again.
  exit /b 1
)

docker info >nul 2>&1
if errorlevel 1 docker desktop start
docker info >nul 2>&1
if errorlevel 1 (
  echo Docker Desktop is not running. Start it, then run this again.
  exit /b 1
)

call npx --yes supabase@3.6.0 start
if errorlevel 1 exit /b 1
call npx --yes supabase@3.6.0 migration up
if errorlevel 1 exit /b 1

echo.
echo Building. The app will be at http://localhost:5173
echo Emails it sends appear at http://127.0.0.1:54324
echo.
docker compose up --build
