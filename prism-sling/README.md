# PRISM SLING — CrazyGames HTML5 Release

A crisp 2D neon/arcade physics slingshot puzzle game with **24 handcrafted, mathematically verified levels**, procedural Web Audio SFX, responsive mouse + touch controls, fixed-timestep physics, and full **CrazyGames SDK v3** integration.

## Ready-to-Upload Package

Upload **`prism-sling-crazygames.zip`** (located in the parent folder or regenerated via the command below) directly on the CrazyGames Developer Portal:
https://developer.crazygames.com/games

> **Important:** The ZIP archive must have `index.html` at the **root** of the archive (not inside a subfolder). The included `prism-sling-crazygames.zip` already follows this structure.

### Rebuild the ZIP (PowerShell)
```powershell
Compress-Archive -Path ".\index.html",".\styles.css",".\js" -DestinationPath "..\prism-sling-crazygames.zip" -Force
```

## Basic Launch vs Full Launch (CrazyGames SDK v3)

Edit `js/config.js`:
```js
enableCrazyGamesSDK: true,   // true = Full Launch (SDK v3 active), false = Basic Launch (no ads/SDK calls)
midgameCooldownSec: 75,      // Minimum seconds between midgame ads
midgameMinLevel: 3,          // Don't show midgame ads until after Level 3+
```

- **Basic Launch (soft launch):** Set `enableCrazyGamesSDK: false` if submitting without monetization during CrazyGames' initial test phase.
- **Full Launch:** Leave `enableCrazyGamesSDK: true`. Even locally or offline or with adblockers enabled, `js/crazygames.js` falls back gracefully so the game never freezes.

### Integrated SDK v3 Features
- `SDK.init()` with timeout and graceful fallback
- `game.gameplayStart()` / `game.gameplayStop()` on play, pause, modals, win, fail
- `game.happytime()` on 3-star clears and completing Level 24
- `ad.requestAd('midgame', ...)` between levels (Level 3+, 75s cooldown)
- `ad.requestAd('rewarded', ...)` for optional **+1 Bonus Shot** (on Out of Shots) and **Hint** (draws verified golden trajectory; becomes free after 2 fails on a level)
- `data.getItem()` / `data.setItem()` cloud save synced with `localStorage`
- Respects `game.settings.muteAudio` and `addSettingsChangeListener`

## Controls
- **Mouse / Touch:** Drag back anywhere in the arena & release to launch.
- **Cancel shot:** Drag back near center, right-click, or press `Esc`.
- **Recall orb / Next shot:** Click `Next Shot (Space)` or press `Space`.
- **Restart level:** Press `R` or click the restart icon.
- **Pause:** Press `Esc` / `P` or click the pause icon.
- **Mute / Unmute:** Press `M` or click the speaker icon.

## Level Verification
All 24 levels were verified solvable within their shot limit using the exact live physics engine:
```bash
node tests/verify-levels.js
```

## Suggested CrazyGames Listing Metadata
- **Title:** `Prism Sling`
- **Category:** Puzzle / Physics
- **Short Description:** `Sling glowing energy orbs across 24 handcrafted neon physics puzzles! Ricochet off mirrors, bend shots around gravity wells, warp through portals, split orbs, and detonate chain-reaction bombs to shatter every prism.`
- **Cover Art Needed by CrazyGames:** Upload clean landscape (`16:9`, e.g. `1920×1080`), portrait (`2:3`, e.g. `800×1200`), and square (`1:1`, e.g. `800×800`) thumbnails featuring the glowing cyan launcher orb, faceted prisms, and violet gravity well with bold `PRISM SLING` title art.

## Compliance Summary
- Total unzipped game size: **~60 KB** (well under CrazyGames' 20 MB mobile homepage bar and 250 MB total cap)
- File count: **10 files** (limit: 1,500)
- Relative asset paths only
- Fixed-timestep physics (`1/120s`, consistent across 60Hz–165Hz displays)
- Zero external audio/image dependencies, zero external logins, PEGI 12 friendly
