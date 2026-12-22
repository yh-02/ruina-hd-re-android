// ============================================================================
// Ruina HD Remake — Authentic RM2000 Turn-Based Battle Engine
// ============================================================================
(function () {
  function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

  // Rollback switch for Optimization #3 (wide multi-column skill/item drawer).
  // Set to false to immediately revert to the original compact bottom-right sublist while keeping fixes #1 & #2 intact.
  const USE_WIDE_SUBDRAWER = true;

  class BattleEngine {
    constructor(game) {
      this.game = game;
      this.active = false;
      this.troop = null;
      this.enemies = [];
      this.turn = 1;
      this.selectedEnemyIdx = 0;
      this.canEscape = true;
      this.canLose = false;
      this.resolveBattle = null;
      this.pendingActions = [];
      this.speedMode = 'normal'; // 'normal' (1.0x) | 'fast' (0.55x)
      this.lastLog = '';
      this.onEnemyCardClick = null;
      this.onEnemyCardHover = null;
      this.isInputPhase = false;
      this.useWideSubdrawer = USE_WIDE_SUBDRAWER;
      this._battleToken = 0;
      this._sleepCancels = new Set();
      this._resizeRaf = null;
      this._onBattleResize = null;
    }

    _unbindBattleResize() {
      if (this._onBattleResize) {
        window.removeEventListener('resize', this._onBattleResize);
        this._onBattleResize = null;
      }
      if (this._resizeRaf) {
        cancelAnimationFrame(this._resizeRaf);
        this._resizeRaf = null;
      }
    }

    _bindBattleResize() {
      this._unbindBattleResize();
      this._onBattleResize = () => {
        if (!this.active) return;
        if (this._resizeRaf) cancelAnimationFrame(this._resizeRaf);
        this._resizeRaf = requestAnimationFrame(() => {
          this._resizeRaf = null;
          if (this.active) this.updateEnemyLayout();
        });
      };
      window.addEventListener('resize', this._onBattleResize);
    }

    _sleep(ms, token = this._battleToken) {
      return new Promise((resolve) => {
        if (token !== this._battleToken || ms <= 0) {
          resolve();
          return;
        }
        let done = false;
        const cancel = () => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          this._sleepCancels.delete(cancel);
          resolve();
        };
        const timer = setTimeout(cancel, ms);
        this._sleepCancels.add(cancel);
      });
    }

    abort() {
      this._battleToken = (this._battleToken || 0) + 1;
      this.active = false;
      this.isInputPhase = false;
      this._unbindBattleResize();
      if (this._activePromptCleanup) {
        const fn = this._activePromptCleanup;
        this._activePromptCleanup = null;
        try { fn(); } catch (_) {}
      }
      if (this._sleepCancels && this._sleepCancels.size > 0) {
        const fns = Array.from(this._sleepCancels);
        this._sleepCancels.clear();
        for (const fn of fns) {
          try { fn(); } catch (_) {}
        }
      }
      this.onEnemyCardClick = null;
      this.onEnemyCardHover = null;
      this.setActingHero(null);
      this.setActingEnemy(null);
      const drawer = document.getElementById('battle-subdrawer');
      if (drawer) drawer.classList.add('hidden');
      const targetBar = document.getElementById('battle-target-bar');
      if (targetBar) { targetBar.classList.add('hidden'); targetBar.innerHTML = ''; }
      const enWrap = document.getElementById('battle-enemies');
      if (enWrap) enWrap.classList.remove('picking-target', 'can-target-invisible');
      const ov = document.getElementById('battle-overlay');
      if (ov) ov.classList.add('hidden');
      if (this.game && this.game.inGame && this.game.resumeRenderLoop) {
        this.game.resumeRenderLoop();
      }
      if (this.resolveBattle) {
        const r = this.resolveBattle;
        this.resolveBattle = null;
        r(-1);
      }
    }

    pace(ms) {
      const mult = this.speedMode === 'fast' ? 0.55 : 1.0;
      const bf = (window.RuinaCfg && window.RuinaCfg.battleFactor) ? window.RuinaCfg.battleFactor() : 1;
      return this._sleep(Math.max(120, Math.round(ms * mult * bf)), this._battleToken);
    }

    bindSpeedButton() {
      const btn = document.getElementById('btn-battle-speed');
      if (!btn) return;
      const sync = () => {
        btn.textContent = this.speedMode === 'fast' ? '» 节奏：稍快' : '› 节奏：标准';
      };
      sync();
      btn.onclick = () => {
        this.speedMode = this.speedMode === 'normal' ? 'fast' : 'normal';
        sync();
        window.RuinaAudio.playSE(this.game.getSystemSe('cursor'), 55);
      };
    }

    async start(troopId, backdropName, escapeMode, loseMode) {
      const db = this.game.db;
      const troop = this.game._dbGet('troops', troopId);
      if (!troop || !troop.members || troop.members.length === 0) return 0;

      if (this.game && this.game.flushDiaryBuffer) this.game.flushDiaryBuffer();
      const battleToken = ++this._battleToken;
      this.active = true;
      this.isInputPhase = false;
      this.troop = troop;
      this.turn = 1;
      this.canEscape = escapeMode !== 0;
      this.canLose = loseMode !== 0;

      // Build enemy runtime objects preserving authentic RM2000 troop formation (m.x, m.y)
      const nameCounts = {};
      this.enemies = troop.members.map((m, idx) => {
        const def = this.game._dbGet('enemies', m.enemyId) || db.enemies[0];
        nameCounts[def.name] = (nameCounts[def.name] || 0) + 1;
        return {
          idx,
          def,
          x: (m.x !== undefined && m.x !== null) ? m.x : (80 + (idx % 4) * 55),
          y: (m.y !== undefined && m.y !== null) ? m.y : (110 + Math.floor(idx / 4) * 35),
          displayName: def.name,
          hp: Math.max(1, def.maxHp),
          maxHp: Math.max(1, def.maxHp),
          displayMaxHp: Math.max(1, def.maxHp),
          sp: def.maxSp || 0,
          atk: def.atk || 10,
          defStat: def.def || 10,
          spi: def.spi || 10,
          agi: def.agi || 10,
          alive: true,
          guarding: false,
          charged: false,
          states: [],
          stateTurns: {},
          battleMods: { atk: 0, def: 0, spi: 0, agi: 0 },
          battleAttrShifts: {},
          hidden: !!m.invisible
        };
      });
      this.game.getPartyActors().forEach((a) => {
        a.stateTurns = {};
        a.battleMods = { atk: 0, def: 0, spi: 0, agi: 0 };
        a.battleAttrShifts = {};
      });
      // Add A/B/C suffixes if duplicate enemy names
      const seen = {};
      this.enemies.forEach((e) => {
        if (nameCounts[e.def.name] > 1) {
          seen[e.def.name] = (seen[e.def.name] || 0) + 1;
          e.displayName = e.def.name + String.fromCharCode(64 + seen[e.def.name]);
        }
      });
      this.selectedEnemyIdx = -1;
      const firstVisible = this.enemies.find((e) => e.alive && !e.hidden && !this.isInvisibleEnemy(e));
      if (firstVisible) this.selectedEnemyIdx = firstVisible.idx;

      // Setup backdrop & BGM (auto-select chapter-appropriate HD battle backdrop when RM2K leaves backdropName blank)
      const bgEl = document.getElementById('battle-bg');
      const curMapId = this.game.state ? this.game.state.mapId : 0;
      const bdMap = (this.game.manifest && this.game.manifest.Backdrop) || {};
      let defaultBackdrop = 'default_cave';
      if (curMapId === 24 || curMapId === 25 || curMapId === 33) defaultBackdrop = 'dragons_tower';
      else if (curMapId === 26) defaultBackdrop = bdMap.palace ? 'palace' : 'dragons_tower';
      else if (curMapId === 27 || curMapId === 30) defaultBackdrop = bdMap.fairy_tower ? 'fairy_tower' : 'dragons_tower';
      else if (curMapId === 28) defaultBackdrop = bdMap.great_ruins ? 'great_ruins' : 'dragons_tower';
      else if (curMapId === 29) defaultBackdrop = bdMap.phantom_city ? 'phantom_city' : 'dragons_tower';
      else if (curMapId === 31 || curMapId === 32) defaultBackdrop = bdMap.dwarf_tower ? 'dwarf_tower' : 'dragons_tower';
      else if (curMapId === 34 || curMapId === 35) defaultBackdrop = bdMap.giant_tower ? 'giant_tower' : 'dragons_tower';
      else if (curMapId === 36 || curMapId === 37) defaultBackdrop = bdMap.ancient_tomb ? 'ancient_tomb' : 'palace';
      else if (curMapId === 38) defaultBackdrop = bdMap.agadem ? 'agadem' : 'phantom_city';
      else if (curMapId === 39) defaultBackdrop = bdMap.final_battle_1 ? 'final_battle_1' : 'dark_abyss';
      else if (curMapId === 42) defaultBackdrop = bdMap.great_river_field ? 'great_river_field' : 'default_cave';
      else if (curMapId === 44 || curMapId === 45) defaultBackdrop = bdMap.old_battlefield ? 'old_battlefield' : 'great_river_field';
      else if (curMapId === 46) defaultBackdrop = bdMap.sacred_realm ? 'sacred_realm' : 'dark_abyss';
      else if (curMapId === 47) defaultBackdrop = bdMap.dark_abyss ? 'dark_abyss' : 'default_cave';
      else if (curMapId === 10 || curMapId === 48 || curMapId === 49) defaultBackdrop = '愴摤攚宨丒栭偺峀応';
      else if (curMapId >= 50) {
        const curPano = (this.game.state && this.game.state.currentPanorama) || (this.game.currentMap && this.game.currentMap.parallaxName) || '';
        if (curPano === '攚宨丒儔儞僟儉4梟娾' || curMapId === 57 || curMapId === 58 || curMapId === 59 || curMapId === 65 || curMapId === 66 || curMapId === 72) {
          defaultBackdrop = bdMap.dwarf_tower ? 'dwarf_tower' : 'default_cave';
        } else if (curPano === '攚宨丒儔儞僟儉3怷' || curMapId === 71) {
          defaultBackdrop = bdMap.fairy_tower ? 'fairy_tower' : 'default_cave';
        } else if (curMapId >= 61 && curMapId <= 69) {
          defaultBackdrop = bdMap.great_ruins ? 'great_ruins' : 'palace';
        } else {
          defaultBackdrop = 'default_cave';
        }
      }
      const bgUrl = this.game.resolveAsset('Backdrop', backdropName || defaultBackdrop) || 'assets_hd/backdrop_cave.jpg';
      bgEl.style.backgroundImage = `url('${bgUrl}')`;

      this.pageFiredThisTurn = new Set();
      this.firedOneShotPages = new Set();

      window.RuinaAudio.pushBattleBGM();
      const bMusic = this.game.state.battleMusic || (db.system.battleMusic && db.system.battleMusic.name) || 'battle10';
      if (bMusic === '(OFF)') window.RuinaAudio.stopBGM(250);
      else if (bMusic) window.RuinaAudio.playBGM(bMusic);

      this.game.closeAllModals(true);
      document.getElementById('battle-title').textContent = troop.name || '遭遇魔物';
      document.getElementById('battle-overlay').classList.remove('hidden');
      if (this.game && this.game.pauseRenderLoop) {
        this.game.pauseRenderLoop();
      }
      this.bindSpeedButton();
      this.lastLog = '';
      const prevEl = document.getElementById('battle-log-prev');
      if (prevEl) prevEl.textContent = '';
      this.setLog(`遭遇了 ${troop.name || '魔物'}！`);
      this.render();
      this._bindBattleResize();
      requestAnimationFrame(() => {
        if (this.active) this.updateEnemyLayout();
      });

      return new Promise((resolve) => {
        this.resolveBattle = resolve;
        this.runTurnLoop(battleToken);
      });
    }

    setLog(text) {
      const currEl = document.getElementById('battle-log-curr');
      const prevEl = document.getElementById('battle-log-prev');
      if (currEl && prevEl) {
        if (this.lastLog && this.lastLog !== text) {
          prevEl.textContent = this.lastLog;
        }
        currEl.textContent = text;
        currEl.title = text || '';
        this.lastLog = text;
      } else {
        const el = document.getElementById('battle-log');
        if (el) el.textContent = text;
      }
    }

    setActingHero(actorId) {
      document.querySelectorAll('.battle-hero-card.hero-acting').forEach((el) => el.classList.remove('hero-acting'));
      if (actorId != null) {
        const card = document.getElementById('battle-hero-' + actorId);
        if (card) card.classList.add('hero-acting');
      }
    }

    setActingEnemy(enemyIdx) {
      document.querySelectorAll('.enemy-unit.enemy-acting').forEach((el) => el.classList.remove('enemy-acting'));
      if (enemyIdx != null) {
        const el = document.getElementById('battle-enemy-' + enemyIdx);
        if (el) el.classList.add('enemy-acting');
      }
    }

    getStateMeta(sid) {
      const MAP = {
        2:  { short: '毒', label: '中毒', kind: 'dot', css: 'poison' },
        3:  { short: '炎', label: '灼烧', kind: 'dot', css: 'burn' },
        4:  { short: '血', label: '流血', kind: 'dot', css: 'bleed' },
        5:  { short: '猛', label: '猛毒', kind: 'dot', css: 'poison' },
        7:  { short: '踊', label: '起舞', kind: 'stop', css: 'sleep' },
        8:  { short: '眠', label: '睡眠', kind: 'stop', css: 'sleep', wakeOnHit: true },
        9:  { short: '冲', label: '冲击', kind: 'stop', css: 'stun' },
        10: { short: '怯', label: '胆怯', kind: 'stop', css: 'stun' },
        11: { short: '缚', label: '束缚', kind: 'stop', css: 'stun' },
        13: { short: '吞', label: '被吞噬', kind: 'stop', css: 'stun' },
        17: { short: '惑', label: '混乱', kind: 'confuse', css: 'confuse' },
        18: { short: '从', label: '魅惑', kind: 'confuse', css: 'confuse' },
        19: { short: '调', label: '失调', kind: 'confuse', css: 'confuse' },
        20: { short: '威', label: '畏惧', kind: 'confuse', css: 'confuse' },
        21: { short: '死', label: '绝望', kind: 'confuse', css: 'confuse' },
        23: { short: '默', label: '沉默', kind: 'silence', css: 'silence' },
        24: { short: '怒', label: '狂怒', kind: 'berserk', css: 'burn' },
        26: { short: '攻↓', label: '攻击降低', kind: 'debuff', css: 'debuff' },
        27: { short: '防↓', label: '防御降低', kind: 'debuff', css: 'debuff' },
        28: { short: '魔↓', label: '精神降低', kind: 'debuff', css: 'debuff' },
        29: { short: '速↓', label: '敏捷降低', kind: 'debuff', css: 'debuff' },
        30: { short: '中↓', label: '命中降低', kind: 'debuff', css: 'debuff', reduceHit: true },
        33: { short: '血', label: '流血', kind: 'dot', css: 'bleed' },
        34: { short: '冲', label: '冲击', kind: 'stop', css: 'stun' },
        35: { short: '中↓', label: '命中降低', kind: 'debuff', css: 'debuff', reduceHit: true },
        36: { short: '速↓', label: '敏捷降低', kind: 'debuff', css: 'debuff' },
        39: { short: '封', label: '封印', kind: 'stop', css: 'stun' }
      };
      if (MAP[sid]) return MAP[sid];
      const st = this.game.db.states && this.game._dbGet('states', sid);
      if (!st || !st.name || st.name === '---') return null;
      const short = st.name.includes('：') ? st.name.split('：')[1] : st.name.slice(0, 2);
      const kind = st.restriction === 1 ? 'stop'
        : (st.restriction === 2 ? 'berserk'
          : (st.restriction === 3 ? 'confuse' : 'debuff'));
      const css = kind === 'stop' ? 'stun'
        : (kind === 'berserk' ? 'burn'
          : (kind === 'confuse' ? 'confuse' : 'debuff'));
      return {
        short,
        label: short,
        kind,
        css
      };
    }

    isStopped(entity) {
      return (entity.states || []).some((sid) => {
        const m = this.getStateMeta(sid);
        return m && m.kind === 'stop';
      });
    }

    getConfuseState(entity) {
      const list = (entity && entity.states) || [];
      for (const sid of list) {
        const m = this.getStateMeta(sid);
        if (m && m.kind === 'confuse') return { sid, meta: m };
      }
      return null;
    }

    isConfused(entity) {
      return !!this.getConfuseState(entity);
    }

    isBerserk(entity) {
      return ((entity && entity.states) || []).some((sid) => {
        const m = this.getStateMeta(sid);
        return m && m.kind === 'berserk';
      });
    }

    isSilenced(entity) {
      return ((entity && entity.states) || []).some((sid) => {
        const m = this.getStateMeta(sid);
        return m && m.kind === 'silence';
      });
    }

    hasHitReduction(entity) {
      return ((entity && entity.states) || []).some((sid) => {
        const m = this.getStateMeta(sid);
        return !!(m && m.reduceHit);
      });
    }

    // Authentic Ruina magic-skill classification for Silence (#23 制限：默):
    // Blocks spells carrying Attr #9 (魔法) or $C marker, plus pure-magic elemental barrier spells,
    // while keeping weapon techniques, non-magic tactics (急救/弱点看破/挑衅/烟幕), items, and plot Switch skills (#39/#410) usable.
    isMagicSkill(sk) {
      if (!sk || sk.type !== 0) return false;
      const attrs = Array.isArray(sk.attributeEffects) ? sk.attributeEffects : [];
      if (attrs.includes(9)) return true;
      if (sk.name && sk.name.includes('$C')) return true;
      if ((sk.physicalRate || 0) === 0 && (sk.magicalRate || 0) >= 8) {
        if (sk.affectAttrDefence && attrs.some((a) => a >= 21 && a <= 27)) return true;
        if (sk.id === 279 || sk.id === 367) return true;
      }
      return false;
    }

    // Authentic RM2K Hit Reduction (#30/#35 劣化：中): halves physical accuracy unless sure-hit / ignoreEvasion.
    rollPhysicalMiss(attacker, sureHit = false, isSkill = false) {
      if (sureHit || !this.hasHitReduction(attacker)) return false;
      const missChance = isSkill ? 0.45 : 0.50;
      return Math.random() < missChance;
    }

    resetBattleBuffs(entity) {
      if (!entity) return;
      entity.battleMods = { atk: 0, def: 0, spi: 0, agi: 0 };
      entity.battleAttrShifts = {};
    }

    onHeroKO(actor) {
      if (!actor) return;
      actor.hp = 0;
      // Authentic RM2K: KO clears all non-KO states and their turn timers
      actor.states = (actor.states || []).filter((sid) => sid === 1);
      if (actor.stateTurns) actor.stateTurns = {};
      this.resetBattleBuffs(actor);
    }

    getEffectiveHeroStats(actor) {
      const base = this.game.getActorStats(actor.id);
      const mods = actor.battleMods || {};
      const st = actor.states || [];
      const apply = (k, debuffIds) => {
        const b = Math.max(1, base[k] || 1);
        const minV = Math.max(1, Math.floor(b * 0.5));
        const maxV = Math.min(999, b * 2);
        let val = Math.max(minV, Math.min(maxV, b + (mods[k] || 0)));
        if (debuffIds.some((sid) => st.includes(sid))) {
          val = Math.max(1, Math.round(val * 0.5));
        }
        return val;
      };
      return {
        maxHp: base.maxHp,
        maxMp: base.maxMp,
        atk: apply('atk', [26]),
        def: apply('def', [27]),
        spi: apply('spi', [28]),
        agi: apply('agi', [29, 36])
      };
    }

    getEffectiveEnemyStats(enemy) {
      const mods = enemy.battleMods || {};
      const st = enemy.states || [];
      const apply = (baseVal, k, debuffIds) => {
        const b = Math.max(1, baseVal || 1);
        const minV = Math.max(1, Math.floor(b * 0.5));
        const maxV = Math.min(999, b * 2);
        let val = Math.max(minV, Math.min(maxV, b + (mods[k] || 0)));
        if (debuffIds.some((sid) => st.includes(sid))) {
          val = Math.max(1, Math.round(val * 0.5));
        }
        return val;
      };
      return {
        atk: apply(enemy.atk, 'atk', [26]),
        def: apply(enemy.defStat, 'def', [27]),
        spi: apply(enemy.spi, 'spi', [28]),
        agi: apply(enemy.agi, 'agi', [29, 36])
      };
    }

    getEnemyAttrDamageMult(enemy, attrIds) {
      if (!enemy || !Array.isArray(attrIds) || attrIds.length === 0) return 1.0;
      return this.game.computeAttrDamageMult(attrIds, null, enemy.battleAttrShifts);
    }

    getAttrShortName(aid) {
      const MAP = {
        1: '斩', 2: '突', 3: '重', 4: '射', 5: '鞭', 6: '暗杀', 7: '长', 8: '格',
        9: '魔', 10: '息', 21: '火', 22: '水', 23: '雷', 24: '圣', 25: '暗',
        26: '空', 27: '地', 28: '禁疗', 32: '物', 33: '魔无', 34: '息'
      };
      if (MAP[aid]) return MAP[aid];
      const attr = this.game.db && this.game.db.attributes ? this.game._dbGet('attributes', aid) : null;
      return (attr && attr.name) ? attr.name.slice(0, 2) : `属${aid}`;
    }

    formatAttrShortList(attrIds) {
      const uniq = Array.from(new Set(attrIds || []));
      if (uniq.length === 0) return '';
      const weaponCount = uniq.filter((id) => id >= 1 && id <= 8).length;
      if (weaponCount >= 6) {
        const rest = uniq.filter((id) => !(id >= 1 && id <= 8) && id !== 32).map((id) => this.getAttrShortName(id));
        return ['物理', ...rest].join('');
      }
      const names = [];
      for (const id of uniq) {
        const nm = this.getAttrShortName(id);
        if (!names.includes(nm)) names.push(nm);
      }
      const joined = names.join('');
      return joined.length > 5 ? (names.slice(0, 3).join('') + '…') : joined;
    }

    getShiftableSkillAttrs(sk) {
      if (!sk || !Array.isArray(sk.attributeEffects)) return [];
      return sk.attributeEffects.filter((aid) => (aid >= 1 && aid <= 10) || (aid >= 21 && aid <= 28) || (aid >= 32 && aid <= 34));
    }

    calcSkillBuffAmount(casterStats, sk) {
      if ((sk.power || 0) >= 999) return 999;
      const base = (sk.power || 0)
        + ((casterStats.atk || 0) * (sk.physicalRate || 0)) / 20
        + ((casterStats.spi || 0) * (sk.magicalRate || 0)) / 40;
      const spread = ((sk.variance || 0) / 20) * base;
      return Math.max(1, Math.round(base + (Math.random() * 2 - 1) * spread));
    }

    applyStatModifiers(target, isHero, casterStats, sk, isPositive) {
      const defs = [
        { flag: 'affectAtk', key: 'atk', short: '攻', full: '攻击力' },
        { flag: 'affectDef', key: 'def', short: '防', full: '防御力' },
        { flag: 'affectSpi', key: 'spi', short: '魔', full: '精神力' },
        { flag: 'affectAgi', key: 'agi', short: '速', full: '敏捷' }
      ];
      const active = defs.filter((d) => !!sk[d.flag]);
      if (active.length === 0) return { applied: [], atLimit: [], missed: false };
      const hitChance = (typeof sk.hit === 'number' && sk.hit > 0) ? sk.hit : 100;
      if (hitChance < 100 && Math.random() * 100 >= hitChance) {
        return { applied: [], atLimit: [], missed: true };
      }
      if (!target.battleMods) target.battleMods = { atk: 0, def: 0, spi: 0, agi: 0 };
      const baseStats = isHero
        ? this.game.getActorStats(target.id)
        : { atk: target.atk || 10, def: target.defStat || 10, spi: target.spi || 10, agi: target.agi || 10 };
      const applied = [];
      const atLimit = [];
      for (const d of active) {
        const baseVal = Math.max(1, baseStats[d.key] || 1);
        const amt = this.calcSkillBuffAmount(casterStats, sk);
        const minDelta = Math.max(1, Math.floor(baseVal * 0.5)) - baseVal;
        const maxDelta = Math.min(999, baseVal * 2) - baseVal;
        const cur = target.battleMods[d.key] || 0;
        const next = isPositive
          ? Math.min(maxDelta, cur + amt)
          : Math.max(minDelta, cur - amt);
        const diff = next - cur;
        target.battleMods[d.key] = next;
        if (diff !== 0) {
          applied.push({ key: d.key, short: d.short, full: d.full, diff, isDoubled: isPositive && next >= maxDelta && amt >= 999 });
        } else {
          atLimit.push({ key: d.key, short: d.short, full: d.full });
        }
      }
      return { applied, atLimit, missed: false };
    }

    applyAttrDefenceShift(target, sk, direction) {
      const attrs = this.getShiftableSkillAttrs(sk);
      if (!sk.affectAttrDefence || attrs.length === 0) {
        return { missed: false, changed: [], alreadyMax: [] };
      }
      const hitChance = (typeof sk.hit === 'number' && sk.hit > 0) ? sk.hit : 100;
      if (hitChance < 100 && Math.random() * 100 >= hitChance) {
        return { missed: true, changed: [], alreadyMax: [] };
      }
      if (!target.battleAttrShifts) target.battleAttrShifts = {};
      const changed = [];
      const alreadyMax = [];
      for (const aid of attrs) {
        const cur = target.battleAttrShifts[aid] || 0;
        const next = Math.max(-1, Math.min(1, cur + direction));
        if (next !== cur) {
          target.battleAttrShifts[aid] = next;
          changed.push(aid);
        } else {
          alreadyMax.push(aid);
        }
      }
      return { missed: false, changed, alreadyMax };
    }

    renderStateBadgesHtml(states, entity = null) {
      const pills = [];
      if (states && states.length) {
        for (const sid of states) {
          if (sid === 1) continue;
          const m = this.getStateMeta(sid);
          if (!m) continue;
          pills.push(`<span class="state-pill ${m.css}" title="${m.label}">${m.short}</span>`);
        }
      }
      if (entity && entity.battleMods) {
        const bm = entity.battleMods;
        const statList = [
          { k: 'atk', s: '攻', n: '攻击力' },
          { k: 'def', s: '防', n: '防御力' },
          { k: 'spi', s: '魔', n: '精神力' },
          { k: 'agi', s: '速', n: '敏捷' }
        ];
        for (const it of statList) {
          const v = bm[it.k] || 0;
          if (v > 0) {
            pills.push(`<span class="state-pill buff" title="${it.n} +${v}">${it.s}↑</span>`);
          } else if (v < 0) {
            pills.push(`<span class="state-pill debuff" title="${it.n} ${v}">${it.s}↓</span>`);
          }
        }
      }
      if (entity && entity.battleAttrShifts) {
        const posAttrs = [];
        const negAttrs = [];
        let hasHealBlock = false;
        for (const [aidStr, sh] of Object.entries(entity.battleAttrShifts)) {
          const aid = Number(aidStr);
          if (sh > 0) {
            if (aid === 28) hasHealBlock = true;
            else posAttrs.push(aid);
          } else if (sh < 0) {
            if (aid !== 28) negAttrs.push(aid);
          }
        }
        if (posAttrs.length > 0) {
          const shortTxt = this.formatAttrShortList(posAttrs);
          const fullTxt = posAttrs.map((id) => this.getAttrShortName(id)).join('、');
          pills.push(`<span class="state-pill barrier" title="属性耐性提升：${fullTxt}">耐:${shortTxt}</span>`);
        }
        if (hasHealBlock) {
          pills.push(`<span class="state-pill debuff" title="狂战诅咒：回复魔法几乎无效">禁疗</span>`);
        }
        if (negAttrs.length > 0) {
          const shortTxt = this.formatAttrShortList(negAttrs);
          const fullTxt = negAttrs.map((id) => this.getAttrShortName(id)).join('、');
          pills.push(`<span class="state-pill weak" title="属性耐性下降（弱点）：${fullTxt}">弱:${shortTxt}</span>`);
        }
      }
      return pills.length ? `<span class="state-badges">${pills.join('')}</span>` : '';
    }

    tryInflictStates(target, isHero, stateIds, hitRate, casterSpi, targetSpi) {
      if (!stateIds || stateIds.length === 0) return [];
      if (!target.states) target.states = [];
      const added = [];
      const eqFx = isHero ? this.game.getActorEquipEffects(target) : null;
      for (const sid of stateIds) {
        if (sid === 1) continue; // Handled as KO/instant-death separately
        const meta = this.getStateMeta(sid);
        if (!meta) continue;
        if (target.states.includes(sid)) continue;
        // Authentic RM2K equipment state immunity & resistance (Secret Stones, Rings, Armors, Skull Mask, etc.)
        let chance = Math.min(82, Math.max(22, (hitRate || 85) * 0.62 + (casterSpi - targetSpi) * 0.35));
        if (eqFx && eqFx.stateResists.has(sid)) {
          const resist = eqFx.stateResists.get(sid);
          if (resist >= 100) continue; // 100% immune (e.g. 青金石 无:乱制, 翡翠石 无:停, 柘榴石 无:减, 琥珀石 无:劣, 圣印 无:全)
          chance *= Math.max(0, (100 - resist) / 100); // e.g. 骷髅假面 50% 半减
        }
        if (target.guarding) chance *= 0.55;
        if (!isHero && target.maxHp >= 100 && meta.kind === 'stop') chance *= 0.65; // Bosses have modest stop resistance
        if (Math.random() * 100 < chance) {
          target.states.push(sid);
          if (!target.stateTurns) target.stateTurns = {};
          target.stateTurns[sid] = 0;
          added.push(meta);
        }
      }
      return added;
    }

    tryWakeOnHit(target, isHero) {
      if (!target.states || !target.states.length) return false;
      let woke = false;
      const remaining = [];
      for (const sid of target.states) {
        const stDef = this.game.db && this.game.db.states ? this.game._dbGet('states', sid) : null;
        const relProb = stDef ? (stDef.releaseByDamage || 0) : (sid === 8 ? 80 : 0);
        if (relProb > 0 && Math.random() * 100 < relProb) {
          if (target.stateTurns) delete target.stateTurns[sid];
          woke = true;
        } else {
          remaining.push(sid);
        }
      }
      if (woke) {
        target.states = remaining;
        if (isHero) this.updateHeroVisual(target.id);
        else this.updateEnemyVisual(target.idx);
      }
      return woke;
    }

    isInvisibleEnemy(en) {
      // Enemy #94 (不可视的守护者, unrevealed form) is truly invisible until revealed by ●小麦粉 (Troop 136 Page 1 -> Enemy #95)
      return !!(en && en.alive && !en.hidden && en.def && en.def.id === 94);
    }

    isSureHitSkill(sk) {
      if (!sk) return false;
      return (sk.description && /必中/.test(sk.description)) || sk.id === 235;
    }

    getEnemyHpBarPct(en) {
      if (!en || !en.alive || en.hp <= 0) return 0;
      const denom = Math.max(1, en.displayMaxHp || en.maxHp);
      return Math.max(2, Math.min(100, Math.round((en.hp / denom) * 100)));
    }

    updateEnemyVisual(enemyIdx) {
      const en = this.enemies[enemyIdx];
      const card = document.getElementById('battle-enemy-' + enemyIdx);
      if (!en || !card) return;
      const isInv = this.isInvisibleEnemy(en);
      card.classList.toggle('invisible-foe', isInv);
      const pct = this.getEnemyHpBarPct(en);
      const fill = card.querySelector('.enemy-hp-fill');
      if (fill) fill.style.width = pct + '%';
      const nameRow = card.querySelector('.enemy-name-row');
      if (nameRow) nameRow.innerHTML = `${isInv ? '？？？' : en.displayName}${this.renderStateBadgesHtml(en.states, en)}`;
      card.classList.toggle('dead', !en.alive);
      if (!en.alive) card.classList.remove('targeted', 'enemy-acting');
    }

    updateHeroVisual(actorId) {
      const a = this.game.state.actors[actorId];
      const card = document.getElementById('battle-hero-' + actorId);
      if (!a || !card) return;
      const stats = this.game.getActorStats(a.id);
      const hpPct = Math.max(0, Math.min(100, Math.round((a.hp / Math.max(1, stats.maxHp)) * 100)));
      const mpPct = Math.max(0, Math.min(100, Math.round((a.mp / Math.max(1, stats.maxMp)) * 100)));
      const hpFill = card.querySelector('.stat-bar-fill.hp');
      const mpFill = card.querySelector('.stat-bar-fill.mp');
      const hpTxt = card.querySelector('.hero-hp-txt');
      const mpTxt = card.querySelector('.hero-mp-txt');
      const nameRow = card.querySelector('.hero-name-wrap');
      if (hpFill) {
        hpFill.style.width = hpPct + '%';
        hpFill.classList.toggle('low', hpPct < 30);
      }
      if (mpFill) mpFill.style.width = mpPct + '%';
      if (hpTxt) hpTxt.textContent = `${a.hp}/${stats.maxHp}`;
      if (mpTxt) mpTxt.textContent = `${a.mp}/${stats.maxMp}`;
      if (nameRow) nameRow.innerHTML = `${a.name}${this.renderStateBadgesHtml(a.states, a)}`;
      card.classList.toggle('ko', a.hp <= 0);
    }

    popHeroDamage(actorId, text, kind = 'dmg') {
      const card = document.getElementById('battle-hero-' + actorId);
      if (!card) return;
      if (kind === 'dmg') {
        card.classList.remove('hero-hit');
        void card.offsetWidth;
        card.classList.add('hero-hit');
        setTimeout(() => card.classList.remove('hero-hit'), 450);
      }
      const cls = kind === 'heal' ? 'heal'
        : (kind === 'mp' ? 'mp'
          : (kind === 'buff' ? 'buff'
            : (kind === 'weak' ? 'weak'
              : (kind === 'status' ? 'status'
                : (kind === 'resist' ? 'resist'
                  : (kind === 'dmg' ? 'hero-dmg' : ''))))));
      const pop = document.createElement('div');
      pop.className = 'dmg-pop ' + cls;
      pop.textContent = text;
      card.appendChild(pop);
      setTimeout(() => pop.remove(), 1350);
    }

    computeEnemyArenaMetrics(enWrap, visibleCount) {
      const arenaH = (enWrap && enWrap.clientHeight) ? enWrap.clientHeight : 365;
      const arenaW = (enWrap && enWrap.clientWidth) ? enWrap.clientWidth : 960;
      const count = Math.max(1, visibleCount || 1);
      const baseSpriteH = count === 1 ? 186 : (count <= 3 ? 136 : (count <= 5 ? 104 : (count <= 7 ? 88 : 74)));
      const hScale = Math.min(1, Math.max(0.34, arenaH / 365));
      const wScale = Math.min(1, Math.max(0.55, arenaW / 920));
      const scale = Math.min(hScale, wScale);
      const labelReserve = arenaH < 230 ? 38 : 48;
      const maxFillRatio = count === 1 ? 0.72 : (count <= 3 ? 0.56 : 0.46);
      const spriteH = Math.max(
        42,
        Math.min(
          baseSpriteH,
          Math.round(baseSpriteH * scale),
          Math.floor(arenaH * maxFillRatio),
          Math.floor(arenaH - labelReserve - 12)
        )
      );
      const baseMaxW = count === 1 ? 340 : 170;
      const spriteMaxW = Math.max(
        76,
        Math.min(
          baseMaxW,
          Math.round(baseMaxW * scale),
          Math.floor(arenaW * (count === 1 ? 0.48 : 0.24))
        )
      );

      // Compute safe center bounds so sprite heads, nameplates, and HP bars never clip at any viewport/DPI
      const unitH = spriteH + labelReserve;
      const padY = arenaH < 230 ? 4 : 8;
      let minTopPct = ((unitH / 2 + padY) / Math.max(1, arenaH)) * 100;
      let maxTopPct = ((arenaH - unitH / 2 - padY) / Math.max(1, arenaH)) * 100;
      if (minTopPct >= maxTopPct) {
        minTopPct = 50;
        maxTopPct = 50;
      } else {
        minTopPct = Math.max(16, Math.min(48, minTopPct));
        maxTopPct = Math.min(84, Math.max(52, maxTopPct));
      }

      const estHalfW = Math.min(spriteMaxW, Math.max(96, spriteH * 0.95)) / 2 + 8;
      const minLeftPct = Math.max(10, Math.min(40, (estHalfW / Math.max(1, arenaW)) * 100));
      const maxLeftPct = Math.min(90, Math.max(60, 100 - minLeftPct));

      return { spriteH, spriteMaxW, minTopPct, maxTopPct, minLeftPct, maxLeftPct };
    }

    positionEnemyCard(card, en, metrics, isColossalBoss) {
      if (isColossalBoss) {
        card.style.left = '52%';
        card.style.top = '50%';
        return;
      }
      const rawLeft = (en.x / 320) * 100;
      const rawTop = ((en.y - 36) / 145) * 76 + 18;
      const normX = Math.max(0, Math.min(1, (rawLeft - 10) / 80));
      const normY = Math.max(0, Math.min(1, (rawTop - 22) / 56));
      const leftPct = metrics.minLeftPct + normX * (metrics.maxLeftPct - metrics.minLeftPct);
      const topPct = metrics.minTopPct + normY * (metrics.maxTopPct - metrics.minTopPct);
      card.style.left = `${leftPct.toFixed(1)}%`;
      card.style.top = `${topPct.toFixed(1)}%`;
    }

    updateEnemyLayout() {
      const enWrap = document.getElementById('battle-enemies');
      if (!enWrap || !this.enemies || !this.enemies.length) return;
      const visibleCount = this.enemies.filter((e) => !e.hidden).length;
      const metrics = this.computeEnemyArenaMetrics(enWrap, visibleCount);
      enWrap.style.setProperty('--enemy-sprite-h', metrics.spriteH + 'px');
      enWrap.style.setProperty('--enemy-sprite-max-w', metrics.spriteMaxW + 'px');
      enWrap.classList.toggle('solo-foe', visibleCount === 1);
      this.enemies.forEach((en, idx) => {
        if (en.hidden) return;
        const card = document.getElementById('battle-enemy-' + idx);
        if (!card) return;
        const isColossalBoss = !!(en.def && (en.def.battlerName === 'ol' || en.def.id === 140));
        this.positionEnemyCard(card, en, metrics, isColossalBoss);
      });
    }

    render(activeActorId = null) {
      document.getElementById('battle-turn').textContent = `第 ${this.turn} 回合`;

      // Render enemies in their authentic dense RM2000 formation inside the responsive battle arena!
      const enWrap = document.getElementById('battle-enemies');
      enWrap.innerHTML = '';
      const visibleCount = this.enemies.filter((e) => !e.hidden).length;
      const metrics = this.computeEnemyArenaMetrics(enWrap, visibleCount);
      enWrap.style.setProperty('--enemy-sprite-h', metrics.spriteH + 'px');
      enWrap.style.setProperty('--enemy-sprite-max-w', metrics.spriteMaxW + 'px');
      enWrap.classList.toggle('solo-foe', visibleCount === 1);

      this.enemies.forEach((en, idx) => {
        if (en.hidden) return;
        const isInv = this.isInvisibleEnemy(en);
        const isColossalBoss = !!(en.def && (en.def.battlerName === 'ol' || en.def.id === 140));
        const card = document.createElement('div');
        card.className = 'enemy-unit' + (isColossalBoss ? ' colossal-boss' : '') + (!en.alive ? ' dead' : '') + (isInv ? ' invisible-foe' : '') + (idx === this.selectedEnemyIdx && en.alive && !isInv ? ' targeted' : '');
        card.id = 'battle-enemy-' + idx;
        this.positionEnemyCard(card, en, metrics, isColossalBoss);
        card.style.zIndex = String(Math.round(en.y));
        card.onclick = () => {
          if (!this.active || !this.isInputPhase || !en.alive) return;
          if (this.onEnemyCardClick) {
            this.onEnemyCardClick(idx);
            return;
          }
          if (this.isInvisibleEnemy(en)) return;
          this.selectedEnemyIdx = idx;
          window.RuinaAudio.playSE(this.game.getSystemSe('cursor'), 60);
          this.enemies.forEach((e, i) => {
            const el = document.getElementById('battle-enemy-' + i);
            if (el) el.classList.toggle('targeted', i === this.selectedEnemyIdx && e.alive && !e.hidden && !this.isInvisibleEnemy(e));
          });
        };
        const img = document.createElement('img');
        img.className = 'enemy-sprite';
        img.src = this.game.resolveAsset('Monster', en.def.battlerName);
        if (en.def && en.def.id === 144) img.style.filter = 'hue-rotate(-80deg) saturate(1.15)';
        else if (en.def && en.def.id === 145) img.style.filter = 'hue-rotate(140deg) saturate(1.30) brightness(1.04)';
        else if (en.def && en.def.id === 77) img.style.filter = 'sepia(0.28) hue-rotate(-32deg) saturate(1.35) contrast(1.06)';
        else if (en.def && en.def.id === 92) img.style.filter = 'sepia(0.35) hue-rotate(175deg) saturate(1.55) brightness(1.12)';
        else if (en.def && en.def.id === 93) img.style.filter = 'hue-rotate(24deg) saturate(1.15) brightness(1.06)';
        else if (en.def && en.def.id === 102) img.style.filter = 'hue-rotate(100deg) saturate(1.15)';
        else if (en.def && en.def.id === 95) img.style.filter = 'hue-rotate(180deg) saturate(1.15)';
        else if (en.def && en.def.id === 89) img.style.filter = 'hue-rotate(-20deg) saturate(1.08)';
        else if (en.def && en.def.id === 104) img.style.filter = 'hue-rotate(-70deg) saturate(1.15)';
        else if (en.def && en.def.id === 105) img.style.filter = 'hue-rotate(-60deg) saturate(1.22)';
        else if (en.def && en.def.id === 106) img.style.filter = 'hue-rotate(-100deg) saturate(1.18)';
        else if (en.def && en.def.id === 107) img.style.filter = 'hue-rotate(150deg) saturate(1.15)';
        else if (en.def && en.def.id === 174) img.style.filter = 'hue-rotate(60deg) saturate(1.2) brightness(1.05)';
        else if (en.def && (en.def.id === 155 || en.def.id === 156)) img.style.filter = 'hue-rotate(-30deg) saturate(1.15)';
        else if (en.def && en.def.id === 163) img.style.filter = 'hue-rotate(20deg) saturate(1.15)';
        else if (en.def && en.def.id === 164) img.style.filter = 'hue-rotate(-40deg) saturate(1.18)';
        else if (en.def && en.def.id === 193) img.style.filter = 'hue-rotate(-60deg) saturate(1.15)';
        else if (en.def && en.def.id === 202) img.style.filter = 'hue-rotate(-20deg) saturate(1.15)';
        else if (en.def && en.def.id === 208) img.style.filter = 'hue-rotate(20deg) saturate(1.12)';
        else if (en.def && en.def.id === 210) img.style.filter = 'hue-rotate(-60deg) saturate(1.15)';
        else if (en.def && en.def.id === 211) img.style.filter = 'hue-rotate(200deg) saturate(1.15)';
        else if (en.def && en.def.id >= 110 && en.def.id <= 124 && en.def.battlerHue) {
          img.style.filter = `hue-rotate(${en.def.battlerHue}deg) saturate(1.12) contrast(1.04)`;
        } else if (en.def && en.def.id >= 213 && en.def.id <= 245 && en.def.battlerHue) {
          img.style.filter = `hue-rotate(${en.def.battlerHue}deg) saturate(1.14) contrast(1.04)`;
        }
        img.alt = isInv ? '？？？' : en.displayName;
        const lbl = document.createElement('div');
        lbl.className = 'enemy-label';
        const pct = this.getEnemyHpBarPct(en);
        lbl.innerHTML = isInv
          ? `<div class="enemy-name-row">？？？${this.renderStateBadgesHtml(en.states, en)}</div>`
          : `<div class="enemy-name-row">${en.displayName}${this.renderStateBadgesHtml(en.states, en)}</div><div class="enemy-hp-bar"><div class="enemy-hp-fill" style="width:${pct}%"></div></div>`;
        card.appendChild(img);
        card.appendChild(lbl);
        enWrap.appendChild(card);
      });

      // Render party (fixed 2x2 grid cards with HD portraits and stable IDs for in-place animations)
      const pWrap = document.getElementById('battle-party');
      pWrap.innerHTML = '';
      this.game.getPartyActors().forEach((a) => {
        const stats = this.game.getActorStats(a.id);
        const card = document.createElement('div');
        card.id = 'battle-hero-' + a.id;
        card.className = 'battle-hero-card' + (a.id === activeActorId ? ' active-turn' : '') + (a.hp <= 0 ? ' ko' : '');
        const hpPct = Math.max(0, Math.min(100, Math.round((a.hp / Math.max(1, stats.maxHp)) * 100)));
        const mpPct = Math.max(0, Math.min(100, Math.round((a.mp / Math.max(1, stats.maxMp)) * 100)));
        const cv = document.createElement('canvas');
        cv.className = 'battle-hero-face';
        cv.width = 64;
        cv.height = 64;
        if (a.faceName) this.game.drawFaceTile(cv, a.faceName, a.faceIndex || 0);
        const info = document.createElement('div');
        info.className = 'battle-hero-info';
        info.innerHTML = `
          <div class="party-card-top"><span class="hero-name-wrap">${a.name}${this.renderStateBadgesHtml(a.states, a)}</span><small>Lv.${a.level}</small></div>
          <div class="stat-bar-row"><span>HP</span><div class="stat-bar"><div class="stat-bar-fill hp ${hpPct < 30 ? 'low' : ''}" style="width:${hpPct}%"></div></div><span class="hero-hp-txt">${a.hp}/${stats.maxHp}</span></div>
          <div class="stat-bar-row"><span>MP</span><div class="stat-bar"><div class="stat-bar-fill mp" style="width:${mpPct}%"></div></div><span class="hero-mp-txt">${a.mp}/${stats.maxMp}</span></div>
        `;
        card.appendChild(cv);
        card.appendChild(info);
        pWrap.appendChild(card);
      });
    }

    popDamage(enemyIdx, text, kind = 'dmg') {
      const el = document.getElementById('battle-enemy-' + enemyIdx);
      if (!el) return;
      const isHeal = kind === true || kind === 'heal';
      const isNonHit = isHeal || kind === 'status' || kind === 'resist' || kind === 'buff' || kind === 'weak' || kind === 'mp';
      el.classList.remove('hit');
      void el.offsetWidth;
      if (!isNonHit) el.classList.add('hit');
      const pop = document.createElement('div');
      const extraCls = isHeal ? ' heal'
        : (kind === 'buff' ? ' buff'
          : (kind === 'weak' ? ' weak'
            : (kind === 'mp' ? ' mp'
              : (kind === 'status' ? ' status'
                : (kind === 'resist' ? ' resist' : '')))));
      pop.className = 'dmg-pop' + extraCls;
      pop.textContent = text;
      el.appendChild(pop);
      setTimeout(() => pop.remove(), 1350);
    }

    async runTurnLoop(battleToken = this._battleToken) {
      const isStale = () => !this.active || this._battleToken !== battleToken;
      // Authentic RM2K Turn 0 Battle Events (runs once before Turn 1)
      await this.evaluateTroopPages('start');
      if (isStale()) return;

      while (!isStale()) {
        this.pageFiredThisTurn = new Set();
        await this.evaluateTroopPages('turnStart');
        if (isStale()) return;

        const aliveHeroes = this.game.getPartyActors().filter((a) => a.hp > 0);
        if (aliveHeroes.length === 0) {
          await this.finish(2, battleToken);
          return;
        }
        const aliveEnemies = this.enemies.filter((e) => e.alive && !e.hidden);
        if (aliveEnemies.length === 0) {
          await this.finish(0, battleToken);
          return;
        }
        if (!this.enemies[this.selectedEnemyIdx] || !this.enemies[this.selectedEnemyIdx].alive || this.enemies[this.selectedEnemyIdx].hidden || this.isInvisibleEnemy(this.enemies[this.selectedEnemyIdx])) {
          const vis = aliveEnemies.find((e) => !this.isInvisibleEnemy(e));
          this.selectedEnemyIdx = vis ? vis.idx : -1;
        }

        // Collect player commands for each alive hero (skip heroes incapacitated by Stop, Confuse/Charm, or Berserk)
        const heroActions = [];
        const reservedItems = new Map();
        const findPreviousCommandIndex = (fromIndex) => {
          for (let idx = fromIndex - 1; idx >= 0; idx--) {
            const candidate = aliveHeroes[idx];
            if (!this.isStopped(candidate) && !this.isConfused(candidate) && !this.isBerserk(candidate)) return idx;
          }
          return -1;
        };
        let heroIndex = 0;
        while (heroIndex < aliveHeroes.length) {
          let hero = aliveHeroes[heroIndex];
          if (isStale()) return;
          hero.guarding = false;
          if (this.isStopped(hero)) {
            heroActions.push({ side: 'hero', actor: hero, agi: this.getEffectiveHeroStats(hero).agi, act: { type: 'stopped' } });
            heroIndex++;
            continue;
          }
          if (this.isConfused(hero)) {
            const hFx = this.game.getActorEquipEffects(hero);
            const initBonus = hFx.preemptive ? 10000 : 0;
            heroActions.push({ side: 'hero', actor: hero, agi: this.getEffectiveHeroStats(hero).agi + initBonus, act: { type: 'confused' } });
            heroIndex++;
            continue;
          }
          if (this.isBerserk(hero)) {
            const hFx = this.game.getActorEquipEffects(hero);
            const initBonus = hFx.preemptive ? 10000 : 0;
            heroActions.push({ side: 'hero', actor: hero, agi: this.getEffectiveHeroStats(hero).agi + initBonus, act: { type: 'berserk' } });
            heroIndex++;
            continue;
          }
          this.render(hero.id);
          let act = await this.promptActorCommand(hero, reservedItems, findPreviousCommandIndex(heroIndex) >= 0);
          if (isStale() || !act || act.type === 'abort') return;
          while (act.type === 'back') {
            const previousIndex = findPreviousCommandIndex(heroIndex);
            if (previousIndex < 0) {
              act = await this.promptActorCommand(hero, reservedItems, false);
              if (isStale() || !act || act.type === 'abort') return;
              continue;
            }
            const previousHero = aliveHeroes[previousIndex];
            const removedActions = heroActions.filter((entry) => aliveHeroes.indexOf(entry.actor) >= previousIndex);
            for (const removed of removedActions) {
              if (removed.act && removed.act.type === 'item' && removed.act.item) {
                const count = (reservedItems.get(removed.act.item.id) || 0) - 1;
                if (count > 0) reservedItems.set(removed.act.item.id, count);
                else reservedItems.delete(removed.act.item.id);
              }
            }
            for (let idx = heroActions.length - 1; idx >= 0; idx--) {
              if (aliveHeroes.indexOf(heroActions[idx].actor) >= previousIndex) heroActions.splice(idx, 1);
            }
            heroIndex = previousIndex;
            hero = previousHero;
            this.render(hero.id);
            act = await this.promptActorCommand(hero, reservedItems, findPreviousCommandIndex(heroIndex) >= 0);
            if (isStale() || !act || act.type === 'abort') return;
          }
          if (act.type === 'escape') {
            this.clearCommandPanel('队伍正在尝试撤退……');
            this.setLog('队伍尝试撤退……');
            await this._sleep(500, battleToken);
            if (isStale()) return;
            if (Math.random() < 0.72) {
              window.RuinaAudio.playSE('摝憱', 68);
              this.setLog('顺利脱离了战斗！');
              await this._sleep(600, battleToken);
              if (isStale()) return;
              await this.finish(1, battleToken);
              return;
            } else {
              this.setLog('没能逃脱，魔物追了上来！');
              await this._sleep(600, battleToken);
              if (isStale()) return;
              heroActions.length = 0;
              reservedItems.clear();
              break;
            }
          }
          if (act.type === 'item' && act.item && (act.item.uses === undefined || act.item.uses > 0)) {
            reservedItems.set(act.item.id, (reservedItems.get(act.item.id) || 0) + 1);
          }
          const hFx = this.game.getActorEquipEffects(hero);
          const initBonus = hFx.preemptive ? 10000 : 0;
          heroActions.push({ side: 'hero', actor: hero, agi: this.getEffectiveHeroStats(hero).agi + initBonus, act });
          heroIndex++;
        }
        if (isStale()) return;

        // Collect enemy AI actions
        const enemyActions = [];
        for (const en of this.enemies) {
          if (!en.alive || en.hidden) continue;
          en.guarding = false;
          enemyActions.push({ side: 'enemy', enemy: en, agi: this.getEffectiveEnemyStats(en).agi, act: this.pickEnemyAction(en) });
        }

        // Sort by AGI + jitter
        const queue = [...heroActions, ...enemyActions].sort(
          (a, b) => (b.agi + Math.random() * 6) - (a.agi + Math.random() * 6)
        );

        this.clearCommandPanel('回合结算中……');
        this.render();
        for (const item of queue) {
          if (isStale()) return;
          if (item.side === 'hero') {
            if (item.actor.hp <= 0) continue;
            this.setActingHero(item.actor.id);
            if (this.isStopped(item.actor)) {
              const sleeping = (item.actor.states || []).includes(8);
              if (Math.random() < 0.42) {
                item.actor.states = (item.actor.states || []).filter((sid) => {
                  const m = this.getStateMeta(sid);
                  return !m || m.kind !== 'stop';
                });
                this.updateHeroVisual(item.actor.id);
                this.popHeroDamage(item.actor.id, sleeping ? '苏醒！' : '恢复清醒！', 'heal');
                this.setLog(`✧ ${item.actor.name} ${sleeping ? '从沉睡中醒过来了！' : '恢复了清醒！'}`);
                await this.pace(720);
                if (isStale()) return;
                if (this.isConfused(item.actor)) {
                  await this.executeConfusedHeroAction(item.actor);
                  if (isStale()) return;
                } else if (this.isBerserk(item.actor)) {
                  await this.executeBerserkHeroAction(item.actor);
                  if (isStale()) return;
                } else if (item.act.type !== 'stopped' && item.act.type !== 'confused' && item.act.type !== 'berserk') {
                  await this.executeHeroAction(item.actor, item.act);
                  if (isStale()) return;
                }
              } else {
                this.popHeroDamage(item.actor.id, sleeping ? 'Zzz…' : '无法行动', 'status');
                this.setLog(`${sleeping ? '☾ ' : '⊘ '}${item.actor.name} ${sleeping ? '正在沉睡，无法行动……' : '陷入异常状态，无法行动……'}`);
                await this.pace(720);
                if (isStale()) return;
              }
            } else if (this.isConfused(item.actor)) {
              await this.executeConfusedHeroAction(item.actor);
              if (isStale()) return;
            } else if (this.isBerserk(item.actor)) {
              await this.executeBerserkHeroAction(item.actor);
              if (isStale()) return;
            } else if (item.act.type === 'confused' || item.act.type === 'berserk') {
              // Cured of Confuse/Berserk mid-turn before acting: fall back to a basic attack on an alive visible enemy
              const hFx = this.game.getActorEquipEffects(item.actor);
              const fallbackTarget = this.enemies.find((e) => e.alive && !e.hidden && (hFx.ignoreEvasion || !this.isInvisibleEnemy(e)));
              if (fallbackTarget) {
                await this.executeHeroAction(item.actor, { type: 'attack', targetIdx: fallbackTarget.idx });
                if (isStale()) return;
              }
            } else if (item.act.type !== 'stopped') {
              await this.executeHeroAction(item.actor, item.act);
              if (isStale()) return;
            }
            this.setActingHero(null);
          } else {
            if (!item.enemy.alive) continue;
            this.setActingEnemy(item.enemy.idx);
            if (this.isStopped(item.enemy)) {
              const sleeping = (item.enemy.states || []).includes(8);
              if (Math.random() < 0.40) {
                item.enemy.states = (item.enemy.states || []).filter((sid) => {
                  const m = this.getStateMeta(sid);
                  return !m || m.kind !== 'stop';
                });
                this.updateEnemyVisual(item.enemy.idx);
                this.popDamage(item.enemy.idx, sleeping ? '苏醒！' : '恢复！', 'heal');
                this.setLog(`${item.enemy.displayName} ${sleeping ? '醒过来了！' : '摆脱了异常状态！'}`);
                await this.pace(660);
                if (isStale()) return;
              } else {
                this.popDamage(item.enemy.idx, sleeping ? 'Zzz…' : '无法行动', 'status');
                this.setLog(`${sleeping ? '☾ ' : '⊘ '}${item.enemy.displayName} ${sleeping ? '正在沉睡中，无法行动！' : '动弹不得！'}`);
                await this.pace(680);
                if (isStale()) return;
              }
            } else if (this.isConfused(item.enemy)) {
              await this.executeConfusedEnemyAction(item.enemy);
              if (isStale()) return;
            } else if (this.isBerserk(item.enemy)) {
              await this.executeBerserkEnemyAction(item.enemy);
              if (isStale()) return;
            } else {
              await this.executeEnemyAction(item.enemy, item.act);
              if (isStale()) return;
            }
            this.setActingEnemy(null);
          }
          this.game.renderPartySidebar();

          await this.evaluateTroopPages('afterAction');
          if (isStale()) return;

          if (this.enemies.every((e) => !e.alive || e.hidden)) {
            await this.pace(380);
            if (isStale()) return;
            await this.finish(0, battleToken);
            return;
          }
          if (this.game.getPartyActors().every((a) => a.hp <= 0)) {
            await this.pace(380);
            if (isStale()) return;
            await this.finish(2, battleToken);
            return;
          }
        }

        // End-of-round DoT tick (毒 / 炎 / 血 / 猛毒)
        const dotNotes = [];
        for (const h of this.game.getPartyActors()) {
          if (h.hp <= 0 || !h.states || !h.states.length) continue;
          const dotSid = h.states.find((sid) => { const m = this.getStateMeta(sid); return m && m.kind === 'dot'; });
          if (dotSid) {
            const meta = this.getStateMeta(dotSid);
            const hs = this.game.getActorStats(h.id);
            const dmg = Math.max(1, Math.round(hs.maxHp * (dotSid === 5 ? 0.1 : 0.06)));
            h.hp = Math.max(1, h.hp - dmg);
            this.popHeroDamage(h.id, `${meta.short} -${dmg}`, 'status');
            this.updateHeroVisual(h.id);
            dotNotes.push(`${h.name}(${meta.label} -${dmg})`);
          }
        }
        for (const en of this.enemies) {
          if (!en.alive || en.hidden || !en.states || !en.states.length) continue;
          const dotSid = en.states.find((sid) => { const m = this.getStateMeta(sid); return m && m.kind === 'dot'; });
          if (dotSid) {
            const meta = this.getStateMeta(dotSid);
            const dmg = Math.max(1, Math.round(en.maxHp * (dotSid === 5 ? 0.1 : 0.06)));
            en.hp = Math.max(0, en.hp - dmg);
            if (en.hp <= 0) en.alive = false;
            this.popDamage(en.idx, `${meta.short} -${dmg}`, 'status');
            this.updateEnemyVisual(en.idx);
            dotNotes.push(`${en.displayName}(${meta.label} -${dmg})`);
          }
        }
        if (dotNotes.length) {
          this.setLog(`异常状态发作：${dotNotes.join('，')}`);
          this.game.renderPartySidebar();
          await this.pace(720);
          if (isStale()) return;
          await this.evaluateTroopPages('afterAction');
          if (isStale()) return;
          if (this.enemies.every((e) => !e.alive || e.hidden)) {
            await this.finish(0, battleToken);
            return;
          }
        }

        // Authentic RM2K end-of-round state duration & auto-release tick (holdTurn + autoReleaseProb)
        const recoverNotes = [];
        const tickEntityStates = (ent, isHero) => {
          if (!ent.states || !ent.states.length) return;
          if (!ent.stateTurns) ent.stateTurns = {};
          const kept = [];
          const cured = [];
          for (const sid of ent.states) {
            if (sid === 1) { kept.push(sid); continue; }
            const stDef = this.game.db && this.game.db.states ? this.game._dbGet('states', sid) : null;
            const turns = (ent.stateTurns[sid] || 0) + 1;
            ent.stateTurns[sid] = turns;
            const hold = stDef ? (stDef.holdTurn || 0) : 3;
            const prob = stDef ? (stDef.autoReleaseProb || 0) : 40;
            if (turns > hold && prob > 0 && Math.random() * 100 < prob) {
              delete ent.stateTurns[sid];
              const m = this.getStateMeta(sid);
              if (m) cured.push(m.label);
            } else {
              kept.push(sid);
            }
          }
          if (cured.length) {
            ent.states = kept;
            if (isHero) {
              this.updateHeroVisual(ent.id);
              this.popHeroDamage(ent.id, `${cured[0]}解除`, 'heal');
              recoverNotes.push(`${ent.name} 的${cured.join('/')}解除`);
            } else {
              this.updateEnemyVisual(ent.idx);
              this.popDamage(ent.idx, `${cured[0]}解除`, 'heal');
              recoverNotes.push(`${ent.displayName} 的${cured.join('/')}解除`);
            }
          }
        };
        this.game.getPartyActors().forEach((h) => { if (h.hp > 0) tickEntityStates(h, true); });
        this.enemies.forEach((en) => { if (en.alive && !en.hidden) tickEntityStates(en, false); });
        if (recoverNotes.length) {
          this.setLog(`✧ ${recoverNotes.join('，')}`);
          this.game.renderPartySidebar();
          await this.pace(560);
          if (isStale()) return;
        }

        this.turn++;
      }
    }

    clearCommandPanel(msg) {
      this.isInputPhase = false;
      document.getElementById('battle-actor-prompt').textContent = msg;
      const grid = document.getElementById('battle-cmd-grid');
      grid.innerHTML = '';
      grid.classList.remove('hidden');
      const targetBar = document.getElementById('battle-target-bar');
      if (targetBar) { targetBar.innerHTML = ''; targetBar.classList.add('hidden'); }
      const sub = document.getElementById('battle-sublist');
      sub.innerHTML = '';
      sub.classList.add('hidden');
      const drawer = document.getElementById('battle-subdrawer');
      if (drawer) drawer.classList.add('hidden');
      const enWrap = document.getElementById('battle-enemies');
      if (enWrap) enWrap.classList.remove('picking-target');
      this.onEnemyCardClick = null;
      this.onEnemyCardHover = null;
    }

    promptActorCommand(actor, reservedItems = null, canGoBack = false) {
      return new Promise((resolve) => {
        this.isInputPhase = true;
        const promptEl = document.getElementById('battle-actor-prompt');
        const grid = document.getElementById('battle-cmd-grid');
        const targetBar = document.getElementById('battle-target-bar');
        const sub = document.getElementById('battle-sublist');
        const drawer = document.getElementById('battle-subdrawer');
        const drawerFace = document.getElementById('battle-subdrawer-face');
        const drawerTitle = document.getElementById('battle-subdrawer-title');
        const drawerMeta = document.getElementById('battle-subdrawer-meta');
        const drawerGrid = document.getElementById('battle-subdrawer-grid');
        const drawerDesc = document.getElementById('battle-subdrawer-desc');
        const drawerBackBtn = document.getElementById('btn-subdrawer-back');
        const enWrap = document.getElementById('battle-enemies');
        const useDrawer = !!(this.useWideSubdrawer && drawer && drawerGrid);

        sub.classList.add('hidden');
        sub.innerHTML = '';
        if (drawer) drawer.classList.add('hidden');
        if (targetBar) { targetBar.classList.add('hidden'); targetBar.innerHTML = ''; }
        if (enWrap) enWrap.classList.remove('picking-target', 'can-target-invisible');
        grid.classList.remove('hidden');
        grid.innerHTML = '';

        let phase = 'cmd'; // 'cmd' | 'sublist' | 'target'
        let cmdIdx = 0;
        let subIdx = 0;
        let subCols = 1;
        let subItemsMeta = [];
        let pendingActionBuilder = null;
        let pendingTargetLabel = '攻击';
        let pendingAllowInvisible = false;
        let targetBackFn = null;
        let subBackFn = null;
        const cmdButtons = [];
        let subButtons = [];

        const isSelectableEnemy = (e, allowInvisible = false) => {
          return !!(e && e.alive && !e.hidden && (allowInvisible || !this.isInvisibleEnemy(e)));
        };

        let promptSettled = false;
        const cleanupAndResolve = (action) => {
          if (promptSettled) return;
          promptSettled = true;
          this.isInputPhase = false;
          window.removeEventListener('keydown', onKey, true);
          if (this._activePromptCleanup === abortPrompt) this._activePromptCleanup = null;
          this.onEnemyCardClick = null;
          this.onEnemyCardHover = null;
          if (enWrap) enWrap.classList.remove('picking-target', 'can-target-invisible');
          if (drawer) drawer.classList.add('hidden');
          if (targetBar) { targetBar.classList.add('hidden'); targetBar.innerHTML = ''; }
          if (drawerBackBtn) drawerBackBtn.onclick = null;
          resolve(action);
        };
        const abortPrompt = () => cleanupAndResolve({ type: 'abort' });

        const syncEnemyHighlightDom = () => {
          const allowInv = phase === 'target' && pendingAllowInvisible;
          this.enemies.forEach((en, i) => {
            const el = document.getElementById('battle-enemy-' + i);
            const canHilite = i === this.selectedEnemyIdx && isSelectableEnemy(en, allowInv);
            if (el) el.classList.toggle('targeted', canHilite);
          });
        };

        const ensureValidSelectedEnemy = (allowInvisible = false) => {
          const cur = this.enemies[this.selectedEnemyIdx];
          if (!isSelectableEnemy(cur, allowInvisible)) {
            const firstSel = this.enemies.find((e) => isSelectableEnemy(e, allowInvisible));
            this.selectedEnemyIdx = firstSel ? firstSel.idx : -1;
          }
        };
        ensureValidSelectedEnemy(false);

        const cycleEnemy = (dir) => {
          const allowInv = phase === 'target' && pendingAllowInvisible;
          const alive = this.enemies.filter((e) => isSelectableEnemy(e, allowInv));
          if (alive.length <= 1) return;
          const pos = alive.findIndex((e) => e.idx === this.selectedEnemyIdx);
          const next = alive[(pos + dir + alive.length) % alive.length];
          this.selectedEnemyIdx = next.idx;
          window.RuinaAudio.playSE(this.game.getSystemSe('cursor'), 55);
          syncEnemyHighlightDom();
          refreshFocus();
        };

        const cancelSublist = () => {
          window.RuinaAudio.playSE(this.game.getSystemSe('cancel'), 60);
          if (subBackFn) {
            const back = subBackFn;
            subBackFn = null;
            back();
          } else {
            sub.classList.add('hidden');
            if (drawer) drawer.classList.add('hidden');
            grid.classList.remove('hidden');
            phase = 'cmd';
            refreshFocus();
          }
        };

        const cancelTargetMode = () => {
          window.RuinaAudio.playSE(this.game.getSystemSe('cancel'), 60);
          pendingActionBuilder = null;
          pendingAllowInvisible = false;
          if (enWrap) enWrap.classList.remove('picking-target', 'can-target-invisible');
          if (targetBar) { targetBar.classList.add('hidden'); targetBar.innerHTML = ''; }
          ensureValidSelectedEnemy(false);
          syncEnemyHighlightDom();
          if (targetBackFn) {
            const back = targetBackFn;
            targetBackFn = null;
            back();
          } else {
            grid.classList.remove('hidden');
            phase = 'cmd';
            refreshFocus();
          }
        };

        const formatTargetName = (t) => {
          if (!t) return '目标';
          return this.isInvisibleEnemy(t) ? '？？？(心眼锁定)' : t.displayName;
        };

        const renderTargetBar = () => {
          if (!targetBar) return;
          ensureValidSelectedEnemy(pendingAllowInvisible);
          const target = this.enemies[this.selectedEnemyIdx];
          targetBar.innerHTML = '';

          const confirmBtn = document.createElement('button');
          confirmBtn.className = 'battle-cmd-btn battle-target-confirm-btn';
          confirmBtn.textContent = `⚔ 确认${pendingTargetLabel}：${formatTargetName(target)}`;
          confirmBtn.onclick = () => {
            if (!pendingActionBuilder || this.selectedEnemyIdx < 0) return;
            window.RuinaAudio.playSE(this.game.getSystemSe('decision'), 65);
            cleanupAndResolve(pendingActionBuilder(this.selectedEnemyIdx));
          };

          const navRow = document.createElement('div');
          navRow.className = 'battle-target-nav-row';

          const prevBtn = document.createElement('button');
          prevBtn.className = 'battle-cmd-btn';
          prevBtn.textContent = '◀ 上一目标';
          prevBtn.onclick = () => cycleEnemy(-1);

          const nextBtn = document.createElement('button');
          nextBtn.className = 'battle-cmd-btn';
          nextBtn.textContent = '下一目标 ▶';
          nextBtn.onclick = () => cycleEnemy(1);

          const backBtn = document.createElement('button');
          backBtn.className = 'battle-cmd-btn';
          backBtn.textContent = '✕ 返回';
          backBtn.onclick = cancelTargetMode;

          navRow.appendChild(prevBtn);
          navRow.appendChild(nextBtn);
          navRow.appendChild(backBtn);
          targetBar.appendChild(confirmBtn);
          targetBar.appendChild(navRow);
        };

        const updateDrawerDesc = () => {
          if (!useDrawer || !drawerDesc) return;
          const meta = subItemsMeta[subIdx];
          const text = meta ? (meta.desc || meta.title || '按「确认」或点击以使用') : '当前没有可用的条目';
          drawerDesc.innerHTML = '';
          const textSpan = document.createElement('span');
          textSpan.className = 'battle-subdrawer-desc-text';
          textSpan.textContent = text;
          textSpan.title = text;
          const keysSpan = document.createElement('span');
          keysSpan.className = 'battle-subdrawer-desc-keys';
          keysSpan.textContent = '方向键/摇杆 移动 · 确认/点击 确定 · 返回 取消';
          drawerDesc.appendChild(textSpan);
          drawerDesc.appendChild(keysSpan);
        };

        const refreshFocus = () => {
          cmdButtons.forEach((b, i) => b.classList.toggle('kb-focus', phase === 'cmd' && i === cmdIdx));
          subButtons.forEach((b, i) => {
            const foc = phase === 'sublist' && i === subIdx;
            b.classList.toggle('kb-focus', foc);
            if (foc) b.scrollIntoView({ block: 'nearest' });
          });
          if (phase === 'cmd') {
            ensureValidSelectedEnemy(false);
            const target = this.enemies[this.selectedEnemyIdx];
            const hasInvisible = this.enemies.some((e) => this.isInvisibleEnemy(e));
            const warnTags = [];
            if (this.isSilenced(actor)) warnTags.push('沉默中');
            if (this.hasHitReduction(actor)) warnTags.push('命中↓');
            const warnSuffix = warnTags.length ? `【${warnTags.join('·')}】` : '';
            promptEl.textContent = target
              ? `${actor.name} 的行动${warnSuffix}（当前目标：${target.displayName}）`
              : (hasInvisible ? `${actor.name} 的行动${warnSuffix}（眼前空无一物，常规攻击无法锁定）` : `${actor.name} 的行动${warnSuffix}`);
          } else if (phase === 'target') {
            ensureValidSelectedEnemy(pendingAllowInvisible);
            const target = this.enemies[this.selectedEnemyIdx];
            const tLabel = formatTargetName(target);
            promptEl.textContent = `点击敌人直接${pendingTargetLabel}，或确认：◀ ${tLabel} ▶`;
            const confirmBtn = targetBar ? targetBar.querySelector('.battle-target-confirm-btn') : null;
            if (confirmBtn) {
              confirmBtn.textContent = `⚔ 确认${pendingTargetLabel}：${tLabel}`;
            }
          } else if (phase === 'sublist') {
            updateDrawerDesc();
          }
        };

        // Mouse interactions directly on enemy sprites:
        // - In 'cmd' phase: clicking an enemy sets the default target cleanly without rebuilding DOM.
        // - In 'target' phase: hovering previews the target; clicking any alive enemy immediately confirms the attack/skill!
        this.onEnemyCardHover = (idx) => {
          if (phase !== 'target') return;
          const en = this.enemies[idx];
          if (!isSelectableEnemy(en, pendingAllowInvisible)) return;
          if (this.selectedEnemyIdx !== idx) {
            this.selectedEnemyIdx = idx;
            syncEnemyHighlightDom();
            refreshFocus();
          }
        };
        this.onEnemyCardClick = (idx) => {
          const en = this.enemies[idx];
          if (phase === 'target' && pendingActionBuilder) {
            if (!isSelectableEnemy(en, pendingAllowInvisible)) return;
            this.selectedEnemyIdx = idx;
            syncEnemyHighlightDom();
            window.RuinaAudio.playSE(this.game.getSystemSe('decision'), 65);
            cleanupAndResolve(pendingActionBuilder(idx));
            return;
          }
          if (phase === 'cmd') {
            if (!isSelectableEnemy(en, false)) return;
            this.selectedEnemyIdx = idx;
            window.RuinaAudio.playSE(this.game.getSystemSe('cursor'), 60);
            syncEnemyHighlightDom();
            refreshFocus();
          }
        };

        const enterTargetMode = (builder, onCancel = null, actionLabel = '攻击', allowInvisible = false) => {
          const selectable = this.enemies.filter((e) => isSelectableEnemy(e, allowInvisible));
          if (selectable.length === 0) {
            window.RuinaAudio.playSE(this.game.getSystemSe('buzzer'), 70);
            this.setLog(`眼前空无一物，「${actionLabel}」无法锁定不可视的敌人！（可用【●小麦粉】使其现形，或改用全体攻击 / 必中技）`);
            return;
          }
          pendingAllowInvisible = !!allowInvisible;
          ensureValidSelectedEnemy(pendingAllowInvisible);
          if (selectable.length === 1) {
            const targetIdx = selectable[0].idx;
            pendingAllowInvisible = false;
            cleanupAndResolve(builder(targetIdx));
            return;
          }
          phase = 'target';
          pendingActionBuilder = builder;
          pendingTargetLabel = actionLabel || '攻击';
          targetBackFn = onCancel;
          sub.classList.add('hidden');
          if (drawer) drawer.classList.add('hidden');
          grid.classList.add('hidden');
          if (targetBar) {
            renderTargetBar();
            targetBar.classList.remove('hidden');
          }
          if (enWrap) {
            enWrap.classList.add('picking-target');
            enWrap.classList.toggle('can-target-invisible', pendingAllowInvisible);
          }
          syncEnemyHighlightDom();
          refreshFocus();
        };

        const openSublist = (title, items, onBack = null, opts = {}) => {
          subButtons = [];
          subItemsMeta = items;
          subBackFn = onBack;
          if (enWrap) enWrap.classList.remove('picking-target');
          if (targetBar) { targetBar.classList.add('hidden'); targetBar.innerHTML = ''; }

          if (useDrawer) {
            subCols = opts.cols || 3;
            drawerGrid.innerHTML = '';
            drawerGrid.classList.toggle('cols-2', subCols === 2);
            if (drawerTitle) drawerTitle.textContent = `${actor.name} · ${title}`;
            if (drawerMeta) {
              const st = this.game.getActorStats(actor.id);
              drawerMeta.textContent = `HP ${actor.hp}/${st.maxHp} · MP ${actor.mp}/${st.maxMp} · 共 ${items.length} 项`;
            }
            if (drawerFace && actor.faceName) {
              this.game.drawFaceTile(drawerFace, actor.faceName, actor.faceIndex || 0);
            }
            if (drawerBackBtn) drawerBackBtn.onclick = cancelSublist;

            if (items.length === 0) {
              drawerGrid.innerHTML = '<div class="empty-note">当前没有可用的条目（点击右上角「返回」或按「返回」键）。</div>';
            } else {
              items.forEach((it, idx) => {
                const btn = document.createElement('button');
                btn.className = 'sub-item-btn';
                btn.type = 'button';
                btn.disabled = !!it.disabled;
                const leftWrap = document.createElement('span');
                leftWrap.className = 'sub-item-left';
                if (it.actorFace && it.actorFace.faceName) {
                  const fcv = document.createElement('canvas');
                  fcv.className = 'sub-ally-face';
                  fcv.width = 48;
                  fcv.height = 48;
                  this.game.drawFaceTile(fcv, it.actorFace.faceName, it.actorFace.faceIndex || 0);
                  leftWrap.appendChild(fcv);
                }
                const lblSpan = document.createElement('span');
                lblSpan.innerHTML = it.left;
                leftWrap.appendChild(lblSpan);

                const rightWrap = document.createElement('span');
                rightWrap.className = 'sub-item-right';
                rightWrap.innerHTML = it.right;

                btn.appendChild(leftWrap);
                btn.appendChild(rightWrap);
                btn.title = it.title || '';
                btn.onclick = () => {
                  subIdx = idx;
                  if (it.disabled) { window.RuinaAudio.playSE(this.game.getSystemSe('buzzer'), 60); return; }
                  window.RuinaAudio.playSE(this.game.getSystemSe('decision'), 65);
                  it.onSelect();
                };
                drawerGrid.appendChild(btn);
                subButtons.push(btn);
              });
            }
            drawer.classList.remove('hidden');
            phase = 'sublist';
            subIdx = 0;
            refreshFocus();
            return;
          }

          // Original compact bottom-right sublist (instant rollback path when USE_WIDE_SUBDRAWER = false)
          subCols = 1;
          sub.innerHTML = '';
          grid.classList.add('hidden');
          sub.classList.remove('hidden');
          promptEl.textContent = `${actor.name} · ${title}（方向键 选择 · 确认 确定 · 返回 取消）`;
          if (items.length === 0) {
            sub.innerHTML = '<div class="empty-note">当前没有可用的条目（按「返回」取消）。</div>';
            phase = 'sublist';
            subIdx = 0;
            refreshFocus();
            return;
          }
          items.forEach((it, idx) => {
            const btn = document.createElement('button');
            btn.className = 'sub-item-btn';
            btn.type = 'button';
            btn.disabled = !!it.disabled;
            btn.innerHTML = `<span>${it.left}</span><span>${it.right}</span>`;
            btn.title = it.title || '';
            btn.onclick = () => {
              subIdx = idx;
              if (it.disabled) { window.RuinaAudio.playSE(this.game.getSystemSe('buzzer'), 60); return; }
              window.RuinaAudio.playSE(this.game.getSystemSe('decision'), 65);
              it.onSelect();
            };
            sub.appendChild(btn);
            subButtons.push(btn);
          });
          phase = 'sublist';
          subIdx = 0;
          refreshFocus();
        };

        const enterAllyTargetMode = (actionLabel, canRevive, onPickAlly, onBack) => {
          const party = this.game.getPartyActors();
          const eligible = party.filter((p) => canRevive ? true : p.hp > 0);
          if (party.length <= 1) {
            const only = party[0] || actor;
            onPickAlly(only.id);
            return;
          }
          if (eligible.length === 0) {
            window.RuinaAudio.playSE(this.game.getSystemSe('buzzer'), 60);
            return;
          }
          openSublist(
            `为「${actionLabel}」选择我方目标`,
            party.map((p) => {
              const ps = this.game.getActorStats(p.id);
              const isKo = p.hp <= 0;
              const disabled = isKo && !canRevive;
              const hpText = isKo ? '战斗不能' : `HP ${p.hp}/${ps.maxHp} · MP ${p.mp}/${ps.maxMp}`;
              return {
                left: `${p.name}${p.id === actor.id ? '（自身）' : ''}`,
                right: hpText,
                title: disabled ? '目标已战斗不能，需使用苏生类技能或道具' : `对 ${p.name} 使用「${actionLabel}」`,
                desc: disabled ? `${p.name} 已战斗不能，需使用苏生类技能或道具` : `对 ${p.name} 使用「${actionLabel}」（当前 ${hpText}）`,
                actorFace: p.faceName ? { faceName: p.faceName, faceIndex: p.faceIndex || 0 } : null,
                disabled,
                onSelect: () => onPickAlly(p.id)
              };
            }),
            onBack,
            { cols: 2 }
          );
        };

        const scopeLabel = (sc) => {
          if (sc === 0) return '单敌';
          if (sc === 1) return '全敌';
          if (sc === 2) return '自身';
          if (sc === 3) return '单友';
          if (sc === 4) return '全友';
          return '';
        };

        const openSkillSublist = () => {
          const heroSilenced = this.isSilenced(actor);
          if (heroSilenced) {
            this.setLog(`⊘ ${actor.name} 处于沉默状态，魔法类特技已被禁用！`);
          }
          const usable = (actor.skills || [])
            .map((sid) => this.game._dbGet('skills', sid))
            .filter((s) => s && s.name && (s.type === 0 || (s.type === 3 && (s.id === 410 || s.id === 39))));
          openSublist(heroSilenced ? '特技与魔法（沉默中：魔法禁用）' : '特技与魔法', usable.map((sk) => {
            const cleanName = this.game.formatDisplayName(sk.name);
            const scTag = sk.type === 3 ? '特殊' : scopeLabel(sk.scope);
            const canRevive = (sk.stateEffects || []).includes(1);
            const effCost = this.game.getSkillSpCost(actor, sk);
            const isHalf = effCost < (sk.spCost || 0);
            const wReq = this.game.checkSkillWeaponRequirement(actor, sk);
            const silencedBlock = heroSilenced && this.isMagicSkill(sk);
            const descText = (sk.description || '特殊技能') + (isHalf ? `（装备特效：消费MP半减，原消耗 ${sk.spCost}）` : '');
            const mpHtml = isHalf ? `<span class="ink-good">MP ${effCost}</span>` : `MP ${effCost}`;
            const rightHtml = silencedBlock
              ? '<span class="ink-bad">沉默禁用</span>'
              : (!wReq.ok
                ? `<span class="ink-bad">缺:${wReq.missingText}</span>`
                : mpHtml);
            const fullDesc = silencedBlock
              ? `⊘ 沉默状态中，无法咏唱魔法特技 — 【${cleanName}】${descText}`
              : (!wReq.ok
                ? `▲ 需装备具备【${wReq.missingText}】属性的武器才可使用 — 【${cleanName}】${descText}`
                : `【${cleanName}】${scTag ? `[${scTag}] ` : ''}消耗 MP ${effCost} — ${descText}`);
            return {
              left: `${cleanName}${scTag ? ` <small class="ink-dim">[${scTag}]</small>` : ''}`,
              right: rightHtml,
              title: fullDesc,
              desc: fullDesc,
              disabled: silencedBlock || !wReq.ok || actor.mp < effCost,
              disabledLog: silencedBlock ? `⊘ ${actor.name} 处于沉默状态，无法咏唱「${cleanName}」！` : '',
              onSelect: () => {
                if (sk.type === 3) {
                  // Authentic RM2K Switch Skill (e.g. ※予名之术 Skill 410, ※伊泰利尔的碎片 Skill 39)
                  cleanupAndResolve({ type: 'skill', skill: sk });
                } else if (sk.scope === 0) {
                  enterTargetMode((tIdx) => ({ type: 'skill', skill: sk, targetIdx: tIdx }), openSkillSublist, cleanName, this.isSureHitSkill(sk));
                } else if (sk.scope === 2) {
                  // Strictly Self-Only skill (e.g. 不屈 / 自我再生 / 气合)
                  cleanupAndResolve({ type: 'skill', skill: sk, targetActorId: actor.id });
                } else if (sk.scope === 3) {
                  // Single Ally skill (e.g. 急救 / 治愈术 / 苏生的秘仪 / 助力 / 光之障壁)
                  enterAllyTargetMode(
                    cleanName,
                    canRevive,
                    (allyId) => cleanupAndResolve({ type: 'skill', skill: sk, targetActorId: allyId }),
                    openSkillSublist
                  );
                } else {
                  cleanupAndResolve({ type: 'skill', skill: sk, targetIdx: this.selectedEnemyIdx });
                }
              }
            };
          }), null, { cols: 3 });
        };

        const openItemSublist = () => {
          const isBattleUsable = (it) => {
            if (!it) return false;
            if (it.type === 10 && it.occasionFieldOnly2 && !it.occasionFieldOnly && it.uses > 0) return true; // Battle Switch items (e.g. ●小麦粉)
            if (it.type !== 6 && it.type !== 9) return false;
            if (it.occasionFieldOnly || it.occasionFieldOnly2) return false;
            if (it.name && it.name.startsWith('○')) return false; // Food items (面包/鲜鱼汤/三明治) are field-only
            if (it.description && /战斗[时中].*(?:不能|无法)使用/.test(it.description)) return false;
            return true;
          };
          const inv = Object.entries(this.game.state.items)
            .filter(([, cnt]) => cnt > 0)
            .map(([id, cnt]) => {
              const item = this.game._dbGet('items', Number(id));
              const used = (item && (item.uses === undefined || item.uses > 0) && reservedItems) ? (reservedItems.get(item.id) || 0) : 0;
              const remain = Math.max(0, cnt - used);
              return { item, cnt, used, remain };
            })
            .filter((x) => isBattleUsable(x.item));
          openSublist('战斗可用道具', inv.map(({ item, cnt, used, remain }) => {
            const cleanName = this.game.formatDisplayName(item.name);
            const rawDesc = item.description || (item.type === 9 ? '战斗道具' : '回复道具');
            const shortDesc = rawDesc.length > 18 ? (rawDesc.slice(0, 17) + '…') : rawDesc;
            const exhausted = remain <= 0;
            const countBadge = exhausted ? '×0 (已选)' : (used > 0 ? `×${remain}/${cnt}` : `×${cnt}`);
            const descLine = exhausted
              ? `【${cleanName} 余量不足】本回合已有其他队友选择使用最后一份。`
              : (used > 0 ? `【${cleanName} 剩余×${remain}（本回合已预选${used}）】${rawDesc}` : `【${cleanName} ×${cnt}】${rawDesc}`);
            return {
              left: `${cleanName} <small class="ink-dim">${countBadge}</small>`,
              right: exhausted ? '本回合已预扣' : shortDesc,
              title: rawDesc,
              desc: descLine,
              disabled: exhausted,
              onSelect: () => {
                if (exhausted) return;
                if (item.type === 9 && item.skillId > 0) {
                  const sk = this.game._dbGet('skills', item.skillId);
                  if (sk && sk.scope === 0) {
                    enterTargetMode((tIdx) => ({ type: 'item', item, targetIdx: tIdx }), openItemSublist, cleanName, this.isSureHitSkill(sk));
                    return;
                  }
                  if (sk && sk.scope === 2) {
                    cleanupAndResolve({ type: 'item', item, targetActorId: actor.id });
                    return;
                  }
                  if (sk && sk.scope === 3) {
                    const canRevive = (sk.stateEffects || []).includes(1);
                    enterAllyTargetMode(
                      cleanName,
                      canRevive,
                      (allyId) => cleanupAndResolve({ type: 'item', item, targetActorId: allyId }),
                      openItemSublist
                    );
                    return;
                  }
                  cleanupAndResolve({ type: 'item', item, targetIdx: this.selectedEnemyIdx });
                  return;
                }
                if (item.type === 6 && !item.entireParty) {
                  const itemStates = item.stateSet || item.stateEffects || [];
                  const canRevive = itemStates.includes(1) || /苏生|复活|战斗不能/.test(item.description || '');
                  enterAllyTargetMode(
                    cleanName,
                    canRevive,
                    (allyId) => cleanupAndResolve({ type: 'item', item, targetActorId: allyId }),
                    openItemSublist
                  );
                  return;
                }
                cleanupAndResolve({ type: 'item', item, targetIdx: this.selectedEnemyIdx });
              }
            };
          }), null, { cols: 2 });
        };

        const addBtn = (label, onClick) => {
          const idx = cmdButtons.length;
          const b = document.createElement('button');
          b.className = 'battle-cmd-btn';
          b.type = 'button';
          b.textContent = label;
          b.onclick = () => {
            if (phase === 'cmd') { cmdIdx = idx; refreshFocus(); }
            window.RuinaAudio.playSE(this.game.getSystemSe('decision'), 65);
            onClick();
          };
          grid.appendChild(b);
          cmdButtons.push(b);
        };

        addBtn('⚔ 攻击', () => {
          const eqFx = this.game.getActorEquipEffects(actor);
          if (eqFx.attackAll) {
            cleanupAndResolve({ type: 'attack', targetIdx: -1 });
            return;
          }
          enterTargetMode((tIdx) => ({ type: 'attack', targetIdx: tIdx }), null, '攻击', !!eqFx.ignoreEvasion);
        });
        addBtn('✦ 特技/魔法', openSkillSublist);
        addBtn('⛨ 防御', () => cleanupAndResolve({ type: 'defend' }));
        addBtn('⚗ 道具', openItemSublist);
        if (this.canEscape) {
          addBtn('↶ 撤退', () => cleanupAndResolve({ type: 'escape' }));
        }
        if (canGoBack) {
          addBtn('↩ 返回', () => cleanupAndResolve({ type: 'back' }));
        }

        const onKey = (e) => {
          if (!this.active) return;
          const k = e.key;
          if (phase === 'cmd') {
            if (k === 'ArrowRight' || k === 'd' || k === 'D') {
              e.preventDefault(); e.stopPropagation();
              cmdIdx = (cmdIdx + 1) % cmdButtons.length;
              window.RuinaAudio.playSE(this.game.getSystemSe('cursor'), 50);
              refreshFocus();
            } else if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
              e.preventDefault(); e.stopPropagation();
              cmdIdx = (cmdIdx - 1 + cmdButtons.length) % cmdButtons.length;
              window.RuinaAudio.playSE(this.game.getSystemSe('cursor'), 50);
              refreshFocus();
            } else if (k === 'ArrowDown' || k === 's' || k === 'S') {
              e.preventDefault(); e.stopPropagation();
              cmdIdx = (cmdIdx + 3) < cmdButtons.length ? cmdIdx + 3 : cmdIdx % 3;
              window.RuinaAudio.playSE(this.game.getSystemSe('cursor'), 50);
              refreshFocus();
            } else if (k === 'ArrowUp' || k === 'w' || k === 'W') {
              e.preventDefault(); e.stopPropagation();
              cmdIdx = (cmdIdx - 3) >= 0 ? cmdIdx - 3 : Math.min(cmdButtons.length - 1, cmdIdx + 3);
              window.RuinaAudio.playSE(this.game.getSystemSe('cursor'), 50);
              refreshFocus();
            } else if (k === 'Tab' || k === 'e' || k === 'E') {
              e.preventDefault(); e.stopPropagation();
              cycleEnemy(1);
            } else if (k === 'q' || k === 'Q') {
              e.preventDefault(); e.stopPropagation();
              cycleEnemy(-1);
            } else if (k === 'Enter' || k === ' ' || k === 'z' || k === 'Z') {
              e.preventDefault(); e.stopPropagation();
              if (cmdButtons[cmdIdx]) cmdButtons[cmdIdx].click();
            }
          } else if (phase === 'target') {
            if (k === 'ArrowRight' || k === 'd' || k === 'D' || k === 'ArrowDown' || k === 's' || k === 'S') {
              e.preventDefault(); e.stopPropagation();
              cycleEnemy(1);
            } else if (k === 'ArrowLeft' || k === 'a' || k === 'A' || k === 'ArrowUp' || k === 'w' || k === 'W') {
              e.preventDefault(); e.stopPropagation();
              cycleEnemy(-1);
            } else if (k === 'Enter' || k === ' ' || k === 'z' || k === 'Z') {
              e.preventDefault(); e.stopPropagation();
              window.RuinaAudio.playSE(this.game.getSystemSe('decision'), 65);
              if (pendingActionBuilder) cleanupAndResolve(pendingActionBuilder(this.selectedEnemyIdx));
            } else if (k === 'Escape' || k === 'x' || k === 'X') {
              e.preventDefault(); e.stopPropagation();
              cancelTargetMode();
            }
          } else if (phase === 'sublist') {
            const len = subButtons.length;
            let activeCols = subCols;
            if (useDrawer && drawerGrid) {
              const tpl = window.getComputedStyle(drawerGrid).gridTemplateColumns || '';
              const tracks = tpl.trim().split(/\s+/).filter(Boolean).length;
              if (tracks > 0) activeCols = tracks;
            }
            if (k === 'ArrowRight' || k === 'd' || k === 'D') {
              if (len && activeCols > 1) {
                e.preventDefault(); e.stopPropagation();
                subIdx = (subIdx + 1) % len;
                window.RuinaAudio.playSE(this.game.getSystemSe('cursor'), 50);
                refreshFocus();
              }
            } else if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
              if (len && activeCols > 1) {
                e.preventDefault(); e.stopPropagation();
                subIdx = (subIdx - 1 + len) % len;
                window.RuinaAudio.playSE(this.game.getSystemSe('cursor'), 50);
                refreshFocus();
              }
            } else if (k === 'ArrowDown' || k === 's' || k === 'S') {
              e.preventDefault(); e.stopPropagation();
              if (len) {
                const next = subIdx + activeCols;
                subIdx = next < len ? next : (subIdx % activeCols);
                window.RuinaAudio.playSE(this.game.getSystemSe('cursor'), 50);
                refreshFocus();
              }
            } else if (k === 'ArrowUp' || k === 'w' || k === 'W') {
              e.preventDefault(); e.stopPropagation();
              if (len) {
                const prev = subIdx - activeCols;
                if (prev >= 0) {
                  subIdx = prev;
                } else {
                  const col = subIdx % activeCols;
                  const lastRowStart = Math.floor((len - 1) / activeCols) * activeCols;
                  subIdx = Math.min(len - 1, lastRowStart + col);
                }
                window.RuinaAudio.playSE(this.game.getSystemSe('cursor'), 50);
                refreshFocus();
              }
            } else if (k === 'Enter' || k === ' ' || k === 'z' || k === 'Z') {
              e.preventDefault(); e.stopPropagation();
              const curMeta = subItemsMeta[subIdx];
              if (curMeta && curMeta.disabled) {
                window.RuinaAudio.playSE(this.game.getSystemSe('buzzer'), 60);
                if (curMeta.disabledLog) this.setLog(curMeta.disabledLog);
              } else if (subButtons[subIdx]) {
                subButtons[subIdx].click();
              }
            } else if (k === 'Escape' || k === 'x' || k === 'X') {
              e.preventDefault(); e.stopPropagation();
              cancelSublist();
            }
          }
        };

        this._activePromptCleanup = abortPrompt;
        window.addEventListener('keydown', onKey, true);
        refreshFocus();
      });
    }

    pickEnemyAction(enemy) {
      const party = this.game.getPartyActors();
      const aliveEnemies = this.enemies.filter((e) => e.alive && !e.hidden).length;
      const partyHpPct = party.length
        ? Math.round((party.reduce((s, a) => s + a.hp, 0) / Math.max(1, party.reduce((s, a) => s + this.game.getActorStats(a.id).maxHp, 0))) * 100)
        : 100;
      const partyAvgLv = party.length
        ? Math.round(party.reduce((s, a) => s + a.level, 0) / party.length)
        : 1;
      const enHpPct = Math.round((enemy.hp / Math.max(1, enemy.maxHp)) * 100);
      const enSpPct = enemy.def.maxSp > 0 ? Math.round((enemy.sp / enemy.def.maxSp) * 100) : 100;

      const valid = (enemy.def.actions || []).filter((a) => {
        if (!a || a.rating <= 0) return false;
        // Check SP cost & Silence (#23) for skill actions
        if (a.kind === 1) {
          const sk = this.game._dbGet('skills', a.skillId);
          if (!sk || enemy.sp < (sk.spCost || 0)) return false;
          if (this.isSilenced(enemy) && this.isMagicSkill(sk)) return false;
        }
        // Evaluate authentic RM2000 conditionType
        const ct = a.conditionType || 0;
        const p1 = a.conditionParam1 || 0;
        const p2 = a.conditionParam2 || 0;
        if (ct === 1) return !!this.game.state.switches[p1];
        if (ct === 2) {
          // Turn condition: p1 + p2 * X (RM2K turn 0 = 1st turn or 1-based)
          if (p2 <= 0) return this.turn === Math.max(1, p1);
          return this.turn >= p1 && ((this.turn - p1) % p2 === 0);
        }
        if (ct === 3) return aliveEnemies >= p1 && aliveEnemies <= p2;
        if (ct === 4) return enHpPct >= p1 && enHpPct <= p2;
        if (ct === 5) return enSpPct >= p1 && enSpPct <= p2;
        if (ct === 6) return partyAvgLv >= p1 && partyAvgLv <= p2;
        if (ct === 7) return partyHpPct >= p1 && partyHpPct <= p2;
        return true;
      });
      if (valid.length === 0) return { kind: 0, basic: 0 };

      // Authentic RM2000 rating priority window: only actions within [maxRating - 9 .. maxRating] compete!
      const maxRating = valid.reduce((m, a) => Math.max(m, a.rating), 0);
      const floor = maxRating - 10;
      const pool = valid.filter((a) => a.rating > floor);
      const total = pool.reduce((s, a) => s + (a.rating - floor), 0);
      let roll = Math.random() * total;
      for (const a of pool) {
        roll -= (a.rating - floor);
        if (roll <= 0) return a;
      }
      return pool[0];
    }

    calcDamage(atk, defStat, power = 0, physRate = 20, magRate = 0, spi = 0, targetSpi = 0, variance = 4, ignoreDef = false) {
      let base;
      if (power === 0 && magRate === 0) {
        base = atk / 2 - (ignoreDef ? 0 : defStat / 4);
      } else {
        base = power + (atk * physRate) / 20 + (spi * magRate) / 40 - (ignoreDef ? 0 : (defStat * physRate) / 40 + (targetSpi * magRate) / 80);
      }
      base = Math.max(1, base);
      const spread = (variance / 20) * base;
      return Math.max(1, Math.round(base + (Math.random() * 2 - 1) * spread));
    }

    async applyAllySkillEffect(actor, stats, sk, targetActorId, cleanName, isItem = false) {
      const effCasterStats = this.getEffectiveHeroStats(actor);
      const party = this.game.getPartyActors();
      const canRevive = (sk.stateEffects || []).includes(1);
      let targets;
      if (sk.scope === 2) {
        // Strictly Self-Only (e.g. 不屈 / 自我再生 / 气合 / 举盾防御 / 狂战士)
        targets = [actor];
      } else if (sk.scope === 4) {
        // All Allies
        targets = party.filter((a) => canRevive ? true : a.hp > 0);
      } else {
        // Single Ally (scope === 3)
        let chosen = party.find((a) => a.id === targetActorId);
        if (!chosen || (chosen.hp <= 0 && !canRevive)) {
          chosen = party.filter((a) => a.hp > 0).sort((a, b) => a.hp - b.hp)[0] || actor;
        }
        targets = [chosen];
      }

      const amt = sk.power >= 999
        ? 9999
        : Math.max(1, (sk.power || 0) + Math.round((effCasterStats.spi * (sk.magicalRate || 0)) / 20));
      const hasStatBuff = !!(sk.affectAtk || sk.affectDef || sk.affectSpi || sk.affectAgi);
      const hasAttrBuff = !!(sk.affectAttrDefence && this.getShiftableSkillAttrs(sk).length > 0);

      const verb = isItem ? '使用了' : '施放了';
      const targetStr = sk.scope === 4 ? '我方全员' : (targets[0] ? targets[0].name : actor.name);
      this.setLog(`${actor.name} 对 ${targetStr} ${verb}「${cleanName}」！`);
      this.updateHeroVisual(actor.id);
      await this.pace(360);

      const notes = [];
      targets.forEach((t) => {
        if (!t) return;
        const ts = this.game.getActorStats(t.id);
        if (t.hp <= 0 && canRevive) {
          const newHp = sk.affectHp ? Math.min(ts.maxHp, Math.max(1, amt)) : Math.max(1, Math.round(ts.maxHp * 0.25));
          t.hp = newHp;
          t.states = (t.states || []).filter((sid) => sid !== 1 && !(sk.stateEffects || []).includes(sid));
          this.resetBattleBuffs(t);
          this.updateHeroVisual(t.id);
          this.popHeroDamage(t.id, `苏醒 +${newHp}`, 'heal');
          notes.push(`${t.name} 苏醒(+${newHp} HP)`);
          return;
        }
        if (t.hp <= 0) return;

        let poppedPrimary = false;
        const queuePop = (text, kind) => {
          if (!poppedPrimary) {
            this.popHeroDamage(t.id, text, kind);
            poppedPrimary = true;
          } else {
            setTimeout(() => {
              if (this.active) this.popHeroDamage(t.id, text, kind);
            }, 260);
          }
        };

        if (sk.affectHp) {
          const before = t.hp;
          const battleHealBlock = !isItem && t.battleAttrShifts && (t.battleAttrShifts[28] || 0) > 0;
          const cursedHeal = !isItem && this.game.hasHealCurse(t);
          if (battleHealBlock) {
            const effAmt = Math.floor(amt * 0.01);
            t.hp = Math.min(ts.maxHp, t.hp + effAmt);
            const gain = t.hp - before;
            queuePop(gain > 0 ? `禁疗 +${gain}` : '无法回复', 'resist');
            notes.push(`${t.name} ${gain > 0 ? `+${gain} HP(禁疗)` : '无法回复'}`);
          } else {
            const effAmt = cursedHeal ? Math.max(1, Math.round(amt * 0.5)) : amt;
            t.hp = Math.min(ts.maxHp, t.hp + effAmt);
            const gain = t.hp - before;
            queuePop(cursedHeal ? `诅咒 +${gain}` : `+${gain}`, 'heal');
            notes.push(`${t.name} +${gain} HP${cursedHeal ? '(诅咒减半)' : ''}`);
          }
        }
        if (sk.affectSp) {
          const before = t.mp;
          t.mp = Math.min(ts.maxMp, t.mp + amt);
          const gain = t.mp - before;
          queuePop(`+${gain} MP`, 'mp');
          notes.push(`${t.name} +${gain} MP`);
        }
        if (sk.stateEffects && sk.stateEffects.length && t.states && t.states.length) {
          const before = t.states.length;
          t.states = t.states.filter((sid) => !sk.stateEffects.includes(sid));
          if (t.states.length < before) {
            queuePop('异常解除', 'heal');
            notes.push(`${t.name} 异常解除`);
          }
        }
        if (hasStatBuff) {
          const res = this.applyStatModifiers(t, true, effCasterStats, sk, true);
          if (res.missed) {
            queuePop('未生效', 'resist');
            notes.push(`${t.name} 未生效`);
          } else if (res.applied.length > 0) {
            const allDoubled = res.applied.every((x) => x.isDoubled);
            const popTxt = allDoubled
              ? `${res.applied.map((x) => x.short).join('')}×2！`
              : (res.applied.length === 1
                ? `${res.applied[0].short}+${res.applied[0].diff}`
                : `${res.applied.map((x) => x.short).join('')}↑`);
            const logTxt = allDoubled
              ? `${res.applied.map((x) => x.short).join('/')}翻倍`
              : res.applied.map((x) => `${x.short}+${x.diff}`).join('/');
            queuePop(popTxt, 'buff');
            notes.push(`${t.name} ${logTxt}`);
          } else if (res.atLimit.length > 0) {
            const lbl = res.atLimit.map((x) => x.short).join('/');
            queuePop(`${lbl}已达上限`, 'resist');
            notes.push(`${t.name} ${lbl}已达上限`);
          }
        }
        if (hasAttrBuff) {
          const res = this.applyAttrDefenceShift(t, sk, +1);
          if (res.missed) {
            queuePop('未生效', 'resist');
            notes.push(`${t.name} 未生效`);
          } else if (res.changed.length > 0) {
            const normalIds = res.changed.filter((id) => id !== 28);
            const gotHealBlock = res.changed.includes(28);
            const parts = [];
            if (normalIds.length > 0) {
              const sTxt = this.formatAttrShortList(normalIds);
              queuePop(`耐:${sTxt}！`, 'buff');
              parts.push(`耐:${sTxt}`);
            }
            if (gotHealBlock) {
              if (normalIds.length === 0) queuePop('禁疗！', 'status');
              parts.push('无法回复');
            }
            notes.push(`${t.name} ${parts.join('·')}`);
          } else if (res.alreadyMax.length > 0) {
            const onlyHealBlock = res.alreadyMax.every((id) => id === 28);
            if (!onlyHealBlock) {
              queuePop('已有耐性', 'resist');
              notes.push(`${t.name} 已有耐性`);
            }
          }
        }
        this.updateHeroVisual(t.id);
      });

      window.RuinaAudio.playSE(sk.affectHp || sk.affectSp || canRevive ? '夞暅2' : '杺朄1', 68);
      if (notes.length) {
        this.setLog(`${actor.name} 的「${cleanName}」生效：${notes.join('，')}`);
      } else {
        this.setLog(`${actor.name} 的「${cleanName}」没有产生额外变化。`);
      }
      await this.pace(860);
    }

    async executeHeroAction(actor, act) {
      const stats = this.getEffectiveHeroStats(actor);
      if (act.type === 'defend') {
        actor.guarding = true;
        this.setLog(`${actor.name} 摆出防御架势！`);
        await this.pace(620);
        return;
      }
      if (act.type === 'item') {
        const it = act.item;
        const cleanName = this.game.formatDisplayName(it.name);
        if (this.game.getItemCount(it.id) <= 0) {
          this.setLog(`${actor.name} 试图使用「${cleanName}」，但行囊里已经没有了！`);
          window.RuinaAudio.playSE(this.game.getSystemSe('buzzer'), 60);
          await this.pace(680);
          return;
        }
        if (it.uses === undefined || it.uses > 0) {
          this.game.changeItem(it.id, -1);
        }
        // Authentic RM2K Battle Switch Item (type === 10 && occasionFieldOnly2, e.g. ●小麦粉 -> SW[42])
        if (it.type === 10 && it.occasionFieldOnly2) {
          this.setLog(`${actor.name} 使用了「${cleanName}」！`);
          window.RuinaAudio.playSE('杺朄1', 68);
          await this.pace(520);
          if (it.switchId && it.switchId > 0) {
            this.game.state.switches[it.switchId] = true;
            const handled = await this.evaluateTroopPages('afterAction');
            if (!this.active) return;
            if (!handled) {
              this.setLog('但是，似乎没有起到特别的效果……');
              await this.pace(640);
            }
          }
          return;
        }
        if (it.type === 9 && it.skillId > 0) {
          const sk = this.game._dbGet('skills', it.skillId);
          if (sk && sk.scope < 2) {
            const sureHitItem = this.isSureHitSkill(sk);
            const targets = sk.scope === 1
              ? this.enemies.filter((e) => e.alive && !e.hidden)
              : [this.enemies[act.targetIdx]?.alive && !this.enemies[act.targetIdx]?.hidden
                  ? this.enemies[act.targetIdx]
                  : (this.enemies.find((e) => e.alive && !e.hidden && !this.isInvisibleEnemy(e)) || (sureHitItem ? this.enemies.find((e) => e.alive && !e.hidden) : null))
                ].filter(Boolean);
            if (targets.length === 0 || (sk.scope === 0 && !sureHitItem && this.isInvisibleEnemy(targets[0]))) {
              this.setLog(`${actor.name} 投掷了「${cleanName}」，但无法捕捉不可视的身影，落空了！`);
              window.RuinaAudio.playSE(this.game.getSystemSe('buzzer'), 55);
              await this.pace(700);
              return;
            }
            this.setLog(`${actor.name} 投掷了「${cleanName}」！`);
            await this.pace(400);
            const hasStates = Array.isArray(sk.stateEffects) && sk.stateEffects.length > 0;
            const hasStatDebuff = !!(sk.affectAtk || sk.affectDef || sk.affectSpi || sk.affectAgi);
            const hasAttrDebuff = !!(sk.affectAttrDefence && this.getShiftableSkillAttrs(sk).length > 0);
            const dealsDamage = sk.affectHp !== false;
            window.RuinaAudio.playSE(dealsDamage ? '懪寕1' : '杺朄1', 72);
            const hits = [];
            const fallen = [];
            for (const en of targets) {
              const enStats = this.getEffectiveEnemyStats(en);
              if (dealsDamage) {
                const attrMult = this.getEnemyAttrDamageMult(en, sk.attributeEffects);
                const rawDmg = Math.max(10, this.calcDamage(stats.atk, enStats.def, sk.power || 28, sk.physicalRate || 0, sk.magicalRate || 3, stats.spi, enStats.spi, sk.variance || 4, sk.ignoreDefense));
                const dmg = attrMult <= 0 ? 0 : Math.max(1, Math.round(rawDmg * attrMult));
                en.hp = Math.max(0, en.hp - dmg);
                if (en.hp <= 0) { en.alive = false; fallen.push(en.displayName); }
                this.popDamage(en.idx, dmg === 0 ? '无效！' : (attrMult > 1 ? `弱点 -${dmg}` : (attrMult < 1 ? `耐性 -${dmg}` : `-${dmg}`)), dmg === 0 ? 'resist' : 'dmg');
                hits.push(dmg === 0 ? `${en.displayName} 无效` : `${en.displayName} -${dmg}${attrMult > 1 ? '(弱点!)' : (attrMult < 1 ? '(耐性)' : '')}`);
                if (en.alive && dmg > 0 && hasStates) {
                  const inflicted = this.tryInflictStates(en, false, sk.stateEffects, sk.hit || 85, stats.spi, enStats.spi);
                  if (inflicted.length) hits.push(`${en.displayName} ${inflicted.map((m) => m.label).join('/')}`);
                }
                if (en.alive && hasStatDebuff) {
                  const sRes = this.applyStatModifiers(en, false, stats, sk, false);
                  if (sRes.applied.length) hits.push(`${en.displayName} ${sRes.applied.map((x) => `${x.short}${x.diff}`).join('/')}`);
                }
                if (en.alive && hasAttrDebuff) {
                  const aRes = this.applyAttrDefenceShift(en, sk, -1);
                  if (aRes.changed.length) hits.push(`${en.displayName} 弱:${this.formatAttrShortList(aRes.changed)}`);
                }
                this.updateEnemyVisual(en.idx);
              } else {
                const subNotes = [];
                if (hasStates) {
                  const inflicted = this.tryInflictStates(en, false, sk.stateEffects, sk.hit || 90, stats.spi, enStats.spi);
                  if (inflicted.length) {
                    const lbl = inflicted.map((m) => m.label).join('/');
                    this.popDamage(en.idx, `${lbl}！`, 'status');
                    subNotes.push(`陷入${lbl}`);
                  }
                }
                if (hasStatDebuff) {
                  const sRes = this.applyStatModifiers(en, false, stats, sk, false);
                  if (sRes.applied.length) {
                    const lbl = sRes.applied.map((x) => `${x.short}${x.diff}`).join('/');
                    this.popDamage(en.idx, lbl, 'weak');
                    subNotes.push(lbl);
                  }
                }
                if (hasAttrDebuff) {
                  const aRes = this.applyAttrDefenceShift(en, sk, -1);
                  if (aRes.changed.length) {
                    const lbl = this.formatAttrShortList(aRes.changed);
                    this.popDamage(en.idx, `弱:${lbl}！`, 'weak');
                    subNotes.push(`耐性下降(${lbl})`);
                  }
                }
                if (subNotes.length) {
                  hits.push(`${en.displayName} ${subNotes.join('·')}`);
                } else {
                  this.popDamage(en.idx, '抵抗', 'resist');
                  hits.push(`${en.displayName} 抵抗`);
                }
                this.updateEnemyVisual(en.idx);
              }
            }
            this.setLog(`「${cleanName}」生效：${hits.join('，')}`);
            await this.pace(860);
            if (fallen.length) {
              this.setLog(`✦ ${fallen.join('、')} 倒下了！`);
              await this.pace(620);
            }
            return;
          }
          if (sk && sk.scope >= 2) {
            await this.applyAllySkillEffect(actor, stats, sk, act.targetActorId, cleanName, true);
            return;
          }
        }
        const party = this.game.getPartyActors();
        const itemStates = it.stateSet || it.stateEffects || [];
        const canRevive = itemStates.includes(1) || /苏生|复活|战斗不能/.test(it.description || '');
        let targets;
        if (it.entireParty) {
          targets = party.filter((a) => canRevive ? true : a.hp > 0);
        } else {
          let chosen = party.find((a) => a.id === act.targetActorId);
          if (!chosen || (chosen.hp <= 0 && !canRevive)) {
            chosen = party.find((a) => a.hp > 0) || actor;
          }
          targets = [chosen];
        }
        const targetText = it.entireParty ? '全员' : (targets[0] ? targets[0].name : actor.name);
        this.setLog(`${actor.name} 对 ${targetText} 使用了「${cleanName}」！`);
        await this.pace(340);
        const notes = [];
        targets.forEach((t) => {
          const ts = this.game.getActorStats(t.id);
          const healHp = (it.recoverHp || 0) + Math.round((ts.maxHp * (it.recoverHpRate || 0)) / 100);
          const healSp = (it.recoverSp || 0) + Math.round((ts.maxMp * (it.recoverSpRate || 0)) / 100);
          let poppedPrimary = false;
          const queuePop = (text, kind) => {
            if (!poppedPrimary) {
              this.popHeroDamage(t.id, text, kind);
              poppedPrimary = true;
            } else {
              setTimeout(() => { if (this.active) this.popHeroDamage(t.id, text, kind); }, 260);
            }
          };
          if (t.hp <= 0 && canRevive) {
            const revivedHp = Math.max(1, healHp || Math.round(ts.maxHp * 0.25));
            t.hp = Math.min(ts.maxHp, revivedHp);
            t.states = (t.states || []).filter((s) => s !== 1);
            queuePop(`苏醒 +${t.hp}`, 'heal');
            notes.push(`${t.name} 苏醒(+${t.hp} HP)`);
            if (healSp > 0) {
              const beforeMp = t.mp;
              t.mp = Math.min(ts.maxMp, t.mp + healSp);
              const gainMp = t.mp - beforeMp;
              if (gainMp > 0) {
                queuePop(`+${gainMp} MP`, 'mp');
                notes.push(`${t.name} +${gainMp} MP`);
              }
            }
          } else {
            if (healHp > 0) {
              const before = t.hp;
              t.hp = Math.min(ts.maxHp, t.hp + healHp);
              const gain = t.hp - before;
              queuePop(`+${gain}`, 'heal');
              notes.push(`${t.name} +${gain} HP`);
            }
            if (healSp > 0) {
              const before = t.mp;
              t.mp = Math.min(ts.maxMp, t.mp + healSp);
              const gain = t.mp - before;
              queuePop(`+${gain} MP`, 'mp');
              notes.push(`${t.name} +${gain} MP`);
            }
          }
          if (itemStates.length && t.states && t.states.length) {
            const before = t.states.length;
            t.states = t.states.filter((s) => !itemStates.includes(s));
            if (t.states.length < before) {
              if (t.stateTurns) {
                itemStates.forEach((sid) => { delete t.stateTurns[sid]; });
              }
              queuePop('异常解除', 'heal');
              notes.push(`${t.name} 异常解除`);
            }
          }
          this.updateHeroVisual(t.id);
        });
        window.RuinaAudio.playSE('夞暅2', 65);
        if (notes.length) {
          this.setLog(`「${cleanName}」生效：${notes.join('，')}`);
        }
        await this.pace(860);
        return;
      }
      if (act.type === 'skill') {
        const sk = act.skill;
        const cleanName = this.game.formatDisplayName(sk.name);
        if (this.isSilenced(actor) && this.isMagicSkill(sk)) {
          window.RuinaAudio.playSE(this.game.getSystemSe('buzzer'), 60);
          this.popHeroDamage(actor.id, '沉默！', 'status');
          this.setLog(`⊘ ${actor.name} 处于沉默状态，无法咏唱「${cleanName}」！`);
          await this.pace(720);
          return;
        }
        const effCost = this.game.getSkillSpCost(actor, sk);
        if (actor.mp < effCost) {
          this.setLog(`${actor.name} 的 MP 不足，无法发动「${cleanName}」！`);
          await this.pace(680);
          return;
        }
        actor.mp -= effCost;
        this.updateHeroVisual(actor.id);
        // Authentic RM2K Switch Skill (type === 3: e.g. ※予名之术 Skill 410 / ※伊泰利尔的碎片 Skill 39)
        if (sk.type === 3) {
          const msg1 = sk.usingMsg1 ? `${actor.name} ${sk.usingMsg1}` : `${actor.name} 发动了「${cleanName}」！`;
          this.setLog(msg1);
          window.RuinaAudio.playSE('杺朄1', 72);
          await this.pace(780);
          if (sk.usingMsg2) {
            this.setLog(sk.usingMsg2);
            await this.pace(720);
          }
          if (sk.id === 39) {
            // ※伊泰利尔的碎片: cure all states and revive/restore full party
            this.game.getPartyActors().forEach((p) => {
              const ps = this.game.getActorStats(p.id);
              const wasKo = p.hp <= 0;
              p.hp = ps.maxHp;
              p.states = [];
              this.popHeroDamage(p.id, wasKo ? '苏生全愈' : '异常全愈', 'heal');
              this.updateHeroVisual(p.id);
            });
            window.RuinaAudio.playSE('夞暅2', 75);
            await this.pace(760);
          }
          if (sk.switchId && sk.switchId > 1) {
            this.game.state.switches[sk.switchId] = true;
            const handled = await this.runTroopSwitchEvent(sk.switchId);
            if (!this.active) return;
            if (!handled) {
              this.game.state.switches[sk.switchId] = false;
              if (sk.id !== 39) {
                this.setLog('但是，什么也没有发生……');
                await this.pace(760);
              }
            }
          }
          return;
        }
        // Scope: 0=1 enemy, 1=all enemies, 2=self ONLY, 3=1 ally, 4=all allies
        if (sk.scope >= 2) {
          await this.applyAllySkillEffect(actor, stats, sk, act.targetActorId, cleanName, false);
          return;
        }
        const sureHit = this.isSureHitSkill(sk);
        const targets = sk.scope === 1
          ? this.enemies.filter((e) => e.alive && !e.hidden)
          : [this.enemies[act.targetIdx]?.alive && !this.enemies[act.targetIdx]?.hidden
              ? this.enemies[act.targetIdx]
              : (this.enemies.find((e) => e.alive && !e.hidden && !this.isInvisibleEnemy(e)) || (sureHit ? this.enemies.find((e) => e.alive && !e.hidden) : null))
            ].filter(Boolean);
        if (targets.length === 0 || (sk.scope === 0 && !sureHit && this.isInvisibleEnemy(targets[0]))) {
          this.setLog(`${actor.name} 发动了「${cleanName}」，但无法捕捉不可视的身影，攻击落空了！`);
          window.RuinaAudio.playSE(this.game.getSystemSe('buzzer'), 55);
          await this.pace(720);
          return;
        }
        this.setLog(`${actor.name} 发动了「${cleanName}」！`);
        await this.pace(420);
        const hasStates = Array.isArray(sk.stateEffects) && sk.stateEffects.length > 0;
        const hasStatDebuff = !!(sk.affectAtk || sk.affectDef || sk.affectSpi || sk.affectAgi);
        const hasAttrDebuff = !!(sk.affectAttrDefence && this.getShiftableSkillAttrs(sk).length > 0);
        const dealsDamage = sk.affectHp !== false;
        const isPhysicalSkill = (sk.physicalRate || 0) > 0 && (sk.physicalRate || 0) >= (sk.magicalRate || 0);
        if (!dealsDamage || !isPhysicalSkill) {
          window.RuinaAudio.playSE((!dealsDamage || sk.magicalRate > sk.physicalRate) ? '杺朄1' : '懪寕2', 74);
        }
        const hits = [];
        const fallen = [];
        let anySkillHit = false;
        for (const en of targets) {
          const enStats = this.getEffectiveEnemyStats(en);
          if (dealsDamage) {
            if (isPhysicalSkill && this.rollPhysicalMiss(actor, sureHit, true)) {
              window.RuinaAudio.playSE('夞旔1', 60);
              this.popDamage(en.idx, '未命中！', 'resist');
              hits.push(`${en.displayName} 未命中(命中↓)`);
              continue;
            }
            if (isPhysicalSkill && !anySkillHit) {
              window.RuinaAudio.playSE('懪寕2', 74);
            }
            anySkillHit = true;
            const attrMult = this.getEnemyAttrDamageMult(en, sk.attributeEffects);
            const rawDmg = this.calcDamage(stats.atk, enStats.def, sk.power || 12, sk.physicalRate || 0, sk.magicalRate || 4, stats.spi, enStats.spi, sk.variance || 4, sk.ignoreDefense);
            const dmg = attrMult <= 0 ? 0 : Math.max(1, Math.round(rawDmg * attrMult));
            en.hp = Math.max(0, en.hp - dmg);
            if (en.hp <= 0) { en.alive = false; fallen.push(en.displayName); }
            this.popDamage(en.idx, dmg === 0 ? '无效！' : (attrMult > 1 ? `弱点 -${dmg}` : (attrMult < 1 ? `耐性 -${dmg}` : `-${dmg}`)), dmg === 0 ? 'resist' : 'dmg');
            let hitNote = dmg === 0 ? `${en.displayName} 无效` : `${en.displayName} -${dmg}${attrMult > 1 ? '(弱点!)' : (attrMult < 1 ? '(耐性)' : '')}`;
            if (sk.absorbDamage && dmg > 0 && actor.hp > 0) {
              const beforeHp = actor.hp;
              actor.hp = Math.min(stats.maxHp, actor.hp + dmg);
              const drain = actor.hp - beforeHp;
              if (drain > 0) {
                this.popHeroDamage(actor.id, `吸收 +${drain}`, 'heal');
                this.updateHeroVisual(actor.id);
                hitNote += `(吸收+${drain})`;
              }
            }
            if (en.alive && dmg > 0) {
              const woke = this.tryWakeOnHit(en, false);
              if (woke) hitNote += '(清醒)';
            }
            hits.push(hitNote);
            if (en.alive) {
              if (hasStates) {
                const inflicted = this.tryInflictStates(en, false, sk.stateEffects, sk.hit || 85, stats.spi, enStats.spi);
                if (inflicted.length) hits.push(`${en.displayName} ${inflicted.map((m) => m.label).join('/')}`);
              }
              if (hasStatDebuff) {
                const sRes = this.applyStatModifiers(en, false, stats, sk, false);
                if (sRes.applied.length) {
                  const lbl = sRes.applied.map((x) => `${x.short}${x.diff}`).join('/');
                  this.popDamage(en.idx, lbl, 'weak');
                  hits.push(`${en.displayName} ${lbl}`);
                }
              }
              if (hasAttrDebuff) {
                const aRes = this.applyAttrDefenceShift(en, sk, -1);
                if (aRes.changed.length) {
                  const lbl = this.formatAttrShortList(aRes.changed);
                  this.popDamage(en.idx, `弱:${lbl}！`, 'weak');
                  hits.push(`${en.displayName} 耐性下降(${lbl})`);
                }
              }
            }
            this.updateEnemyVisual(en.idx);
          } else {
            const subNotes = [];
            let anyPop = false;
            const queueEnPop = (text, kind) => {
              if (!anyPop) {
                this.popDamage(en.idx, text, kind);
                anyPop = true;
              } else {
                setTimeout(() => {
                  if (this.active) this.popDamage(en.idx, text, kind);
                }, 260);
              }
            };
            if (sk.affectSp) {
              const spDmg = this.calcSkillBuffAmount(stats, sk);
              const beforeSp = en.sp || 0;
              en.sp = Math.max(0, beforeSp - spDmg);
              const lostSp = beforeSp - en.sp;
              queueEnPop(`MP -${lostSp}`, 'mp');
              subNotes.push(`MP-${lostSp}`);
            }
            if (hasStates) {
              const inflicted = this.tryInflictStates(en, false, sk.stateEffects, sk.hit || 90, stats.spi, enStats.spi);
              if (inflicted.length) {
                const lbl = inflicted.map((m) => m.label).join('/');
                queueEnPop(`${lbl}！`, 'status');
                subNotes.push(`陷入${lbl}`);
              }
            }
            if (hasStatDebuff) {
              const sRes = this.applyStatModifiers(en, false, stats, sk, false);
              if (sRes.applied.length) {
                const lbl = sRes.applied.map((x) => `${x.short}${x.diff}`).join('/');
                queueEnPop(lbl, 'weak');
                subNotes.push(lbl);
              } else if (sRes.atLimit.length && !sRes.missed) {
                const lbl = sRes.atLimit.map((x) => x.short).join('/');
                subNotes.push(`${lbl}已达下限`);
              }
            }
            if (hasAttrDebuff) {
              const aRes = this.applyAttrDefenceShift(en, sk, -1);
              if (aRes.changed.length) {
                const lbl = this.formatAttrShortList(aRes.changed);
                queueEnPop(`弱:${lbl}！`, 'weak');
                subNotes.push(`耐性下降(${lbl})`);
              } else if (aRes.alreadyMax.length && !aRes.missed) {
                subNotes.push('耐性已至最低');
              }
            }
            if (subNotes.length) {
              hits.push(`${en.displayName} ${subNotes.join('·')}`);
            } else {
              this.popDamage(en.idx, '抵抗', 'resist');
              hits.push(`${en.displayName} 抵抗`);
            }
            this.updateEnemyVisual(en.idx);
          }
        }
        if (dealsDamage && !anySkillHit) {
          this.setLog(`${actor.name} 因命中降低，「${cleanName}」落空了！（${hits.join('，')}）`);
        } else {
          this.setLog(`${actor.name} 的「${cleanName}」生效：${hits.join('，')}`);
        }
        await this.pace(880);
        if (fallen.length) {
          this.setLog(`✦ ${fallen.join('、')} 倒下了！`);
          await this.pace(640);
        }
        return;
      }

      // Normal physical attack (honors authentic RM2K weapon flags: spCost, attackAll, dualAttack, criticalHit, stateSet)
      const eqFx = this.game.getActorEquipEffects(actor);
      let targets = [];
      if (eqFx.attackAll) {
        targets = this.enemies.filter((e) => e.alive && !e.hidden);
      } else {
        let target = this.enemies[act.targetIdx];
        if (!target || !target.alive || target.hidden) {
          target = this.enemies.find((e) => e.alive && !e.hidden && !this.isInvisibleEnemy(e))
            || (eqFx.ignoreEvasion ? this.enemies.find((e) => e.alive && !e.hidden) : null);
        }
        if (target && !eqFx.ignoreEvasion && this.isInvisibleEnemy(target)) {
          this.setLog(`${actor.name} 挥出了攻击，但眼前空无一物，完全落空了！`);
          window.RuinaAudio.playSE(this.game.getSystemSe('buzzer'), 55);
          await this.pace(720);
          return;
        }
        if (target) targets = [target];
      }
      if (targets.length === 0) return;

      // Weapon MP cost (e.g. 夜母之剑 534: 4 MP, halved to 2 MP if wearing a halfSpCost Secret Stone / Moonstone)
      let curseNote = '';
      if (eqFx.weaponSpCost > 0) {
        const wCost = eqFx.halfSpCost ? Math.floor((eqFx.weaponSpCost + 1) / 2) : eqFx.weaponSpCost;
        if (actor.mp >= wCost) {
          actor.mp -= wCost;
          curseNote = `（武器消耗 ${wCost} MP）`;
        } else {
          const drain = Math.max(1, Math.round(stats.maxHp * 0.05));
          actor.hp = Math.max(1, actor.hp - drain);
          this.popHeroDamage(actor.id, `反噬 -${drain}`, 'status');
          curseNote = `（魔剑反噬 -${drain} HP）`;
        }
        this.updateHeroVisual(actor.id);
      }

      const swingCount = eqFx.dualAttack ? 2 : 1;
      const critChance = Math.min(0.65, 0.08 + (eqFx.weaponCritBonus || 0) / 100);
      const targetDesc = eqFx.attackAll ? '敌方全体' : targets[0].displayName;
      this.setLog(act.announceText ? `${act.announceText}${curseNote}` : `${actor.name} 向 ${targetDesc} 发起${eqFx.dualAttack ? '二回连续' : ''}攻击！${curseNote}`);
      await this.pace(340);

      const hitNotes = [];
      const fallen = [];
      let landedCount = 0;
      for (let swing = 0; swing < swingCount; swing++) {
        const liveTargets = eqFx.attackAll
          ? this.enemies.filter((e) => e.alive && !e.hidden)
          : [targets[0] && targets[0].alive && !targets[0].hidden
              ? targets[0]
              : (this.enemies.find((e) => e.alive && !e.hidden && !this.isInvisibleEnemy(e)) || (eqFx.ignoreEvasion ? this.enemies.find((e) => e.alive && !e.hidden) : null))
            ].filter(Boolean);
        if (liveTargets.length === 0) break;
        if (swing > 0) await this.pace(260);
        const weaponAttrs = Array.from(this.game.getActorWeaponAttributes(actor));
        for (const t of liveTargets) {
          if (this.rollPhysicalMiss(actor, !!eqFx.ignoreEvasion, false)) {
            window.RuinaAudio.playSE('夞旔1', 60);
            this.popDamage(t.idx, '未命中！', 'resist');
            hitNotes.push(`${t.displayName} 未命中(命中↓)`);
            continue;
          }
          landedCount++;
          const tStats = this.getEffectiveEnemyStats(t);
          const attrMult = this.getEnemyAttrDamageMult(t, weaponAttrs);
          let rawDmg = this.calcDamage(stats.atk, tStats.def);
          const isCrit = Math.random() < critChance;
          if (isCrit) rawDmg = Math.round(rawDmg * 1.8);
          if (t.guarding) rawDmg = Math.max(1, Math.round(rawDmg * 0.5));
          const dmg = attrMult <= 0 ? 0 : Math.max(1, Math.round(rawDmg * attrMult));
          t.hp = Math.max(0, t.hp - dmg);
          if (t.hp <= 0) { t.alive = false; if (!fallen.includes(t.displayName)) fallen.push(t.displayName); }
          window.RuinaAudio.playSE(isCrit ? '懪寕2' : '懪寕1', isCrit ? 78 : 72);
          const popTxt = dmg === 0 ? '无效！' : (isCrit ? `会心 -${dmg}!` : (attrMult > 1 ? `弱点 -${dmg}` : (attrMult < 1 ? `耐性 -${dmg}` : `-${dmg}`)));
          this.popDamage(t.idx, popTxt, dmg === 0 ? 'resist' : 'dmg');
          let note = dmg === 0 ? `${t.displayName} 无效` : `${t.displayName} -${dmg}${isCrit ? '(会心!)' : ''}${attrMult > 1 ? '(弱点!)' : (attrMult < 1 ? '(耐性)' : '')}`;
          if (t.alive && dmg > 0) {
            const woke = this.tryWakeOnHit(t, false);
            if (woke) note += '(清醒)';
            for (const ws of eqFx.weaponStateInflicts) {
              const inf = this.tryInflictStates(t, false, ws.stateSet, ws.chance, stats.spi, tStats.spi);
              if (inf.length) {
                const lbl = inf.map((m) => m.label).join('/');
                this.popDamage(t.idx, `${lbl}！`, 'status');
                note += `·${lbl}`;
              }
            }
          }
          this.updateEnemyVisual(t.idx);
          hitNotes.push(note);
        }
      }
      if (landedCount === 0) {
        this.setLog(`${actor.name} 视线模糊，攻击落空了！（命中降低）`);
      } else if (landedCount < hitNotes.length) {
        this.setLog(`${actor.name} 的攻击：${hitNotes.join('，')}`);
      } else {
        this.setLog(`${actor.name} 命中：${hitNotes.join('，')}`);
      }
      await this.pace(840);
      if (fallen.length) {
        this.setLog(`✦ ${fallen.join('、')} 倒下了！`);
        await this.pace(640);
      }
    }

    async executeConfusedHeroAction(actor) {
      const conf = this.getConfuseState(actor);
      const confLabel = (conf && conf.meta && conf.meta.label) || '混乱';
      const isCharm = !!(conf && conf.sid === 18);
      const eqFx = this.game.getActorEquipEffects(actor);
      const otherAllies = this.game.getPartyActors().filter((a) => a.hp > 0 && a.id !== actor.id);
      const selectableEnemies = this.enemies.filter((e) => e.alive && !e.hidden && (eqFx.ignoreEvasion || !this.isInvisibleEnemy(e)));

      let hitAllySide = false;
      if (otherAllies.length > 0 && selectableEnemies.length > 0) {
        hitAllySide = Math.random() < (isCharm ? 0.70 : 0.55);
      } else if (otherAllies.length > 0) {
        hitAllySide = true;
      } else if (selectableEnemies.length > 0) {
        hitAllySide = Math.random() < 0.45;
      } else {
        hitAllySide = true;
      }

      this.popHeroDamage(actor.id, `${confLabel}！`, 'status');

      if (!hitAllySide && selectableEnemies.length > 0) {
        const target = selectableEnemies[Math.floor(Math.random() * selectableEnemies.length)];
        await this.executeHeroAction(actor, {
          type: 'attack',
          targetIdx: target.idx,
          announceText: `🌀 ${actor.name} 陷入${confLabel}，胡乱向 ${eqFx.attackAll ? '敌方全体' : target.displayName} 发起攻击！`
        });
        return;
      }

      const target = otherAllies.length > 0
        ? otherAllies[Math.floor(Math.random() * otherAllies.length)]
        : actor;
      const isSelf = target.id === actor.id;
      const stats = this.getEffectiveHeroStats(actor);
      const tStats = this.getEffectiveHeroStats(target);
      const tFx = this.game.getActorEquipEffects(target);

      this.setLog(isSelf
        ? `🌀 ${actor.name} 陷入${confLabel}，失控地挥舞武器误伤了自己！`
        : `🌀 ${actor.name} 陷入${confLabel}，失控地向队友 ${target.name} 发起攻击！`);
      await this.pace(380);

      if (this.rollPhysicalMiss(actor, !!eqFx.ignoreEvasion, false)) {
        window.RuinaAudio.playSE('夞旔1', 65);
        this.popHeroDamage(target.id, '未命中！', 'resist');
        this.setLog(`${actor.name} 因命中降低，失控的攻击落空了！`);
        await this.pace(720);
        return;
      }
      if (!isSelf && !eqFx.ignoreEvasion && tFx.raiseEvasion && Math.random() < 0.25) {
        window.RuinaAudio.playSE('夞旔1', 65);
        this.popHeroDamage(target.id, '回避！', 'resist');
        this.setLog(`${target.name} 灵巧地闪开了 ${actor.name} 失控的攻击！`);
        await this.pace(720);
        return;
      }

      const weaponAttrs = Array.from(this.game.getActorWeaponAttributes(actor));
      const attrMult = this.game.getActorAttrDamageMult(target, weaponAttrs);
      let rawDmg = this.calcDamage(stats.atk, tStats.def);
      if (!isSelf && target.guarding) rawDmg = Math.max(1, Math.round(rawDmg * 0.5));
      const dmg = attrMult <= 0 ? 0 : Math.max(1, Math.round(rawDmg * attrMult));
      target.hp = Math.max(0, target.hp - dmg);
      if (target.hp <= 0) this.onHeroKO(target);
      window.RuinaAudio.playSE('僟儊乕僕1', 72);
      this.popHeroDamage(target.id, dmg === 0 ? '无效！' : `-${dmg}`, dmg === 0 ? 'resist' : 'dmg');
      const woke = (target.hp > 0 && dmg > 0) ? this.tryWakeOnHit(target, true) : false;
      this.updateHeroVisual(target.id);
      this.setLog(dmg === 0
        ? `${actor.name} 失控击中了${isSelf ? '自己' : target.name}，但攻击无效！`
        : `${actor.name} 失控击中了${isSelf ? '自己' : target.name}，造成 ${dmg} 点伤害${(!isSelf && target.guarding) ? '（防御减伤）' : ''}${woke ? '（受到冲击清醒了！）' : '！'}`);
      await this.pace(840);
      if (target.hp <= 0) {
        this.setLog(`✖ ${target.name} 陷入战斗不能！`);
        await this.pace(680);
      }
    }

    async executeBerserkHeroAction(actor) {
      const eqFx = this.game.getActorEquipEffects(actor);
      const selectableEnemies = this.enemies.filter((e) => e.alive && !e.hidden && (eqFx.ignoreEvasion || !this.isInvisibleEnemy(e)));
      this.popHeroDamage(actor.id, '狂怒！', 'status');
      if (selectableEnemies.length === 0) {
        window.RuinaAudio.playSE(this.game.getSystemSe('buzzer'), 55);
        this.setLog(`💢 ${actor.name} 陷入狂怒，胡乱挥舞武器却无法锁定不可视的敌人！`);
        await this.pace(720);
        return;
      }
      const target = selectableEnemies[Math.floor(Math.random() * selectableEnemies.length)];
      await this.executeHeroAction(actor, {
        type: 'attack',
        targetIdx: target.idx,
        announceText: `💢 ${actor.name} 陷入狂怒，不顾一切地冲向 ${eqFx.attackAll ? '敌方全体' : target.displayName}！`
      });
    }

    async executeConfusedEnemyAction(enemy) {
      const conf = this.getConfuseState(enemy);
      const confLabel = (conf && conf.meta && conf.meta.label) || '混乱';
      const otherEnemies = this.enemies.filter((e) => e.alive && !e.hidden && e.idx !== enemy.idx);
      const aliveHeroes = this.game.getPartyActors().filter((a) => a.hp > 0);

      let hitEnemySide = false;
      if (otherEnemies.length > 0 && aliveHeroes.length > 0) {
        hitEnemySide = Math.random() < 0.60;
      } else if (otherEnemies.length > 0) {
        hitEnemySide = true;
      } else if (aliveHeroes.length > 0) {
        hitEnemySide = Math.random() < 0.50;
      } else {
        return;
      }

      this.popDamage(enemy.idx, `${confLabel}！`, 'status');

      if (!hitEnemySide && aliveHeroes.length > 0) {
        await this.executeEnemyAction(enemy, {
          kind: 0,
          basic: 0,
          customPrefix: `🌀 ${enemy.displayName} 陷入${confLabel}，`
        });
        return;
      }

      const target = otherEnemies.length > 0
        ? otherEnemies[Math.floor(Math.random() * otherEnemies.length)]
        : enemy;
      const isSelf = target.idx === enemy.idx;
      const enStats = this.getEffectiveEnemyStats(enemy);
      const tStats = this.getEffectiveEnemyStats(target);
      const chargeMult = enemy.charged ? 1.85 : 1.0;
      enemy.charged = false;

      this.setLog(isSelf
        ? `🌀 ${enemy.displayName} 陷入${confLabel}，胡乱伤到了自己！`
        : `🌀 ${enemy.displayName} 陷入${confLabel}，失控地扑向了同伴 ${target.displayName}！`);
      await this.pace(380);

      if (this.rollPhysicalMiss(enemy, false, false)) {
        window.RuinaAudio.playSE('夞旔1', 60);
        this.popDamage(target.idx, '未命中！', 'resist');
        this.setLog(`${enemy.displayName} 因命中降低，失控的攻击落空了！`);
        await this.pace(720);
        return;
      }

      let dmg = Math.max(1, Math.round(this.calcDamage(enStats.atk, tStats.def) * chargeMult));
      if (!isSelf && target.guarding) dmg = Math.max(1, Math.round(dmg * 0.5));
      target.hp = Math.max(0, target.hp - dmg);
      if (target.hp <= 0) target.alive = false;
      window.RuinaAudio.playSE('懪寕1', 72);
      this.popDamage(target.idx, `-${dmg}`, 'dmg');
      const woke = (target.alive && dmg > 0) ? this.tryWakeOnHit(target, false) : false;
      this.updateEnemyVisual(target.idx);
      this.setLog(`${enemy.displayName} 击中了${isSelf ? '自己' : target.displayName}，造成 ${dmg} 点伤害${woke ? '（受到冲击清醒了！）' : '！'}`);
      await this.pace(840);
      if (!target.alive) {
        this.setLog(`✦ ${target.displayName} 倒下了！`);
        await this.pace(640);
      }
    }

    async executeBerserkEnemyAction(enemy) {
      this.popDamage(enemy.idx, '狂怒！', 'status');
      await this.executeEnemyAction(enemy, {
        kind: 0,
        basic: 0,
        customPrefix: `💢 ${enemy.displayName} 陷入狂怒，`
      });
    }

    async executeEnemyAction(enemy, act) {
      const aliveHeroes = this.game.getPartyActors().filter((a) => a.hp > 0);
      if (aliveHeroes.length === 0) return;
      const enStats = this.getEffectiveEnemyStats(enemy);

      if (act.kind === 0 && act.basic === 2) {
        enemy.guarding = true;
        this.setLog(`${enemy.displayName} 正在戒备！`);
        await this.pace(620);
        return;
      }
      if (act.kind === 0 && act.basic === 3) {
        enemy.charged = true;
        window.RuinaAudio.playSE('杺朄1', 60);
        this.popDamage(enemy.idx, '蓄力！', 'status');
        this.setLog(`${enemy.displayName} 正在积蓄力量，下一次攻击将大幅强化！`);
        await this.pace(720);
        return;
      }
      if (act.kind === 1) {
        const sk = this.game._dbGet('skills', act.skillId);
        if (sk && this.isSilenced(enemy) && this.isMagicSkill(sk)) {
          window.RuinaAudio.playSE(this.game.getSystemSe('buzzer'), 60);
          this.popDamage(enemy.idx, '沉默！', 'status');
          this.setLog(`⊘ ${enemy.displayName} 处于沉默状态，无法咏唱「${this.game.formatDisplayName(sk.name)}」！`);
          await this.pace(720);
          return;
        }
        if (sk && sk.scope >= 2) {
          enemy.sp = Math.max(0, enemy.sp - (sk.spCost || 0));
          const cleanName = this.game.formatDisplayName(sk.name);
          const aliveEnemies = this.enemies.filter((e) => e.alive && !e.hidden);
          let targets;
          if (sk.scope === 2) {
            targets = [enemy];
          } else if (sk.scope === 4) {
            targets = aliveEnemies;
          } else {
            const pick = sk.affectHp
              ? aliveEnemies.slice().sort((a, b) => (a.hp / Math.max(1, a.maxHp)) - (b.hp / Math.max(1, b.maxHp)))[0]
              : aliveEnemies[Math.floor(Math.random() * aliveEnemies.length)];
            targets = pick ? [pick] : [enemy];
          }
          const announce = (sk.usingMsg1 && sk.usingMsg1.trim())
            ? `${enemy.displayName}${this.game.formatRmText(sk.usingMsg1)}`
            : `${enemy.displayName} 发动了「${cleanName}」！`;
          this.setLog(announce);
          await this.pace(460);

          const hasStatBuff = !!(sk.affectAtk || sk.affectDef || sk.affectSpi || sk.affectAgi);
          const hasAttrBuff = !!(sk.affectAttrDefence && this.getShiftableSkillAttrs(sk).length > 0);
          const healAmt = sk.power >= 999
            ? 9999
            : Math.max(1, (sk.power || 0) + Math.round((enStats.spi * (sk.magicalRate || 0)) / 20));
          const notes = [];
          for (const t of targets) {
            if (!t || !t.alive) continue;
            if (sk.affectHp) {
              const before = t.hp;
              const healBlock = t.battleAttrShifts && (t.battleAttrShifts[28] || 0) > 0;
              const effHeal = healBlock ? Math.floor(healAmt * 0.01) : healAmt;
              t.hp = Math.min(t.maxHp, t.hp + effHeal);
              const gain = t.hp - before;
              this.popDamage(t.idx, `+${gain}`, 'heal');
              notes.push(`${t.displayName} +${gain} HP`);
            }
            if (sk.affectSp) {
              const maxSp = t.def.maxSp || 999;
              const before = t.sp || 0;
              t.sp = Math.min(maxSp, before + (sk.power || 10));
              const gain = t.sp - before;
              this.popDamage(t.idx, `+${gain} MP`, 'mp');
              notes.push(`${t.displayName} +${gain} MP`);
            }
            if (sk.stateEffects && sk.stateEffects.length && t.states && t.states.length) {
              const before = t.states.length;
              t.states = t.states.filter((sid) => !sk.stateEffects.includes(sid));
              if (t.states.length < before) {
                this.popDamage(t.idx, '异常解除', 'heal');
                notes.push(`${t.displayName} 异常解除`);
              }
            }
            if (hasStatBuff) {
              const res = this.applyStatModifiers(t, false, enStats, sk, true);
              if (res.applied.length > 0) {
                const allDoubled = res.applied.every((x) => x.isDoubled);
                const lbl = allDoubled
                  ? `${res.applied.map((x) => x.short).join('')}×2！`
                  : res.applied.map((x) => `${x.short}+${x.diff}`).join('/');
                this.popDamage(t.idx, lbl, 'buff');
                notes.push(`${t.displayName} ${allDoubled ? res.applied.map((x) => x.short).join('/') + '翻倍' : lbl}`);
              }
            }
            if (hasAttrBuff) {
              const res = this.applyAttrDefenceShift(t, sk, +1);
              if (res.changed.length > 0) {
                const normalIds = res.changed.filter((id) => id !== 28);
                if (normalIds.length > 0) {
                  const sTxt = this.formatAttrShortList(normalIds);
                  this.popDamage(t.idx, `耐:${sTxt}！`, 'buff');
                  notes.push(`${t.displayName} 耐:${sTxt}`);
                }
              }
            }
            this.updateEnemyVisual(t.idx);
          }
          window.RuinaAudio.playSE(sk.affectHp || sk.affectSp ? '夞暅2' : '杺朄1', 68);
          if (notes.length) {
            this.setLog(`${enemy.displayName} 的「${cleanName}」生效：${notes.join('，')}`);
          }
          await this.pace(860);
          return;
        }
        if (sk && sk.scope < 2) {
          enemy.sp = Math.max(0, enemy.sp - (sk.spCost || 0));
          const cleanName = this.game.formatDisplayName(sk.name);
          const targets = sk.scope === 1 ? aliveHeroes : [aliveHeroes[Math.floor(Math.random() * aliveHeroes.length)]];
          const announce = (sk.usingMsg1 && sk.usingMsg1.trim())
            ? `${enemy.displayName}${this.game.formatRmText(sk.usingMsg1)}`
            : `${enemy.displayName} 发动了「${cleanName}」！`;
          this.setLog(announce);
          await this.pace(480);

          const hasStates = Array.isArray(sk.stateEffects) && sk.stateEffects.length > 0;
          const hasStatDebuff = !!(sk.affectAtk || sk.affectDef || sk.affectSpi || sk.affectAgi);
          const hasAttrDebuff = !!(sk.affectAttrDefence && this.getShiftableSkillAttrs(sk).length > 0);
          const dealsDamage = sk.affectHp !== false;

          if (!dealsDamage && (hasStates || hasStatDebuff || hasAttrDebuff || sk.affectSp)) {
            // Pure status-ailment / instant-death / debuff / MP-drain skill (e.g. 入眠之歌, 死之咒, 投油, 战斗咆哮)
            window.RuinaAudio.playSE('杺朄1', 70);
            const summary = [];
            const downed = [];
            const hasDeath = hasStates && sk.stateEffects.includes(1);
            for (const h of targets) {
              const hs = this.getEffectiveHeroStats(h);
              const hFx = this.game.getActorEquipEffects(h);
              if (hasDeath) {
                const deathResist = hFx.stateResists.get(1) || 0;
                const deathChance = deathResist >= 100 ? 0 : Math.min(60, Math.max(10, (sk.hit || 50) * 0.5)) * ((100 - deathResist) / 100);
                if (deathChance > 0 && Math.random() * 100 < deathChance) {
                  this.onHeroKO(h);
                  this.popHeroDamage(h.id, '即死！', 'dmg');
                  summary.push(`${h.name} 即死`);
                  downed.push(h.name);
                  this.updateHeroVisual(h.id);
                  continue;
                }
              }
              const subNotes = [];
              if (sk.affectSp) {
                const spDmg = this.calcSkillBuffAmount(enStats, sk);
                const beforeMp = h.mp || 0;
                h.mp = Math.max(0, beforeMp - spDmg);
                const lostMp = beforeMp - h.mp;
                this.popHeroDamage(h.id, `MP -${lostMp}`, 'mp');
                subNotes.push(`MP-${lostMp}`);
              }
              if (hasStates) {
                const inflicted = this.tryInflictStates(h, true, sk.stateEffects, sk.hit || 95, enStats.spi, hs.spi);
                if (inflicted.length) {
                  const lbl = inflicted.map((m) => m.label).join('/');
                  this.popHeroDamage(h.id, `${lbl}！`, 'status');
                  subNotes.push(`陷入${lbl}`);
                }
              }
              if (hasStatDebuff) {
                const sRes = this.applyStatModifiers(h, true, enStats, sk, false);
                if (sRes.applied.length) {
                  const lbl = sRes.applied.map((x) => `${x.short}${x.diff}`).join('/');
                  this.popHeroDamage(h.id, lbl, 'weak');
                  subNotes.push(lbl);
                }
              }
              if (hasAttrDebuff) {
                const aRes = this.applyAttrDefenceShift(h, sk, -1);
                if (aRes.changed.length) {
                  const lbl = this.formatAttrShortList(aRes.changed);
                  this.popHeroDamage(h.id, `弱:${lbl}！`, 'weak');
                  subNotes.push(`耐性下降(${lbl})`);
                }
              }
              if (subNotes.length) {
                summary.push(`${h.name} ${subNotes.join('·')}`);
              } else {
                this.popHeroDamage(h.id, '抵抗', 'resist');
                summary.push(`${h.name} 抵抗`);
              }
              this.updateHeroVisual(h.id);
            }
            this.setLog(`「${cleanName}」生效：${summary.join('，')}`);
            await this.pace(980);
            if (downed.length) {
              this.setLog(`✖ ${downed.join('、')} 陷入战斗不能！`);
              await this.pace(680);
            }
            return;
          }

          const isPhysicalSkill = (sk.physicalRate || 0) > 0 && (sk.physicalRate || 0) >= (sk.magicalRate || 0);
          if (!isPhysicalSkill) {
            window.RuinaAudio.playSE(sk.magicalRate > sk.physicalRate ? '杺朄1' : '僟儊乕僕1', 74);
          }
          const summary = [];
          const downed = [];
          const chargeMult = enemy.charged ? 1.85 : 1.0;
          enemy.charged = false;
          let anyLanded = false;
          for (const h of targets) {
            const hs = this.getEffectiveHeroStats(h);
            const hFx = this.game.getActorEquipEffects(h);
            if (isPhysicalSkill && this.rollPhysicalMiss(enemy, this.isSureHitSkill(sk), true)) {
              window.RuinaAudio.playSE('夞旔1', 60);
              this.popHeroDamage(h.id, '未命中！', 'resist');
              summary.push(`${h.name} 未命中(命中↓)`);
              continue;
            }
            // Authentic RM2K physical evasion from raiseEvasion gear on physical non-ignoreDef skills
            if (hFx.raiseEvasion && !sk.ignoreDefense && (sk.physicalRate || 0) > (sk.magicalRate || 0) && Math.random() < 0.25) {
              window.RuinaAudio.playSE('夞旔1', 60);
              this.popHeroDamage(h.id, '回避！', 'resist');
              summary.push(`${h.name} 回避`);
              continue;
            }
            if (isPhysicalSkill && !anyLanded) {
              window.RuinaAudio.playSE('僟儊乕僕1', 74);
            }
            anyLanded = true;
            const attrMult = this.game.getActorAttrDamageMult(h, sk.attributeEffects);
            const rawDmg = this.calcDamage(enStats.atk, hs.def, sk.power || 0, sk.physicalRate || 10, sk.magicalRate || 0, enStats.spi, hs.spi, sk.variance || 4, sk.ignoreDefense) * chargeMult;
            let dmg = attrMult <= 0 ? 0 : Math.max(1, Math.round(rawDmg * attrMult));
            if (h.guarding && dmg > 0) dmg = Math.max(1, Math.round(dmg * 0.5));
            h.hp = Math.max(0, h.hp - dmg);
            const popTxt = dmg === 0 ? '无效！' : (attrMult > 1 ? `弱点 -${dmg}` : (attrMult < 1 ? `耐性 -${dmg}` : `-${dmg}`));
            this.popHeroDamage(h.id, popTxt, dmg === 0 ? 'resist' : 'dmg');
            let note = dmg === 0 ? `${h.name} 无效` : `${h.name} -${dmg}${attrMult > 1 ? '(弱点!)' : (attrMult < 1 ? '(耐性)' : '')}`;
            if (sk.absorbDamage && dmg > 0 && enemy.alive) {
              const beforeEnHp = enemy.hp;
              enemy.hp = Math.min(enemy.maxHp, enemy.hp + dmg);
              const drain = enemy.hp - beforeEnHp;
              if (drain > 0) {
                this.popDamage(enemy.idx, `+${drain}`, 'heal');
                this.updateEnemyVisual(enemy.idx);
                note += `(吸收+${drain})`;
              }
            }
            if (h.hp > 0) {
              if (dmg > 0) {
                const woke = this.tryWakeOnHit(h, true);
                if (woke) note += '(惊醒)';
              }
              if (hasStates && dmg > 0) {
                const inflicted = this.tryInflictStates(h, true, sk.stateEffects, sk.hit || 75, enStats.spi, hs.spi);
                if (inflicted.length) {
                  const lbl = inflicted.map((m) => m.label).join('/');
                  this.popHeroDamage(h.id, `${lbl}！`, 'status');
                  note += `·${lbl}`;
                }
              }
              if (hasStatDebuff) {
                const sRes = this.applyStatModifiers(h, true, enStats, sk, false);
                if (sRes.applied.length) {
                  const lbl = sRes.applied.map((x) => `${x.short}${x.diff}`).join('/');
                  note += `·${lbl}`;
                }
              }
              if (hasAttrDebuff) {
                const aRes = this.applyAttrDefenceShift(h, sk, -1);
                if (aRes.changed.length) {
                  note += `·弱:${this.formatAttrShortList(aRes.changed)}`;
                }
              }
            } else {
              this.onHeroKO(h);
              downed.push(h.name);
            }
            this.updateHeroVisual(h.id);
            summary.push(note);
          }
          if (!anyLanded) {
            this.setLog(`${enemy.displayName} 的「${cleanName}」落空了（${summary.join('，')}）`);
          } else {
            this.setLog(`${enemy.displayName} 的「${cleanName}」命中：${summary.join('，')}`);
          }
          await this.pace(900);
          if (downed.length) {
            this.setLog(`✖ ${downed.join('、')} 陷入战斗不能！`);
            await this.pace(680);
          }
          return;
        }
      }

      const target = aliveHeroes[Math.floor(Math.random() * aliveHeroes.length)];
      const hs = this.getEffectiveHeroStats(target);
      const tFx = this.game.getActorEquipEffects(target);
      const isHeavy = act.kind === 0 && act.basic === 1;
      const chargeMult = enemy.charged ? 1.85 : 1.0;
      enemy.charged = false;
      this.setLog(act.customPrefix
        ? `${act.customPrefix}失控地扑向了 ${target.name}！`
        : `${enemy.displayName} ${isHeavy ? '向 ' + target.name + ' 发起猛烈连击！' : '扑向了 ' + target.name + '！'}`);
      await this.pace(380);
      if (this.rollPhysicalMiss(enemy, false, false)) {
        window.RuinaAudio.playSE('夞旔1', 65);
        this.popHeroDamage(target.id, '未命中！', 'resist');
        this.setLog(`${enemy.displayName} 因命中降低，向 ${target.name} 的攻击落空了！`);
        await this.pace(760);
        return;
      }
      // Authentic RM2K raiseEvasion (+25% physical dodge from 月长石尤诺 / 伊泰利尔的碎片 / 超魂体 / 猫神的羽靴 / 轻盾等)
      if (tFx.raiseEvasion && Math.random() < 0.25) {
        window.RuinaAudio.playSE('夞旔1', 65);
        this.popHeroDamage(target.id, '回避！', 'resist');
        this.setLog(`${target.name} 灵巧地回避了 ${enemy.displayName} 的攻击！`);
        await this.pace(760);
        return;
      }
      let dmg = Math.round(this.calcDamage(enStats.atk, hs.def) * (isHeavy ? 1.4 : 1.0) * chargeMult);
      // Enemy critical hit (blocked by preventCritical gear!)
      const enemyCrit = !isHeavy && enemy.criticalHit && !tFx.preventCritical && (Math.random() * (enemy.criticalChance || 30) < 1);
      if (enemyCrit) dmg = Math.round(dmg * 1.7);
      if (target.guarding) dmg = Math.max(1, Math.round(dmg * 0.5));
      target.hp = Math.max(0, target.hp - dmg);
      if (target.hp <= 0) this.onHeroKO(target);
      window.RuinaAudio.playSE((isHeavy || enemyCrit || chargeMult > 1) ? '僟儊乕僕2' : '僟儊乕僕1', (isHeavy || enemyCrit || chargeMult > 1) ? 78 : 72);
      this.popHeroDamage(target.id, enemyCrit ? `痛恨 -${dmg}!` : ((isHeavy || chargeMult > 1) ? `猛击 -${dmg}!` : `-${dmg}`), 'dmg');
      const woke = target.hp > 0 ? this.tryWakeOnHit(target, true) : false;
      this.updateHeroVisual(target.id);
      this.setLog(`${enemy.displayName} 袭击 ${target.name}，造成 ${dmg} 点伤害${enemyCrit ? '（痛恨一击！）' : ''}${target.guarding ? '（防御减伤）' : ''}${woke ? '（惊醒！）' : '！'}`);
      await this.pace(860);
      if (target.hp <= 0) {
        this.setLog(`✖ ${target.name} 陷入战斗不能！`);
        await this.pace(680);
      }
    }

    // Check whether an RM2K Troop Page condition is met in the given battle phase ('start' | 'turnStart' | 'afterAction')
    checkTroopPageCondition(pg, phase) {
      const cond = pg && pg.condition;
      if (!cond) return false;
      const flags = cond.flags || 0;
      if (flags === 0) return false;

      const hasTurn = (flags & 8) !== 0;
      const isTurn0Only = hasTurn && (cond.turnA || 0) === 0 && (cond.turnB || 0) === 0;
      if (phase === 'start') {
        if (!isTurn0Only) return false;
      } else {
        if (isTurn0Only) return false;
        if (hasTurn) {
          if (phase !== 'turnStart') return false;
          const a = cond.turnA || 0;
          const b = cond.turnB || 0;
          const t = this.turn;
          if (a === 0) {
            if (t !== b) return false;
          } else {
            if (t < b || ((t - b) % a !== 0)) return false;
          }
        }
      }

      if ((flags & 1) !== 0) {
        if (!this.game.state.switches[cond.switchAId]) return false;
      }
      if ((flags & 2) !== 0) {
        if (!this.game.state.switches[cond.switchBId]) return false;
      }
      if ((flags & 4) !== 0) {
        if ((this.game.state.variables[cond.variableId] || 0) < (cond.variableValue || 0)) return false;
      }
      if ((flags & 32) !== 0) {
        const en = this.enemies[cond.enemyId || 0];
        if (!en) return false;
        const pct = en.alive ? Math.round((en.hp / Math.max(1, en.maxHp)) * 100) : 0;
        if (pct < (cond.enemyHpMin || 0) || pct > (cond.enemyHpMax !== undefined ? cond.enemyHpMax : 100)) return false;
      }
      if ((flags & 64) !== 0) {
        const actor = this.game.state.actors[cond.actorId];
        if (!actor) return false;
        const st = this.game.getActorStats(actor.id);
        const pct = actor.hp > 0 ? Math.round((actor.hp / Math.max(1, st.maxHp)) * 100) : 0;
        if (pct < (cond.actorHpMin || 0) || pct > (cond.actorHpMax !== undefined ? cond.actorHpMax : 100)) return false;
      }
      return true;
    }

    // Evaluate and execute all matching RM2K Troop Battle Event Pages
    async evaluateTroopPages(phase) {
      if (!this.active || !this.troop || !Array.isArray(this.troop.pages) || this.troop.pages.length === 0) return false;
      let anyRan = false;
      for (const pg of this.troop.pages) {
        if (!this.active) break;
        if (!pg.commands || pg.commands.length <= 1) continue;
        if (this.pageFiredThisTurn && this.pageFiredThisTurn.has(pg.id)) continue;
        if (this.firedOneShotPages && this.firedOneShotPages.has(pg.id)) continue;
        if (!this.checkTroopPageCondition(pg, phase)) continue;

        if (this.pageFiredThisTurn) this.pageFiredThisTurn.add(pg.id);
        // Mark Turn-0 or Enemy-Death (enemyHpMax === 0) pages as one-shot so they don't loop infinitely
        const cond = pg.condition || {};
        const isTurn0 = ((cond.flags & 8) !== 0) && (cond.turnA || 0) === 0 && (cond.turnB || 0) === 0;
        const isZeroHpTrigger = ((cond.flags & 32) !== 0) && (cond.enemyHpMax === 0) && (cond.enemyHpMin === 0);
        if ((isTurn0 || isZeroHpTrigger) && this.firedOneShotPages) {
          this.firedOneShotPages.add(pg.id);
        }

        anyRan = true;
        await this.executeTroopCommands(pg.commands);
      }
      return anyRan;
    }

    // Authentic RM2K Troop Battle Event Command Interpreter (supports 10110, 10210, 10220, 11030, 11040, 11410, 11550, 13110, 13120, 13130, 13150, 13260, 13310/23310/23311, 13410)
    async executeTroopCommands(cmds) {
      const skipToBattleElseOrEnd = (idx, indent) => {
        for (let j = idx + 1; j < cmds.length; j++) {
          if (cmds[j].indent === indent && (cmds[j].code === 23310 || cmds[j].code === 23311)) return j;
        }
        return cmds.length;
      };
      const skipToBattleEnd = (idx, indent) => {
        for (let j = idx + 1; j < cmds.length; j++) {
          if (cmds[j].indent === indent && cmds[j].code === 23311) return j;
        }
        return cmds.length;
      };
      const evalBattleCond = (p) => {
        const t = p[0] || 0;
        if (t === 0) { // Switch: p[1]=id, p[2]=0(ON)/1(OFF)
          const on = !!this.game.state.switches[p[1]];
          return (p[2] || 0) === 0 ? on : !on;
        }
        if (t === 1) { // Variable: p[1]=varId, p[2]=0(const)/1(var), p[3]=val, p[4]=op(0==,1>=,2<=,3>,4<,5!=)
          const lhs = this.game.state.variables[p[1]] || 0;
          const rhs = (p[2] === 1) ? (this.game.state.variables[p[3]] || 0) : (p[3] || 0);
          switch (p[4] || 0) {
            case 0: return lhs === rhs;
            case 1: return lhs >= rhs;
            case 2: return lhs <= rhs;
            case 3: return lhs > rhs;
            case 4: return lhs < rhs;
            case 5: return lhs !== rhs;
            default: return false;
          }
        }
        if (t === 2) { // Actor can act
          const a = this.game.state.actors[p[1]];
          return !!(a && a.hp > 0 && !this.isStopped(a));
        }
        if (t === 3) { // Enemy exists / alive & visible: p[1]=0-based enemy index
          const en = this.enemies[p[1] || 0];
          return !!(en && en.alive && !en.hidden);
        }
        return false;
      };

      let i = 0;
      let needsRender = false;
      const hasAppearCmd = cmds.some((x) => x && x.code === 13150);
      const appearedIndices = new Set();
      const scriptResetIndices = new Set();
      while (i < cmds.length && this.active) {
        const c = cmds[i];
        const p = c.params || [];
        const code = c.code;

        if (code === 13310) {
          if (evalBattleCond(p)) {
            i++;
          } else {
            const target = skipToBattleElseOrEnd(i, c.indent);
            i = target < cmds.length ? target + 1 : cmds.length;
          }
          continue;
        }
        if (code === 23310) {
          const endIdx = skipToBattleEnd(i, c.indent);
          i = endIdx < cmds.length ? endIdx + 1 : cmds.length;
          continue;
        }
        if (code === 23311 || code === 10 || code === 0) {
          i++;
          continue;
        }
        if (code === 10210) {
          const val = (p[3] || 0) === 0;
          const startId = p[1] || 1;
          const endId = (p[0] === 1) ? (p[2] || startId) : startId;
          for (let sid = startId; sid <= endId; sid++) {
            this.game.state.switches[sid] = val;
          }
          i++;
          continue;
        }
        if (code === 10220) {
          const startId = p[1] || 1;
          const endId = (p[0] === 1) ? (p[2] || startId) : startId;
          const op = p[3] || 0;
          const operandType = p[4] || 0;
          const op1 = p[5] || 0;
          const op2 = p[6] || 0;
          let val = op1;
          if (operandType === 1) val = this.game.state.variables[op1] || 0;
          else if (operandType === 2) val = this.game.state.variables[this.game.state.variables[op1] || 0] || 0;
          else if (operandType === 3) {
            const lo = Math.min(op1, op2), hi = Math.max(op1, op2);
            val = lo + Math.floor(Math.random() * (hi - lo + 1));
          } else if (operandType === 4) {
            // RM2K Item count: op1 = itemId, op2 = 0(inventory) / 1(equipped across party)
            if (op2 === 1) {
              val = this.game.getPartyActors().reduce((cnt, a) => {
                if (!a || !a.equipment) return cnt;
                return cnt + a.equipment.filter((eid) => eid === op1).length;
              }, 0);
            } else {
              val = this.game.getItemCount ? this.game.getItemCount(op1) : ((this.game.state.inventory && this.game.state.inventory[op1]) || 0);
            }
          } else if (operandType === 5) {
            // RM2K Actor stat: op1 = actorId, op2 = statIdx (consistent with interpreter._evalVariableOperand case 5)
            const a = this.game.getActor(op1);
            if (a) {
              const stats = this.game.getActorStats(op1);
              switch (op2) {
                case 0: val = a.level; break;
                case 1: val = a.exp; break;
                case 2: val = a.hp; break;
                case 3: val = a.mp; break;
                case 4: val = stats.maxHp; break;
                case 5: val = stats.maxMp; break;
                case 6: val = stats.atk; break;
                case 7: val = stats.def; break;
                case 8: val = stats.spi; break;
                case 9: val = stats.agi; break;
                case 10: val = (a.equipment && a.equipment[0]) || 0; break;
                case 11: val = (a.equipment && a.equipment[1]) || 0; break;
                case 12: val = (a.equipment && a.equipment[2]) || 0; break;
                case 13: val = (a.equipment && a.equipment[3]) || 0; break;
                case 14: val = (a.equipment && a.equipment[4]) || 0; break;
                default: val = 0; break;
              }
            } else {
              val = 0;
            }
          } else if (operandType === 8) {
            // RM2K Enemy Stat in Battle: op1 = enemyIdx, op2 = 0:HP, 1:SP, 2:MaxHP, 3:MaxSP
            const en = this.enemies[op1];
            if (en) {
              if (op2 === 0) val = en.hp;
              else if (op2 === 1) val = en.sp;
              else if (op2 === 2) val = en.maxHp;
              else if (op2 === 3) val = en.def.maxSp || 0;
              else val = 0;
            } else {
              val = 0;
            }
          }
          for (let vid = startId; vid <= endId; vid++) {
            const cur = this.game.state.variables[vid] || 0;
            let next = cur;
            if (op === 0) next = val;
            else if (op === 1) next = cur + val;
            else if (op === 2) next = cur - val;
            else if (op === 3) next = cur * val;
            else if (op === 4 && val !== 0) next = Math.trunc(cur / val);
            else if (op === 5 && val !== 0) next = cur % val;
            this.game.state.variables[vid] = next;
          }
          i++;
          continue;
        }
        if (code === 10110) {
          const lines = [c.str || ''];
          while (i + 1 < cmds.length && cmds[i + 1].code === 20110) {
            i++;
            lines.push(cmds[i].str || '');
          }
          const text = lines
            .map((ln) => this.game.formatRmText(ln).replace(/<[^>]*>/g, '').replace(/\\\^/g, '').trim())
            .filter(Boolean)
            .join(' ');
          if (text) {
            this.setLog(text);
            this.game.addDiary(text);
            await this.pace(1100);
          }
          i++;
          continue;
        }
        if (code === 13110) {
          // ChangeEnemyHP: p[0]=enemyIdx, p[1]=0(heal)/1(damage), p[2]=0(const)/1(var)/2(percent), p[3]=val, p[4]=allowDeath(0/1)
          const en = this.enemies[p[0] || 0];
          if (en) {
            let amt = p[3] || 0;
            if (p[2] === 1) amt = this.game.state.variables[amt] || 0;
            else if (p[2] === 2) amt = Math.round((en.maxHp * amt) / 100);
            if ((p[1] || 0) === 0) {
              const before = en.hp;
              en.hp = Math.min(en.maxHp, en.hp + amt);
              if (en.hp > 0 && !en.alive) en.alive = true;
              const gain = en.hp - before;
              if (scriptResetIndices.has(en.idx)) {
                // RM2K scripted HP-reset idiom (e.g. Troop 258 Midoro Serpent: -99999 non-lethal -> +1000 = 1001 real HP):
                // Rescale visual HP bar denominator to the real phase-2 HP without altering authentic RM2K en.maxHp!
                en.displayMaxHp = Math.max(1, en.hp);
                scriptResetIndices.delete(en.idx);
              } else if (gain > 0 && !en.hidden && !appearedIndices.has(en.idx)) {
                this.popDamage(en.idx, `+${gain}`, 'heal');
              }
            } else {
              const minHp = (p[4] === 1) ? 0 : 1;
              en.hp = Math.max(minHp, en.hp - amt);
              if (en.hp <= 0) en.alive = false;
              else if (minHp === 1 && en.hp === 1 && amt >= en.maxHp) {
                scriptResetIndices.add(en.idx);
              }
            }
            this.updateEnemyVisual(en.idx);
          }
          i++;
          continue;
        }
        if (code === 13120) {
          // ChangeEnemySP: p[0]=enemyIdx, p[1]=0(heal)/1(damage), p[2]=0(const)/1(var), p[3]=val
          const en = this.enemies[p[0] || 0];
          if (en) {
            let amt = p[3] || 0;
            if (p[2] === 1) amt = this.game.state.variables[amt] || 0;
            const maxSp = en.def.maxSp || 999;
            if ((p[1] || 0) === 0) en.sp = Math.min(maxSp, en.sp + amt);
            else en.sp = Math.max(0, en.sp - amt);
          }
          i++;
          continue;
        }
        if (code === 13130) {
          // ChangeEnemyState: p[0]=enemyIdx, p[1]=0(add)/1(remove), p[2]=stateId
          const en = this.enemies[p[0] || 0];
          const op = p[1] || 0;
          const sid = p[2] || 1;
          if (en) {
            if (sid === 1) {
              if (op === 0) {
                en.hp = 0;
                en.alive = false;
                if (hasAppearCmd) {
                  en.hidden = true;
                  needsRender = true;
                }
              } else {
                en.alive = true;
                if (en.hp <= 0) en.hp = en.maxHp;
              }
            } else if (op === 0) {
              if (!en.states.includes(sid)) en.states.push(sid);
              if (!en.stateTurns) en.stateTurns = {};
              en.stateTurns[sid] = 0;
              const meta = this.getStateMeta(sid);
              if (meta && !en.hidden) this.popDamage(en.idx, `${meta.label}！`, 'status');
            } else {
              en.states = en.states.filter((s) => s !== sid);
              if (en.stateTurns) delete en.stateTurns[sid];
            }
            this.updateEnemyVisual(en.idx);
          }
          i++;
          continue;
        }
        if (code === 13150) {
          // EnemyAppear: p[0]=enemyIdx
          const en = this.enemies[p[0] || 0];
          if (en && en.hidden) {
            en.hidden = false;
            en.alive = true;
            if (en.hp <= 0) en.hp = en.maxHp;
            appearedIndices.add(en.idx);
            if (this.selectedEnemyIdx < 0 || !this.enemies[this.selectedEnemyIdx] || !this.enemies[this.selectedEnemyIdx].alive || this.isInvisibleEnemy(this.enemies[this.selectedEnemyIdx])) {
              this.selectedEnemyIdx = en.idx;
            }
            needsRender = true;
          }
          i++;
          continue;
        }
        if (code === 13260) {
          // ShowBattleAnimation
          window.RuinaAudio.playSE('杺朄1', 65);
          await this.pace(300);
          i++;
          continue;
        }
        if (code === 11030) {
          const r = p[0] !== undefined ? p[0] : 100;
          const g = p[1] !== undefined ? p[1] : 100;
          const b = p[2] !== undefined ? p[2] : 100;
          const sat = p[3] !== undefined ? p[3] : 100;
          this.game.tintScreen(r, g, b, sat);
          if (r >= 160 && g >= 160 && b >= 160) {
            const stage = document.querySelector('#battle-overlay .battle-stage');
            if (stage) {
              const glow = document.createElement('div');
              glow.style.cssText = 'position:absolute;inset:0;z-index:20;pointer-events:none;background:rgba(255,250,235,0);transition:background 0.65s ease;';
              stage.appendChild(glow);
              requestAnimationFrame(() => { glow.style.background = 'rgba(255,250,235,0.88)'; });
              setTimeout(() => glow.remove(), 1800);
            }
          }
          i++;
          continue;
        }
        if (code === 11040) {
          this.game.flashScreen(p[0], p[1], p[2]);
          i++;
          continue;
        }
        if (code === 10320) {
          // ChangeItems: p[0]=0(add)/1(remove), p[1]=0(const)/1(var) itemId, p[2]=itemId, p[3]=0(const)/1(var) qty, p[4]=qty
          const itemId = p[1] === 1 ? (this.game.state.variables[p[2]] || 0) : (p[2] || 0);
          const qty = p[3] === 1 ? (this.game.state.variables[p[4]] || 0) : (p[4] || 1);
          if (itemId > 0) {
            this.game.changeItem(itemId, (p[0] || 0) === 0 ? qty : -qty);
          }
          i++;
          continue;
        }
        if (code === 10450) {
          // ChangeEquipment: p[0]=targetMode(0=all,1=actorId,2=varActorId), p[1]=targetId, p[2]=0(equip)/1(unequip), p[3]=0(const)/1(var) or slot
          const targets = this.resolveBattleActorTargets(p[0] || 0, p[1] || 1);
          const isUnequip = (p[2] || 0) === 1;
          for (const a of targets) {
            if (!a || !a.equipment) continue;
            if (isUnequip) {
              const slot = p[3] || 0;
              if (slot === 5) a.equipment = [0, 0, 0, 0, 0];
              else if (slot >= 0 && slot < 5) a.equipment[slot] = 0;
            } else {
              const iid = (p[3] === 1) ? (this.game.state.variables[p[4]] || 0) : (p[4] || 0);
              if (iid > 0) this.game.equipItem(a.id, iid, true);
            }
          }
          needsRender = true;
          i++;
          continue;
        }
        if (code === 10470) {
          // ChangeActorSP: p[0]=targetMode, p[1]=targetId, p[2]=0(add)/1(sub), p[3]=0(const)/1(var), p[4]=val
          const targets = this.resolveBattleActorTargets(p[0] || 0, p[1] || 1);
          const amt = p[3] === 1 ? (this.game.state.variables[p[4]] || 0) : (p[4] || 0);
          for (const a of targets) {
            if (!a) continue;
            const st = this.game.getActorStats(a.id);
            if ((p[2] || 0) === 0) a.mp = Math.min(st.maxMp, (a.mp || 0) + amt);
            else a.mp = Math.max(0, (a.mp || 0) - amt);
          }
          needsRender = true;
          i++;
          continue;
        }
        if (code === 10480) {
          // ChangeActorState: p[0]=targetMode(0=all,1=actorId,2=varActorId), p[1]=targetId, p[2]=0(add)/1(remove), p[3]=stateId
          const targets = this.resolveBattleActorTargets(p[0] || 0, p[1] || 1);
          const op = p[2] || 0;
          const sid = p[3] || 1;
          for (const a of targets) {
            if (!a) continue;
            if (!a.states) a.states = [];
            if (sid === 1) {
              if (op === 0) {
                this.onHeroKO(a);
                if (!a.states.includes(1)) a.states.push(1);
              } else {
                a.states = a.states.filter((s) => s !== 1);
                if (a.hp <= 0) a.hp = 1;
              }
            } else if (op === 0) {
              if (!a.states.includes(sid)) a.states.push(sid);
              if (a.stateTurns) a.stateTurns[sid] = 0;
            } else {
              a.states = a.states.filter((s) => s !== sid);
              if (a.stateTurns) delete a.stateTurns[sid];
            }
          }
          needsRender = true;
          i++;
          continue;
        }
        if (code === 10490) {
          // FullRecovery: p[0]=targetMode, p[1]=targetId
          const targets = this.resolveBattleActorTargets(p[0] || 0, p[1] || 1);
          for (const a of targets) {
            if (!a) continue;
            const st = this.game.getActorStats(a.id);
            a.hp = st.maxHp;
            a.mp = st.maxMp;
            a.states = (a.states || []).filter((sid) => sid === 18); // preserve scripted soul-bind if already applied, or clear normal debuffs
          }
          needsRender = true;
          i++;
          continue;
        }
        if (code === 11510) {
          if (c.str && c.str !== '(OFF)') window.RuinaAudio.playBGM(c.str);
          else window.RuinaAudio.stopBGM();
          i++;
          continue;
        }
        if (code === 11520) {
          window.RuinaAudio.stopBGM();
          i++;
          continue;
        }
        if (code === 13210) {
          // ChangeBattleBackground
          const bgEl = document.getElementById('battle-bg');
          if (bgEl && c.str) {
            const bgUrl = this.game.resolveAsset('Backdrop', c.str) || this.game.resolveAsset('Picture', c.str);
            if (bgUrl) bgEl.style.backgroundImage = `url('${bgUrl}')`;
          }
          i++;
          continue;
        }
        if (code === 11550) {
          if (c.str) window.RuinaAudio.playSE(c.str, p[0] || 85);
          i++;
          continue;
        }
        if (code === 11410) {
          await this._sleep(Math.min(1200, Math.max(200, (p[0] || 10) * 55)), this._battleToken);
          if (!this.active) return false;
          i++;
          continue;
        }
        if (code === 13410) {
          // Authentic RM2K TerminateBattle: ends battle cleanly and jumps to 20713 (EndBattle)
          await this.finish(3, this._battleToken);
          return true;
        }
        i++;
      }
      if (needsRender && this.active) {
        this.render();
      }
      return true;
    }

    // Resolve RM2K party/actor target selector for battle event commands (10450/10470/10480/10490)
    resolveBattleActorTargets(mode, idVal) {
      if (mode === 0) return this.game.getPartyActors();
      const aid = mode === 2 ? (this.game.state.variables[idVal] || 0) : idVal;
      const a = this.game.state.actors && this.game.state.actors[aid];
      return a ? [a] : [];
    }

    // Backwards-compatible hook for Switch Skills (e.g. ※予名之术 Skill 410 -> Sw53 -> Troop 29 Page 2)
    async runTroopSwitchEvent(switchId) {
      return await this.evaluateTroopPages('afterAction');
    }

    async finish(resultCode, battleToken = this._battleToken) {
      if (battleToken !== this._battleToken) return;
      this.active = false;
      this.isInputPhase = false;
      this.game._bumpStateVersion();
      this._unbindBattleResize();
      if (this._activePromptCleanup) { this._activePromptCleanup(); this._activePromptCleanup = null; }
      this.onEnemyCardClick = null;
      this.onEnemyCardHover = null;
      const drawer = document.getElementById('battle-subdrawer');
      if (drawer) drawer.classList.add('hidden');
      const targetBar = document.getElementById('battle-target-bar');
      if (targetBar) { targetBar.classList.add('hidden'); targetBar.innerHTML = ''; }
      const enWrap = document.getElementById('battle-enemies');
      if (enWrap) enWrap.classList.remove('picking-target', 'can-target-invisible');
      // Authentic RM2K post-battle cleanup: ONLY states with persist=true (in Ruina, solely #1 战斗不能) survive after battle!
      // All other states (#2 毒 / #3 炎 / #4 血 / #5 猛 / #7..#40) clear automatically at battle end.
      this.game.getPartyActors().forEach((a) => {
        if (a.states && a.states.length) {
          a.states = a.states.filter((sid) => {
            const stDef = this.game.db && this.game.db.states ? this.game._dbGet('states', sid) : null;
            return stDef && stDef.persist;
          });
        }
        a.stateTurns = {};
        this.resetBattleBuffs(a);
      });
      if (resultCode === 0) {
        const totalExp = this.enemies.reduce((s, e) => s + (e.def.exp || 0), 0);
        const totalGold = this.enemies.reduce((s, e) => s + (e.def.gold || 0), 0);
        const drops = [];
        this.enemies.forEach((e) => {
          if (e.def.dropId > 0 && Math.random() * 100 < (e.def.dropProb || 0)) {
            const it = this.game._dbGet('items', e.def.dropId);
            if (it) {
              this.game.changeItem(it.id, 1);
              drops.push(it.name);
            }
          }
        });
        this.game.state.gold += totalGold;
        const levelUps = [];
        this.game.getPartyActors().forEach((a) => {
          if (a.hp > 0 && totalExp > 0) {
            if (this.game.gainExp(a.id, totalExp)) levelUps.push(`${a.name} 升至 Lv.${a.level}`);
          }
        });
        const vMusic = this.game.state.battleEndMusic || (this.game.db.system.battleEndMusic && this.game.db.system.battleEndMusic.name) || 'J愴摤廔椆1';
        if (vMusic === '(OFF)') {
          window.RuinaAudio.stopBGM(250);
        } else if (vMusic) {
          window.RuinaAudio.playBGM(vMusic, { noAutoResume: true });
        }
        let msg = `战斗胜利！获得 ${totalExp} 经验，${totalGold} G`;
        if (drops.length) msg += `，战利品：${drops.join('、')}`;
        if (levelUps.length) msg += `！（${levelUps.join('，')}！）`;
        this.setLog(msg);
        this.game.addDiary(msg);
        this.game.renderPartySidebar();
        await this._sleep(1650, battleToken);
      } else if (resultCode === 2) {
        this.setLog('队伍全员失去了战斗能力……');
        await this._sleep(1200, battleToken);
      }

      if (battleToken !== this._battleToken) return;
      document.getElementById('battle-overlay').classList.add('hidden');
      if (this.game && this.game.resumeRenderLoop) {
        this.game.resumeRenderLoop();
      }
      if (resultCode === 2 && !this.canLose) {
        window.RuinaAudio.battleSavedBgm = '';
        window.RuinaAudio.battleSavedOpts = {};
      } else {
        window.RuinaAudio.popBattleBGM();
      }
      this.game._bumpStateVersion();
      if (this.resolveBattle) {
        const r = this.resolveBattle;
        this.resolveBattle = null;
        r(resultCode);
      }
    }
  }

  window.RuinaBattleEngine = BattleEngine;
})();
