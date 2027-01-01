/**
 * Cloud Save & Smart-Merge Sync for JET 3D using Firebase Auth (Google Sign-In)
 * and named Firestore Enterprise database `jet3d-db`.
 * Also exposes offline Export/Import Save Code helpers for seamless APK transfer.
 */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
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
  'sparrow', 'kestrel', 'viper', 'tempest', 'glacier', 'solaris', 'phoenix',
]);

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

function getStatus() {
  return {
    available: Boolean(auth && db && !initError),
    isAndroidWebView: Boolean(window.JetOTA),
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

function handleFirestoreError(error, operationType, path) {
  const u = auth?.currentUser;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: u?.uid || null,
      email: u?.email || null,
      emailVerified: u?.emailVerified ?? null,
      isAnonymous: u?.isAnonymous ?? null,
      tenantId: u?.tenantId || null,
      providerInfo: (u?.providerData || []).map((p) => ({
        providerId: p.providerId || null,
        email: p.email || null,
      })),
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
  const up = raw.upgrades || {};
  const clampNum = (v, min, max, fallback = 0) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n)));
  };
  const sensRaw = Number(raw.controlSensitivity);
  const sens = Number.isFinite(sensRaw) ? Math.min(1.8, Math.max(0.5, Number(sensRaw.toFixed(1)))) : 1.0;

  return {
    uid,
    credits: clampNum(raw.credits, 0, 100000000, 0),
    level: clampNum(raw.level, 1, 10000, 1),
    xp: clampNum(raw.xp, 0, 100000000, 0),
    bestDistance: clampNum(raw.bestDistance, 0, 100000000, 0),
    bestScore: clampNum(raw.bestScore, 0, 1000000000, 0),
    totalCheckpoints: clampNum(raw.totalCheckpoints, 0, 1000000, 0),
    totalFlights: clampNum(raw.totalFlights, 0, 1000000, 0),
    unlockedJets: jets.slice(0, 20),
    equippedJet: equipped,
    upgrades: {
      engine: clampNum(up.engine, 0, 1000, 0),
      magnet: clampNum(up.magnet, 0, 1000, 0),
      xpSensor: clampNum(up.xpSensor, 0, 1000, 0),
      bounty: clampNum(up.bounty, 0, 1000, 0),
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

  const lu = local.upgrades || {};
  const ru = remote.upgrades || {};
  const mergedUpgrades = {
    engine: Math.max(Number(lu.engine) || 0, Number(ru.engine) || 0),
    magnet: Math.max(Number(lu.magnet) || 0, Number(ru.magnet) || 0),
    xpSensor: Math.max(Number(lu.xpSensor) || 0, Number(ru.xpSensor) || 0),
    bounty: Math.max(Number(lu.bounty) || 0, Number(ru.bounty) || 0),
  };

  return {
    ...local,
    credits: Math.max(Number(local.credits) || 0, Number(remote.credits) || 0),
    level: takeRemoteLevel ? remoteLvl : localLvl,
    xp: takeRemoteLevel ? remoteXp : localXp,
    bestDistance: Math.max(Number(local.bestDistance) || 0, Number(remote.bestDistance) || 0),
    bestScore: Math.max(Number(local.bestScore) || 0, Number(remote.bestScore) || 0),
    totalCheckpoints: Math.max(Number(local.totalCheckpoints) || 0, Number(remote.totalCheckpoints) || 0),
    totalFlights: Math.max(Number(local.totalFlights) || 0, Number(remote.totalFlights) || 0),
    unlockedJets: mergedJets,
    equippedJet: mergedJets.includes(local.equippedJet) ? local.equippedJet : (remote.equippedJet || 'sparrow'),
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

async function signInGoogle() {
  if (!auth) throw new Error('Cloud sync unavailable offline.');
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
        handleFirestoreError(err, 'write', path);
      }
      // Silently tolerate temporary offline failures
    }
  }, delayMs);
}

/**
 * Compact base64url save code export/import for offline browser <-> APK transfer.
 */
function exportSaveCode(data) {
  const clean = {
    v: 1,
    credits: Math.round(data.credits || 0),
    level: Math.round(data.level || 1),
    xp: Math.round(data.xp || 0),
    bestDistance: Math.round(data.bestDistance || 0),
    bestScore: Math.round(data.bestScore || 0),
    totalCheckpoints: Math.round(data.totalCheckpoints || 0),
    totalFlights: Math.round(data.totalFlights || 0),
    unlockedJets: Array.isArray(data.unlockedJets) ? data.unlockedJets : ['sparrow'],
    equippedJet: data.equippedJet || 'sparrow',
    upgrades: data.upgrades || { engine: 0, magnet: 0, xpSensor: 0, bounty: 0 },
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
  exportSaveCode,
  importSaveCode,
  mergeSaves,
};
