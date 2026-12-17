@echo off
setlocal
set "NSSM=C:\tools\nssm\nssm.exe"
set "CF=C:\Program Files (x86)\cloudflared\cloudflared.exe"

echo =====================================================
echo   Uninstall StudyTrace & StudyTraceCloudflared NSSM
echo   (Will NOT touch FundManagementCloudflaredTunnel)
echo =====================================================
echo.

net session >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Please right-click this file and select "Run as administrator".
    pause
    exit /b 1
)

echo [1/4] Stopping StudyTrace and StudyTraceCloudflared...
"%NSSM%" stop StudyTrace
"%NSSM%" stop StudyTraceCloudflared
ping -n 4 127.0.0.1 >nul

echo [2/4] Removing NSSM service registrations...
"%NSSM%" remove StudyTrace confirm
"%NSSM%" remove StudyTraceCloudflared confirm

echo [3/4] Deleting old Cloudflare Tunnel (study-trace)...
if exist "%CF%" (
    "%CF%" tunnel cleanup study-trace
    "%CF%" tunnel delete -f study-trace
) else (
    echo [SKIP] cloudflared.exe not found at %CF%
)

echo [4/4] Remaining related services:
powershell -NoProfile -Command "Get-Service | Where-Object { $_.Name -match 'study|cloudflared' } | Format-Table Name, Status, StartType -AutoSize"
echo.
echo Done. You can close this window.
pause
