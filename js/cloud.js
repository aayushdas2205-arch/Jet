/**
 * Cloud Save, Smart-Merge Sync, and Global/Weekly Leaderboards for JET 3D
 * using Firebase Auth (Google Sign-In) and named Firestore Enterprise database `jet3d-db`.
 * Also exposes offline Export/Import Save Code helpers for seamless APK transfer.
 */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithCredential,
  signOut,
  onAuthStateChanged,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  collection,
  query,
  orderBy,
  limit,
  getDocs,
  serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyDIRH2-BYRfpd9Fdenj7-2IAt9Q0JW089I',
  appId: '1:344964970798:web:eedecc35ecaeba305ce2bf',
  authDomain: 'just-hearth-6tpdm.firebaseapp.com',
  messagingSenderId: '344964970798',
  projectId: 'just-hearth-6tpdm',
  projectNumber: '344964970798',
  storageBucket: 'just-hearth-6tpdm.firebasestorage.app',
  firestoreDatabaseId: 'jet3d-db',
};

const ALLOWED_JETS = new Set([
  'sparrow', 'kestrel', 'falcon', 'viper', 'tempest', 'phantom',
  'glacier', 'valkyrie', 'solaris', 'starfire', 'phoenix', 'zenith',
]);

const ALLOWED_PERKS = new Set([
  'ext_mag', 'rapid_reload', 'windbreaker', 'hull_plate',
  'flip_impulse', 'aegis_core', 'gold_rush', 'hyper_cap',
]);

const WEEK_KEY_RE = /^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/;

let app = null;
let auth = null;
let db = null;
let currentUser = null;
let pushTimer = null;
let initError = null;
const listeners = new Set();

function notify() {
  const state = getStatus();
  listeners.forEach((fn) => {
    try { fn(state); } catch { /* ignore listener errors */ }
  });
}

function hasNativeAuthBridge() {
  try {
    return Boolean(window.JetAuth && typeof window.JetAuth.isAvailable === 'function' && window.JetAuth.isAvailable());
  } catch {
    return false;
  }
}

function getStatus() {
  return {
    available: Boolean(auth && db && !initError),
    isAndroidWebView: Boolean(window.JetOTA),
    hasNativeAuth: hasNativeAuthBridge(),
    isEmbeddedFrame: (() => {
      try { return window.self !== window.top; } catch { return true; }
    })(),
    user: currentUser
      ? {
          uid: currentUser.uid,
          email: currentUser.email || '',
          displayName: currentUser.displayName || 'Pilot',
        }
      : null,
    initError,
  };
}

function sanitizeCallsign(raw) {
  return String(raw || '')
    .replace(/[^A-Za-z0-9 _-]/g, '')
    .replace(/^[^A-Za-z0-9]+/, '')
    .trim()
    .slice(0, 18);
}

function resolvePilotName(saveData, user) {
  const custom = sanitizeCallsign(saveData?.callsign);
  if (custom.length >= 2) return custom;
  const tag = String(user?.uid || '')
    .replace(/[^A-Za-z0-9]/g, '')
    .slice(0, 4)
    .toUpperCase();
  return tag ? `Pilot-${tag}` : 'Pilot';
}

function getCurrentWeekKey(date = new Date()) {
  if (window.JET_DATA?.getWeekKey) return window.JET_DATA.getWeekKey(date);
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function handleFirestoreError(error, operationType, path) {
  const u = auth?.currentUser;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: u?.uid || null,
      emailVerified: u?.emailVerified ?? null,
      isAnonymous: u?.isAnonymous ?? null,
    },
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function sanitizeSavePayload(raw, uid) {
  const jets = Array.isArray(raw.unlockedJets)
    ? [...new Set(['sparrow', ...raw.unlockedJets.filter((j) => typeof j === 'string' && ALLOWED_JETS.has(j))])]
    : ['sparrow'];
  const equipped = typeof raw.equippedJet === 'string' && jets.includes(raw.equippedJet)
    ? raw.equippedJet
    : 'sparrow';

  const unlockedPerks = Array.isArray(raw.unlockedPerks)
    ? [...new Set(raw.unlockedPerks.filter((p) => typeof p === 'string' && ALLOWED_PERKS.has(p)))].slice(0, 8)
    : [];
  const equippedPerks = Array.isArray(raw.equippedPerks)
    ? [...new Set(raw.equippedPerks.filter((p) => typeof p === 'string' && unlockedPerks.includes(p)))].slice(0, 3)
    : [];
  const claimedWeeks = Array.isArray(raw.claimedWeeks)
    ? [...new Set(raw.claimedWeeks.filter((w) => typeof w === 'string' && WEEK_KEY_RE.test(w)))].slice(-52)
    : [];

  const up = raw.upgrades || {};
  const clampInt = (v, min, max, fallback = 0) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n)));
  };
  const sensRaw = Number(raw.controlSensitivity);
  const sens = Number.isFinite(sensRaw) ? Math.min(1.8, Math.max(0.5, Number(sensRaw.toFixed(1)))) : 1.0;

  return {
    uid,
    callsign: sanitizeCallsign(raw.callsign),
    credits: clampInt(raw.credits, 0, 100000000, 0),
    level: clampInt(raw.level, 1, 10000, 1),
    xp: clampInt(raw.xp, 0, 100000000, 0),
    bestDistance: clampInt(raw.bestDistance, 0, 100000000, 0),
    bestScore: clampInt(raw.bestScore, 0, 1000000000, 0),
    totalCheckpoints: clampInt(raw.totalCheckpoints, 0, 1000000, 0),
    totalFlights: clampInt(raw.totalFlights, 0, 1000000, 0),
    unlockedJets: jets.slice(0, 12),
    equippedJet: equipped,
    unlockedPerks,
    equippedPerks,
    claimedWeeks,
    upgrades: {
      engine: clampInt(up.engine, 0, 1000, 0),
      magnet: clampInt(up.magnet, 0, 1000, 0),
      xpSensor: clampInt(up.xpSensor, 0, 1000, 0),
      bounty: clampInt(up.bounty, 0, 1000, 0),
      cannon: clampInt(up.cannon, 0, 1000, 0),
    },
    controlMode: raw.controlMode === 'tilt' ? 'tilt' : 'touch',
    controlSensitivity: sens,
    updatedAt: serverTimestamp(),
  };
}

/**
 * Smart conflict-free merge so syncing between devices NEVER loses progress.
 */
function mergeSaves(local, remote) {
  if (!remote) return { ...local };
  const localLvl = Number(local.level) || 1;
  const remoteLvl = Number(remote.level) || 1;
  const localXp = Number(local.xp) || 0;
  const remoteXp = Number(remote.xp) || 0;
  const takeRemoteLevel =
    remoteLvl > localLvl || (remoteLvl === localLvl && remoteXp > localXp);

  const mergedJets = [...new Set([
    'sparrow',
    ...(Array.isArray(local.unlockedJets) ? local.unlockedJets : []),
    ...(Array.isArray(remote.unlockedJets) ? remote.unlockedJets : []),
  ].filter((j) => ALLOWED_JETS.has(j)))];

  const mergedPerks = [...new Set([
    ...(Array.isArray(local.unlockedPerks) ? local.unlockedPerks : []),
    ...(Array.isArray(remote.unlockedPerks) ? remote.unlockedPerks : []),
  ].filter((p) => ALLOWED_PERKS.has(p)))].slice(0, 8);

  const localEqPerks = Array.isArray(local.equippedPerks)
    ? local.equippedPerks.filter((p) => mergedPerks.includes(p))
    : [];
  const remoteEqPerks = Array.isArray(remote.equippedPerks)
    ? remote.equippedPerks.filter((p) => mergedPerks.includes(p))
    : [];
  const mergedEqPerks = [...new Set(localEqPerks.length ? localEqPerks : remoteEqPerks)].slice(0, 3);

  const mergedWeeks = [...new Set([
    ...(Array.isArray(local.claimedWeeks) ? local.claimedWeeks : []),
    ...(Array.isArray(remote.claimedWeeks) ? remote.claimedWeeks : []),
  ].filter((w) => typeof w === 'string' && WEEK_KEY_RE.test(w)))].slice(-52);

  const lu = local.upgrades || {};
  const ru = remote.upgrades || {};
  const mergedUpgrades = {
    engine: Math.max(Number(lu.engine) || 0, Number(ru.engine) || 0),
    magnet: Math.max(Number(lu.magnet) || 0, Number(ru.magnet) || 0),
    xpSensor: Math.max(Number(lu.xpSensor) || 0, Number(ru.xpSensor) || 0),
    bounty: Math.max(Number(lu.bounty) || 0, Number(ru.bounty) || 0),
    cannon: Math.max(Number(lu.cannon) || 0, Number(ru.cannon) || 0),
  };

  return {
    ...local,
    callsign: sanitizeCallsign(local.callsign || remote.callsign || ''),
    credits: Math.max(Number(local.credits) || 0, Number(remote.credits) || 0),
    level: takeRemoteLevel ? remoteLvl : localLvl,
    xp: takeRemoteLevel ? remoteXp : localXp,
    bestDistance: Math.max(Number(local.bestDistance) || 0, Number(remote.bestDistance) || 0),
    bestScore: Math.max(Number(local.bestScore) || 0, Number(remote.bestScore) || 0),
    totalCheckpoints: Math.max(Number(local.totalCheckpoints) || 0, Number(remote.totalCheckpoints) || 0),
    totalFlights: Math.max(Number(local.totalFlights) || 0, Number(remote.totalFlights) || 0),
    unlockedJets: mergedJets,
    equippedJet: mergedJets.includes(local.equippedJet) ? local.equippedJet : (remote.equippedJet || 'sparrow'),
    unlockedPerks: mergedPerks,
    equippedPerks: mergedEqPerks,
    claimedWeeks: mergedWeeks,
    upgrades: mergedUpgrades,
    controlMode: local.controlMode || remote.controlMode || 'touch',
    controlSensitivity: local.controlSensitivity || remote.controlSensitivity || 1.0,
  };
}

function init() {
  try {
    app = initializeApp(FIREBASE_CONFIG);
    auth = getAuth(app);
    db = getFirestore(app, FIREBASE_CONFIG.firestoreDatabaseId);
    onAuthStateChanged(auth, (user) => {
      currentUser = user || null;
      notify();
      if (user && window.__onJetCloudReady) {
        window.__onJetCloudReady(user);
      }
    });
  } catch (err) {
    initError = err instanceof Error ? err.message : String(err);
    notify();
  }
}

let nativeAuthPending = null;

window.onJetNativeAuthEvent = async (event) => {
  const pending = nativeAuthPending;
  nativeAuthPending = null;
  if (!pending) return;

  if (!event || event.status === 'cancelled') {
    const err = new Error('Sign-in cancelled');
    err.code = 'auth/native-cancelled';
    pending.reject(err);
    return;
  }
  if (event.status !== 'ok' || !event.idToken) {
    const err = new Error(event.message || 'Native Google Sign-In failed');
    err.code = 'auth/native-failed';
    pending.reject(err);
    return;
  }

  try {
    const cred = GoogleAuthProvider.credential(event.idToken);
    const res = await signInWithCredential(auth, cred);
    currentUser = res.user;
    notify();
    pending.resolve(res.user);
  } catch (err) {
    const wrapped = new Error(err?.message || 'Firebase credential sign-in failed');
    wrapped.code = 'auth/native-failed';
    pending.reject(wrapped);
  }
};

function signInNative() {
  if (nativeAuthPending) {
    return Promise.reject(Object.assign(new Error('Sign-in already in progress'), { code: 'auth/native-cancelled' }));
  }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      if (nativeAuthPending) {
        nativeAuthPending = null;
        reject(Object.assign(new Error('Google Sign-In timed out'), { code: 'auth/native-failed' }));
      }
    }, 60000);
    nativeAuthPending = {
      resolve: (user) => { clearTimeout(timer); resolve(user); },
      reject: (err) => { clearTimeout(timer); reject(err); },
    };
    try {
      window.JetAuth.signIn();
    } catch (err) {
      clearTimeout(timer);
      nativeAuthPending = null;
      reject(Object.assign(new Error(err?.message || 'Native auth bridge error'), { code: 'auth/native-failed' }));
    }
  });
}

async function signInGoogle() {
  if (!auth) throw new Error('Cloud sync unavailable offline.');
  if (hasNativeAuthBridge()) {
    return signInNative();
  }
  // Normalize 127.0.0.1 to localhost per Firebase Auth redirect requirements
  if (window.location.hostname === '127.0.0.1') {
    const next = new URL(window.location.href);
    next.hostname = 'localhost';
    window.location.replace(next.toString());
    return null;
  }
  const provider = new GoogleAuthProvider();
  const res = await signInWithPopup(auth, provider);
  currentUser = res.user;
  notify();
  return res.user;
}

async function signOutGoogle() {
  if (!auth) return;
  clearTimeout(pushTimer);
  await signOut(auth);
  if (hasNativeAuthBridge() && typeof window.JetAuth.signOut === 'function') {
    try { window.JetAuth.signOut(); } catch { /* ignore native signOut errors */ }
  }
  currentUser = null;
  notify();
}

async function pullAndMerge(localData) {
  if (!auth?.currentUser || !db) return { merged: localData, synced: false };
  const uid = auth.currentUser.uid;
  const path = `saves/${uid}`;
  const ref = doc(db, 'saves', uid);
  let remote = null;
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) remote = snap.data();
  } catch (err) {
    if (String(err?.message || '').includes('Missing or insufficient permissions')) {
      handleFirestoreError(err, 'get', path);
    }
    throw err;
  }

  const merged = mergeSaves(localData, remote);
  const payload = sanitizeSavePayload(merged, uid);
  try {
    await setDoc(ref, payload);
  } catch (err) {
    if (String(err?.message || '').includes('Missing or insufficient permissions')) {
      handleFirestoreError(err, 'write', path);
    }
    throw err;
  }
  return { merged, synced: true, hadRemote: Boolean(remote) };
}

function schedulePush(getDataFn, delayMs = 2200) {
  if (!auth?.currentUser || !db) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(async () => {
    if (!auth?.currentUser) return;
    const uid = auth.currentUser.uid;
    const path = `saves/${uid}`;
    const payload = sanitizeSavePayload(getDataFn(), uid);
    try {
      await setDoc(doc(db, 'saves', uid), payload);
    } catch (err) {
      if (String(err?.message || '').includes('Missing or insufficient permissions')) {
        console.warn(`Cloud push skipped on ${path}: permission denied`);
      }
      // Silently tolerate temporary offline failures
    }
  }, delayMs);
}

/**
 * Submit a pilot's completed run (or callsign refresh) to both Global & Weekly leaderboards.
 * Never submits PII (no email/phone).
 */
async function submitScore(saveData, runStats = null) {
  if (!auth?.currentUser || !db) return { submitted: false, reason: 'signed_out' };
  const uid = auth.currentUser.uid;
  const pilotName = resolvePilotName(saveData, auth.currentUser);
  const weekKey = getCurrentWeekKey();
  const safeJet = ALLOWED_JETS.has(saveData?.equippedJet) ? saveData.equippedJet : 'sparrow';
  const safeLvl = Math.min(10000, Math.max(1, Math.round(Number(saveData?.level) || 1)));

  const runScore = Math.min(1000000000, Math.max(0, Math.round(Number(runStats?.score ?? saveData?.bestScore) || 0)));
  const runDist = Math.min(100000000, Math.max(0, Math.round(Number(runStats?.distance ?? saveData?.bestDistance) || 0)));
  const runCp = Math.min(100000, Math.max(0, Math.round(Number(runStats?.checkpoints ?? 0) || 0)));

  const gScore = Math.min(1000000000, Math.max(runScore, Math.round(Number(saveData?.bestScore) || 0)));
  const gDist = Math.min(100000000, Math.max(runDist, Math.round(Number(saveData?.bestDistance) || 0)));

  // Global board upsert (monotonic bestScore)
  const gRef = doc(db, 'leaderboards_global', uid);
  try {
    const gSnap = await getDoc(gRef);
    const prev = gSnap.exists() ? gSnap.data() : null;
    const prevScore = Number(prev?.bestScore) || 0;
    const shouldWriteGlobal = !prev || gScore > prevScore || prev.pilotName !== pilotName || prev.jetId !== safeJet || prev.level !== safeLvl;
    if (shouldWriteGlobal) {
      const nextScore = Math.max(prevScore, gScore);
      await setDoc(gRef, {
        uid,
        pilotName,
        bestScore: nextScore,
        bestDistance: Math.max(Number(prev?.bestDistance) || 0, gDist),
        bestCheckpoints: Math.max(Number(prev?.bestCheckpoints) || 0, runCp),
        jetId: safeJet,
        level: safeLvl,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    console.warn('Global leaderboard submit skipped:', err?.message || err);
    return { submitted: false, reason: 'rules_pending' };
  }

  // Weekly board upsert (monotonic bestScore within weekKey)
  if (runStats && WEEK_KEY_RE.test(weekKey)) {
    const wRef = doc(db, 'leaderboards_weekly', weekKey, 'entries', uid);
    try {
      const wSnap = await getDoc(wRef);
      const prevW = wSnap.exists() ? wSnap.data() : null;
      const prevWScore = Number(prevW?.bestScore) || 0;
      const shouldWriteWeekly = !prevW || runScore > prevWScore || prevW.pilotName !== pilotName || prevW.jetId !== safeJet || prevW.level !== safeLvl;
      if (shouldWriteWeekly) {
        await setDoc(wRef, {
          uid,
          pilotName,
          bestScore: Math.max(prevWScore, runScore),
          bestDistance: Math.max(Number(prevW?.bestDistance) || 0, runDist),
          bestCheckpoints: Math.max(Number(prevW?.bestCheckpoints) || 0, runCp),
          jetId: safeJet,
          level: safeLvl,
          weekKey,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      console.warn('Weekly leaderboard submit skipped:', err?.message || err);
      return { submitted: false, reason: 'rules_pending' };
    }
  }

  return { submitted: true, weekKey };
}

/**
 * Fetch top entries from global or weekly leaderboard. Public read (no sign-in required).
 */
async function fetchLeaderboard(mode = 'global', weekKey = null, maxEntries = 25) {
  if (!db) return { entries: [], offline: true };
  const numericMax = Number.isFinite(Number(maxEntries)) ? Number(maxEntries) : 25;
  const safeLimit = Math.min(50, Math.max(5, Math.round(numericMax)));
  const targetWeek = weekKey || getCurrentWeekKey();
  const colRef = mode === 'weekly'
    ? collection(db, 'leaderboards_weekly', targetWeek, 'entries')
    : collection(db, 'leaderboards_global');

  const q = query(colRef, orderBy('bestScore', 'desc'), limit(safeLimit));
  const snap = await getDocs(q);
  const entries = [];
  snap.forEach((docSnap) => {
    const d = docSnap.data();
    entries.push({
      uid: d.uid || docSnap.id,
      pilotName: d.pilotName || 'Pilot',
      bestScore: Number(d.bestScore) || 0,
      bestDistance: Number(d.bestDistance) || 0,
      bestCheckpoints: Number(d.bestCheckpoints) || 0,
      jetId: d.jetId || 'sparrow',
      level: Number(d.level) || 1,
    });
  });
  return { entries, weekKey: targetWeek, offline: false };
}

/**
 * Return the signed-in pilot's rank (1-based) within the top 50 for a given weekKey.
 */
async function fetchMyWeeklyRank(weekKey) {
  if (!auth?.currentUser || !db || !WEEK_KEY_RE.test(weekKey || '')) {
    return { rank: null, score: 0 };
  }
  const uid = auth.currentUser.uid;
  const res = await fetchLeaderboard('weekly', weekKey, 50);
  const idx = res.entries.findIndex((e) => e.uid === uid);
  if (idx === -1) return { rank: null, score: 0 };
  return { rank: idx + 1, score: res.entries[idx].bestScore };
}

/**
 * Compact base64url save code export/import for offline browser <-> APK transfer.
 * Compatible with both v1 and v2 save codes.
 */
function exportSaveCode(data) {
  const clean = {
    v: 2,
    callsign: sanitizeCallsign(data.callsign),
    credits: Math.round(data.credits || 0),
    level: Math.round(data.level || 1),
    xp: Math.round(data.xp || 0),
    bestDistance: Math.round(data.bestDistance || 0),
    bestScore: Math.round(data.bestScore || 0),
    totalCheckpoints: Math.round(data.totalCheckpoints || 0),
    totalFlights: Math.round(data.totalFlights || 0),
    unlockedJets: Array.isArray(data.unlockedJets) ? data.unlockedJets : ['sparrow'],
    equippedJet: data.equippedJet || 'sparrow',
    unlockedPerks: Array.isArray(data.unlockedPerks) ? data.unlockedPerks : [],
    equippedPerks: Array.isArray(data.equippedPerks) ? data.equippedPerks : [],
    claimedWeeks: Array.isArray(data.claimedWeeks) ? data.claimedWeeks.slice(-52) : [],
    upgrades: data.upgrades || { engine: 0, magnet: 0, xpSensor: 0, bounty: 0, cannon: 0 },
    controlMode: data.controlMode || 'touch',
    controlSensitivity: data.controlSensitivity || 1.0,
  };
  const json = JSON.stringify(clean);
  const b64 = btoa(unescape(encodeURIComponent(json)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `JET-${b64}`;
}

function importSaveCode(code, currentLocal) {
  const trimmed = String(code || '').trim();
  if (!trimmed.startsWith('JET-')) {
    throw new Error('Save code must start with JET-');
  }
  const b64 = trimmed.slice(4).replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const decoded = JSON.parse(decodeURIComponent(escape(atob(padded))));
  if (!decoded || typeof decoded !== 'object') {
    throw new Error('Invalid save code data');
  }
  return mergeSaves(currentLocal, decoded);
}

init();

window.JetCloud = {
  getStatus,
  subscribe(fn) {
    listeners.add(fn);
    fn(getStatus());
    return () => listeners.delete(fn);
  },
  signInGoogle,
  signOutGoogle,
  pullAndMerge,
  schedulePush,
  submitScore,
  fetchLeaderboard,
  fetchMyWeeklyRank,
  sanitizeCallsign,
  exportSaveCode,
  importSaveCode,
  mergeSaves,
};
