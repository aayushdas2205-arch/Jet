/**
 * Core game data, biome definitions, jet models, procedural jet renderer,
 * endless upgrades, XP/rank curves, endless missions, and localStorage persistence.
 */
(function () {
  const STORAGE_KEY = 'jet_endless_save_v1';

  // 12 handcrafted biomes that transition smoothly at every checkpoint.
  // After Biome 12, the cycle increments (II, III, ...) with fresh atmospheric tinting.
  const BIOMES = [
    {
      id: 'azure',
      name: 'Azure Dawn',
      skyTop: '#1d4ed8',
      skyMid: '#3b82f6',
      skyBottom: '#bae6fd',
      sunColor: '#fde68a',
      sunGlow: 'rgba(253, 230, 138, 0.42)',
      sunX: 0.78,
      sunY: 0.24,
      sunR: 54,
      cloudColor: 'rgba(255, 255, 255, 0.78)',
      farMountain: '#2c5282',
      midMountain: '#1e4268',
      nearRidge: '#13314c',
      obstacleMain: '#1e293b',
      obstacleEdge: '#38bdf8',
      obstacleGlow: 'rgba(56, 189, 248, 0.45)',
      weather: 'clear',
      weatherColor: '#ffffff',
      windStrength: 0,
      archColor: '#38bdf8',
      stars: 0,
      aurora: false,
    },
    {
      id: 'canyon',
      name: 'Sunset Canyon',
      skyTop: '#7c2d12',
      skyMid: '#ea580c',
      skyBottom: '#fed7aa',
      sunColor: '#fef08a',
      sunGlow: 'rgba(251, 146, 60, 0.5)',
      sunX: 0.72,
      sunY: 0.46,
      sunR: 68,
      cloudColor: 'rgba(255, 224, 178, 0.56)',
      farMountain: '#9a3412',
      midMountain: '#7c2d12',
      nearRidge: '#431407',
      obstacleMain: '#3b1d12',
      obstacleEdge: '#fb923c',
      obstacleGlow: 'rgba(251, 146, 60, 0.48)',
      weather: 'dust',
      weatherColor: '#fed7aa',
      windStrength: 0.35,
      archColor: '#fb923c',
      stars: 0.08,
      aurora: false,
    },
    {
      id: 'neon_dusk',
      name: 'Horizon Dusk',
      skyTop: '#0b192c',
      skyMid: '#16324f',
      skyBottom: '#3e7c8a',
      sunColor: '#ff7b54',
      sunGlow: 'rgba(255, 123, 84, 0.36)',
      sunX: 0.68,
      sunY: 0.62,
      sunR: 60,
      cloudColor: 'rgba(130, 195, 210, 0.25)',
      farMountain: '#10253a',
      midMountain: '#0c1c2d',
      nearRidge: '#07131f',
      obstacleMain: '#0d2235',
      obstacleEdge: '#4cd4e8',
      obstacleGlow: 'rgba(76, 212, 232, 0.5)',
      weather: 'city',
      weatherColor: '#7dd3fc',
      windStrength: 0.2,
      archColor: '#4cd4e8',
      stars: 0.45,
      aurora: false,
    },
    {
      id: 'arctic',
      name: 'Arctic Drift',
      skyTop: '#0f2942',
      skyMid: '#2f6b8a',
      skyBottom: '#d8f3fc',
      sunColor: '#f0f9ff',
      sunGlow: 'rgba(186, 230, 253, 0.46)',
      sunX: 0.25,
      sunY: 0.22,
      sunR: 46,
      cloudColor: 'rgba(240, 249, 255, 0.72)',
      farMountain: '#386f8a',
      midMountain: '#24526b',
      nearRidge: '#133245',
      obstacleMain: '#183648',
      obstacleEdge: '#7dd3fc',
      obstacleGlow: 'rgba(125, 211, 252, 0.5)',
      weather: 'snow',
      weatherColor: '#f0f9ff',
      windStrength: 0.45,
      archColor: '#7dd3fc',
      stars: 0.25,
      aurora: true,
    },
    {
      id: 'crimson_storm',
      name: 'Storm Front',
      skyTop: '#1c1f26',
      skyMid: '#3a3238',
      skyBottom: '#8c5347',
      sunColor: '#f59e0b',
      sunGlow: 'rgba(245, 158, 11, 0.28)',
      sunX: 0.8,
      sunY: 0.34,
      sunR: 42,
      cloudColor: 'rgba(55, 58, 68, 0.72)',
      farMountain: '#2e2930',
      midMountain: '#232026',
      nearRidge: '#17151a',
      obstacleMain: '#241f24',
      obstacleEdge: '#f87171',
      obstacleGlow: 'rgba(248, 113, 113, 0.55)',
      weather: 'rain',
      weatherColor: '#cbd5e1',
      windStrength: 0.85,
      archColor: '#f87171',
      stars: 0.1,
      aurora: false,
    },
    {
      id: 'emerald',
      name: 'Emerald Isles',
      skyTop: '#065f46',
      skyMid: '#0d9488',
      skyBottom: '#a7f3d0',
      sunColor: '#fef9c3',
      sunGlow: 'rgba(254, 249, 195, 0.45)',
      sunX: 0.74,
      sunY: 0.2,
      sunR: 50,
      cloudColor: 'rgba(236, 253, 245, 0.74)',
      farMountain: '#0f766e',
      midMountain: '#115e59',
      nearRidge: '#064e3b',
      obstacleMain: '#0f2f2b',
      obstacleEdge: '#34d399',
      obstacleGlow: 'rgba(52, 211, 153, 0.48)',
      weather: 'mist',
      weatherColor: '#a7f3d0',
      windStrength: 0.25,
      archColor: '#34d399',
      stars: 0,
      aurora: false,
    },
    {
      id: 'volcanic',
      name: 'Volcanic Caldera',
      skyTop: '#2c0b0e',
      skyMid: '#991b1b',
      skyBottom: '#fb923c',
      sunColor: '#fde047',
      sunGlow: 'rgba(249, 115, 22, 0.56)',
      sunX: 0.52,
      sunY: 0.44,
      sunR: 74,
      cloudColor: 'rgba(69, 26, 3, 0.65)',
      farMountain: '#450a0a',
      midMountain: '#290d0e',
      nearRidge: '#1c0a0a',
      obstacleMain: '#271412',
      obstacleEdge: '#f97316',
      obstacleGlow: 'rgba(249, 115, 22, 0.6)',
      weather: 'dust',
      weatherColor: '#fb923c',
      windStrength: 0.7,
      archColor: '#f97316',
      stars: 0.15,
      aurora: false,
    },
    {
      id: 'sakura',
      name: 'Sakura Skyline',
      skyTop: '#3b1d5e',
      skyMid: '#be185d',
      skyBottom: '#fbcfe8',
      sunColor: '#fff1f2',
      sunGlow: 'rgba(251, 207, 232, 0.52)',
      sunX: 0.76,
      sunY: 0.26,
      sunR: 58,
      cloudColor: 'rgba(255, 241, 242, 0.68)',
      farMountain: '#6b21a8',
      midMountain: '#4a1d4f',
      nearRidge: '#2e1036',
      obstacleMain: '#2e1435',
      obstacleEdge: '#f472b6',
      obstacleGlow: 'rgba(244, 114, 182, 0.52)',
      weather: 'snow',
      weatherColor: '#f9a8d4',
      windStrength: 0.3,
      archColor: '#f472b6',
      stars: 0.35,
      aurora: false,
    },
    {
      id: 'solar_orbit',
      name: 'Solar Orbit',
      skyTop: '#060a14',
      skyMid: '#132440',
      skyBottom: '#3a4b63',
      sunColor: '#fde047',
      sunGlow: 'rgba(253, 224, 71, 0.5)',
      sunX: 0.82,
      sunY: 0.22,
      sunR: 72,
      cloudColor: 'rgba(255, 255, 255, 0.08)',
      farMountain: '#0f1f36',
      midMountain: '#0b1629',
      nearRidge: '#060d18',
      obstacleMain: '#1a2333',
      obstacleEdge: '#facc15',
      obstacleGlow: 'rgba(250, 204, 21, 0.52)',
      weather: 'space',
      weatherColor: '#fef08a',
      windStrength: 0.15,
      archColor: '#facc15',
      stars: 1,
      aurora: false,
    },
    {
      id: 'sandstorm',
      name: 'Sandstorm Dune',
      skyTop: '#451a03',
      skyMid: '#b45309',
      skyBottom: '#fde68a',
      sunColor: '#fef3c7',
      sunGlow: 'rgba(251, 191, 36, 0.45)',
      sunX: 0.32,
      sunY: 0.38,
      sunR: 62,
      cloudColor: 'rgba(253, 230, 138, 0.58)',
      farMountain: '#92400e',
      midMountain: '#78350f',
      nearRidge: '#451a03',
      obstacleMain: '#381e0a',
      obstacleEdge: '#fbbf24',
      obstacleGlow: 'rgba(251, 191, 36, 0.5)',
      weather: 'dust',
      weatherColor: '#fde68a',
      windStrength: 1.0,
      archColor: '#f59e0b',
      stars: 0,
      aurora: false,
    },
    {
      id: 'obsidian',
      name: 'Midnight Ridge',
      skyTop: '#090d16',
      skyMid: '#152033',
      skyBottom: '#2d3f59',
      sunColor: '#e2e8f0',
      sunGlow: 'rgba(226, 232, 240, 0.34)',
      sunX: 0.22,
      sunY: 0.22,
      sunR: 40,
      cloudColor: 'rgba(148, 163, 184, 0.2)',
      farMountain: '#111a2b',
      midMountain: '#0c1320',
      nearRidge: '#070b14',
      obstacleMain: '#131d2e',
      obstacleEdge: '#f6c453',
      obstacleGlow: 'rgba(246, 196, 83, 0.48)',
      weather: 'city',
      weatherColor: '#e2e8f0',
      windStrength: 0.45,
      archColor: '#f6c453',
      stars: 0.9,
      aurora: true,
    },
    {
      id: 'stratosphere',
      name: 'Deep Stratosphere',
      skyTop: '#020617',
      skyMid: '#0c1f4a',
      skyBottom: '#06b6d4',
      sunColor: '#e0f2fe',
      sunGlow: 'rgba(56, 189, 248, 0.52)',
      sunX: 0.64,
      sunY: 0.2,
      sunR: 56,
      cloudColor: 'rgba(125, 211, 252, 0.14)',
      farMountain: '#0c2340',
      midMountain: '#08182e',
      nearRidge: '#030a18',
      obstacleMain: '#0f1e38',
      obstacleEdge: '#22d3ee',
      obstacleGlow: 'rgba(34, 211, 238, 0.6)',
      weather: 'space',
      weatherColor: '#67e8f9',
      windStrength: 0.55,
      archColor: '#22d3ee',
      stars: 1,
      aurora: true,
    },
  ];

  // 12 distinct jet models with unique silhouettes, liveries, stats, and perks.
  const JETS = [
    {
      id: 'sparrow',
      name: 'Sparrow Mk.I',
      tier: 'STARTER',
      shape: 'classic',
      cost: 0,
      unlockLevel: 1,
      body: '#f1f5f9',
      accent: '#2563eb',
      trim: '#38bdf8',
      canopy: '#0f172a',
      flame: '#38bdf8',
      speed: 55,
      handling: 62,
      bonusStat: 50,
      perkText: 'Balanced trainer aircraft',
      perks: { handling: 1, magnet: 1, xp: 1, credits: 1, boostRate: 1, startShield: 0 },
    },
    {
      id: 'kestrel',
      name: 'Kestrel X',
      tier: 'SCOUT',
      shape: 'swept',
      cost: 250,
      unlockLevel: 1,
      body: '#27272a',
      accent: '#f59e0b',
      trim: '#fde68a',
      canopy: '#38bdf8',
      flame: '#fb923c',
      speed: 70,
      handling: 76,
      bonusStat: 60,
      perkText: '+12% agile handling',
      perks: { handling: 1.12, magnet: 1, xp: 1.05, credits: 1, boostRate: 1.08, startShield: 0 },
    },
    {
      id: 'falcon',
      name: 'Falcon Interceptor',
      tier: 'INTERCEPTOR',
      shape: 'interceptor',
      cost: 420,
      unlockLevel: 2,
      body: '#dbeafe',
      accent: '#0284c7',
      trim: '#22d3ee',
      canopy: '#0f172a',
      flame: '#38bdf8',
      speed: 76,
      handling: 82,
      bonusStat: 64,
      perkText: '+18% handling & +15% cannon reload',
      perks: { handling: 1.18, magnet: 1.05, xp: 1.06, credits: 1.04, boostRate: 1.12, startShield: 0, reloadMult: 0.85 },
    },
    {
      id: 'viper',
      name: 'Viper Delta',
      tier: 'INTERCEPTOR',
      shape: 'delta',
      cost: 650,
      unlockLevel: 1,
      body: '#e2e8f0',
      accent: '#dc2626',
      trim: '#ff6b35',
      canopy: '#1e293b',
      flame: '#f97316',
      speed: 82,
      handling: 78,
      bonusStat: 70,
      perkText: '+25% boost recharge speed',
      perks: { handling: 1.14, magnet: 1, xp: 1.08, credits: 1.05, boostRate: 1.25, startShield: 0 },
    },
    {
      id: 'tempest',
      name: 'Tempest Twin',
      tier: 'STEALTH',
      shape: 'twin',
      cost: 1200,
      unlockLevel: 1,
      body: '#1e293b',
      accent: '#10b981',
      trim: '#6ee7b7',
      canopy: '#0b192c',
      flame: '#34d399',
      speed: 84,
      handling: 84,
      bonusStat: 80,
      perkText: '+35% pickup magnet radius',
      perks: { handling: 1.18, magnet: 1.35, xp: 1.1, credits: 1.1, boostRate: 1.15, startShield: 0 },
    },
    {
      id: 'phantom',
      name: 'Phantom Ghost',
      tier: 'STEALTH',
      shape: 'phantom',
      cost: 1650,
      unlockLevel: 4,
      body: '#18181b',
      accent: '#7c3aed',
      trim: '#e879f9',
      canopy: '#c084fc',
      flame: '#d946ef',
      speed: 88,
      handling: 88,
      bonusStat: 84,
      perkText: 'Faster side flip & +15% near-miss boost',
      perks: { handling: 1.2, magnet: 1.12, xp: 1.14, credits: 1.1, boostRate: 1.22, startShield: 0, flipSpeed: 1.25, nearMissBoost: 1.15 },
    },
    {
      id: 'glacier',
      name: 'Glacier Concorde',
      tier: 'SUPERSONIC',
      shape: 'needle',
      cost: 2200,
      unlockLevel: 1,
      body: '#f8fafc',
      accent: '#0284c7',
      trim: '#7dd3fc',
      canopy: '#0f172a',
      flame: '#7dd3fc',
      speed: 92,
      handling: 82,
      bonusStat: 88,
      perkText: '+20% XP earned from all sources',
      perks: { handling: 1.2, magnet: 1.15, xp: 1.2, credits: 1.12, boostRate: 1.2, startShield: 0 },
    },
    {
      id: 'valkyrie',
      name: 'Valkyrie Tri',
      tier: 'HEAVY',
      shape: 'valkyrie',
      cost: 2900,
      unlockLevel: 6,
      body: '#e5e7eb',
      accent: '#b91c1c',
      trim: '#facc15',
      canopy: '#0f172a',
      flame: '#fbbf24',
      speed: 90,
      handling: 86,
      bonusStat: 90,
      perkText: '+1 Max Hull & +20% blast radius',
      perks: { handling: 1.22, magnet: 1.2, xp: 1.15, credits: 1.16, boostRate: 1.2, startShield: 0, hullBonus: 1, blastMult: 1.2 },
    },
    {
      id: 'solaris',
      name: 'Solaris Wing',
      tier: 'EXPERIMENTAL',
      shape: 'forward',
      cost: 3800,
      unlockLevel: 1,
      body: '#18181b',
      accent: '#eab308',
      trim: '#fef08a',
      canopy: '#f59e0b',
      flame: '#fde047',
      speed: 94,
      handling: 90,
      bonusStat: 92,
      perkText: 'Starts every flight with +1 Shield',
      perks: { handling: 1.24, magnet: 1.25, xp: 1.18, credits: 1.18, boostRate: 1.25, startShield: 1 },
    },
    {
      id: 'starfire',
      name: 'Starfire X',
      tier: 'HYPER',
      shape: 'starfire',
      cost: 4600,
      unlockLevel: 8,
      body: '#ecfdf5',
      accent: '#059669',
      trim: '#fbbf24',
      canopy: '#064e3b',
      flame: '#34d399',
      speed: 96,
      handling: 93,
      bonusStat: 95,
      perkText: '+2 Cannon Ammo & +30% boost recharge',
      perks: { handling: 1.26, magnet: 1.3, xp: 1.2, credits: 1.2, boostRate: 1.3, startShield: 0, ammoBonus: 2 },
    },
    {
      id: 'phoenix',
      name: 'Phoenix Apex',
      tier: 'ORBITAL',
      shape: 'apex',
      cost: 6000,
      unlockLevel: 10,
      body: '#fff7ed',
      accent: '#ff6b35',
      trim: '#f6c453',
      canopy: '#0f172a',
      flame: '#ff8a3d',
      speed: 100,
      handling: 96,
      bonusStat: 100,
      perkText: '+1 Shield, +25% credits & +25% XP',
      perks: { handling: 1.28, magnet: 1.4, xp: 1.25, credits: 1.25, boostRate: 1.35, startShield: 1 },
    },
    {
      id: 'zenith',
      name: 'Zenith Nova',
      tier: 'APEX',
      shape: 'zenith',
      cost: 8500,
      unlockLevel: 14,
      body: '#0f172a',
      accent: '#eab308',
      trim: '#22d3ee',
      canopy: '#38bdf8',
      flame: '#22d3ee',
      speed: 100,
      handling: 100,
      bonusStat: 100,
      perkText: '+1 Shield, +1 Hull, +35% XP & credits',
      perks: { handling: 1.32, magnet: 1.45, xp: 1.35, credits: 1.35, boostRate: 1.4, startShield: 1, hullBonus: 1, ammoBonus: 1 },
    },
  ];

  // 8 unlockable permanent perks (equip up to 3 at once).
  const PERKS = [
    {
      id: 'ext_mag',
      name: 'Extended Mag',
      tag: 'CANNON',
      tagClass: 'cyan',
      cost: 350,
      unlockLevel: 1,
      desc: 'Expands plasma cannon magazine by +3 shots before reloading.',
    },
    {
      id: 'rapid_reload',
      name: 'Quick Loader',
      tag: 'CANNON',
      tagClass: 'cyan',
      cost: 550,
      unlockLevel: 2,
      desc: 'Cuts cannon reload duration by 35% for relentless fire.',
    },
    {
      id: 'windbreaker',
      name: 'Gyro Stabilizer',
      tag: 'FLIGHT',
      tagClass: 'emerald',
      cost: 750,
      unlockLevel: 2,
      desc: 'Reduces crosswind gust drift by 80% and adds +20% boost regen.',
    },
    {
      id: 'hull_plate',
      name: 'Reinforced Hull',
      tag: 'DEFENSE',
      tagClass: 'orange',
      cost: 900,
      unlockLevel: 3,
      desc: 'Adds +1 maximum hull integrity heart on every flight.',
    },
    {
      id: 'flip_impulse',
      name: 'Aero Dodge',
      tag: 'FLIGHT',
      tagClass: 'emerald',
      cost: 1100,
      unlockLevel: 3,
      desc: 'Side flips grant 0.55s brief invulnerability and +10 boost.',
    },
    {
      id: 'aegis_core',
      name: 'Aegis Core',
      tag: 'DEFENSE',
      tagClass: 'cyan',
      cost: 1400,
      unlockLevel: 4,
      desc: 'Starts every flight with an extra +1 energy shield layer.',
    },
    {
      id: 'gold_rush',
      name: 'Gold Rush',
      tag: 'ECONOMY',
      tagClass: 'gold',
      cost: 1800,
      unlockLevel: 5,
      desc: 'Boosts credits earned from coins, crates, and flights by +30%.',
    },
    {
      id: 'hyper_cap',
      name: 'Plasma Overcharge',
      tag: 'CANNON',
      tagClass: 'orange',
      cost: 2200,
      unlockLevel: 6,
      desc: '1.45× cannon blast radius and +45% XP from hazard kills.',
    },
  ];

  // Weekly resetting leaderboard reward tiers (UTC ISO week, Mon 00:00 reset).
  const WEEKLY_REWARD_TIERS = [
    { label: '#1 Champion', minRank: 1, maxRank: 1, credits: 2500, xp: 1200 },
    { label: '#2–3 Podium', minRank: 2, maxRank: 3, credits: 1200, xp: 650 },
    { label: '#4–10 Ace', minRank: 4, maxRank: 10, credits: 550, xp: 300 },
    { label: '#11–50 Contender', minRank: 11, maxRank: 50, credits: 200, xp: 120 },
  ];

  function getWeeklyRewardForRank(rank) {
    if (!Number.isFinite(rank) || rank < 1) return null;
    return WEEKLY_REWARD_TIERS.find((t) => rank >= t.minRank && rank <= t.maxRank) || null;
  }

  function getWeekKey(date = new Date()) {
    const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
    return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
  }

  function getPrevWeekKey(date = new Date()) {
    return getWeekKey(new Date(date.getTime() - 7 * 86400000));
  }

  function getNextWeeklyResetMs(date = new Date()) {
    const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
    const dayNum = d.getUTCDay() || 7; // Mon=1 .. Sun=7
    const daysUntilNextMon = 8 - dayNum;
    d.setUTCDate(d.getUTCDate() + daysUntilNextMon);
    return d.getTime();
  }

  // Endless upgrades that scale infinitely.
  const UPGRADES = [
    {
      id: 'engine',
      name: 'Thruster Tuning',
      desc: 'Sharpens vertical response and boosts afterburner recharge rate.',
      baseCost: 120,
      growth: 1.48,
      bonusText: (lvl) => `+${lvl * 6}% agility & boost`,
    },
    {
      id: 'magnet',
      name: 'Magnet Coil',
      desc: 'Expands passive pull range around your jet for coins and XP orbs.',
      baseCost: 100,
      growth: 1.45,
      bonusText: (lvl) => `+${lvl * 18}px pull radius`,
    },
    {
      id: 'xpSensor',
      name: 'Flight Recorder',
      desc: 'Multiplies pilot XP earned from distance, coins, near-misses, and checkpoints.',
      baseCost: 140,
      growth: 1.5,
      bonusText: (lvl) => `+${lvl * 10}% XP gain`,
    },
    {
      id: 'bounty',
      name: 'Bounty Scanner',
      desc: 'Increases credits awarded from coins, checkpoint crates, and run payouts.',
      baseCost: 150,
      growth: 1.52,
      bonusText: (lvl) => `+${lvl * 10}% credits`,
    },
    {
      id: 'cannon',
      name: 'Plasma Capacitor',
      desc: 'Accelerates cannon reload speed and adds bonus points per hazard destroyed.',
      baseCost: 160,
      growth: 1.5,
      bonusText: (lvl) => `−${Math.min(55, lvl * 6)}% reload · +${lvl * 18} kill pts`,
    },
  ];

  const RANKS = [
    'CADET',
    'AVIATOR',
    'WINGMAN',
    'PILOT',
    'FLIGHT LEAD',
    'ACE',
    'STRIKER',
    'COMMANDER',
    'SKY MARSHAL',
    'VANGUARD',
    'LEGEND',
    'HYPERION',
  ];

  function getRankTitle(level) {
    const idx = Math.min(RANKS.length - 1, Math.floor((level - 1) / 2));
    if (level > RANKS.length * 2) {
      const prestige = Math.floor((level - RANKS.length * 2 - 1) / 5) + 1;
      return `APEX ${toRoman(prestige)}`;
    }
    return RANKS[idx];
  }

  function toRoman(num) {
    const map = [
      [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'],
      [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
    ];
    let n = Math.max(1, num);
    let out = '';
    for (const [val, sym] of map) {
      while (n >= val) {
        out += sym;
        n -= val;
      }
    }
    return out;
  }

  function xpForLevel(level) {
    return Math.round(180 + (level - 1) * 95 + Math.pow(level - 1, 1.35) * 28);
  }

  function getUpgradeCost(def, level) {
    return Math.round(def.baseCost * Math.pow(def.growth, level));
  }

  function createMission(tier = 1, slotIndex = 0) {
    const templates = [
      {
        type: 'checkpoints',
        title: (t) => `Cross ${t} checkpoints`,
        target: Math.max(2, 1 + Math.floor(tier * 1.15)),
        credits: Math.round(90 + tier * 55),
        xp: Math.round(100 + tier * 50),
      },
      {
        type: 'coins',
        title: (t) => `Collect ${t} sky coins`,
        target: Math.round(25 + tier * 18),
        credits: Math.round(80 + tier * 48),
        xp: Math.round(90 + tier * 42),
      },
      {
        type: 'nearMiss',
        title: (t) => `Pull off ${t} near misses`,
        target: Math.max(3, Math.round(3 + tier * 2.2)),
        credits: Math.round(105 + tier * 60),
        xp: Math.round(115 + tier * 54),
      },
      {
        type: 'distance',
        title: (t) => `Fly ${t}m total distance`,
        target: Math.round(1200 + tier * 850),
        credits: Math.round(95 + tier * 52),
        xp: Math.round(110 + tier * 48),
      },
    ];
    const tpl = templates[(tier + slotIndex) % templates.length];
    return {
      id: `m_${tier}_${slotIndex}_${Date.now()}`,
      type: tpl.type,
      tier,
      label: tpl.title(tpl.target),
      target: tpl.target,
      progress: 0,
      credits: tpl.credits,
      xp: tpl.xp,
    };
  }

  function defaultSave() {
    return {
      credits: 0,
      level: 1,
      xp: 0,
      bestDistance: 0,
      bestScore: 0,
      totalCheckpoints: 0,
      totalFlights: 0,
      unlockedJets: ['sparrow'],
      equippedJet: 'sparrow',
      upgrades: {
        engine: 0,
        magnet: 0,
        xpSensor: 0,
        bounty: 0,
        cannon: 0,
      },
      callsign: '',
      unlockedPerks: [],
      equippedPerks: [],
      claimedWeeks: [],
      missions: [createMission(1, 0), createMission(1, 1), createMission(1, 2)],
      soundEnabled: true,
      controlMode: 'touch',
      controlSensitivity: 1.0,
    };
  }

  class SaveManager {
    constructor() {
      this.data = this.load();
    }

    load() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return defaultSave();
        const parsed = JSON.parse(raw);
        const base = defaultSave();
        const allowedJetIds = new Set(JETS.map((j) => j.id));
        const allowedPerkIds = new Set(PERKS.map((p) => p.id));
        const unlockedPerks = Array.isArray(parsed.unlockedPerks)
          ? [...new Set(parsed.unlockedPerks.filter((id) => allowedPerkIds.has(id)))]
          : [];
        const equippedPerks = Array.isArray(parsed.equippedPerks)
          ? [...new Set(parsed.equippedPerks.filter((id) => unlockedPerks.includes(id)))].slice(0, 3)
          : [];
        const claimedWeeks = Array.isArray(parsed.claimedWeeks)
          ? [...new Set(parsed.claimedWeeks.filter((w) => typeof w === 'string' && /^\d{4}-W\d{2}$/.test(w)))].slice(-52)
          : [];
        const callsign = typeof parsed.callsign === 'string'
          ? parsed.callsign.trim().replace(/[^\w\s-]/g, '').slice(0, 18)
          : '';
        const merged = {
          ...base,
          ...parsed,
          callsign,
          controlMode: parsed.controlMode === 'tilt' ? 'tilt' : 'touch',
          controlSensitivity: Math.min(1.8, Math.max(0.5, Number(parsed.controlSensitivity) || 1.0)),
          upgrades: { ...base.upgrades, ...(parsed.upgrades || {}) },
          unlockedJets: Array.isArray(parsed.unlockedJets) && parsed.unlockedJets.length
            ? [...new Set(['sparrow', ...parsed.unlockedJets.filter((id) => allowedJetIds.has(id))])]
            : ['sparrow'],
          unlockedPerks,
          equippedPerks,
          claimedWeeks,
          missions: Array.isArray(parsed.missions) && parsed.missions.length === 3
            ? parsed.missions
            : base.missions,
        };
        if (!merged.unlockedJets.includes(merged.equippedJet)) {
          merged.equippedJet = 'sparrow';
        }
        return merged;
      } catch {
        return defaultSave();
      }
    }

    saveDeferred(delayMs = 1800) {
      this._dirty = true;
      if (this._saveTimer) return;
      this._saveTimer = setTimeout(() => {
        this._saveTimer = null;
        if (this._dirty) this.save();
      }, delayMs);
    }

    flushSave() {
      if (this._saveTimer) {
        clearTimeout(this._saveTimer);
        this._saveTimer = null;
      }
      if (this._dirty) this.save();
    }

    save() {
      this._dirty = false;
      if (this._saveTimer) {
        clearTimeout(this._saveTimer);
        this._saveTimer = null;
      }
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
      } catch {
        // Ignore storage quota errors in private browsing.
      }
      if (window.JetCloud && typeof window.JetCloud.schedulePush === 'function') {
        window.JetCloud.schedulePush(() => this.data);
      }
    }

    getJet(id = this.data.equippedJet) {
      return JETS.find((j) => j.id === id) || JETS[0];
    }

    addXp(amount) {
      const gained = Math.max(0, Math.round(amount));
      this.data.xp += gained;
      let levelsGained = 0;
      let bonusCredits = 0;
      while (this.data.xp >= xpForLevel(this.data.level)) {
        this.data.xp -= xpForLevel(this.data.level);
        this.data.level += 1;
        levelsGained += 1;
        bonusCredits += Math.round(75 + this.data.level * 25);
      }
      if (bonusCredits > 0) {
        this.data.credits += bonusCredits;
        this.save();
      } else {
        this.saveDeferred();
      }
      return { levelsGained, bonusCredits, level: this.data.level };
    }

    updateMissionProgress(type, amount) {
      const completed = [];
      this.data.missions.forEach((m, idx) => {
        if (m.type !== type) return;
        m.progress = Math.min(m.target, m.progress + amount);
        if (m.progress >= m.target) {
          this.data.credits += m.credits;
          const xpRes = this.addXp(m.xp);
          completed.push({
            label: m.label,
            credits: m.credits,
            xp: m.xp,
            levelsGained: xpRes.levelsGained,
            levelBonus: xpRes.bonusCredits,
          });
          this.data.missions[idx] = createMission(m.tier + 1, idx);
        }
      });
      if (completed.length > 0) this.save();
      else this.saveDeferred();
      return completed;
    }
  }

  /**
   * Generate 3 exciting, endless-scaling reward choices for a checkpoint.
   */
  function generateCheckpointRewards(checkpointNum, currentHull, maxHull, bountyMult, xpMult) {
    const scale = 1 + (checkpointNum - 1) * 0.28;
    const creditBase = Math.round((70 + checkpointNum * 32) * scale * 0.65 * bountyMult);
    const xpBase = Math.round((85 + checkpointNum * 36) * scale * 0.62 * xpMult);

    const pool = [
      {
        id: 'credits',
        tag: 'TREASURY',
        tagClass: 'gold',
        name: 'Credit Cache',
        desc: 'Instant payout that scales endlessly higher with every checkpoint.',
        amountText: `+${creditBase} Credits`,
        value: creditBase,
      },
      {
        id: 'xp',
        tag: 'RANK UP',
        tagClass: 'cyan',
        name: 'XP Surge',
        desc: 'Heavy telemetry bonus to accelerate your pilot level & rank.',
        amountText: `+${xpBase} XP`,
        value: xpBase,
      },
      {
        id: 'shield',
        tag: 'DEFENSE',
        tagClass: 'cyan',
        name: 'Aegis Shield',
        desc: 'Adds a rechargeable energy shield that absorbs the next obstacle hit.',
        amountText: '+1 Shield Layer',
        value: 1,
      },
      {
        id: 'multiplier',
        tag: 'ENDLESS',
        tagClass: 'orange',
        name: 'Score Overdrive',
        desc: 'Permanently boosts your score multiplier for the rest of this flight.',
        amountText: '+0.5x Multiplier',
        value: 0.5,
      },
      {
        id: 'magnet',
        tag: 'UTILITY',
        tagClass: 'emerald',
        name: 'Magnet Surge',
        desc: 'Super-charged coin & XP pull radius for the next 22 seconds.',
        amountText: '22s Super Magnet',
        value: 22,
      },
      {
        id: 'overcharge',
        tag: 'THRUST',
        tagClass: 'orange',
        name: 'Full Afterburner',
        desc: 'Refills boost to 100% and launches with 3.5s of invincible speed.',
        amountText: '100% Boost + Burst',
        value: 3.5,
      },
    ];

    if (currentHull < maxHull) {
      pool.push({
        id: 'repair',
        tag: 'REPAIR',
        tagClass: 'emerald',
        name: 'Hull Repair',
        desc: 'Restores +1 integrity heart and clears nearby incoming danger.',
        amountText: '+1 Hull Integrity',
        value: 1,
      });
    }

    // Shuffle and pick 3 distinct rewards.
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, 3);
  }

  /**
   * Draw any jet model cleanly on a 2D canvas context centered at (0,0), pointing right (+X).
   */
  function drawJet(ctx, jet, time = 0, scale = 1, opts = {}) {
    const boosting = Boolean(opts.boosting);
    const flicker = 0.85 + Math.sin(time * 48) * 0.15 + Math.random() * 0.12;
    ctx.save();
    ctx.scale(scale, scale);

    // Thruster flame
    const flameLen = (boosting ? 44 : 20) * flicker;
    const drawFlame = (yOff, widthScale = 1) => {
      const grad = ctx.createLinearGradient(-22, yOff, -22 - flameLen, yOff);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.28, jet.flame);
      grad.addColorStop(1, 'rgba(255, 120, 40, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-21, yOff - 4.2 * widthScale);
      ctx.lineTo(-22 - flameLen, yOff);
      ctx.lineTo(-21, yOff + 4.2 * widthScale);
      ctx.closePath();
      ctx.fill();
    };

    if (jet.shape === 'twin' || jet.shape === 'apex') {
      drawFlame(-6, 0.82);
      drawFlame(6, 0.82);
    } else {
      drawFlame(0, 1.05);
    }

    // Wing / body silhouette by shape
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    if (jet.shape === 'delta') {
      // Back swept delta wing
      ctx.fillStyle = jet.accent;
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(-18, -22);
      ctx.lineTo(-22, -4);
      ctx.lineTo(-22, 4);
      ctx.lineTo(-18, 22);
      ctx.closePath();
      ctx.fill();
    } else if (jet.shape === 'forward') {
      // Forward-swept wing
      ctx.fillStyle = jet.accent;
      ctx.beginPath();
      ctx.moveTo(14, -4);
      ctx.lineTo(2, -23);
      ctx.lineTo(-10, -20);
      ctx.lineTo(-6, 0);
      ctx.lineTo(-10, 20);
      ctx.lineTo(2, 23);
      ctx.lineTo(14, 4);
      ctx.closePath();
      ctx.fill();
    } else if (jet.shape === 'needle') {
      // Sleek supersonic ogee wing
      ctx.fillStyle = jet.accent;
      ctx.beginPath();
      ctx.moveTo(18, 0);
      ctx.lineTo(-6, -15);
      ctx.lineTo(-22, -16);
      ctx.lineTo(-20, 0);
      ctx.lineTo(-22, 16);
      ctx.lineTo(-6, 15);
      ctx.closePath();
      ctx.fill();
    } else if (jet.shape === 'twin') {
      // Stealth angular twin-tail wings
      ctx.fillStyle = jet.accent;
      ctx.beginPath();
      ctx.moveTo(12, -2);
      ctx.lineTo(-8, -21);
      ctx.lineTo(-23, -15);
      ctx.lineTo(-17, -6);
      ctx.lineTo(-17, 6);
      ctx.lineTo(-23, 15);
      ctx.lineTo(-8, 21);
      ctx.lineTo(12, 2);
      ctx.closePath();
      ctx.fill();
    } else if (jet.shape === 'apex') {
      // Wide orbital wing with canards
      ctx.fillStyle = jet.accent;
      ctx.beginPath();
      ctx.moveTo(18, -2);
      ctx.lineTo(8, -11);
      ctx.lineTo(-10, -24);
      ctx.lineTo(-24, -18);
      ctx.lineTo(-18, -6);
      ctx.lineTo(-18, 6);
      ctx.lineTo(-24, 18);
      ctx.lineTo(-10, 24);
      ctx.lineTo(8, 11);
      ctx.lineTo(18, 2);
      ctx.closePath();
      ctx.fill();
    } else {
      // Classic / swept jet wing
      const sweep = jet.shape === 'swept' ? -14 : -9;
      ctx.fillStyle = jet.accent;
      ctx.beginPath();
      ctx.moveTo(4, -3);
      ctx.lineTo(sweep, -20);
      ctx.lineTo(sweep - 9, -18);
      ctx.lineTo(-10, -2);
      ctx.lineTo(-10, 2);
      ctx.lineTo(sweep - 9, 18);
      ctx.lineTo(sweep, 20);
      ctx.lineTo(4, 3);
      ctx.closePath();
      ctx.fill();
    }

    // Tail stabilizer
    ctx.fillStyle = jet.accent;
    ctx.beginPath();
    ctx.moveTo(-14, -4);
    ctx.lineTo(-24, -12);
    ctx.lineTo(-26, -2);
    ctx.lineTo(-26, 2);
    ctx.lineTo(-24, 12);
    ctx.lineTo(-14, 4);
    ctx.closePath();
    ctx.fill();

    // Main fuselage
    ctx.fillStyle = jet.body;
    ctx.beginPath();
    const nose = jet.shape === 'needle' ? 32 : jet.shape === 'apex' ? 30 : 27;
    ctx.moveTo(nose, 0);
    ctx.quadraticCurveTo(14, -9.5, -18, -8);
    ctx.lineTo(-23, -5);
    ctx.lineTo(-23, 5);
    ctx.lineTo(-18, 8);
    ctx.quadraticCurveTo(14, 9.5, nose, 0);
    ctx.closePath();
    ctx.fill();

    // Subtle underside shading
    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    ctx.beginPath();
    ctx.moveTo(nose - 2, 1);
    ctx.quadraticCurveTo(12, 8.8, -18, 7.6);
    ctx.lineTo(-23, 4.8);
    ctx.lineTo(-23, 1);
    ctx.closePath();
    ctx.fill();

    // Racing trim stripe
    ctx.strokeStyle = jet.trim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-16, -2);
    ctx.lineTo(14, -2);
    ctx.stroke();

    // Cockpit canopy
    ctx.fillStyle = jet.canopy;
    ctx.beginPath();
    ctx.ellipse(6, -1.2, 8.5, 4.2, -0.05, 0, Math.PI * 2);
    ctx.fill();

    // Canopy specular highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.beginPath();
    ctx.ellipse(7.5, -2.6, 4.6, 1.4, -0.08, 0, Math.PI * 2);
    ctx.fill();

    // Active shield bubble
    if (opts.shielded) {
      ctx.strokeStyle = 'rgba(76, 212, 232, 0.85)';
      ctx.fillStyle = 'rgba(76, 212, 232, 0.12)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(1, 0, 34, 24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  window.JET_DATA = {
    BIOMES,
    JETS,
    PERKS,
    UPGRADES,
    WEEKLY_REWARD_TIERS,
    SaveManager,
    getRankTitle,
    toRoman,
    xpForLevel,
    getUpgradeCost,
    getWeeklyRewardForRank,
    getWeekKey,
    getPrevWeekKey,
    getNextWeeklyResetMs,
    generateCheckpointRewards,
    drawJet,
  };
})();
