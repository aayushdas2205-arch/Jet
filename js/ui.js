/**
 * UI controller connecting JetGame, SaveManager, Hangar previews,
 * endless upgrades, missions, checkpoint reward cards, and overlays.
 */
(function () {
  const {
    JETS,
    UPGRADES,
    SaveManager,
    getRankTitle,
    xpForLevel,
    getUpgradeCost,
    drawJet,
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
    hudHearts: $('hudHearts'),
    hudCredits: $('hudCredits'),
    hudLevel: $('hudLevel'),
    hudBoostFill: $('hudBoostFill'),
    activeBuffs: $('activeBuffs'),
    btnBoostTouch: $('btnBoostTouch'),
    btnSoundHud: $('btnSoundHud'),
    btnSoundMenu: $('btnSoundMenu'),
    btnPause: $('btnPause'),
    toastStack: $('toastStack'),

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
    upgradeGrid: $('upgradeGrid'),
    missionList: $('missionList'),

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

  function updateHud(snap) {
    els.hudDistance.textContent = `${formatNum(snap.distance)} m`;
    els.hudScore.textContent = formatNum(snap.score);
    els.hudBiomeName.textContent = snap.biomeName;
    els.hudNextCp.textContent = `CP ${snap.nextCpNum} · ${formatNum(snap.nextCpDist)}m`;
    els.hudCpFill.style.width = `${(snap.cpProgress * 100).toFixed(1)}%`;
    els.hudCredits.textContent = formatNum(snap.credits);
    els.hudLevel.textContent = snap.level;
    els.hudBoostFill.style.width = `${snap.boost.toFixed(0)}%`;

    if (snap.combo > 1 || snap.multiplier > 1) {
      els.hudComboPill.classList.remove('hidden');
      const total = (snap.multiplier * (snap.combo > 1 ? 1 + Math.min(1.5, snap.combo * 0.08) : 1)).toFixed(1);
      els.hudCombo.textContent = `x${total}`;
    } else {
      els.hudComboPill.classList.add('hidden');
    }

    // Hull & shield pips
    let pips = '';
    for (let i = 0; i < snap.maxHull; i++) {
      pips += `<span class="pip ${i < snap.hull ? 'hull' : ''}"></span>`;
    }
    for (let s = 0; s < snap.shields; s++) {
      pips += '<span class="pip shield"></span>';
    }
    els.hudHearts.innerHTML = pips;

    // Active buffs
    let buffs = '';
    if (snap.boostActive) buffs += '<span class="buff-tag" style="color:#fbbf24">BOOST</span>';
    if (snap.magnetTimer > 0) buffs += `<span class="buff-tag" style="color:#34d399">MAG ${Math.ceil(snap.magnetTimer)}s</span>`;
    els.activeBuffs.innerHTML = buffs;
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
  const previewCanvases = [];

  function openHangar(initialTab = 'jets') {
    window.soundEngine.click();
    els.hangarOverlay.classList.remove('hidden');
    switchTab(initialTab);
    renderHangar();
    startPreviewLoop();
  }

  function closeHangar() {
    window.soundEngine.click();
    els.hangarOverlay.classList.add('hidden');
    if (previewRaf) {
      cancelAnimationFrame(previewRaf);
      previewRaf = null;
    }
    refreshMenu();
  }

  function switchTab(tab) {
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      const active = btn.dataset.tab === tab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    $('tabJets').classList.toggle('active', tab === 'jets');
    $('tabUpgrades').classList.toggle('active', tab === 'upgrades');
    $('tabMissions').classList.toggle('active', tab === 'missions');
  }

  function renderHangar() {
    els.hangarCredits.textContent = formatNum(save.data.credits);
    renderJetGrid();
    renderUpgradeGrid();
    renderMissionList();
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
      canvas.width = 280;
      canvas.height = 96;
      previewCanvases.push({ canvas, jet });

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
          window.soundEngine.click();
          showToast(`${jet.name} equipped`, 'cyan');
        } else if (canBuy) {
          save.data.credits -= jet.cost;
          save.data.unlockedJets.push(jet.id);
          save.data.equippedJet = jet.id;
          save.save();
          window.soundEngine.unlockJet();
          showToast(`Unlocked ${jet.name}!`, 'gold');
        }
        renderHangar();
        refreshMenu();
      });

      card.appendChild(canvas);
      card.appendChild(body);
      card.appendChild(actionBtn);
      els.jetGrid.appendChild(card);
    });
  }

  function startPreviewLoop() {
    if (previewRaf) cancelAnimationFrame(previewRaf);
    const draw = (now) => {
      const t = now / 1000;
      for (const item of previewCanvases) {
        const ctx = item.canvas.getContext('2d');
        ctx.clearRect(0, 0, item.canvas.width, item.canvas.height);
        ctx.save();
        ctx.translate(item.canvas.width / 2 + 6, item.canvas.height / 2 + Math.sin(t * 2.2) * 4);
        ctx.rotate(Math.cos(t * 2.2) * 0.04);
        drawJet(ctx, item.jet, t, 1.48, { boosting: false, shielded: item.jet.perks.startShield > 0 });
        ctx.restore();
      }
      if (!els.hangarOverlay.classList.contains('hidden')) {
        previewRaf = requestAnimationFrame(draw);
      }
    };
    previewRaf = requestAnimationFrame(draw);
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
        window.soundEngine.powerup();
        showToast(`${u.name} → LV ${lvl + 1}`, 'emerald');
        renderHangar();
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

  // ==================== Button bindings ====================

  els.btnPlay.addEventListener('click', () => game.startRun());
  els.btnHangar.addEventListener('click', () => openHangar('jets'));
  els.btnMissionsOpen.addEventListener('click', () => openHangar('missions'));
  els.btnHangarClose.addEventListener('click', closeHangar);
  els.btnSoundHud.addEventListener('click', toggleMute);
  els.btnSoundMenu.addEventListener('click', toggleMute);
  els.btnPause.addEventListener('click', () => game.togglePause());
  els.btnBoostTouch.addEventListener('click', () => game.triggerBoost());
  els.btnResume.addEventListener('click', () => game.togglePause());
  els.btnRestartPause.addEventListener('click', () => game.startRun());
  els.btnQuitMenu.addEventListener('click', () => game.returnToMenu());
  els.btnRetry.addEventListener('click', () => game.startRun());
  els.btnGoHangar.addEventListener('click', () => {
    game.returnToMenu();
    openHangar('jets');
  });
  els.btnGoMenu.addEventListener('click', () => game.returnToMenu());

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      window.soundEngine.click();
      switchTab(btn.dataset.tab);
    });
  });

  // Initial menu paint
  refreshMenu();
})();
