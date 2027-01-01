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

| Action | Keys / Input |
| :--- | :--- |
| Steer Jet | `W` `A` `S` `D` or `Arrow Keys` / Mouse or Touch Drag |
| Afterburner Boost | `Space` or `Shift` (or on-screen `BOOST` button on mobile) |
| Pick Checkpoint Reward | `1`, `2`, `3` or Click |
| Pause / Resume | `P` or `Esc` |
| Mute / Unmute Audio | `M` |

## Play Online

Once GitHub Pages is enabled, you can play directly at:
`https://aayushdas2205-arch.github.io/Jet/`

## Run Locally

Open `index.html` in any modern browser, or serve it locally:

```bash
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.
