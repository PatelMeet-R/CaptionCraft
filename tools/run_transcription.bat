@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
title AutoCaption - Standalone Transcription CLI

set PYTHON=C:\Users\Asus\AppData\Local\Programs\Python\Python311\python.exe
if not exist "%PYTHON%" set PYTHON=python
set SCRIPT=%~dp0transcribe.py

if "%~1"=="" (
    echo Drag your video/audio file onto this .bat or paste full path:
    set /p VIDEO="  Media path: "
) else (
    set VIDEO=%~1
)

if not exist "!VIDEO!" (
    echo [ERROR] File not found: !VIDEO!
    pause & exit /b 1
)

echo.
echo  Language options: hinglish (default) / hi / en / auto
set /p LANG="  Language [hinglish]: "
if "!LANG!"=="" set LANG=hinglish

echo  Model options: tiny / base / small / medium (default) / large-v3
set /p MODEL="  Model [medium]: "
if "!MODEL!"=="" set MODEL=medium

"%PYTHON%" "%SCRIPT%" --input "!VIDEO!" --lang !LANG! --model !MODEL! --device cuda --compute float16
pause
