/**
 * UI controller connecting JetGame, SaveManager, Hangar previews,
 * endless upgrades, missions, checkpoint reward cards, and overlays.
 */
(function () {
  const {
    JETS,
    PERKS,
    UPGRADES,
    WEEKLY_REWARD_TIERS,
    SaveManager,
    getRankTitle,
    xpForLevel,
    getUpgradeCost,
    getWeeklyRewardForRank,
    getWeekKey,
    getPrevWeekKey,
    getNextWeeklyResetMs,
  } = window.JET_DATA;

  const save = new SaveManager();
  window.soundEngine.setEnabled(save.data.soundEnabled);

  const $ = (id) => document.getElementById(id);

  const els = {
    canvas: $('gameCanvas'),
    hud: $('hud'),
    flightBar: $('flightBar'),
    hudDistance: $('hudDistance'),
    hudScore: $('hudScore'),
    hudComboPill: $('hudComboPill'),
    hudCombo: $('hudCombo'),
    hudBiomeName: $('hudBiomeName'),
    hudNextCp: $('hudNextCp'),
    hudCpFill: $('hudCpFill'),
    hudWindPill: $('hudWindPill'),
    hudWindText: $('hudWindText'),
    hudHearts: $('hudHearts'),
    hudCredits: $('hudCredits'),
    hudLevel: $('hudLevel'),
    hudBoostFill: $('hudBoostFill'),
    activeBuffs: $('activeBuffs'),
    btnFireTouch: $('btnFireTouch'),
    hudAmmoPips: $('hudAmmoPips'),
    fireReloadFill: $('fireReloadFill'),
    fireBtnLabel: $('fireBtnLabel'),
    btnBoostTouch: $('btnBoostTouch'),
    btnCalibrateHud: $('btnCalibrateHud'),
    tiltIndicator: $('tiltIndicator'),
    tiltDot: $('tiltDot'),
    btnSoundHud: $('btnSoundHud'),
    btnSoundMenu: $('btnSoundMenu'),
    btnRanksMenu: $('btnRanksMenu'),
    btnAccountMenu: $('btnAccountMenu'),
    btnPause: $('btnPause'),
    toastStack: $('toastStack'),

    btnModeTouchMenu: $('btnModeTouchMenu'),
    btnModeTiltMenu: $('btnModeTiltMenu'),
    sensSliderMenu: $('sensSliderMenu'),
    sensValMenu: $('sensValMenu'),
    btnModeTouchPause: $('btnModeTouchPause'),
    btnModeTiltPause: $('btnModeTiltPause'),
    sensSliderPause: $('sensSliderPause'),
    sensValPause: $('sensValPause'),
    btnCalibratePause: $('btnCalibratePause'),

    titleOverlay: $('titleOverlay'),
    menuLevel: $('menuLevel'),
    menuRank: $('menuRank'),
    menuXpText: $('menuXpText'),
    menuXpFill: $('menuXpFill'),
    menuCredits: $('menuCredits'),
    menuBestDist: $('menuBestDist'),
    menuBestScore: $('menuBestScore'),
    menuTotalCp: $('menuTotalCp'),
    menuMissionSummary: $('menuMissionSummary'),
    btnPlay: $('btnPlay'),
    btnHangar: $('btnHangar'),
    btnSocial: $('btnSocial'),
    btnMissionsOpen: $('btnMissionsOpen'),

    checkpointOverlay: $('checkpointOverlay'),
    cpNumberLabel: $('cpNumberLabel'),
    cpTitle: $('cpTitle'),
    cpBonusSummary: $('cpBonusSummary'),
    cpRewardGrid: $('cpRewardGrid'),

    hangarOverlay: $('hangarOverlay'),
    hangarCredits: $('hangarCredits'),
    btnHangarClose: $('btnHangarClose'),
    jetGrid: $('jetGrid'),
    perkSlotsBadge: $('perkSlotsBadge'),
    perkGrid: $('perkGrid'),
    upgradeGrid: $('upgradeGrid'),
    missionList: $('missionList'),

    socialOverlay: $('socialOverlay'),
    socialCredits: $('socialCredits'),
    btnSocialClose: $('btnSocialClose'),

    btnRankGlobal: $('btnRankGlobal'),
    btnRankWeekly: $('btnRankWeekly'),
    rankResetTimer: $('rankResetTimer'),
    callsignInput: $('callsignInput'),
    btnSaveCallsign: $('btnSaveCallsign'),
    btnRefreshRanks: $('btnRefreshRanks'),
    weeklyRewardsCard: $('weeklyRewardsCard'),
    weeklyWeekLabel: $('weeklyWeekLabel'),
    btnClaimWeekly: $('btnClaimWeekly'),
    rewardTiersRow: $('rewardTiersRow'),
    leaderboardStatus: $('leaderboardStatus'),
    leaderboardList: $('leaderboardList'),

    pauseOverlay: $('pauseOverlay'),
    pauseDist: $('pauseDist'),
    pauseScore: $('pauseScore'),
    pauseBiome: $('pauseBiome'),
    btnResume: $('btnResume'),
    btnRestartPause: $('btnRestartPause'),
    btnQuitMenu: $('btnQuitMenu'),

    gameOverOverlay: $('gameOverOverlay'),
    goBadge: $('goBadge'),
    goDist: $('goDist'),
    goScore: $('goScore'),
    goCheckpoints: $('goCheckpoints'),
    goNearMiss: $('goNearMiss'),
    goCredits: $('goCredits'),
    goXp: $('goXp'),
    goRank: $('goRank'),
    goXpProgress: $('goXpProgress'),
    goXpFill: $('goXpFill'),
    btnRetry: $('btnRetry'),
    btnGoHangar: $('btnGoHangar'),
    btnGoMenu: $('btnGoMenu'),
  };

  function showToast(text, tone = '') {
    const el = document.createElement('div');
    el.className = `toast ${tone}`.trim();
    el.textContent = text;
    els.toastStack.appendChild(el);
    setTimeout(() => el.remove(), 2750);
  }

  function syncMuteIcons() {
    const muted = !save.data.soundEnabled;
    els.btnSoundHud.classList.toggle('muted-audio', muted);
    els.btnSoundMenu.classList.toggle('muted-audio', muted);
  }

  function toggleMute() {
    save.data.soundEnabled = !save.data.soundEnabled;
    window.soundEngine.setEnabled(save.data.soundEnabled);
    save.save();
    syncMuteIcons();
    showToast(save.data.soundEnabled ? 'Sound On' : 'Sound Off');
  }

  function formatNum(n) {
    return Math.round(n).toLocaleString();
  }

  function refreshMenu() {
    const d = save.data;
    const needed = xpForLevel(d.level);
    els.menuLevel.textContent = d.level;
    els.menuRank.textContent = getRankTitle(d.level);
    els.menuXpText.textContent = `${formatNum(d.xp)} / ${formatNum(needed)} XP`;
    els.menuXpFill.style.width = `${Math.min(100, (d.xp / needed) * 100)}%`;
    els.menuCredits.textContent = formatNum(d.credits);
    els.menuBestDist.textContent = `${formatNum(d.bestDistance)} m`;
    els.menuBestScore.textContent = formatNum(d.bestScore);
    els.menuTotalCp.textContent = formatNum(d.totalCheckpoints);

    const closest = d.missions.reduce((best, m) =>
      m.progress / m.target > best.progress / best.target ? m : best
    );
    els.menuMissionSummary.textContent = `${closest.label} (${Math.floor(closest.progress)}/${closest.target})`;
    syncMuteIcons();
  }

  const lastHud = {};
  function setText(key, el, val) {
    if (lastHud[key] !== val) {
      lastHud[key] = val;
      el.textContent = val;
    }
  }

  function updateHud(snap) {
    setText('dist', els.hudDistance, `${formatNum(snap.distance)} m`);
    setText('score', els.hudScore, formatNum(snap.score));
    setText('biome', els.hudBiomeName, snap.biomeName);
    setText('nextCp', els.hudNextCp, `CP ${snap.nextCpNum} · ${formatNum(snap.nextCpDist)}m`);
    setText('credits', els.hudCredits, formatNum(snap.credits));
    setText('level', els.hudLevel, String(snap.level));

    const cpPct = `${(snap.cpProgress * 100).toFixed(1)}%`;
    if (lastHud.cpPct !== cpPct) {
      lastHud.cpPct = cpPct;
      els.hudCpFill.style.width = cpPct;
    }
    const boostPct = `${snap.boost.toFixed(0)}%`;
    if (lastHud.boostPct !== boostPct) {
      lastHud.boostPct = boostPct;
      els.hudBoostFill.style.width = boostPct;
    }

    const showCombo = snap.combo > 1 || snap.multiplier > 1;
    if (lastHud.showCombo !== showCombo) {
      lastHud.showCombo = showCombo;
      els.hudComboPill.classList.toggle('hidden', !showCombo);
    }
    if (showCombo) {
      const total = (snap.multiplier * (snap.combo > 1 ? 1 + Math.min(1.5, snap.combo * 0.08) : 1)).toFixed(1);
      setText('combo', els.hudCombo, `x${total}`);
    }

    const pipKey = `${snap.maxHull}_${snap.hull}_${snap.shields}`;
    if (lastHud.pipKey !== pipKey) {
      lastHud.pipKey = pipKey;
      let pips = '';
      for (let i = 0; i < snap.maxHull; i++) {
        pips += `<span class="pip ${i < snap.hull ? 'hull' : ''}"></span>`;
      }
      for (let s = 0; s < snap.shields; s++) {
        pips += '<span class="pip shield"></span>';
      }
      els.hudHearts.innerHTML = pips;
    }

    const magSec = Math.ceil(snap.magnetTimer);
    const buffKey = `${snap.boostActive ? 1 : 0}_${magSec}`;
    if (lastHud.buffKey !== buffKey) {
      lastHud.buffKey = buffKey;
      let buffs = '';
      if (snap.boostActive) buffs += '<span class="buff-tag" style="color:#fbbf24">BOOST</span>';
      if (magSec > 0) buffs += `<span class="buff-tag" style="color:#34d399">MAG ${magSec}s</span>`;
      els.activeBuffs.innerHTML = buffs;
    }

    const isTilt = snap.controlMode === 'tilt';
    if (lastHud.isTilt !== isTilt) {
      lastHud.isTilt = isTilt;
      els.tiltIndicator.classList.toggle('hidden', !isTilt);
      els.btnCalibrateHud.classList.toggle('hidden', !isTilt);
    }
    if (isTilt) {
      const tx = ((snap.tiltX || 0) * 12).toFixed(1);
      const ty = (-(snap.tiltY || 0) * 12).toFixed(1);
      const tKey = `${tx}_${ty}`;
      if (lastHud.tiltPos !== tKey) {
        lastHud.tiltPos = tKey;
        els.tiltDot.style.transform = `translate(${tx}px, ${ty}px)`;
      }
    }

    const ammoKey = `${snap.ammoMax}_${snap.ammo}_${snap.reloading ? 1 : 0}`;
    if (lastHud.ammoKey !== ammoKey) {
      lastHud.ammoKey = ammoKey;
      let aPips = '';
      for (let i = 0; i < snap.ammoMax; i++) {
        aPips += `<span class="ammo-pip ${i < snap.ammo ? 'ready' : ''}"></span>`;
      }
      els.hudAmmoPips.innerHTML = aPips;
      els.btnFireTouch.classList.toggle('reloading', Boolean(snap.reloading));
      els.fireBtnLabel.textContent = snap.reloading ? 'RELOAD' : 'FIRE';
    }
    const rPct = snap.reloading ? `${Math.round(snap.reloadProgress * 100)}%` : '0%';
    if (lastHud.rPct !== rPct) {
      lastHud.rPct = rPct;
      els.fireReloadFill.style.width = rPct;
    }

    const absWind = Math.abs(snap.windX || 0);
    const showWind = absWind > 0.4;
    if (lastHud.showWind !== showWind) {
      lastHud.showWind = showWind;
      els.hudWindPill.classList.toggle('hidden', !showWind);
    }
    if (showWind) {
      const dirText = snap.windX > 0 ? `GUST ${absWind.toFixed(1)} →` : `← GUST ${absWind.toFixed(1)}`;
      setText('windText', els.hudWindText, dirText);
    }
  }

  const game = new window.JetGame(els.canvas, save, {
    onStateChange(state) {
      els.titleOverlay.classList.toggle('hidden', state !== 'menu');
      els.hud.classList.toggle('hidden', state === 'menu');
      els.flightBar.classList.toggle('hidden', state !== 'playing');
      els.pauseOverlay.classList.toggle('hidden', state !== 'paused');
      els.checkpointOverlay.classList.toggle('hidden', state !== 'checkpoint');
      els.gameOverOverlay.classList.toggle('hidden', state !== 'gameover');

      if (state === 'menu') {
        refreshMenu();
      } else if (state === 'paused') {
        const snap = game.getHudSnapshot();
        els.pauseDist.textContent = `${formatNum(snap.distance)} m`;
        els.pauseScore.textContent = formatNum(snap.score);
        els.pauseBiome.textContent = game.getCurrentBiomeName();
      }
    },
    onHudUpdate: updateHud,
    onToast: showToast,
    onToggleMute: toggleMute,
    onCheckpoint({ number, biomeName, bonusScore, rewards }) {
      els.hud.classList.remove('hidden');
      els.flightBar.classList.add('hidden');
      els.checkpointOverlay.classList.remove('hidden');
      els.cpNumberLabel.textContent = `CHECKPOINT ${number} REACHED`;
      els.cpTitle.textContent = `Entering ${biomeName}`;
      els.cpBonusSummary.textContent = `+${formatNum(bonusScore)} bonus score awarded. Choose one endless reward:`;

      els.cpRewardGrid.innerHTML = '';
      rewards.forEach((r, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'reward-card';
        btn.innerHTML = `
          <span class="reward-key">${idx + 1}</span>
          <span class="reward-tag ${r.tagClass}">${r.tag}</span>
          <span class="reward-name">${r.name}</span>
          <span class="reward-desc">${r.desc}</span>
          <span class="reward-amount">${r.amountText}</span>
        `;
        btn.addEventListener('click', () => game.pickReward(idx));
        els.cpRewardGrid.appendChild(btn);
      });
    },
    onGameOver(summary) {
      els.flightBar.classList.add('hidden');
      els.gameOverOverlay.classList.remove('hidden');
      els.goBadge.textContent = summary.isNewBest ? 'NEW PERSONAL BEST' : 'FLIGHT ENDED';
      els.goDist.textContent = `${formatNum(summary.distance)} m`;
      els.goScore.textContent = formatNum(summary.score);
      els.goCheckpoints.textContent = formatNum(summary.checkpoints);
      els.goNearMiss.textContent = formatNum(summary.nearMisses);
      els.goCredits.textContent = `+${formatNum(summary.creditsEarned)}`;
      els.goXp.textContent = `+${formatNum(summary.xpEarned)} XP`;

      const d = save.data;
      const needed = xpForLevel(d.level);
      els.goRank.textContent = `LV ${d.level} · ${getRankTitle(d.level)}`;
      els.goXpProgress.textContent = `${formatNum(d.xp)} / ${formatNum(needed)} XP`;
      els.goXpFill.style.width = `${Math.min(100, (d.xp / needed) * 100)}%`;
      refreshMenu();
    },
  });

  // ==================== Hangar & Previews ====================

  let previewRaf = null;
  let previewObserver = null;
  let previewScrollPauseUntil = 0;
  let previewScrollBound = false;
  const previewCanvases = [];
  let previewRenderer = null;
  let previewScene = null;
  let previewCamera = null;
  const previewMeshes = new Map();

  function ensurePreviewRenderer() {
    if (previewRenderer) return;
    const w = 224;
    const h = 88;
    try {
      previewRenderer = new THREE.WebGLRenderer({ alpha: true, antialias: false, stencil: false });
    } catch {
      return;
    }
    previewRenderer.domElement.addEventListener('webglcontextlost', (e) => e.preventDefault());
    previewRenderer.setSize(w, h, false);
    previewRenderer.setPixelRatio(1);
    previewRenderer.outputColorSpace = THREE.SRGBColorSpace;

    previewScene = new THREE.Scene();
    previewScene.add(new THREE.HemisphereLight(0xe0f2fe, 0x0f172a, 1.35));
    const key = new THREE.DirectionalLight(0xfff7ed, 1.55);
    key.position.set(8, 12, 10);
    previewScene.add(key);
    const rim = new THREE.DirectionalLight(0x38bdf8, 0.85);
    rim.position.set(-8, 4, -8);
    previewScene.add(rim);

    previewCamera = new THREE.PerspectiveCamera(42, w / h, 0.1, 40);
    previewCamera.position.set(0, 2.35, 6.2);
    previewCamera.lookAt(0, 0, 0);
  }

  function stopPreviewLoop() {
    if (previewRaf) {
      cancelAnimationFrame(previewRaf);
      previewRaf = null;
    }
    if (previewObserver) {
      previewObserver.disconnect();
      previewObserver = null;
    }
  }

  function openHangar(initialTab = 'jets') {
    window.soundEngine.click();
    if (!els.socialOverlay.classList.contains('hidden')) {
      els.socialOverlay.classList.add('hidden');
      if (resetTimerId) {
        clearInterval(resetTimerId);
        resetTimerId = null;
      }
    }
    game.setSuspended?.(true);
    els.hangarOverlay.classList.remove('hidden');
    renderHangar();
    switchTab(initialTab);
  }

  let activeRankMode = 'global';
  let resetTimerId = null;

  function formatCountdown(ms) {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const d = Math.floor(totalSec / 86400);
    const h = Math.floor((totalSec % 86400) / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    return `${d}d ${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m`;
  }

  function updateResetTimer() {
    if (!els.rankResetTimer) return;
    const msLeft = getNextWeeklyResetMs() - Date.now();
    els.rankResetTimer.textContent = `Resets in ${formatCountdown(msLeft)}`;
  }

  function closeHangar() {
    window.soundEngine.click();
    els.hangarOverlay.classList.add('hidden');
    stopPreviewLoop();
    game.invalidateStats?.();
    game.refreshJetModel?.();
    game.setSuspended?.(false);
    refreshMenu();
  }

  function openSocial(initialTab = 'ranks') {
    window.soundEngine.click();
    if (!els.hangarOverlay.classList.contains('hidden')) {
      els.hangarOverlay.classList.add('hidden');
      stopPreviewLoop();
    }
    game.setSuspended?.(true);
    els.socialOverlay.classList.remove('hidden');
    els.socialCredits.textContent = formatNum(save.data.credits);
    switchSocialTab(initialTab);
  }

  function closeSocial() {
    window.soundEngine.click();
    els.socialOverlay.classList.add('hidden');
    if (resetTimerId) {
      clearInterval(resetTimerId);
      resetTimerId = null;
    }
    game.setSuspended?.(false);
    refreshMenu();
  }

  function switchTab(tab) {
    els.hangarOverlay.querySelectorAll('.tab-btn').forEach((btn) => {
      const active = btn.dataset.tab === tab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    $('tabJets').classList.toggle('active', tab === 'jets');
    $('tabPerks').classList.toggle('active', tab === 'perks');
    $('tabUpgrades').classList.toggle('active', tab === 'upgrades');
    $('tabMissions').classList.toggle('active', tab === 'missions');

    if (tab === 'jets' && !els.hangarOverlay.classList.contains('hidden')) {
      startPreviewLoop();
    } else {
      stopPreviewLoop();
    }
  }

  function switchSocialTab(tab) {
    els.socialOverlay.querySelectorAll('.social-tab-btn').forEach((btn) => {
      const active = btn.dataset.socialTab === tab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    $('tabRanks').classList.toggle('active', tab === 'ranks');
    $('tabCloud').classList.toggle('active', tab === 'cloud');

    if (tab === 'ranks') {
      els.callsignInput.value = save.data.callsign || '';
      updateResetTimer();
      if (!resetTimerId) resetTimerId = setInterval(updateResetTimer, 30000);
      renderWeeklyTiers();
      loadLeaderboard(activeRankMode);
    } else if (resetTimerId) {
      clearInterval(resetTimerId);
      resetTimerId = null;
    }
  }

  function syncCreditsHeader() {
    const formatted = formatNum(save.data.credits);
    els.hangarCredits.textContent = formatted;
    if (els.socialCredits) els.socialCredits.textContent = formatted;
  }

  function renderHangar() {
    syncCreditsHeader();
    renderJetGrid();
    renderPerkGrid();
    renderUpgradeGrid();
    renderMissionList();
    if (!els.socialOverlay.classList.contains('hidden') && $('tabRanks').classList.contains('active')) {
      renderWeeklyTiers();
    }
  }

  function renderJetGrid() {
    previewCanvases.length = 0;
    els.jetGrid.innerHTML = '';

    JETS.forEach((jet) => {
      const unlocked = save.data.unlockedJets.includes(jet.id);
      const equipped = save.data.equippedJet === jet.id;
      const meetsLevel = save.data.level >= jet.unlockLevel;
      const canBuy = !unlocked && save.data.credits >= jet.cost && meetsLevel;

      const card = document.createElement('div');
      card.className = `jet-card ${equipped ? 'equipped' : ''}`;

      const canvas = document.createElement('canvas');
      canvas.className = 'jet-preview';
      canvas.width = 224;
      canvas.height = 88;
      previewCanvases.push({ canvas, jet, visible: true, ctx: null });

      let btnClass = 'buy';
      let btnLabel = `Unlock · ${formatNum(jet.cost)} cr`;
      let disabled = false;

      if (equipped) {
        btnClass = 'equipped';
        btnLabel = 'Equipped';
        disabled = true;
      } else if (unlocked) {
        btnClass = 'equip';
        btnLabel = 'Equip Jet';
      } else if (!meetsLevel) {
        btnClass = 'equip';
        btnLabel = `Requires LV ${jet.unlockLevel} · ${formatNum(jet.cost)} cr`;
        disabled = true;
      } else if (!canBuy) {
        disabled = true;
      }

      const body = document.createElement('div');
      body.innerHTML = `
        <div class="jet-title-row">
          <span class="jet-name">${jet.name}</span>
          <span class="jet-tier">${jet.tier}</span>
        </div>
        <div class="jet-perk">${jet.perkText}</div>
        <div class="jet-stats" style="margin-top:8px">
          <div>SPEED<div class="jet-stat-bar"><span style="width:${jet.speed}%"></span></div></div>
          <div>AGILITY<div class="jet-stat-bar"><span style="width:${jet.handling}%"></span></div></div>
          <div>BONUS<div class="jet-stat-bar"><span style="width:${jet.bonusStat}%"></span></div></div>
        </div>
      `;

      const actionBtn = document.createElement('button');
      actionBtn.type = 'button';
      actionBtn.className = `jet-action-btn ${btnClass}`;
      actionBtn.textContent = btnLabel;
      actionBtn.disabled = disabled;
      actionBtn.addEventListener('click', () => {
        if (unlocked) {
          save.data.equippedJet = jet.id;
          save.save();
          game.invalidateStats?.();
          game.refreshJetModel?.();
          window.soundEngine.click();
          showToast(`${jet.name} equipped`, 'cyan');
        } else if (canBuy) {
          save.data.credits -= jet.cost;
          save.data.unlockedJets.push(jet.id);
          save.data.equippedJet = jet.id;
          save.save();
          game.invalidateStats?.();
          game.refreshJetModel?.();
          window.soundEngine.unlockJet();
          showToast(`Unlocked ${jet.name}!`, 'gold');
        }
        syncCreditsHeader();
        renderJetGrid();
        startPreviewLoop();
        refreshMenu();
      });

      card.appendChild(canvas);
      card.appendChild(body);
      card.appendChild(actionBtn);
      els.jetGrid.appendChild(card);
    });
  }

  let lastPreviewDraw = 0;

  function ensurePreviewMesh(jet) {
    let obj = previewMeshes.get(jet.id);
    if (!obj) {
      obj = window.JET_3D.createJetMesh(jet, { shielded: jet.perks.startShield > 0 });
      obj.group.visible = false;
      previewScene.add(obj.group);
      previewMeshes.set(jet.id, obj);
    }
    return obj;
  }

  function startPreviewLoop() {
    stopPreviewLoop();
    ensurePreviewRenderer();
    if (!previewRenderer) return;

    const modalEl = els.hangarOverlay.querySelector('.modal-card');
    if (modalEl && !previewScrollBound) {
      previewScrollBound = true;
      modalEl.addEventListener('scroll', () => {
        previewScrollPauseUntil = performance.now() + 120;
      }, { passive: true });
    }

    // Track visible cards with IntersectionObserver (zero per-frame layout thrash!)
    if (typeof IntersectionObserver !== 'undefined' && modalEl) {
      const byCanvas = new Map();
      previewCanvases.forEach((item) => {
        item.visible = false;
        if (!item.ctx) item.ctx = item.canvas.getContext('2d');
        byCanvas.set(item.canvas, item);
      });
      previewObserver = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          const item = byCanvas.get(entry.target);
          if (item) item.visible = entry.isIntersecting;
        }
      }, { root: modalEl, rootMargin: '60px 0px' });
      for (const item of previewCanvases) {
        previewObserver.observe(item.canvas);
      }
    } else {
      previewCanvases.forEach((item) => {
        item.visible = true;
        if (!item.ctx) item.ctx = item.canvas.getContext('2d');
      });
    }

    // Paint an immediate crisp frame on open so cards never start blank.
    lastPreviewDraw = 0;
    const draw = (now) => {
      if (els.hangarOverlay.classList.contains('hidden')) return;
      previewRaf = requestAnimationFrame(draw);
      if (document.hidden || !previewRenderer || previewRenderer.getContext().isContextLost()) return;
      if (!$('tabJets').classList.contains('active')) return;
      if (now < previewScrollPauseUntil) return;
      if (now - lastPreviewDraw < 50) return; // ~20 FPS smooth preview loop
      lastPreviewDraw = now;

      const t = now / 1000;
      let builtThisFrame = 0;
      for (let i = 0; i < previewCanvases.length; i++) {
        const item = previewCanvases[i];
        if (!item.visible || !item.ctx) continue;
        // Lazily compile at most 2 new 3D jet geometries per frame to prevent open spikes
        if (!previewMeshes.has(item.jet.id)) {
          if (builtThisFrame >= 2) continue;
          builtThisFrame += 1;
        }
        const obj = ensurePreviewMesh(item.jet);
        obj.group.visible = true;
        obj.group.position.set(0, Math.sin(t * 2 + i) * 0.14, 0);
        obj.group.rotation.order = 'YXZ';
        obj.group.rotation.set(0.14, t * 0.68 + i * 0.9, Math.sin(t * 1.3 + i) * 0.08);
        obj.update(t, false, item.jet.perks.startShield > 0);
        previewRenderer.clear();
        previewRenderer.render(previewScene, previewCamera);
        obj.group.visible = false;

        item.ctx.clearRect(0, 0, item.canvas.width, item.canvas.height);
        item.ctx.drawImage(previewRenderer.domElement, 0, 0, item.canvas.width, item.canvas.height);
        item.drawnOnce = true;
      }
    };
    previewRaf = requestAnimationFrame(draw);
  }

  function renderPerkGrid() {
    if (!els.perkGrid) return;
    els.perkGrid.innerHTML = '';
    const unlocked = Array.isArray(save.data.unlockedPerks) ? save.data.unlockedPerks : [];
    const equipped = Array.isArray(save.data.equippedPerks) ? save.data.equippedPerks : [];
    els.perkSlotsBadge.textContent = `Equipped ${equipped.length} / 3`;

    PERKS.forEach((p) => {
      const isUnlocked = unlocked.includes(p.id);
      const isEquipped = equipped.includes(p.id);
      const meetsLevel = save.data.level >= p.unlockLevel;
      const canBuy = !isUnlocked && meetsLevel && save.data.credits >= p.cost;

      const card = document.createElement('div');
      card.className = `perk-card ${isEquipped ? 'equipped' : ''}`;
      card.innerHTML = `
        <div class="perk-head">
          <span class="perk-name">${p.name}</span>
          <span class="reward-tag ${p.tagClass}">${p.tag}</span>
        </div>
        <div class="perk-desc">${p.desc}</div>
      `;

      const btn = document.createElement('button');
      btn.type = 'button';
      if (isEquipped) {
        btn.className = 'jet-action-btn equipped';
        btn.textContent = 'Equipped · Tap to Unequip';
      } else if (isUnlocked) {
        btn.className = 'jet-action-btn equip';
        btn.textContent = equipped.length >= 3 ? 'Slots Full (3/3)' : 'Equip Perk';
        btn.disabled = equipped.length >= 3;
      } else if (!meetsLevel) {
        btn.className = 'jet-action-btn equip';
        btn.textContent = `Requires LV ${p.unlockLevel} · ${formatNum(p.cost)} cr`;
        btn.disabled = true;
      } else {
        btn.className = 'jet-action-btn buy';
        btn.textContent = `Unlock · ${formatNum(p.cost)} cr`;
        btn.disabled = !canBuy;
      }

      btn.addEventListener('click', () => {
        if (isEquipped) {
          save.data.equippedPerks = equipped.filter((id) => id !== p.id);
          save.save();
          window.soundEngine.click();
          showToast(`${p.name} unequipped`, 'cyan');
        } else if (isUnlocked) {
          if (equipped.length >= 3) return;
          save.data.equippedPerks = [...equipped, p.id];
          save.save();
          window.soundEngine.powerup();
          showToast(`${p.name} equipped!`, 'emerald');
        } else if (canBuy) {
          save.data.credits -= p.cost;
          save.data.unlockedPerks = [...unlocked, p.id];
          if (equipped.length < 3) {
            save.data.equippedPerks = [...equipped, p.id];
          }
          save.save();
          window.soundEngine.unlockJet();
          showToast(`Unlocked ${p.name}!`, 'gold');
        }
        save.save();
        game.invalidateStats?.();
        syncCreditsHeader();
        renderPerkGrid();
        refreshMenu();
      });

      card.appendChild(btn);
      els.perkGrid.appendChild(card);
    });
  }

  function renderWeeklyTiers() {
    if (!els.rewardTiersRow) return;
    els.weeklyWeekLabel.textContent = getWeekKey();
    els.rewardTiersRow.innerHTML = '';
    WEEKLY_REWARD_TIERS.forEach((tier) => {
      const chip = document.createElement('div');
      chip.className = 'tier-chip';
      const title = document.createElement('strong');
      title.textContent = tier.label;
      const rew = document.createElement('span');
      rew.textContent = `+${formatNum(tier.credits)} cr · +${formatNum(tier.xp)} XP`;
      chip.append(title, rew);
      els.rewardTiersRow.appendChild(chip);
    });

    const prevWeek = getPrevWeekKey();
    const claimed = Array.isArray(save.data.claimedWeeks) && save.data.claimedWeeks.includes(prevWeek);
    if (claimed) {
      els.btnClaimWeekly.textContent = `${prevWeek} Claimed`;
      els.btnClaimWeekly.disabled = true;
    } else {
      els.btnClaimWeekly.textContent = `Claim ${prevWeek}`;
      els.btnClaimWeekly.disabled = false;
    }
  }

  function jetNameById(id) {
    return (JETS.find((j) => j.id === id) || JETS[0]).name;
  }

  async function loadLeaderboard(mode = 'global') {
    activeRankMode = mode === 'weekly' ? 'weekly' : 'global';
    els.btnRankGlobal.classList.toggle('active', activeRankMode === 'global');
    els.btnRankWeekly.classList.toggle('active', activeRankMode === 'weekly');
    els.rankResetTimer.classList.toggle('hidden', activeRankMode !== 'weekly');
    els.weeklyRewardsCard.classList.toggle('hidden', activeRankMode !== 'weekly');
    if (activeRankMode === 'weekly') {
      renderWeeklyTiers();
      updateResetTimer();
    }

    els.leaderboardStatus.textContent = 'Loading rankings…';
    els.leaderboardList.innerHTML = '';

    if (!window.JetCloud || typeof window.JetCloud.fetchLeaderboard !== 'function') {
      els.leaderboardStatus.textContent = 'Leaderboards are unavailable offline. Your personal bests still save locally.';
      return;
    }

    try {
      const fetchPromise = window.JetCloud.fetchLeaderboard(activeRankMode, null, 25);
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('timeout')), 8000)
      );
      const res = await Promise.race([fetchPromise, timeoutPromise]);
      const myUid = window.JetCloud.getStatus?.().user?.uid || null;
      if (!res.entries.length) {
        els.leaderboardStatus.textContent = activeRankMode === 'weekly'
          ? `No flights recorded yet for ${res.weekKey}. Sign in under Account Sync and fly to claim #1!`
          : 'No global flights posted yet. Sign in under Account Sync and fly to set the first record!';
        return;
      }
      els.leaderboardStatus.textContent = activeRankMode === 'weekly'
        ? `Top ${res.entries.length} pilots · ${res.weekKey} (resets Monday 00:00 UTC)`
        : `Top ${res.entries.length} all-time pilots`;

      res.entries.forEach((entry, idx) => {
        const rank = idx + 1;
        const row = document.createElement('div');
        row.className = `lb-row ${myUid && entry.uid === myUid ? 'is-me' : ''}`;

        const badge = document.createElement('div');
        badge.className = `lb-rank ${rank <= 3 ? `rank-${rank}` : ''}`;
        badge.textContent = `#${rank}`;

        const main = document.createElement('div');
        main.className = 'lb-main';
        const nameEl = document.createElement('div');
        nameEl.className = 'lb-name';
        nameEl.textContent = entry.pilotName || 'Pilot';
        const metaEl = document.createElement('div');
        metaEl.className = 'lb-meta mono';
        metaEl.textContent = `LV ${entry.level} · ${jetNameById(entry.jetId)} · ${formatNum(entry.bestDistance)}m · CP ${entry.bestCheckpoints}`;
        main.append(nameEl, metaEl);

        const scoreEl = document.createElement('div');
        scoreEl.className = 'lb-score';
        scoreEl.textContent = formatNum(entry.bestScore);

        row.append(badge, main, scoreEl);
        els.leaderboardList.appendChild(row);
      });
    } catch (err) {
      const msg = String(err?.message || '');
      if (msg.includes('permission') || msg.includes('PERMISSION_DENIED')) {
        els.leaderboardStatus.textContent = 'Leaderboard database rules are pending deployment. Reconnect Google Cloud to publish live rankings.';
      } else {
        els.leaderboardStatus.textContent = 'Could not load rankings right now — check your connection.';
      }
    }
  }

  async function claimLastWeekReward() {
    const prevWeek = getPrevWeekKey();
    if (!Array.isArray(save.data.claimedWeeks)) save.data.claimedWeeks = [];
    if (save.data.claimedWeeks.includes(prevWeek)) {
      showToast(`${prevWeek} reward already claimed`, 'cyan');
      return;
    }
    if (!window.JetCloud?.getStatus?.().user) {
      showToast('Sign in under Account Sync to claim weekly rewards', 'gold');
      return;
    }
    els.btnClaimWeekly.disabled = true;
    els.btnClaimWeekly.textContent = 'Checking…';
    try {
      const { rank } = await window.JetCloud.fetchMyWeeklyRank(prevWeek);
      const tier = getWeeklyRewardForRank(rank);
      if (!tier) {
        showToast(`No top-50 placement found for ${prevWeek}`, 'gold');
        renderWeeklyTiers();
        return;
      }
      save.data.credits += tier.credits;
      save.data.claimedWeeks.push(prevWeek);
      const xpRes = save.addXp(tier.xp);
      window.soundEngine.levelUp();
      showToast(
        `${prevWeek} Rank #${rank}! +${formatNum(tier.credits)} cr · +${formatNum(tier.xp)} XP${xpRes.levelsGained ? ` (LV ${xpRes.level})` : ''}`,
        'emerald'
      );
      renderHangar();
      refreshMenu();
    } catch {
      showToast('Could not verify last week rank — try again later', 'gold');
      renderWeeklyTiers();
    }
  }

  function renderUpgradeGrid() {
    els.upgradeGrid.innerHTML = '';
    UPGRADES.forEach((u) => {
      const lvl = save.data.upgrades[u.id] || 0;
      const cost = getUpgradeCost(u, lvl);
      const canAfford = save.data.credits >= cost;

      const card = document.createElement('div');
      card.className = 'upgrade-card';
      card.innerHTML = `
        <div class="upgrade-head">
          <span class="upgrade-name">${u.name}</span>
          <span class="upgrade-lvl">LV ${lvl}</span>
        </div>
        <div class="upgrade-desc">${u.desc}</div>
        <div class="upgrade-bonus">Current: ${u.bonusText(lvl)}</div>
      `;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'jet-action-btn buy';
      btn.textContent = `Upgrade · ${formatNum(cost)} cr`;
      btn.disabled = !canAfford;
      btn.addEventListener('click', () => {
        if (save.data.credits < cost) return;
        save.data.credits -= cost;
        save.data.upgrades[u.id] = lvl + 1;
        save.save();
        game.invalidateStats?.();
        window.soundEngine.powerup();
        showToast(`${u.name} → LV ${lvl + 1}`, 'emerald');
        syncCreditsHeader();
        renderUpgradeGrid();
        refreshMenu();
      });
      card.appendChild(btn);
      els.upgradeGrid.appendChild(card);
    });
  }

  function renderMissionList() {
    els.missionList.innerHTML = '';
    save.data.missions.forEach((m) => {
      const pct = Math.min(100, (m.progress / m.target) * 100);
      const card = document.createElement('div');
      card.className = 'mission-card';
      card.innerHTML = `
        <div class="mission-body">
          <div class="mission-title">${m.label}</div>
          <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
          <div class="mission-meta">
            <span class="mono">Tier ${m.tier}</span>
            <span class="mono">${Math.floor(m.progress)} / ${m.target}</span>
          </div>
        </div>
        <div class="mission-reward">
          <div>+${m.credits} cr</div>
          <div style="color:#4cd4e8">+${m.xp} XP</div>
        </div>
      `;
      els.missionList.appendChild(card);
    });
  }

  function syncControlUI() {
    const mode = save.data.controlMode === 'tilt' ? 'tilt' : 'touch';
    const sens = Number(save.data.controlSensitivity || 1.0).toFixed(1);
    els.btnModeTouchMenu.classList.toggle('active', mode === 'touch');
    els.btnModeTiltMenu.classList.toggle('active', mode === 'tilt');
    els.btnModeTouchPause.classList.toggle('active', mode === 'touch');
    els.btnModeTiltPause.classList.toggle('active', mode === 'tilt');
    els.btnCalibratePause.classList.toggle('hidden', mode !== 'tilt');
    els.btnCalibrateHud.classList.toggle('hidden', mode !== 'tilt');
    els.tiltIndicator.classList.toggle('hidden', mode !== 'tilt');

    els.sensSliderMenu.value = sens;
    els.sensSliderPause.value = sens;
    els.sensValMenu.textContent = `${sens}x`;
    els.sensValPause.textContent = `${sens}x`;
  }

  function applyModeSelection(mode) {
    window.soundEngine.click();
    game.setControlMode(mode);
    syncControlUI();
    showToast(mode === 'tilt' ? 'Tilt / Accelerometer Mode' : 'Finger Drag Mode', 'cyan');
  }

  function applySensitivity(val) {
    const clamped = Math.min(1.8, Math.max(0.5, Number(val) || 1.0));
    save.data.controlSensitivity = clamped;
    save.save();
    syncControlUI();
  }

  // ==================== Button bindings ====================

  els.btnPlay.addEventListener('click', () => game.startRun());
  els.btnHangar.addEventListener('click', () => openHangar('jets'));
  els.btnSocial.addEventListener('click', () => openSocial('ranks'));
  els.btnMissionsOpen.addEventListener('click', () => openHangar('missions'));
  els.btnRanksMenu.addEventListener('click', () => openSocial('ranks'));
  els.btnAccountMenu.addEventListener('click', () => openSocial('cloud'));
  els.btnHangarClose.addEventListener('click', closeHangar);
  els.btnSocialClose.addEventListener('click', closeSocial);
  els.btnSoundHud.addEventListener('click', toggleMute);
  els.btnSoundMenu.addEventListener('click', toggleMute);
  els.btnPause.addEventListener('click', () => game.togglePause());

  els.hangarOverlay.addEventListener('click', (e) => {
    if (e.target === els.hangarOverlay) closeHangar();
  });
  els.socialOverlay.addEventListener('click', (e) => {
    if (e.target === els.socialOverlay) closeSocial();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!els.socialOverlay.classList.contains('hidden')) closeSocial();
    else if (!els.hangarOverlay.classList.contains('hidden')) closeHangar();
  });

  els.btnRankGlobal.addEventListener('click', () => {
    window.soundEngine.click();
    loadLeaderboard('global');
  });
  els.btnRankWeekly.addEventListener('click', () => {
    window.soundEngine.click();
    loadLeaderboard('weekly');
  });
  els.btnRefreshRanks.addEventListener('click', () => {
    window.soundEngine.click();
    loadLeaderboard(activeRankMode);
  });
  els.btnClaimWeekly.addEventListener('click', () => {
    window.soundEngine.click();
    claimLastWeekReward();
  });
  els.btnSaveCallsign.addEventListener('click', async () => {
    window.soundEngine.click();
    const clean = (els.callsignInput.value || '')
      .replace(/[^A-Za-z0-9 _-]/g, '')
      .replace(/^[^A-Za-z0-9]+/, '')
      .trim()
      .slice(0, 18);
    els.callsignInput.value = clean;
    save.data.callsign = clean;
    save.save();
    if (window.JetCloud?.getStatus?.().user) {
      await window.JetCloud.submitScore(save.data, null).catch(() => {});
      loadLeaderboard(activeRankMode);
      showToast(clean ? `Callsign set: ${clean}` : 'Callsign reset to Google name', 'emerald');
    } else {
      showToast(clean ? `Callsign saved locally: ${clean}` : 'Callsign cleared', 'cyan');
    }
  });

  // Zero-delay multi-touch FIRE thumb trigger + tap ammo pips to reload early
  els.btnFireTouch.addEventListener('touchstart', (e) => {
    e.preventDefault();
    e.stopPropagation();
    game.fireCannon();
  }, { passive: false });
  els.btnFireTouch.addEventListener('click', (e) => {
    e.stopPropagation();
    game.fireCannon();
  });
  els.hudAmmoPips.addEventListener('touchstart', (e) => {
    e.preventDefault();
    e.stopPropagation();
    game.startReload();
  }, { passive: false });
  els.hudAmmoPips.addEventListener('click', (e) => {
    e.stopPropagation();
    game.startReload();
  });
  els.hudAmmoPips.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      game.startReload();
    }
  });

  // Zero-delay multi-touch BOOST thumb trigger
  els.btnBoostTouch.addEventListener('touchstart', (e) => {
    e.preventDefault();
    e.stopPropagation();
    game.triggerBoost();
  }, { passive: false });
  els.btnBoostTouch.addEventListener('click', (e) => {
    e.stopPropagation();
    game.triggerBoost();
  });

  els.btnCalibrateHud.addEventListener('click', () => game.calibrateTilt(true));
  els.btnCalibratePause.addEventListener('click', () => game.calibrateTilt(true));

  els.btnModeTouchMenu.addEventListener('click', () => applyModeSelection('touch'));
  els.btnModeTiltMenu.addEventListener('click', () => applyModeSelection('tilt'));
  els.btnModeTouchPause.addEventListener('click', () => applyModeSelection('touch'));
  els.btnModeTiltPause.addEventListener('click', () => applyModeSelection('tilt'));

  els.sensSliderMenu.addEventListener('input', (e) => applySensitivity(e.target.value));
  els.sensSliderPause.addEventListener('input', (e) => applySensitivity(e.target.value));

  els.btnResume.addEventListener('click', () => game.togglePause());
  els.btnRestartPause.addEventListener('click', () => game.startRun());
  els.btnQuitMenu.addEventListener('click', () => game.returnToMenu());
  els.btnRetry.addEventListener('click', () => game.startRun());
  els.btnGoHangar.addEventListener('click', () => {
    game.returnToMenu();
    openHangar('jets');
  });
  els.btnGoMenu.addEventListener('click', () => game.returnToMenu());

  els.hangarOverlay.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      window.soundEngine.click();
      switchTab(btn.dataset.tab);
    });
  });

  els.socialOverlay.querySelectorAll('.social-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      window.soundEngine.click();
      switchSocialTab(btn.dataset.socialTab);
    });
  });

  // ==================== Android In-App OTA Bridge ====================

  const btnOtaCheck = $('btnOtaCheck');
  const otaVersionLabel = $('otaVersionLabel');
  const otaBanner = $('otaBanner');
  const otaBannerText = $('otaBannerText');

  function initOtaBridge() {
    if (!window.JetOTA || typeof window.JetOTA.getVersion !== 'function') return;
    btnOtaCheck.classList.remove('hidden');
    try {
      otaVersionLabel.textContent = `v${window.JetOTA.getVersion()}`;
      const pending = window.JetOTA.getPendingVersion?.();
      if (pending) {
        otaBannerText.textContent = `Update v${pending} ready — Tap to apply`;
        otaBanner.classList.remove('hidden');
      }
    } catch {
      otaVersionLabel.textContent = 'v1.4';
    }

    btnOtaCheck.addEventListener('click', () => {
      window.soundEngine.click();
      showToast('Checking for updates…', 'cyan');
      try {
        window.JetOTA.checkForUpdate();
      } catch {
        showToast('Unable to check updates', 'gold');
      }
    });

    otaBanner.addEventListener('click', () => {
      window.soundEngine.powerup();
      try {
        window.JetOTA.applyUpdate();
      } catch {
        window.location.reload();
      }
    });
  }

  window.onJetOtaEvent = (event) => {
    if (!event || !event.status) return;
    if (event.status === 'updated') {
      otaBannerText.textContent = `Update v${event.version} ready — Tap to apply`;
      otaBanner.classList.remove('hidden');
      showToast(`OTA Update v${event.version} downloaded!`, 'emerald');
    } else if (event.manual) {
      if (event.status === 'up_to_date') {
        showToast(event.message || 'Up to date!', 'emerald');
      } else if (event.status === 'busy') {
        showToast('Already checking for updates…', 'cyan');
      } else {
        showToast(event.message || 'Offline — try again later', 'gold');
      }
    }
  };

  // ==================== Cloud Sync & Save Transfer ====================

  function initCloudUI() {
    const statusText = $('cloudStatusText');
    const noteEl = $('cloudNote');
    const btnSignIn = $('btnCloudSignIn');
    const btnSync = $('btnCloudSync');
    const btnSignOut = $('btnCloudSignOut');
    const browserLink = $('cloudBrowserLink');
    const btnExport = $('btnExportSave');
    const btnImport = $('btnImportSave');
    const codeBox = $('saveCodeBox');

    function setNote(msg) {
      if (!msg) {
        noteEl.classList.add('hidden');
        noteEl.textContent = '';
      } else {
        noteEl.textContent = msg;
        noteEl.classList.remove('hidden');
      }
    }

    function applyMerged(merged, label) {
      const allowedJets = new Set(JETS.map((j) => j.id));
      const allowedPerks = new Set(PERKS.map((p) => p.id));
      const unlockedPerks = Array.isArray(merged.unlockedPerks)
        ? [...new Set(merged.unlockedPerks.filter((id) => allowedPerks.has(id)))]
        : (save.data.unlockedPerks || []);
      const equippedPerks = Array.isArray(merged.equippedPerks)
        ? [...new Set(merged.equippedPerks.filter((id) => unlockedPerks.includes(id)))].slice(0, 3)
        : (save.data.equippedPerks || []);
      save.data = {
        ...save.data,
        ...merged,
        callsign: typeof merged.callsign === 'string' ? merged.callsign.slice(0, 18) : (save.data.callsign || ''),
        upgrades: { cannon: 0, ...save.data.upgrades, ...(merged.upgrades || {}) },
        unlockedJets: Array.isArray(merged.unlockedJets) && merged.unlockedJets.length
          ? [...new Set(['sparrow', ...merged.unlockedJets.filter((id) => allowedJets.has(id))])]
          : save.data.unlockedJets,
        unlockedPerks,
        equippedPerks,
        claimedWeeks: Array.isArray(merged.claimedWeeks)
          ? [...new Set(merged.claimedWeeks.filter((w) => typeof w === 'string' && /^\d{4}-W\d{2}$/.test(w)))].slice(-52)
          : (save.data.claimedWeeks || []),
      };
      save.save();
      game.refreshJetModel?.();
      syncControlUI();
      refreshMenu();
      if (!els.hangarOverlay.classList.contains('hidden')) {
        renderHangar();
      }
      if (!els.socialOverlay.classList.contains('hidden')) {
        els.socialCredits.textContent = formatNum(save.data.credits);
        if ($('tabRanks').classList.contains('active')) {
          renderWeeklyTiers();
        }
      }
      showToast(label, 'emerald');
    }

    // Export / Import Save Code works 100% offline even before Cloud module loads
    btnExport.addEventListener('click', () => {
      window.soundEngine.click();
      const buildCode = () => {
        if (window.JetCloud?.exportSaveCode) return window.JetCloud.exportSaveCode(save.data);
        const clean = {
          v: 2,
          callsign: save.data.callsign || '',
          credits: Math.round(save.data.credits || 0),
          level: Math.round(save.data.level || 1),
          xp: Math.round(save.data.xp || 0),
          bestDistance: Math.round(save.data.bestDistance || 0),
          bestScore: Math.round(save.data.bestScore || 0),
          totalCheckpoints: Math.round(save.data.totalCheckpoints || 0),
          totalFlights: Math.round(save.data.totalFlights || 0),
          unlockedJets: save.data.unlockedJets || ['sparrow'],
          equippedJet: save.data.equippedJet || 'sparrow',
          unlockedPerks: save.data.unlockedPerks || [],
          equippedPerks: save.data.equippedPerks || [],
          claimedWeeks: (save.data.claimedWeeks || []).slice(-52),
          upgrades: save.data.upgrades || { engine: 0, magnet: 0, xpSensor: 0, bounty: 0, cannon: 0 },
          controlMode: save.data.controlMode || 'touch',
          controlSensitivity: save.data.controlSensitivity || 1.0,
        };
        const b64 = btoa(unescape(encodeURIComponent(JSON.stringify(clean))))
          .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
        return `JET-${b64}`;
      };
      const code = buildCode();
      codeBox.value = code;
      codeBox.select();
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(code).then(
          () => showToast('Save code copied!', 'emerald'),
          () => showToast('Save code ready — copy from box', 'cyan')
        );
      } else {
        showToast('Save code ready — copy from box', 'cyan');
      }
    });

    btnImport.addEventListener('click', () => {
      window.soundEngine.click();
      const raw = codeBox.value.trim();
      if (!raw) {
        showToast('Paste a JET-... save code first', 'gold');
        return;
      }
      try {
        let merged;
        if (window.JetCloud?.importSaveCode) {
          merged = window.JetCloud.importSaveCode(raw, save.data);
        } else {
          if (!raw.startsWith('JET-')) throw new Error('Save code must start with JET-');
          const b64 = raw.slice(4).replace(/-/g, '+').replace(/_/g, '/');
          const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
          const decoded = JSON.parse(decodeURIComponent(escape(atob(padded))));
          const jets = [...new Set(['sparrow', ...(save.data.unlockedJets || []), ...(decoded.unlockedJets || [])])];
          const perks = [...new Set([...(save.data.unlockedPerks || []), ...(decoded.unlockedPerks || [])])];
          const eqPerks = (save.data.equippedPerks?.length ? save.data.equippedPerks : (decoded.equippedPerks || []))
            .filter((id) => perks.includes(id)).slice(0, 3);
          const weeks = [...new Set([...(save.data.claimedWeeks || []), ...(decoded.claimedWeeks || [])])].slice(-52);
          merged = {
            ...save.data,
            callsign: save.data.callsign || decoded.callsign || '',
            credits: Math.max(save.data.credits || 0, decoded.credits || 0),
            level: Math.max(save.data.level || 1, decoded.level || 1),
            xp: (decoded.level || 1) > (save.data.level || 1)
              ? (decoded.xp || 0)
              : (decoded.level || 1) === (save.data.level || 1)
                ? Math.max(save.data.xp || 0, decoded.xp || 0)
                : (save.data.xp || 0),
            bestDistance: Math.max(save.data.bestDistance || 0, decoded.bestDistance || 0),
            bestScore: Math.max(save.data.bestScore || 0, decoded.bestScore || 0),
            totalCheckpoints: Math.max(save.data.totalCheckpoints || 0, decoded.totalCheckpoints || 0),
            totalFlights: Math.max(save.data.totalFlights || 0, decoded.totalFlights || 0),
            unlockedJets: jets,
            unlockedPerks: perks,
            equippedPerks: eqPerks,
            claimedWeeks: weeks,
            upgrades: {
              engine: Math.max(save.data.upgrades.engine || 0, decoded.upgrades?.engine || 0),
              magnet: Math.max(save.data.upgrades.magnet || 0, decoded.upgrades?.magnet || 0),
              xpSensor: Math.max(save.data.upgrades.xpSensor || 0, decoded.upgrades?.xpSensor || 0),
              bounty: Math.max(save.data.upgrades.bounty || 0, decoded.upgrades?.bounty || 0),
              cannon: Math.max(save.data.upgrades.cannon || 0, decoded.upgrades?.cannon || 0),
            },
          };
        }
        applyMerged(merged, 'Progress merged!');
      } catch (err) {
        showToast(err?.message || 'Invalid save code', 'gold');
      }
    });

    let syncInFlight = false;

    async function doCloudSync(silent = false) {
      if (!window.JetCloud || syncInFlight) return;
      syncInFlight = true;
      try {
        const res = await window.JetCloud.pullAndMerge(save.data);
        if (res.synced) {
          applyMerged(res.merged, res.hadRemote ? 'Cloud save synced!' : 'Cloud backup created!');
          if (!res.hadRemote) {
            setNote('Signed in, but no cloud backup was found yet for this Google account. Open the web game, sign in under Account Sync with the same Google account, then tap Sync Now on both.');
          } else {
            setNote('');
          }
          if ((res.merged.bestScore || 0) > 0 && typeof window.JetCloud.submitScore === 'function') {
            window.JetCloud.submitScore(res.merged, null).catch(() => {});
          }
          if (!els.socialOverlay.classList.contains('hidden') && $('tabRanks').classList.contains('active')) {
            loadLeaderboard(activeRankMode);
          }
        }
      } catch (err) {
        const detail = String(err?.message || '').slice(0, 140);
        setNote(`Sync error: ${detail || 'check internet connection'}`);
        if (!silent) showToast('Cloud sync failed — see note below', 'gold');
      } finally {
        syncInFlight = false;
      }
    }

    function bindCloud(cloud) {
      window.__onJetCloudReady = () => doCloudSync(true);

      cloud.subscribe((st) => {
        if (els.btnAccountMenu) {
          els.btnAccountMenu.classList.toggle('signed-in', Boolean(st.user));
        }
        if (st.isAndroidWebView && !st.hasNativeAuth && !st.user) {
          btnSignIn.classList.add('hidden');
          browserLink.classList.remove('hidden');
          statusText.textContent = 'Viewing live leaderboards works automatically! To sign in natively and auto-post APK runs without Save Codes, install the v1.2 APK update from GitHub Releases.';
          return;
        }
        if (st.user) {
          btnSignIn.classList.add('hidden');
          browserLink.classList.add('hidden');
          btnSync.classList.remove('hidden');
          btnSignOut.classList.remove('hidden');
          statusText.textContent = `Signed in as ${st.user.email || st.user.displayName}. Progress & leaderboards auto-sync after every flight!`;
        } else {
          btnSync.classList.add('hidden');
          btnSignOut.classList.add('hidden');
          btnSignIn.classList.remove('hidden');
          browserLink.classList.toggle('hidden', !st.isEmbeddedFrame || st.hasNativeAuth);
          statusText.textContent = st.available
            ? (st.hasNativeAuth
                ? 'Sign in with Google directly on your phone to auto-sync progress, post leaderboard runs, and claim weekly rewards!'
                : 'Sign in with Google to back up and smart-merge your progress across browsers & devices.')
            : 'Cloud sync unavailable right now (offline). You can still use Save Code transfer below.';
          if (st.isEmbeddedFrame && !st.hasNativeAuth) {
            setNote('Embedded preview detected — if popup sign-in is blocked, use "Open in Browser to Sign In".');
          }
        }
      });

      btnSignIn.addEventListener('click', async () => {
        window.soundEngine.click();
        setNote('');
        try {
          const user = await cloud.signInGoogle();
          if (user) {
            await doCloudSync(false);
          }
        } catch (err) {
          const code = err?.code || '';
          const msg = err?.message || '';
          if (code === 'auth/native-cancelled') {
            return;
          }
          if (code === 'auth/native-failed') {
            setNote(msg || 'Native Google Sign-In failed. Add the APK SHA-1 & SHA-256 fingerprints in Firebase Console and try again.');
            showToast('Sign-in failed — see note below', 'gold');
            return;
          }
          if (
            code === 'auth/popup-blocked' ||
            code === 'auth/popup-closed-by-user' ||
            code === 'auth/cancelled-popup-request' ||
            code === 'auth/unauthorized-domain'
          ) {
            browserLink.classList.remove('hidden');
            setNote('Sign-in popup could not complete here. Tap "Open in Browser to Sign In" to continue.');
          } else {
            setNote(msg || 'Sign-in failed — try again in browser.');
            showToast('Sign-in failed — try again in browser', 'gold');
          }
        }
      });

      btnSync.addEventListener('click', async () => {
        window.soundEngine.click();
        await doCloudSync(false);
      });

      btnSignOut.addEventListener('click', async () => {
        window.soundEngine.click();
        await cloud.signOutGoogle();
        showToast('Signed out (local save kept)', 'cyan');
      });
    }

    if (window.JetCloud) {
      bindCloud(window.JetCloud);
    } else {
      let tries = 0;
      const timer = setInterval(() => {
        tries += 1;
        if (window.JetCloud) {
          clearInterval(timer);
          bindCloud(window.JetCloud);
        } else if (tries >= 20) {
          clearInterval(timer);
          btnSignIn.disabled = true;
          statusText.textContent = 'Offline mode — use Save Code transfer below to move progress between browser and APK.';
        }
      }, 250);
    }
  }

  // Initial menu paint
  initOtaBridge();
  initCloudUI();
  syncControlUI();
  refreshMenu();
})();
