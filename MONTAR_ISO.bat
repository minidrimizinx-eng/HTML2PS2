@echo off
setlocal
cd /d "%~dp0"
title Montar ISO - PS2 RPG
echo ==================================================
echo    PS2 RPG - Montador de ISO (PCSX2 / OPL)
echo ==================================================
echo.

rem ---------------------------------------------------------------
rem  1) (Opcional) Compilar o codigo, se o PS2SDK estiver instalado
rem ---------------------------------------------------------------
if not defined PS2SDK goto pular_compilacao
if not exist "ps2\Makefile" goto pular_compilacao
where make >nul 2>nul
if errorlevel 1 goto pular_compilacao
echo [1/3] PS2SDK encontrado - compilando ps2\main.c ...
make -C ps2 clean all
if errorlevel 1 goto erro_compilar
set "ELF=ps2\ps2rpg.elf"
goto conferir_elf

:pular_compilacao
echo [1/3] Usando o executavel pronto (sem compilar)
set "ELF=dist\PS2RPG.ELF"
if exist "PS2RPG.ELF" set "ELF=PS2RPG.ELF"

:conferir_elf
if not exist "%ELF%" goto erro_elf
echo       executavel: %ELF%

rem ---------------------------------------------------------------
rem  2) Preparar a pasta do disco: SYSTEM.CNF + SLUS_999.99
rem ---------------------------------------------------------------
echo [2/3] Preparando arquivos do disco...
if exist "iso_root" rmdir /s /q "iso_root"
mkdir "iso_root"
copy /y "%ELF%" "iso_root\SLUS_999.99" >nul
if errorlevel 1 goto erro_copia
> "iso_root\SYSTEM.CNF" echo BOOT2 = cdrom0:\SLUS_999.99;1
>>"iso_root\SYSTEM.CNF" echo VER = 1.00
>>"iso_root\SYSTEM.CNF" echo VMODE = NTSC

rem ---------------------------------------------------------------
rem  3) Gerar a ISO (PowerShell, ja vem no Windows)
rem ---------------------------------------------------------------
echo [3/3] Gerando dist\PS2RPG.iso ...
if not exist "dist" mkdir "dist"
if exist "dist\PS2RPG.iso" del /f /q "dist\PS2RPG.iso"
powershell -NoProfile -ExecutionPolicy Bypass -File "tools\mkiso.ps1" -Root "iso_root" -Out "dist\PS2RPG.iso"
if errorlevel 1 goto erro_iso
if not exist "dist\PS2RPG.iso" goto erro_iso

echo.
echo ==================================================
echo   PRONTO!  Arquivo gerado: dist\PS2RPG.iso
echo ==================================================
echo   PCSX2 : Sistema ^> Iniciar ISO ^> PS2RPG.iso
echo   OPL   : copie para a pasta CD\ do pendrive/HD
echo           (OPL antigo: renomeie para SLUS_999.99.PS2RPG.iso)
echo.
pause
exit /b 0

:erro_elf
echo.
echo ERRO: executavel do jogo nao encontrado (dist\PS2RPG.ELF).
echo Baixe o projeto completo e rode este .bat de novo.
goto fim_erro

:erro_compilar
echo.
echo ERRO: a compilacao falhou. Veja as mensagens acima.
goto fim_erro

:erro_copia
echo.
echo ERRO: nao foi possivel copiar o PS2RPG.ELF para iso_root.
goto fim_erro

:erro_iso
echo.
echo ERRO: nao foi possivel gerar a ISO. Veja as mensagens acima.
goto fim_erro

:fim_erro
echo.
pause
exit /b 1
