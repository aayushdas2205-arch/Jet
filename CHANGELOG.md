# JET 3D — Patch Notes & Changelog

All notable updates for **JET 3D — Endless Sky Runner** across web ([Play Online](https://aayushdas2205-arch.github.io/Jet/)), Android APK ([Releases](https://github.com/aayushdas2205-arch/Jet/releases)), and in-app **SHA-256 delta OTA** updates.

---

## OTA `v1.6.1` (Build 8) — 2027-01-02
*Web & Android OTA*

### Performance Optimizations
- **Hangar & Modal Responsiveness:** Paused the background 3D flight loop while **Hangar & Upgrades** or **Ranks & Account** is open, removed all 16 GPU-heavy `backdrop-filter: blur(...)` layers over the live WebGL canvas, and added CSS `contain: layout paint style` on card lists.
- **Lazy 3D Jet Previews:** Switched Hangar jet preview rendering to `224×88` (`antialias: false`), lazy compilation (max 2 new jet meshes per frame), `IntersectionObserver` visibility tracking (eliminating per-frame layout reads), scroll-pause debouncing, and a ~20 FPS cap.
- **Targeted Tab Re-renders:** Upgrading a stat, equipping a perk, or selecting a jet now updates only that tab instead of rebuilding all 12 3D preview canvases.
- **Chase-Scene Frame Pacing:** Converted contrails (56) and particle bursts (72) from 128 individual draw calls (with 72 materials) into **2 `InstancedMesh` draw calls**, pooled missile telegraph lines, cached per-frame upgrade multipliers, slowed sky gradient uploads during biome blends, and tuned adaptive DPR scaling to respond earlier (`>24ms`, floor `0.85`).
- **Zero-Hitch Saves & Audio:** Debounced continuous `localStorage` writes during active flight (`saveDeferred()` with flushes on pause, checkpoint, game over, and tab hide/pagehide) and reused a single pre-generated white-noise `AudioBuffer` for explosions, boosts, hits, and near-misses.

---

## OTA `v1.6.0` (Build 7) — 2027-01-02
*Web & Android OTA*

### UI Reorganization
- Moved **Leaderboard** and **Account Sync** out of **Hangar & Upgrades** into a separate **Ranks & Account** modal (`PILOT NETWORK`).
- **Hangar & Upgrades** now focuses cleanly on 4 tabs: **Jet Models**, **Perks**, **Upgrades**, and **Missions**.
- Added a dedicated **Ranks & Account** button on the Title screen plus a top-right **Account** icon button (with an emerald signed-in indicator dot) alongside the **Trophy** button.
- Added backdrop-click and `Escape` key dismissal for both modals.

---

## OTA `v1.5.1` (Build 6) — 2027-01-02
*Commit [`628e927`](https://github.com/aayushdas2205-arch/Jet/commit/628e927) · Web & Android OTA*

### Fixes & Diagnostics
- Prevented duplicate concurrent cloud sync requests immediately after signing in.
- Added clear on-screen status and error messages under **Hangar → Cloud & Save** (including when a signed-in Google account has no web backup yet or when sign-in/sync fails).
- Preserved active status notes across auth state notifications instead of clearing them prematurely.

---

## APK `v1.2` / OTA `v1.5.0` (Build 5) — 2027-01-02
*Commit [`95f3c00`](https://github.com/aayushdas2205-arch/Jet/commit/95f3c00) · [GitHub Release v1.2](https://github.com/aayushdas2205-arch/Jet/releases/tag/v1.2)*

### Native Android Google Sign-In & Sync
- Added native Android **Google Sign-In** using AndroidX **Credential Manager** (`JetAuth` bridge) wired directly to Firebase Auth (`signInWithCredential`).
- Signing in with the same Google account in the browser and APK now automatically syncs cloud saves, unlocks, perks, upgrades, callsigns, Global & Weekly leaderboard entries, own-row highlighting, and weekly reward claims — **no more Save Code copy-pasting**.
- Automatically submits an existing personal best score to the Global leaderboard right after signing in.
- Fixed external link handling in `MainActivity.kt` so links outside the embedded game open in the system browser.
- Switched CI builds to a **persistent release signing keystore** stored securely in GitHub Secrets so future APKs share a fixed SHA-1/SHA-256 fingerprint and upgrade cleanly in place.
- Added **v1.2** upgrade guidance inside **Cloud & Save** for older `v1.1` APK users.

*(One-time setup note: `v1.2` uses a permanent release signing key instead of `v1.1`'s ephemeral debug key, so `v1.1` users uninstall once before installing `v1.2`. Register the release SHA-1 & SHA-256 fingerprints in Firebase Console for `com.jet3d.game`.)*

---

## OTA `v1.4.0` (Build 4) — 2027-01-02
*Commit [`9003259`](https://github.com/aayushdas2205-arch/Jet/commit/9003259) · Web & Android OTA*

### 5 New 3D Jet Models (7 → 12 Total)
- **Falcon Interceptor** (`interceptor`) — sharper forward interceptor silhouette with canards (`+18%` handling, `+15%` faster cannon reload).
- **Phantom Ghost** (`phantom`) — faceted flying-wing stealth frame with canted V-tails (faster side flip, `+15%` near-miss boost).
- **Valkyrie Tri** (`valkyrie`) — heavy armored swept-wing frame with **triple engine nozzles** (`+1` max hull, `+20%` blast radius).
- **Starfire X** (`starfire`) — twin-boom hyper-fighter (`+2` cannon ammo, `+30%` boost recharge).
- **Zenith Nova** (`zenith`) — double-swept flagship with **triple nozzles**, dorsal spine crest, and glowing wingtips (`+1` shield, `+1` hull, `+35%` XP & credits).

### 4 New Environments + Corridor Landmark Arches (8 → 12 Total)
- Added **Volcanic Caldera**, **Sakura Skyline**, **Sandstorm Dune**, and **Deep Stratosphere**.
- Added **biome-tinted, wind-slanted weather particles** (embers, falling sakura petals, sand dust, rain, snow, and stars).
- Added periodic non-colliding **3D corridor landmark arches** every ~105m for stronger spatial speed sensation.

### Harder Game Mechanics & New Hazard
- Steeper checkpoint speed ramp (`+10.5%` per checkpoint up to `+185%`), shorter obstacle spawn intervals (down to `0.44s`), and tighter laser gate gaps (`4.9` min).
- Added combo hazard patterns: **laser gate + flanking mine** (CP 2+), **triple pillars** (CP 4+), and **twin missiles** (CP 5+).
- Added the moving horizontal **`sweeper`** drone hazard (destroyable with cannon for `+110` base points and `+12` XP).
- Added pulsing **crosswind gusts** after Checkpoint 0 with a directional **HUD wind indicator pill** (`← GUST` / `GUST →`). Checkpoint 0 remains welcoming and calm.

### Global & Resetting Weekly Leaderboards
- Added the **Ranks** tab in the Hangar plus a quick-access **Trophy** button on the Title screen.
- **Global All-Time** and **Weekly Cup** boards (automatic weekly reset every **Monday `00:00 UTC`** with live countdown timer).
- Public **non-PII** pilot callsign editor (defaults to `Pilot-XXXX` instead of exposing Google display names).
- Claimable **Weekly Rewards** for the previous UTC week:
  - **#1 Champion:** `+2,500 cr · +1,200 XP`
  - **#2–3 Podium:** `+1,200 cr · +650 XP`
  - **#4–10 Ace:** `+550 cr · +300 XP`
  - **#11–50 Contender:** `+200 cr · +120 XP`
- Hardened Firestore security rules (allowlisted 12 jets & 8 perks, integer bounds, ISO week regex `W01–W53`, non-blank callsign validation, `updatedAt == request.time`, query limit checks, monotonic best stats; independently audited **4/5 PASS** and deployed to `jet3d-db`).
- Upgraded `JET-...` Save Codes to **v2** (backward-compatible with v1 codes) and added an 8-second leaderboard fetch timeout.

### 8 Unlockable Tactical Perks & New Endless Upgrade
- New **Perks** tab — unlock permanent perks and equip up to **3 active slots** before flying:
  - **Extended Mag** (`+3` cannon ammo)
  - **Quick Loader** (`−35%` reload duration)
  - **Gyro Stabilizer** (`−80%` crosswind drift, `+20%` boost regen)
  - **Reinforced Hull** (`+1` max hull integrity)
  - **Aero Dodge** (side flips grant `0.55s` brief invulnerability and `+10` boost)
  - **Aegis Core** (start every flight with `+1` energy shield)
  - **Gold Rush** (`+30%` credits from all sources)
  - **Plasma Overcharge** (`1.45×` blast radius and `+45%` kill XP)
- Added **Plasma Capacitor** as a 5th endless upgrade (faster cannon reload and bonus points per hazard destroyed).

---

## OTA `v1.3.0` (Build 3) — 2027-01-01
*Commit [`0d8a378`](https://github.com/aayushdas2205-arch/Jet/commit/0d8a378) · Web & Android OTA*

### Cannon Fire, Side Flip & Mobile Polish
- Added a **FIRE** thumb button with a **5-round magazine**, `2.5s` auto-reload sweep bar, and tap-to-reload ammo pips.
- Fires pooled twin cyan-white plasma bolts with swept Z collision: destroys **mines**, **meteors**, launched **missiles**, and **storm clouds**; deflects with sparks off armored **pillars** and **laser barriers**.
- Added **360° side flip (barrel roll)** animation with quadratic ease-in-out timing (`0.62s`), denser corkscrew wingtip contrails, and subtle camera roll kick — triggered by horizontal flicks, steep tilt, high-speed banking, and showcased automatically on the Title screen.
- Added Web Audio sound effects: `fire`, `explode`, `ricochet`, `reloadStart`, `reloadDone`, and `flip`.
- Fixed mobile (`<=600px`) top HUD overflow so the Pause button and checkpoint bar stay cleanly framed on narrow phones.

---

## OTA `v1.2.0` (Build 2) — 2027-01-01
*Commit [`f90820f`](https://github.com/aayushdas2205-arch/Jet/commit/f90820f) · Web & Android OTA*

### Cloud Sync & Offline Save Transfer
- Connected **Firebase Auth (Google Sign-In)** and **Firestore Enterprise (`jet3d-db`)** with strict owner-only security rules (`firestore.rules`).
- Added conflict-free **smart-merge sync** so higher levels, XP, credits, best scores, unlocked jets, and upgrades are never overwritten across devices.
- Added the **Cloud & Save** Hangar tab with Google Sign-In, manual **Sync Now**, and **Copy / Import `JET-...` Save Code** for 100% offline browser ↔ APK transfers.

---

## APK `v1.1` / OTA `v1.1.0` (Build 1) — 2027-01-01
*Commit [`b652638`](https://github.com/aayushdas2205-arch/Jet/commit/b652638) · [GitHub Release v1.1](https://github.com/aayushdas2205-arch/Jet/releases/tag/v1.1)*

### In-App Delta OTA Updater
- Added native Android **`OtaUpdater.kt`** and **`JetOTA`** JS bridge supporting **SHA-256 verified delta updates** — downloads only changed web files and prompts to apply in place without reinstalling the APK.
- Added automatic silent update check on launch, top-right version check pill, and ready-to-apply update banner.
- Added `scripts/generate-ota-manifest.py` and `.github/workflows/ota-manifest.yml` to auto-publish `ota-manifest.json` on every push to `main`.

---

## APK `v1.0` — 2027-01-01
*Commits [`ebe869d`](https://github.com/aayushdas2205-arch/Jet/commit/ebe869d) → [`8d7c03d`](https://github.com/aayushdas2205-arch/Jet/commit/8d7c03d) · [GitHub Release v1.0](https://github.com/aayushdas2205-arch/Jet/releases/tag/v1.0)*

### Native Android APK (`8d7c03d`)
- Built native Android WebView wrapper (`com.jet3d.game`, API 24–35) with offline `WebViewAssetLoader`, immersive fullscreen, keep-screen-on, Back button handling, `onRenderProcessGone` recovery, custom launcher icons, and GitHub Actions APK release automation.

### Finger-Only & Tilt Controls (`59560e2`)
- Switched steering to **finger-only relative multi-touch drag** (`touchId`-isolated so thumb buttons never interrupt steering).
- Added **double-tap** & thumb **BOOST** button.
- Added calibrated **Tilt / Accelerometer** mode (`DeviceOrientationEvent`) with portrait/landscape axis mapping, iOS permission flow, `1.6°` deadzone, live tilt bubble indicator, **Calibrate (`⌖`)** icon, and `0.5x–1.8x` sensitivity slider.

### Stability & WebGL Optimization (`ea23cd1`)
- Reused shared GPU geometries and cached biome materials with safe `disposeObject()`.
- Added zero-allocation object pools for contrails and particle bursts plus cached hex/color math.
- Added WebGL context-loss recovery, `visibilitychange` auto-pause, adaptive DPR (`1.75` → `1.0`), debounced resize handling, throttled diff-checked HUD updates (~15 Hz), and ~30 FPS viewport-culled Hangar previews.

### Full 3D Chase View Upgrade (`2ff8f92`)
- Upgraded from 2D canvas to **Three.js (r158 WebGL)** 3D chase camera (locally bundled at `js/vendor/three.min.js`).
- Added procedural 3D jet models, rotating **3D Hangar previews** using a shared offscreen WebGL renderer, elevated chase camera, and soft radial-gradient sun halo sprite.

### Initial 2D Release (`ebe869d`)
- First playable endless jet runner published to GitHub Pages with 8 changing biomes, 7 unlockable jets, endless checkpoint rewards, 4 endless upgrades (*Thruster Tuning, Magnet Coil, Flight Recorder, Bounty Scanner*), pilot level/XP ranks (*Cadet* → *Hyperion* → *Apex* prestige), 3 rotating endless missions, Web Audio procedural sound effects, and `localStorage` persistence.
