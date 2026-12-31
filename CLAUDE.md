# After every update

1. Raise the version in `package.json`, run `npm test` and push to `main`.
2. Android: run the build in the private `GoochMcTaint/Drop-Rumble` repository. It takes the game from `main` here and signs it. Then copy its
   `Drop-Rumble.apk` to `GoochMcTaint/Drop-Rumble-Download`, over the one there, commit as "Jungle Drop Mayhem <version>" and push.
   Windows and Steam Deck / Linux: then run the Build workflow here. It wraps the page from that Android app, which has online play on, and puts both on the release.
3. Give the links to share:
   - Android: https://github.com/GoochMcTaint/Drop-Rumble-Download/raw/main/Drop-Rumble.apk
   - Windows: https://github.com/GoochMcTaint/Jungle-Drop-Mayhem/releases/latest/download/Jungle-Drop-Mayhem-Setup.exe
   - Steam Deck / Linux: https://github.com/GoochMcTaint/Jungle-Drop-Mayhem/releases/latest/download/Jungle-Drop-Mayhem.AppImage

This repository is public. The Android signing key and its password must never be put in it, or in `Drop-Rumble-Download`.
