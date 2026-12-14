@echo off
cd /d "%~dp0"
python antashiri_main.py run
if errorlevel 1 pause
