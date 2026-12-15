@echo off
rem Starts the whole app on this computer. Stop it with Ctrl+C.
rem   run        the API runs in Docker; the web app runs here and reloads when you save a file
rem   run built  everything is built and runs in Docker, as when it is deployed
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
if errorlevel 1 (
  echo Starting Docker Desktop. This can take a minute or two.
  docker desktop start
)

rem Docker Desktop can be open before its engine answers, so wait for it.
set tries=0
:wait
docker info >nul 2>&1
if not errorlevel 1 goto ready
set /a tries+=1
if %tries% geq 45 (
  echo Docker Desktop is not running. Start it, then run this again.
  exit /b 1
)
ping -n 5 127.0.0.1 >nul
goto wait
:ready

call npx --yes supabase@3.6.0 start
if errorlevel 1 exit /b 1
call npx --yes supabase@3.6.0 migration up
if errorlevel 1 exit /b 1

echo.
echo The app will be at http://localhost:5173
echo Emails it sends appear at http://127.0.0.1:54324
echo.

if /i "%~1"=="built" (
  docker compose up --build
  exit /b %errorlevel%
)

docker compose up --build -d api worker
if errorlevel 1 exit /b 1

if not exist web\node_modules call npm --prefix web ci
if errorlevel 1 exit /b 1

echo Changes to files in web\src show up in the browser by themselves.
echo Changes to the API need "run" again.
echo.
cd web
call npm run dev
cd ..
docker compose stop api worker
