// ============================================================================
// Ruina HD Remake — Main Engine, Parchment Atlas Renderer & Storybook UI
// ============================================================================
const GS_OPTIONS = {
  font:        { labels: ['默认'], vals: [0] },
  textScale:   { labels: ['70%', '85%', '100%', '115%', '130%', '150%'], vals: [70, 85, 100, 115, 130, 150] },
  textSpeed:   { labels: ['慢速', '正常', '快速', '极速'], vals: [50, 100, 150, 200] },
  gameSpeed:   { labels: ['0.5x', '0.75x', '1.0x', '1.5x', '2.0x', '3.0x'], vals: [50, 75, 100, 150, 200, 300] },
  battleSpeed: { labels: ['0.5x', '0.75x', '1.0x', '1.5x', '2.0x', '3.0x'], vals: [50, 75, 100, 150, 200, 300] }
};
const GS_LEGACY_OPTS = ['长按加速', '双击加速', '连续点击', '关闭'];
// 连续数值（触屏滑杆 / 虚拟键步进共用）
const GS_SLIDER_SPECS = {
  volMaster:  { kind: 'audio',  field: 'master', min: 0,  max: 100, step: 1, kbStep: 5 },
  volBgm:     { kind: 'audio',  field: 'bgm',    min: 0,  max: 100, step: 1, kbStep: 5 },
  volSe:      { kind: 'audio',  field: 'se',     min: 0,  max: 100, step: 1, kbStep: 5 },
  keyOpacity: { kind: 'native', key: 'keyOpacity', min: 0,  max: 100, step: 1, kbStep: 5 },
  keyScale:   { kind: 'native', key: 'keyScale',   min: 50, max: 200, step: 5, kbStep: 5 }
};

(function () {
  const SAVE_KEY_PREFIX = 'ruina_hd_save_slot_';

  const RM2K_COLORS = [
    '#261a12', '#335985', '#98342e', '#2f6b50', '#9e7535',
    '#6d3c7a', '#266b78', '#5c4b3c', '#8c441e', '#245f8c',
    '#9e2c3e', '#2d7550', '#8c6918', '#5e3d85', '#216969', '#3a2c20'
  ];

  // Per-map exact tooltip overrides (e.g. Holm Town Map 3)
  const MAP_EVENT_LABELS = {
    3: {
      1: '云雀亭酒馆',
      2: '瀑布洞窟（前往遗迹）',
      3: '大河神殿',
      4: '港口下宿屋',
      5: '霍尔姆广场',
      6: '贤者之庵',
      8: '领主之馆',
      9: '河畔祭坛',
      13: '霍尔姆港',
      14: '霍尔姆墓地',
      16: '镇西大门（前往野外）',
      23: '铁匠铺',
      24: '占卜屋',
      32: '遗迹通道'
    },
    20: {
      1: '关闭世界地图（返回原处）',
      3: '操作说明（返回 / 子菜单 开关分色或关闭）'
    },
    33: {
      25: '密室出口（返回龙之塔上层）',
      28: '铁格排水口（右侧）',
      29: '古老宝箱',
      30: '铁格排水口（左侧）',
      31: '铁格排水口（中央）',
      32: '散落的骸骨',
      33: '散落的骸骨',
      34: '散落的骸骨'
    }
  };

  // Readable Chinese hints for known Holm Town / Indoor Stage 1 event labels
  const EVENT_LABEL_MAP = {
    'EV0001': '云雀亭酒馆',
    '戝壨恄揳': '大河神殿',
    '戝壨恄揳★': '河畔祭坛',
    '壆崻棤晹壆': '港口下宿屋',
    '峀応': '霍尔姆广场',
    '尗幰偺埩': '贤者之庵',
    '峘': '霍尔姆港',
    '曟抧': '霍尔姆墓地',
    '弌擖傝岥': '返回城镇',
    'ネル': '妮露',
    '領主★': '领主',
    '執事★': '执事',
    '兵士': '士兵',
    '尗幰★': '贤者',
    '榁涋彈': '神殿神官',
    '仲間解散': '解散伙伴',
    '屋根裏のパリス★': '帕里斯',
    'テオル★': '提奥尔',
    '嵳抎': '调查祭坛',
    '★': '交谈'
  };

  // Authentic HD glyph mapping for Dungeon ChipSet #7 (廃都迷宮セット) stone/parchment plaque tiles:
  // #114..#124 = 1..11, #126..#129 = 12..15, #130 = 16+, #72..#97 = A..Z
  function getDungeonPlaqueGlyph(chipsetId, idx) {
    if (chipsetId !== 7) return null;
    if (idx >= 114 && idx <= 124) return String(idx - 113);
    if (idx >= 126 && idx <= 129) return String(idx - 114);
    if (idx === 130) return '16+';
    if (idx >= 72 && idx <= 97) return String.fromCharCode(65 + (idx - 72));
    return null;
  }

  // Map ChipSet tile index (for indoor UI icon buttons & dungeon puzzle plaques) to friendly labels
  function getTileHintLabel(idx, chipsetId = 0) {
    const plaque = getDungeonPlaqueGlyph(chipsetId, idx);
    if (plaque) return `标牌「${plaque}」（点击可调整）`;
    if (idx === 142 || idx === 136) return '在此休整（Zz）';
    if (idx === 131 || idx === 125) return '查看情报 / 状态';
    if (idx === 138 || idx === 132) return '系统设定';
    if (idx === 143 || idx === 137) return '解散伙伴';
    if (idx === 139 || idx === 133) return '确认 / 行动';
    if (idx === 140 || idx === 134) return '离开此处';
    return '';
  }

  // ChipSet #6 (廃都セット) indices 120..143 are exclusively legacy RM2K pixel UI buttons & 編成可能 tiles
  function isIndoorHudTile(chipsetId, idx) {
    return chipsetId === 6 && idx >= 120 && idx <= 143;
  }

  const INDOOR_HUD_ICONS = {
    rest: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="M12.6 10.2A5.2 5.2 0 0 1 5.8 3.4a5.4 5.4 0 1 0 6.8 6.8Z"/><path d="M10.8 2.6v2M9.8 3.6h2"/></svg>',
    disband: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><circle cx="5.5" cy="5.2" r="2"/><path d="M2.2 12.6c.4-2.1 1.7-3.3 3.3-3.3 1.6 0 2.9 1.2 3.3 3.3"/><path d="M10.4 5.6l3.4 3.4M13.8 5.6l-3.4 3.4"/></svg>',
    info: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="2.2" width="10" height="11.6" rx="1.2"/><path d="M5.5 5.6h5M5.5 8.2h5M5.5 10.8h3.2"/></svg>',
    system: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="2.3"/><path d="M8 2.1v1.5M8 12.4v1.5M2.1 8h1.5M12.4 8h1.5M3.8 3.8l1.1 1.1M11.1 11.1l1.1 1.1M12.2 3.8l-1.1 1.1M4.9 11.1l-1.1 1.1"/></svg>',
    party: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><circle cx="5.8" cy="5.2" r="2"/><circle cx="10.8" cy="5.8" r="1.7"/><path d="M2.4 12.8c.4-2.1 1.8-3.3 3.4-3.3s3 1.2 3.4 3.3"/><path d="M9.6 9.8c1.5.1 2.7 1.1 3.1 3"/></svg>',
    exit: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 3H3.6v10h2.9"/><path d="M7.5 8h5.5M10.7 5.5L13.2 8l-2.5 2.5"/></svg>',
    help: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="5.6"/><path d="M6.4 6.3a1.7 1.7 0 1 1 2.5 1.5c-.6.3-.9.7-.9 1.4"/><circle cx="8" cy="11.3" r="0.5" fill="currentColor" stroke="none"/></svg>'
  };

  function classifyIndoorHudTile(idx) {
    if (idx >= 126 && idx <= 129) {
      return { kind: 'badge', key: 'party_ok', label: '编成可能', enabled: true };
    }
    if (idx >= 120 && idx <= 123) {
      return { kind: 'badge', key: 'party_no', label: '不可编成', enabled: false };
    }
    if (idx === 136 || idx === 142 || idx === 133 || idx === 139) {
      const enabled = (idx === 136 || idx === 133);
      return {
        kind: 'button',
        order: 1,
        key: 'rest',
        label: '休息',
        enabled,
        title: enabled ? '在此休整，结束今日并推进日程' : '当前时段尚不可休息',
        disabledToast: '当前时段尚不可休息'
      };
    }
    if (idx === 137 || idx === 143) {
      const enabled = (idx === 137);
      return {
        kind: 'button',
        order: 2,
        key: 'disband',
        label: '解散',
        enabled,
        title: enabled ? '解散同行伙伴或卸下待机同伴装备' : '当前不可解散伙伴',
        disabledToast: '当前不可解散伙伴'
      };
    }
    if (idx === 125 || idx === 131) {
      const enabled = (idx === 125);
      return {
        kind: 'button',
        order: 3,
        key: 'info',
        label: '说明',
        enabled,
        title: enabled ? '查看关于编队与休息的说明' : '当前暂不可查看说明',
        disabledToast: '当前暂不可查看说明'
      };
    }
    if (idx === 132 || idx === 138) {
      const enabled = (idx === 132);
      return {
        kind: 'button',
        order: 4,
        key: 'system',
        label: '设定',
        enabled,
        title: enabled ? '打开原版系统设定（主角外观 / 音乐 / 文字 / 提示）' : '当前暂不可打开系统设定',
        disabledToast: '当前暂不可打开系统设定'
      };
    }
    if (idx === 124 || idx === 130) {
      const enabled = (idx === 124);
      return {
        kind: 'button',
        order: 2,
        key: 'party',
        label: '编成',
        enabled,
        title: enabled ? '编组队伍' : '当前不可编组队伍',
        disabledToast: '当前不可编组队伍'
      };
    }
    if (idx === 134 || idx === 140) {
      const enabled = (idx === 134);
      return {
        kind: 'button',
        order: 5,
        key: 'exit',
        label: '离开',
        enabled,
        title: enabled ? '离开此处' : '当前不可离开',
        disabledToast: '当前不可离开'
      };
    }
    if (idx === 135 || idx === 141) {
      const enabled = (idx === 135);
      return {
        kind: 'button',
        order: 3,
        key: 'help',
        label: '提示',
        enabled,
        title: enabled ? '查看提示' : '当前暂无提示',
        disabledToast: '当前暂无提示'
      };
    }
    return null;
  }

  class RuinaGame {
    constructor() {
      this.db = null;
      this.mapTree = null;
      this.manifest = {};
      this.mapCache = new Map();
      this.faceImgCache = new Map();
      this.chipsetImgCache = new Map();
      this._chipsetRetryAfter = new Map();
      this._elCache = new Map();
      this._chipsetUrlCache = new Map();
      this._dbIdx = null;
      this._stateVersion = 0;
      this._visibleEventsCache = null;
      this._canvasMetricsDirty = true;
      this._faceDrawSeq = 0;
      this._lastPanoViewportSig = '';

      this.currentMap = null;
      this.erasedEvents = new Set();
      this.pictures = new Map();
      this.hoveredEvent = null;
      this._indoorHudSig = '';
      this._indoorHudVisible = false;

      // RM2K Dungeon Fog-of-War (TileSubstitution 11750) state
      this.lowerTileSubs = new Map();
      this.upperTileSubs = new Map();
      this.hasLowerDungeonFog = false;
      this.hasUpperShroudFog = false;
      this.hasDungeonFog = false;
      this.fogAlpha = null;
      this.fogCanvas = null;
      this.fogBlurCanvas = null;
      this._fogDirty = true;
      this._fogAnimating = false;
      this._fogAnyVisible = false;
      this._fogLastCamSig = '';

      // RM2K Pan Screen (11060) camera offset state
      this.cameraPanX = 0;
      this.cameraPanY = 0;
      this._panAnimToken = 0;

      this.state = this.createEmptyState();
      this.interpreter = new window.RuinaInterpreter(this);
      this.battleEngine = new window.RuinaBattleEngine(this);

      this.dialogueResolver = null;
      this.choiceResolver = null;
      this._diaryBuf = [];
      this._diaryBufChars = 0;
      this._diaryLastSpeaker = null;
      this.choiceSelectedIdx = 0;
      this.choiceItems = [];
      this.choiceCancelType = 0;
      this.choiceHasCancelBtn = false;
      this.typingTimer = null;
      this.fullMessageHtml = '';
      this.isTyping = false;

      // Main game screen keyboard focus zone: 'map' | 'indoor' | 'folio'
      this.gameFocusZone = 'map';
      this.indoorFocusIdx = 0;
      this.folioFocusId = 'btn-save';
      this._folioPrefCol = 0;

      this.keyWaitResolver = null;
      this.lastKeyCode = 0;
      this._lastKeyAt = 0;
      this._lastPollKeyAt = 0;

      // Modal keyboard navigation state
      this.activeModal = null; // 'menu' | 'save' | 'shop' | 'music' | 'about'
      this.activeModalCloseFn = null;
      this.menuTab = 'status';
      this.bagCategory = 'items'; // 'items' | 'equip' | 'books'
      this.equipActorId = null;
      this.skillActorId = null;
      this.shopTab = 'buy';
      this.shopType = 0;
      this.shopRenderFn = null;
      this.modalFocusIdx = 0;
      this.modalFocusZone = 'tabs';
      this.menuBodyPart = 'rows'; // 'rows'（分类/成员行）| 'cards'（卡片区）

      this.animFrame = null;
      this._renderPaused = false;
      this._titleParticleRaf = null;
      this._titleParticlesCtrl = null;
      this.inGame = false;
      this._sessionToken = 0;
      this._mapLoadSeq = 0;
      this._activeMapLoads = new Set();
      this._loadingMap = false;
      this._deferredAutoCheck = false;
      this._autoCheckTimer = null;
      this._heroNameCleanup = null;
      this._numberInputCleanup = null;
    }

    _beginMapLoad() {
      const id = ++this._mapLoadSeq;
      this._activeMapLoads.add(id);
      this._loadingMap = true;
      return id;
    }

    _endMapLoad(id) {
      if (id !== undefined) this._activeMapLoads.delete(id);
      else this._activeMapLoads.clear();
      this._loadingMap = this._activeMapLoads.size > 0;
    }

    _scheduleAutoCheck(delayMs = 60, customFn = null) {
      if (this._autoCheckTimer) {
        clearTimeout(this._autoCheckTimer);
        this._autoCheckTimer = null;
      }
      const sessionToken = this._sessionToken;
      this._autoCheckTimer = setTimeout(() => {
        this._autoCheckTimer = null;
        if (this._sessionToken !== sessionToken || !this.inGame) return;
        if (customFn) customFn();
        else this.checkAutoEvents();
      }, delayMs);
    }

    _flushDeferredAutoCheck() {
      if (this.inGame && this._deferredAutoCheck && !this.activeModal && !this.interpreter.running && !this.battleEngine.active && !this._loadingMap) {
        this._deferredAutoCheck = false;
        this._scheduleAutoCheck(40);
      }
    }

    createEmptyState() {
      return {
        mapId: 2,
        playerX: 9,
        playerY: 7,
        gold: 0,
        switches: {},
        variables: {},
        items: {},
        party: [],
        actors: {},
        faceName: '',
        faceIndex: 0,
        battleMusic: '',
        battleEndMusic: '',
        gameoverMusic: '',
        diary: [],
        playTimeSec: 0
      };
    }

    async boot() {
      this.bindGlobalUI();
      this.startTitleParticles();

      try {
        const [dbRes, lmtRes, manRes] = await Promise.all([
          fetch('data/database.json'),
          fetch('data/maptree.json'),
          fetch('assets_hd/manifest.json')
        ]);
        this.db = await dbRes.json();
        this._buildDbIndex();
        this.mapTree = await lmtRes.json();
        this.manifest = await manRes.json();
        await window.RuinaAudio.init();

        // 预热系统音效（光标/确认/取消），避免首次移动光标或确认时 fetch+decode 延迟
        try {
          ['cursor', 'decision', 'cancel'].map(k => this.getSystemSe(k)).filter(Boolean)
            .forEach(n => window.RuinaAudio._preloadSeBuffer(n));
        } catch (e) {}

        window.RuinaAudio.onTrackChange = (key, label) => {
          const el = document.getElementById('hud-bgm-name');
          if (el) el.textContent = label;
          const modalNow = document.getElementById('music-modal-now');
          if (modalNow) modalNow.textContent = `当前：${label}`;
          const titlePill = document.getElementById('title-audio-pill');
          const titleLbl = document.getElementById('title-bgm-label');
          if (titlePill && titleLbl) {
            if (key && key !== '(OFF)') {
              titleLbl.textContent = label;
              titlePill.classList.remove('hidden');
            } else {
              titlePill.classList.add('hidden');
            }
          }
          this.refreshMusicHallHighlight();
        };
        // 启动进入标题画面即播放标题曲《冒险序曲（Overture）》
        window.RuinaAudio.playBGM('overture', { fadein: 600 });
        this._syncNativeSoundVibrateState();
      } catch (err) {
        console.error(err);
        this.showToast('数据载入异常，请通过「启动废都物语高清重制版.bat」打开游戏。');
      }
    }

    // Convert RM2K ExFont icon codes ($A, $B, $C, $E, $n...) into clean classical symbols
    formatDisplayName(raw) {
      if (!raw) return '';
      return String(raw)
        .replace(/\$A/g, '⚔ ')
        .replace(/\$B/g, '⛨ ')
        .replace(/\$C/g, '✧ ')
        .replace(/\$E/g, '❖ ')
        .replace(/\$n/g, '⚗ ')
        .replace(/\$[A-Za-z]/g, '')
        .trim();
    }

    // ---- ASSET RESOLUTION (HD Watercolor first -> Original fallback) ----
    resolveAsset(category, name) {
      if (!name) return '';
      const catMap = this.manifest[category];
      if (catMap && catMap[name]) return catMap[name];
      if (category === 'Backdrop' && name === 'default_cave' && catMap && catMap.default_cave) {
        return catMap.default_cave;
      }
      return `assets_original/${category}/${encodeURIComponent(name + '.png')}`;
    }

    _el(id) {
      let el = this._elCache.get(id);
      if (!el || !el.isConnected) {
        el = document.getElementById(id);
        if (el) this._elCache.set(id, el);
      }
      return el;
    }

    _bumpStateVersion() {
      this._stateVersion = (this._stateVersion + 1) | 0;
      this._visibleEventsCache = null;
    }

    _buildDbIndex() {
      const mk = (arr) => {
        const m = new Map();
        if (Array.isArray(arr)) for (const x of arr) if (x && x.id !== undefined) m.set(x.id, x);
        return m;
      };
      const db = this.db || {};
      this._dbIdx = {
        actors: mk(db.actors),
        items: mk(db.items),
        skills: mk(db.skills),
        chipsets: mk(db.chipsets),
        enemies: mk(db.enemies),
        troops: mk(db.troops),
        states: mk(db.states),
        attributes: mk(db.attributes),
        commonEvents: mk(db.commonEvents)
      };
    }

    _dbGet(kind, id) {
      const m = this._dbIdx && this._dbIdx[kind];
      return m ? m.get(id) : undefined;
    }

    getSystemSe(key) {
      if (!this.db || !this.db.system) return '';
      const map = { cursor: 'cursorSe', decision: 'decisionSe', cancel: 'cancelSe', buzzer: 'buzzerSe' };
      const obj = this.db.system[map[key]];
      return obj ? obj.name : '';
    }

    // ---- ACTOR & INVENTORY STATE ----
    initActorsFromDb() {
      this.state.actors = {};
      for (const a of this.db.actors) {
        const initLv = Math.max(1, a.initLevel || 1);
        const eq = (a.initialEquipment || [0, 0, 0, 0, 0]).slice(0, 5);
        while (eq.length < 5) eq.push(0);
        const actorState = {
          id: a.id,
          name: a.name || '',
          title: a.title || '',
          faceName: a.faceName || '',
          faceIndex: a.faceIndex || 0,
          level: initLv,
          exp: 0,
          hp: 100,
          mp: 20,
          equipment: eq,
          skills: [],
          states: [],
          bonus: { maxHp: 0, maxMp: 0, atk: 0, def: 0, spi: 0, agi: 0 }
        };
        this.state.actors[a.id] = actorState;
        this.syncActorSkillsForLevel(actorState);
        const st = this.getActorStats(a.id);
        actorState.hp = st.maxHp;
        actorState.mp = st.maxMp;
      }
      this.state.party = (this.db.system.party || []).slice();
    }

    getActor(id) { return this.state.actors[id] || null; }

    getPartyActors() {
      return this.state.party.map((id) => this.state.actors[id]).filter(Boolean);
    }

    addPartyMember(actorId) {
      if (!this.state.actors[actorId]) return;
      if (!this.state.party.includes(actorId)) {
        this.state.party.push(actorId);
        this._bumpStateVersion();
      }
    }

    removePartyMember(actorId) {
      this.state.party = this.state.party.filter((id) => id !== actorId);
      this._bumpStateVersion();
    }

    syncActorSkillsForLevel(actorState) {
      const def = this._dbGet('actors', actorState.id);
      if (!def || !def.skills) return;
      for (const sk of def.skills) {
        if (sk.level <= actorState.level && !actorState.skills.includes(sk.skillId)) {
          actorState.skills.push(sk.skillId);
        }
      }
    }

    getActorStats(actorId) {
      const a = this.state.actors[actorId];
      const def = this._dbGet('actors', actorId);
      if (!a || !def) return { maxHp: 50, maxMp: 10, atk: 10, def: 10, spi: 10, agi: 10 };
      const idx = Math.max(0, Math.min(49, (a.level || 1) - 1));
      const p = def.parameters || {};
      const pick = (k, fb) => (p[k] && p[k][idx] !== undefined ? p[k][idx] : fb);
      const stats = {
        maxHp: pick('maxHp', 60) + (a.bonus.maxHp || 0),
        maxMp: pick('maxMp', 15) + (a.bonus.maxMp || 0),
        atk: pick('atk', 12) + (a.bonus.atk || 0),
        def: pick('def', 10) + (a.bonus.def || 0),
        spi: pick('spi', 10) + (a.bonus.spi || 0),
        agi: pick('agi', 10) + (a.bonus.agi || 0)
      };
      for (const itemId of (a.equipment || [])) {
        if (!itemId) continue;
        const it = this._dbGet('items', itemId);
        if (it) {
          stats.atk += it.atkPoints1 || 0;
          stats.def += it.defPoints1 || 0;
          stats.spi += it.spiPoints1 || 0;
          stats.agi += it.agiPoints1 || 0;
        }
      }
      stats.maxHp = Math.max(1, stats.maxHp);
      stats.maxMp = Math.max(0, stats.maxMp);
      return stats;
    }

    expForNextLevel(actorId) {
      const a = this.state.actors[actorId];
      const def = this._dbGet('actors', actorId);
      const base = (def && def.expBase) || 30;
      const lv = (a && a.level) || 1;
      return Math.round(base * lv * (1 + lv * 0.28));
    }

    gainExp(actorId, amount) {
      const a = this.state.actors[actorId];
      if (!a || amount <= 0) return false;
      a.exp += amount;
      let leveled = false;
      const ttexpActorId = Math.max(1, Math.min(4, Number(this.state.variables && this.state.variables[2]) || 1));
      const countedForTtexp = actorId >= 1 && actorId <= ttexpActorId && this.state.party.includes(actorId);
      while (a.level < 50 && a.exp >= this.expForNextLevel(actorId)) {
        const levelExp = this.expForNextLevel(actorId);
        a.exp -= levelExp;
        if (countedForTtexp && this.inGame && this.state.variables
            && Number.isFinite(Number(this.state.variables[28]))) {
          // Keep CE32's EXP-sum minus expedition-start baseline stable across level-up rollover.
          this.state.variables[28] = Number(this.state.variables[28]) - levelExp;
        }
        a.level++;
        this.syncActorSkillsForLevel(a);
        const st = this.getActorStats(actorId);
        a.hp = st.maxHp;
        a.mp = st.maxMp;
        leveled = true;
      }
      return leveled;
    }


    fullHealParty() {
      for (const a of this.getPartyActors()) {
        const st = this.getActorStats(a.id);
        a.hp = st.maxHp;
        a.mp = st.maxMp;
        a.states = [];
      }
      this.renderPartySidebar();
    }

    changeItem(itemId, delta) {
      if (!itemId) return;
      const cur = this.state.items[itemId] || 0;
      const next = Math.max(0, Math.min(99, cur + delta));
      if (next === 0) delete this.state.items[itemId];
      else this.state.items[itemId] = next;
      this._bumpStateVersion();
    }

    getItemCount(itemId) { return this.state.items[itemId] || 0; }
    hasItem(itemId, includeEquipped = true) {
      if (this.getItemCount(itemId) > 0) return true;
      if (!includeEquipped || !this.state || !Array.isArray(this.state.party)) return false;
      return this.state.party.some((aid) => {
        const a = this.state.actors && this.state.actors[aid];
        return a && Array.isArray(a.equipment) && a.equipment.includes(itemId);
      });
    }

    isDualWieldActor(actorId) {
      const def = this.db && this.db.actors && this._dbGet('actors', actorId);
      return !!(def && def.twoWeapon);
    }

    isEquipmentLockedActor(actorId) {
      const def = this.db && this.db.actors && this._dbGet('actors', actorId);
      return !!(def && def.lockEquipment);
    }

    canActorEquip(actorId, it) {
      if (!it || it.type < 1 || it.type > 5) return false;
      if (this.isEquipmentLockedActor(actorId)) return false;
      // Dual-wielding actors (e.g. Fran / Rogue protagonist) cannot equip shields (type 2)
      if (it.type === 2 && this.isDualWieldActor(actorId)) return false;
      if (it.actorSet && it.actorSet.length > 0) {
        return it.actorSet.includes(actorId);
      }
      return true;
    }

    // ---- AUTHENTIC RUINA CURSED EQUIPMENT SYSTEM (CE 100 + Map 8 Great Temple Uncurse) ----
    // Cursed IDs from CE 100: 534(夜母之剑), 644(魔甲胄), 733(骷髅假面), 835(魔将外套), 784..787(秘石, protagonist only)
    getCurseVarId(actorId, slot) {
      if (slot < 0 || slot > 4) return 0;
      if (actorId >= 1 && actorId <= 4) return 361 + slot; // Protag: 361..365
      if (actorId >= 5 && actorId <= 14) {
        const bases = [361, 371, 381, 391, 401];
        return bases[slot] + actorId; // Companions: 366..415 (matches CE 100 & Map 8 ev#11)
      }
      return 0;
    }

    isCursedItem(itemId, actorId = 0) {
      if (itemId === 534 || itemId === 644 || itemId === 733 || itemId === 835) return true;
      if (itemId >= 784 && itemId <= 787 && actorId >= 1 && actorId <= 4) return true;
      return false;
    }

    isSlotCursed(actorId, slot) {
      const a = this.state && this.state.actors && this.state.actors[actorId];
      if (!a || slot < 0 || slot > 4) return false;
      const eid = a.equipment[slot] || 0;
      if (!eid) return false;
      if (this.isCursedItem(eid, actorId)) {
        // Ensure RM2K curse variable is synced so Map 8 Great Temple recognizes saves that equipped it earlier!
        const vid = this.getCurseVarId(actorId, slot);
        if (vid && this.state.variables && !this.state.variables[vid]) {
          this.state.variables[vid] = eid;
        }
        return true;
      }
      return false;
    }

    // ---- AUTHENTIC RM2K EQUIPMENT PASSIVE EFFECTS (Secret Stones, Accessories, Weapons, Armors) ----
    getActorEquipEffects(actor) {
      const fx = {
        halfSpCost: false,
        raiseEvasion: false,
        preventCritical: false,
        preemptive: false,
        dualAttack: false,
        attackAll: false,
        ignoreEvasion: false,
        weaponCritBonus: 0,
        weaponSpCost: 0,
        weaponStateInflicts: [],
        resistedAttrs: new Set(),
        stateResists: new Map()
      };
      if (!actor || !Array.isArray(actor.equipment) || !this.db || !this.db.items) return fx;
      for (let s = 0; s < 5; s++) {
        const eid = actor.equipment[s] || 0;
        if (!eid) continue;
        const it = this._dbGet('items', eid);
        if (!it) continue;
        if (it.halfSpCost) fx.halfSpCost = true;
        if (it.raiseEvasion) fx.raiseEvasion = true;
        if (it.preventCritical) fx.preventCritical = true;
        if (it.type === 1) {
          if (it.preemptive) fx.preemptive = true;
          if (it.dualAttack) fx.dualAttack = true;
          if (it.attackAll) fx.attackAll = true;
          if (it.ignoreEvasion) fx.ignoreEvasion = true;
          if (it.criticalHit) fx.weaponCritBonus += it.criticalHit;
          if (it.spCost) fx.weaponSpCost += it.spCost;
          if (Array.isArray(it.stateSet) && it.stateSet.length && (it.stateChance || 0) > 0) {
            fx.weaponStateInflicts.push({ stateSet: it.stateSet, chance: it.stateChance });
          }
        } else if (it.type >= 2 && it.type <= 5) {
          if (Array.isArray(it.attributeSet)) {
            for (const aid of it.attributeSet) fx.resistedAttrs.add(aid);
          }
          if (Array.isArray(it.stateSet) && it.stateSet.length) {
            const ch = it.stateChance > 0 ? it.stateChance : 100;
            for (const sid of it.stateSet) {
              const prev = fx.stateResists.get(sid) || 0;
              if (ch > prev) fx.stateResists.set(sid, ch);
            }
          }
        }
      }
      return fx;
    }

    getSkillSpCost(actor, skill) {
      const raw = (skill && skill.spCost) || 0;
      if (raw <= 0) return 0;
      const fx = this.getActorEquipEffects(actor);
      // Exact RM2K Game_Battler::CalculateSkillCost: (cost + 1) / 2 rounded down
      return fx.halfSpCost ? Math.floor((raw + 1) / 2) : raw;
    }

    // Authentic RM2000 weapon-attribute (Attr #1..#10) resolution:
    // Weapons (type === 1, including off-hand weapon for dual-wield actors) provide weapon attributes.
    // Unarmed state (no weapon equipped) grants Attr #8 (格斗), matching original hidden Item #851.
    getActorWeaponAttributes(actor) {
      const attrs = new Set();
      if (!actor) return attrs;
      let hasWeapon = false;
      for (const itemId of (actor.equipment || [])) {
        if (!itemId) continue;
        const it = this._dbGet('items', itemId);
        if (!it || it.type !== 1) continue;
        hasWeapon = true;
        for (const aid of (it.attributeSet || [])) {
          if (aid >= 1 && aid <= 10) attrs.add(aid);
        }
      }
      if (!hasWeapon) {
        attrs.add(8); // Item #851 (素手/空手): 格斗
      }
      return attrs;
    }

    // Authentic RM2000 skill weapon-attribute restriction check:
    // Any normal skill (type === 0) with affectAttrDefence === false that specifies weapon attributes (Attr #1..#10)
    // requires the actor's equipped weapon(s) to possess ALL specified weapon attributes (e.g. 狙击 requires 4:射击,
    // 真空斩 requires 1:斩击 + 9:魔法, $C spells require 9:魔法).
    checkSkillWeaponRequirement(actor, skill) {
      if (!actor || !skill || skill.type !== 0 || skill.affectAttrDefence) {
        return { ok: true, missing: [], missingText: '' };
      }
      const required = (skill.attributeEffects || []).filter((aid) => aid >= 1 && aid <= 10);
      if (required.length === 0) {
        return { ok: true, missing: [], missingText: '' };
      }
      const WEAPON_ATTR_NAMES = {
        1: '斩击', 2: '刺突', 3: '重打', 4: '射击', 5: '鞭',
        6: '暗杀', 7: '长大', 8: '格斗', 9: '魔力($C)', 10: '魔物'
      };
      const have = this.getActorWeaponAttributes(actor);
      const missing = required.filter((aid) => !have.has(aid));
      if (missing.length === 0) {
        return { ok: true, missing: [], missingText: '' };
      }
      return {
        ok: false,
        missing,
        missingText: missing.map((aid) => WEAPON_ATTR_NAMES[aid] || `属性${aid}`).join('+')
      };
    }

    // Authentic RM2000 attribute damage multiplier combining base C rank, equipment resistance (+1),
    // and in-battle skill resistance/weakness shifts (battleAttrShifts: -1 weakness .. +1 resistance).
    computeAttrDamageMult(attrIds, equipResistedSet = null, battleAttrShifts = null) {
      if (!Array.isArray(attrIds) || attrIds.length === 0) return 1.0;
      const hasEquip = !!(equipResistedSet && equipResistedSet.size > 0);
      const hasShift = !!(battleAttrShifts && Object.keys(battleAttrShifts).length > 0);
      if (!hasEquip && !hasShift) return 1.0;

      const attrsDb = (this.db && this.db.attributes) || [];
      let type0Mult = 1.0;
      let type0Floor = 0.0;
      let hasType0Shift = false;
      let type1Mult = 1.0;

      for (const aid of attrIds) {
        if (aid === 28 || aid === 18 || aid >= 42) continue;
        // Ruina's Type-0 minimum damage guarantee attributes: 12 (5%), 13 (10%), 14 (25%), 15 (50%)
        if (aid >= 12 && aid <= 15) {
          const gAttr = this._dbGet('attributes', aid);
          const gFloor = (gAttr && typeof gAttr.cRate === 'number') ? (gAttr.cRate / 100) : 0;
          if (gFloor > type0Floor) type0Floor = gFloor;
          continue;
        }
        const eqShift = (hasEquip && equipResistedSet.has(aid)) ? 1 : 0;
        const bShift = (hasShift && typeof battleAttrShifts[aid] === 'number') ? battleAttrShifts[aid] : 0;
        const totalShift = eqShift + bShift;
        if (totalShift === 0) continue;

        const attr = this._dbGet('attributes', aid);
        const rates = attr
          ? [
              typeof attr.aRate === 'number' ? attr.aRate : 200,
              typeof attr.bRate === 'number' ? attr.bRate : 150,
              typeof attr.cRate === 'number' ? attr.cRate : 100,
              typeof attr.dRate === 'number' ? attr.dRate : 50,
              typeof attr.eRate === 'number' ? attr.eRate : 0
            ]
          : [200, 150, 100, 50, 0];
        const rankIdx = Math.max(0, Math.min(4, 2 + totalShift));
        const factor = Math.max(0, rates[rankIdx] / 100);
        const isType0 = attr ? (attr.type === 0) : (aid >= 1 && aid <= 10);

        if (isType0) {
          if (!hasType0Shift) {
            type0Mult = factor;
            hasType0Shift = true;
          } else if (factor < type0Mult && totalShift > 0) {
            type0Mult = factor;
          } else if (factor > type0Mult && totalShift < 0) {
            type0Mult = factor;
          }
        } else {
          type1Mult *= factor;
        }
      }

      if (hasType0Shift && type0Floor > 0 && type0Mult < type0Floor) {
        type0Mult = type0Floor;
      }
      return Math.max(0, Math.min(3.0, type0Mult * type1Mult));
    }

    getActorAttrDamageMult(actor, attrIds) {
      if (!actor || !Array.isArray(attrIds) || attrIds.length === 0) return 1.0;
      const fx = this.getActorEquipEffects(actor);
      return this.computeAttrDamageMult(attrIds, fx.resistedAttrs, actor.battleAttrShifts);
    }

    formatEquipPassiveSummary(actor) {
      const fx = this.getActorEquipEffects(actor);
      const tags = [];
      if (fx.halfSpCost) tags.push('消费MP半减');
      if (fx.raiseEvasion) tags.push('回避率上升');
      if (fx.preventCritical) tags.push('防会心');
      if (fx.preemptive) tags.push('先制攻击');
      if (fx.dualAttack) tags.push('二回攻击');
      if (fx.attackAll) tags.push('全体攻击');
      if (fx.ignoreEvasion) tags.push('必中');
      const elemMap = { 21: '火', 22: '水', 23: '雷', 24: '圣', 25: '暗', 26: '空', 27: '地' };
      const elemRes = Object.keys(elemMap).filter((k) => fx.resistedAttrs.has(Number(k))).map((k) => elemMap[k]);
      if (elemRes.length) tags.push(`耐:${elemRes.join('')}`);
      if (fx.resistedAttrs.has(28)) tags.push('回复魔法减半(诅咒)');
      const immCount = Array.from(fx.stateResists.values()).filter((v) => v >= 100).length;
      if (fx.stateResists.get(1) >= 100) tags.push('即死免疫');
      if (immCount >= 20) tags.push('全异常免疫');
      else if (immCount > 0) tags.push(`异常免疫×${immCount}`);
      else if (fx.stateResists.size > 0) tags.push(`异常抗性×${fx.stateResists.size}`);
      return tags;
    }

    hasHealCurse(actor) {
      // Authentic RM2K Attr 28 (HP回复 resistance): Skull Mask (733), Demon Armor (644), Demon General's Cloak (835)
      return this.getActorEquipEffects(actor).resistedAttrs.has(28);
    }

    syncCurseVariables() {
      if (!this.state || !this.state.actors || !this.state.variables) return;
      for (let aid = 1; aid <= 14; aid++) {
        const a = this.state.actors[aid];
        if (!a || !Array.isArray(a.equipment)) continue;
        for (let s = 0; s < 5; s++) {
          const vid = this.getCurseVarId(aid, s);
          if (!vid) continue;
          const eid = a.equipment[s] || 0;
          if (eid && this.isCursedItem(eid, aid)) {
            this.state.variables[vid] = eid;
          } else if (this.state.variables[vid]) {
            this.state.variables[vid] = 0;
          }
        }
      }
    }

    equipItem(actorId, itemId, fromEvent = false, preferredSlot = null) {
      const a = this.state.actors[actorId];
      const it = this._dbGet('items', itemId);
      if (!a || !it) return { ok: false };
      const dual = this.isDualWieldActor(actorId);
      // RM2K item types: 1=Weapon, 2=Shield, 3=Armor, 4=Helmet, 5=Accessory
      let slot = it.type - 1;
      if (dual && it.type === 1) {
        if (it.twoHanded) {
          slot = 0;
        } else if (preferredSlot === 0 || preferredSlot === 1) {
          slot = preferredSlot;
        } else if (a.equipment[0] && !a.equipment[1]) {
          // If main hand is occupied and off-hand is empty, auto-fill off-hand!
          slot = 1;
        } else {
          slot = 0;
        }
      }
      if (slot < 0 || slot > 4) return { ok: false };
      if (dual && it.type === 2 && !fromEvent) return { ok: false };

      if (!fromEvent) {
        // Block any equipment changes on RM2K lockEquipment actors (summoned beasts/spirits & temporary guests!)
        if (this.isEquipmentLockedActor(actorId)) {
          return { ok: false, lockedActor: true };
        }
        // Block replacing a cursed-locked slot (or a two-handed swap that would forcibly unequip a cursed hand)
        if (this.isSlotCursed(actorId, slot)) {
          return { ok: false, blockedByCurse: true, cursedId: a.equipment[slot] };
        }
        if (slot === 0 && it.twoHanded && this.isSlotCursed(actorId, 1)) {
          return { ok: false, blockedByCurse: true, cursedId: a.equipment[1] };
        }
        if (slot === 1 && a.equipment[0]) {
          const curWep = this._dbGet('items', a.equipment[0]);
          if (curWep && curWep.twoHanded && this.isSlotCursed(actorId, 0)) {
            return { ok: false, blockedByCurse: true, cursedId: a.equipment[0] };
          }
        }
        if (this.getItemCount(itemId) <= 0) return { ok: false };
        // Prevent silently losing unequipped old gear if returning it would exceed the 99-item bag cap
        const returnCounts = {};
        const addReturn = (rid) => {
          if (!rid) return;
          returnCounts[rid] = (returnCounts[rid] || 0) + 1;
        };
        if (a.equipment[slot]) addReturn(a.equipment[slot]);
        if (slot === 0 && it.twoHanded && a.equipment[1]) {
          addReturn(a.equipment[1]);
        } else if (slot === 1 && a.equipment[0]) {
          const curWep = this._dbGet('items', a.equipment[0]);
          if (curWep && curWep.twoHanded) addReturn(curWep.id);
        }
        for (const [ridStr, addQty] of Object.entries(returnCounts)) {
          const rid = Number(ridStr);
          const projected = this.getItemCount(rid) - (rid === itemId ? 1 : 0) + addQty;
          if (projected > 99) {
            return { ok: false, blockedByBagFull: true, fullItemId: rid };
          }
        }
        this.changeItem(itemId, -1);
      }
      const old = a.equipment[slot];
      if (old && (!fromEvent || old !== itemId)) this.changeItem(old, 1);
      // Handle RM2K two-handed weapon <-> off-hand (shield or second weapon) exclusivity
      if (slot === 0 && it.twoHanded && a.equipment[1]) {
        this.changeItem(a.equipment[1], 1);
        a.equipment[1] = 0;
      } else if (slot === 1 && a.equipment[0]) {
        const curWep = this._dbGet('items', a.equipment[0]);
        if (curWep && curWep.twoHanded) {
          this.changeItem(curWep.id, 1);
          a.equipment[0] = 0;
        }
      }
      a.equipment[slot] = itemId;

      // Trigger authentic CE 100 curse lock registration
      let newlyCursed = false;
      if (this.isCursedItem(itemId, actorId)) {
        const vid = this.getCurseVarId(actorId, slot);
        if (vid && this.state.variables) {
          if (!this.state.variables[vid]) newlyCursed = true;
          this.state.variables[vid] = itemId;
        }
        if (newlyCursed && !fromEvent) {
          const clean = this.formatDisplayName(it.name);
          const isStone = itemId >= 784 && itemId <= 787;
          window.RuinaAudio.playSE(isStone ? '椻婥7' : '埫崟5', 80);
          this.addDiary(isStone ? `※ ${a.name} 佩戴了秘石「${clean}」，已与灵魂绑定。` : `※ ☠ ${a.name} 被「${clean}」诅咒了！无法自行卸下！`);
        }
      }
      return { ok: true, newlyCursed, isStone: itemId >= 784 && itemId <= 787 };
    }

    unequipItem(actorId, slot, force = false) {
      const a = this.state.actors[actorId];
      if (!a || slot < 0 || slot > 4) return false;
      const old = a.equipment[slot];
      if (!old) return false;
      if (!force && (this.isEquipmentLockedActor(actorId) || this.isSlotCursed(actorId, slot))) return false;
      if (!force && this.getItemCount(old) >= 99) return false;
      this.changeItem(old, 1);
      a.equipment[slot] = 0;
      if (force) {
        const vid = this.getCurseVarId(actorId, slot);
        if (vid && this.state.variables) this.state.variables[vid] = 0;
      }
      return true;
    }

    // ---- GAME FLOW ----
    clearDialogueAndPrompts() {
      if (this.typingTimer) {
        clearInterval(this.typingTimer);
        this.typingTimer = null;
      }
      this.isTyping = false;
      this._typingOnDone = null;
      this.fullMessageHtml = '';
      if (this._autoAdvanceTimer) {
        clearTimeout(this._autoAdvanceTimer);
        this._autoAdvanceTimer = null;
      }
      if (this.dialogueResolver) {
        const r = this.dialogueResolver;
        this.dialogueResolver = null;
        r();
      }
      if (this.choiceResolver) {
        const r = this.choiceResolver;
        this.choiceResolver = null;
        this.choiceItems = [];
        this.choiceSelectedIdx = 0;
        this.choiceCancelType = 0;
        this.choiceHasCancelBtn = false;
        r(-1);
      }
      if (this.keyWaitResolver) {
        const r = this.keyWaitResolver;
        this.keyWaitResolver = null;
        r(0);
      }
      if (this._heroNameCleanup) {
        const fn = this._heroNameCleanup;
        this._heroNameCleanup = null;
        try { fn(true); } catch (_) {}
      }
      if (this._numberInputCleanup) {
        const fn = this._numberInputCleanup;
        this._numberInputCleanup = null;
        try { fn(true); } catch (_) {}
      }
      const overlay = document.getElementById('dialogue-overlay');
      if (overlay) overlay.classList.add('hidden');
      const portraitCanvas = document.getElementById('dialogue-portrait-canvas');
      if (portraitCanvas) portraitCanvas._faceDrawSeq = ++this._faceDrawSeq;
      const choicesEl = document.getElementById('dialogue-choices');
      if (choicesEl) {
        choicesEl.classList.add('hidden');
        choicesEl.innerHTML = '';
      }
      const textEl = document.getElementById('dialogue-text');
      if (textEl) textEl.innerHTML = '';
    }

    abortActiveFlows() {
      this.flushDiaryBuffer();
      // 1. Invalidate all in-flight async operations & scheduled timers for the previous session
      this._sessionToken = (this._sessionToken || 0) + 1;
      if (this._autoCheckTimer) {
        clearTimeout(this._autoCheckTimer);
        this._autoCheckTimer = null;
      }
      this._deferredAutoCheck = false;
      this._pendingAutoCheck = false;
      this._scriptMovingPlayer = false;
      this._movedByScript = false;
      this._activeMapLoads.clear();
      this._loadingMap = false;

      // 2. Abort interpreter & battle engine first so their promises unwind cleanly without mutating new state
      if (this.interpreter) this.interpreter.stopAll();
      if (this.battleEngine) this.battleEngine.abort();

      // 3. Cancel and settle all pending dialogue/choice/keyWait/name/number prompts & open modals
      this.clearDialogueAndPrompts();
      this.closeAllModals(true);

      // 4. Reset transient stage visuals, Game Over, credits, pictures, camera pan & tooltips
      this.resetTransientStageState();
    }

    resetTransientStageState() {
      this.stopEndingCredits();
      this.hideGameOver();
      this.resetGameFocusZone();
      this.hideIndoorHud();
      this.hideDialogue();
      this.updateExpGauge(null);
      this.pictures.clear();
      const picLayer = document.getElementById('picture-layer');
      if (picLayer) {
        picLayer.innerHTML = '';
        picLayer.style.zIndex = '4';
      }
      const fxLayer = document.getElementById('screen-fx-layer');
      if (fxLayer) {
        fxLayer.style.backgroundColor = 'transparent';
        fxLayer.style.zIndex = '3';
      }
      this.cameraPanX = 0;
      this.cameraPanY = 0;
      this._panAnimToken = (this._panAnimToken || 0) + 1;
      this._lastPanoViewportSig = '';
      this._fogLastCamSig = '';
      this.hoveredEvent = null;
      const tip = document.getElementById('map-tooltip');
      if (tip) tip.classList.add('hidden');
      this.lastKeyCode = 0;
      this._lastKeyAt = 0;
      this._lastPollKeyAt = 0;
      this.erasedEvents.clear();
      this._indoorHudSig = '';
      const craft = document.getElementById('craft-overlay');
      if (craft) craft.classList.add('hidden');
    }

    async startNewGame() {
      if (!this.db || this._loadingMap) return;
      this.abortActiveFlows();
      this._clearRuntimeCaches();
      const sessionToken = this._sessionToken;
      const loadId = this._beginMapLoad();
      try {
        window.RuinaAudio.playSE(this.getSystemSe('decision'), 75);
        if (window.RuinaAudio) {
          window.RuinaAudio.memorizedName = '';
          window.RuinaAudio.battleSavedBgm = '';
          window.RuinaAudio.lastLoopBgm = '';
        }
        this.state = this.createEmptyState();
        this._bumpStateVersion();
        this.initActorsFromDb();
        this.tintScreen(100, 100, 100, 100);
        this.renderDiary();
        this.addDiary('※ 翻开了古老的羊皮纸冒险手记，废都的旅途由此开始。');

        this.showScreen('game-screen');
        this.inGame = true;
        this.startRenderLoop();

        const start = this.mapTree.start || { partyMapId: 2, partyX: 9, partyY: 7 };
        await this.loadMap(start.partyMapId, start.partyX, start.partyY, false);
        if (this._sessionToken !== sessionToken) return;
      } finally {
        this._endMapLoad(loadId);
      }
    }

    returnToTitle() {
      this.inGame = false;
      this._bumpStateVersion();
      this.stopRenderLoop();
      this.abortActiveFlows();
      this._clearRuntimeCaches();
      const diaryEl = document.getElementById('diary-log');
      if (diaryEl) diaryEl.innerHTML = '';
      if (window.RuinaAudio) {
        window.RuinaAudio.memorizedName = '';
        window.RuinaAudio.battleSavedBgm = '';
        window.RuinaAudio.lastLoopBgm = '';
      }
      window.RuinaAudio.playBGM('Tale', { fadein: 600 });
      this.showScreen('title-screen');
      this.refreshTitleMenuFocus();
    }

    // 关于弹窗安全区：按原生虚拟控件实际位置计算四边留白，保证放大后不压控件
    applyAboutModalSafeArea() {
      const overlay = document.getElementById('about-info-modal');
      if (!overlay) return;
      const W = Math.max(1, window.innerWidth || 1440);
      const H = Math.max(1, window.innerHeight || 800);
      const gap = 16;
      let bridge = null;
      try {
        if (window.AndroidApp && window.AndroidApp.getModalSafeArea) {
          const raw = window.AndroidApp.getModalSafeArea();
          bridge = raw ? JSON.parse(raw) : null;
        }
      } catch (_) { bridge = null; }
      let rects = [];
      if (bridge && bridge.webW > 0 && bridge.webH > 0 && Array.isArray(bridge.rects)) {
        const sx = W / bridge.webW;
        const sy = H / bridge.webH;
        rects = bridge.rects.map((r) => {
          const x1 = (Number(r.x) - Number(bridge.webLeft || 0)) * sx;
          const y1 = (Number(r.y) - Number(bridge.webTop || 0)) * sy;
          return { x1, y1, x2: x1 + Number(r.w) * sx, y2: y1 + Number(r.h) * sy };
        }).filter((r) => r.x2 > 0 && r.y2 > 0 && r.x1 < W && r.y1 < H);
      }
      const cx = W / 2;
      let safeL = 0, safeR = W;
      if (rects.length > 0) {
        rects.forEach((r) => {
          // 横跨中心的控件（例如展开的功能栏）不能用左右避让，交给上下避让
          if (r.x1 < cx - 1 && r.x2 > cx + 1) return;
          const midX = (r.x1 + r.x2) / 2;
          if (midX < cx) safeL = Math.max(safeL, r.x2);
          else safeR = Math.min(safeR, r.x1);
        });
      } else if (!bridge || !(bridge.webW > 0)) {
        // 未注入原生桥时的默认布局近似值：左下摇杆右缘 / 右下确认键左缘
        safeL = W * 0.168;
        safeR = W * 0.791;
      }
      let top = 28;
      const fps = document.getElementById('ruina-fps');
      if (fps && fps.style.display !== 'none' && fps.getClientRects().length) {
        const fr = fps.getBoundingClientRect();
        if (fr.height > 0) top = Math.max(top, fr.bottom + 4);
      }
      let padL = Math.max(12, Math.ceil(safeL + gap));
      let padR = Math.max(12, Math.ceil((W - safeR) + gap));
      let padT = Math.max(20, Math.ceil(top + gap));
      let padB = 14;
      // 控件横跨弹窗可用区域时，再用上下边界避开，确保任何自定义布局都不压键
      if (rects.length > 0) {
        const left = padL;
        const right = W - padR;
        rects.forEach((r) => {
          if (r.x2 <= left + 2 || r.x1 >= right - 2) return;
          const midY = (r.y1 + r.y2) / 2;
          if (midY < H / 2) padT = Math.max(padT, Math.ceil(r.y2 + gap));
          else padB = Math.max(padB, Math.ceil(H - r.y1 + gap));
        });
      }
      // 极端自定义按键布局压缩过狠时，保留最小可读宽度
      if (W - padL - padR < W * 0.42) {
        padL = Math.max(12, Math.floor(W * 0.14));
        padR = Math.max(12, Math.floor(W * 0.20));
      }
      overlay.style.setProperty('--about-pad-left', padL + 'px');
      overlay.style.setProperty('--about-pad-right', padR + 'px');
      overlay.style.setProperty('--about-pad-top', padT + 'px');
      overlay.style.setProperty('--about-pad-bottom', padB + 'px');
    }

    // 关于/游戏日志网页弹窗打开期间，临时放开原生触屏屏蔽层（不修改触屏设置）
    syncWebModalTouch() {
      const about = document.getElementById('about-info-modal');
      const log = document.getElementById('log-modal');
      const open = !!((about && !about.classList.contains('hidden')) || (log && !log.classList.contains('hidden')));
      try {
        if (window.AndroidApp && window.AndroidApp.setWebModalTouch) window.AndroidApp.setWebModalTouch(open);
      } catch (_) {}
    }

    refreshTitleMenuFocus() {
      const btns = Array.from(document.querySelectorAll('#title-menu .parchment-btn'));
      if (btns.length === 0) return;
      const idx = ((this.titleFocusIdx || 0) % btns.length + btns.length) % btns.length;
      this.titleFocusIdx = idx;
      btns.forEach((b, i) => b.classList.toggle('title-kb-focus', i === idx));
    }

    hideGameOver() {
      this._gameOverToken = (this._gameOverToken || 0) + 1;
      if (this._gameOverCleanup) {
        const fn = this._gameOverCleanup;
        this._gameOverCleanup = null;
        fn();
      }
      const ov = document.getElementById('gameover-overlay');
      if (ov) ov.classList.add('hidden');
    }

    async triggerGameOver() {
      const sessionToken = this._sessionToken;
      const token = (this._gameOverToken || 0) + 1;
      this._gameOverToken = token;
      this.hideIndoorHud();
      this.clearDialogueAndPrompts();
      this.closeAllModals(true);
      const goBgm = (this.state && this.state.gameoverMusic) || (this.db && this.db.system && this.db.system.gameoverMusic && this.db.system.gameoverMusic.name) || '僎乕儉僆乕僶乕3';
      if (goBgm === '(OFF)') {
        window.RuinaAudio.stopBGM(300);
      } else {
        window.RuinaAudio.playBGM(goBgm, { noAutoResume: true });
      }
      const ov = document.getElementById('gameover-overlay');
      if (ov) {
        ov.classList.remove('hidden');
        await new Promise((resolve) => {
          let settled = false;
          const readyAt = Date.now() + 380;
          const detach = () => {
            ov.removeEventListener('click', onClick);
            window.removeEventListener('keydown', onKey, true);
            if (this._gameOverCleanup === abortCleanup) this._gameOverCleanup = null;
          };
          const finish = () => {
            if (settled) return;
            settled = true;
            detach();
            resolve();
          };
          const abortCleanup = () => {
            detach();
            if (!settled) {
              settled = true;
              resolve();
            }
          };
          const onClick = (e) => {
            if (Date.now() < readyAt) return;
            e.preventDefault();
            e.stopPropagation();
            finish();
          };
          const onKey = (e) => {
            if (this.activeModal) return;
            if (e.ctrlKey || e.metaKey || e.altKey || /^F\d+$/.test(e.key)) return;
            e.preventDefault();
            e.stopPropagation();
            if (Date.now() < readyAt) return;
            const k = e.key;
            if (k === 'Enter' || k === ' ' || k === 'z' || k === 'Z' || k === 'Escape' || k === 'x' || k === 'X') {
              finish();
            }
          };
          this._gameOverCleanup = abortCleanup;
          ov.addEventListener('click', onClick);
          window.addEventListener('keydown', onKey, true);
        });
        if (this._gameOverToken !== token || this._sessionToken !== sessionToken || !this.inGame) return;
        ov.classList.add('hidden');
      } else {
        await this.showMessage('你倒下了……\n但这不过是一夜之梦，只是众多可能性之一。\n再次站起来，继续探索吧。');
        if (this._gameOverToken !== token || this._sessionToken !== sessionToken || !this.inGame) return;
      }
      if (this._gameOverToken !== token || this._sessionToken !== sessionToken || !this.inGame) return;
      this.returnToTitle();
    }

    showScreen(id) {
      document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
      const target = document.getElementById(id);
      if (target) target.classList.add('active');
      if (id === 'title-screen') {
        this.startTitleParticles();
      } else {
        this.stopTitleParticles();
      }
      if (id === 'game-screen') this.scheduleGameShellWidth(2);
      try {
        if (window.AndroidApp && typeof window.AndroidApp.setTitleMode === 'function') {
          window.AndroidApp.setTitleMode(id === 'title-screen');
        }
      } catch (e) {}
    }

    // ---- MAP LOADING & EVENTS ----
    _lruGet(map, key) {
      if (!map.has(key)) return undefined;
      const v = map.get(key);
      map.delete(key);
      map.set(key, v);
      return v;
    }

    _lruSet(map, key, val, max) {
      if (map.has(key)) map.delete(key);
      map.set(key, val);
      while (map.size > max) {
        const oldest = map.keys().next().value;
        if (oldest === key) break;
        map.delete(oldest);
      }
    }

    // 回标题 / 新游戏时释放运行时缓存（地图 JSON、头像 Image、图片层、音频 Blob）
    _clearRuntimeCaches() {
      try { this.mapCache.clear(); } catch (_) {}
      try { this.faceImgCache.clear(); } catch (_) {}
      try {
        if (this.pictures && this.pictures.size) {
          this.pictures.forEach((rec) => {
            try { if (rec && rec.el && rec.el.remove) rec.el.remove(); } catch (_) {}
          });
          this.pictures.clear();
        }
        const layer = document.getElementById('picture-layer');
        if (layer) layer.innerHTML = '';
      } catch (_) {}
      try {
        if (window.RuinaAudio && typeof window.RuinaAudio.clearBgmBlobCache === 'function') {
          window.RuinaAudio.clearBgmBlobCache();
        }
      } catch (_) {}
    }

    async loadMap(mapId, px, py, fromTeleport = false) {
      this.flushDiaryBuffer();
      const sessionToken = this._sessionToken;
      const loadId = this._beginMapLoad();
      try {
        const prevMapId = this.state ? this.state.mapId : 0;
        this.stopEndingCredits();
        this.hideGameOver();
        this.resetGameFocusZone();
        if ((prevMapId === 40 || prevMapId === 41) && mapId !== 40 && mapId !== 41) {
          this.pictures.clear();
          const picLayer = document.getElementById('picture-layer');
          if (picLayer) picLayer.innerHTML = '';
        }
        const key = String(mapId).padStart(4, '0');
        let mapData = this._lruGet(this.mapCache, mapId);
        if (!mapData) {
          const res = await fetch(`data/maps/Map${key}.json`);
          if (this._sessionToken !== sessionToken || !this.inGame) return;
          if (!res.ok) {
            this.showToast(`未找到地图 Map${key}`);
            return;
          }
          mapData = await res.json();
          if (this._sessionToken !== sessionToken || !this.inGame) return;
          this._lruSet(this.mapCache, mapId, mapData, this._mapCacheMax || 8);
        }
        if (this._sessionToken !== sessionToken || !this.inGame) return;
        this.currentMap = JSON.parse(JSON.stringify(mapData));
        this._bumpStateVersion();
        this.erasedEvents.clear();
        this.lowerTileSubs.clear();
        this.upperTileSubs.clear();
        this._chipsetRetryAfter.clear();
        this._lastPanoViewportSig = '';
        this.cameraPanX = 0;
        this.cameraPanY = 0;
        this._panAnimToken++;
        this.initDungeonFog();
        this.state.mapId = mapId;
        this.state.playerX = px;
        this.state.playerY = py;
        this.syncCurseVariables();
        // Sanitize any lingering battle-only status ailments (e.g. Poison/Burn/Bleed from pre-fix saves)
        if (this.db && this.db.states && this.state && this.state.actors) {
          for (const aid of (this.state.party || [])) {
            const a = this.state.actors[aid];
            if (a && Array.isArray(a.states) && a.states.length) {
              a.states = a.states.filter((sid) => {
                const stDef = this._dbGet('states', sid);
                return stDef && stDef.persist;
              });
            }
          }
        }

        // Update location banner
        const mapInfo = this.mapTree.maps[String(mapId)];
        const cnTitle = (this.manifest.MapTitles && this.manifest.MapTitles[String(mapId)]) || (mapInfo ? mapInfo.name : `区域 ${mapId}`);
        document.getElementById('location-name').textContent = cnTitle;

        // Set HD watercolor panorama (also respect stage-evolved Holm Town / Harbor Sky Anomaly & World Map nation tint toggle with zero flash)
        let initialPano = this.currentMap.parallaxName || '';
        const v41 = (this.state.variables && this.state.variables[41]) || 0;
        if (mapId === 3 && v41 >= 30) initialPano = '攚宨丒儂儖儉偺挰2';
        else if (mapId === 12 && v41 >= 200 && v41 < 500 && !(this.state.switches && this.state.switches[1004])) initialPano = '攚宨丒峘2';
        else if (mapId === 20 && this.state.switches && this.state.switches[158] === false) initialPano = '攚宨丒悽奅抧恾';
        this.setPanorama(initialPano);

        // Play map BGM if specified on mapTree
        if (mapInfo && mapInfo.bgmType === 2 && mapInfo.bgm && mapInfo.bgm.name && mapInfo.bgm.name !== '(OFF)') {
          window.RuinaAudio.playBGM(mapInfo.bgm.name);
        }

        this.renderPartySidebar();
        this.renderCraftWorkshop();

        if (!fromTeleport) {
          this._scheduleAutoCheck(60);
        } else {
          // When teleported inside an event script, schedule auto-events once script completes
          this._pendingAutoCheck = true;
        }
      } finally {
        this._endMapLoad(loadId);
        this.refreshCursorTooltip();
      }
    }

    setPanorama(name) {
      if (this.state) this.state.currentPanorama = name || '';
      const img = document.getElementById('map-panorama');
      this._lastPanoViewportSig = '';
      if (!name) {
        img.style.opacity = '0';
        img.removeAttribute('src');
        return;
      }
      const url = this.resolveAsset('Panorama', name);
      if (img.getAttribute('src') !== url) {
        img.src = url;
      }
      if (this.currentMap) this.syncPanoramaViewport(this.getCameraOffset(), true);
      img.style.opacity = '1';
    }

    refreshAfterEvent() {
      if (!this.inGame) return;
      this.flushDiaryBuffer();
      this._bumpStateVersion();
      this.renderPartySidebar();
      this.renderCraftWorkshop();
      this.refreshCursorTooltip();
      if (this._movedByScript) {
        this._movedByScript = false;
        const sessionToken = this._sessionToken;
        this._scheduleAutoCheck(80, () => {
          this.triggerPlayerTouchAt(this.state.playerX, this.state.playerY).then((fired) => {
            if (!fired && this._sessionToken === sessionToken && this.inGame) this.checkAutoEvents();
          });
        });
        return;
      }
      if (this._pendingAutoCheck) {
        this._pendingAutoCheck = false;
        this._scheduleAutoCheck(80);
      } else {
        this._scheduleAutoCheck(120);
      }
    }

    async checkAutoEvents() {
      if (!this.inGame || !this.currentMap || this._loadingMap || this.interpreter.running || this.battleEngine.active) return;
      if (this.activeModal) {
        this._deferredAutoCheck = true;
        return;
      }
      this._deferredAutoCheck = false;

      // 1. Check Database AutoStart Common Events (trigger === 3) — powers Lantern (CE 114), Crystal Bottle (CE 115),
      //    Adventure Handbook (CE 132), Forget-Me-Not Stone (CE 135), Crafting/Cooking (CE 110..119), Summons (CE 121..126), etc.!
      if (this.db && this.db.commonEvents) {
        for (const ce of this.db.commonEvents) {
          if (ce.trigger !== 3 || !ce.commands || ce.commands.length <= 1) continue;
          if (ce.switchFlag && !this.state.switches[ce.switchId]) continue;
          await this.interpreter.runCommands(ce.commands, { commonEventId: ce.id });
          return;
        }
      }

      // 2. Check Map AutoStart Events (trigger === 3)
      for (const ev of this.currentMap.events) {
        if (this.erasedEvents.has(ev.id)) continue;
        const pg = this.interpreter.getActivePage(ev);
        if (!pg || !pg.commands || pg.commands.length <= 1) continue;
        if (pg.trigger === 3) { // AutoStart
          await this.interpreter.runCommands(pg.commands, { eventId: ev.id });
          return;
        }
      }

      // 3. Sweep field tool switches (Pickaxe sw=21, Rope sw=22, Fishing Rod sw=29) so they always run
      //    either the standing tile's trigger===2 event or their authentic fallback CE (116/117/128) and reset cleanly.
      if (this.state && this.state.switches) {
        for (const toolSw of [21, 22, 29]) {
          if (this.state.switches[toolSw]) {
            await this.handleSwitchItemActivated(toolSw);
            return;
          }
        }
      }
    }

    findTrigger2EventAt(tx, ty, switchId = 0, requireSwitchMatch = false) {
      if (!this.currentMap || this.isTileBlockedByFog(tx, ty)) return null;
      let fallbackMatch = null;
      for (const ev of (this.currentMap.events || [])) {
        if (ev.x !== tx || ev.y !== ty || this.erasedEvents.has(ev.id)) continue;
        const pg = this.interpreter.getActivePage(ev);
        if (!pg || pg.trigger !== 2 || !pg.commands || pg.commands.length <= 1) continue;
        if (switchId > 0) {
          const cond = pg.condition || {};
          const flags = cond.flags || 0;
          const matchesSw = ((flags & 1) !== 0 && cond.switchA === switchId) || ((flags & 2) !== 0 && cond.switchB === switchId);
          if (matchesSw) return { ev, pg };
          if (!requireSwitchMatch && !fallbackMatch) fallbackMatch = { ev, pg };
        } else {
          return { ev, pg };
        }
      }
      return requireSwitchMatch ? null : fallbackMatch;
    }

    async handleSwitchItemActivated(switchId) {
      if (!this.inGame || !this.currentMap || this._loadingMap || this.interpreter.running || this.battleEngine.active) return;
      if (this.activeModal) {
        this._deferredAutoCheck = true;
        return;
      }
      this._deferredAutoCheck = false;

      const sessionToken = this._sessionToken;
      const toolFallbackMap = { 21: 116, 22: 117, 29: 128 };
      const fallbackCeId = toolFallbackMap[switchId] || 0;
      const hasAutoCe = !!(this.db && this.db.commonEvents && this.db.commonEvents.some(
        (ce) => ce && ce.trigger === 3 && ce.switchFlag && ce.switchId === switchId && ce.commands && ce.commands.length > 1
      ));

      // 1. Check standing tile for a matching trigger===2 map event (Pickaxe / Rope / Fishing Rod spots, etc.)
      if (switchId > 0 && this.state && this.state.switches && this.state.switches[switchId]) {
        const px = this.state.playerX;
        const py = this.state.playerY;
        const touchMatch = this.findTrigger2EventAt(px, py, switchId, !fallbackCeId && hasAutoCe);
        if (touchMatch) {
          await this.interpreter.runCommands(touchMatch.pg.commands, { eventId: touchMatch.ev.id });
          if (fallbackCeId && this._sessionToken === sessionToken && this.inGame && this.state && this.state.switches) {
            this.state.switches[switchId] = false;
            this._bumpStateVersion();
          }
          return;
        }

        // 2. Authentic RM2K parallel fallback (CE 116 Pickaxe / CE 117 Rope / CE 128 Fishing Rod) when tile has no matching spot
        if (fallbackCeId) {
          const ce = this._dbGet('commonEvents', fallbackCeId);
          if (ce && ce.commands && ce.commands.length > 1) {
            await this.interpreter.runCommands(ce.commands, { commonEventId: ce.id });
          }
          if (this._sessionToken === sessionToken && this.inGame && this.state && this.state.switches) {
            this.state.switches[switchId] = false;
            this._bumpStateVersion();
          }
          return;
        }
      }

      // 3. Standard AutoStart Common Event / Map Event dispatch (Lantern, Crystal Bottle, Handbook, World Map, etc.)
      await this.checkAutoEvents();
    }

    stopEndingCredits(clearVisuals = false) {
      this._endRollRunId = (this._endRollRunId || 0) + 1;
      if (this._endRollTimer) {
        clearInterval(this._endRollTimer);
        this._endRollTimer = null;
      }
      if (this._endRollSleepCancels && this._endRollSleepCancels.length) {
        const cancels = this._endRollSleepCancels.splice(0);
        for (const fn of cancels) {
          try { fn(); } catch (_) {}
        }
      }
      if (this._endRollKeyHandler) {
        window.removeEventListener('keydown', this._endRollKeyHandler, true);
        this._endRollKeyHandler = null;
      }
      this._endRollActive = false;
      const fx = document.getElementById('screen-fx-layer');
      if (fx) fx.style.transition = '';
      if (clearVisuals) {
        this._panAnimToken = (this._panAnimToken || 0) + 1;
        this.erasePicture(40);
        this.erasePicture(41);
        this.erasePicture(42);
        this.tintScreen(100, 100, 100, 100);
        if (this._autoAdvanceTimer) {
          clearTimeout(this._autoAdvanceTimer);
          this._autoAdvanceTimer = null;
        }
        if (this.dialogueResolver) {
          this.isTyping = false;
          if (this.typingTimer) { clearInterval(this.typingTimer); this.typingTimer = null; }
          const r = this.dialogueResolver;
          this.dialogueResolver = null;
          this.hideDialogue();
          r();
        }
      }
    }

    // Authentic parallel End Roll driver for Map 40 (Ev4) & Map 41 (Ev3) synced to BGM MIDI ticks
    startEndingCreditsIfReady() {
      if (this._endRollActive || !this.currentMap) return;
      const mid = this.state.mapId;
      if (mid !== 40 && mid !== 41) return;
      const rollEvId = mid === 40 ? 4 : 3;
      const rollEv = this.currentMap.events && this.currentMap.events.find((e) => e.id === rollEvId);
      if (!rollEv || !rollEv.pages || !rollEv.pages[0] || !rollEv.pages[0].commands) return;

      // Parse slide stages from Ev4/Ev3: outer 12010(V[460] <= stage), inner 12010(V[459] >= tick)
      const cmds = rollEv.pages[0].commands;
      const cues = [];
      const preloadAssets = [];
      let curStage = -1;
      let curTick = -1;
      let curActions = null;
      for (let i = 0; i < cmds.length; i++) {
        const c = cmds[i];
        const p = c.params || [];
        if (c.code === 12010 && c.indent === 0 && p[0] === 1 && p[1] === 460) {
          curStage = p[3] || 0;
          curTick = -1;
          curActions = null;
        } else if (c.code === 12010 && c.indent === 1 && p[0] === 1 && p[1] === 459) {
          curTick = p[3] || 0;
          curActions = [];
          cues.push({ stage: curStage, tick: curTick, fired: false, actions: curActions });
        } else if (curActions && c.indent >= 2) {
          if (
            c.code === 11110 || c.code === 11120 || c.code === 11130 ||
            c.code === 11720 || c.code === 11410 || c.code === 10220 ||
            c.code === 11030 || c.code === 11040 || c.code === 11060
          ) {
            curActions.push(c);
            if (c.code === 11110 && c.str) preloadAssets.push(['Picture', c.str]);
            else if (c.code === 11720 && c.str) preloadAssets.push(['Panorama', c.str]);
          }
        }
      }
      if (cues.length === 0) return;

      // Preload all ending credit slides & panoramas upfront so transitions never stall on image decode
      const seenPreload = new Set();
      for (const [kind, name] of preloadAssets) {
        const url = this.resolveAsset(kind, name);
        if (!url || seenPreload.has(url)) continue;
        seenPreload.add(url);
        const im = new Image();
        im.src = url;
      }

      this._endRollActive = true;
      this._endRollRunId = (this._endRollRunId || 0) + 1;
      const runId = this._endRollRunId;
      this._endRollSleepCancels = [];
      let cueIdx = 0;
      let runningCue = false;

      const endRollSleep = (ms) => new Promise((resolve) => {
        if (!this._endRollActive || this._endRollRunId !== runId || ms <= 0) {
          resolve();
          return;
        }
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          const idx = this._endRollSleepCancels.indexOf(finish);
          if (idx >= 0) this._endRollSleepCancels.splice(idx, 1);
          resolve();
        };
        const timer = setTimeout(finish, ms);
        this._endRollSleepCancels.push(finish);
      });

      // Allow Escape/X key to skip End Roll smoothly just like original Ev5
      this._endRollKeyHandler = (e) => {
        if (this.activeModal) return;
        if (e.key === 'Escape' || e.key === 'x' || e.key === 'X') {
          this.state.variables[100] = 999999;
          this.stopEndingCredits(true);
        }
      };
      window.addEventListener('keydown', this._endRollKeyHandler, true);

      const runCueActions = async (actions) => {
        for (const c of actions) {
          if (!this._endRollActive || this._endRollRunId !== runId) return;
          const p = c.params || [];
          if (c.code === 11110) {
            const tone = (p.length >= 12) ? [p[8], p[9], p[10], p[11]] : null;
            this.showPicture(
              p[0] || 40,
              c.str || '',
              p[2] !== undefined ? p[2] : 160,
              p[3] !== undefined ? p[3] : 120,
              p[5] !== undefined ? p[5] : 100,
              p[6] !== undefined ? p[6] : 0,
              p[7] === 1,
              tone
            );
          } else if (c.code === 11120) {
            // Authentic RM2000 0.1s units (no artificial 1800ms cap so EDA07/EDA30 scroll at full original pace)
            const durMs = Math.max(80, (p[14] || 0) * 100);
            const tone = (p.length >= 12) ? [p[8], p[9], p[10], p[11]] : null;
            this.movePicture(
              p[0] || 40,
              p[2] !== undefined ? p[2] : 160,
              p[3] !== undefined ? p[3] : 120,
              p[5] !== undefined ? p[5] : 100,
              p[6] !== undefined ? p[6] : 0,
              durMs,
              tone
            );
            if (p[15]) await endRollSleep(durMs);
          } else if (c.code === 11130) {
            this.erasePicture(p[0] || 40);
          } else if (c.code === 11720) {
            this.setPanorama(c.str || '');
            if (c.str === 'EDA08') {
              this.cameraPanX = 0;
              this.cameraPanY = 0;
              this.syncPanoramaViewport(this.getCameraOffset());
            }
          } else if (c.code === 11030) {
            const durMs = Math.max(0, (p[4] || 0) * 100);
            const fx = document.getElementById('screen-fx-layer');
            if (fx) fx.style.transition = durMs > 0 ? `background-color ${durMs}ms linear` : '';
            this.tintScreen(
              p[0] !== undefined ? p[0] : 100,
              p[1] !== undefined ? p[1] : 100,
              p[2] !== undefined ? p[2] : 100,
              p[3] !== undefined ? p[3] : 100
            );
            if (p[5] && durMs > 0) await endRollSleep(durMs);
          } else if (c.code === 11040) {
            this.flashScreen(p[0], p[1], p[2]);
            if (p[5] && p[4] > 0) await endRollSleep(p[4] * 100);
          } else if (c.code === 11060) {
            // Authentic EDA08 Great Ruins vertical panorama reveal (3.6s smooth linear pan + 0.8s hold before 0.5s fade-to-black)
            await this.panScreen(p[0] || 2, p[1] || 2, p[2] || 20, p[3] || 5, !!p[4], {
              durationMs: 3600,
              linear: true
            });
            await endRollSleep(800);
          } else if (c.code === 11410) {
            // Authentic RM2000 0.1s wait units (full original slide display duration without halving or 6s cap)
            const waitMs = Math.max(50, (p[0] || 0) * 100);
            await endRollSleep(waitMs);
          } else if (c.code === 10220 && p[1] === 460) {
            this.state.variables[460] = p[5] || 0;
          }
        }
      };

      this._endRollTimer = setInterval(async () => {
        if (!this._endRollActive || this._endRollRunId !== runId || (this.state.mapId !== 40 && this.state.mapId !== 41)) {
          this.stopEndingCredits();
          return;
        }
        const ticks = (window.RuinaAudio && window.RuinaAudio.getMidiPositionTicks) ? window.RuinaAudio.getMidiPositionTicks() : 0;
        this.state.variables[459] = ticks;
        if (runningCue) return;
        if (cueIdx >= cues.length) {
          if (window.RuinaAudio && window.RuinaAudio.hasBgmPlayedOnce && window.RuinaAudio.hasBgmPlayedOnce()) {
            this.state.variables[100] = 999999;
            this.stopEndingCredits();
          }
          return;
        }
        const nextCue = cues[cueIdx];
        if (ticks >= nextCue.tick) {
          cueIdx++;
          runningCue = true;
          try {
            await runCueActions(nextCue.actions);
          } finally {
            runningCue = false;
          }
        }
      }, 60);
    }

    getCurrentChipsetImage() {
      if (!this.currentMap || !this.db || !this.db.chipsets) return null;
      const cid = this.currentMap.chipsetId;
      let url = this._chipsetUrlCache.get(cid);
      if (url === undefined) {
        const cs = this._dbGet('chipsets', cid);
        url = (cs && cs.chipsetName) ? this.resolveAsset('ChipSet', cs.chipsetName) : '';
        this._chipsetUrlCache.set(cid, url);
      }
      if (!url) return null;
      const cached = this.chipsetImgCache.get(url);
      if (cached) {
        if (cached.complete && cached.naturalWidth === 0) {
          this.chipsetImgCache.delete(url);
          this._chipsetRetryAfter.set(url, Date.now() + 5000);
        } else {
          return cached;
        }
      }
      const retryAfter = this._chipsetRetryAfter.get(url) || 0;
      if (retryAfter > Date.now()) return null;
      const img = new Image();
      img.addEventListener('error', () => {
        if (this.chipsetImgCache.get(url) === img) this.chipsetImgCache.delete(url);
        this._chipsetRetryAfter.set(url, Date.now() + 5000);
      }, { once: true });
      img.addEventListener('load', () => {
        if (img.naturalWidth > 0) {
          this._chipsetRetryAfter.delete(url);
        } else {
          if (this.chipsetImgCache.get(url) === img) this.chipsetImgCache.delete(url);
          this._chipsetRetryAfter.set(url, Date.now() + 5000);
        }
      }, { once: true });
      this.chipsetImgCache.set(url, img);
      img.src = url;
      return img;
    }

    isChipsetRoomMap() {
      return !!(this.currentMap && this.currentMap.parallaxName === '攚宨丒彫晹壆1');
    }

    isRandomDungeonMap() {
      return !!(this.currentMap && this.currentMap.chipsetId === 9);
    }

    isUpperTileShrouded(rawTile) {
      if (rawTile === undefined || rawTile === null || rawTile < 10000 || rawTile > 10143) return false;
      let idx = rawTile - 10000;
      if (this.upperTileSubs.has(idx)) idx = this.upperTileSubs.get(idx);
      return (idx >= 48 && idx <= 58) || idx === 71;
    }

    isTileBlockedByFog(x, y) {
      if (!this.currentMap || !Array.isArray(this.currentMap.lowerLayer)) return false;
      const cols = this.currentMap.width || 20;
      const rows = this.currentMap.height || 15;
      if (x < 0 || x >= cols || y < 0 || y >= rows) return true;
      if ((this.isChipsetRoomMap() || this.hasUpperShroudFog) && Array.isArray(this.currentMap.upperLayer)) {
        if (this.isUpperTileShrouded(this.currentMap.upperLayer[y * cols + x])) return true;
      }
      if (!this.hasDungeonFog) return false;
      const raw = this.currentMap.lowerLayer[y * cols + x];
      if (raw === 5142) return true; // Outer torn-parchment border wall
      if (this.hasLowerDungeonFog && this.isLowerTileFogged(raw)) return true;
      return false;
    }

    isTileBlockedOnMap(x, y) {
      if (this.isTileBlockedByFog(x, y)) return true;
      if (this.currentMap && Array.isArray(this.currentMap.lowerLayer)) {
        const cols = this.currentMap.width || 20;
        const lt = this.currentMap.lowerLayer[y * cols + x];
        const cs = this.db && this.db.chipsets ? this._dbGet('chipsets', this.currentMap.chipsetId) : null;
        if (cs && Array.isArray(cs.passableLower)) {
          if (lt >= 5000 && lt <= 5143) {
            let idx = lt - 5000;
            if (this.lowerTileSubs.has(idx)) idx = this.lowerTileSubs.get(idx);
            if ((cs.passableLower[18 + idx] || 0) === 0) return true;
          } else if (lt >= 4000 && lt < 4600) {
            const blk = Math.floor((lt - 4000) / 50);
            if ((cs.passableLower[6 + blk] || 0) === 0) return true;
          }
        } else if (this.isRandomDungeonMap() && lt === 5142) {
          return true;
        }
      }
      return false;
    }

    // 右侧进入冒险手记判定：当前行最右侧的可走列（跳过 5142 边框墙与不可走格）
    isAtRightMapEdgeForFolio() {
      if (!this.currentMap || !this.state) return false;
      const cols = this.currentMap.width || 20;
      const maxW = cols - 1;
      const px = this.state.playerX || 0;
      const py = this.state.playerY || 0;
      if (px >= maxW) return true;
      const ll = this.currentMap.lowerLayer;
      if (!Array.isArray(ll) || ll.length <= py * cols + px) return false;
      let rightmost = -1;
      for (let x = maxW; x >= 0; x--) {
        if (ll[py * cols + x] === 5142) continue;
        if (this.isTileBlockedOnMap(x, py)) continue;
        rightmost = x;
        break;
      }
      if (rightmost < 0) return px >= maxW;
      return px >= rightmost;
    }

    // 下方进入室内指令判定：到达当前列最下方可走格（跳过 5142 边框与不可走格）
    isAtBottomMapEdgeForIndoor() {
      if (!this.currentMap || !this.state) return false;
      const cols = this.currentMap.width || 20;
      const maxH = (this.currentMap.height || 15) - 1;
      const px = this.state.playerX || 0;
      const py = this.state.playerY || 0;
      if (py >= maxH) return true;
      const ll = this.currentMap.lowerLayer;
      if (!Array.isArray(ll) || ll.length <= py * cols + px) return false;
      for (let y = py + 1; y <= maxH; y++) {
        if (ll[y * cols + px] === 5142) continue;
        if (this.isTileBlockedOnMap(px, y)) continue;
        return false;
      }
      return true;
    }

    isInTrapRouteRoom() {
      if (!this.isChipsetRoomMap() || !this.currentMap) return false;
      const px = this.state.playerX || 0;
      const py = this.state.playerY || 0;
      for (const ev of (this.currentMap.events || [])) {
        if (this.erasedEvents.has(ev.id)) continue;
        if (Math.abs(ev.x - px) > 12 || Math.abs(ev.y - py) > 9) continue;
        if (this.isTileBlockedByFog(ev.x, ev.y)) continue;
        const pg = this.interpreter.getActivePage(ev);
        if (pg && pg.trigger === 1 && pg.commands && pg.commands.length > 1) return true;
      }
      return false;
    }

    getVisibleRenderableEvents() {
      if (!this.currentMap) return [];
      const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      const cache = this._visibleEventsCache;
      if (cache && cache.map === this.currentMap && cache.ver === this._stateVersion && (now - cache.at) < 500) {
        return cache.list;
      }
      const list = [];
      for (const ev of this.currentMap.events) {
        if (this.erasedEvents.has(ev.id)) continue;
        if (this.isTileBlockedByFog(ev.x, ev.y)) continue;
        const pg = this.interpreter.getActivePage(ev);
        if (!pg) continue;
        if (ev.name && ev.name.includes('デバッグ')) continue;
        const hasChar = !!(pg.characterName && pg.characterName.trim().length > 0);
        const isChipTile = !hasChar && (pg.characterIndex > 0);
        const hasCmds = pg.commands && pg.commands.length > 1;
        if (hasChar && (pg.trigger === 0 || pg.trigger === 1 || pg.trigger === 2) && hasCmds) {
          list.push({ ev, pg, kind: 'pin', interactive: true });
        } else if (isChipTile) {
          list.push({ ev, pg, kind: 'tile', interactive: (pg.trigger === 0 || pg.trigger === 1 || pg.trigger === 2) && hasCmds });
        }
      }
      this._visibleEventsCache = { map: this.currentMap, ver: this._stateVersion, at: now, list };
      return list;
    }

    // Resolve any interactive event at (tx, ty), including clicking the torso/legs of a multi-tile indoor NPC!
    findInteractiveEventAt(tx, ty) {
      if (!this.currentMap) return null;
      if (this.isTileBlockedByFog(tx, ty)) return null;
      const activeAt = (x, y) => {
        const matches = [];
        for (const ev of this.currentMap.events) {
          if (ev.x !== x || ev.y !== y || this.erasedEvents.has(ev.id)) continue;
          const pg = this.interpreter.getActivePage(ev);
          if (!pg) continue;
          if (ev.name && ev.name.includes('デバッグ')) continue;
          matches.push({ ev, pg });
        }
        return matches;
      };

      // 1. Direct interactive event at (tx, ty) (skip legacy ChipSet #6 indoor HUD tiles now hosted in #indoor-hud)
      const chipsetId = this.currentMap.chipsetId || 0;
      const direct = activeAt(tx, ty).filter((m) => !(!m.pg.characterName && isIndoorHudTile(chipsetId, m.pg.characterIndex)));
      const directAction = direct.find((m) => (m.pg.trigger === 0 || m.pg.trigger === 1 || m.pg.trigger === 2) && m.pg.commands && m.pg.commands.length > 1);
      if (directAction) return directAction;

      // 2. If (tx, ty) has a decorative multi-tile NPC piece (chipTile with empty commands), look 1-2 tiles UP or 1 tile DOWN for its parent interactive NPC head!
      const hasTileHere = direct.some((m) => (!m.pg.characterName && m.pg.characterIndex > 0));
      if (hasTileHere) {
        for (const dy of [-1, -2, 1]) {
          const near = activeAt(tx, ty + dy);
          const parent = near.find((m) => (m.pg.trigger === 0 || m.pg.trigger === 1) && (!m.pg.characterName && m.pg.characterIndex > 0) && m.pg.commands && m.pg.commands.length > 1);
          if (parent) return parent;
        }
      }
      return null;
    }

    async triggerPlayerTouchAt(tx, ty) {
      if (!this.inGame || this._loadingMap || this.interpreter.running || this.battleEngine.active || !this.currentMap) return false;
      for (const ev of this.currentMap.events) {
        if (ev.x !== tx || ev.y !== ty || this.erasedEvents.has(ev.id)) continue;
        const pg = this.interpreter.getActivePage(ev);
        if (!pg || (pg.trigger !== 1 && pg.trigger !== 2) || !pg.commands || pg.commands.length <= 1) continue;
        await this.interpreter.runCommands(pg.commands, { eventId: ev.id });
        return true;
      }
      return false;
    }

    resolveEventTooltipLabel(found) {
      const mapSpecific = MAP_EVENT_LABELS[this.state.mapId] && MAP_EVENT_LABELS[this.state.mapId][found.ev.id];
      const isExitPin = (this.state.mapId !== 3 && found.pg.characterName === '攑搒僉儍儔僋僞乕' && found.pg.characterIndex === 3);
      const tileHint = (!found.pg.characterName && found.pg.characterIndex > 0) ? getTileHintLabel(found.pg.characterIndex, this.currentMap ? this.currentMap.chipsetId : 0) : '';
      return mapSpecific || tileHint || EVENT_LABEL_MAP[found.ev.name] || (isExitPin ? '返回城镇' : ((!found.pg.characterName && found.pg.characterIndex > 0) ? '与角色交谈' : '点击调查此处'));
    }

    // 键盘/光标停在标识上时显示名称；约 1.5 秒后自动淡出，移动到新标识才重新弹出
    refreshCursorTooltip() {
      const tooltip = document.getElementById('map-tooltip');
      const canvas = document.getElementById('map-canvas');
      if (!tooltip || !canvas) return;

      const clearTimers = () => {
        if (this._cursorTipTimer) { clearTimeout(this._cursorTipTimer); this._cursorTipTimer = null; }
        if (this._cursorTipFadeTimer) { clearTimeout(this._cursorTipFadeTimer); this._cursorTipFadeTimer = null; }
      };
      const hideTip = () => {
        clearTimers();
        tooltip.classList.remove('tip-fading');
        tooltip.classList.add('hidden');
        this._cursorTipKey = '';
      };

      if (!this.inGame || this._loadingMap || this.interpreter.running || !this.currentMap || this.activeModal ||
          this.dialogueResolver || this.choiceResolver || this.battleEngine.active) {
        hideTip();
        return;
      }
      const tx = this.state.playerX;
      const ty = this.state.playerY;
      const found = this.findInteractiveEventAt(tx, ty);
      const isHiddenFloorTrap = found && found.pg.trigger === 1 && !found.pg.characterName && (
        !(found.pg.characterIndex > 0) || (this.isChipsetRoomMap() && found.pg.characterIndex >= 72 && found.pg.characterIndex <= 97)
      );
      if (!found || isHiddenFloorTrap) {
        hideTip();
        return;
      }

      const tipKey = `${this.state.mapId}:${tx},${ty}:${found.ev.id}`;
      this.hoveredEvent = found.ev;
      tooltip.textContent = `✦ ${this.resolveEventTooltipLabel(found)}`;

      const rect = canvas.getBoundingClientRect();
      const cam = this.getCameraOffset();
      const px = ((tx - cam.camX + 0.5) / cam.viewCols) * rect.width;
      const py = ((ty - cam.camY + 0.5) / cam.viewRows) * rect.height;
      const cw = rect.width / cam.viewCols;
      const ch = rect.height / cam.viewRows;
      const pad = 8;
      const tipW = tooltip.offsetWidth || 120;
      const tipH = tooltip.offsetHeight || 28;
      let left = px - tipW / 2;
      left = Math.max(pad, Math.min(Math.max(pad, rect.width - tipW - pad), left));
      let top = py - ch / 2 - tipH - 8;
      if (top < pad) top = py + ch / 2 + 8;
      top = Math.max(pad, Math.min(Math.max(pad, rect.height - tipH - pad), top));
      tooltip.style.transform = 'none';
      tooltip.style.left = `${Math.round(left)}px`;
      tooltip.style.top = `${Math.round(top)}px`;

      // 同一标识原地刷新：只更新位置，不重新显示、不重置淡出计时
      if (tipKey === this._cursorTipKey) return;

      clearTimers();
      this._cursorTipKey = tipKey;
      tooltip.classList.remove('tip-fading');
      tooltip.classList.remove('hidden');
      this._cursorTipTimer = setTimeout(() => {
        this._cursorTipTimer = null;
        tooltip.classList.add('tip-fading');
        this._cursorTipFadeTimer = setTimeout(() => {
          this._cursorTipFadeTimer = null;
          tooltip.classList.add('hidden');
          tooltip.classList.remove('tip-fading');
          // 保留 _cursorTipKey：原地再次刷新不会重新弹出，只有移动到新标识才弹
        }, 360);
      }, 1500);
    }
    async triggerEventAt(tx, ty, fromMouseClick = false) {
      if (!this.inGame || this._loadingMap || this.interpreter.running || this.battleEngine.active) return;
      const match = this.findInteractiveEventAt(tx, ty);
      if (!match) return;

      // If clicking an indoor 2-stage button (page 1/2 is PlayerTouch highlight, page 3/4 is ActionKey), run touch first then re-evaluate!
      if (match.pg.trigger === 1) {
        const originMapId = this.state ? this.state.mapId : 0;
        const originSessionToken = this._sessionToken;
        await this.interpreter.runCommands(match.pg.commands, { eventId: match.ev.id });
        if (
          fromMouseClick &&
          this.inGame &&
          this._sessionToken === originSessionToken &&
          this.state &&
          this.state.mapId === originMapId &&
          !this._loadingMap &&
          !this.interpreter.running &&
          !this.battleEngine.active &&
          !this.erasedEvents.has(match.ev.id)
        ) {
          const nextPg = this.interpreter.getActivePage(match.ev);
          if (nextPg && nextPg.trigger === 0 && nextPg.commands && nextPg.commands.length > 1) {
            window.RuinaAudio.playSE(this.getSystemSe('decision'), 70);
            await this.interpreter.runCommands(nextPg.commands, { eventId: match.ev.id });
          }
        }
        return;
      }

      window.RuinaAudio.playSE(this.getSystemSe('decision'), 70);
      await this.interpreter.runCommands(match.pg.commands, { eventId: match.ev.id });
    }

    getCameraOffset() {
      if (!this.currentMap) return { camX: 0, camY: 0, viewCols: 20, viewRows: 15, cols: 20, rows: 15 };
      const cols = Math.max(1, this.currentMap.width || 20);
      const rows = Math.max(1, this.currentMap.height || 15);
      const viewCols = Math.min(20, cols);
      const viewRows = Math.min(15, rows);
      // Holm Harbor (Map 12: 20x28):
      // - Normal harbor panorama ('攚宨丒峘1' -> map_harbor.jpg, 1200x896) is cropped to the lower 15 rows (13..27).
      // - Sky Anomaly harbor panorama ('攚宨丒峘2' -> map_harbor_2.jpg, 960x1344) is the full 20x28 vertical scene
      //   (rows 0..12 floating sky city + rows 13..27 harbor dock), so use full 20x28 scrolling coordinates.
      const activePano = (this.state && this.state.currentPanorama) || this.currentMap.parallaxName || '';
      if (this.state.mapId === 12 && rows === 28 && activePano !== '攚宨丒峘2') {
        return { camX: 0, camY: 13, viewCols: 20, viewRows: 15, cols, rows, fixedViewportPano: true };
      }
      const baseCamX = Math.max(0, Math.min(cols - viewCols, this.state.playerX - Math.floor(viewCols / 2)));
      const baseCamY = Math.max(0, Math.min(rows - viewRows, this.state.playerY - Math.floor(viewRows / 2)));
      const camX = Math.max(0, Math.min(cols - viewCols, baseCamX + (this.cameraPanX || 0)));
      const camY = Math.max(0, Math.min(rows - viewRows, baseCamY + (this.cameraPanY || 0)));
      return { camX, camY, viewCols, viewRows, cols, rows, fixedViewportPano: false };
    }

    panScreen(type, dir, dist, speed, wait, opts = null) {
      if (!this.currentMap) return Promise.resolve();
      const cols = Math.max(1, this.currentMap.width || 20);
      const rows = Math.max(1, this.currentMap.height || 15);
      const viewCols = Math.min(20, cols);
      const viewRows = Math.min(15, rows);
      const maxCamX = Math.max(0, cols - viewCols);
      const maxCamY = Math.max(0, rows - viewRows);

      if (type === 0 || type === 1) {
        return Promise.resolve();
      }

      const baseCamX = Math.max(0, Math.min(maxCamX, this.state.playerX - Math.floor(viewCols / 2)));
      const baseCamY = Math.max(0, Math.min(maxCamY, this.state.playerY - Math.floor(viewRows / 2)));
      const startX = this.cameraPanX || 0;
      const startY = this.cameraPanY || 0;
      let targetX = startX;
      let targetY = startY;

      if (type === 2) {
        const d = Math.max(0, Number(dist) || 0);
        let dx = 0, dy = 0;
        if (dir === 0) dy = -d;
        else if (dir === 1) dx = d;
        else if (dir === 2) dy = d;
        else if (dir === 3) dx = -d;
        const clampedCamX = Math.max(0, Math.min(maxCamX, baseCamX + startX + dx));
        const clampedCamY = Math.max(0, Math.min(maxCamY, baseCamY + startY + dy));
        targetX = clampedCamX - baseCamX;
        targetY = clampedCamY - baseCamY;
      } else if (type === 3) {
        targetX = 0;
        targetY = 0;
      } else {
        return Promise.resolve();
      }

      const tilesMoved = Math.hypot(targetX - startX, targetY - startY);
      if (tilesMoved < 0.01) {
        this.cameraPanX = targetX;
        this.cameraPanY = targetY;
        return Promise.resolve();
      }

      const msPerTileTable = { 1: 260, 2: 190, 3: 135, 4: 95, 5: 65, 6: 40 };
      const msPerTile = msPerTileTable[speed] || 110;
      const duration = (opts && opts.durationMs)
        ? Math.max(180, opts.durationMs)
        : Math.min(2600, Math.max(180, tilesMoved * msPerTile));
      const useLinear = !!(opts && opts.linear);
      const token = ++this._panAnimToken;
      const t0 = performance.now();

      const animPromise = new Promise((resolve) => {
        const step = (now) => {
          if (token !== this._panAnimToken) {
            resolve();
            return;
          }
          const t = Math.min(1, (now - t0) / duration);
          const ease = useLinear ? t : (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
          this.cameraPanX = startX + (targetX - startX) * ease;
          this.cameraPanY = startY + (targetY - startY) * ease;
          if (t < 1) {
            requestAnimationFrame(step);
          } else {
            this.cameraPanX = targetX;
            this.cameraPanY = targetY;
            resolve();
          }
        };
        requestAnimationFrame(step);
      });

      return wait ? animPromise : Promise.resolve();
    }

    syncPanoramaViewport(cam, force = false) {
      const img = this._el('map-panorama');
      if (!img || !img.getAttribute('src')) {
        this._lastPanoViewportSig = '';
        return;
      }
      const fixed = !!(cam.fixedViewportPano || (cam.cols <= 20 && cam.rows <= 15));
      const sig = fixed
        ? 'fixed'
        : `${cam.cols}|${cam.rows}|${cam.viewCols}|${cam.viewRows}|${cam.camX}|${cam.camY}`;
      if (!force && sig === this._lastPanoViewportSig) return;
      this._lastPanoViewportSig = sig;
      if (fixed) {
        img.style.width = '100%';
        img.style.height = '100%';
        img.style.transform = 'translate(0, 0)';
        img.style.objectFit = 'cover';
      } else {
        const wPct = (cam.cols / cam.viewCols) * 100;
        const hPct = (cam.rows / cam.viewRows) * 100;
        const txPct = -(cam.camX / cam.cols) * 100;
        const tyPct = -(cam.camY / cam.rows) * 100;
        img.style.width = `${wPct}%`;
        img.style.height = `${hPct}%`;
        img.style.transform = `translate(${txPct}%, ${tyPct}%)`;
        img.style.objectFit = 'fill';
      }
    }

    // ---- AUTHENTIC RUINA BLANK-PARCHMENT & DARK-CHAMBER FOG-OF-WAR (RM2K 11750 TileSubstitution) ----
    initDungeonFog() {
      const m = this.currentMap;
      this._fogDirty = true;
      this._fogAnimating = false;
      this._fogAnyVisible = false;
      this._fogLastCamSig = '';
      if (!m || !Array.isArray(m.lowerLayer) || m.lowerLayer.length === 0) {
        this.hasLowerDungeonFog = false;
        this.hasUpperShroudFog = false;
        this.hasDungeonFog = false;
        this.fogAlpha = null;
        return;
      }
      // Dungeon maps paint unexplored sectors on lowerLayer with tile IDs 5096..5141 (swapped to 5143 transparent via CE 5 [11750])
      // Note: 5048..5095 are real visible floor/decor tiles (e.g. 5090 Black Stone, 5091 White Stone, 5092 Normal Stone in Map 33!)
      this.hasLowerDungeonFog = m.lowerLayer.some((t) => t >= 5096 && t <= 5141);
      // Dark chamber maps (Map 36 Ancient Tomb & Map 37 Tomb Crypt) paint per-room dark shrouds on upperLayer (10048..10058 & 10071, swapped to 0 via CE 5 [11750])
      this.hasUpperShroudFog = !this.isChipsetRoomMap() && Array.isArray(m.upperLayer) && m.upperLayer.some((t) => {
        if (t < 10000 || t > 10143) return false;
        const idx = t - 10000;
        return (idx >= 48 && idx <= 58) || idx === 71;
      });
      this.hasDungeonFog = this.hasLowerDungeonFog || this.hasUpperShroudFog;
      if (!this.hasDungeonFog) {
        this.fogAlpha = null;
        return;
      }
      this.fogAlpha = new Float32Array(m.lowerLayer.length);
      let anyFog = false;
      for (let i = 0; i < m.lowerLayer.length; i++) {
        const lFog = this.hasLowerDungeonFog && this.isLowerTileFogged(m.lowerLayer[i]);
        const uFog = this.hasUpperShroudFog && Array.isArray(m.upperLayer) && this.isUpperTileShrouded(m.upperLayer[i]);
        const v = (lFog || uFog) ? 1.0 : 0.0;
        this.fogAlpha[i] = v;
        if (v > 0.01) anyFog = true;
      }
      this._fogAnyVisible = anyFog;
      if (!this.fogCanvas) {
        this.fogCanvas = document.createElement('canvas');
        this.fogCanvas.width = 240;
        this.fogCanvas.height = 180;
      }
      if (!this.fogBlurCanvas) {
        this.fogBlurCanvas = document.createElement('canvas');
        this.fogBlurCanvas.width = 960;
        this.fogBlurCanvas.height = 720;
      }
    }

    isLowerTileFogged(rawTile) {
      if (rawTile < 5000 || rawTile > 5143) return false;
      let idx = rawTile - 5000;
      if (this.lowerTileSubs.has(idx)) idx = this.lowerTileSubs.get(idx);
      return idx >= 96 && idx <= 141; // 96..141 = unexplored parchment fog, 142 = outer border, 143 / 0 = revealed transparent!
    }

    substituteTile(layer, oldTile, newTile) {
      const map = (layer === 0) ? this.lowerTileSubs : this.upperTileSubs;
      const prev = map.get(oldTile);
      map.set(oldTile, newTile);
      if (prev !== newTile) {
        this._fogDirty = true;
        this._fogAnimating = true;
        this._bumpStateVersion();
      }
    }

    // Authentic RM2000 47-variant ChipSet Autotile & Lower/Upper Layer HD Renderer (powers Map 33 / Map 43 underground secret rooms!)
    getRm2kAutotileCorners(sub) {
      const hx = [2, 3, 2, 3];
      const hy = [4, 4, 5, 5];
      let L = false, T = false, R = false, B = false;
      let iTL = false, iTR = false, iBR = false, iBL = false;
      if (sub < 16) { iTL = !!(sub & 1); iTR = !!(sub & 2); iBR = !!(sub & 4); iBL = !!(sub & 8); }
      else if (sub < 20) { L = true; const k = sub - 16; iTR = !!(k & 1); iBR = !!(k & 2); }
      else if (sub < 24) { T = true; const k = sub - 20; iBR = !!(k & 1); iBL = !!(k & 2); }
      else if (sub < 28) { R = true; const k = sub - 24; iBL = !!(k & 1); iTL = !!(k & 2); }
      else if (sub < 32) { B = true; const k = sub - 28; iTL = !!(k & 1); iTR = !!(k & 2); }
      else if (sub === 32) { L = true; R = true; }
      else if (sub === 33) { T = true; B = true; }
      else if (sub < 36) { T = true; L = true; iBR = (sub === 35); }
      else if (sub < 38) { T = true; R = true; iBL = (sub === 37); }
      else if (sub < 40) { B = true; R = true; iTL = (sub === 39); }
      else if (sub < 42) { B = true; L = true; iTR = (sub === 41); }
      else if (sub === 42) { L = true; T = true; R = true; }
      else if (sub === 43) { T = true; R = true; B = true; }
      else if (sub === 44) { R = true; B = true; L = true; }
      else if (sub === 45) { B = true; L = true; T = true; }
      else { L = T = R = B = true; }

      if (T && L) { hx[0] = 0; hy[0] = 2; } else if (T) { hx[0] = 2; hy[0] = 2; } else if (L) { hx[0] = 0; hy[0] = 4; } else if (iTL) { hx[0] = 4; hy[0] = 0; }
      if (T && R) { hx[1] = 5; hy[1] = 2; } else if (T) { hx[1] = 3; hy[1] = 2; } else if (R) { hx[1] = 5; hy[1] = 4; } else if (iTR) { hx[1] = 5; hy[1] = 0; }
      if (B && L) { hx[2] = 0; hy[2] = 7; } else if (B) { hx[2] = 2; hy[2] = 7; } else if (L) { hx[2] = 0; hy[2] = 5; } else if (iBL) { hx[2] = 4; hy[2] = 1; }
      if (B && R) { hx[3] = 5; hy[3] = 7; } else if (B) { hx[3] = 3; hy[3] = 7; } else if (R) { hx[3] = 5; hy[3] = 5; } else if (iBR) { hx[3] = 5; hy[3] = 1; }
      return { hx, hy };
    }

    drawChipsetRoomMap(ctx, canvas, cam, chipImg) {
      const isRoom = this.isChipsetRoomMap();
      const isRandom = this.isRandomDungeonMap();
      if ((!isRoom && !isRandom) || !this.currentMap) return;
      ctx.save();
      if (isRoom) {
        ctx.fillStyle = '#3b342d';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      if (!chipImg || !chipImg.complete || chipImg.naturalWidth <= 0) {
        ctx.restore();
        return;
      }

      const BLOCK_X = [0, 3, 0, 3, 6, 9, 6, 9, 6, 9, 6, 9];
      const BLOCK_Y = [8, 8, 12, 12, 0, 0, 4, 4, 8, 8, 12, 12];
      const tpx = chipImg.naturalWidth / 30;
      const htpx = tpx / 2;
      const cw = canvas.width / cam.viewCols;
      const ch = canvas.height / cam.viewRows;
      const hcw = cw / 2;
      const hch = ch / 2;
      const cols = cam.cols;
      const ll = this.currentMap.lowerLayer || [];
      const ul = this.currentMap.upperLayer || [];

      ctx.imageSmoothingEnabled = tpx >= 32;
      ctx.imageSmoothingQuality = 'high';
      const inset = (isRandom && tpx >= 32) ? 0.25 : 0;

      const startGx = Math.max(0, Math.floor(cam.camX));
      const endGx = Math.min(cam.cols - 1, Math.ceil(cam.camX + cam.viewCols) - 1);
      const startGy = Math.max(0, Math.floor(cam.camY));
      const endGy = Math.min(cam.rows - 1, Math.ceil(cam.camY + cam.viewRows) - 1);
      for (let gy = startGy; gy <= endGy; gy++) {
        const vy = gy - cam.camY;
        for (let gx = startGx; gx <= endGx; gx++) {
          const vx = gx - cam.camX;
          const flat = gy * cols + gx;
          const uRaw = ul[flat];
          // Room shroud on upperLayer (Map 33 / 43 only; NG+ random dungeons have no upper shroud)
          if (isRoom && this.isUpperTileShrouded(uRaw)) continue;

          const dx = vx * cw;
          const dy = vy * ch;
          const lt = ll[flat];

          if (lt >= 4000 && lt < 4600) {
            const blk = Math.floor((lt - 4000) / 50);
            const sub = (lt - 4000) % 50;
            const bx = BLOCK_X[blk] * tpx;
            const by = BLOCK_Y[blk] * tpx;
            const { hx, hy } = this.getRm2kAutotileCorners(sub);
            ctx.drawImage(chipImg, bx + hx[0] * htpx + inset, by + hy[0] * htpx + inset, htpx - inset * 2, htpx - inset * 2, dx, dy, hcw + 0.5, hch + 0.5);
            ctx.drawImage(chipImg, bx + hx[1] * htpx + inset, by + hy[1] * htpx + inset, htpx - inset * 2, htpx - inset * 2, dx + hcw, dy, hcw + 0.5, hch + 0.5);
            ctx.drawImage(chipImg, bx + hx[2] * htpx + inset, by + hy[2] * htpx + inset, htpx - inset * 2, htpx - inset * 2, dx, dy + hch, hcw + 0.5, hch + 0.5);
            ctx.drawImage(chipImg, bx + hx[3] * htpx + inset, by + hy[3] * htpx + inset, htpx - inset * 2, htpx - inset * 2, dx + hcw, dy + hch, hcw + 0.5, hch + 0.5);
          } else if (lt >= 5000 && lt <= 5143) {
            let idx = lt - 5000;
            if (this.lowerTileSubs.has(idx)) idx = this.lowerTileSubs.get(idx);
            // For Map 33/43: draw 0..95 & 142 (skip 96..141 parchment fog & 143 transparent).
            // For NG+ random dungeons (ChipSet #9): skip 142 (outer dotted box) & 143 (transparent) so HD torn parchment border & lava/water/forest panorama shine cleanly!
            const shouldDrawLower = isRandom ? (idx < 96) : (idx < 96 || idx === 142);
            if (shouldDrawLower) {
              const sx = (idx < 96 ? (12 + (idx % 6)) : (18 + ((idx - 96) % 6))) * tpx;
              const sy = (idx < 96 ? Math.floor(idx / 6) : Math.floor((idx - 96) / 6)) * tpx;
              ctx.drawImage(chipImg, sx + inset, sy + inset, tpx - inset * 2, tpx - inset * 2, dx, dy, cw + 0.5, ch + 0.5);
            }
          }

          if (uRaw >= 10000 && uRaw <= 10143) {
            let uidx = uRaw - 10000;
            if (this.upperTileSubs.has(uidx)) uidx = this.upperTileSubs.get(uidx);
            const shouldDrawUpper = isRandom ? (uidx > 0) : (uidx > 0 && uidx !== 71 && !(uidx >= 48 && uidx <= 58));
            if (shouldDrawUpper) {
              const sx = (uidx < 48 ? (18 + (uidx % 6)) : (24 + ((uidx - 48) % 6))) * tpx;
              const sy = (uidx < 48 ? (8 + Math.floor(uidx / 6)) : Math.floor((uidx - 48) / 6)) * tpx;
              ctx.drawImage(chipImg, sx + inset, sy + inset, tpx - inset * 2, tpx - inset * 2, dx, dy, cw + 0.5, ch + 0.5);
            }
          }
        }
      }
      ctx.restore();
    }

    drawParchmentFog(ctx, canvas, cam) {
      if (!this.hasDungeonFog || !this.fogAlpha || !this.currentMap) return;
      const cols = cam.cols;
      const ll = this.currentMap.lowerLayer;
      const ul = this.currentMap.upperLayer;
      const camSig = `${cam.camX}|${cam.camY}|${cam.viewCols}|${cam.viewRows}|${cam.cols}|${cam.rows}`;
      const camChanged = (camSig !== this._fogLastCamSig);
      let needsRebuild = this._fogDirty || camChanged;

      // Smoothly dissolve revealed tiles from 1 -> 0 only when dirty or still animating
      if (this._fogDirty || this._fogAnimating) {
        let anyFog = false;
        let stillAnimating = false;
        for (let i = 0; i < ll.length; i++) {
          const lFog = this.hasLowerDungeonFog && this.isLowerTileFogged(ll[i]);
          const uFog = this.hasUpperShroudFog && Array.isArray(ul) && this.isUpperTileShrouded(ul[i]);
          const target = (lFog || uFog) ? 1.0 : 0.0;
          const cur = this.fogAlpha[i];
          if (Math.abs(cur - target) > 0.01) {
            this.fogAlpha[i] = cur + (target - cur) * 0.1;
            stillAnimating = true;
          } else {
            this.fogAlpha[i] = target;
          }
          if (this.fogAlpha[i] > 0.01) anyFog = true;
        }
        this._fogAnyVisible = anyFog;
        this._fogAnimating = stillAnimating;
        this._fogDirty = false;
        needsRebuild = true;
      }

      if (!this._fogAnyVisible) return;

      if (needsRebuild) {
        this._fogLastCamSig = camSig;
        // Render into compact 240x180 offscreen canvas, then cache blurred watercolor fog layer onto 960x720 fogBlurCanvas
        const fc = this.fogCanvas;
        const fctx = fc.getContext('2d');
        fctx.clearRect(0, 0, fc.width, fc.height);
        const tcw = fc.width / cam.viewCols;
        const tch = fc.height / cam.viewRows;

        const isChipRoom = this.isChipsetRoomMap();
        const isDarkShroudOnly = this.hasUpperShroudFog && !this.hasLowerDungeonFog;
        const pad = isDarkShroudOnly ? 0.8 : 1.5;
        const fogStartGx = Math.max(0, Math.floor(cam.camX));
        const fogEndGx = Math.min(cam.cols - 1, Math.ceil(cam.camX + cam.viewCols) - 1);
        const fogStartGy = Math.max(0, Math.floor(cam.camY));
        const fogEndGy = Math.min(cam.rows - 1, Math.ceil(cam.camY + cam.viewRows) - 1);
        for (let gy = fogStartGy; gy <= fogEndGy; gy++) {
          const vy = gy - cam.camY;
          for (let gx = fogStartGx; gx <= fogEndGx; gx++) {
            const vx = gx - cam.camX;
            if (isChipRoom && ul && this.isUpperTileShrouded(ul[gy * cols + gx])) continue;
            const a = this.fogAlpha[gy * cols + gx];
            if (a <= 0.01) continue;
            // Dark chamber maps (Tomb / Tomb Crypt) use deep charcoal ink shroud matching ChipSet #7 upper tiles 48..58 & 71;
            // standard parchment dungeons use warm ivory blank parchment tone.
            fctx.fillStyle = isDarkShroudOnly
              ? `rgba(22, 19, 17, ${Math.min(1, a).toFixed(3)})`
              : `rgba(244, 234, 211, ${Math.min(1, a).toFixed(3)})`;
            fctx.fillRect(vx * tcw - pad, vy * tch - pad, tcw + pad * 2, tch + pad * 2);
          }
        }

        const bc = this.fogBlurCanvas;
        const bctx = bc.getContext('2d');
        bctx.clearRect(0, 0, bc.width, bc.height);
        bctx.save();
        bctx.filter = isDarkShroudOnly ? 'blur(8px)' : 'blur(12px)';
        bctx.drawImage(fc, 0, 0, bc.width, bc.height);
        bctx.filter = isDarkShroudOnly ? 'blur(2px)' : 'blur(3px)';
        bctx.drawImage(fc, 0, 0, bc.width, bc.height);
        bctx.restore();
      }

      // Single fast blit from cached blurred offscreen fog canvas (zero per-frame blur filter cost when static!)
      ctx.drawImage(this.fogBlurCanvas, 0, 0, canvas.width, canvas.height);
    }

    stopRenderLoop() {
      if (this.animFrame) {
        cancelAnimationFrame(this.animFrame);
        this.animFrame = null;
      }
      this._renderPaused = false;
    }

    pauseRenderLoop() {
      this._renderPaused = true;
      if (this.animFrame) {
        cancelAnimationFrame(this.animFrame);
        this.animFrame = null;
      }
    }

    resumeRenderLoop() {
      this._renderPaused = false;
      if (this.inGame && !this.animFrame && !(this.battleEngine && this.battleEngine.active)) {
        this.startRenderLoop();
      }
    }

    // ---- 4:3 HD CANVAS ATLAS & INDOOR NPC RENDERER ----
    startRenderLoop() {
      if (this.animFrame) {
        cancelAnimationFrame(this.animFrame);
        this.animFrame = null;
      }
      if (!this.inGame) return;
      if (this.battleEngine && this.battleEngine.active) {
        this._renderPaused = true;
        return;
      }
      this._renderPaused = false;
      const canvas = document.getElementById('map-canvas');
      const ctx = canvas.getContext('2d');
      const LOGIC_W = 960;
      const LOGIC_H = 720;
      const logicalStage = { width: LOGIC_W, height: LOGIC_H };
      let _fpsFrames = 0, _fpsLast = 0, _fpsBadge = null;

      let _cvSx = 0, _cvSy = 0, _cvAt = 0;
      const syncCanvasDpr = (time) => {
        const now = (typeof time === 'number' && time > 0) ? time : performance.now();
        if (_cvSx > 0 && !this._canvasMetricsDirty && _cvAt > 0 && (now - _cvAt) < 500) {
          return { sx: _cvSx, sy: _cvSy };
        }
        this._canvasMetricsDirty = false;
        _cvAt = now;
        const rect = canvas.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        const cssW = rect.width > 0 ? rect.width : LOGIC_W;
        const cssH = rect.height > 0 ? rect.height : LOGIC_H;
        const targetW = Math.max(LOGIC_W, Math.min(2400, Math.round(cssW * dpr)));
        const targetH = Math.max(LOGIC_H, Math.min(1800, Math.round(cssH * dpr)));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        _cvSx = canvas.width / LOGIC_W;
        _cvSy = canvas.height / LOGIC_H;
        return { sx: _cvSx, sy: _cvSy };
      };

      const draw = (time) => {
        if (!this.inGame || this._renderPaused || (this.battleEngine && this.battleEngine.active)) {
          this.animFrame = null;
          return;
        }
        const { sx, sy } = syncCanvasDpr(time);
        ctx.setTransform(sx, 0, 0, sy, 0, 0);
        ctx.clearRect(0, 0, LOGIC_W, LOGIC_H);
        if (window.RuinaCfg && window.RuinaCfg.get('showFps')) {
          _fpsFrames++;
          if (!_fpsLast) _fpsLast = time;
          if (time - _fpsLast >= 500) {
            if (!_fpsBadge || !_fpsBadge.isConnected) _fpsBadge = document.getElementById('ruina-fps');
            if (_fpsBadge) _fpsBadge.textContent = Math.round(_fpsFrames * 1000 / (time - _fpsLast)) + ' FPS';
            _fpsFrames = 0; _fpsLast = time;
          }
        } else { _fpsFrames = 0; _fpsLast = 0; }

        if (this.currentMap && this.currentMap.parallaxName) {
          const cam = this.getCameraOffset();
          this.syncPanoramaViewport(cam);
          const cw = LOGIC_W / cam.viewCols;
          const ch = LOGIC_H / cam.viewRows;
          const pulse = 0.5 + 0.5 * Math.sin(time * 0.0045);

          const chipImg = this.getCurrentChipsetImage();

          // Pass -1: Authentic HD RM2000 ChipSet Renderer for underground secret rooms (Map 33 / 43) & NG+ random dungeons (Map 50..72)
          if (this.isChipsetRoomMap() || this.isRandomDungeonMap()) {
            this.drawChipsetRoomMap(ctx, logicalStage, cam, chipImg);
          }

          // Pass 0: Authentic Ruina Unexplored Blank-Parchment Fog-of-War!
          this.drawParchmentFog(ctx, logicalStage, cam);

          const nodes = this.getVisibleRenderableEvents();
          this.syncIndoorHud(nodes);

          // Pass 1: Draw 4x smooth-ink upscaled ChipSet-tile indoor NPCs & buttons (characterName === '' && characterIndex > 0)
          if (chipImg && chipImg.complete && chipImg.naturalWidth > 0) {
            const tilePx = chipImg.naturalWidth / 30; // 64px for 4x HD chipset, 16px for original fallback
            ctx.save();
            ctx.imageSmoothingEnabled = tilePx >= 32;
            ctx.imageSmoothingQuality = 'high';
            for (const { ev, pg, kind, interactive } of nodes) {
              if (kind !== 'tile') continue;
              const idx = pg.characterIndex;
              if (isIndoorHudTile(this.currentMap.chipsetId, idx)) continue;
              const vx = ev.x - cam.camX;
              const vy = ev.y - cam.camY;
              if (vx < -1 || vx > cam.viewCols || vy < -1 || vy > cam.viewRows) continue;

              let sx = 0, sy = 0;
              if (idx < 48) {
                sx = (18 + (idx % 6)) * tilePx;
                sy = (8 + Math.floor(idx / 6)) * tilePx;
              } else {
                const n = idx - 48;
                sx = (24 + (n % 6)) * tilePx;
                sy = Math.floor(n / 6) * tilePx;
              }
              const dx = vx * cw;
              const dy = vy * ch;

              const isFocused = (this.hoveredEvent && this.hoveredEvent.id === ev.id) ||
                (this.state.playerX === ev.x && this.state.playerY === ev.y);
              if (interactive && isFocused) {
                ctx.save();
                const g = ctx.createRadialGradient(dx + cw / 2, dy + ch / 2, 4, dx + cw / 2, dy + ch / 2, cw * 0.85);
                g.addColorStop(0, 'rgba(232, 196, 120, 0.5)');
                g.addColorStop(1, 'rgba(232, 196, 120, 0)');
                ctx.fillStyle = g;
                ctx.beginPath();
                ctx.arc(dx + cw / 2, dy + ch / 2, cw * 0.85, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
              }

              const plaqueGlyph = getDungeonPlaqueGlyph(this.currentMap.chipsetId, idx);
              if (plaqueGlyph) {
                // HD antique engraved stone/parchment plaque for Palace 3x3 & Dungeon 4x4 number/letter puzzles!
                const padX = cw * 0.12;
                const padY = ch * 0.12;
                const pw = cw - padX * 2;
                const ph = ch - padY * 2;
                const px = dx + padX;
                const py = dy + padY;
                const rad = Math.min(pw, ph) * 0.18;
                ctx.save();
                ctx.shadowColor = 'rgba(34, 20, 8, 0.48)';
                ctx.shadowBlur = isFocused ? 8 : 5;
                ctx.shadowOffsetY = 2;
                const grad = ctx.createLinearGradient(px, py, px, py + ph);
                if (isFocused) {
                  grad.addColorStop(0, '#f8f0dd');
                  grad.addColorStop(1, '#e4cf9f');
                } else {
                  grad.addColorStop(0, '#f6eedc');
                  grad.addColorStop(1, '#d8c49e');
                }
                ctx.fillStyle = grad;
                ctx.beginPath();
                if (ctx.roundRect) ctx.roundRect(px, py, pw, ph, rad);
                else ctx.rect(px, py, pw, ph);
                ctx.fill();
                ctx.shadowColor = 'transparent';
                ctx.lineWidth = isFocused ? 2.4 : 1.8;
                ctx.strokeStyle = isFocused ? '#9e7535' : '#563f2d';
                ctx.stroke();

                // Delicate inner engraved frame
                ctx.lineWidth = 0.9;
                ctx.strokeStyle = 'rgba(138, 96, 46, 0.45)';
                ctx.beginPath();
                if (ctx.roundRect) ctx.roundRect(px + 2.5, py + 2.5, pw - 5, ph - 5, Math.max(2, rad - 2));
                else ctx.rect(px + 2.5, py + 2.5, pw - 5, ph - 5);
                ctx.stroke();

                // Crisp classical serif numeral / letter
                const fontScale = plaqueGlyph.length >= 3 ? 0.38 : (plaqueGlyph.length === 2 ? 0.50 : 0.62);
                const fontSize = Math.max(13, Math.round(Math.min(pw, ph) * fontScale));
                ctx.font = `700 ${fontSize}px "Ruina Serif Local", "Noto Serif SC", "Cormorant Garamond", Georgia, "Palatino Linotype", serif`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                // Subtle light emboss under-stroke
                ctx.fillStyle = 'rgba(255, 250, 236, 0.72)';
                ctx.fillText(plaqueGlyph, dx + cw / 2, dy + ch / 2 + 1.5);
                // Rich warm sepia ink numeral
                ctx.fillStyle = isFocused ? '#1c130d' : '#261a12';
                ctx.fillText(plaqueGlyph, dx + cw / 2, dy + ch / 2 + 0.5);
                ctx.restore();
                continue;
              }

              ctx.save();
              if (idx < 120) {
                ctx.shadowColor = 'rgba(34, 22, 12, 0.35)';
                ctx.shadowBlur = 4;
                ctx.shadowOffsetY = 2;
              }
              ctx.drawImage(chipImg, sx, sy, tilePx, tilePx, dx, dy, cw, ch);
              ctx.restore();

              if (interactive && idx < 120) {
                const cx = dx + cw / 2;
                const cy = dy - 5 - pulse * 2.5;
                ctx.save();
                ctx.fillStyle = isFocused ? '#f6e6b8' : 'rgba(216, 179, 106, 0.9)';
                ctx.strokeStyle = '#261a12';
                ctx.lineWidth = 1.4;
                ctx.beginPath();
                ctx.moveTo(cx, cy - 5);
                ctx.lineTo(cx + 4.5, cy);
                ctx.lineTo(cx, cy + 5);
                ctx.lineTo(cx - 4.5, cy);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
                ctx.restore();
              }
            }
            ctx.restore();
          }

          // Pass 2: Draw authentic, distinct antique storybook pins matching original RM2K CharSet icons
          // (Locked Door/Keyhole, Directional Stairs/Exit Arrows, Wooden Door, Exclamation '!', Arcane Gem, Exploration Dot)
          for (const { ev, pg, kind } of nodes) {
            if (kind !== 'pin') continue;
            const vx = ev.x - cam.camX;
            const vy = ev.y - cam.camY;
            if (vx < -1 || vx > cam.viewCols || vy < -1 || vy > cam.viewRows) continue;

            const isChar1 = pg.characterName === '攑搒僉儍儔僋僞乕';
            const isChar2 = pg.characterName === '攑搒僉儍儔僋僞乕2';
            const isWarChar = pg.characterName === '攑搒愴憟僉儍儔';
            const idx = pg.characterIndex || 0;
            const dir = pg.characterDirection !== undefined ? pg.characterDirection : 2;
            const pat = pg.characterPattern !== undefined ? pg.characterPattern : 1;

            // Preserve subtle RM2K directional offset for offset-dot markers so adjacent pins sit cleanly on landmarks
            let offX = 0, offY = 0;
            if ((isChar1 && idx === 2) || (isChar2 && (idx === 0 || idx === 2 || idx === 4))) {
              if (dir === 0) offY = -ch * 0.16;
              else if (dir === 1) offX = cw * 0.16;
              else if (dir === 2) offY = ch * 0.16;
              else if (dir === 3) offX = -cw * 0.16;
            }
            const cx = (vx + 0.5) * cw + offX;
            const cy = (vy + 0.5) * ch + offY;
            const isHovered = this.hoveredEvent && this.hoveredEvent.id === ev.id;
            const isPlayerOn = (this.state.playerX === ev.x && this.state.playerY === ev.y);

            // Classify authentic Ruina marker type from original CharSet spritesheets
            // Char1 (#1/#2) = cleared/already-explored room (HOLLOW ring ○), Char2 (#0..#3) = active story/battle/treasure (SOLID glowing pin ●)
            // WarChar (攑搒愴憟僉儍儔) = Dwarf Civil War faction territory & troop icons (Blue = 编髯族, Red = 黑铁族, Clash = 激战前线)
            let pinKind = 'dot';
            let arrowDir = dir;
            if (isWarChar) {
              if (idx === 0) pinKind = (dir === 0 || dir === 1) ? 'war_red_dot' : 'war_blue_dot';
              else if (idx === 1 || idx === 4) pinKind = 'war_blue_unit';
              else if (idx === 2) pinKind = 'war_red_unit';
              else if (idx === 3) pinKind = 'war_clash';
              else if (idx === 5) pinKind = 'war_blue_hq';
              else if (idx === 6) pinKind = 'war_red_hq';
              else pinKind = 'hollow';
            } else if (isChar1 && idx === 4) {
              pinKind = 'lock'; // Original keyhole / locked door icon!
            } else if (isChar1 && (idx === 3 || idx === 5)) {
              pinKind = (this.state.mapId === 3 && idx === 3) ? 'hollow' : 'arrow'; // Stairs / exit / directional transition
            } else if (isChar1 && (idx === 1 || idx === 2)) {
              pinKind = 'hollow'; // Explored / no remaining story/battle trigger (authentic hollow ring ○!)
            } else if (isChar2 && idx === 7) {
              pinKind = 'arrow'; arrowDir = 2; // Downward stairs / exit arrow
            } else if (isChar2 && idx === 6) {
              pinKind = 'door'; // Wooden door / plank barrier
            } else if (isChar2 && (idx === 4 || idx === 5) && pat >= 1) {
              pinKind = 'arcane'; // Blue-centered magic / shrine / special spot
            }
            const hasExclaim = isChar2 && (idx === 0 || idx === 1) && pat === 1;

            // Subtle ambient glow halo (suppressed on cleared hollow rings unless hovered/selected so active nodes pop!)
            if (pinKind !== 'hollow' || isHovered || isPlayerOn) {
              const haloR = (isHovered || isPlayerOn) ? 24 + pulse * 4 : 16 + pulse * 3;
              const grad = ctx.createRadialGradient(cx, cy, 3, cx, cy, haloR);
              const haloColor = pinKind === 'arrow' ? 'rgba(76, 150, 112, 0.5)'
                : (pinKind === 'lock' ? 'rgba(216, 168, 92, 0.55)'
                  : (pinKind === 'arcane' || pinKind.startsWith('war_blue') ? 'rgba(84, 128, 186, 0.55)'
                    : (pinKind.startsWith('war_red') ? 'rgba(176, 72, 62, 0.55)'
                      : (pinKind === 'war_clash' ? 'rgba(216, 179, 106, 0.65)'
                        : (pinKind === 'door' ? 'rgba(190, 150, 96, 0.5)'
                          : (pinKind === 'hollow' ? 'rgba(196, 166, 118, 0.34)'
                            : 'rgba(216, 179, 106, 0.55)'))))));
              grad.addColorStop(0, haloColor);
              grad.addColorStop(1, 'rgba(216, 179, 106, 0)');
              ctx.fillStyle = grad;
              ctx.beginPath();
              ctx.arc(cx, cy, haloR, 0, Math.PI * 2);
              ctx.fill();
            }

            if (pinKind === 'war_blue_dot' || pinKind === 'war_red_dot') {
              // Dwarf War territory marker: compact sapphire (编髯族) or crimson (黑铁族) medallion
              const isBlue = pinKind === 'war_blue_dot';
              const r = isHovered ? 10.8 : 8.8;
              ctx.beginPath();
              ctx.arc(cx, cy, r, 0, Math.PI * 2);
              ctx.fillStyle = isBlue ? (isHovered ? '#dfe7f0' : '#c3d2e4') : (isHovered ? '#f3dcd6' : '#e2b9b0');
              ctx.fill();
              ctx.lineWidth = isHovered ? 2.6 : 2.0;
              ctx.strokeStyle = isBlue ? '#1f3a5c' : '#6a2420';
              ctx.stroke();
              ctx.beginPath();
              ctx.arc(cx, cy, r * 0.45, 0, Math.PI * 2);
              ctx.fillStyle = isBlue ? '#335985' : '#98342e';
              ctx.fill();
            } else if (pinKind === 'war_blue_unit' || pinKind === 'war_red_unit' || pinKind === 'war_blue_hq' || pinKind === 'war_red_hq') {
              // Dwarf War tactical troop / bastion shield pointing in marching direction
              const isBlue = pinKind.startsWith('war_blue');
              const isHQ = pinKind.endsWith('_hq');
              const sc = (isHQ ? 1.25 : 1.0) * (isHovered ? 1.15 : 1.0);
              const rot = arrowDir === 0 ? -Math.PI / 2 : (arrowDir === 1 ? 0 : (arrowDir === 2 ? Math.PI / 2 : Math.PI));
              ctx.save();
              ctx.translate(cx, cy);
              ctx.rotate(rot);
              ctx.beginPath();
              ctx.moveTo(9.5 * sc, 0);
              ctx.lineTo(3.0 * sc, -7.5 * sc);
              ctx.lineTo(-7.8 * sc, -6.2 * sc);
              ctx.lineTo(-7.8 * sc, 6.2 * sc);
              ctx.lineTo(3.0 * sc, 7.5 * sc);
              ctx.closePath();
              ctx.fillStyle = isBlue ? (isHovered ? '#4a75a8' : '#335985') : (isHovered ? '#b4473f' : '#98342e');
              ctx.fill();
              ctx.lineWidth = isHQ ? 2.4 : 1.9;
              ctx.strokeStyle = isBlue ? '#16283f' : '#4a1714';
              ctx.stroke();
              // Inner brass/ivory crest mark
              ctx.beginPath();
              ctx.arc(-1.5 * sc, 0, (isHQ ? 3.2 : 2.1) * sc, 0, Math.PI * 2);
              ctx.fillStyle = isHQ ? '#ecd49a' : '#f6eedc';
              ctx.fill();
              ctx.restore();
            } else if (pinKind === 'war_clash') {
              // Active frontline clash between Beard-Braiders (Blue) and Black Irons (Red)!
              const r = isHovered ? 13.5 : 11.5;
              ctx.save();
              ctx.translate(cx, cy);
              // Left half Blue (编髯族)
              ctx.beginPath();
              ctx.arc(0, 0, r, Math.PI / 2, -Math.PI / 2);
              ctx.closePath();
              ctx.fillStyle = '#335985';
              ctx.fill();
              // Right half Red (黑铁族)
              ctx.beginPath();
              ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
              ctx.closePath();
              ctx.fillStyle = '#98342e';
              ctx.fill();
              // Outer gold rim
              ctx.beginPath();
              ctx.arc(0, 0, r, 0, Math.PI * 2);
              ctx.lineWidth = isHovered ? 2.8 : 2.2;
              ctx.strokeStyle = '#d8b36a';
              ctx.stroke();
              // Crossed battle swords glyph
              ctx.strokeStyle = '#f8f0dd';
              ctx.lineWidth = 2.1;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(-4.8, -4.8); ctx.lineTo(4.8, 4.8);
              ctx.moveTo(4.8, -4.8); ctx.lineTo(-4.8, 4.8);
              ctx.stroke();
              ctx.restore();
            } else if (pinKind === 'lock') {
              // Antique brass Key & Keyhole medallion (for locked doors / chests / unlock triggers!)
              const r = isHovered ? 13 : 11.2;
              ctx.beginPath();
              ctx.arc(cx, cy, r, 0, Math.PI * 2);
              ctx.fillStyle = isHovered ? '#f8efd9' : '#eadbc0';
              ctx.fill();
              ctx.lineWidth = isHovered ? 2.8 : 2.2;
              ctx.strokeStyle = '#563f2d';
              ctx.stroke();

              // Draw crisp miniature antique key glyph inside the medallion
              ctx.save();
              ctx.translate(cx, cy);
              ctx.strokeStyle = '#5a3e1c';
              ctx.fillStyle = '#b8904a';
              ctx.lineWidth = 1.8;
              // Key bow (ring) on upper-left
              ctx.beginPath();
              ctx.arc(-3.5, -2.5, 3.6, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
              ctx.beginPath();
              ctx.arc(-3.5, -2.5, 1.3, 0, Math.PI * 2);
              ctx.fillStyle = '#f8efd9';
              ctx.fill();
              // Key shaft + two teeth extending down-right
              ctx.beginPath();
              ctx.moveTo(-0.7, 0.2);
              ctx.lineTo(5.8, 6.2);
              ctx.moveTo(2.4, 3.1);
              ctx.lineTo(0.6, 5.0);
              ctx.moveTo(4.4, 5.0);
              ctx.lineTo(2.7, 6.8);
              ctx.lineWidth = 2.1;
              ctx.lineCap = 'round';
              ctx.stroke();
              ctx.restore();
            } else if (pinKind === 'arrow') {
              // Crisp emerald-brass directional chevron/triangle pin (▲ ▶ ▼ ◀ for stairs/passages/exits!)
              const r = isHovered ? 13 : 11;
              ctx.beginPath();
              ctx.arc(cx, cy, r, 0, Math.PI * 2);
              ctx.fillStyle = isHovered ? '#e6efe6' : '#d5e3d6';
              ctx.fill();
              ctx.lineWidth = isHovered ? 2.8 : 2.2;
              ctx.strokeStyle = '#234d3a';
              ctx.stroke();

              ctx.save();
              ctx.translate(cx, cy);
              const rot = arrowDir === 0 ? -Math.PI / 2 : (arrowDir === 1 ? 0 : (arrowDir === 2 ? Math.PI / 2 : Math.PI));
              ctx.rotate(rot);
              ctx.beginPath();
              ctx.moveTo(5.8, 0);
              ctx.lineTo(-3.8, -5.2);
              ctx.lineTo(-1.8, 0);
              ctx.lineTo(-3.8, 5.2);
              ctx.closePath();
              ctx.fillStyle = isHovered ? '#2a5e47' : '#2f6b50';
              ctx.fill();
              ctx.lineWidth = 1.2;
              ctx.strokeStyle = '#183528';
              ctx.stroke();
              ctx.restore();
            } else if (pinKind === 'door') {
              // Wooden door / plank gate plaque
              const hw = isHovered ? 11.5 : 9.8;
              const hh = isHovered ? 12.5 : 10.8;
              ctx.save();
              ctx.fillStyle = isHovered ? '#e8c48d' : '#cfa66e';
              ctx.strokeStyle = '#472c14';
              ctx.lineWidth = 2.2;
              ctx.beginPath();
              ctx.roundRect ? ctx.roundRect(cx - hw, cy - hh, hw * 2, hh * 2, 4) : ctx.rect(cx - hw, cy - hh, hw * 2, hh * 2);
              ctx.fill();
              ctx.stroke();
              // Wood grain divider & brass handle
              ctx.beginPath();
              ctx.moveTo(cx, cy - hh + 2);
              ctx.lineTo(cx, cy + hh - 2);
              ctx.lineWidth = 1.2;
              ctx.strokeStyle = 'rgba(71,44,20,0.55)';
              ctx.stroke();
              ctx.beginPath();
              ctx.arc(cx + 4, cy, 2.2, 0, Math.PI * 2);
              ctx.fillStyle = '#3b2410';
              ctx.fill();
              ctx.restore();
            } else if (pinKind === 'hollow') {
              // Authentic cleared/explored room marker: crisp HOLLOW sepia ring (○), no inner solid dot!
              const r = isHovered ? 9.6 : 7.8;
              ctx.beginPath();
              ctx.arc(cx, cy, r, 0, Math.PI * 2);
              ctx.fillStyle = isHovered ? 'rgba(255, 246, 220, 0.34)' : 'rgba(244, 231, 200, 0.14)';
              ctx.fill();
              ctx.lineWidth = isHovered ? 2.8 : 2.3;
              ctx.strokeStyle = isHovered ? '#3b2514' : '#5e452c';
              ctx.stroke();
            } else {
              // Active unexplored/story compass pin (SOLID glowing amber core ◉, or sapphire arcane gem)
              ctx.beginPath();
              ctx.arc(cx, cy, isHovered ? 12.2 : 10.2, 0, Math.PI * 2);
              ctx.fillStyle = isHovered ? '#f8f0dd' : '#f6eedc';
              ctx.fill();
              ctx.lineWidth = isHovered ? 2.8 : 2.1;
              ctx.strokeStyle = pinKind === 'arcane' ? '#253f60' : '#3b2514';
              ctx.stroke();

              ctx.beginPath();
              ctx.arc(cx, cy, isHovered ? 6.0 : 5.0, 0, Math.PI * 2);
              ctx.fillStyle = pinKind === 'arcane' ? '#335985' : (isHovered ? '#b8863a' : '#9e7535');
              ctx.fill();
            }

            if (hasExclaim) {
              ctx.save();
              ctx.fillStyle = '#98342e';
              ctx.strokeStyle = '#f6eedc';
              ctx.lineWidth = 3;
              ctx.font = 'bold 15px "Ruina Serif Local", Georgia, serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'alphabetic';
              ctx.strokeText('!', cx + 12, cy - 7);
              ctx.fillText('!', cx + 12, cy - 7);
              ctx.restore();
            }
          }

          // Draw player's ornate golden exploration cursor (translated by camera; also visible during scripted ferry/passage movement!)
          if (!this.interpreter.running || this._scriptMovingPlayer) {
            const mapHasFocus = (this.gameFocusZone === 'map');
            const px = (this.state.playerX - cam.camX) * cw;
            const py = (this.state.playerY - cam.camY) * ch;
            const pad = 4 - (mapHasFocus ? pulse * 1.5 : 0);
            // Astral-compass cursor: brass corner brackets + faint inner hairline (no heavy box)
            ctx.save();
            if (!mapHasFocus) ctx.globalAlpha = 0.28;
            const bx = px + pad, by = py + pad, bw = cw - pad * 2, bh = ch - pad * 2;
            const arm = Math.max(6, Math.min(bw, bh) * 0.32);
            const drawBrackets = () => {
              ctx.beginPath();
              ctx.moveTo(bx, by + arm); ctx.lineTo(bx, by); ctx.lineTo(bx + arm, by);
              ctx.moveTo(bx + bw - arm, by); ctx.lineTo(bx + bw, by); ctx.lineTo(bx + bw, by + arm);
              ctx.moveTo(bx + bw, by + bh - arm); ctx.lineTo(bx + bw, by + bh); ctx.lineTo(bx + bw - arm, by + bh);
              ctx.moveTo(bx + arm, by + bh); ctx.lineTo(bx, by + bh); ctx.lineTo(bx, by + bh - arm);
              ctx.stroke();
            };
            ctx.lineCap = 'square';
            ctx.strokeStyle = 'rgba(28, 19, 13, 0.85)';
            ctx.lineWidth = 4.2;
            drawBrackets();
            ctx.strokeStyle = '#e4c27a';
            ctx.lineWidth = 2.2;
            ctx.shadowColor = 'rgba(216, 179, 106, 0.75)';
            ctx.shadowBlur = 8;
            drawBrackets();
            ctx.shadowBlur = 0;
            ctx.strokeStyle = 'rgba(246, 238, 220, 0.45)';
            ctx.lineWidth = 1;
            ctx.setLineDash([2, 3]);
            ctx.strokeRect(bx + 3.5, by + 3.5, bw - 7, bh - 7);
            ctx.setLineDash([]);
            ctx.restore();
          }
        } else {
          this.hideIndoorHud();
        }

        this.animFrame = requestAnimationFrame(draw);
      };
      this.animFrame = requestAnimationFrame(draw);
    }

    hideIndoorHud() {
      if (this.gameFocusZone === 'indoor') {
        this.setGameFocusZone('map');
      }
      if (!this._indoorHudVisible && !this._indoorHudSig) return;
      const hud = this._el('indoor-hud');
      if (hud) {
        hud.classList.add('hidden');
        hud.classList.remove('busy');
      }
      this._indoorHudVisible = false;
      this._indoorHudSig = '';
    }

    getIndoorHudButtons() {
      const hud = this._el('indoor-hud');
      const dock = this._el('indoor-action-dock');
      if (!hud || !dock || hud.classList.contains('hidden') || hud.classList.contains('busy') || dock.classList.contains('hidden')) {
        return [];
      }
      return Array.from(dock.querySelectorAll('.indoor-hud-btn'));
    }

    getIndoorDockRectOnCanvas() {
      const btns = this.getIndoorHudButtons();
      if (btns.length === 0) return null;
      const canvas = document.getElementById('map-canvas');
      const dock = document.getElementById('indoor-action-dock');
      if (!canvas || !dock) return null;
      const cr = canvas.getBoundingClientRect();
      const dr = dock.getBoundingClientRect();
      if (cr.width <= 0 || cr.height <= 0 || dr.width <= 0 || dr.height <= 0) return null;
      return {
        left: dr.left - cr.left,
        top: dr.top - cr.top,
        right: dr.right - cr.left,
        bottom: dr.bottom - cr.top,
        canvasRect: cr
      };
    }

    isTileInsideIndoorDock(tx, ty) {
      const rect = this.getIndoorDockRectOnCanvas();
      if (!rect) return false;
      const cam = this.getCameraOffset();
      const cw = rect.canvasRect.width / cam.viewCols;
      const ch = rect.canvasRect.height / cam.viewRows;
      const cx = (tx - cam.camX + 0.5) * cw;
      const cy = (ty - cam.camY + 0.5) * ch;
      return cx >= rect.left - 4 && cx <= rect.right + 4 && cy >= rect.top - 4 && cy <= rect.bottom + 4;
    }

    findNearestIndoorBtnIdxForTile(tx) {
      const btns = this.getIndoorHudButtons();
      if (btns.length === 0) return 0;
      const canvas = document.getElementById('map-canvas');
      if (!canvas) return 0;
      const cr = canvas.getBoundingClientRect();
      if (cr.width <= 0) return 0;
      const cam = this.getCameraOffset();
      const tileCenterX = cr.left + ((tx - cam.camX + 0.5) / cam.viewCols) * cr.width;
      let bestIdx = 0;
      let bestDist = Infinity;
      btns.forEach((btn, i) => {
        const br = btn.getBoundingClientRect();
        const bx = br.left + br.width / 2;
        const d = Math.abs(bx - tileCenterX);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      });
      return bestIdx;
    }

    moveCursorOutOfIndoorDock(dir) {
      if (!this.currentMap || !this.state) return;
      const cam = this.getCameraOffset();
      const minY = cam.fixedViewportPano ? Math.floor(cam.camY) : 0;
      const maxW = (this.currentMap.width || 20) - 1;
      const maxH = (this.currentMap.height || 15) - 1;
      const rect = this.getIndoorDockRectOnCanvas();
      const btns = this.getIndoorHudButtons();
      if (!rect) return;
      const cw = rect.canvasRect.width / cam.viewCols;
      const ch = rect.canvasRect.height / cam.viewRows;

      let targetX = this.state.playerX;
      let targetY = this.state.playerY;

      if (dir === 'up') {
        const btn = btns[Math.max(0, Math.min(btns.length - 1, this.indoorFocusIdx || 0))];
        if (btn) {
          const br = btn.getBoundingClientRect();
          const relX = (br.left + br.width / 2) - rect.canvasRect.left;
          targetX = Math.max(0, Math.min(maxW, Math.floor(cam.camX + relX / cw)));
        }
        targetY = Math.max(minY, Math.min(maxH, Math.floor(cam.camY + rect.top / ch)));
        while (targetY > minY && this.isTileInsideIndoorDock(targetX, targetY)) {
          targetY--;
        }
      } else if (dir === 'left') {
        targetY = Math.max(minY, Math.min(maxH, Math.floor(cam.camY + (rect.top + rect.bottom) / 2 / ch)));
        targetX = Math.max(0, Math.min(maxW, Math.floor(cam.camX + rect.left / cw)));
        while (targetX > 0 && this.isTileInsideIndoorDock(targetX, targetY)) {
          targetX--;
        }
      }

      if (!this.isTileBlockedOnMap(targetX, targetY) && !this.isTileInsideIndoorDock(targetX, targetY)) {
        this.state.playerX = targetX;
        this.state.playerY = targetY;
      }
    }

    getFolioGrid() {
      const visible = (id) => {
        const el = document.getElementById(id);
        if (!el) return false;
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') return false;
        let p = el.parentElement;
        while (p) {
          const ps = window.getComputedStyle(p);
          if (ps.display === 'none' || ps.visibility === 'hidden') return false;
          p = p.parentElement;
        }
        return true;
      };
      return [
        ['btn-mute'],
        ['btn-open-music-ingame'],
        ['btn-menu', 'btn-submenu'],
        ['btn-save', 'btn-load'],
        ['btn-return-title'],
        ['diary-log']
      ].map((row) => row.filter(visible)).filter((row) => row.length > 0);
    }

    setGameFocusZone(zone, opts = {}) {
      const nextZone = (zone === 'indoor' || zone === 'folio') ? zone : 'map';
      if (nextZone === 'indoor') {
        const btns = this.getIndoorHudButtons();
        if (btns.length === 0) {
          this.gameFocusZone = 'map';
        } else {
          this.gameFocusZone = 'indoor';
          if (typeof opts.indoorIdx === 'number') {
            this.indoorFocusIdx = Math.max(0, Math.min(btns.length - 1, opts.indoorIdx));
          } else {
            this.indoorFocusIdx = Math.max(0, Math.min(btns.length - 1, this.indoorFocusIdx || 0));
          }
        }
      } else if (nextZone === 'folio') {
        this.gameFocusZone = 'folio';
        if (typeof opts.folioId === 'string' && opts.folioId) {
          this.folioFocusId = opts.folioId;
        } else if (!this.folioFocusId || !document.getElementById(this.folioFocusId)) {
          this.folioFocusId = 'btn-save';
        }
        const grid = this.getFolioGrid();
        for (const row of grid) {
          const ci = row.indexOf(this.folioFocusId);
          if (ci >= 0) {
            if (row.length > 1) this._folioPrefCol = ci;
            break;
          }
        }
      } else {
        this.gameFocusZone = 'map';
      }
      this.refreshGameFocusUI();
    }

    resetGameFocusZone() {
      this.gameFocusZone = 'map';
      this.refreshGameFocusUI();
    }

    // 全屏宽屏下收拢探索主界面：整块宽度 = 地图框 + 间距 + 手记栏，居中显示
    scheduleGameShellWidth(retries = 1) {
      this._canvasMetricsDirty = true;
      if (this._gsShellRaf) cancelAnimationFrame(this._gsShellRaf);
      this._gsShellRaf = requestAnimationFrame(() => {
        this._gsShellRaf = null;
        this.syncGameShellWidth();
        if (retries > 0) setTimeout(() => this.syncGameShellWidth(), 140);
      });
    }

    syncGameShellWidth() {
      const shell = document.querySelector('#game-screen .game-shell');
      if (!shell) return;
      const frame = shell.querySelector('.atlas-frame');
      const side = shell.querySelector('.folio-sidebar');
      if (!frame || !side) return;
      shell.style.maxWidth = '';
      shell.style.marginLeft = '';
      shell.style.marginRight = '';
      const frameW = frame.offsetWidth;
      const sideW = side.offsetWidth;
      if (!frameW || !sideW || frameW < 50) return;
      const cs = window.getComputedStyle(shell);
      const pl = parseFloat(cs.paddingLeft) || 0;
      const pr = parseFloat(cs.paddingRight) || 0;
      const gap = parseFloat(cs.columnGap || cs.gap) || 0;
      const need = Math.ceil(pl + pr + frameW + gap + sideW);
      const vw = window.innerWidth || document.documentElement.clientWidth || 0;
      if (vw > 0 && need < vw - 1) {
        shell.style.maxWidth = need + 'px';
        shell.style.marginLeft = 'auto';
        shell.style.marginRight = 'auto';
      }
    }

    refreshGameFocusUI() {
      const returnUi = document.getElementById('return-title-confirm-overlay');
      if (returnUi && !returnUi.classList.contains('hidden')) {
        this._renderReturnTitleFocus();
        return;
      }
      const dock = document.getElementById('indoor-action-dock');
      const sidebar = document.querySelector('.folio-sidebar');
      if (dock) {
        dock.classList.remove('kb-active');
        dock.querySelectorAll('.kb-focus').forEach((el) => el.classList.remove('kb-focus'));
      }
      if (sidebar) {
        sidebar.classList.remove('kb-active');
        sidebar.querySelectorAll('.kb-focus').forEach((el) => el.classList.remove('kb-focus'));
      }

      if (!this.inGame || this.activeModal || this.battleEngine.active || this.dialogueResolver || this.choiceResolver || this.isCraftMap()) {
        return;
      }

      if (this.gameFocusZone === 'indoor') {
        const btns = this.getIndoorHudButtons();
        if (btns.length === 0) {
          this.gameFocusZone = 'map';
          return;
        }
        this.indoorFocusIdx = Math.max(0, Math.min(btns.length - 1, this.indoorFocusIdx || 0));
        if (dock) dock.classList.add('kb-active');
        btns[this.indoorFocusIdx].classList.add('kb-focus');
      } else if (this.gameFocusZone === 'folio') {
        const isVisible = (node) => {
          if (!node) return false;
          if (window.getComputedStyle(node).display === 'none') return false;
          let p = node.parentElement;
          while (p) {
            if (window.getComputedStyle(p).display === 'none') return false;
            p = p.parentElement;
          }
          return true;
        };
        let el = document.getElementById(this.folioFocusId);
        if (!isVisible(el)) {
          const grid = this.getFolioGrid();
          const firstId = (grid.length && grid[0].length) ? grid[0][0] : 'btn-save';
          el = document.getElementById(firstId) || document.getElementById('btn-save');
        }
        if (el) {
          this.folioFocusId = el.id;
          if (sidebar) sidebar.classList.add('kb-active');
          el.classList.add('kb-focus');
          if (el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
        } else {
          this.gameFocusZone = 'map';
        }
      }
    }

    handleIndoorHudKey(e) {
      const btns = this.getIndoorHudButtons();
      if (btns.length === 0) {
        this.resetGameFocusZone();
        return false;
      }
      const k = e.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
        e.preventDefault();
        if (this.indoorFocusIdx > 0) {
          this.indoorFocusIdx -= 1;
          window.RuinaAudio.playSE(this.getSystemSe('cursor'), 50);
          this.refreshGameFocusUI();
        } else {
          this.moveCursorOutOfIndoorDock('left');
          window.RuinaAudio.playSE(this.getSystemSe('cursor'), 45);
          this.setGameFocusZone('map');
        }
        return true;
      }
      if (k === 'ArrowRight' || k === 'd' || k === 'D') {
        e.preventDefault();
        if (this.indoorFocusIdx < btns.length - 1) {
          this.indoorFocusIdx += 1;
          window.RuinaAudio.playSE(this.getSystemSe('cursor'), 50);
          this.refreshGameFocusUI();
        } else {
          window.RuinaAudio.playSE(this.getSystemSe('cursor'), 50);
          this.setGameFocusZone('folio', { folioId: 'btn-save' });
        }
        return true;
      }
      if (k === 'ArrowUp' || k === 'w' || k === 'W') {
        e.preventDefault();
        this.moveCursorOutOfIndoorDock('up');
        window.RuinaAudio.playSE(this.getSystemSe('cursor'), 45);
        this.setGameFocusZone('map');
        return true;
      }
      if (k === 'ArrowDown' || k === 's' || k === 'S') {
        e.preventDefault();
        return true;
      }
      if (k === 'Tab') {
        e.preventDefault();
        window.RuinaAudio.playSE(this.getSystemSe('cursor'), 50);
        this.setGameFocusZone('folio', { folioId: 'btn-save' });
        return true;
      }
      if (k === 'Escape' || k === 'x' || k === 'X') {
        e.preventDefault();
        this.moveCursorOutOfIndoorDock('up');
        window.RuinaAudio.playSE(this.getSystemSe('cancel'), 55);
        this.setGameFocusZone('map');
        return true;
      }
      if (k === 'Enter' || k === ' ' || k === 'z' || k === 'Z') {
        e.preventDefault();
        const cur = btns[Math.max(0, Math.min(btns.length - 1, this.indoorFocusIdx || 0))];
        if (cur) {
          cur.click();
          if (document.activeElement === cur) cur.blur();
        }
        return true;
      }
      if (k === 'Shift') {
        e.preventDefault();
        this.resetGameFocusZone();
        this.openSubmenu();
        return true;
      }
      return false;
    }

    handleFolioKey(e) {
      const k = e.key;
      const grid = this.getFolioGrid();
      let rowIdx = 2;
      let colIdx = 0;
      for (let r = 0; r < grid.length; r++) {
        const c = grid[r].indexOf(this.folioFocusId);
        if (c >= 0) {
          rowIdx = r;
          colIdx = c;
          break;
        }
      }

      if (this.folioFocusId === 'diary-log') {
        const diary = document.getElementById('diary-log');
        const step = Math.max(24, Math.floor((diary ? diary.clientHeight : 120) * 0.28));
        if (k === 'ArrowDown' || k === 's' || k === 'S') {
          e.preventDefault();
          if (diary) {
            const before = diary.scrollTop;
            diary.scrollTop = Math.min(diary.scrollHeight - diary.clientHeight, diary.scrollTop + step);
            if (diary.scrollTop !== before) window.RuinaAudio.playSE(this.getSystemSe('cursor'), 35);
          }
          return true;
        }
        if (k === 'ArrowUp' || k === 'w' || k === 'W') {
          e.preventDefault();
          if (diary && diary.scrollTop > 0) {
            diary.scrollTop = Math.max(0, diary.scrollTop - step);
            window.RuinaAudio.playSE(this.getSystemSe('cursor'), 35);
          } else {
            this.folioFocusId = 'btn-return-title';
            window.RuinaAudio.playSE(this.getSystemSe('cursor'), 45);
            this.refreshGameFocusUI();
          }
          return true;
        }
        if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
          e.preventDefault();
          this.setGameFocusZone('map');
          window.RuinaAudio.playSE(this.getSystemSe('cursor'), 45);
          return true;
        }
        if (k === 'ArrowRight' || k === 'd' || k === 'D' || k === 'Enter' || k === ' ' || k === 'z' || k === 'Z') {
          e.preventDefault();
          return true;
        }
        if (k === 'Escape' || k === 'x' || k === 'X' || k === 'Tab') {
          e.preventDefault();
          this.setGameFocusZone('map');
          window.RuinaAudio.playSE(this.getSystemSe('cancel'), 45);
          return true;
        }
      }

      if (k === 'ArrowUp' || k === 'w' || k === 'W') {
        e.preventDefault();
        if (rowIdx > 0) {
          const nextRow = grid[rowIdx - 1];
          const nextCol = Math.min(nextRow.length - 1, this._folioPrefCol || 0);
          this.folioFocusId = nextRow[nextCol];
          window.RuinaAudio.playSE(this.getSystemSe('cursor'), 50);
          this.refreshGameFocusUI();
        }
        return true;
      }
      if (k === 'ArrowDown' || k === 's' || k === 'S') {
        e.preventDefault();
        if (rowIdx < grid.length - 1) {
          const nextRow = grid[rowIdx + 1];
          const nextCol = Math.min(nextRow.length - 1, this._folioPrefCol || 0);
          this.folioFocusId = nextRow[nextCol];
          window.RuinaAudio.playSE(this.getSystemSe('cursor'), 50);
          this.refreshGameFocusUI();
        }
        return true;
      }
      if (k === 'ArrowRight' || k === 'd' || k === 'D') {
        e.preventDefault();
        const curRow = grid[rowIdx];
        if (colIdx < curRow.length - 1) {
          this._folioPrefCol = colIdx + 1;
          this.folioFocusId = curRow[colIdx + 1];
          window.RuinaAudio.playSE(this.getSystemSe('cursor'), 50);
          this.refreshGameFocusUI();
        }
        return true;
      }
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
        e.preventDefault();
        if (colIdx > 0) {
          this._folioPrefCol = colIdx - 1;
          this.folioFocusId = grid[rowIdx][colIdx - 1];
          window.RuinaAudio.playSE(this.getSystemSe('cursor'), 50);
          this.refreshGameFocusUI();
        } else {
          window.RuinaAudio.playSE(this.getSystemSe('cursor'), 45);
          this.setGameFocusZone('map');
        }
        return true;
      }
      if (k === 'Tab') {
        e.preventDefault();
        window.RuinaAudio.playSE(this.getSystemSe('cursor'), 50);
        this.setGameFocusZone('map');
        return true;
      }
      if (k === 'Escape' || k === 'x' || k === 'X') {
        e.preventDefault();
        window.RuinaAudio.playSE(this.getSystemSe('cancel'), 55);
        this.setGameFocusZone('map');
        return true;
      }
      if (k === 'Enter' || k === ' ' || k === 'z' || k === 'Z') {
        e.preventDefault();
        const el = document.getElementById(this.folioFocusId);
        if (el) {
          el.click();
          if (document.activeElement === el) el.blur();
        }
        return true;
      }
      if (k === 'Shift') {
        e.preventDefault();
        this.resetGameFocusZone();
        this.openSubmenu();
        return true;
      }
      return false;
    }

    syncIndoorHud(nodes) {
      if (!this.inGame || !this.currentMap || this.currentMap.chipsetId !== 6 || this.isCraftMap()) {
        this.hideIndoorHud();
        return;
      }
      const hud = this._el('indoor-hud');
      const badge = this._el('indoor-party-badge');
      const dock = this._el('indoor-action-dock');
      if (!hud || !badge || !dock) return;

      let canFormParty = false;
      const seenEv = new Set();
      const buttons = [];

      for (const { ev, pg, kind } of (nodes || [])) {
        if (kind !== 'tile') continue;
        const idx = pg.characterIndex;
        if (!isIndoorHudTile(6, idx)) continue;
        const info = classifyIndoorHudTile(idx);
        if (!info) continue;
        if (info.kind === 'badge') {
          if (info.key === 'party_ok') canFormParty = true;
        } else if (info.kind === 'button' && !seenEv.has(ev.id)) {
          seenEv.add(ev.id);
          buttons.push({ ev, info });
        }
      }

      if (!canFormParty && buttons.length === 0) {
        this.hideIndoorHud();
        return;
      }

      buttons.sort((a, b) => (a.info.order - b.info.order) || (a.ev.x - b.ev.x));

      const isBusy = !!(
        this.interpreter.running ||
        this.battleEngine.active ||
        this.activeModal ||
        this.dialogueResolver ||
        this.choiceResolver ||
        this.keyWaitResolver
      );

      if (!this._indoorHudVisible) {
        hud.classList.remove('hidden');
        this._indoorHudVisible = true;
      }
      hud.classList.toggle('busy', isBusy);
      if (isBusy && this.gameFocusZone === 'indoor') {
        this.setGameFocusZone('map');
      }

      const sig = `${this.state ? this.state.mapId : 0}|${canFormParty ? 1 : 0}|${buttons.map((b) => `${b.ev.id}:${b.info.key}:${b.info.enabled ? 1 : 0}`).join(',')}`;
      if (sig === this._indoorHudSig) return;
      this._indoorHudSig = sig;

      badge.classList.toggle('hidden', !canFormParty);
      dock.classList.toggle('hidden', buttons.length === 0);

      dock.innerHTML = '';
      buttons.forEach(({ ev, info }, btnIdx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'indoor-hud-btn' + (info.enabled ? '' : ' is-disabled');
        btn.dataset.action = info.key;
        btn.title = info.title;
        if (!info.enabled) btn.setAttribute('aria-disabled', 'true');
        const iconSvg = INDOOR_HUD_ICONS[info.key] || '';
        btn.innerHTML = `<span class="indoor-btn-icon" aria-hidden="true">${iconSvg}</span><span>${info.label}</span>`;
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          btn.blur();
          // 触屏点按后焦点记到该按钮，虚拟键可从此继续操作
          this.gameFocusZone = 'indoor';
          this.indoorFocusIdx = btnIdx;
          this.refreshGameFocusUI();
          this.triggerIndoorHudEvent(ev, info);
        });
        dock.appendChild(btn);
      });
      if (this.gameFocusZone === 'indoor') {
        this.refreshGameFocusUI();
      }
    }

    async triggerIndoorHudEvent(ev, info) {
      if (!this.inGame || this._loadingMap || this.interpreter.running || this.battleEngine.active || this.activeModal || this.dialogueResolver || this.choiceResolver || this.keyWaitResolver) {
        return;
      }
      if (!info.enabled) {
        window.RuinaAudio.playSE(this.getSystemSe('buzzer'), 55);
        this.showToast(`✦ ${info.disabledToast}`);
        return;
      }
      if (!this.currentMap || this.erasedEvents.has(ev.id)) return;
      const pg = this.interpreter.getActivePage(ev);
      if (!pg || !pg.commands || pg.commands.length <= 1) return;

      if (pg.trigger === 1) {
        const originMapId = this.state ? this.state.mapId : 0;
        const originSessionToken = this._sessionToken;
        await this.interpreter.runCommands(pg.commands, { eventId: ev.id });
        if (
          this.inGame &&
          this._sessionToken === originSessionToken &&
          this.state &&
          this.state.mapId === originMapId &&
          !this._loadingMap &&
          !this.interpreter.running &&
          !this.battleEngine.active &&
          !this.erasedEvents.has(ev.id)
        ) {
          const nextPg = this.interpreter.getActivePage(ev);
          if (nextPg && nextPg.trigger === 0 && nextPg.commands && nextPg.commands.length > 1) {
            window.RuinaAudio.playSE(this.getSystemSe('decision'), 70);
            await this.interpreter.runCommands(nextPg.commands, { eventId: ev.id });
          }
        }
        return;
      }

      window.RuinaAudio.playSE(this.getSystemSe('decision'), 70);
      await this.interpreter.runCommands(pg.commands, { eventId: ev.id });
    }

    updateExpGauge(level) {
      const pill = document.getElementById('exp-gauge-pill');
      const dots = document.getElementById('exp-gauge-dots');
      if (!pill || !dots) return;
      if (level === null || level === undefined) {
        pill.classList.add('hidden');
        return;
      }
      pill.classList.remove('hidden');
      let html = '';
      for (let i = 1; i <= 10; i++) {
        html += `<span class="exp-dot ${i <= level ? 'filled' : ''}"></span>`;
      }
      dots.innerHTML = html;
    }

    // ---- PICTURE CG LAYER (with clean HD suppression of legacy pixel UI overlays!) ----
    _buildPictureToneFilter(tone, baseFilter = '') {
      const parts = [];
      if (baseFilter) parts.push(baseFilter);
      if (Array.isArray(tone) && tone.length >= 4) {
        const [r, g, b, sat] = tone;
        const avg = (r + g + b) / 3;
        if (Math.abs(avg - 100) > 6) {
          parts.push(`brightness(${Math.max(0.1, Math.min(2.0, avg / 100)).toFixed(2)})`);
        }
        if (Math.abs(sat - 100) > 10) {
          parts.push(`saturate(${Math.max(0, Math.min(2.0, sat / 100)).toFixed(2)})`);
        }
      }
      return parts.join(' ');
    }

    showPicture(id, name, x, y, mag, transp, useTranspKey = false, tone = null) {
      // Bug 1 fix: suppress original raw-pixel top-right dungeon name banner (already shown in HD Location Crest!)
      if (name && name.startsWith('僟儞僕儑儞柤丒')) {
        return;
      }
      // Bug 1 fix: replace original raw-pixel top-left EXP0..10 gauge with our crisp HD brass EXP gauge!
      const expMatch = name && /^EXP(\d+)$/.exec(name);
      if (expMatch) {
        this.updateExpGauge(parseInt(expMatch[1], 10));
        return;
      }
      // Bug 1 fix: suppress original raw-pixel top-left hover text banners (メッセ・*)
      if (name && name.startsWith('儊僢僙丒')) {
        return;
      }

      const layer = document.getElementById('picture-layer');
      let img = document.getElementById('rm-pic-' + id);
      if (!img) {
        img = document.createElement('img');
        img.id = 'rm-pic-' + id;
        layer.appendChild(img);
      }

      // Special solid black/white overlays in Ruina
      if (name === '堦怓崟' || name === '堦怓敀') {
        img.remove();
        let div = document.getElementById('rm-pic-' + id);
        if (!div) {
          div = document.createElement('div');
          div.id = 'rm-pic-' + id;
          div.style.position = 'absolute';
          div.style.inset = '0';
          div.style.zIndex = String(id);
          div.style.transition = 'opacity 0.35s ease';
          layer.appendChild(div);
        }
        div.style.background = (name === '堦怓崟') ? '#090604' : '#fffaf0';
        div.style.opacity = String(Math.max(0, Math.min(1, (100 - transp) / 100)));
        this.pictures.set(id, { el: div, isOverlay: true });
        return;
      }

      const isHdCg = !!(this.manifest.Picture && this.manifest.Picture[name]);
      const isEndRollSlide = /^ED[AB]\d+$/.test(name || '');
      const isEndingFullscreenCg = isHdCg && /^僄儞僨傿儞僌/.test(name || '');
      const isEndRollTopBand = !!(this._endRollActive && isHdCg && /^愴摤攚宨丒儔僗僶僩/.test(name || ''));
      const isEndRollMontageCg = !!(this._endRollActive && isHdCg && !isEndRollSlide && !isEndingFullscreenCg && !isEndRollTopBand);
      const isPortraitStrip = isHdCg && name.includes('慖戰');
      const isDowsingCutin = isHdCg && /^僟僂僕儞僌\d+$/.test(name || '');
      const isContainCg = isHdCg && (/^偍傑偗\d+$/.test(name || '') || name === '晽宨丒梔惛儊儌' || name === '晽宨丒夦搻擇恖' || (name && name.startsWith('晽宨丒椞庡偺娰')));
      const isHdSpriteOverlay = isHdCg && !isEndRollSlide && !isEndingFullscreenCg && !isEndRollTopBand && !isEndRollMontageCg && !isDowsingCutin && (useTranspKey || /\.(png|webp)$/i.test(this.manifest.Picture[name]));
      img.onload = null;
      img.src = this.resolveAsset('Picture', name);
      img.style.zIndex = String(id);
      // Reset styles & cancel any prior CSS transition so initial opacity/position commits cleanly before MovePicture
      img.style.transition = 'none';
      img.style.width = '';
      img.style.height = '';
      img.style.maxWidth = '';
      img.style.maxHeight = '';
      img.style.objectFit = '';
      img.style.border = '';
      img.style.borderRadius = '';
      img.style.boxShadow = '';
      img.style.filter = '';
      let isFallbackPic = false;

      if (isEndRollSlide) {
        // Authentic full-viewport ending credit slides (EDA01..35 / EDB01..10): 320px-wide slides span 100% width; EDA00 emblem is 80px (25%)
        img.style.left = `${(x / 320) * 100}%`;
        img.style.top = `${(y / 240) * 100}%`;
        const wPct = (name === 'EDA00') ? 25 : 100;
        img.style.width = `${Math.round(wPct * (mag / 100))}%`;
        img.style.height = 'auto';
        img.style.objectFit = 'contain';
        img.style.transform = 'translate(-50%, -50%)';
      } else if (isEndRollTopBand) {
        // Final battle triptych above EDA35 credits bar (original 320x160 at y=80 -> top 66.7% of viewport, zero overlap with EDA35!)
        img.style.left = '0%';
        img.style.top = '0%';
        img.style.width = '100%';
        img.style.height = '66.7%';
        img.style.objectFit = 'cover';
        img.style.transform = 'none';
      } else if (isEndingFullscreenCg || isEndRollMontageCg) {
        // Seamless full-viewport ending CG, flashback montage & Fin presentation (zero border gap over end-roll slides)
        img.style.left = '50%';
        img.style.top = '50%';
        img.style.width = '100%';
        img.style.height = '100%';
        img.style.objectFit = 'cover';
        img.style.transform = 'translate(-50%, -50%)';
      } else if (isPortraitStrip) {
        // Crisp 4-portrait horizontal origin picker strip positioned accurately above dialogue box
        img.classList.add('origin-strip-pic');
        img.dataset.originStripTop = String((y / 240) * 100);
        img.style.left = `${(x / 320) * 100}%`;
        img.style.top = `${(y / 240) * 100}%`;
        img.style.width = '76%';
        img.style.maxHeight = '32%';
        img.style.objectFit = 'contain';
        img.style.borderRadius = '2px';
        img.style.border = '1px solid rgba(216, 179, 106, 0.8)';
        img.style.boxShadow = '0 0 0 3px rgba(26, 19, 14, 0.82), 0 0 0 4px rgba(216, 179, 106, 0.3), 0 12px 34px rgba(6, 4, 2, 0.7)';
        img.style.transform = 'translate(-50%, -50%)';
      } else if (isHdSpriteOverlay) {
        // HD transparent sprite overlay — match authentic RM2000 colossal scale for Final Boss ('ol') & giant bosses!
        img.style.left = `${(x / 320) * 100}%`;
        img.style.top = `${(y / 240) * 100}%`;
        if (name === 'ol') {
          // Original ol.png is 265x160 on 320x240 (82.8% W x 66.7% H), towering from top edge into the bottom black bar (z:41)
          img.style.height = `${Math.round(72 * (mag / 100))}%`;
          img.style.maxWidth = '96%';
          img.style.width = 'auto';
          img.style.objectFit = 'contain';
          img.style.filter = 'drop-shadow(0 0 26px rgba(235, 118, 178, 0.48)) drop-shadow(0 12px 24px rgba(0, 0, 0, 0.72))';
        } else {
          const isSmallFloorSprite = (name === '搢傟僠儏僫');
          const isGiantCutsceneSprite = (name === '嫄捁' || name === '壩偺杺彨' || name === '抧掙愴幵' || name === '杺楾');
          const basePct = isSmallFloorSprite ? 11 : (isGiantCutsceneSprite ? 52 : 34);
          img.style.maxHeight = `${Math.round(basePct * (mag / 100))}%`;
          img.style.width = 'auto';
          img.style.objectFit = 'contain';
          img.style.filter = isSmallFloorSprite
            ? 'drop-shadow(0 4px 10px rgba(0,0,0,0.58))'
            : 'drop-shadow(0 10px 18px rgba(0,0,0,0.65))';
        }
        img.style.transform = 'translate(-50%, -50%)';
      } else if (isDowsingCutin) {
        // Framed storybook mini-cutin for Dowsing (CE 130, original 120x100)
        img.style.left = `${(x / 320) * 100}%`;
        img.style.top = `${(y / 240) * 100}%`;
        img.style.width = `${Math.round(44 * (mag / 100))}%`;
        img.style.maxHeight = '48%';
        img.style.height = 'auto';
        img.style.objectFit = 'contain';
        img.style.borderRadius = '3px';
        img.style.border = '1px solid rgba(216, 179, 106, 0.85)';
        img.style.boxShadow = '0 0 0 3px rgba(26, 19, 14, 0.82), 0 0 0 4px rgba(216, 179, 106, 0.35), 0 12px 32px rgba(6, 4, 2, 0.65)';
        img.style.transform = 'translate(-50%, -50%)';
      } else if (isContainCg) {
        // Uncropped full-frame presentation for vertical/collage bonus art, puzzle diagrams & manor scenes
        img.style.left = '50%';
        img.style.top = (y < 100) ? '38%' : '50%';
        img.style.width = 'auto';
        img.style.height = 'auto';
        img.style.maxWidth = '92%';
        img.style.maxHeight = (y < 100) ? '64%' : '86%';
        img.style.objectFit = 'contain';
        img.style.borderRadius = '2px';
        img.style.border = '1px solid rgba(216, 179, 106, 0.78)';
        img.style.boxShadow = '0 0 0 4px rgba(26, 19, 14, 0.85), 0 0 0 5px rgba(216, 179, 106, 0.32), 0 16px 42px rgba(6, 4, 2, 0.72)';
        img.style.transform = 'translate(-50%, -50%)';
      } else if (isHdCg) {
        // Full storybook CG presentation!
        img.style.left = '50%';
        img.style.top = (y < 100) ? '38%' : '50%';
        img.style.width = '92%';
        img.style.maxHeight = '76%';
        img.style.objectFit = 'cover';
        img.style.borderRadius = '2px';
        img.style.border = '1px solid rgba(216, 179, 106, 0.75)';
        img.style.boxShadow = '0 0 0 4px rgba(26, 19, 14, 0.85), 0 0 0 5px rgba(216, 179, 106, 0.32), 0 16px 42px rgba(6, 4, 2, 0.72)';
        img.style.transform = 'translate(-50%, -50%)';
      } else if (useTranspKey) {
        // Transparent sprite overlay (e.g. Fallen Chuna, cutscene NPCs/monsters) — stage-width percentage scaling!
        isFallbackPic = true;
        img.style.left = `${(x / 320) * 100}%`;
        img.style.top = `${(y / 240) * 100}%`;
        img.style.transform = 'translate(-50%, -50%)';
        img.style.height = 'auto';
        img.style.filter = 'drop-shadow(0 4px 10px rgba(0,0,0,0.55))';
      } else {
        // Scale 320x240 opaque pixel picture proportionally by stage width onto 4:3 HD stage
        isFallbackPic = true;
        img.style.left = `${(x / 320) * 100}%`;
        img.style.top = `${(y / 240) * 100}%`;
        img.style.transform = 'translate(-50%, -50%)';
        img.style.height = 'auto';
        img.style.borderRadius = '2px';
        img.style.boxShadow = '0 0 0 1px rgba(216, 179, 106, 0.4), 0 6px 20px rgba(6, 4, 2, 0.45)';
      }

      if (isFallbackPic) {
        const applyFallbackWidth = () => {
          const curRec = this.pictures.get(id);
          if (curRec && curRec.el !== img) return;
          if (!img.naturalWidth) return;
          const activeMag = (curRec && typeof curRec.mag === 'number') ? curRec.mag : (mag || 100);
          const wPct = (img.naturalWidth / 320) * activeMag;
          img.style.width = `${wPct.toFixed(3)}%`;
        };
        if (img.complete && img.naturalWidth > 0) {
          applyFallbackWidth();
        } else {
          img.onload = applyFallbackWidth;
        }
      }

      const baseFilter = img.style.filter || '';
      img.style.filter = this._buildPictureToneFilter(tone, baseFilter);
      img.style.opacity = String(Math.max(0, Math.min(1, (100 - transp) / 100)));
      if (this.state && this.state.mapId === 17 && name !== '栴報忋' && name !== '栴報壓') {
        layer.style.zIndex = '11';
      }
      this.pictures.set(id, {
        el: img,
        isHdCg: isHdCg && !isHdSpriteOverlay && !isPortraitStrip && !isEndRollSlide,
        isFallbackPic,
        mag: mag || 100,
        baseFilter,
        needsReflow: true
      });
      if (isPortraitStrip) {
        img.addEventListener('load', () => this._scheduleOriginStripLayout());
        this._scheduleOriginStripLayout();
      }
    }

    // 出身选择四头像条：始终整条落在对话卡上方（不同字号/屏幕自动适配，空间不足则等比缩小）
    _layoutOriginStrip() {
      const stage = document.getElementById('viewport-stage');
      if (!stage) return;
      const imgs = document.querySelectorAll('#picture-layer img.origin-strip-pic');
      if (!imgs.length) return;
      const stageRect = stage.getBoundingClientRect();
      if (!stageRect.width || !stageRect.height) return;
      const overlay = document.getElementById('dialogue-overlay');
      const overlayVisible = !!(overlay && !overlay.classList.contains('hidden') && overlay.getBoundingClientRect().height > 0);
      if (!overlayVisible) {
        imgs.forEach((img) => {
          img.style.width = '76%';
          img.style.maxHeight = '32%';
          if (img.dataset.originStripTop) img.style.top = `${img.dataset.originStripTop}%`;
        });
        return;
      }
      const oRect = overlay.getBoundingClientRect();
      const limitBottom = Math.min(stageRect.bottom - 6, oRect.top - 8);
      const topPad = 8;
      const availH = Math.max(0, limitBottom - stageRect.top - topPad);
      imgs.forEach((img) => {
        img.style.width = '76%';
        img.style.maxHeight = '32%';
        const w = img.getBoundingClientRect().width;
        let h = img.getBoundingClientRect().height;
        if (!w || !h) return;
        if (availH > 24 && h > availH) {
          const ratio = availH / h;
          img.style.width = `${(76 * ratio).toFixed(2)}%`;
          h = img.getBoundingClientRect().height;
        }
        const centerY = limitBottom - h / 2;
        const topPct = ((centerY - stageRect.top) / stageRect.height) * 100;
        img.style.top = `${topPct.toFixed(3)}%`;
      });
    }

    _scheduleOriginStripLayout() {
      if (!document.querySelector('#picture-layer img.origin-strip-pic')) return;
      const run = () => this._layoutOriginStrip();
      if (this._originStripRaf) cancelAnimationFrame(this._originStripRaf);
      this._originStripRaf = requestAnimationFrame(() => {
        this._originStripRaf = null;
        run();
      });
      [60, 200, 450].forEach((ms) => setTimeout(run, ms));
    }

    movePicture(id, x, y, mag, transp, durMs, tone = null) {
      const rec = this.pictures.get(id);
      if (!rec || !rec.el) return;
      // Flush initial ShowPicture state before enabling CSS transition so fade-in & scroll animate smoothly
      if (rec.needsReflow) {
        void rec.el.offsetWidth;
        rec.needsReflow = false;
      }
      const d = Math.max(this._endRollActive ? 60 : 120, durMs);
      const timing = this._endRollActive ? 'linear' : 'ease';
      rec.el.style.transition = `opacity ${d}ms ${timing}, left ${d}ms ${timing}, top ${d}ms ${timing}, width ${d}ms ${timing}, filter ${d}ms ${timing}`;
      rec.el.style.opacity = String(Math.max(0, Math.min(1, (100 - transp) / 100)));
      if (!rec.isOverlay && tone) {
        rec.el.style.filter = this._buildPictureToneFilter(tone, rec.baseFilter || '');
      }
      if (!rec.isOverlay && !rec.isHdCg) {
        rec.el.style.left = `${(x / 320) * 100}%`;
        rec.el.style.top = `${(y / 240) * 100}%`;
        if (rec.isFallbackPic && typeof mag === 'number') {
          rec.mag = mag;
          if (rec.el.naturalWidth > 0) {
            rec.el.style.width = `${((rec.el.naturalWidth / 320) * mag).toFixed(3)}%`;
          }
        }
      }
    }

    erasePicture(id) {
      if (id === 25) this.updateExpGauge(null);
      const rec = this.pictures.get(id);
      if (rec && rec.el) rec.el.remove();
      this.pictures.delete(id);
      if (this.pictures.size === 0) {
        const layer = document.getElementById('picture-layer');
        if (layer) layer.style.zIndex = '4';
      }
    }

    setScreenFade(alpha) {
      const fx = document.getElementById('screen-fx-layer');
      if (!fx) return;
      if (alpha > 0.01) {
        fx.style.zIndex = '6';
        fx.style.backgroundColor = `rgba(10, 6, 3, ${alpha})`;
      } else {
        fx.style.zIndex = '3';
        this.applyScreenTone();
      }
    }
    tintScreen(r = 100, g = 100, b = 100, sat = 100) {
      if (this.state) this.state.screenTone = [r, g, b, sat];
      this.applyScreenTone();
    }
    applyScreenTone() {
      const fx = document.getElementById('screen-fx-layer');
      if (!fx) return;
      // Authentic RM2000 layering: TintScreen dims/tints the map & panorama (z:3), NEVER dimming ShowPicture CGs (z:4)!
      fx.style.zIndex = '3';
      const tone = (this.state && Array.isArray(this.state.screenTone)) ? this.state.screenTone : [100, 100, 100, 100];
      const [r, g, b] = tone;
      if (r <= 5 && g <= 5 && b <= 5) {
        fx.style.backgroundColor = 'rgba(8, 6, 4, 0.98)';
        return;
      }
      if (r >= 95 && r <= 105 && g >= 95 && g <= 105 && b >= 95 && b <= 105) {
        fx.style.backgroundColor = 'rgba(0,0,0,0)';
        return;
      }
      if (r > g + 20 && r > b + 20) {
        // Warm / crimson dusk tone (e.g. [110, 50, 50])
        const alpha = Math.max(0.18, Math.min(0.55, (100 - Math.min(g, b)) / 140));
        fx.style.backgroundColor = `rgba(130, 32, 20, ${alpha.toFixed(2)})`;
        return;
      }
      if (b > r + 20 && b > 120) {
        // Cool magic light glow (e.g. [100, 150, 180])
        fx.style.backgroundColor = 'rgba(38, 108, 168, 0.20)';
        return;
      }
      const avg = (r + g + b) / 3;
      if (avg > 125) {
        // Radiant bright white/golden glow (e.g. [200, 200, 200, 200] during Dragon Egg hatching)
        const alpha = Math.max(0.18, Math.min(0.78, (avg - 100) / 130));
        fx.style.backgroundColor = `rgba(255, 250, 236, ${alpha.toFixed(2)})`;
      } else if (avg < 95) {
        // Nighttime / dim dungeon indigo-darkness tint (e.g. [50, 50, 60], [40, 40, 50], [70, 70, 70])
        const alpha = Math.max(0.14, Math.min(0.68, (100 - avg) / 108));
        const cool = b > r;
        fx.style.backgroundColor = cool
          ? `rgba(10, 14, 34, ${alpha.toFixed(2)})`
          : `rgba(12, 10, 18, ${alpha.toFixed(2)})`;
      } else {
        fx.style.backgroundColor = 'rgba(0,0,0,0)';
      }
    }
    flashScreen(r = 255, g = 255, b = 255) {
      const fx = document.getElementById('screen-fx-layer');
      const sessionToken = this._sessionToken;
      fx.style.zIndex = '6';
      fx.style.backgroundColor = `rgba(${Math.min(255, r * 8)}, ${Math.min(255, g * 8)}, ${Math.min(255, b * 8)}, 0.55)`;
      setTimeout(() => {
        if (this._sessionToken !== sessionToken) return;
        this.applyScreenTone();
      }, 220);
    }
    shakeScreen() {
      const st = document.getElementById('viewport-stage');
      st.style.transform = 'translateX(-6px)';
      setTimeout(() => { st.style.transform = 'translateX(6px)'; }, 70);
      setTimeout(() => { st.style.transform = 'translateX(-4px)'; }, 140);
      setTimeout(() => { st.style.transform = 'translateX(0)'; }, 210);
    }

    // ---- TEXT ESCAPE PARSING & STORYBOOK DIALOGUE ----
    formatRmText(raw) {
      if (!raw) return '';
      let txt = raw;
      // Fix occasional Chinese translation typo "\N[27" (missing closing bracket before text)
      txt = txt.replace(/\\[Nn]\[27(?!\])/g, '');
      // Expand \V[n] BEFORE \N[n] across 3 passes so nested \N[\V[2]], \N[\V[5]], \N[\V[81]] ALWAYS resolve!
      for (let pass = 0; pass < 3; pass++) {
        txt = txt.replace(/\\[Vv]\[(\d+)\]/g, (_, n) => String(this.state.variables[parseInt(n, 10)] || 0));
        txt = txt.replace(/\\[Nn]\[(\d+)\]/g, (_, n) => {
          const id = parseInt(n, 10);
          if (id === 0 && this.state.party.length > 0) {
            const lead = this.state.actors[this.state.party[0]];
            return lead ? lead.name : '';
          }
          const a = this.state.actors[id];
          return a ? a.name : '';
        });
      }
      // Strip RM2K timing/speed control codes & clean ExFont $A/$B/$C/$E/$n icon prefixes
      txt = txt.replace(/\\[Ss]\[\d+\]/g, '');
      txt = txt.replace(/\\[.\|><^$!_]/g, '');
      txt = txt.replace(/\\\\/g, '\\');
      txt = this.formatDisplayName(txt);
      txt = txt.replace(/^[\t \u3000]+/gm, '');
      return txt.trim();
    }

    formatRmHtml(raw) {
      const clean = this.formatRmText(raw);
      // Escape HTML first
      let escaped = clean.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      let openSpan = false;
      escaped = escaped.replace(/\\[Cc]\[(\d+)\]/g, (_, n) => {
        const idx = parseInt(n, 10);
        const col = RM2K_COLORS[idx % RM2K_COLORS.length] || RM2K_COLORS[0];
        const prefix = openSpan ? '</span>' : '';
        openSpan = (idx !== 0);
        return idx === 0 ? prefix : `${prefix}<span style="color:${col}">`;
      });
      if (openSpan) escaped += '</span>';
      return { plain: clean.replace(/\\[Cc]\[\d+\]/g, ''), html: escaped };
    }

    renderDialoguePortrait() {
      const wrap = document.getElementById('dialogue-portrait-wrap');
      const canvas = document.getElementById('dialogue-portrait-canvas');
      const fName = this.state.faceName;
      if (!fName) {
        if (canvas) canvas._faceDrawSeq = ++this._faceDrawSeq;
        wrap.classList.add('hidden');
        return;
      }
      wrap.classList.remove('hidden');
      this.drawFaceTile(canvas, fName, this.state.faceIndex || 0);
    }

    _loadCachedFaceImage(url, onReady, onFail) {
      let img = this._lruGet(this.faceImgCache, url);
      if (img && img.complete && img.naturalWidth === 0) {
        this.faceImgCache.delete(url);
        img = null;
      }
      if (img) {
        if (img.complete && img.naturalWidth > 0) {
          onReady(img);
        } else {
          img.addEventListener('load', () => {
            if (img.naturalWidth > 0) {
              onReady(img);
            } else {
              if (this.faceImgCache.get(url) === img) this.faceImgCache.delete(url);
              if (onFail) onFail();
            }
          }, { once: true });
          img.addEventListener('error', () => {
            if (this.faceImgCache.get(url) === img) this.faceImgCache.delete(url);
            if (onFail) onFail();
          }, { once: true });
        }
        return;
      }
      img = new Image();
      img.addEventListener('load', () => {
        if (img.naturalWidth > 0) {
          onReady(img);
        } else {
          if (this.faceImgCache.get(url) === img) this.faceImgCache.delete(url);
          if (onFail) onFail();
        }
      }, { once: true });
      img.addEventListener('error', () => {
        if (this.faceImgCache.get(url) === img) this.faceImgCache.delete(url);
        if (onFail) onFail();
      }, { once: true });
      this._lruSet(this.faceImgCache, url, img, this._faceCacheMax || 80);
      img.src = url;
    }

    drawFaceTile(canvas, faceName, faceIndex) {
      if (!canvas || !faceName) return;
      const drawSeq = ++this._faceDrawSeq;
      canvas._faceDrawSeq = drawSeq;

      if (!canvas.dataset.baseW) {
        canvas.dataset.baseW = String(canvas.width || 64);
        canvas.dataset.baseH = String(canvas.height || 64);
      }
      const baseW = Number(canvas.dataset.baseW) || 64;
      const baseH = Number(canvas.dataset.baseH) || 64;
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : { width: 0, height: 0 };
      const cssW = rect.width > 0 ? rect.width : baseW;
      const cssH = rect.height > 0 ? rect.height : baseH;
      const targetW = Math.max(baseW, Math.min(512, Math.round(cssW * dpr)));
      const targetH = Math.max(baseH, Math.min(512, Math.round(cssH * dpr)));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      const hdKey = `${faceName}#${faceIndex}`;
      const hdUrl = this.manifest.Portraits && this.manifest.Portraits[hdKey];
      const fallbackUrl = this.resolveAsset('FaceSet', faceName);

      // Clear stale speaker portrait when switching to a different uncached portrait
      if (canvas._lastFaceKey && canvas._lastFaceKey !== hdKey) {
        const primaryUrl = hdUrl || fallbackUrl;
        const primaryCached = primaryUrl && this.faceImgCache.get(primaryUrl);
        if (!primaryCached || !primaryCached.complete || primaryCached.naturalWidth <= 0) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
      }

      const drawFromFaceSet = () => {
        if (canvas._faceDrawSeq !== drawSeq) return;
        this._loadCachedFaceImage(fallbackUrl, (img) => {
          if (canvas._faceDrawSeq !== drawSeq) return;
          if (!img || !img.complete || img.naturalWidth <= 0 || img.naturalHeight <= 0) return;
          const cols = 4, rows = 4;
          const tw = img.naturalWidth / cols;
          const th = img.naturalHeight / rows;
          const sx = (faceIndex % cols) * tw;
          const sy = Math.floor(faceIndex / cols) * th;
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, sx, sy, tw, th, 0, 0, canvas.width, canvas.height);
          canvas._lastFaceKey = hdKey;
        });
      };

      // Check for individual Modern HD Light-Novel Portrait first; fall back cleanly to FaceSet if missing/error!
      if (hdUrl) {
        this._loadCachedFaceImage(hdUrl, (img) => {
          if (canvas._faceDrawSeq !== drawSeq) return;
          if (!img || !img.complete || img.naturalWidth <= 0 || img.naturalHeight <= 0) return;
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, img.naturalWidth, img.naturalHeight, 0, 0, canvas.width, canvas.height);
          canvas._lastFaceKey = hdKey;
        }, drawFromFaceSet);
        return;
      }

      drawFromFaceSet();
    }

    // ---- 对话分页 & 颜色 token（每页最多 4 个实际渲染行，接近原版翻转节奏）----
    _buildDialogueTokens(raw) {
      const clean = this.formatRmText(raw);
      const tokens = [];
      let color = null;
      let i = 0;
      while (i < clean.length) {
        const rest = clean.slice(i);
        const m = /^\\[Cc]\[(\d+)\]/.exec(rest);
        if (m) {
          const idx = parseInt(m[1], 10);
          color = idx === 0 ? null : (RM2K_COLORS[idx % RM2K_COLORS.length] || RM2K_COLORS[0]);
          i += m[0].length;
          continue;
        }
        const cp = clean.codePointAt(i);
        const ch = String.fromCodePoint(cp);
        tokens.push({ ch, color });
        i += ch.length;
      }
      return { plain: tokens.map((tk) => tk.ch).join(''), tokens };
    }

    _dialogueTokensHtml(tokens, start, end) {
      const esc = (ch) => ch.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      let html = '';
      let open = false;
      let curCol = null;
      for (let i = start; i < end; i++) {
        const tk = tokens[i];
        if (tk.color !== curCol) {
          if (open) { html += '</span>'; open = false; }
          curCol = tk.color;
          if (curCol) { html += `<span style="color:${curCol}">`; open = true; }
        }
        html += esc(tk.ch);
      }
      if (open) html += '</span>';
      return html;
    }

    _paginateDialogue(textEl, tokens) {
      const total = tokens ? tokens.length : 0;
      if (!textEl || total === 0) return [{ plain: '', html: '' }];
      const cs = window.getComputedStyle(textEl);
      const lineH = parseFloat(cs.lineHeight) || (parseFloat(cs.fontSize) || 12) * 1.4;
      const maxH = lineH * 4 + 2;
      const pages = [];
      let start = 0;
      while (start < total) {
        textEl.innerHTML = this._dialogueTokensHtml(tokens, start, total);
        let best;
        if (textEl.scrollHeight <= maxH) {
          best = total;
        } else {
          let lo = start + 1, hi = total, hiBest = start + 1;
          while (lo <= hi) {
            const mid = (lo + hi) >> 1;
            textEl.innerHTML = this._dialogueTokensHtml(tokens, start, mid);
            if (textEl.scrollHeight <= maxH) { hiBest = mid; lo = mid + 1; }
            else hi = mid - 1;
          }
          best = hiBest;
        }
        let pageEnd = best;
        let nextStart = best;
        if (best < total) {
          for (let k = best - 1; k > start; k--) {
            if (tokens[k].ch === '\n') { pageEnd = k; nextStart = k + 1; break; }
          }
        }
        const pagePlain = tokens.slice(start, pageEnd).map((tk) => tk.ch).join('');
        const pageHtml = this._dialogueTokensHtml(tokens, start, pageEnd);
        pages.push({ plain: pagePlain, html: pageHtml });
        start = nextStart;
      }
      return pages;
    }

    _updateDialogueAdvanceHint() {
      const advEl = document.getElementById('dialogue-advance');
      if (!advEl) return;
      const pages = this._dlgPages;
      if (Array.isArray(pages) && pages.length > 1) {
        advEl.textContent = `${(this._dlgPageIdx || 0) + 1}/${pages.length} 页 · 继续 ▾`;
      } else {
        advEl.textContent = '继续 ▾';
      }
    }

    showMessage(rawText) {
      const { plain, tokens } = this._buildDialogueTokens(rawText);
      const html = this._dialogueTokensHtml(tokens, 0, tokens.length);
      if (!plain) return Promise.resolve();
      if (this.gameFocusZone !== 'map') this.resetGameFocusZone();

      // 见闻摘录：整段对话缓冲，按说话人分行，断点处统一写入（见 flushDiaryBuffer）
      this._pushDiaryBuffer(plain, this._resolveSpeakerName());

      if (this._autoAdvanceTimer) {
        clearTimeout(this._autoAdvanceTimer);
        this._autoAdvanceTimer = null;
      }

      const overlay = document.getElementById('dialogue-overlay');
      const textEl = document.getElementById('dialogue-text');
      const choicesEl = document.getElementById('dialogue-choices');
      const advEl = document.getElementById('dialogue-advance');
      textEl.classList.remove('with-choices');

      // Authentic RM2000 auto-advancing epilogue narration (\^ with \| pauses) during Map 40/41 ending intro
      const isEndingMap = !!(this.state && (this.state.mapId === 40 || this.state.mapId === 41));
      const hasAutoClose = isEndingMap && /\\\^/.test(rawText || '');
      let autoPauseMs = 0;
      let charStepMs = 18;
      let charsPerStep = 2;
      if (hasAutoClose) {
        const pipeCount = ((rawText || '').match(/\\\|/g) || []).length;
        const dotCount = ((rawText || '').match(/\\\./g) || []).length;
        const speedMatch = /\\[Ss]\[(\d+)\]/.exec(rawText || '');
        const rmSpeed = speedMatch ? parseInt(speedMatch[1], 10) : 2;
        charStepMs = rmSpeed >= 5 ? 55 : 38;
        charsPerStep = 1;
        autoPauseMs = Math.max(1200, pipeCount * 900 + dotCount * 250);
      }

      choicesEl.classList.add('hidden');
      choicesEl.innerHTML = '';
      advEl.classList.toggle('hidden', hasAutoClose);
      overlay.classList.remove('hidden');
      this.resetDialogueScroll();
      this.renderDialoguePortrait();
      this._scheduleOriginStripLayout();

      const pages = hasAutoClose
        ? [{ plain, html }]
        : this._paginateDialogue(textEl, tokens);
      this._dlgPages = pages;
      this._dlgPageIdx = 0;
      this._dlgType = { typeMs: window.RuinaCfg ? window.RuinaCfg.typeInterval(charStepMs) : charStepMs, charsPerStep };
      const firstPage = pages[0] || { plain: '', html: '' };
      this.fullMessageHtml = firstPage.html;
      this._updateDialogueAdvanceHint();

      return new Promise((resolve) => {
        this.dialogueResolver = resolve;
        const onTypingDone = () => {
          if (!hasAutoClose || this.dialogueResolver !== resolve) return;
          this._autoAdvanceTimer = setTimeout(() => {
            this._autoAdvanceTimer = null;
            if (this.dialogueResolver !== resolve) return;
            this.dialogueResolver = null;
            this.hideDialogue();
            resolve();
          }, autoPauseMs);
        };
        this.startTypewriter(textEl, firstPage.plain, firstPage.html, this._dlgType.typeMs, charsPerStep, onTypingDone);
      });
    }

    showMessageWithChoices(rawPrompt, choicesInput, cancelType) {
      this.flushDiaryBuffer();
      const { plain, html } = this.formatRmHtml(rawPrompt);
      const choiceList = Array.isArray(choicesInput) ? choicesInput : String(choicesInput || '').split('/');
      const rawChoices = choiceList.map((c) => this.formatRmText(c).replace(/\\[Cc]\[\d+\]/g, ''));

      const overlay = document.getElementById('dialogue-overlay');
      const textEl = document.getElementById('dialogue-text');
      const choicesEl = document.getElementById('dialogue-choices');
      const advEl = document.getElementById('dialogue-advance');
      textEl.classList.add('with-choices');

      if (this.typingTimer) clearInterval(this.typingTimer);
      this.isTyping = false;
      textEl.innerHTML = html || '<span class="ink-note">请选择一项：</span>';
      advEl.classList.add('hidden');
      choicesEl.classList.remove('hidden');
      choicesEl.innerHTML = '';
      this._dlgPages = null;
      this._dlgPageIdx = 0;
      overlay.classList.remove('hidden');
      this.resetDialogueScroll();
      this.renderDialoguePortrait();
      this._scheduleOriginStripLayout();

      this.choiceItems = rawChoices;
      this.choiceSelectedIdx = 0;
      this.choiceCancelType = cancelType;
      this.choiceHasCancelBtn = (cancelType === 5);
      const compactChoices = rawChoices.length >= 2 && rawChoices.length <= 4 &&
        rawChoices.every((label) => Array.from(String(label)).length <= 18);
      this.choiceGridCols = compactChoices ? 2 : 1;
      choicesEl.classList.remove('choice-grid', 'choice-grid-2', 'choice-grid-3', 'choice-grid-4');
      if (compactChoices) {
        choicesEl.classList.add('choice-grid', `choice-grid-${rawChoices.length}`);
      }
      if (this.gameFocusZone !== 'map') this.resetGameFocusZone();

      return new Promise((resolve) => {
        this.choiceResolver = resolve;
        rawChoices.forEach((label, idx) => {
          const btn = document.createElement('button');
          btn.className = 'choice-btn' + (idx === 0 ? ' selected' : '');
          btn.textContent = label;
          btn.onclick = (e) => {
            e.stopPropagation();
            this.confirmChoice(idx);
          };
          choicesEl.appendChild(btn);
        });
        // When RM2K cancelType === 5 (custom cancel branch, e.g. summon menus, shop/setting prompts & Shift submenu),
        // expose a keyboard-navigable & clickable Cancel button alongside Esc/X!
        if (cancelType === 5) {
          const cancelIdx = rawChoices.length;
          const cbtn = document.createElement('button');
          cbtn.className = 'choice-btn choice-cancel-btn';
          cbtn.textContent = '✕ 取消';
          cbtn.onclick = (e) => {
            e.stopPropagation();
            this.cancelChoice();
          };
          choicesEl.appendChild(cbtn);
        }
      });
    }

    resetDialogueScroll() {
      const card = document.querySelector('#dialogue-overlay .dialogue-card');
      const body = document.querySelector('#dialogue-overlay .dialogue-body');
      if (card) card.scrollTop = 0;
      if (body) body.scrollTop = 0;
    }

    updateChoiceSelectionUI() {
      const btns = document.querySelectorAll('#dialogue-choices .choice-btn');
      btns.forEach((b, i) => {
        const sel = i === this.choiceSelectedIdx;
        b.classList.toggle('selected', sel);
        if (sel && b.scrollIntoView) b.scrollIntoView({ block: 'nearest' });
      });
    }

    confirmChoice(idx) {
      if (!this.choiceResolver) return;
      window.RuinaAudio.playSE(this.getSystemSe('decision'), 70);
      const r = this.choiceResolver;
      this.choiceResolver = null;
      this.choiceHasCancelBtn = false;
      this.hideDialogue();
      this.flushDiaryBuffer();
      r(idx);
    }

    cancelChoice() {
      if (!this.choiceResolver || this.choiceCancelType === 0) return;
      window.RuinaAudio.playSE(this.getSystemSe('cancel'), 70);
      const r = this.choiceResolver;
      this.choiceResolver = null;
      this.choiceHasCancelBtn = false;
      this.hideDialogue();
      // RM2K cancelType: 1..4 -> choice index 0..3, 5 -> cancel branch (4)
      r(this.choiceCancelType === 5 ? 4 : this.choiceCancelType - 1);
    }

    startTypewriter(el, plain, html, intervalMs = 18, stepChars = 2, onDone = null) {
      if (this.typingTimer) clearInterval(this.typingTimer);
      this.isTyping = true;
      this._typingOnDone = onDone;
      let i = 0;
      el.textContent = '';
      this.typingTimer = setInterval(() => {
        i += stepChars;
        if (i >= plain.length) {
          clearInterval(this.typingTimer);
          this.typingTimer = null;
          this.isTyping = false;
          el.innerHTML = html;
          const cb = this._typingOnDone;
          this._typingOnDone = null;
          if (cb) cb();
        } else {
          el.textContent = plain.slice(0, i);
        }
      }, intervalMs);
    }

    advanceDialogue() {
      if (!this.dialogueResolver) return;
      if (this.isTyping) {
        clearInterval(this.typingTimer);
        this.typingTimer = null;
        this.isTyping = false;
        document.getElementById('dialogue-text').innerHTML = this.fullMessageHtml;
        const cb = this._typingOnDone;
        this._typingOnDone = null;
        if (cb) cb();
        return;
      }
      if (this._autoAdvanceTimer) {
        clearTimeout(this._autoAdvanceTimer);
        this._autoAdvanceTimer = null;
      }
      if (Array.isArray(this._dlgPages) && this._dlgPageIdx < this._dlgPages.length - 1) {
        this._dlgPageIdx += 1;
        const pg = this._dlgPages[this._dlgPageIdx];
        this.fullMessageHtml = pg.html;
        this._updateDialogueAdvanceHint();
        window.RuinaAudio.playSE(this.getSystemSe('cursor'), 45);
        const textEl = document.getElementById('dialogue-text');
        const tm = this._dlgType || { typeMs: 18, charsPerStep: 2 };
        if (textEl) this.startTypewriter(textEl, pg.plain, pg.html, tm.typeMs, tm.charsPerStep, null);
        return;
      }
      window.RuinaAudio.playSE(this.getSystemSe('cursor'), 45);
      const r = this.dialogueResolver;
      this.dialogueResolver = null;
      this.hideDialogue();
      r();
    }

    hideDialogue() {
      if (this.typingTimer) {
        clearInterval(this.typingTimer);
        this.typingTimer = null;
      }
      this.isTyping = false;
      if (this._autoAdvanceTimer) {
        clearTimeout(this._autoAdvanceTimer);
        this._autoAdvanceTimer = null;
      }
      this._typingOnDone = null;
      const portraitCanvas = document.getElementById('dialogue-portrait-canvas');
      if (portraitCanvas) portraitCanvas._faceDrawSeq = ++this._faceDrawSeq;
      document.getElementById('dialogue-overlay').classList.add('hidden');
      this._dlgPages = null;
      this._dlgPageIdx = 0;
      this._scheduleOriginStripLayout();
    }

    // ---- HERO NAME MODAL ----
    promptHeroName(actorId) {
      const a = this.state.actors[actorId];
      const modal = document.getElementById('name-modal');
      const input = document.getElementById('hero-name-input');
      const btnConfirm = document.getElementById('btn-name-confirm');
      const titleEl = modal.querySelector('.modal-title');
      const descEl = modal.querySelector('.modal-desc');
      const defaultName = a ? a.name : '主角';
      if (titleEl && descEl) {
        if (actorId === 12) {
          titleEl.textContent = '予无名之物以人之名';
          descEl.textContent = `请为破壳而出的孩子写下名字（默认原名：${defaultName}）：`;
        } else if (actorId > 4) {
          titleEl.textContent = '为新同伴命名';
          descEl.textContent = `请写下名字（默认原名：${defaultName}）：`;
        } else {
          titleEl.textContent = '在冒险者名册上落款';
          descEl.textContent = '请为主人公写下名字（保留默认原名或输入新名）：';
        }
      }
      input.value = defaultName;
      modal.classList.remove('hidden');
      setTimeout(() => { if (!modal.classList.contains('hidden')) { input.focus(); input.select(); } }, 50);
      return new Promise((resolve) => {
        let settled = false;
        const cleanup = () => {
          if (btnConfirm) btnConfirm.onclick = null;
          input.onkeydown = null;
          window.removeEventListener('keydown', onNameKeyDown, true);
          modal.classList.add('hidden');
          if (this._heroNameCleanup === abortDone) this._heroNameCleanup = null;
        };
        const abortDone = () => {
          if (settled) return;
          settled = true;
          cleanup();
          resolve();
        };
        const done = () => {
          if (settled) return;
          settled = true;
          const val = input.value.trim();
          if (a && val) a.name = val;
          cleanup();
          window.RuinaAudio.playSE(this.getSystemSe('decision'), 70);
          this.renderPartySidebar();
          resolve();
        };
        const onNameKeyDown = (e) => {
          if (settled) return;
          // 中文输入法组合中的回车属于候选确认，不能当成落款提交
          if (e.isComposing || e.keyCode === 229) return;
          if (e.key === 'Enter') {
            e.preventDefault();
            e.stopPropagation();
            done();
            return;
          }
          if (e.key === 'Escape' || e.key === 'x' || e.key === 'X') {
            e.preventDefault();
            e.stopPropagation();
            abortDone();
            return;
          }
        };
        this._heroNameCleanup = abortDone;
        if (btnConfirm) btnConfirm.onclick = done;
        input.onkeydown = (e) => { if (e.key === 'Enter') done(); };
        window.addEventListener('keydown', onNameKeyDown, true);
      });
    }

    // ---- NUMBER INPUT MODAL (RM2K 10150) ----
    promptNumberInput(digits = 2, initialValue = 0) {
      const d = Math.max(1, Math.min(6, digits || 2));
      const maxVal = Math.pow(10, d) - 1;
      const modal = document.getElementById('number-modal');
      const input = document.getElementById('number-input-field');
      const descEl = document.getElementById('number-modal-desc');
      const btnConfirm = document.getElementById('btn-number-confirm');
      const btnCancel = document.getElementById('btn-number-cancel');
      if (!modal || !input) {
        return Promise.resolve(0);
      }

      const initNum = Math.max(0, Math.min(maxVal, Math.trunc(Number(initialValue) || 0)));
      if (descEl) descEl.textContent = `请输入 ${d} 位以内数字（0 ～ ${maxVal}）：`;
      input.maxLength = d;
      input.value = String(initNum);
      modal.classList.remove('hidden');
      setTimeout(() => { if (!modal.classList.contains('hidden')) { input.focus(); input.select(); } }, 40);

      return new Promise((resolve) => {
        let settled = false;
        const sanitize = () => {
          const cleaned = (input.value || '').replace(/\D/g, '').slice(0, d);
          if (input.value !== cleaned) input.value = cleaned;
        };
        const cleanup = () => {
          window.removeEventListener('keydown', onKeyDown, true);
          input.oninput = null;
          if (btnConfirm) btnConfirm.onclick = null;
          if (btnCancel) btnCancel.onclick = null;
          modal.classList.add('hidden');
          if (this._numberInputCleanup === abortFinish) this._numberInputCleanup = null;
        };
        const abortFinish = () => {
          if (settled) return;
          settled = true;
          cleanup();
          resolve(null);
        };
        const finish = (val, isCancel = false) => {
          if (settled) return;
          settled = true;
          cleanup();
          window.RuinaAudio.playSE(this.getSystemSe(isCancel ? 'cancel' : 'decision'), 68);
          resolve(val);
        };
        const confirm = () => {
          sanitize();
          const parsed = parseInt(input.value, 10);
          const clamped = Number.isFinite(parsed) ? Math.max(0, Math.min(maxVal, parsed)) : 0;
          finish(clamped, false);
        };
        const cancel = () => {
          finish(0, true);
        };
        const onKeyDown = (e) => {
          if (settled) return;
          if (e.key === 'Enter') {
            e.preventDefault();
            e.stopPropagation();
            confirm();
            return;
          }
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            cancel();
            return;
          }
          if (document.activeElement !== input) {
            if (/^[0-9]$/.test(e.key)) {
              e.preventDefault();
              e.stopPropagation();
              input.focus();
              if ((input.value || '').length < d) {
                input.value = ((input.value === '0') ? e.key : (input.value + e.key)).slice(0, d);
              }
              return;
            }
            if (e.key === 'Backspace') {
              e.preventDefault();
              e.stopPropagation();
              input.focus();
              input.value = (input.value || '').slice(0, -1);
              return;
            }
            if (e.key !== 'Tab') {
              e.stopPropagation();
            }
          } else {
            const allowed = ['Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'Tab'];
            if (!allowed.includes(e.key) && !/^[0-9]$/.test(e.key) && !(e.ctrlKey || e.metaKey)) {
              e.preventDefault();
            }
          }
        };

        this._numberInputCleanup = abortFinish;
        input.oninput = sanitize;
        if (btnConfirm) btnConfirm.onclick = confirm;
        if (btnCancel) btnCancel.onclick = cancel;
        window.addEventListener('keydown', onKeyDown, true);
      });
    }

    // ---- SIDEBAR & DIARY ----
    renderPartySidebar() {
      document.getElementById('hud-gold').textContent = String(this.state.gold || 0);
      const spEl = document.getElementById('hud-sp');
      if (spEl) spEl.textContent = String(this.state.variables[26] || 0);
      const roster = document.getElementById('party-roster');
      const actors = this.getPartyActors();
      roster.classList.remove('party-count-3', 'party-count-4');
      if (actors.length === 0) {
        roster.innerHTML = '<div class="empty-party-hint">正在旅途启程中…</div>';
        return;
      }
      if (actors.length === 3 || actors.length === 4) {
        roster.classList.add('party-count-' + actors.length);
      }
      roster.innerHTML = '';
      actors.forEach((a) => {
        const st = this.getActorStats(a.id);
        const hpPct = Math.max(0, Math.min(100, Math.round((a.hp / Math.max(1, st.maxHp)) * 100)));
        const mpPct = Math.max(0, Math.min(100, Math.round((a.mp / Math.max(1, st.maxMp)) * 100)));
        const card = document.createElement('div');
        card.className = 'party-card';
        const cv = document.createElement('canvas');
        cv.className = 'party-card-face';
        cv.width = 64; cv.height = 64;
        if (a.faceName) this.drawFaceTile(cv, a.faceName, a.faceIndex || 0);
        const info = document.createElement('div');
        info.className = 'party-card-info';
        info.innerHTML = `
          <div class="party-card-top"><span>${a.name}</span><span class="party-card-title">${a.title || ''}</span><small>Lv.${a.level}</small></div>
          <div class="stat-bar-row"><span>HP</span><div class="stat-bar"><div class="stat-bar-fill hp ${hpPct < 30 ? 'low' : ''}" style="width:${hpPct}%"></div></div><span>${a.hp}/${st.maxHp}</span></div>
          <div class="stat-bar-row"><span>MP</span><div class="stat-bar"><div class="stat-bar-fill mp" style="width:${mpPct}%"></div></div><span>${a.mp}/${st.maxMp}</span></div>
        `;
        card.appendChild(cv);
        card.appendChild(info);
        roster.appendChild(card);
      });
    }

    renderDiary() {
      const el = document.getElementById('diary-log');
      if (!el) return;
      const list = (this.state && Array.isArray(this.state.diary)) ? this.state.diary : [];
      const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const lineClass = (ln) => ln.startsWith('▸ ') ? ' diary-speech'
        : (ln.startsWith('※') ? ' diary-sys' : ' diary-narr');
      el.innerHTML = list.map((t) => {
        const lines = String(t).split('\n');
        if (lines.length <= 1) {
          const ln = String(t);
          if (ln.startsWith('▸ ') || ln.startsWith('· ') || ln.startsWith('※')) {
            return `<div class="diary-entry"><div class="diary-line${lineClass(ln)}">${esc(ln)}</div></div>`;
          }
          return `<div class="diary-entry"><div class="diary-line diary-narr">· ${esc(t)}</div></div>`;
        }
        return `<div class="diary-entry">` + lines.map((ln) => {
          return `<div class="diary-line${lineClass(ln)}">${esc(ln)}</div>`;
        }).join('') + `</div>`;
      }).join('');
    }

    addDiary(entry) {
      if (!entry) return;
      if (!Array.isArray(this.state.diary)) this.state.diary = [];
      if (this.state.diary[0] === entry) return;
      this.state.diary.unshift(entry);
      if (this.state.diary.length > 24) this.state.diary.pop();
      this.renderDiary();
    }

    // ---- 见闻摘录：整段对话缓冲（按说话人分行） ----
    // 游戏文本常把一句话拆成多条连续消息（每条一次 showMessage）；
    // 这里先累积，并记录每条消息的说话人（取自 10130 换脸的头像），
    // 换人时另起一行；遇到断点（选项 / 事件结束 / 切图 / 打开弹窗 / 缓冲上限）再整段写入摘录。
    _resolveSpeakerName() {
      const fName = this.state && this.state.faceName;
      if (!fName) return null;
      const fIdx = (this.state && this.state.faceIndex) || 0;
      const pool = [];
      for (const id of (this.state.party || [])) {
        const a = this.state.actors && this.state.actors[id];
        if (a) pool.push(a);
      }
      for (const a of Object.values((this.state && this.state.actors) || {})) pool.push(a);
      for (const a of pool) {
        if (a && a.faceName === fName && (a.faceIndex || 0) === fIdx && a.name) return a.name;
      }
      return null;
    }

    _pushDiaryBuffer(plain, speaker) {
      if (!plain) return;
      let text = String(plain).replace(/\s*\n+\s*/g, '').trim();
      if (!text) return;
      // 系统提示（※ 开头）不进摘录，但它是一个段落边界：先落笔再跳过
      if (text.startsWith('※')) {
        this.flushDiaryBuffer();
        return;
      }
      const sp = speaker || null;
      // 入队提示（「xxx 加入了队伍。」等）是系统播报，不当角色台词，整句归旁白
      const isJoinLine = /加入了队伍|加入队伍了/.test(text);
      if (isJoinLine) {
        text = text.replace(/^[「『]/, '').replace(/[」』]$/, '');
      }
      // 正文开头的说话人名字（「帕里斯「喂……」」「卡穆罗「……」」）：无论有没有 speaker，都把它当成人名并剥掉
      let lineSpeaker = isJoinLine ? null : sp;
      if (!isJoinLine) {
        const m = /^([^「『：:，,]{1,8})[「『]/.exec(text);
        if (m && !/[。！？、\s]/.test(m[1])) {
          lineSpeaker = m[1].trim();
          text = text.slice(m[1].length).replace(/^[：:，,\s]+/, '');
        }
      }
      if (!isJoinLine && sp && text.startsWith(sp)) {
        text = text.slice(sp.length).replace(/^[：:，,\s]+/, '');
      }
      if (!text) return;
      const last = this._diaryBuf.length ? this._diaryBuf[this._diaryBuf.length - 1] : null;
      // 旁白（无说话人）连续多句合并成一段；角色台词每句独立一行
      if (last && last.speaker === lineSpeaker && lineSpeaker === null) {
        if (last.text !== text) {
          last.text += text;
          this._diaryBufChars += text.length;
        }
      } else {
        this._diaryBuf.push({ speaker: lineSpeaker, text });
        this._diaryBufChars += text.length;
      }
      // 超长保护：避免跨场景无限累积，也避免单条摘录过长
      if (this._diaryBufChars >= 360 || this._diaryBuf.length >= 12) {
        this.flushDiaryBuffer();
      }
    }

    flushDiaryBuffer() {
      if (!this._diaryBuf || this._diaryBuf.length === 0) return;
      const lines = [];
      for (const seg of this._diaryBuf) {
        if (!seg || !seg.text) continue;
        if (seg.speaker) {
          let t = seg.text;
          if (!/^[「『]/.test(t)) t = '「' + t.replace(/^[「『]+/, '').replace(/」+$/, '') + '」';
          lines.push(`▸ ${seg.speaker}${t}`);
        } else {
          lines.push(`· ${seg.text}`);
        }
      }
      this._diaryBuf = [];
      this._diaryBufChars = 0;
      this._diaryLastSpeaker = null;
      const entry = lines.join('\n');
      if (!entry || entry.length <= 6) return;
      this.addDiary(entry);
    }

    // ---- MODAL KEYBOARD NAVIGATION HELPERS ----
    getMenuRowTargets() {
      const body = document.getElementById('menu-tab-body');
      if (!body) return [];
      return Array.from(body.querySelectorAll('button.bag-cat-btn:not(:disabled), button.skill-actor-btn:not(:disabled), button.equip-actor-btn:not(:disabled)'));
    }

    getMenuCardTargets() {
      const body = document.getElementById('menu-tab-body');
      if (!body) return [];
      const targets = [];
      const nodes = body.querySelectorAll('button.equip-unequip-btn:not(:disabled), .status-card, .item-card');
      nodes.forEach((node) => {
        if (node.matches('.item-card')) {
          const innerBtns = Array.from(node.querySelectorAll('button.chip-btn:not(:disabled), button.skill-target-btn:not(:disabled)'));
          if (innerBtns.length > 0) targets.push(...innerBtns);
          else targets.push(node);
        } else {
          targets.push(node);
        }
      });
      return targets;
    }

    getMenuFocusTargets() {
      const rows = this.getMenuRowTargets();
      const cards = this.getMenuCardTargets();
      if (this.menuBodyPart === 'cards' && cards.length > 0) return cards;
      if (rows.length > 0) { this.menuBodyPart = 'rows'; return rows; }
      if (cards.length > 0) { this.menuBodyPart = 'cards'; return cards; }
      return [];
    }

    getModalFocusTargets() {
      if (this.activeModal === 'menu') {
        return this.getMenuFocusTargets();
      }
      if (this.activeModal === 'save') {
        const all = Array.from(document.querySelectorAll('#save-slots .save-slot'));
        const db = document.getElementById('btn-save-delete');
        const hasDel = !!(db && !db.classList.contains('hidden'));
        const slots = this.saveModalDeleteMode ? all.filter((s) => !s.classList.contains('slot-empty')) : all;
        if (hasDel) return [db, ...slots];
        return slots;
      }
      if (this.activeModal === 'shop') {
        return Array.from(document.querySelectorAll('#shop-body button.chip-btn'));
      }
      if (this.activeModal === 'music') {
        return Array.from(document.querySelectorAll('#music-list .music-row'));
      }
      if (this.activeModal === 'backup') {
        return Array.from(document.querySelectorAll('#backup-modal button.chip-btn:not(:disabled), #backup-modal .parchment-btn:not(:disabled)'));
      }
      if (this.activeModal === 'game-settings') {
        if (this._gsSubView) {
          return Array.from(document.querySelectorAll('#gs-sub .gs-subpage:not(.hidden) .settings-subrow:not(.hidden)'));
        }
        return Array.from(document.querySelectorAll('#gs-main .settings-entry'));
      }
      if (this.activeModal === 'about-info') {
        const arr = [];
        const updateLog = document.getElementById('btn-open-update-log');
        const check = document.getElementById('btn-check-update');
        const logs = document.getElementById('btn-open-logs');
        const repo = document.getElementById('btn-open-repo');
        const close = document.getElementById('btn-close-about-info');
        if (updateLog) arr.push(updateLog);
        if (check) arr.push(check);
        if (logs) arr.push(logs);
        if (repo) arr.push(repo);
        if (close) arr.push(close);
        return arr;
      }
      if (this.activeModal === 'log') {
        return Array.from(document.querySelectorAll('#log-modal button'));
      }
      if (this.activeModal === 'dev') {
        return Array.from(document.querySelectorAll('#dev-modal button'));
      }
      return [];
    }

    isMenuRowButton(el) {
      return !!(el && el.classList && (el.classList.contains('bag-cat-btn') || el.classList.contains('equip-actor-btn') || el.classList.contains('skill-actor-btn')));
    }

    // ---- 虚拟键焦点模式：触屏不显示焦点环，只有按虚拟键才出现 ----
    isKbnavActive() {
      return document.body.classList.contains('kbnav');
    }

    setKbnavMode(on) {
      if (on) {
        if (!document.body.classList.contains('kbnav')) {
          document.body.classList.add('kbnav');
          this.refreshActiveFocusRing();
        }
      } else if (document.body.classList.contains('kbnav')) {
        document.body.classList.remove('kbnav');
      }
    }

    refreshActiveFocusRing() {
      if (!this.isKbnavActive()) return;
      const gsResetAllOv = document.getElementById('gs-reset-all-confirm');
      if (gsResetAllOv && !gsResetAllOv.classList.contains('hidden')) {
        this._renderGsResetAllFocus();
        return;
      }
      const gsResetOv = document.getElementById('gs-reset-confirm');
      if (gsResetOv && !gsResetOv.classList.contains('hidden')) {
        this._renderGsResetFocus();
        return;
      }
      const deleteDialog = document.getElementById('save-delete-confirm');
      if (deleteDialog && !deleteDialog.classList.contains('hidden')) {
        this._renderSaveDeleteFocus();
        return;
      }
      const returnDialog = document.getElementById('return-title-confirm-overlay');
      if (returnDialog && !returnDialog.classList.contains('hidden')) {
        this._renderReturnTitleFocus();
        return;
      }
      const exitDialog = document.getElementById('exit-confirm-overlay');
      if (exitDialog && !exitDialog.classList.contains('hidden')) {
        this._renderExitConfirmFocus();
        return;
      }
      if (this.activeModal) { this.refreshModalFocus(); return; }
      if (this.battleEngine && this.battleEngine.active) return;
      if (!this.inGame) { this.refreshTitleMenuFocus(); return; }
      if (this.isCraftMap && this.isCraftMap()) { this.refreshCraftFocus(); return; }
      this.refreshGameFocusUI();
    }

    refreshModalFocus() {
      document.querySelectorAll('.kb-focus').forEach((el) => el.classList.remove('kb-focus'));
      const dock = document.getElementById('indoor-action-dock');
      if (dock) dock.classList.remove('kb-active');
      const sidebar = document.querySelector('.folio-sidebar');
      if (sidebar) sidebar.classList.remove('kb-active');
      const hasTabs = (this.activeModal === 'menu' || this.activeModal === 'shop');
      if (hasTabs && this.modalFocusZone === 'tabs') {
        const tabSel = this.activeModal === 'menu' ? '#menu-tabs .tab-btn.active' : '#shop-tabs .tab-btn.active';
        const activeTab = document.querySelector(tabSel);
        if (activeTab) {
          activeTab.classList.add('kb-focus');
          return;
        }
      }
      const targets = this.getModalFocusTargets();
      if (targets.length === 0) {
        if (hasTabs) {
          this.modalFocusZone = 'tabs';
          const tabSel = this.activeModal === 'menu' ? '#menu-tabs .tab-btn.active' : '#shop-tabs .tab-btn.active';
          const activeTab = document.querySelector(tabSel);
          if (activeTab) activeTab.classList.add('kb-focus');
        }
        return;
      }
      this.modalFocusZone = 'body';
      this.modalFocusIdx = Math.max(0, Math.min(targets.length - 1, this.modalFocusIdx));
      const el = targets[this.modalFocusIdx];
      el.classList.add('kb-focus');
      if (this.activeModal === 'game-settings' && this._gsValueEditKey) {
        const curFocusEl = targets[this.modalFocusIdx];
        const curKey = curFocusEl && curFocusEl.getAttribute ? curFocusEl.getAttribute('data-key') : null;
        if (curKey !== this._gsValueEditKey) this._gsSetValueEdit(null);
      }
      const scrollEl = el.closest('.item-card, .status-card') || el;
      scrollEl.scrollIntoView({ block: 'nearest' });
      if (this.activeModal === 'game-settings' && this._gsSubView === 'display' && this.modalFocusIdx === 0) {
        const gsSub = document.getElementById('gs-sub');
        if (gsSub) gsSub.scrollTop = 0;
      }
    }

    focusModalElement(el) {
      if (!el) return false;
      const targets = this.getModalFocusTargets();
      const idx = targets.indexOf(el);
      if (idx < 0) return false;
      this.modalFocusIdx = idx;
      this.refreshModalFocus();
      return true;
    }

    findSpatialNext(targets, currentIdx, dir) {
      if (targets.length <= 1) return dir === 'up' ? -1 : currentIdx;
      const cur = targets[currentIdx];
      const cr = cur.getBoundingClientRect();
      const curCard = cur.closest('.item-card, .status-card');
      const curBox = curCard ? curCard.getBoundingClientRect() : cr;
      const cx = cr.left + cr.width / 2;
      const cy = cr.top + cr.height / 2;
      const cBoxY = curBox.top + curBox.height / 2;

      if (dir === 'left' || dir === 'right') {
        let bestIdx = -1;
        let bestScore = Infinity;
        for (let i = 0; i < targets.length; i++) {
          if (i === currentIdx) continue;
          const cand = targets[i];
          const r = cand.getBoundingClientRect();
          const candCard = cand.closest('.item-card, .status-card');
          const sameCard = !!(curCard && curCard === candCard);
          const candBox = (!sameCard && candCard) ? candCard.getBoundingClientRect() : r;
          const refBox = sameCard ? cr : curBox;
          const refY = sameCard ? cy : cBoxY;
          const tx = r.left + r.width / 2;
          const ty = sameCard ? (r.top + r.height / 2) : (candBox.top + candBox.height / 2);
          const dx = tx - cx;
          const dy = ty - refY;
          if (Math.abs(dy) > Math.max(refBox.height, candBox.height) * 0.75 + 14) continue;
          if (dir === 'left' && dx >= -4) continue;
          if (dir === 'right' && dx <= 4) continue;
          const score = Math.abs(dx) + Math.abs(dy) * 3;
          if (score < bestScore) { bestScore = score; bestIdx = i; }
        }
        if (bestIdx >= 0) return bestIdx;
        // 同一行没有左右邻居时停在原地，不再上下绕到别的行
        return currentIdx;
      }

      // Vertical 2D movement ('up' or 'down')
      let bestIdx = -1;
      let bestScore = Infinity;
      for (let i = 0; i < targets.length; i++) {
        if (i === currentIdx) continue;
        const cand = targets[i];
        const r = cand.getBoundingClientRect();
        const candCard = cand.closest('.item-card, .status-card');
        const sameCard = !!(curCard && curCard === candCard);
        const tx = r.left + r.width / 2;
        const dx = tx - cx;
        let dy;
        if (sameCard) {
          const ty = r.top + r.height / 2;
          dy = ty - cy;
          if (dir === 'down' && dy <= 10) continue;
          if (dir === 'up' && dy >= -10) continue;
        } else {
          const candBox = candCard ? candCard.getBoundingClientRect() : r;
          if (dir === 'down' && candBox.top < curBox.bottom - 6) continue;
          if (dir === 'up' && candBox.bottom > curBox.top + 6) continue;
          dy = (candBox.top + candBox.height / 2) - cBoxY;
        }
        // Prefer closest row first, then closest horizontal alignment
        const score = Math.abs(dy) * 2.2 + Math.abs(dx);
        if (score < bestScore) { bestScore = score; bestIdx = i; }
      }
      if (bestIdx >= 0) return bestIdx;
      return dir === 'up' ? -1 : currentIdx;
    }

    handleModalKey(e) {
      if (!this.activeModal) return false;
      const k = e.key;
      const gsResetAllOv = document.getElementById('gs-reset-all-confirm');
      if (gsResetAllOv && !gsResetAllOv.classList.contains('hidden')) {
        e.preventDefault();
        if (k === 'Escape' || k === 'x' || k === 'X') {
          this._gsHideResetAllConfirm(true);
          return true;
        }
        if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown' ||
            k === 'a' || k === 'd' || k === 'w' || k === 's' || k === 'A' || k === 'D' || k === 'W' || k === 'S' || k === 'Tab') {
          this._gsResetAllSel = this._gsResetAllSel === 1 ? 0 : 1;
          this._renderGsResetAllFocus();
          this._gsPlaySe('cursor', 40);
          return true;
        }
        if (k === 'Enter' || k === ' ' || k === 'z' || k === 'Z') {
          if (this._gsResetAllSel === 1) this._gsConfirmResetAll();
          else this._gsHideResetAllConfirm(true);
          return true;
        }
        return true;
      }
      const gsResetOv = document.getElementById('gs-reset-confirm');
      if (gsResetOv && !gsResetOv.classList.contains('hidden')) {
        e.preventDefault();
        if (k === 'Escape' || k === 'x' || k === 'X') {
          this._gsHideResetConfirm(true);
          return true;
        }
        if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown' ||
            k === 'a' || k === 'd' || k === 'w' || k === 's' || k === 'A' || k === 'D' || k === 'W' || k === 'S' || k === 'Tab') {
          this._gsResetSel = this._gsResetSel === 1 ? 0 : 1;
          this._renderGsResetFocus();
          this._gsPlaySe('cursor', 40);
          return true;
        }
        if (k === 'Enter' || k === ' ' || k === 'z' || k === 'Z') {
          if (this._gsResetSel === 1) this._gsConfirmResetLayout();
          else this._gsHideResetConfirm(true);
          return true;
        }
        return true;
      }
      if (k === 'Escape' || k === 'x' || k === 'X') {
        e.preventDefault();
        if (this.activeModal === 'game-settings' && this._gsValueEditKey) {
          this._gsSetValueEdit(null);
          return true;
        }
        if (this.activeModal === 'game-settings' && this._gsSubView) {
          this._gsShowMain(document.getElementById('game-settings-modal'));
          return true;
        }
        // 存档弹窗删除模式：返回键先退出删除模式，不关弹窗
        if (this.activeModal === 'save' && this.saveModalDeleteMode && this.saveModalSetDeleteMode) {
          this.saveModalExitDeleteMode();
          return true;
        }
        window.RuinaAudio.playSE(this.getSystemSe('cancel'), 60);
        if (this.activeModalCloseFn) this.activeModalCloseFn(false);
        return true;
      }

      const switchMenuTab = (delta, keepTabFocus = false) => {
        if (this.activeModal === 'menu') {
          const tabs = ['status', 'items', 'equip', 'skills'];
          const idx = (tabs.indexOf(this.menuTab) + delta + tabs.length) % tabs.length;
          window.RuinaAudio.playSE(this.getSystemSe('cursor'), 50);
          this.modalFocusZone = keepTabFocus ? 'tabs' : 'body';
          this.menuBodyPart = 'rows';
          this.modalFocusIdx = 0;
          this.renderMenuTab(tabs[idx]);
          return true;
        }
        if (this.activeModal === 'shop') {
          if (this.shopType === 1 || this.shopType === 2) return true;
          this.shopTab = (this.shopTab === 'buy') ? 'sell' : 'buy';
          window.RuinaAudio.playSE(this.getSystemSe('cursor'), 50);
          this.modalFocusZone = keepTabFocus ? 'tabs' : 'body';
          if (this.shopRenderFn) this.shopRenderFn();
          return true;
        }
        return false;
      };

      // Quick tab switch anytime with Q / E or Tab
      if (this.activeModal === 'menu' || this.activeModal === 'shop') {
        if (k === 'q' || k === 'Q' || (k === 'Tab' && e.shiftKey)) {
          e.preventDefault();
          return switchMenuTab(-1, this.modalFocusZone === 'tabs');
        }
        if (k === 'e' || k === 'E' || k === 'Tab') {
          e.preventDefault();
          return switchMenuTab(1, this.modalFocusZone === 'tabs');
        }
      }

      // If focus is currently on the top tab bar of Menu / Shop
      if ((this.activeModal === 'menu' || this.activeModal === 'shop') && this.modalFocusZone === 'tabs') {
        if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
          e.preventDefault();
          return switchMenuTab(-1, true);
        }
        if (k === 'ArrowRight' || k === 'd' || k === 'D') {
          e.preventDefault();
          return switchMenuTab(1, true);
        }
        if (k === 'ArrowDown' || k === 's' || k === 'S' || k === 'Enter' || k === ' ' || k === 'z' || k === 'Z') {
          e.preventDefault();
          if (this.activeModal === 'menu') {
            const rows = this.getMenuRowTargets();
            const cards = this.getMenuCardTargets();
            if (rows.length > 0) {
              this.modalFocusZone = 'body';
              this.menuBodyPart = 'rows';
              const activeRowIdx = rows.findIndex((el) => el.classList && el.classList.contains('active'));
              this.modalFocusIdx = activeRowIdx >= 0 ? activeRowIdx : 0;
            } else if (cards.length > 0) {
              this.modalFocusZone = 'body';
              this.menuBodyPart = 'cards';
              this.modalFocusIdx = 0;
            } else {
              return true;
            }
            window.RuinaAudio.playSE(this.getSystemSe('cursor'), 50);
            this.refreshModalFocus();
            return true;
          }
          const targets = this.getModalFocusTargets();
          if (targets.length > 0) {
            this.modalFocusZone = 'body';
            this.modalFocusIdx = 0;
            window.RuinaAudio.playSE(this.getSystemSe('cursor'), 50);
            this.refreshModalFocus();
          }
          return true;
        }
        return true;
      }

      // 存档弹窗：焦点在「删除存档」按钮时，上下方向键回到/离开槽位网格
      if (this.activeModal === 'save') {
        const targets0 = this.getModalFocusTargets();
        const cur0 = targets0[this.modalFocusIdx];
        if (cur0 && cur0.id === 'btn-save-delete') {
          if (k === 'ArrowDown' || k === 's' || k === 'S') {
            e.preventDefault();
            if (targets0.length > 1) {
              this.modalFocusIdx = 1;
              window.RuinaAudio.playSE(this.getSystemSe('cursor'), 50);
              this.refreshModalFocus();
            }
            return true;
          }
          if (k === 'Enter' || k === ' ' || k === 'z' || k === 'Z') {
            e.preventDefault();
            cur0.click();
            return true;
          }
          if (k !== 'ArrowUp' && k !== 'w' && k !== 'W') return true;
          e.preventDefault();
          return true;
        }
        if (cur0 && cur0.classList && cur0.classList.contains('save-slot') && (k === 'ArrowUp' || k === 'w' || k === 'W')) {
          if (this.modalFocusIdx === 1) {
            e.preventDefault();
            this.modalFocusIdx = 0;
            window.RuinaAudio.playSE(this.getSystemSe('cursor'), 50);
            this.refreshModalFocus();
            return true;
          }
        }
      }

      // Intuitive 2D spatial Arrow/WASD navigation inside content grid
      const targets = this.getModalFocusTargets();
      if (targets.length > 0) {
        let dir = null;
        if (k === 'ArrowLeft' || k === 'a' || k === 'A') dir = 'left';
        else if (k === 'ArrowRight' || k === 'd' || k === 'D') dir = 'right';
        else if (k === 'ArrowUp' || k === 'w' || k === 'W') dir = 'up';
        else if (k === 'ArrowDown' || k === 's' || k === 'S') dir = 'down';

        if (dir) {
          e.preventDefault();
          const curEl = targets[this.modalFocusIdx];
          // 游戏设置子页：进入调节态后，四个方向键统一调节当前值，框不再移动
          if (this.activeModal === 'game-settings' && this._gsSubView && this._gsValueEditKey && curEl) {
            const ek = curEl.getAttribute('data-key');
            if (ek === this._gsValueEditKey) {
              const d = (dir === 'right' || dir === 'down') ? 1 : -1;
              if (this._gsAdjustValue(curEl, d)) return true;
            }
          }
          if (this.activeModal === 'game-settings' && (dir === 'left' || dir === 'right')) {
            e.preventDefault();
            return true;
          }
          if (this.activeModal === 'game-settings' && dir === 'up' && this.modalFocusIdx === 0 && this._gsSubView === 'display') {
            e.preventDefault();
            const gsSub = document.getElementById('gs-sub');
            if (gsSub) gsSub.scrollTop = 0;
            return true;
          }
          // Horizontal movement along the top party/category selector cycles cleanly and switches view immediately
          if ((dir === 'left' || dir === 'right') && this.activeModal === 'menu' && curEl) {
            if (curEl.classList.contains('skill-actor-btn')) {
              const actorBtns = targets.filter((t) => t.classList.contains('skill-actor-btn'));
              if (actorBtns.length > 1) {
                const curPos = actorBtns.indexOf(curEl);
                const nextPos = (curPos + (dir === 'right' ? 1 : -1) + actorBtns.length) % actorBtns.length;
                const nextEl = actorBtns[nextPos];
                const nextActorId = Number(nextEl.dataset.actorId);
                const nextTargetIdx = targets.indexOf(nextEl);
                if (nextActorId) {
                  this.skillActorId = nextActorId;
                  window.RuinaAudio.playSE(this.getSystemSe('cursor'), 50);
                  this.renderMenuTab('skills', nextTargetIdx);
                }
              }
              return true;
            }
            if (curEl.classList.contains('equip-actor-btn')) {
              const actorBtns = targets.filter((t) => t.classList.contains('equip-actor-btn'));
              if (actorBtns.length > 1) {
                const curPos = actorBtns.indexOf(curEl);
                const nextPos = (curPos + (dir === 'right' ? 1 : -1) + actorBtns.length) % actorBtns.length;
                const nextEl = actorBtns[nextPos];
                const nextActorId = Number(nextEl.dataset.actorId);
                const nextTargetIdx = targets.indexOf(nextEl);
                if (nextActorId) {
                  this.equipActorId = nextActorId;
                  window.RuinaAudio.playSE(this.getSystemSe('cursor'), 50);
                  this.renderMenuTab('equip', nextTargetIdx);
                }
              }
              return true;
            }
            if (curEl.classList.contains('bag-cat-btn')) {
              const catBtns = targets.filter((t) => t.classList.contains('bag-cat-btn'));
              if (catBtns.length > 1) {
                const curPos = catBtns.indexOf(curEl);
                const nextPos = (curPos + (dir === 'right' ? 1 : -1) + catBtns.length) % catBtns.length;
                const nextEl = catBtns[nextPos];
                const nextCat = nextEl.dataset.bagCat;
                const nextTargetIdx = targets.indexOf(nextEl);
                if (nextCat) {
                  this.bagCategory = nextCat;
                  window.RuinaAudio.playSE(this.getSystemSe('cursor'), 50);
                  this.renderMenuTab('items', nextTargetIdx);
                }
              }
              return true;
            }
          }
          // 菜单两级焦点：行层 ↓ 进入卡片区；卡片区顶部 ↑ 回行层，行层顶部 ↑ 回页签
          if (this.activeModal === 'menu' && this.menuBodyPart === 'rows' && dir === 'down') {
            const cards = this.getMenuCardTargets();
            if (cards.length > 0) {
              this.menuBodyPart = 'cards';
              this.modalFocusIdx = 0;
              window.RuinaAudio.playSE(this.getSystemSe('cursor'), 50);
              this.refreshModalFocus();
            }
            return true;
          }
          const nextIdx = this.findSpatialNext(targets, this.modalFocusIdx, dir);
          if (nextIdx === -1 && (this.activeModal === 'menu' || this.activeModal === 'shop')) {
            if (this.activeModal === 'menu' && this.menuBodyPart === 'cards' && dir === 'up') {
              const rows = this.getMenuRowTargets();
              if (rows.length > 0) {
                this.menuBodyPart = 'rows';
                const activeRowIdx = rows.findIndex((el) => el.classList && el.classList.contains('active'));
                this.modalFocusIdx = activeRowIdx >= 0 ? activeRowIdx : 0;
                window.RuinaAudio.playSE(this.getSystemSe('cursor'), 50);
                this.refreshModalFocus();
                return true;
              }
            }
            // Reached above the top row -> smoothly move focus up to the tab bar!
            this.modalFocusZone = 'tabs';
            window.RuinaAudio.playSE(this.getSystemSe('cursor'), 50);
            this.refreshModalFocus();
            return true;
          }
          if (nextIdx >= 0 && nextIdx !== this.modalFocusIdx) {
            this.modalFocusIdx = nextIdx;
            window.RuinaAudio.playSE(this.getSystemSe('cursor'), 50);
            this.refreshModalFocus();
          }
          return true;
        }
        if (k === 'Enter' || k === ' ' || k === 'z' || k === 'Z') {
          e.preventDefault();
          const el = targets[this.modalFocusIdx];
          // 游戏设置数值行：确认进入/退出调节态；调节态下左右键才生效
          if (this.activeModal === 'game-settings' && this._gsSubView && el && this._gsIsValueRow(el)) {
            const ek = el.getAttribute('data-key');
            if (this._gsValueEditKey === ek) {
              this._gsSetValueEdit(null);
            } else {
              this._gsSetValueEdit(ek);
            }
            return true;
          }
          if (el && this.activeModal === 'menu' && this.isMenuRowButton(el)) {
            if (el.classList.contains('active')) {
              // 当前分类/成员已选中：确认进入卡片区
              const cards = this.getMenuCardTargets();
              if (cards.length > 0) {
                this.menuBodyPart = 'cards';
                this.modalFocusIdx = 0;
                window.RuinaAudio.playSE(this.getSystemSe('cursor'), 50);
                this.refreshModalFocus();
                return true;
              }
            }
            if (typeof el.click === 'function') el.click();
            return true;
          }
          if (el && typeof el.click === 'function') el.click();
          return true;
        }
      }
      return true;
    }

    // ---- PARTY / INVENTORY / EQUIP / SKILLS MENU ----
    openMainMenu(defaultTab = 'status') {
      const modal = document.getElementById('menu-modal');
      modal.classList.remove('hidden');
      this.activeModal = 'menu';
      this.modalFocusZone = 'tabs';
      this.modalFocusIdx = 0;
      this.menuBodyPart = 'rows';
      this.renderMenuTab(defaultTab);
      return new Promise((resolve) => {
        let closed = false;
        const close = (silent = false) => {
          if (closed) return;
          closed = true;
          modal.classList.add('hidden');
          if (this.activeModal === 'menu') this.activeModal = null;
          if (this.activeModalCloseFn === close) this.activeModalCloseFn = null;
          resolve();
          if (!silent) {
            this.refreshGameFocusUI();
            this._flushDeferredAutoCheck();
          }
        };
        this.activeModalCloseFn = close;
        document.getElementById('btn-close-menu').onclick = () => close(false);
      });
    }

    getBagItemCategory(it) {
      if (!it) return 'items';
      // 装备：武器(1) / 盾牌与义手(2) / 防具(3) / 头部(4) / 饰品(5)
      if (it.type >= 1 && it.type <= 5) return 'equip';
      // 书籍：技能书(7) / 冒险手册、世界地图、典籍文献(sw 41/43/51) / 各类笔记与备忘录(◇)
      if (
        it.type === 7 ||
        (it.type === 10 && (it.switchId === 41 || it.switchId === 43 || it.switchId === 51)) ||
        (it.name && it.name.startsWith('◇'))
      ) {
        return 'books';
      }
      return 'items';
    }

    renderMenuTab(tab, focusIdx = null) {
      this.menuTab = tab;
      this.modalFocusIdx = (typeof focusIdx === 'number' && focusIdx >= 0) ? focusIdx : 0;
      document.querySelectorAll('#menu-tabs .tab-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.tab === tab);
      });
      const body = document.getElementById('menu-tab-body');
      const party = this.getPartyActors();

      if (tab === 'status') {
        if (party.length === 0) {
          body.innerHTML = '<p class="modal-desc">当前队伍中尚无成员。</p>';
          this.refreshModalFocus();
          return;
        }
        body.innerHTML = '';
        const grid = document.createElement('div');
        grid.className = 'status-grid';

        party.forEach((a, idx) => {
          const st = this.getActorStats(a.id);
          const hpPct = Math.max(0, Math.min(100, Math.round((a.hp / Math.max(1, st.maxHp)) * 100)));
          const mpPct = Math.max(0, Math.min(100, Math.round((a.mp / Math.max(1, st.maxMp)) * 100)));
          const nextExp = this.expForNextLevel(a.id);
          const isDual = this.isDualWieldActor(a.id);
          const slotLabels = isDual
            ? ['右手', '左手', '防具', '头部', '饰品']
            : ['武器', '盾牌', '防具', '头部', '饰品'];

          const card = document.createElement('div');
          card.className = 'status-card' + (a.hp <= 0 ? ' ko' : '');
          card.onclick = () => {
            if (this.modalFocusZone !== 'body' || this.modalFocusIdx !== idx) {
              this.modalFocusZone = 'body';
              this.menuBodyPart = 'cards';
              this.modalFocusIdx = idx;
              window.RuinaAudio.playSE(this.getSystemSe('cursor'), 45);
              this.refreshModalFocus();
            }
          };

          const top = document.createElement('div');
          top.className = 'status-card-top';

          const portraitFrame = document.createElement('div');
          portraitFrame.className = 'status-portrait-frame';
          const cv = document.createElement('canvas');
          cv.className = 'status-portrait-canvas';
          cv.width = 160;
          cv.height = 160;
          if (a.faceName) this.drawFaceTile(cv, a.faceName, a.faceIndex || 0);
          portraitFrame.appendChild(cv);

          const info = document.createElement('div');
          info.className = 'status-info-col';
          const titleHtml = a.title
            ? `<span class="status-title-sep">·</span><span class="status-title">${a.title}</span>`
            : '';
          info.innerHTML = `
            <div class="status-head-row">
              <div class="status-identity">
                <span class="status-name">${a.name}</span>${titleHtml}
              </div>
              <span class="status-lv">Lv.${a.level}</span>
            </div>
            <div class="status-bars-row">
              <div class="status-bar-unit">
                <span class="status-bar-label">HP</span>
                <div class="status-bar-track">
                  <div class="status-bar-fill hp${hpPct < 30 ? ' low' : ''}" style="width:${hpPct}%"></div>
                </div>
                <span class="status-bar-val${a.hp <= 0 ? ' ko' : ''}">${a.hp}/${st.maxHp}</span>
              </div>
              <div class="status-bar-unit">
                <span class="status-bar-label">MP</span>
                <div class="status-bar-track">
                  <div class="status-bar-fill mp" style="width:${mpPct}%"></div>
                </div>
                <span class="status-bar-val">${a.mp}/${st.maxMp}</span>
              </div>
            </div>
            <div class="status-attrs-row">
              <div class="status-attrs">
                <span class="status-attr"><em>攻</em><strong>${st.atk}</strong></span>
                <span class="status-attr"><em>防</em><strong>${st.def}</strong></span>
                <span class="status-attr"><em>精</em><strong>${st.spi}</strong></span>
                <span class="status-attr"><em>敏</em><strong>${st.agi}</strong></span>
              </div>
              <span class="status-exp">EXP ${a.exp}/${nextExp}</span>
            </div>
          `;

          top.appendChild(portraitFrame);
          top.appendChild(info);

          const eqGrid = document.createElement('div');
          eqGrid.className = 'status-equip-grid';
          for (let s = 0; s < 5; s++) {
            const eid = (a.equipment && a.equipment[s]) || 0;
            const it = eid ? this._dbGet('items', eid) : null;
            const slotEl = document.createElement('div');
            slotEl.className = 'status-equip-slot' + (s === 4 ? ' full-row' : '') + (it ? '' : ' is-empty');
            if (it) {
              const cleanName = this.formatDisplayName(it.name);
              slotEl.innerHTML = `
                <span class="status-equip-label">${slotLabels[s]}</span>
                <span class="status-equip-name" title="${cleanName}">${cleanName}</span>
              `;
            } else {
              slotEl.innerHTML = `
                <span class="status-equip-label">${slotLabels[s]}</span>
                <span class="status-equip-empty">— 未装备</span>
              `;
            }
            eqGrid.appendChild(slotEl);
          }

          card.appendChild(top);
          card.appendChild(eqGrid);
          grid.appendChild(card);
        });

        body.appendChild(grid);
      } else if (tab === 'items') {
        const hadBagBar = !!body.querySelector('.bag-cat-bar');
        const prevScroll = body.scrollTop;
        const allItems = Object.entries(this.state.items)
          .filter(([, c]) => c > 0)
          .map(([idStr, cnt]) => ({
            it: this._dbGet('items', Number(idStr)),
            cnt
          }))
          .filter(({ it }) => it && it.name && !it.name.startsWith('----'));

        if (allItems.length === 0) {
          body.innerHTML = '<p class="modal-desc">行囊空空如也。</p>';
          this._lastRenderedBagCategory = null;
          this.refreshModalFocus();
          return;
        }

        const buckets = { items: [], equip: [], books: [] };
        allItems.forEach((entry) => {
          buckets[this.getBagItemCategory(entry.it)].push(entry);
        });

        const categories = [
          { key: 'items', label: '道具' },
          { key: 'equip', label: '装备' },
          { key: 'books', label: '书籍' }
        ];
        if (!buckets[this.bagCategory]) this.bagCategory = 'items';
        const activeCatIdx = categories.findIndex((c) => c.key === this.bagCategory);
        if (focusIdx === null && activeCatIdx >= 0) {
          this.modalFocusIdx = activeCatIdx;
        }

        const keepScroll = hadBagBar && this._lastRenderedBagCategory === this.bagCategory;
        this._lastRenderedBagCategory = this.bagCategory;
        body.innerHTML = '';

        // 1. Category Filter Bar (道具 / 装备 / 书籍)
        const catBar = document.createElement('div');
        catBar.className = 'bag-cat-bar';
        categories.forEach((cat, idx) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'bag-cat-btn' + (cat.key === this.bagCategory ? ' active' : '');
          btn.dataset.bagCat = cat.key;
          btn.innerHTML = `<span>${cat.label}</span><span class="bag-cat-count">${buckets[cat.key].length}</span>`;
          btn.onclick = () => {
            // 触屏点按分类 = 直接切换筛选，焦点记到该分类行
            this.modalFocusZone = 'body';
            this.menuBodyPart = 'rows';
            window.RuinaAudio.playSE(this.getSystemSe('cursor'), 55);
            if (this.bagCategory !== cat.key) {
              this.bagCategory = cat.key;
              this.renderMenuTab('items', idx);
            } else {
              this.modalFocusIdx = idx;
              this.refreshModalFocus();
            }
          };
          catBar.appendChild(btn);
        });
        body.appendChild(catBar);

        const activeList = [...buckets[this.bagCategory]];
        if (this.bagCategory === 'equip') {
          activeList.sort((a, b) => (a.it.type - b.it.type) || (a.it.id - b.it.id));
        } else if (this.bagCategory === 'books') {
          const bookRank = (it) => (it.id === 20 ? 0 : (it.type === 7 ? 1 : 2));
          activeList.sort((a, b) => (bookRank(a.it) - bookRank(b.it)) || (a.it.id - b.it.id));
        } else {
          activeList.sort((a, b) => a.it.id - b.it.id);
        }

        if (activeList.length === 0) {
          const catLabel = (categories[activeCatIdx] && categories[activeCatIdx].label) || '该分类';
          const empty = document.createElement('p');
          empty.className = 'modal-desc';
          empty.textContent = `行囊中暂无「${catLabel}」类物品。`;
          body.appendChild(empty);
          body.scrollTop = 0;
          this.refreshModalFocus();
          return;
        }

        const equipTypeLabels = { 1: '武器', 2: '盾牌', 3: '防具', 4: '头部', 5: '饰品' };
        const grid = document.createElement('div');
        grid.className = 'item-grid';
        activeList.forEach(({ it, cnt }) => {
          const cleanName = this.formatDisplayName(it.name);
          const equipTag = (it.type >= 1 && it.type <= 5)
            ? `[${equipTypeLabels[it.type]}${it.twoHanded ? '·双手' : ''}] `
            : '';
          const card = document.createElement('div');
          card.className = 'item-card';
          card.innerHTML = `<div class="item-card-head"><span>${equipTag}${cleanName}</span><span>×${cnt}</span></div><div class="item-card-desc">${it.description || '随身物品'}</div>`;

          if (it.type === 6 && party.length > 0) {
            // Medicine (field recovery — supports choosing ally when party > 1)
            const applyMed = (targets) => {
              const itemStates = it.stateSet || it.stateEffects || [];
              const canRevive = itemStates.includes(1);
              let anyUsed = false;
              targets.forEach((t) => {
                if (t.hp <= 0 && !canRevive) return;
                const ts = this.getActorStats(t.id);
                const oldHp = t.hp, oldMp = t.mp;
                const addHp = (it.recoverHp || 0) + Math.round((ts.maxHp * (it.recoverHpRate || 0)) / 100);
                const addMp = (it.recoverSp || 0) + Math.round((ts.maxMp * (it.recoverSpRate || 0)) / 100);
                if (t.hp <= 0 && canRevive) {
                  t.hp = Math.min(ts.maxHp, Math.max(1, addHp));
                  t.states = (t.states || []).filter((s) => s !== 1);
                  if (addMp > 0 && t.mp < ts.maxMp) {
                    t.mp = Math.min(ts.maxMp, t.mp + addMp);
                  }
                  anyUsed = true;
                } else {
                  if (addHp > 0 && t.hp < ts.maxHp) { t.hp = Math.min(ts.maxHp, t.hp + addHp); anyUsed = true; }
                  if (addMp > 0 && t.mp < ts.maxMp) { t.mp = Math.min(ts.maxMp, t.mp + addMp); anyUsed = true; }
                }
                if (itemStates.length && t.states && t.states.length) {
                  const before = t.states.length;
                  t.states = t.states.filter((s) => !itemStates.includes(s));
                  if (t.states.length < before) anyUsed = true;
                }
                if (t.hp !== oldHp || t.mp !== oldMp) anyUsed = true;
              });
              if (!anyUsed) {
                window.RuinaAudio.playSE(this.getSystemSe('buzzer'), 60);
                this.showToast('目标状态已满，无需使用。');
                return;
              }
              this.changeItem(it.id, -1);
              window.RuinaAudio.playSE('夞暅2', 65);
              const targetLabel = it.entireParty ? '全员' : targets[0].name;
              this.showToast(`对 ${targetLabel} 使用了 ${cleanName}`);
              this.renderPartySidebar();
              this.renderMenuTab('items', this.modalFocusIdx);
            };

            if (it.entireParty || party.length === 1) {
              const btn = document.createElement('button');
              btn.className = 'chip-btn';
              btn.textContent = it.entireParty ? '全员使用回复' : '使用回复';
              btn.onclick = () => applyMed(it.entireParty ? party : [party[0]]);
              card.appendChild(btn);
            } else {
              const row = document.createElement('div');
              row.className = 'skill-target-row';
              party.forEach((t) => {
                const ts = this.getActorStats(t.id);
                const tb = document.createElement('button');
                tb.className = 'skill-target-btn' + (t.hp <= 0 ? ' ko' : (t.hp < ts.maxHp ? ' wounded' : ''));
                tb.textContent = `${t.name} ${t.hp}/${ts.maxHp}`;
                tb.onclick = () => applyMed([t]);
                row.appendChild(tb);
              });
              card.appendChild(row);
            }
          } else if (it.type === 10 && it.switchId > 1) {
            // Switch Item: Lantern (提灯 sw=23), Crystal Bottle (sw=27), Adventure Handbook (sw=41), Forget-Me-Not Stone (sw=48), Field Medic (sw=810), etc.!
            // Block battle-only consumable switch items (e.g. ●小麦粉 #319 -> sw=42) from being wasted on field
            const isBattleOnlySwitch = !!(it.occasionFieldOnly2 && !it.occasionFieldOnly && it.uses > 0);
            const btn = document.createElement('button');
            btn.className = 'chip-btn';
            if (isBattleOnlySwitch) {
              btn.textContent = '仅限战斗中使用';
              btn.style.opacity = '0.62';
              btn.title = '此道具仅限在战斗中使用（或作为料理素材）';
              btn.onclick = () => {
                window.RuinaAudio.playSE(this.getSystemSe('buzzer'), 60);
                this.showToast(`「${cleanName}」仅限在战斗中使用。`);
              };
            } else {
              btn.textContent = (it.id === 10 || it.id === 9)
                ? '点亮 / 熄灭照明'
                : (it.switchId === 21 ? '使用鹤嘴锄'
                  : (it.switchId === 22 ? '使用绳索'
                    : (it.switchId === 29 ? '使用钓鱼竿'
                      : (it.switchId === 41 ? '翻阅典籍'
                        : (it.switchId === 43 ? '翻阅世界地图'
                          : (it.switchId === 51 ? '查看笔记' : '使用道具'))))));
              btn.onclick = () => {
                if (it.uses > 0) this.changeItem(it.id, -1);
                const swId = it.switchId;
                this.state.switches[swId] = true;
                this._bumpStateVersion();
                window.RuinaAudio.playSE(this.getSystemSe('decision'), 70);
                if (this.activeModalCloseFn) this.activeModalCloseFn(true);
                this._scheduleAutoCheck(40, () => this.handleSwitchItemActivated(swId));
              };
            }
            card.appendChild(btn);
          } else if (it.id === 14 && this.hasItem(10)) {
            // Lantern Oil shortcut when holding Lantern!
            const btn = document.createElement('button');
            btn.className = 'chip-btn';
            btn.textContent = '为提灯添油点灯';
            btn.onclick = () => {
              this.state.switches[23] = true;
              this._bumpStateVersion();
              window.RuinaAudio.playSE(this.getSystemSe('decision'), 70);
              if (this.activeModalCloseFn) this.activeModalCloseFn(true);
              this._scheduleAutoCheck(40, () => this.handleSwitchItemActivated(23));
            };
            card.appendChild(btn);
          } else if (it.type === 7 && it.skillId > 0 && party.length > 0) {
            // Skill Book: Authentic RM2000 actorSet check + selectable party member target!
            const sk = this._dbGet('skills', it.skillId);
            const skName = sk ? this.formatDisplayName(sk.name) : '新技能';
            const hasActorSet = Array.isArray(it.actorSet) && it.actorSet.length > 0;
            const learnForActor = (targetActor) => {
              if (hasActorSet && !it.actorSet.includes(targetActor.id)) {
                window.RuinaAudio.playSE(this.getSystemSe('buzzer'), 60);
                this.showToast(`${targetActor.name} 无法研读「${cleanName}」。`);
                return;
              }
              if (targetActor.skills.includes(it.skillId)) {
                window.RuinaAudio.playSE(this.getSystemSe('buzzer'), 60);
                this.showToast(`${targetActor.name} 已经掌握了「${skName}」。`);
                return;
              }
              targetActor.skills.push(it.skillId);
              if (it.uses > 0) this.changeItem(it.id, -1);
              window.RuinaAudio.playSE(this.getSystemSe('decision'), 70);
              this.showToast(`${targetActor.name} 研读了「${cleanName}」，习得了「${skName}」！`);
              this.renderMenuTab('items', this.modalFocusIdx);
            };
            const row = document.createElement('div');
            row.className = 'skill-target-row';
            party.forEach((t) => {
              const allowed = !hasActorSet || it.actorSet.includes(t.id);
              const known = t.skills.includes(it.skillId);
              const tb = document.createElement('button');
              tb.className = 'skill-target-btn' + ((!allowed || known) ? ' ko' : '');
              tb.disabled = !allowed || known;
              tb.textContent = known ? `${t.name} · 已习得` : (!allowed ? `${t.name} · 不可学` : `${t.name} · 研读`);
              tb.title = known ? `${t.name} 已掌握「${skName}」` : (!allowed ? `${t.name} 不符合原版此书的习得条件` : `让 ${t.name} 研读习得「${skName}」`);
              tb.onclick = () => learnForActor(t);
              row.appendChild(tb);
            });
            card.appendChild(row);
          } else if (it.type === 8 && party.length > 0) {
            // Stat Seed / Elixir: Authentic RM2000 maxHpPoints/maxSpPoints/atkPoints2..agiPoints2 + selectable party target!
            const hasActorSet = Array.isArray(it.actorSet) && it.actorSet.length > 0;
            const applySeed = (targetActor) => {
              if (hasActorSet && !it.actorSet.includes(targetActor.id)) {
                window.RuinaAudio.playSE(this.getSystemSe('buzzer'), 60);
                this.showToast(`${targetActor.name} 无法服用 ${cleanName}。`);
                return;
              }
              if (!targetActor.bonus) targetActor.bonus = { maxHp: 0, maxMp: 0, atk: 0, def: 0, spi: 0, agi: 0 };
              const dHp  = (it.maxHpPoints || 0);
              const dMp  = (it.maxSpPoints || 0);
              const dAtk = (it.atkPoints2 || 0);
              const dDef = (it.defPoints2 || 0);
              const dSpi = (it.spiPoints2 || 0);
              const dAgi = (it.agiPoints2 || 0);
              this.changeItem(it.id, -1);
              targetActor.bonus.maxHp += dHp;
              targetActor.bonus.maxMp += dMp;
              targetActor.bonus.atk += dAtk;
              targetActor.bonus.def += dDef;
              targetActor.bonus.spi += dSpi;
              targetActor.bonus.agi += dAgi;
              if (dHp > 0 && targetActor.hp > 0) targetActor.hp += dHp;
              if (dMp > 0) targetActor.mp += dMp;
              const gains = [];
              if (dHp) gains.push(`最大HP+${dHp}`);
              if (dMp) gains.push(`最大MP+${dMp}`);
              if (dAtk) gains.push(`攻击+${dAtk}`);
              if (dDef) gains.push(`防御+${dDef}`);
              if (dSpi) gains.push(`精神+${dSpi}`);
              if (dAgi) gains.push(`敏捷+${dAgi}`);
              window.RuinaAudio.playSE(this.getSystemSe('decision'), 70);
              this.showToast(`${targetActor.name} 服用了 ${cleanName}${gains.length ? '（' + gains.join(' / ') + '）' : ''}！`);
              this.renderPartySidebar();
              this.renderMenuTab('items', this.modalFocusIdx);
            };
            const row = document.createElement('div');
            row.className = 'skill-target-row';
            party.forEach((t) => {
              const allowed = !hasActorSet || it.actorSet.includes(t.id);
              const tb = document.createElement('button');
              tb.className = 'skill-target-btn' + (!allowed ? ' ko' : '');
              tb.disabled = !allowed;
              tb.textContent = allowed ? `${t.name} · 服用` : `${t.name} · 不可用`;
              tb.onclick = () => applySeed(t);
              row.appendChild(tb);
            });
            card.appendChild(row);
          }

          grid.appendChild(card);
        });
        body.appendChild(grid);
        body.scrollTop = keepScroll ? prevScroll : 0;
      } else if (tab === 'equip') {
        if (party.length === 0) { body.innerHTML = '<p class="modal-desc">当前队伍中尚无成员。</p>'; this.refreshModalFocus(); return; }
        const prevScroll = body.scrollTop;
        body.innerHTML = '';

        // Keep selected teammate valid across tab refreshes
        if (!this.equipActorId || !party.some((p) => p.id === this.equipActorId)) {
          this.equipActorId = party[0].id;
        }
        const target = party.find((p) => p.id === this.equipActorId) || party[0];
        if (focusIdx === null) {
          const activeActorIdx = party.findIndex((p) => p.id === target.id);
          if (activeActorIdx >= 0) this.modalFocusIdx = activeActorIdx;
        }
        const targetStats = this.getActorStats(target.id);

        // 1. Party Member Selector Bar
        const actorBar = document.createElement('div');
        actorBar.className = 'equip-actor-bar';
        party.forEach((p, partyIdx) => {
          const ab = document.createElement('button');
          ab.type = 'button';
          ab.dataset.actorId = String(p.id);
          ab.className = 'equip-actor-btn' + (p.id === target.id ? ' active' : '');
          ab.textContent = `${p.name} (Lv.${p.level})${this.isEquipmentLockedActor(p.id) ? ' ⚿' : ''}`;
          ab.onclick = () => {
            // 触屏点按成员 = 直接切换查看该成员的装备
            this.equipActorId = p.id;
            this.modalFocusZone = 'body';
            this.menuBodyPart = 'rows';
            window.RuinaAudio.playSE(this.getSystemSe('cursor'), 55);
            this.renderMenuTab('equip', partyIdx);
          };
          actorBar.appendChild(ab);
        });
        body.appendChild(actorBar);

        // 2. Selected Teammate's Current 5-Slot Equipment & Stats Panel
        const isDual = this.isDualWieldActor(target.id);
        const isLockedActor = this.isEquipmentLockedActor(target.id);
        const slotNames = isDual
          ? ['右手武器', '左手武器', '防具', '头部', '饰品']
          : ['武器', '盾牌', '防具', '头部', '饰品'];
        const curPanel = document.createElement('div');
        curPanel.className = 'equip-current-panel';
        curPanel.innerHTML = `
          <div class="equip-stats-bar">
            <span>正在查看「${target.name}」的装备${isDual ? ' <small class="tag-seal">【双刀流】</small>' : ''}${isLockedActor ? ' <small class="tag-seal seal-cinnabar">【装备固定】</small>' : ''}</span>
            <span>攻 ${targetStats.atk} ｜ 防 ${targetStats.def} ｜ 精 ${targetStats.spi} ｜ 敏 ${targetStats.agi}</span>
          </div>
        `;
        const slotsGrid = document.createElement('div');
        slotsGrid.className = 'equip-slots-grid';
        for (let s = 0; s < 5; s++) {
          const eid = target.equipment[s] || 0;
          const eItem = eid ? this._dbGet('items', eid) : null;
          const row = document.createElement('div');
          row.className = 'equip-slot-row';
          const left = document.createElement('span');
          left.innerHTML = `<span class="equip-slot-label">${slotNames[s]}</span>${eItem ? this.formatDisplayName(eItem.name) : '—'}`;
          row.appendChild(left);
          if (eItem) {
            const slotCursed = this.isSlotCursed(target.id, s);
            if (isLockedActor) {
              const badge = document.createElement('span');
              badge.className = 'equip-unequip-btn';
              badge.classList.add('lock-badge');
              badge.textContent = '⚿ 固定';
              badge.title = '召唤仆从 / 临时同行角色的装备固定，无法卸下或更换';
              row.appendChild(badge);
            } else if (slotCursed) {
              const isStone = eItem.id >= 784 && eItem.id <= 787;
              const badge = document.createElement('span');
              badge.className = 'equip-unequip-btn';
              badge.classList.add('lock-badge', 'lock-curse');
              badge.textContent = isStone ? '⚿ 绑定' : '⚿ 诅咒';
              badge.title = isStone ? '秘石已与灵魂绑定，无法卸下' : '受诅咒的装备无法自行卸下，请前往大河神殿解除诅咒';
              row.appendChild(badge);
            } else {
              const ubtn = document.createElement('button');
              ubtn.className = 'equip-unequip-btn';
              ubtn.textContent = '卸下';
              ubtn.onclick = () => {
                if (this.getItemCount(eItem.id) >= 99) {
                  window.RuinaAudio.playSE(this.getSystemSe('buzzer'), 65);
                  this.showToast(`行囊中「${this.formatDisplayName(eItem.name)}」已达 99 件上限，无法卸下！`);
                  return;
                }
                if (!this.unequipItem(target.id, s)) {
                  window.RuinaAudio.playSE(this.getSystemSe('buzzer'), 65);
                  this.showToast('该装备已被锁定，无法自行卸下！');
                  return;
                }
                window.RuinaAudio.playSE(this.getSystemSe('cancel'), 60);
                this.showToast(`${target.name} 卸下了 ${this.formatDisplayName(eItem.name)}`);
                this.renderPartySidebar();
                this.renderMenuTab('equip', this.modalFocusIdx);
              };
              row.appendChild(ubtn);
            }
          }
          slotsGrid.appendChild(row);
        }
        curPanel.appendChild(slotsGrid);
        const passiveTags = this.formatEquipPassiveSummary(target);
        if (passiveTags.length) {
          const pStrip = document.createElement('div');
          pStrip.className = 'passive-strip';
          pStrip.innerHTML = `<strong>✦ 生效装备特性：</strong>${passiveTags.join(' · ')}`;
          curPanel.appendChild(pStrip);
        }
        body.appendChild(curPanel);

        if (isLockedActor) {
          const lockMsg = document.createElement('p');
          lockMsg.className = 'modal-desc';
          lockMsg.style.marginTop = '12px';
          lockMsg.textContent = `⚿ 「${target.name}」为召唤仆从或临时同行角色（原版设定：装备固定），无法为其更换或卸下装备。`;
          body.appendChild(lockMsg);
          body.scrollTop = prevScroll;
          this.refreshModalFocus();
          return;
        }

        // 3. Bag Equipment Grid (compatible items first, with live stat diff)
        const equippable = Object.entries(this.state.items)
          .filter(([, c]) => c > 0)
          .map(([id, c]) => ({ it: this._dbGet('items', Number(id)), c }))
          .filter((x) => x.it && x.it.type >= 1 && x.it.type <= 5)
          .sort((a, b) => {
            const ca = this.canActorEquip(target.id, a.it) ? 1 : 0;
            const cb = this.canActorEquip(target.id, b.it) ? 1 : 0;
            if (cb !== ca) return cb - ca;
            return a.it.type - b.it.type;
          });

        if (equippable.length === 0) {
          const empty = document.createElement('p');
          empty.className = 'modal-desc';
          empty.textContent = '行囊中暂无可更换的武器或防具。';
          body.appendChild(empty);
          body.scrollTop = prevScroll;
          this.refreshModalFocus();
          return;
        }

        const grid = document.createElement('div');
        grid.className = 'item-grid';
        equippable.forEach(({ it, c }) => {
          const cleanName = this.formatDisplayName(it.name);
          const slot = it.type - 1;
          const canEquip = this.canActorEquip(target.id, it);
          const curId = target.equipment[slot] || 0;
          const curItem = curId ? this._dbGet('items', curId) : null;

          // Compute live stat diff against currently equipped item in that slot
          const fmtDiff = (label, nextVal, curVal) => {
            const d = (nextVal || 0) - (curVal || 0);
            if (d === 0) return '';
            const cls = d > 0 ? 'equip-diff-pos' : 'equip-diff-neg';
            return `<span class="${cls}">${label}${d > 0 ? '+' + d : d}</span>`;
          };
          const diffs = [
            fmtDiff('攻', it.atkPoints1, curItem ? curItem.atkPoints1 : 0),
            fmtDiff('防', it.defPoints1, curItem ? curItem.defPoints1 : 0),
            fmtDiff('精', it.spiPoints1, curItem ? curItem.spiPoints1 : 0),
            fmtDiff('敏', it.agiPoints1, curItem ? curItem.agiPoints1 : 0)
          ].filter(Boolean);

          const fmtSigned = (label, v) => {
            const n = v || 0;
            return `${label}${n > 0 ? '+' + n : n}`;
          };
          const fallbackStats = [
            it.atkPoints1 ? fmtSigned('攻', it.atkPoints1) : '',
            it.defPoints1 ? fmtSigned('防', it.defPoints1) : '',
            it.spiPoints1 ? fmtSigned('精', it.spiPoints1) : '',
            it.agiPoints1 ? fmtSigned('敏', it.agiPoints1) : ''
          ].filter(Boolean);
          const statSummaryHtml = diffs.length
            ? diffs.join(' ')
            : (fallbackStats.length ? fallbackStats.join(' ') : '属性相同');

          const tagName = it.type === 1 ? '武器' : (it.type === 2 ? '盾牌' : slotNames[slot]);
          const isCursed = this.isCursedItem(it.id, target.id);
          const isStone = it.id >= 784 && it.id <= 787;
          const tagStr = `[${tagName}${it.twoHanded ? '·双手' : ''}${isCursed ? (isStone ? '·绑定' : '·诅咒') : ''}]`;
          const card = document.createElement('div');
          card.className = 'item-card' + (canEquip ? '' : ' unequippable');
          card.innerHTML = `
            <div class="item-card-head equip-card-head">
              <span class="equip-card-name" title="${tagStr} ${cleanName}">${tagStr} ${cleanName}</span>
              <span class="equip-card-qty">×${c}</span>
            </div>
            <div class="equip-card-diff">${statSummaryHtml}</div>
            <div class="item-card-desc">${it.description || ''}</div>
          `;

          const handleEquipClick = (slotIdx = null) => {
            const res = this.equipItem(target.id, it.id, false, slotIdx);
            if (!res || !res.ok) {
              if (res && res.blockedByCurse) {
                window.RuinaAudio.playSE(this.getSystemSe('buzzer'), 70);
                this.showToast('当前部位已被诅咒锁定，请先前往大河神殿解除诅咒！');
              } else if (res && res.blockedByBagFull) {
                const fullIt = this._dbGet('items', res.fullItemId);
                const fullName = fullIt ? this.formatDisplayName(fullIt.name) : '旧装备';
                window.RuinaAudio.playSE(this.getSystemSe('buzzer'), 70);
                this.showToast(`行囊中「${fullName}」已达 99 件上限，无法替换卸下！`);
              }
              return;
            }
            if (res.newlyCursed) {
              this.showToast(
                res.isStone
                  ? `${target.name} 佩戴了秘石「${cleanName}」，已与灵魂绑定`
                  : `☠ ${target.name} 被「${cleanName}」诅咒了！无法自行卸下！`
              );
            } else {
              window.RuinaAudio.playSE(this.getSystemSe('decision'), 65);
              const handPrefix = (slotIdx === 0 || slotIdx === 1) ? (slotIdx === 0 ? '右手' : '左手') : '';
              this.showToast(`${target.name} ${handPrefix}装备了 ${cleanName}`);
            }
            this.renderPartySidebar();
            this.renderMenuTab('equip', this.modalFocusIdx);
          };

          if (canEquip && isDual && it.type === 1 && !it.twoHanded) {
            // Dual-wielding character (e.g. Fran / Rogue): allow equipping into EITHER Right Hand (slot 0) or Left Hand (slot 1)!
            const btnRow = document.createElement('div');
            btnRow.className = 'skill-target-row';
            [
              { slotIdx: 0, label: '装备右手' },
              { slotIdx: 1, label: '装备左手' }
            ].forEach(({ slotIdx, label }) => {
              const b = document.createElement('button');
              b.className = 'chip-btn';
              b.style.flex = '1';
              const curWep0 = target.equipment[0] ? this._dbGet('items', target.equipment[0]) : null;
              const locked = this.isSlotCursed(target.id, slotIdx) ||
                (slotIdx === 1 && curWep0 && curWep0.twoHanded && this.isSlotCursed(target.id, 0));
              if (locked) {
                b.disabled = true;
                b.textContent = `⚿ ${slotIdx === 0 ? '右手' : '左手'}已诅咒`;
                b.title = '该部位被诅咒锁定，请前往大河神殿解除';
              } else {
                b.textContent = label;
                b.onclick = () => handleEquipClick(slotIdx);
              }
              btnRow.appendChild(b);
            });
            card.appendChild(btnRow);
          } else {
            const btn = document.createElement('button');
            btn.className = 'chip-btn';
            if (canEquip) {
              const curWep0 = target.equipment[0] ? this._dbGet('items', target.equipment[0]) : null;
              const slotLocked = this.isSlotCursed(target.id, slot) ||
                (slot === 0 && it.twoHanded && this.isSlotCursed(target.id, 1)) ||
                (slot === 1 && curWep0 && curWep0.twoHanded && this.isSlotCursed(target.id, 0));
              if (slotLocked) {
                btn.disabled = true;
                btn.textContent = '⚿ 槽位已被诅咒锁定';
                btn.title = '该部位被诅咒锁定，请前往大河神殿解除';
              } else {
                btn.textContent = `装备给 ${target.name}`;
                btn.onclick = () => handleEquipClick(null);
              }
            } else {
              btn.disabled = true;
              btn.textContent = (isDual && it.type === 2) ? '双刀流无法持盾' : `${target.name} 无法装备`;
            }
            card.appendChild(btn);
          }
          grid.appendChild(card);
        });
        body.appendChild(grid);
        body.scrollTop = prevScroll;
      } else if (tab === 'skills') {
        if (party.length === 0) {
          body.innerHTML = '<p class="modal-desc">当前队伍中尚无成员。</p>';
          this._lastRenderedSkillActorId = null;
          this.refreshModalFocus();
          return;
        }
        const hadSkillStrip = !!body.querySelector('.skill-party-strip');
        const prevScroll = body.scrollTop;

        // Keep selected teammate valid across tab refreshes
        if (!this.skillActorId || !party.some((p) => p.id === this.skillActorId)) {
          this.skillActorId = party[0].id;
        }
        const activeActorIdx = Math.max(0, party.findIndex((p) => p.id === this.skillActorId));
        const activeActor = party[activeActorIdx] || party[0];
        if (focusIdx === null) {
          this.modalFocusIdx = activeActorIdx;
        }

        const keepScroll = hadSkillStrip && this._lastRenderedSkillActorId === activeActor.id;
        this._lastRenderedSkillActorId = activeActor.id;
        body.innerHTML = '';

        // Interactive live party HP/MP selector strip at top of skills panel
        const strip = document.createElement('div');
        strip.className = 'skill-party-strip';
        party.forEach((p, partyIdx) => {
          const st = this.getActorStats(p.id);
          const hpPct = Math.max(0, Math.min(100, Math.round((p.hp / Math.max(1, st.maxHp)) * 100)));
          const mpPct = Math.max(0, Math.min(100, Math.round((p.mp / Math.max(1, st.maxMp)) * 100)));
          const isSelected = p.id === activeActor.id;
          const mini = document.createElement('button');
          mini.type = 'button';
          mini.dataset.actorId = String(p.id);
          mini.className = 'skill-party-mini skill-actor-btn' + (isSelected ? ' active' : '') + (p.hp <= 0 ? ' ko' : '');
          mini.innerHTML = `
            <div class="party-card-top"><span>${isSelected ? '✦ ' : ''}${p.name}</span><small>${p.hp <= 0 ? '战斗不能' : 'Lv.' + p.level}</small></div>
            <div class="stat-bar-row"><span>HP</span><div class="stat-bar"><div class="stat-bar-fill hp ${hpPct < 30 ? 'low' : ''}" style="width:${hpPct}%"></div></div><span>${p.hp}/${st.maxHp}</span></div>
            <div class="stat-bar-row"><span>MP</span><div class="stat-bar"><div class="stat-bar-fill mp" style="width:${mpPct}%"></div></div><span>${p.mp}/${st.maxMp}</span></div>
          `;
          mini.onclick = () => {
            // 触屏点按成员 = 直接切换查看该成员的技能与魔法
            this.skillActorId = p.id;
            this.modalFocusZone = 'body';
            this.menuBodyPart = 'rows';
            window.RuinaAudio.playSE(this.getSystemSe('cursor'), 55);
            this.renderMenuTab('skills', partyIdx);
          };
          strip.appendChild(mini);
        });
        body.appendChild(strip);

        // Render ONLY the selected party member's skills & magic
        const a = activeActor;
        const st = this.getActorStats(a.id);
        const sks = (a.skills || []).map((sid) => this._dbGet('skills', sid)).filter((s) => s && s.name);
        const heading = document.createElement('h4');
        heading.className = 'skill-actor-head';
        heading.innerHTML = `<span>${a.name} 的魔法与特技（共 ${sks.length} 项）</span><small>HP ${a.hp}/${st.maxHp} ｜ MP ${a.mp}/${st.maxMp}</small>`;
        body.appendChild(heading);

        if (!sks.length) {
          const empty = document.createElement('div');
          empty.className = 'modal-desc';
          empty.textContent = '该队员暂无已习得的魔法或特技。';
          body.appendChild(empty);
          body.scrollTop = 0;
          this.refreshModalFocus();
          return;
        }

        // Put field-usable skills first so healing & exploration magic are immediately accessible!
        const sortedSks = [...sks].sort((x, y) => Number(this.isFieldUsableSkill(y)) - Number(this.isFieldUsableSkill(x)));
        const grid = document.createElement('div');
        grid.className = 'item-grid';

        sortedSks.forEach((s) => {
          const cleanName = this.formatDisplayName(s.name);
          const effCost = this.getSkillSpCost(a, s);
          const isHalf = effCost < (s.spCost || 0);
          const mpLabel = isHalf
            ? `<span class="ink-good">MP ${effCost}</span> <small class="ink-strike">${s.spCost}</small>`
            : `MP ${effCost}`;
          const card = document.createElement('div');
          card.className = 'item-card';
          card.innerHTML = `<div class="item-card-head"><span>${cleanName}</span><span>${mpLabel}</span></div><div class="item-card-desc">${s.description || '探索或战斗特技'}</div>`;

          const wReq = this.checkSkillWeaponRequirement(a, s);
          if (this.isFieldUsableSkill(s)) {
            const canCast = a.hp > 0 && a.mp >= effCost && wReq.ok;
            if (!canCast) {
              const btn = document.createElement('button');
              btn.className = 'chip-btn';
              btn.disabled = true;
              btn.textContent = a.hp <= 0
                ? '无法行动'
                : (!wReq.ok ? `需装备【${wReq.missingText}】武器` : `MP 不足（需 ${effCost}）`);
              card.appendChild(btn);
            } else if (s.type === 3) {
              // Field Switch Skill (灯火/萤火/烹调/调和/制作武器/防具/潜行/召唤等)
              const btn = document.createElement('button');
              btn.className = 'chip-btn';
              btn.textContent = effCost > 0 ? `发动特技（耗 MP ${effCost}${isHalf ? '·半减' : ''}）` : '发动特技';
              btn.onclick = () => this.castFieldSkill(a, s, null);
              card.appendChild(btn);
            } else if (s.scope === 2 || s.scope === 4 || party.length === 1) {
              // Self / All Allies / Solo party single-ally heal
              const btn = document.createElement('button');
              btn.className = 'chip-btn';
              btn.textContent = s.scope === 4 ? '全员施放' : (s.scope === 2 ? '对自身施放' : `对 ${party[0].name} 施放`);
              btn.onclick = () => this.castFieldSkill(a, s, s.scope === 2 ? a : party[0]);
              card.appendChild(btn);
            } else {
              // Single-ally healing / revive / MP share with 2+ party members: show direct target buttons!
              const canRevive = (s.stateEffects || []).includes(1);
              const row = document.createElement('div');
              row.className = 'skill-target-row';
              party.forEach((t) => {
                const ts = this.getActorStats(t.id);
                const needsHp = s.affectHp && t.hp > 0 && t.hp < ts.maxHp;
                const needsMp = s.affectSp && t.hp > 0 && t.mp < ts.maxMp;
                const needsRevive = canRevive && t.hp <= 0;
                const tb = document.createElement('button');
                tb.className = 'skill-target-btn' + (t.hp <= 0 ? ' ko' : ((needsHp || needsMp) ? ' wounded' : ''));
                tb.textContent = s.affectSp && !s.affectHp
                  ? `${t.name} MP ${t.mp}/${ts.maxMp}`
                  : `${t.name} ${t.hp}/${ts.maxHp}`;
                tb.title = needsRevive ? `对 ${t.name} 施放苏生` : `对 ${t.name} 施放「${cleanName}」`;
                tb.onclick = () => this.castFieldSkill(a, s, t);
                row.appendChild(tb);
              });
              card.appendChild(row);
            }
          } else {
            const tag = document.createElement('span');
            tag.className = 'skill-tag-combat';
            if (s.type === 3 && s.switchId === 1) {
              tag.textContent = '被动探索能力';
            } else if (!wReq.ok) {
              tag.textContent = `仅限战斗 · 需装备【${wReq.missingText}】武器`;
            } else {
              tag.textContent = '仅限战斗使用';
            }
            card.appendChild(tag);
          }

          grid.appendChild(card);
        });
        body.appendChild(grid);
        body.scrollTop = keepScroll ? prevScroll : 0;
      }
      this.refreshModalFocus();
    }

    isFieldUsableSkill(sk) {
      if (!sk) return false;
      if (sk.type === 3) {
        // Active field switch skills (exclude passive ability markers sw=1 and enemy-only sw=158)
        return sk.switchId > 1 && sk.switchId !== 158;
      }
      if (sk.type === 0 && (sk.scope === 2 || sk.scope === 3 || sk.scope === 4)) {
        return !!(sk.affectHp || sk.affectSp || (sk.stateEffects && sk.stateEffects.length > 0));
      }
      return false;
    }

    castFieldSkill(caster, sk, targetActor) {
      if (!caster || !sk) return;
      const cleanName = this.formatDisplayName(sk.name);
      const cost = this.getSkillSpCost(caster, sk);
      if (caster.hp <= 0) {
        window.RuinaAudio.playSE(this.getSystemSe('buzzer'), 60);
        this.showToast(`${caster.name} 当前无法行动。`);
        return;
      }
      if (caster.mp < cost) {
        window.RuinaAudio.playSE(this.getSystemSe('buzzer'), 60);
        this.showToast(`${caster.name} 的 MP 不足！`);
        return;
      }
      const wReq = this.checkSkillWeaponRequirement(caster, sk);
      if (!wReq.ok) {
        window.RuinaAudio.playSE(this.getSystemSe('buzzer'), 60);
        this.showToast(`${caster.name} 需装备具备【${wReq.missingText}】属性的武器才可使用「${cleanName}」。`);
        return;
      }

      // Case 1: Field Switch Skill (灯火 / 萤火 / 烹调 / 调和 / 锻造 / 潜行 / 召唤 等)
      if (sk.type === 3 && sk.switchId > 1) {
        caster.mp = Math.max(0, caster.mp - cost);
        const swId = sk.switchId;
        this.state.switches[swId] = true;
        this._bumpStateVersion();
        window.RuinaAudio.playSE('杺朄1', 65);
        this.renderPartySidebar();
        if (this.activeModalCloseFn) this.activeModalCloseFn(true);
        this._scheduleAutoCheck(40, () => this.handleSwitchItemActivated(swId));
        return;
      }

      // Case 2: Field Healing / Revive / Cure / MP-Share Magic
      const party = this.getPartyActors();
      const targets = sk.scope === 4 ? party : (sk.scope === 2 ? [caster] : [targetActor || party[0]]);
      const canRevive = (sk.stateEffects || []).includes(1);
      const casterSt = this.getActorStats(caster.id);
      const healAmt = sk.power >= 999
        ? 9999
        : Math.max(1, (sk.power || 0) + Math.round((casterSt.spi * (sk.magicalRate || 0)) / 20));

      let anyEffect = false;
      const summaryParts = [];

      for (const t of targets) {
        if (!t) continue;
        const ts = this.getActorStats(t.id);
        if (t.hp <= 0 && !canRevive) continue;

        let changed = false;
        let hpGain = 0;
        let mpGain = 0;
        let curedCount = 0;
        let revived = false;

        if (t.hp <= 0 && canRevive) {
          const newHp = sk.affectHp ? Math.min(ts.maxHp, Math.max(1, healAmt)) : Math.max(1, Math.round(ts.maxHp * 0.25));
          t.hp = newHp;
          hpGain = newHp;
          t.states = (t.states || []).filter((sid) => sid !== 1 && !(sk.stateEffects || []).includes(sid));
          revived = true;
          changed = true;
        } else {
          if (sk.affectHp && t.hp < ts.maxHp) {
            const before = t.hp;
            const cursedHeal = this.hasHealCurse(t);
            const effHeal = cursedHeal ? Math.max(1, Math.round(healAmt * 0.5)) : healAmt;
            t.hp = Math.min(ts.maxHp, t.hp + effHeal);
            hpGain = t.hp - before;
            if (hpGain > 0) changed = true;
          }
          if (sk.affectSp && t.mp < ts.maxMp) {
            const before = t.mp;
            t.mp = Math.min(ts.maxMp, t.mp + healAmt);
            mpGain = t.mp - before;
            if (mpGain > 0) changed = true;
          }
          if (sk.stateEffects && sk.stateEffects.length && t.states && t.states.length) {
            const before = t.states.length;
            t.states = t.states.filter((sid) => !sk.stateEffects.includes(sid));
            curedCount = before - t.states.length;
            if (curedCount > 0) changed = true;
          }
        }

        if (changed) {
          anyEffect = true;
          if (revived) summaryParts.push(`${t.name} 苏醒(+${hpGain} HP)`);
          else if (hpGain > 0 && mpGain > 0) summaryParts.push(`${t.name} +${hpGain} HP/+${mpGain} MP`);
          else if (hpGain > 0) summaryParts.push(`${t.name} +${hpGain} HP`);
          else if (mpGain > 0) summaryParts.push(`${t.name} +${mpGain} MP`);
          else if (curedCount > 0) summaryParts.push(`${t.name} 异常解除`);
        }
      }

      if (!anyEffect) {
        window.RuinaAudio.playSE(this.getSystemSe('buzzer'), 60);
        this.showToast(targets.length === 1 && targets[0].hp <= 0
          ? `${targets[0].name} 已战斗不能，需要苏生魔法。`
          : '目标状态完好，无需施放（未消耗 MP）。');
        return;
      }

      caster.mp = Math.max(0, caster.mp - cost);
      window.RuinaAudio.playSE('夞暅2', 70);
      this.showToast(`${caster.name} 施放了「${cleanName}」：${summaryParts.join('，')}`);
      this.renderPartySidebar();
      this.renderMenuTab('skills', this.modalFocusIdx);
    }

    // ---- HD ANTIQUE PARCHMENT CRAFTING, HANDBOOK, DISH PICKER & TITLE OVERLAYS (Maps 13/14/15/17/18/19/22) ----
    isCraftMap(mapId = this.state ? this.state.mapId : 0) {
      return mapId === 13 || mapId === 14 || mapId === 15 || mapId === 17 || mapId === 18 || mapId === 19 || mapId === 22;
    }

    async runCraftEvent(ev) {
      if (!ev || this._loadingMap || this.interpreter.running || this.battleEngine.active) return;
      const pg = this.interpreter.getActivePage(ev);
      if (!pg || !pg.commands || pg.commands.length <= 1) return;
      const overlay = document.getElementById('craft-overlay');
      const benchBtns = overlay ? Array.from(overlay.querySelectorAll('.cook-bench .craft-pill-btn')) : [];
      benchBtns.forEach((b) => { b.disabled = true; });
      window.RuinaAudio.playSE(this.getSystemSe('decision'), 65);
      try {
        await this.interpreter.runCommands(pg.commands, { eventId: ev.id });
      } finally {
        this.renderCraftWorkshop();
      }
    }

    async triggerCraftExit() {
      if (!this.currentMap || !this.isCraftMap() || this._loadingMap || this.interpreter.running) return;
      const exitId = (this.state.mapId === 13) ? 2 : 3;
      const exitEv = (this.currentMap.events || []).find((e) => e.id === exitId);
      if (exitEv) await this.runCraftEvent(exitEv);
    }

    getCraftFocusTargets() {
      const overlay = document.getElementById('craft-overlay');
      if (!overlay || overlay.classList.contains('hidden')) return [];
      // Put grid cards first so index 0 lands directly on the first recipe/ingredient/book/title,
      // while spatial 2D arrow navigation can seamlessly move up into the cook bench & header buttons!
      const cards = Array.from(overlay.querySelectorAll('.craft-grid .craft-card:not(:disabled)'));
      const benchBtns = Array.from(overlay.querySelectorAll('.cook-bench .craft-pill-btn:not(:disabled)'));
      const headerBtns = Array.from(overlay.querySelectorAll('.craft-header .craft-pill-btn:not(:disabled)'));
      return [...cards, ...benchBtns, ...headerBtns];
    }

    refreshCraftFocus() {
      const overlay = document.getElementById('craft-overlay');
      if (!overlay || overlay.classList.contains('hidden')) return;
      overlay.querySelectorAll('.kb-focus').forEach((el) => el.classList.remove('kb-focus'));
      const targets = this.getCraftFocusTargets();
      if (targets.length === 0) return;
      if (typeof this.craftFocusIdx !== 'number' || Number.isNaN(this.craftFocusIdx)) this.craftFocusIdx = 0;
      this.craftFocusIdx = Math.max(0, Math.min(targets.length - 1, this.craftFocusIdx));
      const el = targets[this.craftFocusIdx];
      el.classList.add('kb-focus');
      el.scrollIntoView({ block: 'nearest' });
    }

    bindCraftFocusSync() {
      const targets = this.getCraftFocusTargets();
      targets.forEach((el, idx) => {
        el.addEventListener('pointerdown', () => {
          this.craftFocusIdx = idx;
          this.refreshCraftFocus();
        });
      });
      this.refreshCraftFocus();
    }

    handleCraftKey(e) {
      if (!this.isCraftMap()) return false;
      const k = e.key;
      if (k === 'Escape' || k === 'x' || k === 'X') {
        e.preventDefault();
        window.RuinaAudio.playSE(this.getSystemSe('cancel'), 60);
        this.triggerCraftExit();
        return true;
      }

      const mapId = this.state ? this.state.mapId : 0;
      const targets = this.getCraftFocusTargets();
      if (targets.length === 0) return true;

      // Tab: quick jump between main action button (e.g. Start Cooking / Craftable Filter) and first card
      if (k === 'Tab') {
        e.preventDefault();
        const overlay = document.getElementById('craft-overlay');
        const primaryBtn = overlay && (overlay.querySelector('.cook-bench .craft-pill-btn.primary') || overlay.querySelector('.craft-header .craft-pill-btn'));
        const primaryIdx = primaryBtn ? targets.indexOf(primaryBtn) : -1;
        if (primaryIdx >= 0 && this.craftFocusIdx !== primaryIdx) {
          this.craftFocusIdx = primaryIdx;
        } else {
          this.craftFocusIdx = 0;
        }
        window.RuinaAudio.playSE(this.getSystemSe('cursor'), 50);
        this.refreshCraftFocus();
        return true;
      }

      // Q / E quick filter toggle on Alchemy/Forging (Maps 14/15/19) & Handbook (Map 17)
      if (k === 'q' || k === 'Q' || k === 'e' || k === 'E') {
        if (mapId === 14 || mapId === 15 || mapId === 19) {
          e.preventDefault();
          this.craftOnlyCraftable = !this.craftOnlyCraftable;
          this.craftFocusIdx = 0;
          window.RuinaAudio.playSE(this.getSystemSe('cursor'), 50);
          this.renderCraftWorkshop();
          return true;
        }
        if (mapId === 17) {
          e.preventDefault();
          const cats = ['all', 'guide', 'lore', 'note'];
          const delta = (k === 'q' || k === 'Q') ? -1 : 1;
          const ci = (cats.indexOf(this.handbookCat || 'all') + delta + cats.length) % cats.length;
          this.handbookCat = cats[ci];
          this.craftFocusIdx = 0;
          window.RuinaAudio.playSE(this.getSystemSe('cursor'), 50);
          this.renderCraftWorkshop();
          return true;
        }
      }

      const dirMap = {
        ArrowUp: 'up', w: 'up', W: 'up',
        ArrowDown: 'down', s: 'down', S: 'down',
        ArrowLeft: 'left', a: 'left', A: 'left',
        ArrowRight: 'right', d: 'right', D: 'right'
      };
      const dir = dirMap[k];
      if (dir) {
        e.preventDefault();
        this.craftFocusIdx = Math.max(0, Math.min(targets.length - 1, this.craftFocusIdx || 0));
        const nextIdx = this.findSpatialNext(targets, this.craftFocusIdx, dir);
        if (nextIdx >= 0 && nextIdx !== this.craftFocusIdx) {
          this.craftFocusIdx = nextIdx;
          window.RuinaAudio.playSE(this.getSystemSe('cursor'), 50);
          this.refreshCraftFocus();
        }
        return true;
      }

      if (k === 'Enter' || k === ' ' || k === 'z' || k === 'Z') {
        e.preventDefault();
        this.craftFocusIdx = Math.max(0, Math.min(targets.length - 1, this.craftFocusIdx || 0));
        const cur = targets[this.craftFocusIdx];
        if (cur) cur.click();
        return true;
      }
      return false;
    }

    renderCraftWorkshop() {
      const overlay = document.getElementById('craft-overlay');
      if (!overlay) return;
      const mapId = this.state ? this.state.mapId : 0;
      if (!this.currentMap || !this.isCraftMap(mapId)) {
        overlay.classList.add('hidden');
        overlay.innerHTML = '';
        this._lastCraftMapId = 0;
        return;
      }
      if (this._lastCraftMapId !== mapId) {
        this._lastCraftMapId = mapId;
        this.craftFocusIdx = 0;
      }

      const prevGrid = overlay.querySelector('.craft-grid');
      const prevScroll = prevGrid ? prevGrid.scrollTop : 0;
      overlay.classList.remove('hidden');
      overlay.innerHTML = '';

      const META = {
        13: { title: '烹调工坊', sub: '选择 1～2 种食材自由搭配，随后点击「开始烹调」制作美味料理（100% 沿用原版料理判定）', exitId: 2, helpId: 113, exitLabel: '✕ 离开工坊' },
        14: { title: '武器锻造工坊', sub: '消费收集到的矿石与素材，亲手打造武器（绿框为当前材料充足的可制作配方）', exitId: 3, helpId: 4, exitLabel: '✕ 离开工坊' },
        15: { title: '防具锻造工坊', sub: '消费皮革、矿石与布料，亲手打造护甲与盾牌（绿框为当前材料充足的可制作配方）', exitId: 3, helpId: 4, exitLabel: '✕ 离开工坊' },
        17: { title: '冒险手册 · 典籍与手记', sub: '收录旅途中发现的指南、史书、神话、碑文与笔记（点击任意篇目即可清晰阅读原文）', exitId: 3, helpId: 4, exitLabel: '✕ 合上手册' },
        18: { title: '选择料理与食物', sub: '从行囊中挑选一份合适的料理或食物献上（100% 沿用原版剧情判定）', exitId: 3, helpId: 4, exitLabel: '✕ 取消选择' },
        19: { title: '炼金调和工坊', sub: '调配回复药、秘药、战术投掷道具与护身符（绿框为当前材料充足的可制作配方）', exitId: 3, helpId: 4, exitLabel: '✕ 离开工坊' },
        22: { title: '称号与 SP 修行', sub: `持有 SP：${this.state.variables[26] || 0} 点 ｜ ★称号之证 ×${this.getItemCount(201)} ｜ ★熟练之证 ×${this.getItemCount(202)}（习得新称号需对应之证 + SP，升级已习得称号仅需 SP）`, exitId: 3, helpId: 4, exitLabel: '✕ 结束修行' }
      };
      const meta = META[mapId] || META[19];
      const events = this.currentMap.events || [];
      const findEv = (id) => events.find((e) => e.id === id);

      // Header bar
      const header = document.createElement('div');
      header.className = 'craft-header';
      const titleGroup = document.createElement('div');
      titleGroup.className = 'craft-title-group';
      titleGroup.innerHTML = `<div class="craft-title">❖ ${meta.title}</div><div class="craft-subtitle">${meta.sub}</div>`;
      header.appendChild(titleGroup);

      const actions = document.createElement('div');
      actions.className = 'craft-header-actions';

      // Help button
      const helpEv = findEv(meta.helpId);
      if (helpEv) {
        const helpBtn = document.createElement('button');
        helpBtn.className = 'craft-pill-btn';
        helpBtn.textContent = '? 说明';
        helpBtn.onclick = () => this.runCraftEvent(helpEv);
        actions.appendChild(helpBtn);
      }

      // Exit button
      const exitBtn = document.createElement('button');
      exitBtn.className = 'craft-pill-btn danger';
      exitBtn.textContent = meta.exitLabel || '✕ 返回';
      exitBtn.onclick = () => this.triggerCraftExit();
      actions.appendChild(exitBtn);
      header.appendChild(actions);
      overlay.appendChild(header);

      // ---- MODE 0: ADVENTURE HANDBOOK / LORE LIBRARY (Map 17) ----
      if (mapId === 17) {
        const BOOK_META = {
          12: { title: '冒险者入门指南', cat: 'guide', tag: '指南' },
          5:  { title: '旅人的手记', cat: 'guide', tag: '手记' },
          7:  { title: '纳里斯与纳姆里斯', cat: 'lore', tag: '传说' },
          8:  { title: '拉格的事迹', cat: 'lore', tag: '传说' },
          9:  { title: '达玛迪乌斯传', cat: 'lore', tag: '传记' },
          10: { title: '伯兰梅亚的魔女', cat: 'lore', tag: '传说' },
          11: { title: '柯·罗·摩', cat: 'lore', tag: '传说' },
          13: { title: '皇帝的手记', cat: 'guide', tag: '手记' },
          14: { title: '妖精王口述记录', cat: 'guide', tag: '手记' },
          164:{ title: '幻之都巫女口述记录', cat: 'guide', tag: '手记' },
          15: { title: '塔之王国年鉴', cat: 'lore', tag: '史书' },
          21: { title: '闻名世界之剑', cat: 'lore', tag: '典籍' },
          22: { title: '大河教典', cat: 'lore', tag: '典籍' },
          23: { title: '霍尔姆的传说', cat: 'lore', tag: '传说' },
          24: { title: '河姑娘', cat: 'lore', tag: '传说' },
          25: { title: '无限宫的幻视者', cat: 'lore', tag: '典籍' },
          26: { title: '大恐怖的预言', cat: 'lore', tag: '预言' },
          27: { title: '墓室壁画上的铭文', cat: 'note', tag: '碑文' },
          28: { title: '世界历史概要', cat: 'lore', tag: '史书' },
          160:{ title: '世界地图', cat: 'guide', tag: '地图' },
          17: { title: '『键之书』（完全形态）', cat: 'lore', tag: '秘典' },
          114:{ title: '键之书 · 上', cat: 'lore', tag: '秘典' },
          145:{ title: '键之书 · 下', cat: 'lore', tag: '秘典' },
          45: { title: '阿尔凯亚编年史 · 上', cat: 'lore', tag: '史书' },
          46: { title: '阿尔凯亚编年史 · 下', cat: 'lore', tag: '史书' },
          29: { title: '神话全集 · 第 1 卷', cat: 'lore', tag: '神话' },
          6:  { title: '神话全集 · 第 2 卷', cat: 'lore', tag: '神话' },
          142:{ title: '神话全集 · 第 3 卷', cat: 'lore', tag: '神话' },
          143:{ title: '神话全集 · 第 4 卷', cat: 'lore', tag: '神话' },
          136:{ title: '废都物语 · 第一卷', cat: 'lore', tag: '古籍' },
          137:{ title: '废都物语 · 第二卷', cat: 'lore', tag: '古籍' },
          139:{ title: '废都物语 · 第三卷', cat: 'lore', tag: '古籍' },
          140:{ title: '废都物语 · 第四卷', cat: 'lore', tag: '古籍' },
          141:{ title: '废都物语 · 第五卷', cat: 'lore', tag: '古籍' },
          51: { title: '藏宝线索 · 其一（方尖塔）', cat: 'note', tag: '线索' },
          52: { title: '藏宝线索 · 其二（龙骨）', cat: 'note', tag: '线索' },
          53: { title: '藏宝线索 · 其三（古树）', cat: 'note', tag: '线索' },
          54: { title: '藏宝线索 · 其四（七腿一角）', cat: 'note', tag: '线索' },
          55: { title: '藏宝线索 · 其五（人头岩）', cat: 'note', tag: '线索' },
          56: { title: '矮人族的笔记', cat: 'note', tag: '笔记' },
          57: { title: '寺院的笔记', cat: 'note', tag: '笔记' },
          150:{ title: '妖精族的笔记', cat: 'note', tag: '笔记' },
          146:{ title: '狄尼洛斯的委托笔记', cat: 'note', tag: '委托' },
          159:{ title: '梅罗达克的信', cat: 'note', tag: '信件' },
          151:{ title: '瀑布洞窟的碑文', cat: 'note', tag: '碑文' },
          152:{ title: '龙之塔上层的碑文', cat: 'note', tag: '碑文' },
          153:{ title: '宫殿墙壁的探索者留言', cat: 'note', tag: '碑文' },
          154:{ title: '宫殿研究室的魔术师手记', cat: 'note', tag: '碑文' },
          155:{ title: '宫殿大厅的残存铭文', cat: 'note', tag: '碑文' },
          156:{ title: '宫殿房间的遗留手记', cat: 'note', tag: '碑文' },
          157:{ title: '古代陵墓墙壁铭文', cat: 'note', tag: '碑文' },
          158:{ title: '古代陵墓深处铭文', cat: 'note', tag: '碑文' },
          172:{ title: '冒险小提示（4 篇）', cat: 'guide', tag: '提示' },
          173:{ title: '废都物语 · 特别篇', cat: 'guide', tag: '特典' },
          175:{ title: 'Ruina 废都物语 · 后记', cat: 'guide', tag: '特典' },
          174:{ title: '画廊与人物设定鉴赏', cat: 'guide', tag: '鉴赏' }
        };
        for (let i = 0; i < 15; i++) {
          BOOK_META[30 + i] = { title: `神帝记 · 第 ${i + 1} 章`, cat: 'lore', tag: '神帝记' };
        }

        const unlocked = [];
        for (const ev of events) {
          if (ev.id === 3 || ev.id === 4) continue;
          const pg = this.interpreter.getActivePage(ev);
          if (!pg || pg.trigger !== 0 || !pg.commands || pg.commands.length <= 1) continue;
          const firstMsg = pg.commands.find((c) => c.code === 10110 || c.code === 10140);
          if (!firstMsg) continue;

          const bm = BOOK_META[ev.id];
          let title = bm ? bm.title : '';
          let cat = bm ? bm.cat : 'lore';
          let tag = bm ? bm.tag : '典籍';
          const preview = this.formatRmText(firstMsg.str || '').replace(/\\[Cc]\[\d+\]/g, '').replace(/\s+/g, ' ').trim();
          if (!title) {
            title = preview.replace(/[～~]/g, '').slice(0, 18) || `文献 #${ev.id}`;
          }
          unlocked.push({ ev, title, cat, tag, preview });
        }

        // Order nicely: Guide first, then Lore, then Notes
        const catOrder = { guide: 0, lore: 1, note: 2 };
        unlocked.sort((a, b) => (catOrder[a.cat] - catOrder[b.cat]) || (a.ev.id - b.ev.id));

        if (!this.handbookCat) this.handbookCat = 'all';
        const cats = [
          { key: 'all', label: `全部已收录 (${unlocked.length})` },
          { key: 'guide', label: `指南与手记 (${unlocked.filter((u) => u.cat === 'guide').length})` },
          { key: 'lore', label: `史书与神话 (${unlocked.filter((u) => u.cat === 'lore').length})` },
          { key: 'note', label: `碑文与线索 (${unlocked.filter((u) => u.cat === 'note').length})` }
        ];
        cats.slice().reverse().forEach((c) => {
          const b = document.createElement('button');
          b.className = 'craft-pill-btn' + (this.handbookCat === c.key ? ' active' : '');
          b.textContent = c.label;
          b.onclick = () => {
            if (this.interpreter.running || this.battleEngine.active || this._loadingMap) return;
            this.handbookCat = c.key;
            this.renderCraftWorkshop();
          };
          actions.insertBefore(b, actions.firstChild);
        });

        const shown = this.handbookCat === 'all' ? unlocked : unlocked.filter((u) => u.cat === this.handbookCat);
        const grid = document.createElement('div');
        grid.className = 'craft-grid';
        if (shown.length === 0) {
          grid.innerHTML = '<div class="modal-desc empty-note">该分类下尚未收录任何典籍或线索，在城镇与遗迹探索中会自动记入。</div>';
        } else {
          shown.forEach((b) => {
            const card = document.createElement('button');
            card.className = 'craft-card craftable';
            card.innerHTML = `
              <div class="craft-card-head">
                <span>❦ ${b.title}</span>
                <span class="craft-owned-badge">${b.tag}</span>
              </div>
              <div class="craft-card-desc">${b.preview.slice(0, 48)}${b.preview.length > 48 ? '…' : ''}</div>
            `;
            card.onclick = () => this.runCraftEvent(b.ev);
            grid.appendChild(card);
          });
        }
        overlay.appendChild(grid);
        grid.scrollTop = prevScroll;
        this.bindCraftFocusSync();
        return;
      }

      // ---- MODE 0C: DISH / FOOD OFFERING PICKER (Map 18) ----
      if (mapId === 18) {
        const grid = document.createElement('div');
        grid.className = 'craft-grid';
        let count = 0;
        for (const ev of events) {
          if (ev.id <= 5) continue;
          const pg = this.interpreter.getActivePage(ev);
          if (!pg || pg.trigger !== 0 || pg.characterName !== '攑搒僉儍儔僋僞乕') continue;
          const itemId = (pg.condition && (pg.condition.flags & 8)) ? pg.condition.itemId : 0;
          if (!itemId) continue;
          const it = this._dbGet('items', itemId);
          if (!it || !it.name) continue;
          const owned = this.getItemCount(itemId);
          if (owned <= 0) continue;
          const cleanName = this.formatDisplayName(it.name);
          const card = document.createElement('button');
          card.className = 'craft-card craftable';
          card.innerHTML = `
            <div class="craft-card-head">
              <span>✿ ${cleanName}</span>
              <span class="craft-owned-badge">持有 ×${owned}</span>
            </div>
            <div class="craft-card-desc">${it.description || '美味的食物或料理'}</div>
          `;
          card.onclick = () => this.runCraftEvent(ev);
          grid.appendChild(card);
          count++;
        }
        if (count === 0) {
          grid.innerHTML = '<div class="modal-desc empty-note">行囊中目前没有可选择的食物或料理。请点击右上角「取消选择」返回。</div>';
        }
        overlay.appendChild(grid);
        grid.scrollTop = prevScroll;
        this.bindCraftFocusSync();
        return;
      }

      // ---- MODE 0B: TITLE & SP TRAINING (Map 22) ----
      if (mapId === 22) {
        const sp = this.state.variables[26] || 0;
        const cert1 = this.getItemCount(201); // ★称号之证 (基础称号)
        const cert2 = this.getItemCount(202); // ★熟练之证 (高级称号)
        const protagId = (this.state.party || []).find((id) => id >= 1 && id <= 4) || this.state.variables[2] || 1;
        const protagIdx = Math.max(0, Math.min(3, protagId - 1));

        const parseTitleCost = (p1) => {
          const cmds = (p1 && p1.commands) || [];
          const spVals = [];
          const adaptLines = [];
          for (const c of cmds) {
            if (c.code === 10110 && c.str && c.str.includes('适应性')) {
              adaptLines.push(this.formatRmText(c.str));
            }
            if (c.code === 10220 && c.params && c.params[1] === 99 && c.params[4] === 0) {
              spVals.push(c.params[5] || 2);
            }
          }
          const cost = spVals[protagIdx] !== undefined ? spVals[protagIdx] : (spVals[0] || 2);
          const adaptRaw = adaptLines[protagIdx] || adaptLines[0] || '';
          const m = adaptRaw.match(/适应性[：:]\s*([^\s　]+)/);
          return { cost, adapt: m ? m[1] : '' };
        };

        if (cert1 === 0 && cert2 === 0) {
          const notice = document.createElement('div');
          notice.className = 'craft-notice-banner';
          notice.innerHTML = `<strong>❖ 尚未持有「★称号之证」：</strong>在原版规则中，习得新称号需同时消耗 <strong>★称号之证 ×1</strong>（高级称号需 <strong>★熟练之证 ×1</strong>）与对应 <strong>SP</strong>；已习得的称号后续只需 SP 即可升级至 Lv.5。<br/>首枚「★称号之证」隐藏在 <strong>瀑布洞窟 · 地底湖</strong>（挑战强敌或探索遗迹宝箱），取得后即可在此解锁转职！以下为当前主角的各基础称号预览与所需 SP：`;
          overlay.appendChild(notice);
        }

        const grid = document.createElement('div');
        grid.className = 'craft-grid';
        let count = 0;

        for (const ev of events) {
          if (ev.id <= 6 || ev.id > 26) continue;
          const p1 = ev.pages && ev.pages[0];
          const p2 = ev.pages && ev.pages[1];
          const p3 = ev.pages && ev.pages[2];
          if (!p1 || !p2) continue;

          const reqItem = (p2.condition && (p2.condition.flags & 8)) ? p2.condition.itemId : 201;
          const isAdvanced = reqItem === 202;
          const pg = this.interpreter.getActivePage(ev);
          const isUnlocked = !!(pg && pg.trigger === 0 && pg.characterName === '攑搒僉儍儔僋僞乕');
          const lvVarId = (p3 && p3.condition && p3.condition.varId > 1) ? p3.condition.varId : 0;
          const curLv = lvVarId ? (this.state.variables[lvVarId] || 0) : 0;

          // Always show unlocked/owned titles; also show Basic Titles as clear dimmed previews if player has no ★称号之证 yet
          if (!isUnlocked && isAdvanced) continue;

          const nameCmd = (p1.commands || []).find((c) => c.code === 10610 && c.params && c.params[0] === 96);
          const titleName = (nameCmd && nameCmd.str) || ev.name;
          const descLines = (p2.commands || []).filter((c) => c.code === 20110).map((c) => this.formatRmText(c.str || '').replace(/\\[Cc]\[\d+\]/g, '').trim()).filter(Boolean);
          const desc = descLines.join(' ') || '消耗 SP 修行并掌握该称号的技艺。';
          const { cost, adapt } = parseTitleCost(p1);
          const certName = isAdvanced ? '★熟练之证' : '★称号之证';
          const canAfford = isUnlocked && sp >= cost && curLv < 5;

          const card = document.createElement('button');
          card.className = 'craft-card' + (canAfford ? ' craftable' : (!isUnlocked ? ' empty' : ''));
          let badgeText = '';
          if (curLv >= 5) badgeText = 'Lv.5 极意';
          else if (curLv > 0) badgeText = `Lv.${curLv} · 升级 ${cost} SP`;
          else if (isUnlocked) badgeText = `可习得 · ${cost} SP`;
          else badgeText = `需 ${certName} + ${cost} SP`;

          card.innerHTML = `
            <div class="craft-card-head">
              <span>⚔ ${titleName}${adapt ? ` <small class="ink-dim">(${adapt})</small>` : ''}</span>
              <span class="craft-owned-badge">${badgeText}</span>
            </div>
            <div class="craft-card-desc">${desc}</div>
          `;
          if (isUnlocked) {
            card.onclick = () => this.runCraftEvent(ev);
          } else {
            card.onclick = () => {
              if (this.interpreter.running || this.battleEngine.active || this._loadingMap) return;
              window.RuinaAudio.playSE(this.getSystemSe('buzzer'), 60);
              this.showToast(`习得「${titleName}」需要 ${certName} ×1 与 ${cost} 点 SP（可在瀑布洞窟地底湖或遗迹取得）`);
            };
          }
          grid.appendChild(card);
          count++;
        }

        if (count === 0) {
          grid.innerHTML = '<div class="modal-desc empty-note">当前尚无可修行的称号。请先在瀑布洞窟地底湖或遗迹中取得「★称号之证」与 SP。</div>';
        }
        overlay.appendChild(grid);
        grid.scrollTop = prevScroll;
        this.bindCraftFocusSync();
        return;
      }

      // ---- MODE 1: COOKING WORKSHOP (Map 13) ----
      if (mapId === 13) {
        const mat1Id = this.state.variables[171] || 1;
        const mat2Id = this.state.variables[172] || 1;
        const itemNameById = (id, fallbackActorId) => {
          if (id > 1) {
            const it = this._dbGet('items', id);
            if (it && it.name) return this.formatDisplayName(it.name);
          }
          const a = this.state.actors[fallbackActorId];
          return (a && a.name && a.name !== '----') ? a.name : '未选择';
        };

        const bench = document.createElement('div');
        bench.className = 'cook-bench';
        const slots = document.createElement('div');
        slots.className = 'cook-slots';
        slots.innerHTML = `
          <div class="cook-slot ${mat1Id > 1 ? 'filled' : ''}"><small>食材 1</small>${itemNameById(mat1Id, 75)}</div>
          <span class="ink-accent">＋</span>
          <div class="cook-slot ${mat2Id > 1 ? 'filled' : ''}"><small>食材 2（可选）</small>${itemNameById(mat2Id, 76)}</div>
        `;
        bench.appendChild(slots);

        const benchBtns = document.createElement('div');
        benchBtns.className = 'craft-header-actions';
        const resetBtn = document.createElement('button');
        resetBtn.className = 'craft-pill-btn';
        resetBtn.textContent = '↺ 重选食材';
        resetBtn.disabled = !!this.interpreter.running;
        resetBtn.onclick = () => {
          if (this.interpreter.running || this.battleEngine.active || this._loadingMap) return;
          this.state.variables[171] = 1;
          this.state.variables[172] = 1;
          this.state.variables[173] = 0;
          [75, 76, 77].forEach((aid) => { if (this.state.actors[aid]) this.state.actors[aid].name = '----'; });
          [98, 99].forEach((aid) => { if (this.state.actors[aid]) this.state.actors[aid].name = ''; });
          window.RuinaAudio.playSE(this.getSystemSe('cancel'), 60);
          this.renderCraftWorkshop();
        };
        const cookBtn = document.createElement('button');
        cookBtn.className = 'craft-pill-btn primary';
        cookBtn.textContent = '开始烹调（决定）';
        cookBtn.onclick = () => {
          const judgeEv = findEv(1);
          if (judgeEv) this.runCraftEvent(judgeEv);
        };
        benchBtns.appendChild(resetBtn);
        benchBtns.appendChild(cookBtn);
        bench.appendChild(benchBtns);
        overlay.appendChild(bench);

        const grid = document.createElement('div');
        grid.className = 'craft-grid';
        for (const ev of events) {
          const pg = this.interpreter.getActivePage(ev);
          if (!pg || pg.trigger !== 0 || pg.characterName !== '攑搒僉儍儔僋僞乕') continue;
          const itemCmd = (pg.commands || []).find((c) => c.code === 10220 && c.params && c.params[4] === 4);
          if (!itemCmd) continue;
          const itemId = itemCmd.params[5];
          const it = this._dbGet('items', itemId);
          if (!it || !it.name) continue;
          const owned = this.state.items[itemId] || 0;
          if (it.name.includes('ボツ') && owned <= 0) continue;

          const card = document.createElement('button');
          card.className = 'craft-card' + (owned > 0 ? ' craftable' : ' empty');
          const cleanName = this.formatDisplayName(it.name);
          card.innerHTML = `
            <div class="craft-card-head">
              <span>${cleanName}</span>
              <span class="craft-owned-badge">持有 ×${owned}</span>
            </div>
            <div class="craft-card-desc">${it.description || '料理食材'}</div>
          `;
          card.onclick = () => this.runCraftEvent(ev);
          grid.appendChild(card);
        }
        overlay.appendChild(grid);
        grid.scrollTop = prevScroll;
        this.bindCraftFocusSync();
        return;
      }

      // ---- MODE 2: ALCHEMY (Map 19) & FORGING (Maps 14 / 15) ----
      const recipes = [];
      for (const ev of events) {
        const pg = this.interpreter.getActivePage(ev);
        if (!pg || pg.trigger !== 0 || pg.characterName !== '攑搒僉儍儔僋僞乕') continue;
        const cmds = pg.commands || [];
        const gainCmd = cmds.find((c) => c.code === 10320 && c.params && c.params[0] === 0);
        if (!gainCmd) continue;
        const outId = gainCmd.params[2];
        const outItem = this._dbGet('items', outId);
        if (!outItem || !outItem.name) continue;

        const costMap = new Map();
        for (const c of cmds) {
          if (c.code === 10320 && c.params && c.params[0] === 1) {
            const mid = c.params[2];
            const qty = Math.max(1, c.params[4] || 1);
            costMap.set(mid, (costMap.get(mid) || 0) + qty);
          }
        }
        const costs = Array.from(costMap.entries()).map(([mid, need]) => {
          const mit = this._dbGet('items', mid);
          return {
            id: mid,
            name: mit ? this.formatDisplayName(mit.name) : `素材#${mid}`,
            need,
            have: this.state.items[mid] || 0
          };
        });
        const canCraft = costs.length > 0 && costs.every((c) => c.have >= c.need);
        recipes.push({ ev, outItem, outId, owned: this.state.items[outId] || 0, costs, canCraft });
      }

      const craftableCount = recipes.filter((r) => r.canCraft).length;
      const filterAllBtn = document.createElement('button');
      filterAllBtn.className = 'craft-pill-btn' + (!this.craftOnlyCraftable ? ' active' : '');
      filterAllBtn.textContent = `全部配方 (${recipes.length})`;
      filterAllBtn.onclick = () => {
        if (this.interpreter.running || this.battleEngine.active || this._loadingMap) return;
        this.craftOnlyCraftable = false;
        this.renderCraftWorkshop();
      };

      const filterReadyBtn = document.createElement('button');
      filterReadyBtn.className = 'craft-pill-btn' + (this.craftOnlyCraftable ? ' active' : '');
      filterReadyBtn.textContent = `✓ 当前可制作 (${craftableCount})`;
      filterReadyBtn.onclick = () => {
        if (this.interpreter.running || this.battleEngine.active || this._loadingMap) return;
        this.craftOnlyCraftable = true;
        this.renderCraftWorkshop();
      };

      actions.insertBefore(filterReadyBtn, actions.firstChild);
      actions.insertBefore(filterAllBtn, actions.firstChild);

      const shown = this.craftOnlyCraftable ? recipes.filter((r) => r.canCraft) : recipes;
      const grid = document.createElement('div');
      grid.className = 'craft-grid';

      if (shown.length === 0) {
        grid.innerHTML = '<div class="modal-desc empty-note">当前行囊材料暂不足以制作任何配方，点击「全部配方」可查看所需素材。</div>';
      } else {
        shown.forEach((r) => {
          const card = document.createElement('button');
          card.className = 'craft-card' + (r.canCraft ? ' craftable' : '');
          const cleanName = this.formatDisplayName(r.outItem.name);
          const fmtCraftStat = (lbl, v) => `${lbl}${v > 0 ? '+' + v : v}`;
          const statBits = [];
          if (r.outItem.atkPoints1) statBits.push(fmtCraftStat('攻', r.outItem.atkPoints1));
          if (r.outItem.defPoints1) statBits.push(fmtCraftStat('防', r.outItem.defPoints1));
          if (r.outItem.spiPoints1) statBits.push(fmtCraftStat('精', r.outItem.spiPoints1));
          if (r.outItem.agiPoints1) statBits.push(fmtCraftStat('敏', r.outItem.agiPoints1));
          const statStr = statBits.length ? `【${statBits.join(' ')}】 ` : '';
          const matsHtml = r.costs.map((c) => {
            const ok = c.have >= c.need;
            return `<span class="craft-mat-pill ${ok ? 'ok' : ''}">${c.name} ${c.have}/${c.need}</span>`;
          }).join('');

          card.innerHTML = `
            <div class="craft-card-head">
              <span>${cleanName}</span>
              <span class="craft-owned-badge">已有 ×${r.owned}</span>
            </div>
            <div class="craft-card-desc">${statStr}${r.outItem.description || '工坊制成品'}</div>
            <div class="craft-mats">${matsHtml}</div>
          `;
          card.onclick = () => this.runCraftEvent(r.ev);
          grid.appendChild(card);
        });
      }

      overlay.appendChild(grid);
      grid.scrollTop = prevScroll;
      this.bindCraftFocusSync();
    }

    // ---- SHOP LEDGER ----
    openShop(itemIds, shopType = 0) {
      const modal = document.getElementById('shop-modal');
      modal.classList.remove('hidden');
      this.activeModal = 'shop';
      this.shopType = shopType || 0;
      this.shopTab = this.shopType === 2 ? 'sell' : 'buy';
      this.modalFocusIdx = 0;

      const buyTabBtn = document.querySelector('#shop-tabs .tab-btn[data-tab="buy"]');
      const sellTabBtn = document.querySelector('#shop-tabs .tab-btn[data-tab="sell"]');
      if (buyTabBtn) buyTabBtn.classList.toggle('hidden', this.shopType === 2);
      if (sellTabBtn) sellTabBtn.classList.toggle('hidden', this.shopType === 1);

      const render = () => {
        document.getElementById('shop-gold').textContent = String(this.state.gold);
        document.querySelectorAll('#shop-tabs .tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === this.shopTab));
        const body = document.getElementById('shop-body');
        body.innerHTML = '';
        const grid = document.createElement('div');
        grid.className = 'item-grid';
        if (this.shopTab === 'buy') {
          itemIds.forEach((iid) => {
            const it = this._dbGet('items', iid);
            if (!it) return;
            const cleanName = this.formatDisplayName(it.name);
            const owned = this.getItemCount(it.id);
            const atMax = owned >= 99;
            const card = document.createElement('div');
            card.className = 'item-card';
            card.innerHTML = `<div class="item-card-head"><span>${cleanName}${owned > 0 ? ` <small class="shop-owned">（已有 ${owned}）</small>` : ''}</span><span>${it.price} G</span></div><div class="item-card-desc">${it.description || ''}</div>`;
            const btn = document.createElement('button');
            btn.className = 'chip-btn';
            btn.textContent = atMax ? '持有已达上限 (99)' : '购入 1 件';
            btn.disabled = atMax || this.state.gold < it.price;
            btn.onclick = () => {
              this.focusModalElement(btn);
              if (this.getItemCount(it.id) >= 99) {
                window.RuinaAudio.playSE(this.getSystemSe('buzzer'), 65);
                this.showToast(`${cleanName} 持有数已达上限（99）！`);
                render();
                return;
              }
              if (this.state.gold < it.price) {
                window.RuinaAudio.playSE(this.getSystemSe('buzzer'), 65);
                this.showToast('金币不足！');
                return;
              }
              this.state.gold -= it.price;
              this.changeItem(it.id, 1);
              window.RuinaAudio.playSE(this.getSystemSe('decision'), 70);
              this.showToast(`购入了 ${cleanName}`);
              this.renderPartySidebar();
              render();
            };
            card.appendChild(btn);
            grid.appendChild(card);
          });
        } else {
          Object.entries(this.state.items).filter(([, c]) => c > 0).forEach(([idStr, cnt]) => {
            const it = this._dbGet('items', Number(idStr));
            if (!it || it.price <= 0) return;
            const cleanName = this.formatDisplayName(it.name);
            const sellPrice = Math.max(1, Math.floor(it.price / 2));
            const card = document.createElement('div');
            card.className = 'item-card';
            card.innerHTML = `<div class="item-card-head"><span>${cleanName} ×${cnt}</span><span>售 ${sellPrice} G</span></div><div class="item-card-desc">${it.description || ''}</div>`;
            const btn = document.createElement('button');
            btn.className = 'chip-btn';
            btn.textContent = '出售 1 件';
            btn.onclick = () => {
              this.focusModalElement(btn);
              this.changeItem(it.id, -1);
              this.state.gold += sellPrice;
              window.RuinaAudio.playSE(this.getSystemSe('decision'), 70);
              this.renderPartySidebar();
              render();
            };
            card.appendChild(btn);
            grid.appendChild(card);
          });
        }
        body.appendChild(grid);
        this.refreshModalFocus();
      };
      this.shopRenderFn = render;

      document.querySelectorAll('#shop-tabs .tab-btn').forEach((b) => {
        b.onclick = () => {
          if (b.classList.contains('hidden')) return;
          if (this.shopType === 1 && b.dataset.tab === 'sell') return;
          if (this.shopType === 2 && b.dataset.tab === 'buy') return;
          this.shopTab = b.dataset.tab;
          this.modalFocusIdx = 0;
          render();
        };
      });
      render();

      return new Promise((resolve) => {
        let closed = false;
        const close = () => {
          if (closed) return;
          closed = true;
          modal.classList.add('hidden');
          if (this.activeModal === 'shop') this.activeModal = null;
          if (this.activeModalCloseFn === close) this.activeModalCloseFn = null;
          this.shopRenderFn = null;
          this.shopType = 0;
          if (buyTabBtn) buyTabBtn.classList.remove('hidden');
          if (sellTabBtn) sellTabBtn.classList.remove('hidden');
          resolve();
        };
        this.activeModalCloseFn = close;
        document.getElementById('btn-close-shop').onclick = () => close();
      });
    }

    parseSaveTimestamp(meta) {
      if (!meta) return 0;
      if (typeof meta.savedAtMs === 'number' && Number.isFinite(meta.savedAtMs) && meta.savedAtMs > 0) {
        return meta.savedAtMs;
      }
      if (typeof meta.savedAt === 'string' && meta.savedAt.trim()) {
        const m = meta.savedAt.match(/(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})[^\d]+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?/);
        if (m) {
          let hr = parseInt(m[4], 10);
          if ((meta.savedAt.includes('下午') || /PM/i.test(meta.savedAt)) && hr < 12) hr += 12;
          else if ((meta.savedAt.includes('上午') || /AM/i.test(meta.savedAt)) && hr === 12) hr = 0;
          return new Date(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10), hr, parseInt(m[5], 10), parseInt(m[6] || '0', 10)).getTime();
        }
        const parsed = Date.parse(meta.savedAt);
        if (!Number.isNaN(parsed)) return parsed;
      }
      return 0;
    }

    // ---- SAVE / LOAD BOOKMARKS ----
    nativeSaveBridge() {
      return !!(window.AndroidApp && typeof window.AndroidApp.readSave === 'function');
    }

    readNativeSave(slot) {
      if (!this.nativeSaveBridge()) return null;
      try {
        const raw = window.AndroidApp.readSave(slot);
        return (typeof raw === 'string' && raw.length > 0) ? raw : null;
      } catch (_) { return null; }
    }

    writeNativeSave(slot, json) {
      if (!this.nativeSaveBridge() || typeof json !== 'string') return false;
      try { return !!window.AndroidApp.writeSave(slot, json); } catch (_) { return false; }
    }

    isValidSaveRecord(data) {
      return !!(data && typeof data === 'object' && data.meta && typeof data.meta === 'object' &&
        data.state && typeof data.state === 'object');
    }

    deleteSaveSlot(slot) {
      let localOk = true;
      try { localStorage.removeItem(SAVE_KEY_PREFIX + slot); } catch (_) { localOk = false; }
      let fileOk = true;
      if (this.nativeSaveBridge() && typeof window.AndroidApp.deleteSave === 'function') {
        try { fileOk = !!window.AndroidApp.deleteSave(slot); } catch (_) { fileOk = false; }
      }
      if (window.RuinaAudio) window.RuinaAudio.playSE(this.getSystemSe('decision'), 70);
      const ok = localOk && fileOk;
      this.showToast(ok ? `已删除手记 ${slot}` : `手记 ${slot} 已清除（部分存储删除失败）`);
      return ok;
    }

    readSlotRecord(slot) {
      const nativeRaw = this.readNativeSave(slot);
      let localRaw = null;
      try { localRaw = localStorage.getItem(SAVE_KEY_PREFIX + slot); } catch (_) { localRaw = null; }
      let data = null;
      let fromNative = false;
      if (nativeRaw) {
        try {
          const parsed = JSON.parse(nativeRaw);
          if (this.isValidSaveRecord(parsed)) { data = parsed; fromNative = true; }
        } catch (_) {}
      }
      if (!data && localRaw) {
        try {
          const parsed = JSON.parse(localRaw);
          if (this.isValidSaveRecord(parsed)) data = parsed;
        } catch (_) {}
      }
      if (data && !fromNative && this.nativeSaveBridge()) {
        try { this.writeNativeSave(slot, JSON.stringify(data)); } catch (_) {}
      }
      return data;
    }

    collectSaveSlots() {
      const slots = {};
      for (let i = 1; i <= 8; i++) {
        const data = this.readSlotRecord(i);
        if (data) slots[String(i)] = data;
      }
      return slots;
    }

    _saveFlowBlocked() {
      if (this.activeModal) {
        this.showToast('请先关闭当前窗口');
        return true;
      }
      if (this.battleEngine.active || this._loadingMap || this.interpreter.running || this.choiceResolver ||
          this.dialogueResolver || this.isCraftMap()) {
        window.RuinaAudio.playSE(this.getSystemSe('buzzer'), 55);
        this.showToast('当前剧情、战斗或工坊进行中，暂不可操作存档');
        return true;
      }
      return false;
    }

    // 原生功能栏：存档按钮强制进入保存模式
    openSaveScreen() {
      if (this._saveFlowBlocked()) return;
      this.openSaveModal('save');
    }

    // 原生功能栏：读档按钮强制进入读取模式
    openLoadScreen() {
      if (this._saveFlowBlocked()) return;
      this.openSaveModal('load');
    }

    // 原生功能栏：备份按钮打开备份中心（从存档弹窗移出的导出/导入功能）
    // 游戏设置面板：统一的羊皮纸风格容器，设置项集中渲染，便于后续扩展
    openGameSettings() {
      const modal = document.getElementById('game-settings-modal');
      if (!modal) return;
      this.flushDiaryBuffer();
      modal.classList.remove('hidden');
      this.activeModal = 'game-settings';
      this.modalFocusIdx = 0;
      this._gsMainFocusIdx = 0;
      this.activeModalCloseFn = () => {
        if (this._gsValueEditKey) this._gsSetValueEdit(null);
        this._gsHideResetConfirm(false);
        this._gsHideResetAllConfirm(false);
        this._gsStopTextPreview();
        modal.classList.add('hidden');
        if (this.activeModal === 'game-settings') this.activeModal = null;
        if (this.activeModalCloseFn) this.activeModalCloseFn = null;
        this._gsSubView = null;
        this.refreshGameFocusUI();
      };
      const closeBtn = document.getElementById('btn-close-game-settings');
      if (closeBtn) closeBtn.onclick = () => { if (this.activeModalCloseFn) this.activeModalCloseFn(false); };
      const backBtn = modal.querySelector('#gs-back');
      if (backBtn) backBtn.onclick = () => this._gsShowMain(modal);

      modal.querySelectorAll('.settings-entry').forEach((entry) => {
        entry.onclick = () => {
          const key = entry.getAttribute('data-entry');
          if (key === 'resetAll') {
            this._gsShowResetAllConfirm();
            return;
          }
          const allTargets = this.getModalFocusTargets();
          const idx = allTargets.indexOf(entry);
          if (idx >= 0) this._gsMainFocusIdx = idx;
          const label = entry.querySelector('.settings-label') ? entry.querySelector('.settings-label').textContent : '';
          this._gsEnter(modal, key, label);
        };
      });

      this._gsEnhanceControls(modal);
      this._gsBindRows(modal);
      this._gsApplyFromNative(modal);

      this._gsShowMain(modal);
      if (typeof this.renderGameSettings === 'function') this.renderGameSettings();
      this.refreshModalFocus();
    }

    _gsRowVal(row) {
      return row ? row.querySelector('.settings-subval') : null;
    }

    _gsRowKey(row) {
      return row ? row.getAttribute('data-key') : null;
    }

    _gsStripVal(text) {
      return String(text || '').replace(/[<>]/g, '').trim();
    }

    _gsPlaySe(name, vol) {
      if (window.RuinaAudio && window.RuinaAudio.playSE) {
        window.RuinaAudio.playSE(this.getSystemSe(name || 'cursor'), vol || 35);
      }
    }

    _gsSegSpecFor(key) {
      if (key === 'padMode') return { labels: ['方向键', '摇杆'] };
      if (GS_OPTIONS[key]) return { labels: GS_OPTIONS[key].labels };
      return null;
    }

    // 为设置行构建触屏控件：分段按钮 / 滑杆 / 开关；行本身仍是虚拟键焦点目标
    _gsEnhanceControls(modal) {
      const rows = modal.querySelectorAll('#gs-sub .settings-subrow:not(.sub-placeholder)');
      rows.forEach((row) => {
        if (row.dataset.gsEnhanced === '1') return;
        const key = this._gsRowKey(row);
        const val = this._gsRowVal(row);
        if (!key || !val) return;
        row.dataset.gsEnhanced = '1';
        const segSpec = this._gsSegSpecFor(key);
        if (segSpec) {
          row.classList.add('gs-has-seg');
          const seg = document.createElement('div');
          seg.className = 'gs-seg';
          segSpec.labels.forEach((label, idx) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'gs-seg-btn';
            b.textContent = label;
            b.dataset.idx = String(idx);
            b.addEventListener('click', (e) => {
              e.stopPropagation();
              this._gsSelectSeg(row, idx);
            });
            seg.appendChild(b);
          });
          row.insertBefore(seg, val);
          return;
        }
        const sliderSpec = GS_SLIDER_SPECS[key];
        if (sliderSpec) {
          row.classList.add('gs-has-slider');
          const wrap = document.createElement('div');
          wrap.className = 'gs-slider-wrap';
          const input = document.createElement('input');
          input.type = 'range';
          input.className = 'gs-slider';
          input.min = String(sliderSpec.min);
          input.max = String(sliderSpec.max);
          input.step = String(sliderSpec.step);
          const labelEl = row.querySelector('.settings-sublabel');
          if (labelEl) input.setAttribute('aria-label', labelEl.textContent);
          const num = document.createElement('span');
          num.className = 'gs-slider-num';
          wrap.appendChild(input);
          wrap.appendChild(num);
          wrap.addEventListener('click', (e) => e.stopPropagation());
          let lastApply = 0;
          let applyTimer = null;
          const push = () => {
            if (applyTimer) { clearTimeout(applyTimer); applyTimer = null; }
            lastApply = Date.now();
            this._gsApplySlider(row, Number(input.value));
          };
          input.addEventListener('input', () => {
            const v = Number(input.value);
            num.textContent = String(v);
            val.textContent = String(v);
            if (Date.now() - lastApply >= 50) push();
            else {
              if (applyTimer) clearTimeout(applyTimer);
              applyTimer = setTimeout(push, 55);
            }
          });
          input.addEventListener('change', () => {
            push();
            this.focusModalElement(row);
            this._gsPlaySe('cursor', 35);
          });
          row.insertBefore(wrap, val);
          return;
        }
        if (row.getAttribute('data-type') === 'toggle') {
          row.classList.add('gs-has-switch');
          const sw = document.createElement('button');
          sw.type = 'button';
          sw.className = 'settings-switch';
          sw.setAttribute('role', 'switch');
          sw.setAttribute('aria-checked', 'false');
          sw.innerHTML = '<span class="settings-switch-knob"></span>';
          sw.addEventListener('click', (e) => {
            e.stopPropagation();
            this._gsToggleRow(row, this._gsStripVal(val.textContent) !== '开启');
          });
          row.insertBefore(sw, val);
          return;
        }
        if (row.getAttribute('data-type') === 'action') row.classList.add('gs-action-row');
      });
    }

    _gsBindRows(modal) {
      const rows = modal.querySelectorAll('#gs-sub .settings-subrow:not(.sub-placeholder)');
      rows.forEach((row) => {
        row.onclick = (e) => {
          if (e && e.target && e.target.closest && e.target.closest('.gs-seg, .gs-slider-wrap, .settings-switch')) return;
          const allTargets = this.getModalFocusTargets();
          const rowIdx = allTargets.indexOf(row);
          if (rowIdx >= 0) {
            this.modalFocusIdx = rowIdx;
            this.refreshModalFocus();
          }
          const key = this._gsRowKey(row);
          const type = row.getAttribute('data-type');
          const val = this._gsRowVal(row);
          if (!key || !val) return;
          if (key === 'padMode') {
            const cur = this._gsStripVal(val.textContent);
            this._gsSelectSeg(row, cur === '方向键' ? 1 : 0);
            return;
          }
          if (type === 'toggle') {
            this._gsToggleRow(row, this._gsStripVal(val.textContent) !== '开启');
            return;
          }
          if (type === 'action') {
            if (key === 'editLayout') {
              const editing = this._gsStripVal(val.textContent) !== '编辑中';
              if (!editing) return;
              this._gsPlaySe('cursor', 35);
              row.classList.add('sub-flash');
              setTimeout(() => row.classList.remove('sub-flash'), 260);
              val.textContent = '编辑中';
              if (window.AndroidApp && typeof window.AndroidApp.applySetting === 'function') {
                try { window.AndroidApp.applySetting('editLayout', 'toggle'); } catch (e) {}
              }
              setTimeout(() => { if (this.activeModal === 'game-settings' && this.activeModalCloseFn) this.activeModalCloseFn(false); }, 60);
              return;
            }
            if (key === 'resetLayout') {
              this._gsShowResetConfirm();
              return;
            }
          }
        };
      });
    }

    _gsSyncRowControls(row) {
      const val = this._gsRowVal(row);
      if (!row || !val) return;
      const key = this._gsRowKey(row);
      const text = this._gsStripVal(val.textContent);
      const seg = row.querySelector('.gs-seg');
      if (seg) {
        seg.querySelectorAll('.gs-seg-btn').forEach((b) => {
          const on = b.textContent.trim() === text;
          b.classList.toggle('selected', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        const onBtn = seg.querySelector('.gs-seg-btn.selected');
        if (onBtn && onBtn.scrollIntoView) {
          try { onBtn.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (e) {}
        }
      }
      const input = row.querySelector('input.gs-slider');
      if (input) {
        const spec = GS_SLIDER_SPECS[key];
        let n = parseInt(String(val.textContent).replace(/[^0-9]/g, ''), 10);
        if (isNaN(n)) n = spec ? Math.round((spec.min + spec.max) / 2) : 100;
        if (spec) n = Math.max(spec.min, Math.min(spec.max, n));
        input.value = String(n);
        val.textContent = String(n);
        const num = row.querySelector('.gs-slider-num');
        if (num) num.textContent = String(n);
      }
      const sw = row.querySelector('.settings-switch');
      if (sw) {
        const on = text === '开启';
        sw.setAttribute('aria-checked', on ? 'true' : 'false');
      }
    }

    _gsSyncAllControls(modal) {
      const m = modal || document.getElementById('game-settings-modal');
      if (!m) return;
      m.querySelectorAll('#gs-sub .settings-subrow').forEach((row) => this._gsSyncRowControls(row));
    }

    _gsApplySlider(row, value) {
      const key = this._gsRowKey(row);
      const spec = GS_SLIDER_SPECS[key];
      const val = this._gsRowVal(row);
      if (!spec || !val) return;
      const v = Math.max(spec.min, Math.min(spec.max, Math.round(Number(value) || 0)));
      const input = row.querySelector('input.gs-slider');
      const num = row.querySelector('.gs-slider-num');
      if (input && Number(input.value) !== v) input.value = String(v);
      if (num) num.textContent = String(v);
      val.textContent = String(v);
      if (spec.kind === 'audio') {
        if (window.RuinaAudio && typeof window.RuinaAudio.saveAudioSettings === 'function') {
          const cfg = {}; cfg[spec.field] = v;
          try { window.RuinaAudio.saveAudioSettings(cfg); } catch (e) {}
        }
      } else if (spec.kind === 'native') {
        if (window.AndroidApp && typeof window.AndroidApp.applySetting === 'function') {
          try { window.AndroidApp.applySetting(spec.key, String(v)); } catch (e) {}
        }
      }
    }

    _gsSelectSeg(row, idx) {
      this.focusModalElement(row);
      const val = this._gsRowVal(row);
      const key = this._gsRowKey(row);
      const segSpec = this._gsSegSpecFor(key);
      if (!val || !segSpec) return;
      if (idx < 0 || idx >= segSpec.labels.length) return;
      if (this._gsStripVal(val.textContent) === segSpec.labels[idx]) return;
      if (key === 'padMode') {
        if (window.AndroidApp && typeof window.AndroidApp.applySetting === 'function') {
          try { window.AndroidApp.applySetting('padMode', 'toggle'); } catch (e) {}
        }
        val.textContent = '<' + segSpec.labels[idx] + '>';
      } else {
        const spec = GS_OPTIONS[key];
        if (!spec) return;
        val.textContent = '<' + spec.labels[idx] + '>';
        if (key === 'displayMode') {
          if (window.AndroidApp && typeof window.AndroidApp.applySetting === 'function') {
            try { window.AndroidApp.applySetting(key, String(spec.vals[idx])); } catch (e) {}
          }
          setTimeout(() => this.scheduleGameShellWidth(2), 120);
        } else if (window.RuinaCfg) {
          window.RuinaCfg.set(key, spec.vals[idx]);
        }
      }
      this._gsPlaySe('cursor', 35);
      this._gsSyncRowControls(row);
      if (key === 'textScale' || key === 'textSpeed') this._gsRefreshTextPreview(true);
    }

    _syncNativeSoundVibrateState(forceBothOn) {
      let bothOn = (typeof forceBothOn === 'boolean') ? forceBothOn : null;
      if (bothOn === null) {
        let vibrateOn = true;
        try {
          if (window.AndroidApp && typeof window.AndroidApp.getSettings === 'function') {
            const cfg = JSON.parse(window.AndroidApp.getSettings());
            vibrateOn = !!cfg.vibrateKeys;
          }
        } catch (e) {}
        const soundOn = !(window.RuinaAudio && window.RuinaAudio.muted);
        bothOn = soundOn && vibrateOn;
      }
      try {
        if (window.AndroidApp && typeof window.AndroidApp.syncSoundVibrateState === 'function') {
          window.AndroidApp.syncSoundVibrateState(bothOn);
        }
      } catch (e) {}
    }

    toggleSoundAndVibrate() {
      let vibrateOn = true;
      try {
        if (window.AndroidApp && typeof window.AndroidApp.getSettings === 'function') {
          const cfg = JSON.parse(window.AndroidApp.getSettings());
          vibrateOn = !!cfg.vibrateKeys;
        }
      } catch (e) {}
      const soundOn = !(window.RuinaAudio && window.RuinaAudio.muted);
      const bothOn = soundOn && vibrateOn;
      const turnOn = !bothOn;
      if (window.RuinaAudio) {
        const targetMuted = !turnOn;
        if (!!window.RuinaAudio.muted !== targetMuted) {
          try { window.RuinaAudio.toggleMute(); } catch (e) {}
        }
      }
      const mb = document.getElementById('btn-mute');
      if (mb) mb.classList.toggle('is-muted', !turnOn);
      try {
        if (window.AndroidApp && typeof window.AndroidApp.applySetting === 'function') {
          window.AndroidApp.applySetting('vibrateKeys', turnOn ? 'on' : 'off');
        }
      } catch (e) {}
      const vrow = document.querySelector('#game-settings-modal .settings-subrow[data-key="vibrateKeys"]');
      if (vrow) {
        const vv = vrow.querySelector('.settings-subval');
        if (vv) vv.textContent = turnOn ? '开启' : '关闭';
        try { this._gsSyncRowControls(vrow); } catch (e) {}
      }
      const mrow = document.querySelector('#game-settings-modal .settings-subrow[data-key="volMute"]');
      if (mrow) {
        const mv = mrow.querySelector('.settings-subval');
        if (mv) mv.textContent = turnOn ? '关闭' : '开启';
        try { this._gsSyncRowControls(mrow); } catch (e) {}
      }
      this._syncNativeSoundVibrateState(turnOn);
      return turnOn;
    }

    _gsToggleRow(row, on) {
      this.focusModalElement(row);
      const val = this._gsRowVal(row);
      const key = this._gsRowKey(row);
      if (!val || !key) return;
      val.textContent = on ? '开启' : '关闭';
      if (key === 'showFps') {
        if (window.RuinaCfg) window.RuinaCfg.set('showFps', on ? 1 : 0);
      } else if (key === 'volMute') {
        if (window.RuinaAudio && typeof window.RuinaAudio.toggleMute === 'function') {
          if (!!window.RuinaAudio.muted !== !!on) window.RuinaAudio.toggleMute();
        }
        const mb = document.getElementById('btn-mute');
        if (mb) mb.classList.toggle('is-muted', !!on);
        this._syncNativeSoundVibrateState();
      } else if (key === 'volBgMute') {
        if (window.RuinaAudio && typeof window.RuinaAudio.saveAudioSettings === 'function') {
          try { window.RuinaAudio.saveAudioSettings({ bgmute: on }); } catch (e) {}
        }
      } else if (window.AndroidApp && typeof window.AndroidApp.applySetting === 'function') {
        try { window.AndroidApp.applySetting(key, on ? 'on' : 'off'); } catch (e) {}
      }
      if (key === 'vibrateKeys') {
        const soundOn = !(window.RuinaAudio && window.RuinaAudio.muted);
        this._syncNativeSoundVibrateState(!!on && soundOn);
      }
      this._gsPlaySe('cursor', 35);
      this._gsSyncRowControls(row);
    }

    _gsShowResetAllConfirm() {
      const ov = document.getElementById('gs-reset-all-confirm');
      if (!ov) return;
      this._gsResetAllSel = 1;
      ov.classList.remove('hidden');
      this._gsPlaySe('cursor', 35);
      this._renderGsResetAllFocus();
    }

    _gsHideResetAllConfirm(playSe) {
      const ov = document.getElementById('gs-reset-all-confirm');
      if (!ov) return;
      ov.classList.add('hidden');
      this._gsResetAllSel = 0;
      this._renderGsResetAllFocus();
      if (playSe) this._gsPlaySe('cancel', 45);
    }

    _renderGsResetAllFocus() {
      const ov = document.getElementById('gs-reset-all-confirm');
      const visible = !!(ov && !ov.classList.contains('hidden'));
      const a = document.getElementById('btn-gs-reset-all-cancel');
      const b = document.getElementById('btn-gs-reset-all-confirm');
      if (a) a.classList.toggle('kb-focus', visible && this._gsResetAllSel !== 1);
      if (b) b.classList.toggle('kb-focus', visible && this._gsResetAllSel === 1);
    }

    _gsConfirmResetAll() {
      this._gsHideResetAllConfirm(false);
      if (window.RuinaCfg) {
        const defaults = { font: 0, textScale: 100, textSpeed: 100, gameSpeed: 100, battleSpeed: 100, showFps: 1 };
        Object.keys(defaults).forEach((k) => {
          try { window.RuinaCfg.set(k, defaults[k]); } catch (e) {}
        });
      }
      if (window.RuinaAudio) {
        try {
          if (window.RuinaAudio.muted) window.RuinaAudio.toggleMute();
          window.RuinaAudio.saveAudioSettings({ master: 72, bgm: 100, se: 100, bgmute: false });
        } catch (e) {}
        const mb = document.getElementById('btn-mute');
        if (mb) mb.classList.remove('is-muted');
      }
      try {
        if (window.AndroidApp && typeof window.AndroidApp.resetAllSettings === 'function') {
          window.AndroidApp.resetAllSettings();
        }
      } catch (e) {}
      const modal = document.getElementById('game-settings-modal');
      this._gsPlaySe('decision', 45);
      if (modal) {
        this._gsApplyFromNative(modal);
        this._gsSyncAllControls(modal);
        this._gsRefreshTextPreview(false);
      }
      setTimeout(() => {
        if (modal) {
          this._gsApplyFromNative(modal);
          this._gsSyncAllControls(modal);
          this._gsRefreshTextPreview(true);
        }
        this._syncNativeSoundVibrateState();
        this.scheduleGameShellWidth(2);
      }, 200);
    }

    _gsShowResetConfirm() {
      const ov = document.getElementById('gs-reset-confirm');
      if (!ov) return;
      this._gsResetSel = 0;
      ov.classList.remove('hidden');
      this._gsPlaySe('cursor', 35);
      this._renderGsResetFocus();
    }

    _gsHideResetConfirm(playSe) {
      const ov = document.getElementById('gs-reset-confirm');
      if (!ov) return;
      ov.classList.add('hidden');
      this._gsResetSel = 0;
      this._renderGsResetFocus();
      if (playSe) this._gsPlaySe('cancel', 45);
    }

    _renderGsResetFocus() {
      const ov = document.getElementById('gs-reset-confirm');
      const visible = !!(ov && !ov.classList.contains('hidden'));
      const a = document.getElementById('btn-gs-reset-cancel');
      const b = document.getElementById('btn-gs-reset-confirm');
      if (a) a.classList.toggle('kb-focus', visible && this._gsResetSel !== 1);
      if (b) b.classList.toggle('kb-focus', visible && this._gsResetSel === 1);
    }

    _gsConfirmResetLayout() {
      const modal = document.getElementById('game-settings-modal');
      this._gsHideResetConfirm(false);
      this._gsPlaySe('decision', 45);
      if (modal) {
        const row = modal.querySelector('.settings-subrow[data-key="resetLayout"]');
        if (row) {
          row.classList.add('sub-flash');
          setTimeout(() => row.classList.remove('sub-flash'), 260);
        }
      }
      if (window.AndroidApp && typeof window.AndroidApp.resetLayout === 'function') {
        try { window.AndroidApp.resetLayout(); } catch (e) {}
      }
      setTimeout(() => { if (modal) this._gsApplyFromNative(modal); }, 120);
    }

    _gsOnEditDone() {
      const modal = document.getElementById('game-settings-modal');
      if (modal) {
        const editRow = modal.querySelector('.settings-subrow[data-key="editLayout"] .settings-subval');
        if (editRow) editRow.textContent = '进入';
      }
      if (window.RuinaAudio && window.RuinaAudio.playSE) window.RuinaAudio.playSE(this.getSystemSe('decision'), 50);
    }

    _gsIsValueRow(el) {
      if (!el || !el.getAttribute) return false;
      const type = el.getAttribute('data-type');
      return type === '音量' || type === 'number' || type === 'option';
    }

    _gsSetValueEdit(key) {
      // 清掉旧行调节态标记
      document.querySelectorAll('#game-settings-modal .gs-value-editing').forEach((e) => e.classList.remove('gs-value-editing'));
      this._gsValueEditKey = key || null;
      if (key) {
        const modal = document.getElementById('game-settings-modal');
        const row = modal && modal.querySelector('.settings-subrow[data-key="' + key + '"]');
        if (row) row.classList.add('gs-value-editing');
        if (window.RuinaAudio && window.RuinaAudio.playSE) window.RuinaAudio.playSE(this.getSystemSe('decision'), 50);
      } else {
        if (window.RuinaAudio && window.RuinaAudio.playSE) window.RuinaAudio.playSE(this.getSystemSe('cancel'), 45);
      }
    }

    _gsAdjustValue(row, delta) {
      if (!row) return false;
      const type = row.getAttribute('data-type');
      const key = row.getAttribute('data-key');
      const val = row.querySelector('.settings-subval');
      if (!val || !key) return false;
      // 连续数值：滑杆与虚拟键共用同一写入函数
      const sliderSpec = GS_SLIDER_SPECS[key];
      if (sliderSpec) {
        let cur = parseInt(String(val.textContent).replace(/[^0-9]/g, ''), 10);
        if (isNaN(cur)) cur = Math.round((sliderSpec.min + sliderSpec.max) / 2);
        const step = sliderSpec.kbStep || sliderSpec.step || 1;
        const next = Math.max(sliderSpec.min, Math.min(sliderSpec.max, cur + delta * step));
        if (next === cur) return false;
        this._gsApplySlider(row, next);
        this._gsPlaySe('cursor', 35);
        this._gsSyncRowControls(row);
        return true;
      }
      if (type === 'option') {
        const spec = GS_OPTIONS[key] || { labels: GS_LEGACY_OPTS, vals: [0, 1, 2, 3] };
        const opts = spec.labels;
        let idx = opts.indexOf(this._gsStripVal(val.textContent));
        if (idx < 0) idx = 0;
        idx = Math.max(0, Math.min(opts.length - 1, idx + delta));
        val.textContent = '<' + opts[idx] + '>';
        if (key === 'displayMode') {
          if (window.AndroidApp && typeof window.AndroidApp.applySetting === 'function') {
            try { window.AndroidApp.applySetting(key, String(spec.vals[idx])); } catch (e) {}
          }
        } else if (GS_OPTIONS[key]) {
          if (window.RuinaCfg) window.RuinaCfg.set(key, spec.vals[idx]);
        } else if (window.AndroidApp && typeof window.AndroidApp.applySetting === 'function') {
          try { window.AndroidApp.applySetting(key, String(idx)); } catch (e) {}
        }
        this._gsPlaySe('cursor', 35);
        this._gsSyncRowControls(row);
        if (key === 'textScale' || key === 'textSpeed') this._gsRefreshTextPreview(true);
        return true;
      }
      return false;
    }

    _gsApplyFromNative(modal) {
      const m = modal || document.getElementById('game-settings-modal');
      if (!m || !window.AndroidApp || typeof window.AndroidApp.getSettings !== 'function') return;
      let cfg;
      try { cfg = JSON.parse(window.AndroidApp.getSettings()); } catch (e) { return; }
      if (!cfg) return;
      const rowFor = (key) => m.querySelector('.settings-subrow[data-key="' + key + '"] .settings-subval');
      const setToggle = (key, on) => { const v = rowFor(key); if (v) v.textContent = on ? '开启' : '关闭'; };
      const setNum = (key, n) => { const v = rowFor(key); if (v) v.textContent = String(n); };
      const setOpt = (key, value) => {
        const spec = GS_OPTIONS[key];
        let text;
        if (spec) {
          let idx = spec.vals.indexOf(value);
          if (idx < 0) idx = 0;
          text = spec.labels[idx];
        } else {
          text = GS_LEGACY_OPTS[value] || GS_LEGACY_OPTS[0];
        }
        const v = rowFor(key);
        if (v) v.textContent = '<' + text + '>';
      };
      if ('showControls' in cfg) setToggle('showControls', !!cfg.showControls);
      if ('keyOpacity' in cfg) setNum('keyOpacity', cfg.keyOpacity);
      if ('keyScale' in cfg) setNum('keyScale', cfg.keyScale);
      if ('fastMode' in cfg) setToggle('fastMode', !!cfg.fastMode);
      if ('vibrateKeys' in cfg) setToggle('vibrateKeys', !!cfg.vibrateKeys);
      if (window.RuinaCfg) {
        ['textScale', 'textSpeed', 'gameSpeed', 'battleSpeed'].forEach(function (k) {
          setOpt(k, window.RuinaCfg.get(k));
        });
        setToggle('showFps', !!window.RuinaCfg.get('showFps'));
      }
      const editRow = m.querySelector('.settings-subrow[data-key="editLayout"] .settings-subval');
      if (editRow) editRow.textContent = cfg.layoutEditMode ? '编辑中' : '进入';
      const pmRow = m.querySelector('.settings-subrow[data-key="padMode"] .settings-subval');
      if (pmRow) pmRow.textContent = cfg.padMode === 1 ? '<摇杆>' : '<方向键>';
      if (window.RuinaAudio && typeof window.RuinaAudio.getAudioSettings === 'function') {
        let a; try { a = window.RuinaAudio.getAudioSettings(); } catch (e) {}
        if (a) {
          const av = (k, v) => { const el = m.querySelector('.settings-subrow[data-key="' + k + '"] .settings-subval'); if (el) el.textContent = '<' + v + '>'; };
          av('volMaster', a.master); av('volBgm', a.bgm); av('volSe', a.se);
          const bt = m.querySelector('.settings-subrow[data-key="volBgMute"] .settings-subval');
          if (bt) bt.textContent = a.bgmute ? '开启' : '关闭';
          const mt = m.querySelector('.settings-subrow[data-key="volMute"] .settings-subval');
          if (mt) mt.textContent = a.muted ? '开启' : '关闭';
          const mb = document.getElementById('btn-mute');
          if (mb) mb.classList.toggle('is-muted', !!a.muted);
        }
      }
      this._gsSyncAllControls(m);
    }

    _gsStopTextPreview() {
      this._gsPreviewToken = (this._gsPreviewToken || 0) + 1;
      if (this._gsPreviewTimer) { clearTimeout(this._gsPreviewTimer); this._gsPreviewTimer = null; }
      if (this._gsPreviewPause) { clearTimeout(this._gsPreviewPause); this._gsPreviewPause = null; }
    }

    _gsRefreshTextPreview(restart = true) {
      const modal = document.getElementById('game-settings-modal');
      const textEl = document.getElementById('gs-text-preview-text');
      if (!modal || !textEl) return;
      const SAMPLE = '阿格迪乌，愿您永世昌盛。';
      const cfg = window.RuinaCfg;
      const scale = cfg ? cfg.get('textScale') : 100;
      const speed = cfg ? cfg.get('textSpeed') : 100;
      const metaEl = document.getElementById('gs-text-preview-meta');
      if (metaEl) {
        const sl = GS_OPTIONS.textScale.labels[GS_OPTIONS.textScale.vals.indexOf(scale)] || (scale + '%');
        const pl = GS_OPTIONS.textSpeed.labels[GS_OPTIONS.textSpeed.vals.indexOf(speed)] || '正常';
        metaEl.textContent = `${sl} · ${pl}速度`;
      }
      const sub = modal.querySelector('#gs-sub');
      const page = modal.querySelector('.gs-subpage[data-sub="display"]');
      const visible = !modal.classList.contains('hidden') &&
        sub && !sub.classList.contains('hidden') && page && !page.classList.contains('hidden');
      if (!visible) {
        this._gsStopTextPreview();
        textEl.textContent = SAMPLE;
        return;
      }
      if (!restart) {
        this._gsStopTextPreview();
        textEl.textContent = SAMPLE;
        return;
      }
      this._gsStopTextPreview();
      const token = this._gsPreviewToken;
      const sp = Math.max(10, Number(speed) || 100);
      const stepMs = Math.max(18, Math.round(60 * 100 / sp));
      let pos = 0;
      textEl.textContent = '';
      const tick = () => {
        if (token !== this._gsPreviewToken) return;
        pos += 1;
        textEl.textContent = SAMPLE.slice(0, pos);
        if (pos >= SAMPLE.length) {
          this._gsPreviewPause = setTimeout(() => {
            if (token !== this._gsPreviewToken) return;
            pos = 0;
            textEl.textContent = '';
            this._gsPreviewTimer = setTimeout(tick, stepMs);
          }, 1300);
        } else {
          this._gsPreviewTimer = setTimeout(tick, stepMs);
        }
      };
      this._gsPreviewTimer = setTimeout(tick, stepMs);
    }

    _gsShowMain(modal) {
      const m = modal || document.getElementById('game-settings-modal');
      if (m) this._gsStopTextPreview();
      if (!m) return;
      if (this._gsValueEditKey) this._gsSetValueEdit(null);
      this._gsHideResetConfirm(false);
      this._gsHideResetAllConfirm(false);
      this._gsSubView = null;
      const main = m.querySelector('#gs-main');
      const sub = m.querySelector('#gs-sub');
      if (main) main.classList.remove('hidden');
      if (sub) sub.classList.add('hidden');
      const back = m.querySelector('#gs-back');
      if (back) back.classList.add('hidden');
      const title = m.querySelector('#gs-title');
      if (title) title.textContent = '⚙ 游戏设置';
      const desc = m.querySelector('#gs-desc');
      if (desc) desc.textContent = '在此集中管理游戏设置。选择分类进入详细选项。';
      this.modalFocusIdx = (typeof this._gsMainFocusIdx === 'number' && this._gsMainFocusIdx >= 0) ? this._gsMainFocusIdx : 0;
      if (this.activeModal === 'game-settings') this.refreshModalFocus();
    }

    _gsEnter(modal, key, label) {
      if (this._gsValueEditKey) this._gsSetValueEdit(null);
      this._gsSubView = key;
      const main = modal.querySelector('#gs-main');
      const sub = modal.querySelector('#gs-sub');
      if (main) main.classList.add('hidden');
      if (sub) sub.classList.remove('hidden');
      sub.querySelectorAll('.gs-subpage').forEach((p) => {
        p.classList.toggle('hidden', p.getAttribute('data-sub') !== key);
      });
      const back = modal.querySelector('#gs-back');
      if (back) back.classList.remove('hidden');
      const title = modal.querySelector('#gs-title');
      if (title) title.textContent = label;
      const desc = modal.querySelector('#gs-desc');
      if (desc) desc.textContent = label + ' · 选项';
      if (key === 'control' || key === 'audio' || key === 'display') this._gsApplyFromNative(modal);
      if (key === 'display') this._gsRefreshTextPreview(true);
      else this._gsStopTextPreview();
      if (window.RuinaAudio && window.RuinaAudio.playSE) window.RuinaAudio.playSE(this.getSystemSe('cursor'), 45);
      this.modalFocusIdx = 0;
      this.refreshModalFocus();
    }

    openBackupHub() {
      if (this._saveFlowBlocked()) return;
      const modal = document.getElementById('backup-modal');
      if (!modal) return;
      modal.classList.remove('hidden');
      this.activeModal = 'backup';
      this.modalFocusIdx = 0;
      this.activeModalCloseFn = () => {
        modal.classList.add('hidden');
        if (this.activeModal === 'backup') this.activeModal = null;
        if (this.activeModalCloseFn) this.activeModalCloseFn = null;
        this.refreshGameFocusUI();
      };
      const exportBtn = document.getElementById('btn-backup-export');
      if (exportBtn) exportBtn.onclick = () => { this.focusModalElement(exportBtn); this.exportSaves(); };
      const importBtn = document.getElementById('btn-backup-import');
      if (importBtn) importBtn.onclick = () => { this.focusModalElement(importBtn); this.requestImportSaves(); };
      const closeBtn = document.getElementById('btn-close-backup');
      if (closeBtn) closeBtn.onclick = () => { if (this.activeModalCloseFn) this.activeModalCloseFn(false); };
      this.refreshModalFocus();
    }

    exportSaves() {
      const slots = this.collectSaveSlots();
      const count = Object.keys(slots).length;
      if (count === 0) {
        window.RuinaAudio.playSE(this.getSystemSe('buzzer'), 60);
        this.showToast('没有可导出的存档');
        return;
      }
      const pack = {
        format: 'ruina-hd-saves',
        version: 1,
        exportedAt: new Date().toLocaleString('zh-CN'),
        appVersion: '1.6.70',
        slots
      };
      const text = JSON.stringify(pack);
      if (window.AndroidApp && typeof window.AndroidApp.exportSaves === 'function') {
        try {
          window.AndroidApp.exportSaves(text);
          return;
        } catch (_) {}
      }
      try {
        const blob = new Blob([text], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `ruina-hd-saves-${Date.now()}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        this.showToast('存档文件已生成');
      } catch (_) {
        this.showToast('导出失败');
      }
    }

    requestImportSaves() {
      if (window.AndroidApp && typeof window.AndroidApp.importSaves === 'function') {
        try {
          window.AndroidApp.importSaves();
          return;
        } catch (_) {}
      }
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'application/json,.json';
      input.onchange = () => {
        const file = input.files && input.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => this.receiveImportedSaves(String(reader.result || ''));
        reader.onerror = () => this.onSaveImportResult(false, '导入文件读取失败');
        reader.readAsText(file, 'utf-8');
      };
      input.click();
    }

    receiveImportedSaves(text) {
      let pack = null;
      try { pack = typeof text === 'string' ? JSON.parse(text) : text; } catch (_) { pack = null; }
      if (!pack || pack.format !== 'ruina-hd-saves' || !pack.slots || typeof pack.slots !== 'object') {
        this.onSaveImportResult(false, '不是有效的废都物语存档文件');
        return;
      }
      const slots = {};
      for (let i = 1; i <= 8; i++) {
        const data = pack.slots[String(i)];
        if (this.isValidSaveRecord(data)) slots[String(i)] = data;
      }
      const count = Object.keys(slots).length;
      if (count === 0) {
        this.onSaveImportResult(false, '存档文件中没有有效槽位');
        return;
      }
      this._pendingImport = slots;
      const lines = Object.keys(slots).map((k) => {
        const m = slots[k].meta || {};
        return `手记 ${k} · ${m.location || '未知地点'} · ${m.lead || '冒险者'}`;
      });
      const desc = document.getElementById('save-import-desc');
      desc.textContent = `检测到 ${count} 个存档：\n${lines.join('\n')}\n\n将覆盖同编号槽位，导入前自动备份当前存档。`;
      document.getElementById('save-import-modal').classList.remove('hidden');
    }

    applyImportedSaves() {
      const slots = this._pendingImport;
      if (!slots) return;
      const current = this.collectSaveSlots();
      const backup = {
        format: 'ruina-hd-saves-backup',
        version: 1,
        exportedAt: new Date().toLocaleString('zh-CN'),
        slots: current
      };
      if (window.AndroidApp && typeof window.AndroidApp.writeBackup === 'function') {
        try { window.AndroidApp.writeBackup(JSON.stringify(backup)); } catch (_) {}
      }
      let imported = 0;
      let fileFail = 0;
      Object.keys(slots).forEach((key) => {
        const slot = parseInt(key, 10);
        if (slot < 1 || slot > 8) return;
        const raw = JSON.stringify(slots[key]);
        let localOk = true;
        try { localStorage.setItem(SAVE_KEY_PREFIX + slot, raw); } catch (_) { localOk = false; }
        const fileOk = this.writeNativeSave(slot, raw);
        if (!fileOk && this.nativeSaveBridge()) fileFail++;
        if (localOk || fileOk) imported++;
      });
      this._pendingImport = null;
      document.getElementById('save-import-modal').classList.add('hidden');
      const mode = this.inGame ? 'save' : 'load';
      if ((this.activeModal === 'save' || this.activeModal === 'backup') && this.activeModalCloseFn) {
        this.activeModalCloseFn(true);
      } else {
        document.getElementById('backup-modal').classList.add('hidden');
      }
      setTimeout(() => {
        this.openSaveModal(mode);
        this.showToast(fileFail > 0 ? `已导入 ${imported} 个存档，文件备份失败 ${fileFail} 个` : `已导入 ${imported} 个存档`);
      }, 20);
    }

    onSaveExportResult(ok, message) {
      this.showToast(message || (ok ? '存档已导出' : '导出失败'));
    }

    onSaveImportResult(ok, message) {
      this.showToast(message || (ok ? '存档已导入' : '导入失败'));
    }

    bindSaveTransferUI() {
      const cancel = document.getElementById('btn-import-cancel');
      const cancelBottom = document.getElementById('btn-import-cancel-bottom');
      const confirm = document.getElementById('btn-import-confirm');
      const closeImport = () => {
        document.getElementById('save-import-modal').classList.add('hidden');
        this._pendingImport = null;
      };
      if (cancel) cancel.onclick = closeImport;
      if (cancelBottom) cancelBottom.onclick = closeImport;
      if (confirm) confirm.onclick = () => this.applyImportedSaves();
    }

    showSaveDeleteConfirm(slot, mode) {
      this._pendingDeleteSlot = slot;
      this._pendingDeleteMode = mode || 'load';
      const modal = document.getElementById('save-delete-confirm');
      if (!modal) return;
      document.getElementById('save-delete-desc').textContent = `手记 ${slot} 将被永久删除，无法找回。`;
      modal.classList.remove('hidden');
      this.saveDeleteConfirmOpen = true;
      this._saveDeleteSel = 0; // 0=取消(默认) 1=确认删除
      this._renderSaveDeleteFocus();
    }

    _renderSaveDeleteFocus() {
      const a = document.getElementById('btn-save-delete-cancel');
      const b = document.getElementById('btn-save-delete-confirm');
      if (a) a.classList.toggle('title-kb-focus', this._saveDeleteSel === 0);
      if (b) b.classList.toggle('title-kb-focus', this._saveDeleteSel === 1);
    }

    _moveSaveDeleteFocus() {
      this._saveDeleteSel = this._saveDeleteSel === 0 ? 1 : 0;
      this._renderSaveDeleteFocus();
      if (window.RuinaAudio) window.RuinaAudio.playSE(this.getSystemSe('cursor'), 45);
    }

    hideSaveDeleteConfirm() {
      const modal = document.getElementById('save-delete-confirm');
      if (modal) modal.classList.add('hidden');
      this.saveDeleteConfirmOpen = false;
    }

    confirmSaveDelete() {
      const slot = this._pendingDeleteSlot;
      const mode = this._pendingDeleteMode || 'load';
      this.hideSaveDeleteConfirm();
      if (!slot) return;
      this.deleteSaveSlot(slot);
      this._pendingDeleteSlot = null;
      // 关闭当前存档弹窗（同步置空 activeModal），再按原模式重开，刷新列表与“最新”标记
      const keepDelete = this.saveModalDeleteMode;
      if (this.activeModal === 'save' && this.activeModalCloseFn) {
        this.activeModalCloseFn(true);
      }
      setTimeout(() => {
        this.openSaveModal(mode);
        const stillHas = [1,2,3,4,5,6,7,8].some((n) => { const d = this.readSlotRecord(n); return !!(d && d.meta && d.state); });
        if (keepDelete && stillHas && this.saveModalSetDeleteMode) this.saveModalSetDeleteMode(true);
        this.refreshModalFocus();
      }, 0);
    }

    openSaveModal(mode = 'save') {
      const modal = document.getElementById('save-modal');
      document.getElementById('save-modal-title').textContent = mode === 'save' ? '✎ 誊录冒险手记' : '◈ 翻阅冒险手记';
      const slotsEl = document.getElementById('save-slots');
      slotsEl.innerHTML = '';
      this.activeModal = 'save';

      // Pre-scan all 8 slots to find the most recently saved slot so Load cursor lands right on it!
      const slotRecords = [];
      let latestIdx = -1;
      let latestTs = -1;
      for (let i = 1; i <= 8; i++) {
        const data = this.readSlotRecord(i);
        slotRecords.push(data);
        if (data && data.meta) {
          const ts = this.parseSaveTimestamp(data.meta);
          if (ts > latestTs || (ts === latestTs && latestIdx < 0)) {
            latestTs = ts;
            latestIdx = i - 1;
          }
        }
      }
      this.modalFocusIdx = (mode === 'load' && latestIdx >= 0) ? latestIdx : 0;

      return new Promise((resolve) => {
        let closed = false;
        const close = (silent = false) => {
          if (closed) return;
          closed = true;
          modal.classList.add('hidden');
          if (this.activeModal === 'save') this.activeModal = null;
          this.saveModalDeleteMode = false;
          this.saveModalSetDeleteMode = null;
          const slotsEl = document.getElementById('save-slots');
          if (slotsEl) slotsEl.classList.remove('delete-mode');
          const delToggle = document.getElementById('btn-save-delete');
          if (delToggle) { delToggle.classList.remove('active'); delToggle.textContent = '删除存档'; }
          if (this.activeModalCloseFn === close) this.activeModalCloseFn = null;
          resolve();
          if (!silent) {
            this.refreshGameFocusUI();
            this._flushDeferredAutoCheck();
          }
        };
        this.activeModalCloseFn = close;

        // 删除存档模式：点标题栏「删除存档」后，槽位变成可删除目标
        const delToggle = document.getElementById('btn-save-delete');
        const setDeleteMode = (on) => {
          this.saveModalDeleteMode = !!on;
          const slotsEl = document.getElementById('save-slots');
          if (slotsEl) slotsEl.classList.toggle('delete-mode', !!on);
          if (delToggle) {
            delToggle.classList.toggle('active', !!on);
            delToggle.textContent = on ? '取消删除' : '删除存档';
          }
          if (on) {
            // 删除模式：焦点不能停在空白页上
            const targets = this.getModalFocusTargets();
            const cur = targets[this.modalFocusIdx >= 0 ? this.modalFocusIdx : 0];
            if (!cur || cur.classList.contains('slot-empty')) {
              const firstSlot = targets.findIndex((t) => t.classList && t.classList.contains('save-slot') && !t.classList.contains('slot-empty'));
              this.modalFocusIdx = firstSlot >= 0 ? firstSlot : 0;
            }
          } else {
            // 退出删除模式：焦点索引回到槽位列表的正常编号
            const targets = this.getModalFocusTargets();
            const all = Array.from(document.querySelectorAll('#save-slots .save-slot'));
            const cur = targets[this.modalFocusIdx];
            if (cur && cur.classList && cur.classList.contains('save-slot')) {
              const idx = all.indexOf(cur);
              if (idx >= 0) this.modalFocusIdx = (delToggle && !delToggle.classList.contains('hidden')) ? idx + 1 : idx;
            } else if (cur && cur.id === 'btn-save-delete') {
              this.modalFocusIdx = 0;
            }
          }
        };
        this.saveModalSetDeleteMode = setDeleteMode;
        this.saveModalExitDeleteMode = () => {
          setDeleteMode(false);
          const targets = this.getModalFocusTargets();
          const firstSlot = targets.findIndex((t) => t.classList && t.classList.contains('save-slot'));
          this.modalFocusIdx = firstSlot >= 0 ? firstSlot : 0;
          window.RuinaAudio.playSE(this.getSystemSe('cancel'), 60);
          this.refreshModalFocus();
        };
        if (delToggle) {
          delToggle.classList.toggle('hidden', latestIdx < 0);
          delToggle.onclick = () => {
            const next = !this.saveModalDeleteMode;
            setDeleteMode(next);
            // 进入删除模式：焦点落到删除按钮；退出：回到先前所在槽位
            if (next) {
              this.modalFocusIdx = 0;
            } else {
              const targets = this.getModalFocusTargets();
              const firstSlot = targets.findIndex((t) => t.classList && t.classList.contains('save-slot'));
              this.modalFocusIdx = firstSlot >= 0 ? firstSlot : 0;
            }
            window.RuinaAudio.playSE(this.getSystemSe('cursor'), 45);
            this.refreshModalFocus();
          };
        }
        setDeleteMode(false);

        for (let i = 1; i <= 8; i++) {
          const data = slotRecords[i - 1];
          const isLatest = (i - 1 === latestIdx);
          const btn = document.createElement('button');
          btn.className = 'save-slot' + (isLatest ? ' latest-save' : '') + ((data && data.meta && data.state) ? '' : ' slot-empty');
          if (data && data.meta && data.state) {
            const latestTag = isLatest ? '<span class="save-latest-badge">✦ 最新</span>' : '';
            const locText = data.meta.location || '未知地点';
            const leadText = data.meta.lead || '冒险者';
            const timeText = data.meta.savedAt || '';
            btn.innerHTML = `<div class="save-slot-title">手记 ${i} · ${locText}${latestTag}</div><div class="save-slot-meta">${leadText} ｜ ${timeText}</div>`;
          } else {
            btn.innerHTML = `<div class="save-slot-title">手记 ${i} · （空白页）</div><div class="save-slot-meta">${mode === 'save' ? '点击落笔保存' : '尚无记录'}</div>`;
          }
          btn.onclick = async () => {
            this.focusModalElement(btn);
            if (this.saveModalDeleteMode) {
              if (data && data.meta && data.state) this.showSaveDeleteConfirm(i, mode);
              return;
            }
            if (mode === 'save') {
              const lead = this.getPartyActors()[0];
              if (window.RuinaAudio) {
                const savable = window.RuinaAudio.getSavableBgm();
                if (savable) this.state.savedBgm = savable;
                if (window.RuinaAudio.memorizedName && !window.RuinaAudio.isJingle(window.RuinaAudio.memorizedName)) {
                  this.state.savedMemorizedBgm = window.RuinaAudio.memorizedName;
                }
              }
              this.flushDiaryBuffer();
              const payload = {
                state: this.state,
                meta: {
                  location: document.getElementById('location-name').textContent,
                  lead: lead ? `${lead.name} Lv.${lead.level}` : '序章旅人',
                  savedAt: new Date().toLocaleString('zh-CN'),
                  savedAtMs: Date.now()
                }
              };
              const serialized = JSON.stringify(payload);
              let localOk = true;
              try {
                localStorage.setItem(SAVE_KEY_PREFIX + i, serialized);
              } catch (err) {
                localOk = false;
                console.error('Save cache failed for slot', i, err);
              }
              const fileOk = this.writeNativeSave(i, serialized);
              if (!localOk && !fileOk) {
                window.RuinaAudio.playSE(this.getSystemSe('buzzer'), 70);
                this.showToast('存档写入失败（浏览器存储和文件备份均失败）');
                return;
              }
              window.RuinaAudio.playSE(this.getSystemSe('decision'), 75);
              this.showToast(fileOk ? `已记录至冒险手记 ${i}` : `已记录至手记 ${i}，文件备份失败`);
              close(false);
            } else if (data && data.meta && data.state) {
              if (this._loadingMap) return;
              // Close save modal silently first, then abort ALL previous session flows (dialogue, choices, Game Over, interpreter, battle, timers)
              close(true);
              this.abortActiveFlows();
              const sessionToken = this._sessionToken;
              const loadId = this._beginMapLoad();
              try {
                // Prime audio immediately inside user click gesture BEFORE any async fetch!
                window.RuinaAudio.unlockFromUserGesture();
                this.state = JSON.parse(JSON.stringify(data.state));
                this._bumpStateVersion();
                if (!Array.isArray(this.state.diary)) this.state.diary = [];
                // Auto-heal pre-fix saves where Pickaxe/Rope/Fishing Rod tool switches (21/22/29) were left permanently ON
                if (this.state.switches) {
                  this.state.switches[21] = false;
                  this.state.switches[22] = false;
                  this.state.switches[29] = false;
                  this._bumpStateVersion();
                }
                this.renderDiary();
                // Preserve saved dynamic panorama (e.g., expanded Holm Town 2 / Harbor Sky Anomaly) before loadMap resets it
                const savedPanorama = (this.state && this.state.currentPanorama) || '';
                // Backward-compatible night tint detection for older saves created before screenTone persistence
                if (!Array.isArray(this.state.screenTone)) {
                  const v41 = (this.state.variables && this.state.variables[41]) || 0;
                  if (this.state.mapId === 3 && v41 >= 16 && v41 < 20) {
                    this.state.screenTone = [50, 50, 60, 100];
                  } else {
                    this.state.screenTone = [100, 100, 100, 100];
                  }
                }
                const savedTone = this.state.screenTone.slice();
                const validSavedBgm = (this.state.savedBgm && this.state.savedBgm !== '(OFF)' && !window.RuinaAudio.isJingle(this.state.savedBgm))
                  ? this.state.savedBgm : '';
                window.RuinaAudio.battleSavedBgm = '';
                window.RuinaAudio.lastLoopBgm = validSavedBgm;
                window.RuinaAudio.memorizedName = (this.state.savedMemorizedBgm && !window.RuinaAudio.isJingle(this.state.savedMemorizedBgm))
                  ? this.state.savedMemorizedBgm : validSavedBgm;
                if (validSavedBgm) {
                  // Start immediately during fresh user-gesture activation so browser autoplay never blocks!
                  window.RuinaAudio.playBGM(validSavedBgm, { fadein: 300 });
                }
                this.showScreen('game-screen');
                this.inGame = true;
                this.startRenderLoop();
                await this.loadMap(this.state.mapId, this.state.playerX, this.state.playerY, true);
                if (this._sessionToken !== sessionToken || !this.inGame) return;
                if (this.state.variables) this.state.variables[20] = this.state.mapId;
                if (savedPanorama) {
                  this.setPanorama(savedPanorama);
                }
                if ((this.hasDungeonFog || this.state.mapId === 3 || this.state.mapId === 33 || this.state.mapId === 43) && this.db && this.db.commonEvents) {
                  const ce5 = this._dbGet('commonEvents', 5);
                  if (ce5 && ce5.commands) await this.interpreter.runCommands(ce5.commands, { commonEventId: 5 });
                  if (this._sessionToken !== sessionToken || !this.inGame) return;
                }
                // Restore exact screen tone & BGM from save (fallback to authentic CE 13 master BGM router for older saves!)
                this.state.screenTone = savedTone;
                this.applyScreenTone();
                if (validSavedBgm) {
                  window.RuinaAudio.playBGM(validSavedBgm, { fadein: 300 });
                } else if (this.db && this.db.commonEvents) {
                  const ce13 = this._dbGet('commonEvents', 13);
                  if (ce13 && ce13.commands) await this.interpreter.runCommands(ce13.commands, { commonEventId: 13 });
                  if (this._sessionToken !== sessionToken || !this.inGame) return;
                }
                this.showToast(`已读取冒险手记 ${i}`);
                if (this._pendingAutoCheck && !this.interpreter.running && !this.battleEngine.active && !this.activeModal) {
                  this._pendingAutoCheck = false;
                  this._scheduleAutoCheck(80);
                }
              } finally {
                this._endMapLoad(loadId);
              }
            }
          };
          slotsEl.appendChild(btn);
        }
        modal.classList.remove('hidden');
        document.getElementById('btn-close-save').onclick = () => close(false);
        this.refreshModalFocus();
      });
    }

    // ---- GAME LOG VIEWER ----
    openLogViewer() {
      const modal = document.getElementById('log-modal');
      if (!modal) return;
      modal.classList.remove('hidden');
      this.syncWebModalTouch();
      this.activeModal = 'log';
      this.modalFocusIdx = 0;
      this.renderLogs();
      this.activeModalCloseFn = () => this.closeLogViewer(true);
      this.refreshModalFocus();
    }

    closeLogViewer(silent = false) {
      const modal = document.getElementById('log-modal');
      if (modal) modal.classList.add('hidden');
      this.syncWebModalTouch();
      if (this.activeModal === 'log') this.activeModal = null;
      if (this.activeModalCloseFn) this.activeModalCloseFn = null;
      if (!silent) this.refreshGameFocusUI();
    }

    renderLogs() {
      const body = document.getElementById('log-body');
      if (!body) return;
      let text = '';
      try {
        if (window.AndroidApp && window.AndroidApp.getLogs) text = window.AndroidApp.getLogs(300) || '';
      } catch (e) { text = ''; }
      if (!text) text = '（暂无日志）';
      body.textContent = text;
      body.scrollTop = body.scrollHeight;
    }

    copyLogs() {
      const body = document.getElementById('log-body');
      const text = body ? body.textContent : '';
      if (!text) return;
      const done = () => this.showToast('日志已复制');
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(() => this._legacyCopy(text, done));
      } else {
        this._legacyCopy(text, done);
      }
    }

    _legacyCopy(text, done) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        done();
      } catch (e) { this.showToast('复制失败'); }
    }

    exportLogs() {
      try {
        if (window.AndroidApp && window.AndroidApp.exportLogs) window.AndroidApp.exportLogs();
        else this.showToast('导出失败');
      } catch (e) { this.showToast('导出失败'); }
    }

    onLogExportResult(ok, message) {
      this.showToast(message || (ok ? '日志已导出' : '导出失败'));
    }

    clearLogs() {
      try {
        if (window.AndroidApp && window.AndroidApp.clearLogs) window.AndroidApp.clearLogs();
      } catch (e) {}
      this.renderLogs();
      this.showToast('日志已清空');
    }

    openDevOptions() {
      const modal = document.getElementById('dev-modal');
      if (!modal) return;
      modal.classList.remove('hidden');
      this.activeModal = 'dev';
      this.activeModalCloseFn = () => this.closeDevOptions(true);
      this.syncWebViewDebugBtn();
      this.refreshModalFocus();
      this.showToast('已进入开发者选项');
    }

    closeDevOptions(silent = false) {
      const modal = document.getElementById('dev-modal');
      if (modal) modal.classList.add('hidden');
      if (this.activeModal === 'dev') this.activeModal = null;
      if (this.activeModalCloseFn) this.activeModalCloseFn = null;
      if (!silent) this.refreshGameFocusUI();
    }

    syncWebViewDebugBtn() {
      const btn = document.getElementById('btn-toggle-wvdebug');
      if (!btn) return;
      let on = false;
      try { on = !!(window.AndroidApp && window.AndroidApp.isWebViewDebug && window.AndroidApp.isWebViewDebug()); } catch (e) {}
      btn.textContent = 'WebView 调试：' + (on ? '开' : '关');
      btn.classList.toggle('primary', on);
    }

    toggleWebViewDebug() {
      try {
        const cur = !!(window.AndroidApp && window.AndroidApp.isWebViewDebug && window.AndroidApp.isWebViewDebug());
        if (window.AndroidApp && window.AndroidApp.setWebViewDebug) window.AndroidApp.setWebViewDebug(!cur);
      } catch (e) {}
      setTimeout(() => this.syncWebViewDebugBtn(), 120);
    }

    // ---- MUSIC HALL ----
    openMusicHall() {
      const modal = document.getElementById('music-modal');
      const listEl = document.getElementById('music-list');
      const tracks = window.RuinaAudio.getAllTracks();
      listEl.innerHTML = '';
      tracks.forEach((tr) => {
        const row = document.createElement('button');
        row.className = 'music-row' + (window.RuinaAudio.currentName === tr.key ? ' playing' : '');
        row.dataset.key = tr.key;
        row.innerHTML = `<span>♪ ${tr.label}</span><span>▶</span>`;
        row.onclick = () => {
          this.focusModalElement(row);
          window.RuinaAudio.playBGM(tr.key, { fadein: 250 });
          this.refreshMusicHallHighlight();
        };
        listEl.appendChild(row);
      });
      modal.classList.remove('hidden');
      this.activeModal = 'music';
      this.modalFocusIdx = 0;
      const modalNow = document.getElementById('music-modal-now');
      if (modalNow) modalNow.textContent = `当前：${window.RuinaAudio.getLabel(window.RuinaAudio.currentName)}`;

      let closed = false;
      const close = (silent = false) => {
        if (closed) return;
        closed = true;
        modal.classList.add('hidden');
        if (this.activeModal === 'music') this.activeModal = null;
        if (this.activeModalCloseFn === close) this.activeModalCloseFn = null;
        if (!silent) {
          // On Title Screen, closing the Music Hall automatically stops preview playback so music never gets stuck!
          if (!this.inGame) {
            window.RuinaAudio.stopBGM(250);
          } else {
            this.refreshGameFocusUI();
            this._flushDeferredAutoCheck();
          }
        }
      };
      this.activeModalCloseFn = close;
      document.getElementById('btn-close-music').onclick = () => close(false);
      document.getElementById('btn-music-stop').onclick = () => {
        window.RuinaAudio.stopBGM(200);
        this.refreshMusicHallHighlight();
      };
      this.refreshModalFocus();
    }

    refreshMusicHallHighlight() {
      document.querySelectorAll('#music-list .music-row').forEach((r) => {
        r.classList.toggle('playing', r.dataset.key === window.RuinaAudio.currentName);
      });
    }

    // ---- AUTHENTIC MAP 20 (WORLD MAP) QUICK MENU (Cancel / Shift -> Ev 2 Label 5: Close Map / Nation Color Toggle) ----
    isWorldMapInteractive() {
      if (!this.inGame || !this.currentMap || !this.state || this.state.mapId !== 20) return false;
      const ev2 = this.currentMap.events && this.currentMap.events.find((e) => e.id === 2);
      if (!ev2) return !(this.state.switches && this.state.switches[133]);
      const pg = this.interpreter.getActivePage(ev2);
      return !!(pg && pg.trigger === 4);
    }

    async openWorldMapMenu() {
      if (!this.isWorldMapInteractive() || this._loadingMap || this.interpreter.running || this.battleEngine.active || this.activeModal || this.dialogueResolver || this.choiceResolver || this.keyWaitResolver) return;
      const ev2 = this.currentMap.events && this.currentMap.events.find((e) => e.id === 2);
      const pg = ev2 && this.interpreter.getActivePage(ev2);
      if (pg && pg.commands && pg.commands.length > 0) {
        const lblIdx = pg.commands.findIndex((c) => c.code === 12110 && c.params && c.params[0] === 5);
        if (lblIdx >= 0) {
          const lblIndent = pg.commands[lblIdx].indent;
          let endIdx = -1;
          for (let i = lblIdx + 1; i < pg.commands.length; i++) {
            if (pg.commands[i].code === 20141 && pg.commands[i].indent === lblIndent) {
              endIdx = i;
              break;
            }
          }
          const menuCmds = endIdx > lblIdx ? pg.commands.slice(lblIdx, endIdx + 1) : pg.commands.slice(lblIdx);
          window.RuinaAudio.playSE(this.getSystemSe('decision'), 65);
          await this.interpreter.runCommands(menuCmds, { eventId: ev2.id });
          return;
        }
      }
      // Fallback if Ev 2 structure is absent: trigger Ev 1 (exit world map)
      const ev1 = this.currentMap.events && this.currentMap.events.find((e) => e.id === 1);
      const pg1 = ev1 && ev1.pages && ev1.pages[0];
      if (pg1 && pg1.commands && pg1.commands.length > 1) {
        await this.interpreter.runCommands(pg1.commands, { eventId: ev1.id });
      }
    }

    // ---- AUTHENTIC RUINA SUBMENU (SHIFT -> Original CE 108 from Label 1: 交谈 / 情报 / 设定的变更) ----
    async openSubmenu() {
      if (!this.inGame || this._loadingMap || this.interpreter.running || this.battleEngine.active || this.activeModal || this.isCraftMap() || this.dialogueResolver || this.choiceResolver || this.keyWaitResolver) return;
      if (this.isWorldMapInteractive()) {
        await this.openWorldMapMenu();
        return;
      }
      const ce108 = this.db && this.db.commonEvents && this._dbGet('commonEvents', 108);
      if (ce108 && ce108.commands && ce108.commands.length > 0) {
        const lblIdx = ce108.commands.findIndex((c) => c.code === 12110 && c.params && c.params[0] === 1);
        if (lblIdx >= 0) {
          window.RuinaAudio.playSE(this.getSystemSe('decision'), 65);
          await this.interpreter.runCommands(ce108.commands.slice(lblIdx), { commonEventId: 108 });
          return;
        }
      }
      this.openMainMenu('status');
    }

    // ---- KEY INPUT PROCESSING ----
    waitForKeyCode() {
      return new Promise((resolve) => { this.keyWaitResolver = resolve; });
    }
    consumeLastKeyCode() {
      const now = Date.now();
      this._lastPollKeyAt = now;
      const k = (this._lastKeyAt && (now - this._lastKeyAt) <= 400) ? this.lastKeyCode : 0;
      this.lastKeyCode = 0;
      this._lastKeyAt = 0;
      return k;
    }

    showToast(msg) {
      const t = document.getElementById('toast');
      t.textContent = msg;
      t.classList.remove('hidden');
      clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(() => t.classList.add('hidden'), 2600);
    }

    closeAllModals(silent = false) {
      if (this.activeModalCloseFn) {
        const fn = this.activeModalCloseFn;
        this.activeModalCloseFn = null;
        this.activeModal = null;
        try { fn(!!silent); } catch (_) {}
      } else {
        this.activeModal = null;
      }
      ['name-modal', 'number-modal', 'menu-modal', 'shop-modal', 'save-modal', 'backup-modal', 'game-settings-modal', 'music-modal', 'about-modal', 'about-info-modal', 'log-modal', 'dev-modal', 'battle-overlay']
        .forEach((id) => {
          const el = document.getElementById(id);
          if (el) el.classList.add('hidden');
        });
      this.syncWebModalTouch();
      this.refreshCursorTooltip();
    }

    showExitConfirm() {
      const ov = document.getElementById('exit-confirm-overlay');
      if (!ov || !ov.classList.contains('hidden')) return;
      ov.classList.remove('hidden');
      this.exitConfirmOpen = true;
      this._exitConfirmSel = 0; // 0=继续冒险(默认) 1=确认退出
      this._renderExitConfirmFocus();
      // 退出确认框不隐藏虚拟按键，避免标题界面按键消失
    }

    // 退出确认框：方向键切换选中项，用 ◈ 高亮当前项
    _renderExitConfirmFocus() {
      const a = document.getElementById('btn-exit-cancel');
      const b = document.getElementById('btn-exit-confirm');
      if (a) a.classList.toggle('title-kb-focus', this._exitConfirmSel === 0);
      if (b) b.classList.toggle('title-kb-focus', this._exitConfirmSel === 1);
    }

    _moveExitConfirmFocus(delta) {
      this._exitConfirmSel = this._exitConfirmSel === 0 ? 1 : 0;
      this._renderExitConfirmFocus();
      if (window.RuinaAudio) window.RuinaAudio.playSE(this.getSystemSe('cursor'), 45);
    }

    hideExitConfirm() {
      const ov = document.getElementById('exit-confirm-overlay');
      if (ov) ov.classList.add('hidden');
      this.exitConfirmOpen = false;
      // 退出确认框不改动虚拟按键显隐
    }

    confirmExitGame() {
      this.hideExitConfirm();
      if (window.AndroidApp && window.AndroidApp.exitGame) {
        window.AndroidApp.exitGame();
      } else {
        window.close();
      }
    }

    showReturnTitleConfirm() {
      const ov = document.getElementById('return-title-confirm-overlay');
      if (!ov || !ov.classList.contains('hidden')) return;
      ov.classList.remove('hidden');
      this.returnTitleConfirmOpen = true;
      this._returnTitleSel = 0; // 0=继续冒险(默认) 1=确认返回
      this._renderReturnTitleFocus();
    }

    _renderReturnTitleFocus() {
      const a = document.getElementById('btn-return-cancel');
      const b = document.getElementById('btn-return-confirm');
      if (a) a.classList.toggle('title-kb-focus', this._returnTitleSel === 0);
      if (b) b.classList.toggle('title-kb-focus', this._returnTitleSel === 1);
    }

    _moveReturnTitleFocus() {
      this._returnTitleSel = this._returnTitleSel === 0 ? 1 : 0;
      this._renderReturnTitleFocus();
      if (window.RuinaAudio) window.RuinaAudio.playSE(this.getSystemSe('cursor'), 45);
    }

    hideReturnTitleConfirm() {
      const ov = document.getElementById('return-title-confirm-overlay');
      if (ov) ov.classList.add('hidden');
      this.returnTitleConfirmOpen = false;
    }

    confirmReturnTitle() {
      this.hideReturnTitleConfirm();
      this.returnToTitle();
    }

    findIndoorExitEvent() {
      if (!this.mapTree || !this.state || !this.currentMap) return null;
      const info = this.mapTree.maps[String(this.state.mapId)];
      const parentId = info && info.parentId;
      if (!parentId) return null;
      for (const ev of (this.currentMap.events || [])) {
        const pg = this.interpreter.getActivePage(ev);
        if (!pg || !pg.commands) continue;
        const transfer = pg.commands.find((c) => c.code === 10810 && Number(c.params && c.params[0]) === Number(parentId));
        if (transfer) return { ev, pg };
      }
      return null;
    }

    async androidBack() {
      const gsResetAllOv = document.getElementById('gs-reset-all-confirm');
      if (gsResetAllOv && !gsResetAllOv.classList.contains('hidden')) {
        this._gsHideResetAllConfirm(true);
        return true;
      }
      const gsResetOv = document.getElementById('gs-reset-confirm');
      if (gsResetOv && !gsResetOv.classList.contains('hidden')) {
        this._gsHideResetConfirm(true);
        return true;
      }
      // 脚本等待输入时，「返回」等价于原「子菜单」键（RM2K 键值 7 / Shift）
      if (this.keyWaitResolver) {
        this.lastKeyCode = 0;
        this._lastKeyAt = 0;
        const r = this.keyWaitResolver;
        this.keyWaitResolver = null;
        r(7);
        return true;
      }
      const saveDelOv = document.getElementById('save-delete-confirm');
      if (saveDelOv && !saveDelOv.classList.contains('hidden')) {
        this.hideSaveDeleteConfirm();
        return true;
      }
      if (this.activeModal === 'save' && this.saveModalDeleteMode && this.saveModalSetDeleteMode) {
        this.saveModalExitDeleteMode();
        return true;
      }
      const returnOv = document.getElementById('return-title-confirm-overlay');
      if (returnOv && !returnOv.classList.contains('hidden')) {
        this.hideReturnTitleConfirm();
        return true;
      }
      const exitOv = document.getElementById('exit-confirm-overlay');
      if (exitOv && !exitOv.classList.contains('hidden')) {
        this.hideExitConfirm();
        return true;
      }
      if (this.activeModal) {
        if (this.activeModal === 'game-settings' && this._gsSubView) {
          window.RuinaAudio.playSE(this.getSystemSe('cancel'), 60);
          this._gsShowMain(document.getElementById('game-settings-modal'));
          return true;
        }
        window.RuinaAudio.playSE(this.getSystemSe('cancel'), 60);
        if (this.activeModalCloseFn) this.activeModalCloseFn(false);
        else this.closeAllModals(true);
        return true;
      }
      if (this.interpreter.running && !this.choiceResolver && !this.battleEngine.active) {
        this.lastKeyCode = 7;
        this._lastKeyAt = Date.now();
        return true;
      }
      if (this.battleEngine && this.battleEngine.active) {
        this.dispatchAndroidKey('Escape');
        return true;
      }
      if (this.choiceResolver) {
        if (this.choiceCancelType !== 0) {
          this.cancelChoice();
        } else {
          window.RuinaAudio.playSE(this.getSystemSe('buzzer'), 55);
          this.showToast('此处不能返回');
        }
        return true;
      }
      const numberModal = document.getElementById('number-modal');
      if (numberModal && !numberModal.classList.contains('hidden')) {
        this.dispatchAndroidKey('Escape');
        return true;
      }
      const nameModal = document.getElementById('name-modal');
      if (nameModal && !nameModal.classList.contains('hidden')) {
        this.dispatchAndroidKey('Escape');
        return true;
      }
      if (!this.inGame) {
        this.showExitConfirm();
        return true;
      }
      const craft = document.getElementById('craft-overlay');
      if (this.isCraftMap() && craft && !craft.classList.contains('hidden')) {
        this.triggerCraftExit();
        return true;
      }
      if (this.gameFocusZone !== 'map') {
        this.resetGameFocusZone();
        return true;
      }
      if (this.dialogueResolver || this._loadingMap) return true;
      const indoorExit = this.findIndoorExitEvent();
      if (indoorExit) {
        window.RuinaAudio.playSE(this.getSystemSe('decision'), 65);
        await this.interpreter.runCommands(indoorExit.pg.commands, { eventId: indoorExit.ev.id });
        return true;
      }
      if (this.interpreter.running) return true;
      this.openSubmenu();
      return true;
    }

    dispatchAndroidKey(key) {
      const e = new KeyboardEvent('keydown', { key, code: key, bubbles: true, cancelable: true });
      window.dispatchEvent(e);
    }

    // ---- INPUT & EVENT BINDINGS ----
    bindGlobalUI() {
      // 触屏操作：隐藏虚拟键焦点环，直到再次按虚拟键
      document.addEventListener('pointerdown', () => this.setKbnavMode(false), true);
      window.addEventListener('resize', () => { this._canvasMetricsDirty = true; this.scheduleGameShellWidth(1); this._scheduleOriginStripLayout(); });
      window.addEventListener('resize', () => {
        const about = document.getElementById('about-info-modal');
        if (about && !about.classList.contains('hidden')) this.applyAboutModalSafeArea();
      });
      this.scheduleGameShellWidth(2);
      // 恢复默认布局确认弹框
      const gsResetCancel = document.getElementById('btn-gs-reset-cancel');
      if (gsResetCancel) gsResetCancel.onclick = () => this._gsHideResetConfirm(true);
      const gsResetConfirm = document.getElementById('btn-gs-reset-confirm');
      if (gsResetConfirm) gsResetConfirm.onclick = () => this._gsConfirmResetLayout();
      const gsResetClose = document.getElementById('btn-gs-reset-close');
      if (gsResetClose) gsResetClose.onclick = () => this._gsHideResetConfirm(true);
      const gsResetOv = document.getElementById('gs-reset-confirm');
      if (gsResetOv) {
        gsResetOv.addEventListener('click', (e) => {
          if (e.target === gsResetOv) this._gsHideResetConfirm(true);
        });
      }
      const gsResetAllCancel = document.getElementById('btn-gs-reset-all-cancel');
      if (gsResetAllCancel) gsResetAllCancel.onclick = () => this._gsHideResetAllConfirm(true);
      const gsResetAllConfirm = document.getElementById('btn-gs-reset-all-confirm');
      if (gsResetAllConfirm) gsResetAllConfirm.onclick = () => this._gsConfirmResetAll();
      const gsResetAllClose = document.getElementById('btn-gs-reset-all-close');
      if (gsResetAllClose) gsResetAllClose.onclick = () => this._gsHideResetAllConfirm(true);
      const gsResetAllOv = document.getElementById('gs-reset-all-confirm');
      if (gsResetAllOv) {
        gsResetAllOv.addEventListener('click', (e) => {
          if (e.target === gsResetAllOv) this._gsHideResetAllConfirm(true);
        });
      }
      this.titleFocusIdx = 0;
      const titleBtns = Array.from(document.querySelectorAll('#title-menu .parchment-btn'));
      titleBtns.forEach((b, idx) => {
        b.addEventListener('click', () => {
          this.titleFocusIdx = idx;
          this.refreshTitleMenuFocus();
        });
      });
      this.refreshTitleMenuFocus();

      document.getElementById('btn-new-game').onclick = () => this.startNewGame();
      document.getElementById('btn-continue-game').onclick = () => this.openSaveModal('load');
      document.getElementById('btn-title-settings').onclick = () => this.openGameSettings();
      document.getElementById('btn-music-hall').onclick = () => this.openMusicHall();
      document.getElementById('btn-title-stop-bgm').onclick = () => window.RuinaAudio.stopBGM(200);
      document.getElementById('btn-about').onclick = () => {
        document.getElementById('about-modal').classList.remove('hidden');
        this.activeModal = 'about';
        this.activeModalCloseFn = () => {
          document.getElementById('about-modal').classList.add('hidden');
          this.activeModal = null;
          this.activeModalCloseFn = null;
        };
      };
      document.getElementById('btn-close-about').onclick = () => {
        document.getElementById('about-modal').classList.add('hidden');
        this.activeModal = null;
        this.activeModalCloseFn = null;
      };
      document.getElementById('btn-about-info').onclick = () => {
        try {
          if (window.AndroidApp && window.AndroidApp.getVersionInfo) {
            const info = JSON.parse(window.AndroidApp.getVersionInfo());
            const el = document.getElementById('about-version');
            if (el && info && info.versionName) el.textContent = 'v' + info.versionName;
            this._verTapCount = 0;
          }
        } catch (e) {}
        this.applyAboutModalSafeArea();
        document.getElementById('about-info-modal').classList.remove('hidden');
        this.syncWebModalTouch();
        this.activeModal = 'about-info';
        this.modalFocusIdx = 0;
        this.refreshModalFocus();
        this.activeModalCloseFn = () => {
          document.getElementById('about-info-modal').classList.add('hidden');
          this.syncWebModalTouch();
          this.activeModal = null;
          this.activeModalCloseFn = null;
        };
      };
      document.getElementById('btn-close-about-info').onclick = () => {
        document.getElementById('about-info-modal').classList.add('hidden');
        this.syncWebModalTouch();
        this.activeModal = null;
        this.activeModalCloseFn = null;
      };
      const openUpdateLog = document.getElementById('btn-open-update-log');
      if (openUpdateLog) openUpdateLog.onclick = () => {
        if (window.AndroidApp && window.AndroidApp.openUpdateLog) window.AndroidApp.openUpdateLog();
      };
      document.getElementById('btn-check-update').onclick = () => {
        if (window.AndroidApp && window.AndroidApp.checkUpdate) window.AndroidApp.checkUpdate();
      };
      const openLogs = document.getElementById('btn-open-logs');
      if (openLogs) openLogs.onclick = () => this.openLogViewer();
      // 关于页：连点版本号 5 次进入开发者选项
      const verEl = document.getElementById('about-version');
      if (verEl) {
        verEl.onclick = () => {
          this._verTapCount = (this._verTapCount || 0) + 1;
          clearTimeout(this._verTapTimer);
          this._verTapTimer = setTimeout(() => { this._verTapCount = 0; }, 1500);
          if (this._verTapCount >= 5) {
            this._verTapCount = 0;
            this.openDevOptions();
          }
        };
      }
      const closeLog = document.getElementById('btn-close-log');
      if (closeLog) closeLog.onclick = () => this.closeLogViewer();
      const closeDev = document.getElementById('btn-close-dev');
      if (closeDev) closeDev.onclick = () => this.closeDevOptions();
      const logRefresh = document.getElementById('btn-log-refresh');
      if (logRefresh) logRefresh.onclick = () => this.renderLogs();
      const logCopy = document.getElementById('btn-log-copy');
      if (logCopy) logCopy.onclick = () => this.copyLogs();
      const logExport = document.getElementById('btn-log-export');
      if (logExport) logExport.onclick = () => this.exportLogs();
      const logClear = document.getElementById('btn-log-clear');
      if (logClear) logClear.onclick = () => this.clearLogs();
      const wvToggle = document.getElementById('btn-toggle-wvdebug');
      if (wvToggle) wvToggle.onclick = () => this.toggleWebViewDebug();
      document.getElementById('btn-open-repo').onclick = (e) => {
        if (e) e.preventDefault();
        if (window.AndroidApp && window.AndroidApp.openUrl) {
          window.AndroidApp.openUrl('https://github.com/yh-02/ruina-hd-re-android');
        }
      };
      const exitCancel = document.getElementById('btn-exit-cancel');
      if (exitCancel) exitCancel.onclick = () => this.hideExitConfirm();
      const exitConfirm = document.getElementById('btn-exit-confirm');
      if (exitConfirm) exitConfirm.onclick = () => this.confirmExitGame();
      const delCancel = document.getElementById('btn-save-delete-cancel');
      if (delCancel) delCancel.onclick = () => this.hideSaveDeleteConfirm();
      const delConfirm = document.getElementById('btn-save-delete-confirm');
      if (delConfirm) delConfirm.onclick = () => this.confirmSaveDelete();
      const retCancel = document.getElementById('btn-return-cancel');
      if (retCancel) retCancel.onclick = () => { this.hideReturnTitleConfirm(); this.refreshGameFocusUI(); };
      const retConfirm = document.getElementById('btn-return-confirm');
      if (retConfirm) retConfirm.onclick = () => this.confirmReturnTitle();
      this.bindSaveTransferUI();
      document.getElementById('btn-close-music').onclick = () => {
        document.getElementById('music-modal').classList.add('hidden');
        this.activeModal = null;
        this.activeModalCloseFn = null;
      };

      document.getElementById('btn-menu').onclick = () => {
        if (!this.inGame || this._loadingMap || this.interpreter.running || this.battleEngine.active || this.activeModal || this.isCraftMap() || this.dialogueResolver || this.choiceResolver || this.keyWaitResolver) {
          window.RuinaAudio.playSE(this.getSystemSe('buzzer'), 55);
          this.showToast('当前剧情、战斗或工坊进行中，暂不可打开队伍与行囊');
          return;
        }
        if (this.isWorldMapInteractive()) {
          this.openWorldMapMenu();
          return;
        }
        this.openMainMenu('status');
      };
      document.getElementById('btn-submenu').onclick = () => this.openSubmenu();
      document.getElementById('btn-save').onclick = () => {
        if (!this.inGame || this._loadingMap || this.interpreter.running || this.battleEngine.active || this.activeModal || this.isCraftMap() || this.dialogueResolver || this.choiceResolver || this.keyWaitResolver) {
          window.RuinaAudio.playSE(this.getSystemSe('buzzer'), 55);
          this.showToast('当前剧情、战斗或工坊进行中，暂不可誊录手记');
          return;
        }
        this.openSaveModal('save');
      };
      document.getElementById('btn-load').onclick = () => {
        if (this._loadingMap || this.battleEngine.active || this.activeModal) return;
        this.openSaveModal('load');
      };
      document.getElementById('btn-open-music-ingame').onclick = () => {
        if (this._loadingMap || this.battleEngine.active || this.activeModal) return;
        this.openMusicHall();
      };
      document.getElementById('btn-return-title').onclick = () => this.showReturnTitleConfirm();

      document.querySelectorAll('#menu-tabs .tab-btn').forEach((b) => {
        b.onclick = () => {
          if (this.activeModal !== 'menu') return;
          // 触屏点按标签 = 直接切页，焦点停在标签栏
          this.modalFocusZone = 'tabs';
          this.modalFocusIdx = 0;
          this.renderMenuTab(b.dataset.tab);
        };
      });

      const volSlider = document.getElementById('bgm-volume');
      volSlider.oninput = () => window.RuinaAudio.setVolume(volSlider.value / 100);
      volSlider.onchange = () => volSlider.blur();
      document.getElementById('btn-mute').onclick = () => {
        const m = window.RuinaAudio.toggleMute();
        const muteBtn = document.getElementById('btn-mute');
        muteBtn.textContent = '♪';
        muteBtn.classList.toggle('is-muted', !!m);
      };
      const muteInitBtn = document.getElementById('btn-mute');
      if (muteInitBtn && window.RuinaAudio) muteInitBtn.classList.toggle('is-muted', !!window.RuinaAudio.muted);

      // Sync mouse hover on folio sidebar buttons when keyboard focus is inside the folio panel
      const folioGrid = this.getFolioGrid();
      folioGrid.forEach((row) => {
        row.forEach((btnId, colIdx) => {
          const btnEl = document.getElementById(btnId);
          if (!btnEl) return;
          btnEl.addEventListener('click', () => {
            // 触屏点选与虚拟键共用同一套焦点高亮：点哪个，选中态就落到哪个
            this.folioFocusId = btnId;
            this.gameFocusZone = 'folio';
            if (row.length > 1) this._folioPrefCol = colIdx;
            if (document.activeElement === btnEl) btnEl.blur();
            this.refreshGameFocusUI();
          });
        });
      });

      // Dialogue click-to-advance (ignore clicks on scrollbar gutter when dialogue overflows on compact screens)
      document.getElementById('dialogue-overlay').onclick = (e) => {
        const scroller = e && e.target && e.target.closest ? e.target.closest('.dialogue-body, .dialogue-card') : null;
        if (scroller && scroller.scrollHeight > scroller.clientHeight + 2) {
          const rect = scroller.getBoundingClientRect();
          if (e.clientX >= rect.left + scroller.clientWidth) return;
        }
        if (!this.activeModal && this.dialogueResolver) this.advanceDialogue();
      };

      // Canvas mouse hover & click exploration (supports both map pins AND indoor multi-tile NPCs/buttons!)
      const canvas = document.getElementById('map-canvas');
      const tooltip = document.getElementById('map-tooltip');

      const getTileFromPointer = (e) => {
        const rect = canvas.getBoundingClientRect();
        const rx = (e.clientX - rect.left) / rect.width;
        const ry = (e.clientY - rect.top) / rect.height;
        const cam = this.getCameraOffset();
        const tx = Math.max(0, Math.min(cam.cols - 1, Math.floor(cam.camX + rx * cam.viewCols)));
        const ty = Math.max(0, Math.min(cam.rows - 1, Math.floor(cam.camY + ry * cam.viewRows)));
        return {
          tx, ty,
          px: e.clientX - rect.left,
          py: e.clientY - rect.top,
          stageW: rect.width,
          stageH: rect.height
        };
      };

      canvas.addEventListener('click', async (e) => {
        if (!this.inGame || this._loadingMap || this.activeModal) return;
        if (this.gameFocusZone !== 'map') this.resetGameFocusZone();
        if (this.keyWaitResolver) {
          const r = this.keyWaitResolver;
          this.keyWaitResolver = null;
          r(5);
          return;
        }
        if (this.dialogueResolver) { this.advanceDialogue(); return; }
        if (this.interpreter.running && !this.choiceResolver && !this.battleEngine.active && (Date.now() - (this._lastPollKeyAt || 0) < 250)) {
          this.lastKeyCode = 5;
          this._lastKeyAt = Date.now();
          return;
        }
        if (this.interpreter.running || this.battleEngine.active || !this.currentMap) return;
        const { tx, ty } = getTileFromPointer(e);
        if (this.isTileBlockedOnMap(tx, ty)) return;
        if (this.isInTrapRouteRoom()) {
          const dist = Math.abs(tx - this.state.playerX) + Math.abs(ty - this.state.playerY);
          if (dist > 1) {
            this.showToast('✦ 陷阱密室：请用方向键 / 摇杆 或逐格点击相邻地砖描出前行路线');
            return;
          }
          this.state.playerX = tx;
          this.state.playerY = ty;
          this.refreshCursorTooltip();
          if (dist === 1) {
            const touched = await this.triggerPlayerTouchAt(tx, ty);
            if (touched) return;
          }
          await this.triggerEventAt(tx, ty, true);
          this.refreshCursorTooltip();
          return;
        }
        this.state.playerX = tx;
        this.state.playerY = ty;
        this.refreshCursorTooltip();
        await this.triggerEventAt(tx, ty, true);
        this.refreshCursorTooltip();
      });

      canvas.addEventListener('contextmenu', (e) => {
        if (this.inGame && !this.activeModal && !this.dialogueResolver && !this.choiceResolver && !this.battleEngine.active) {
          if (this.interpreter.running && (Date.now() - (this._lastPollKeyAt || 0) < 250)) {
            e.preventDefault();
            this.lastKeyCode = 6;
            this._lastKeyAt = Date.now();
          } else if (!this.interpreter.running && !this._loadingMap && this.isWorldMapInteractive()) {
            e.preventDefault();
            this.openWorldMapMenu();
          }
        }
      });

      // Keyboard controls (RM2K + Full Modal + Full Battle compatible!)
      // 未捕获异常写入游戏日志
      window.addEventListener('error', (e) => {
        try {
          if (window.AndroidApp && window.AndroidApp.logJs) {
            window.AndroidApp.logJs('ERR', (e && e.message ? e.message : 'error') + (e && e.filename ? ' @' + e.filename + ':' + e.lineno : ''));
          }
        } catch (_) {}
      });
      window.addEventListener('unhandledrejection', (e) => {
        try {
          if (window.AndroidApp && window.AndroidApp.logJs) {
            window.AndroidApp.logJs('ERR', 'unhandledrejection: ' + (e && e.reason ? String(e.reason) : ''));
          }
        } catch (_) {}
      });

      window.addEventListener('keydown', async (e) => {
        if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight' ||
            e.key === 'Enter' || e.key === ' ' || e.key === 'Escape' || e.key === 'Shift' || e.key === 'Tab') {
          this.setKbnavMode(true);
        }

        const returnDialog = document.getElementById('return-title-confirm-overlay');
        if (returnDialog && !returnDialog.classList.contains('hidden')) {
          if (e.key === 'Escape' || e.key === 'x' || e.key === 'X') {
            e.preventDefault();
            this.hideReturnTitleConfirm();
          } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' ||
                     e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            this._moveReturnTitleFocus();
          } else if (e.key === 'Enter' || e.key === 'z' || e.key === 'Z') {
            e.preventDefault();
            if (this._returnTitleSel === 1) this.confirmReturnTitle();
            else { this.hideReturnTitleConfirm(); this.refreshGameFocusUI(); }
          }
          return;
        }

        const deleteDialog = document.getElementById('save-delete-confirm');
        if (deleteDialog && !deleteDialog.classList.contains('hidden')) {
          if (e.key === 'Escape' || e.key === 'x' || e.key === 'X') {
            e.preventDefault();
            this.hideSaveDeleteConfirm();
          } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' ||
                     e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            this._moveSaveDeleteFocus();
          } else if (e.key === 'Enter' || e.key === 'z' || e.key === 'Z') {
            e.preventDefault();
            if (this._saveDeleteSel === 1) this.confirmSaveDelete();
            else this.hideSaveDeleteConfirm();
          }
          return;
        }

        const exitDialog = document.getElementById('exit-confirm-overlay');
        if (exitDialog && !exitDialog.classList.contains('hidden')) {
          if (e.key === 'Escape' || e.key === 'x' || e.key === 'X') {
            e.preventDefault();
            this.hideExitConfirm();
          } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' ||
                     e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            this._moveExitConfirmFocus(1);
          } else if (e.key === 'Enter' || e.key === 'z' || e.key === 'Z') {
            e.preventDefault();
            if (this._exitConfirmSel === 1) this.confirmExitGame();
            else this.hideExitConfirm();
          }
          return;
        }

        // If Battle is active, BattleEngine's capture-phase keyboard listener handles it!
        if (this.battleEngine.active) return;

        // If any Modal (Menu / Save / Shop / Music / About) is open, route keys to modal controller!
        if (this.activeModal) {
          this.handleModalKey(e);
          return;
        }

        // RM2K KeyInputProcessing key mapping (supports both wait=1 keyWaitResolver and wait=0 polling)
        const rmKeyCode = {
          ArrowDown: 1, s: 1, S: 1,
          ArrowLeft: 2, a: 2, A: 2,
          ArrowRight: 3, d: 3, D: 3,
          ArrowUp: 4, w: 4, W: 4,
          Enter: 5, ' ': 5, z: 5, Z: 5,
          Escape: 6, x: 6, X: 6,
          Shift: 7
        }[e.key] || 0;

        // RM2K KeyInputProcessing hook (wait=1)
        if (this.keyWaitResolver) {
          if (rmKeyCode) {
            e.preventDefault();
            this.lastKeyCode = 0;
            this._lastKeyAt = 0;
            const r = this.keyWaitResolver;
            this.keyWaitResolver = null;
            r(rmKeyCode);
            return;
          }
        }

        if (this.choiceResolver) {
          const totalChoices = this.choiceItems.length + (this.choiceHasCancelBtn ? 1 : 0);
          const cols = this.choiceGridCols || 1;
          if (totalChoices > 0 && (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W')) {
            e.preventDefault();
            this.choiceSelectedIdx = (this.choiceSelectedIdx - cols + totalChoices * 4) % totalChoices;
            window.RuinaAudio.playSE(this.getSystemSe('cursor'), 50);
            this.updateChoiceSelectionUI();
          } else if (totalChoices > 0 && (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S')) {
            e.preventDefault();
            this.choiceSelectedIdx = (this.choiceSelectedIdx + cols) % totalChoices;
            window.RuinaAudio.playSE(this.getSystemSe('cursor'), 50);
            this.updateChoiceSelectionUI();
          } else if (cols > 1 && totalChoices > 0 && (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A')) {
            e.preventDefault();
            this.choiceSelectedIdx = (this.choiceSelectedIdx - 1 + totalChoices) % totalChoices;
            window.RuinaAudio.playSE(this.getSystemSe('cursor'), 50);
            this.updateChoiceSelectionUI();
          } else if (cols > 1 && totalChoices > 0 && (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D')) {
            e.preventDefault();
            this.choiceSelectedIdx = (this.choiceSelectedIdx + 1) % totalChoices;
            window.RuinaAudio.playSE(this.getSystemSe('cursor'), 50);
            this.updateChoiceSelectionUI();
          } else if (e.key === 'Enter' || e.key === ' ' || e.key === 'z' || e.key === 'Z') {
            e.preventDefault();
            if (this.choiceHasCancelBtn && this.choiceSelectedIdx === this.choiceItems.length) {
              this.cancelChoice();
            } else {
              this.confirmChoice(this.choiceSelectedIdx);
            }
          } else if (e.key === 'Escape' || e.key === 'x' || e.key === 'X') {
            e.preventDefault();
            this.cancelChoice();
          }
          return;
        }

        if (this.dialogueResolver) {
          if (e.key === 'Enter' || e.key === ' ' || e.key === 'z' || e.key === 'Z') {
            e.preventDefault();
            this.advanceDialogue();
          }
          return;
        }

        // Title screen keyboard navigation (ArrowUp/Down/W/S + Enter/Space/Z)
        if (!this.inGame) {
          const titleScreen = document.getElementById('title-screen');
          if (titleScreen && titleScreen.classList.contains('active')) {
            const btns = Array.from(document.querySelectorAll('#title-menu .parchment-btn'));
            if (btns.length > 0) {
              if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
                e.preventDefault();
                this.titleFocusIdx = ((this.titleFocusIdx || 0) - 1 + btns.length) % btns.length;
                window.RuinaAudio.playSE(this.getSystemSe('cursor'), 50);
                this.refreshTitleMenuFocus();
              } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
                e.preventDefault();
                this.titleFocusIdx = ((this.titleFocusIdx || 0) + 1) % btns.length;
                window.RuinaAudio.playSE(this.getSystemSe('cursor'), 50);
                this.refreshTitleMenuFocus();
              } else if (e.key === 'Enter' || e.key === ' ' || e.key === 'z' || e.key === 'Z') {
                e.preventDefault();
                const cur = btns[this.titleFocusIdx || 0];
                if (cur) cur.click();
              }
            }
          }
          return;
        }

        if (this._loadingMap) return;
        if (this.interpreter.running) {
          if (rmKeyCode) {
            e.preventDefault();
            this.lastKeyCode = rmKeyCode;
            this._lastKeyAt = Date.now();
          }
          return;
        }
        if (!this.currentMap) return;

        // Route full 2D keyboard navigation to HD Parchment Craft / Cook / Handbook / Title overlays (Maps 13/14/15/17/18/19/22)
        if (this.isCraftMap()) {
          this.handleCraftKey(e);
          return;
        }

        // Route keyboard focus to Bottom-right Indoor Quick Dock or Right Adventurer's Codex when active
        if (this.gameFocusZone === 'indoor') {
          this.handleIndoorHudKey(e);
          return;
        }
        if (this.gameFocusZone === 'folio') {
          this.handleFolioKey(e);
          return;
        }

        // Tab: quick keyboard focus cycle between Map -> Indoor Dock (if visible) -> Adventurer's Codex (Save/Load)
        if (e.key === 'Tab') {
          e.preventDefault();
          window.RuinaAudio.playSE(this.getSystemSe('cursor'), 50);
          if (this.getIndoorHudButtons().length > 0) {
            this.setGameFocusZone('indoor', { indoorIdx: 0 });
          } else {
            this.setGameFocusZone('folio', { folioId: 'btn-save' });
          }
          return;
        }

        const camNow = this.getCameraOffset();
        const minY = camNow.fixedViewportPano ? Math.floor(camNow.camY) : 0;
        const maxW = (this.currentMap.width || 20) - 1;
        const maxH = (this.currentMap.height || 15) - 1;
        const inTrapRoom = this.isInTrapRouteRoom();
        let moved = false;
        let nextX = this.state.playerX;
        let nextY = this.state.playerY;
        let triedMove = false;

        if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
          e.preventDefault(); nextY = Math.max(minY, this.state.playerY - 1); triedMove = true;
        } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
          e.preventDefault();
          if (!inTrapRoom && this.getIndoorHudButtons().length > 0 &&
              (this.state.playerY >= maxH || this.isAtBottomMapEdgeForIndoor())) {
            window.RuinaAudio.playSE(this.getSystemSe('cursor'), 50);
            this.setGameFocusZone('indoor', { indoorIdx: this.findNearestIndoorBtnIdxForTile(this.state.playerX) });
            return;
          }
          nextY = Math.min(maxH, this.state.playerY + 1); triedMove = true;
        } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
          e.preventDefault(); nextX = Math.max(0, this.state.playerX - 1); triedMove = true;
        } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
          e.preventDefault();
          if (!inTrapRoom && this.isAtRightMapEdgeForFolio()) {
            window.RuinaAudio.playSE(this.getSystemSe('cursor'), 50);
            this.setGameFocusZone('folio', { folioId: 'btn-save' });
            return;
          }
          nextX = Math.min(maxW, this.state.playerX + 1); triedMove = true;
        } else if (e.key === 'Enter' || e.key === ' ' || e.key === 'z' || e.key === 'Z') {
          e.preventDefault();
          await this.triggerEventAt(this.state.playerX, this.state.playerY, false);
        } else if (e.key === 'Escape' || e.key === 'x' || e.key === 'X') {
          e.preventDefault();
          if (this.isCraftMap()) {
            this.triggerCraftExit();
          } else if (this.isWorldMapInteractive()) {
            this.openWorldMapMenu();
          } else {
            this.openMainMenu('status');
          }
        } else if (e.key === 'Shift') {
          e.preventDefault();
          this.openSubmenu();
        }

        if (triedMove && (nextX !== this.state.playerX || nextY !== this.state.playerY)) {
          if (!inTrapRoom && this.isTileInsideIndoorDock(nextX, nextY) && !this.findInteractiveEventAt(nextX, nextY)) {
            window.RuinaAudio.playSE(this.getSystemSe('cursor'), 50);
            this.setGameFocusZone('indoor', { indoorIdx: this.findNearestIndoorBtnIdxForTile(nextX) });
            return;
          }
          if (!this.isTileBlockedOnMap(nextX, nextY)) {
            this.state.playerX = nextX;
            this.state.playerY = nextY;
            moved = true;
          }
        }

        if (moved) {
          await this.triggerPlayerTouchAt(this.state.playerX, this.state.playerY);
        }
        this.refreshCursorTooltip();
      });
    }

    // Subtle floating starlight dust on Title Screen (pauses automatically when leaving Title Screen)
    startTitleParticles() {
      if (this._titleParticleRaf) return;
      const c = document.getElementById('title-particles');
      if (!c) return;

      if (!this._titleParticlesCtrl) {
        const ctx = c.getContext('2d');
        let viewW = window.innerWidth || 1280;
        let viewH = window.innerHeight || 720;
        let dpr = Math.min(window.devicePixelRatio || 1, 2);

        const motes = Array.from({ length: 42 }, () => ({
          x: Math.random() * viewW,
          y: Math.random() * viewH,
          r: 0.8 + Math.random() * 2.1,
          vx: (Math.random() - 0.5) * 0.25,
          vy: -0.15 - Math.random() * 0.35,
          a: Math.random() * Math.PI * 2
        }));

        const resize = (redistribute = false) => {
          const prevW = viewW;
          const prevH = viewH;
          viewW = window.innerWidth || 1280;
          viewH = window.innerHeight || 720;
          dpr = Math.min(window.devicePixelRatio || 1, 2);
          c.width = Math.round(viewW * dpr);
          c.height = Math.round(viewH * dpr);
          c.style.width = '100%';
          c.style.height = '100%';
          if (redistribute && prevW > 0 && prevH > 0) {
            for (const m of motes) {
              m.x = (m.x / prevW) * viewW;
              m.y = (m.y / prevH) * viewH;
              if (!Number.isFinite(m.x) || m.x < 0 || m.x > viewW) m.x = Math.random() * viewW;
              if (!Number.isFinite(m.y) || m.y < 0 || m.y > viewH) m.y = Math.random() * viewH;
            }
          }
        };

        const tick = () => {
          if (!this._titleParticleRaf) return;
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, viewW, viewH);
          for (const m of motes) {
            m.x += m.vx; m.y += m.vy; m.a += 0.02;
            if (m.y < -10) { m.y = viewH + 10; m.x = Math.random() * viewW; }
            if (m.x < -10) m.x = viewW + 10;
            if (m.x > viewW + 10) m.x = -10;
            const alpha = 0.2 + 0.55 * (0.5 + 0.5 * Math.sin(m.a));
            ctx.fillStyle = `rgba(248, 224, 165, ${alpha.toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
            ctx.fill();
          }
          this._titleParticleRaf = requestAnimationFrame(tick);
        };

        resize(false);
        window.addEventListener('resize', () => {
          if (!this._titleParticleRaf) return;
          resize(true);
        });
        this._titleParticlesCtrl = { resize, tick };
      } else {
        this._titleParticlesCtrl.resize(true);
      }

      this._titleParticleRaf = requestAnimationFrame(this._titleParticlesCtrl.tick);
    }

    stopTitleParticles() {
      if (this._titleParticleRaf) {
        cancelAnimationFrame(this._titleParticleRaf);
        this._titleParticleRaf = null;
      }
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.Ruina = new RuinaGame();
    window.Ruina.boot();
  });
})();
