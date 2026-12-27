#!/bin/bash
# Installs the newest Jungle Drop Mayhem on a Steam Deck, or updates it. Saved games are kept.
set -euo pipefail
repo=https://api.github.com/repos/GoochMcTaint/Jungle-Drop-Mayhem
app="$HOME/Applications/Jungle-Drop-Mayhem.AppImage"
# Installed under one of the game's old names: stay there, because the Steam library entry points at that file.
for old in Stack-Clash Stack-Attack; do if [ -f "$HOME/Applications/$old.AppImage" ]; then app="$HOME/Applications/$old.AppImage"; fi; done
menu="$HOME/.local/share/applications/stack-attack.desktop" icon="$HOME/.local/share/icons/stack-attack.png"
get() { curl -fsSL -H "Accept: $1" "${@:3}" "$2"; }

mkdir -p "$(dirname "$app")" "$(dirname "$menu")" "$(dirname "$icon")"
release=$(get application/vnd.github+json "$repo/releases/latest") || { echo "Could not reach the Jungle Drop Mayhem downloads on GitHub. Try again in a few minutes."; exit 1; }
read -r version url sum < <(python3 -c '
import json, sys
r = json.load(sys.stdin); a = next(k for k in r["assets"] if k["name"] == "Jungle-Drop-Mayhem.AppImage")
print(r["tag_name"], a["url"], a["digest"].removeprefix("sha256:"))' <<< "$release")
echo "Downloading Jungle Drop Mayhem $version"
trap 'rm -f "$app.part"' EXIT
get application/octet-stream "$url" --no-silent --progress-bar -o "$app.part"
echo "$sum  $app.part" | sha256sum --check --quiet
chmod +x "$app.part"; mv "$app.part" "$app"
rm -f "$HOME/.config/stack-attack-update/key" # version 0.8.1 needed one

get application/vnd.github.raw+json "$repo/contents/desktop/icon.png" -o "$icon"
cat > "$menu" <<EOF
[Desktop Entry]
Type=Application
Name=Jungle Drop Mayhem
Exec="$app"
Icon=$icon
Categories=Game;
EOF
chmod +x "$menu"

if grep -qs "Applications/$(basename "$app")" "$HOME"/.local/share/Steam/userdata/*/config/shortcuts.vdf; then echo "Already in your Steam library."
elif command -v steamos-add-to-steam > /dev/null && steamos-add-to-steam "$menu"; then echo "Added to your Steam library."
else echo "Now add it in Steam: Games, Add a Non-Steam Game, Jungle Drop Mayhem."; fi
echo "Done. Jungle Drop Mayhem $version is installed."
