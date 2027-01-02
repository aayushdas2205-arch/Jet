# JET 3D — Endless Sky Runner

An endless 3D chase-camera jet game built with **Three.js (WebGL)**, Vanilla CSS, and Web Audio API. Zero build tools or external CDN dependencies required — Three.js is bundled locally in `js/vendor/`.

## Features

- **Full 3D Chase View:** Fly forward through a 3D sky corridor with banking roll/pitch physics, dynamic FOV-punching chase camera, wingtip contrails, periodic 3D landmark arches, soft altitude shadow, glowing terrain rails, and atmospheric horizon fog.
- **Challenging 3D Obstacles & Mechanics:** Dodge towering sky pillars (triple stacks at higher checkpoints), rotating spiked mines, sweeping horizontal drone hazards, tighter horizontal/vertical laser gates with combo flanking mines, telegraphed missile lanes (twin missiles at CP 5+), thunderhead storm clouds, tumbling flaming meteors, and pulsing crosswind gusts — with near-miss bonuses for score, XP, and boost charge.
- **12 Dynamic 3D Environments:** Every checkpoint smoothly transitions the sky dome, sun/moon glow, scrolling terrain, flanking peaks, aurora ribbon, starfield, wind-slanted weather, and corridor arches across **12 distinct biomes** (*Azure Dawn, Sunset Canyon, Horizon Dusk, Arctic Drift, Storm Front, Emerald Isles, Volcanic Caldera, Sakura Skyline, Solar Orbit, Sandstorm Dune, Midnight Ridge, Deep Stratosphere*) and loops endlessly into higher cycles (`II`, `III`, ...).
- **Endless Checkpoint Rewards:** Fly through the massive golden 3D checkpoint portal to pick 1 of 3 scaling rewards — Credit Cache, XP Surge, Aegis Shield, Score Overdrive Multiplier, Super Magnet, Full Afterburner Burst, or Hull Repair.
- **12 Unlockable 3D Jet Models:** Each jet features a custom 3D silhouette (including twin- and triple-nozzle frames), metallic livery, animated thruster cone(s), live rotating **3D Hangar preview**, stats, and passive perks (*Sparrow Mk.I, Kestrel X, Falcon Interceptor, Viper Delta, Tempest Twin, Phantom Ghost, Glacier Concorde, Valkyrie Tri, Solaris Wing, Starfire X, Phoenix Apex, Zenith Nova*).
- **8 Unlockable Tactical Perks:** Unlock permanent perks and equip up to **3 active slots** (*Extended Mag, Quick Loader, Gyro Stabilizer, Reinforced Hull, Aero Dodge, Aegis Core, Gold Rush, Plasma Overcharge*).
- **5 Endless Upgrades:** Keep spending rewards forever on *Thruster Tuning, Magnet Coil, Flight Recorder (XP), Bounty Scanner (Credits),* and *Plasma Capacitor (Cannon Reload & Kill Bonus)*.
- **Global & Weekly Leaderboards:** Compete all-time or in the resetting **Weekly Cup** (resets Monday 00:00 UTC) with custom pilot callsigns and weekly credit/XP tier rewards (`#1` +2,500 cr / +1,200 XP down to `#11–50`).
- **Pilot Level & XP System:** Earn XP from flight distance, coins, XP crystals, near-misses, checkpoints, hazard kills, weekly awards, and missions to climb from *Cadet* to *Hyperion* and endless *Apex* prestige ranks.
- **Endless Missions:** 3 rotating flight contracts that pay out immediately and regenerate at higher tiers.
- **Procedural Audio & Cloud Persistence:** Toggleable Web Audio sound effects, automatic `localStorage` saving, Google Sign-In cloud sync, and offline `JET-...` Save Code transfer between browser and APK.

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

**Automatic In-App OTA Updates (`v1.1+`):** Once you install the `v1.1+` APK, you never need to download a new APK for future game, UI, 3D model, or bugfix updates! Every push to `main` automatically publishes a SHA-256 delta manifest (`ota-manifest.json`) on GitHub Pages. The app silently checks for updates on launch (or anytime via the top-right version button), downloads **only changed files**, verifies checksums, and prompts you to tap to apply in place. *(A new APK is only needed if native Android code or permissions change.)*

See [CHANGELOG.md](CHANGELOG.md) for the complete patch notes and update history across all APK and OTA releases.

## Run Locally

Open `index.html` in any modern browser, or serve it locally:

```bash
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.
