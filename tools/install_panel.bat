@echo off
title AutoCaption v4.2.6 Installer
echo.
echo ========================================================
echo   AutoCaption Panel v4.2.6 - After Effects Installer
echo ========================================================
echo.

net session >nul 2>&1
if not %ERRORLEVEL%==0 (
    echo Requesting Administrator permission...
    powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
    exit /b
)

set "SRC=d:\caption project\ae-scripts\ScriptUI Panels\AutoCaption_Panel.jsx"
set "DST=C:\Program Files\Adobe\Adobe After Effects 2024\Support Files\Scripts\ScriptUI Panels\AutoCaption_Panel.jsx"

if not exist "%SRC%" (
    echo [ERROR] Source file not found:
    echo   %SRC%
    pause
    exit /b 1
)

echo Copying v4.2.6 to After Effects 2024...
copy /Y "%SRC%" "%DST%"

if %ERRORLEVEL%==0 (
    echo.
    echo Verifying installed file...
    fc /B "%SRC%" "%DST%" >nul
    if %ERRORLEVEL%==0 (
        echo [SUCCESS] Installed AutoCaption_Panel.jsx v4.2.6 and verified exact match!
        echo.
        echo IMPORTANT:
        echo   1. Close the open AutoCaption_Panel tab in AE ^(or restart After Effects 2024^)
        echo   2. Reopen: Window -^> AutoCaption_Panel
        echo   3. Check the panel header says: AUTO CAPTION v4.2.6
    ) else (
        echo [WARNING] Copy ran but file verification did not match. Close AE and retry.
    )
) else (
    echo.
    echo [FAILED] Could not copy file. Close After Effects and try again.
)
echo.
pause
