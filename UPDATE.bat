@echo off
title Update Clone Voice by Tenzu
color 0A

echo ========================================================
echo         UPDATE CLONE VOICE BY TENZU (PC)
echo ========================================================
echo.

cd /d "%~dp0"
if not exist "server.js" (
    if exist "voice-studio-gratis\server.js" (
        cd /d "%~dp0voice-studio-gratis"
    ) else (
        color 0C
        echo [ERROR] Folder project voice-studio-gratis tidak ditemukan!
        pause
        exit /b 1
    )
)

where git >nul 2>&1
if errorlevel 1 (
    color 0C
    echo [ERROR] Git belum terinstall di PC ini!
    echo Silakan install Git dari https://git-scm.com/downloads
    pause
    exit /b 1
)

echo [1/2] Mengambil update terbaru dari GitHub...
git fetch origin main
if errorlevel 1 (
    color 0C
    echo [ERROR] Gagal menghubungi GitHub. Cek koneksi internet Anda!
    pause
    exit /b 1
)
git reset --hard origin/main
if errorlevel 1 (
    color 0C
    echo [ERROR] Gagal menyinkronkan file update dari GitHub.
    pause
    exit /b 1
)

echo.
echo [2/2] Memeriksa library Node.js...
call npm install
if errorlevel 1 (
    color 0C
    echo [ERROR] Gagal menjalankan npm install.
    pause
    exit /b 1
)

echo.
echo ========================================================
echo [SUKSES] Update selesai!
echo Profil suara dan settingan Anda tetap aman di:
echo   %USERPROFILE%\.tenzu-voice-data
echo.
echo Sekarang Anda bisa jalankan RUN.bat kembali.
echo ========================================================
echo.
pause
