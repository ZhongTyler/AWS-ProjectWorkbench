@echo off
setlocal
set "examples=%~1"
if not defined examples set "examples=%USERPROFILE%\ProjectWorkbench-Examples"
node "%~dp0demo-gallery.mjs" "%examples%"
if errorlevel 1 pause
