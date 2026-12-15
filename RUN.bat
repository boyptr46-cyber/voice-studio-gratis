@echo off
title Clone Voice by Tenzu - PC Launcher (Auto-Update)
color 0B
setlocal EnableDelayedExpansion

echo ========================================================
echo      SELAMAT DATANG DI CLONE VOICE BY TENZU (PC)
echo ========================================================
echo.

REM Pindah ke folder tempat RUN.bat berada
cd /d "%~dp0"

REM 1. Cek apakah Node.js sudah terinstall
where node >nul 2>&1
if errorlevel 1 (
    color 0C
    echo [ERROR] Node.js belum terinstall di PC ini!
    echo.
    echo Silakan download dan install Node.js LTS terlebih dahulu:
    echo   https://nodejs.org/
    echo.
    echo Setelah selesai install Node.js, tutup jendela ini lalu
    echo klik dua kali RUN.bat lagi.
    echo.
    set /p OPEN_NODE="Buka halaman download Node.js sekarang? (Y/N): "
    if /I "!OPEN_NODE!"=="Y" start https://nodejs.org/
    pause
    exit /b 1
)

for /f "tokens=*" %%v in ('node -v') do set NODE_VER=%%v
echo [OK] Node.js terdeteksi: !NODE_VER!

REM 2. Cek lokasi folder project (di folder ini atau sub-folder voice-studio-gratis)
set "IS_OUTSIDE=0"
if not exist "server.js" (
    set "IS_OUTSIDE=1"
    if exist "voice-studio-gratis\server.js" (
        cd /d "%~dp0voice-studio-gratis"
    ) else (
        echo [INFO] Folder project belum ada. Mengunduh dari GitHub...
        where git >nul 2>&1
        if errorlevel 1 (
            color 0C
            echo [ERROR] Git belum terinstall!
            echo.
            echo Pilihan 1: Install Git dari https://git-scm.com/downloads
            echo Pilihan 2: Download ZIP dari:
            echo   https://github.com/boyptr46-cyber/voice-studio-gratis
            echo   lalu ekstrak dan jalankan RUN.bat di dalam foldernya.
            echo.
            pause
            exit /b 1
        )
        git clone https://github.com/boyptr46-cyber/voice-studio-gratis.git
        if errorlevel 1 (
            color 0C
            echo [ERROR] Gagal clone repository dari GitHub. Cek koneksi internet!
            pause
            exit /b 1
        )
        cd /d "%~dp0voice-studio-gratis"
    )
)

REM 3. Auto-Update otomatis dari GitHub setiap kali klik 2x RUN.bat
if /I "%~1"=="--skip-update" goto SKIP_UPDATE

if exist ".git" (
    where git >nul 2>&1
    if not errorlevel 1 (
        echo [INFO] Mengecek update terbaru dari GitHub...
        set "OLD_HEAD="
        set "NEW_HEAD="
        for /f "tokens=*" %%h in ('git rev-parse HEAD 2^>nul') do set "OLD_HEAD=%%h"
        git fetch origin main >nul 2>&1
        if errorlevel 1 (
            echo [INFO] Lewati auto-update ^(sedang offline / gagal menghubungi GitHub^).
        ) else (
            for /f "tokens=*" %%h in ('git rev-parse origin/main 2^>nul') do set "NEW_HEAD=%%h"
            if not "!OLD_HEAD!"=="!NEW_HEAD!" (
                echo [OK] Update baru ditemukan! Menyinkronkan dari GitHub...
                git reset --hard origin/main >nul 2>&1
                echo [INFO] Memperbarui library Node.js...
                call npm install
                if "!IS_OUTSIDE!"=="1" (
                    copy /Y "RUN.bat" "%~f0" >nul 2>&1 & call "RUN.bat" --skip-update & exit /b
                ) else (
                    call "%~f0" --skip-update & exit /b
                )
            ) else (
                echo [OK] Aplikasi sudah versi terbaru ^(sinkron dengan GitHub^).
            )
        )
    ) else (
        echo [INFO] Git tidak terdeteksi, auto-update dilewati.
    )
)

:SKIP_UPDATE

REM 4. Install dependencies jika node_modules belum ada
if not exist "node_modules" (
    echo.
    echo [INFO] Menginstall library pertama kali ^(mohon tunggu^)...
    call npm install
    if errorlevel 1 (
        color 0C
        echo [ERROR] Gagal menjalankan npm install!
        pause
        exit /b 1
    )
)

echo.
echo [OK] Menjalankan server Clone Voice by Tenzu...
echo [INFO] Browser akan otomatis terbuka di: http://localhost:3456
echo [INFO] Data suara ^& settingan tersimpan aman di:
echo        %USERPROFILE%\.tenzu-voice-data
echo.
echo JANGAN TUTUP JENDELA INI SELAMA APLIKASI DIGUNAKAN!
echo Tekan Ctrl+C untuk menghentikan server.
echo ========================================================
echo.

REM Buka browser otomatis setelah 2 detik di background
start "" /b cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:3456"

REM Jalankan server Node.js
node server.js

echo.
echo [INFO] Server telah berhenti.
pause
