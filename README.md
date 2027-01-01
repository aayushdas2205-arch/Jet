# JET 3D — Endless Sky Runner

An endless 3D chase-camera jet game built with **Three.js (WebGL)**, Vanilla CSS, and Web Audio API. Zero build tools or external CDN dependencies required — Three.js is bundled locally in `js/vendor/`.

## Features

- **Full 3D Chase View:** Fly forward through a 3D sky corridor with banking roll/pitch physics, a dynamic FOV-punching chase camera, wingtip contrails, soft altitude shadow, glowing terrain rails, and atmospheric horizon fog.
- **Diverse 3D Obstacles:** Dodge towering sky pillars, rotating spiked mines, horizontal/vertical laser gates, telegraphed missile lanes, thunderhead storm clouds, and tumbling flaming meteors — with near-miss bonuses for score, XP, and boost charge.
- **Dynamic 3D Environments:** Every checkpoint smoothly transitions the sky dome, sun/moon glow, scrolling terrain, flanking peaks, aurora ribbon, starfield, and weather across **8 distinct biomes** (*Azure Dawn, Sunset Canyon, Horizon Dusk, Arctic Drift, Storm Front, Emerald Isles, Solar Orbit, Midnight Ridge*) and loops endlessly into higher cycles (`II`, `III`, ...).
- **Endless Checkpoint Rewards:** Fly through the massive golden 3D checkpoint portal to pick 1 of 3 scaling rewards — Credit Cache, XP Surge, Aegis Shield, Score Overdrive Multiplier, Super Magnet, Full Afterburner Burst, or Hull Repair.
- **7 Unlockable 3D Jet Models:** Each jet features a custom 3D silhouette, metallic livery, animated thruster cone(s), live rotating **3D Hangar preview**, stats, and passive perk (*Sparrow Mk.I, Kestrel X, Viper Delta, Tempest Twin, Glacier Concorde, Solaris Wing, Phoenix Apex*).
- **Endless Upgrades:** Keep spending rewards forever on *Thruster Tuning, Magnet Coil, Flight Recorder (XP),* and *Bounty Scanner (Credits)*.
- **Pilot Level & XP System:** Earn XP from flight distance, coins, XP crystals, near-misses, checkpoints, and missions to climb from *Cadet* to *Hyperion* and endless *Apex* prestige ranks.
- **Endless Missions:** 3 rotating flight contracts that pay out immediately and regenerate at higher tiers.
- **Procedural Audio & Persistence:** Toggleable Web Audio sound effects and automatic `localStorage` saving.

## Controls

**JET 3D** is designed around effortless **finger-only** and **tilt/accelerometer** controls:

| Action | Input |
| :--- | :--- |
| **Finger Drag Mode** *(default)* | Drag a finger anywhere on the screen (relative steering — your thumb never hides the jet!) |
| **Tilt / Accelerometer Mode** | Switch to **Tilt / Accel** on Title or Pause; tilt your phone left/right/up/down to fly (auto-calibrates to your holding angle; works in portrait & landscape) |
| **Re-zero Tilt Angle** | Tap the **Calibrate (`⌖`)** icon during flight or inside Pause |
| **Afterburner Boost** | **Double-Tap** anywhere in the sky or tap the **BOOST** thumb button (supports multi-touch while steering!) |
| **Cannon Fire & Reload** | Tap the **FIRE** thumb button (5-round magazine with auto-reload; tap the ammo pips to reload early). Destroys mines, meteors, launched missiles, and storm clouds! |
| **Side Flip (Barrel Roll)** | Swipe sharply left/right (or steep tilt in Tilt mode) to pull off a 360° corkscrew side flip |
| **Pick Checkpoint Reward** | Tap a reward card |
| **Pause / Mute** | On-screen Pause / Sound buttons |

*(Mouse/trackpad drag also works on desktop browsers. On iOS Safari, selecting **Tilt / Accel** prompts for motion permission on HTTPS.)*

## Play Online

Once GitHub Pages is enabled, you can play directly at:
`https://aayushdas2205-arch.github.io/Jet/`

## Download Android APK

Download the latest offline fullscreen **`JET-3D.apk`** from [GitHub Releases](https://github.com/aayushdas2205-arch/Jet/releases/latest).

**Automatic In-App OTA Updates (`v1.1+`):** Once you install the `v1.1` APK, you never need to download a new APK for future game, UI, 3D model, or bugfix updates! Every push to `main` automatically publishes a SHA-256 delta manifest (`ota-manifest.json`) on GitHub Pages. The app silently checks for updates on launch (or anytime via the top-right `v1.1` button), downloads **only changed files**, verifies checksums, and prompts you to tap to apply in place. *(A new APK is only needed if native Android code or permissions change.)*

## Run Locally

Open `index.html` in any modern browser, or serve it locally:

```bash
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.
