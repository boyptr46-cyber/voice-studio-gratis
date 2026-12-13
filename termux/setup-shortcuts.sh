#!/data/data/com.termux/files/usr/bin/bash
set -e

APP_DIR="$HOME/voice-studio-gratis"

mkdir -p "$HOME/.shortcuts" "$HOME/.termux/boot"

# 1. Shortcut 1-Klik untuk Termux:Widget (Nyalakan server + langsung buka aplikasi)
cat << 'EOF' > "$HOME/.shortcuts/TenzuVoice.sh"
#!/data/data/com.termux/files/usr/bin/bash
APP_DIR="$HOME/voice-studio-gratis"
cd "$APP_DIR"

if ! pgrep -f "node server.js" > /dev/null 2>&1; then
  nohup node server.js > "$APP_DIR/server.log" 2>&1 &
  sleep 2
fi

termux-open-url "http://localhost:3456"
EOF
chmod +x "$HOME/.shortcuts/TenzuVoice.sh"

# 2. Auto-Start untuk Termux:Boot (Otomatis nyala saat HP dinyalakan)
cat << 'EOF' > "$HOME/.termux/boot/start-tenzu.sh"
#!/data/data/com.termux/files/usr/bin/bash
termux-wake-lock
APP_DIR="$HOME/voice-studio-gratis"
cd "$APP_DIR"
if ! pgrep -f "node server.js" > /dev/null 2>&1; then
  nohup node server.js > "$APP_DIR/server.log" 2>&1 &
fi
EOF
chmod +x "$HOME/.termux/boot/start-tenzu.sh"

echo "✅ Selesai! Shortcut dibuat di:"
echo "   - ~/.shortcuts/TenzuVoice.sh (untuk Termux:Widget)"
echo "   - ~/.termux/boot/start-tenzu.sh (untuk Termux:Boot)"
