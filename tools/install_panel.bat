@echo off
title AutoCaption v4.0 Installer
echo.
echo ========================================================
echo   AutoCaption Panel v4.0 - After Effects Installer
echo ========================================================
echo.

net session >nul 2>&1
if not %ERRORLEVEL%==0 (
    echo [ERROR] Administrator rights required to write into Program Files.
    echo.
    echo Please RIGHT-CLICK install_panel.bat and select:
    echo   "Run as administrator"
    echo.
    pause
    exit /b 1
)

set "SRC=d:\caption project\ae-scripts\ScriptUI Panels\AutoCaption_Panel.jsx"
set "DST=C:\Program Files\Adobe\Adobe After Effects 2024\Support Files\Scripts\ScriptUI Panels\AutoCaption_Panel.jsx"

if not exist "%SRC%" (
    echo [ERROR] Source file not found:
    echo   %SRC%&
    pause
    exit /b 1
)

echo Copying panel to After Effects 2024...
copy /Y "%SRC%" "%DST%"

if %ERRORLEVEL%==0 (
    echo.
    echo [SUCCESS] Installed AutoCaption_Panel.jsx (v4.0) cleanly!
    echo.
    echo Next steps:
    echo   1. Restart After Effects 2024
    echo   2. Open: Window -^> AutoCaption_Panel
    echo   3. Select a comp/layer, pick Language + Template, click GENERATE CAPTIONS
) else (
    echo.
    echo [FAILED] Could not copy file. Close After Effects and try again.
)
echo.
pause
