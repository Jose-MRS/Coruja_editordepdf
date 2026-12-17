@echo off
chcp 65001 > nul
title Coruja PDF
cd /d "%~dp0"
echo ======================================================
echo    Iniciando o Coruja PDF...
echo ======================================================
where node >nul 2>nul
if %errorlevel% equ 0 (
    node server.js
) else (
    echo Node.js não encontrado. Abrindo diretamente no navegador...
    start "" "index.html"
)
pause
