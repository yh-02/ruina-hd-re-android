// ============================================================================
// Ruina HD Remake — Real-Instrument Chamber/Celtic BGM & Authentic SFX Manager
// ============================================================================
(function () {
  const TRACK_LABELS = {
    'scene19': '序章 · 星夜与水莲',
    'scene10': '回忆与低语',
    '僟儞僕儑儞1': '地底迷宫 · Ⅰ',
    '僟儞僕儑儞4': '初始遗迹 · 瀑布洞窟',
    '僟儞僕儑儞5': '幽深遗迹 · Ⅴ',
    '揦1': '霍尔姆商行 · Ⅰ',
    '揦2': '异域商行 · Ⅱ',
    '扵嶕': '霍尔姆镇 · 冒险启程',
    '挰1': '霍尔姆的微风',
    '挰3': '宁静小镇',
    'town08': '港町黄昏',
    '柧傞偄巗応': '热闹的集市',
    '埨傜偓3': '云雀亭 · 炉火与麦酒',
    '埮巗': '暗巷与黑市',
    '忛2': '领主城堡 · 威严殿堂',
    '慏1': '航船启程 · Ⅰ',
    '慏2': '航船远行 · Ⅱ',
    '恄旈2': '古代遗迹的神秘 · Ⅱ',
    '恄旈3': '失落的圣域 · Ⅲ',
    'shrine2': '大河神殿 · 圣咏',
    'sanct': '静谧圣所',
    'ruins1': '风化之废都',
    'forgotten-ruin': '被遗忘的废都',
    '僑乕僗僩僞僂儞1': '幽灵镇',
    '旈曮': '失落的秘宝',
    'explorer': '探索者之歌（Song for Explorer）',
    'Tale': '古老的童话（Fairy Tale）',
    'FTALE_TY': '废都童话 · 终曲',
    '2bfree': '自由之风',
    'field1': '大河流域 · 原野',
    'field4': '远方地平线',
    'f03-In thunder': '雷鸣之夜',
    'f05-Forest of the hesitation': '迷途之森',
    'f06-Open-Air fire': '露营篝火',
    'f07-Incantation which was forgotten': '被遗忘的咒文',
    'f08-Long sword': '长剑出鞘',
    'f10-The village of the elf': '妖精之村',
    'f20-Blade sounds': '剑尖的火花',
    'groove03': '跃动节拍',
    'INT03': '间奏曲 · 旅途',
    'TRACK_3': '遗迹低语（Track 3）',
    'yomei18_gm': '宿命与余光',
    '懌挿e- I\'ll understand how you feel': '心意相通（足长）',
    '1stEnemy': '初阵激斗',
    'battle10': '洞窟遭遇战',
    'boss12': '强敌对决',
    'mpanic': '危机四伏',
    '僺儞僠': '紧迫危机',
    'climax': '决战时刻',
    'SLG_Engi': '战术交锋',
    'syugekir': '突袭警报',
    'teikoku': '古代帝国的威光',
    '桬幰2': '勇者赞歌',
    '嬻棊偪傞擔': '天空坠落之日',
    '暿傟2': '离别之诗',
    '僄儞僨傿儞僌2': '旅途的终点（结局）',
    '梔惛1': '妖精的圆舞',
    '杺墹': '魔王降临',
    '杺墹嵃-1-愴摤36': '激战 · 魔将',
    '杺墹嵃-2-儔僗僩儃僗01': '终焉之战（最终 Boss）',
    '杺墹嵃-7-儘僢僋09': '疾风战歌',
    'J愴摤廔椆1': '战斗胜利凯歌',
    'J僼傽儞僼傽乕儗1': '发现秘宝 · Ⅰ',
    'J僼傽儞僼傽乕儗2': '重要进展 · Ⅱ',
    'J僼傽儞僼傽乕儗3': '伙伴加入 · Ⅲ',
    'J僼傽儞僼傽乕儗6': '奇迹凯歌 · Ⅵ',
    'J廻2': '旅馆安眠',
    'J傾僀僥儉': '获得珍品',
    '僎乕儉僆乕僶乕3': '旅程中止（Game Over）',
    'K010晽': '环境音 · 荒野清风',
    'K013怱憻壒': '环境音 · 心跳回响',
    'SE抧恔': '环境音 · 地动山摇',
    'SE奀': '环境音 · 碧海涛声',
    'SE塉': '环境音 · 细雨绵绵',
    'SE戝塉': '环境音 · 倾盆暴雨',
    'boss05': '激战 · 宿敌（Boss 05）',
    'DS-ba02': '命运对决（DS Battle 02）',
    'f25-Sky high': '直上云霄（Sky High）',
    'field5': '苍茫古道 · Ⅴ',
    'groove01': '轻快旋律 · Ⅰ',
    'LordofPit': '深渊之主（Lord of Pit）',
    'main1': '古都主题 · Ⅰ',
    'main3': '远行序曲 · Ⅲ',
    'overture': '冒险序曲（Overture）',
    'TRACK_8': '秘境回音（Track 8）',
    '儃僗2': '首领战 · Ⅱ',
    '愴摤1': '常规战斗 · Ⅰ',
    '愴摤2': '激烈战斗 · Ⅱ',
    '揦3': '港口商铺 · Ⅲ',
    '懞1': '安宁村落 · Ⅰ',
    '懞3': '山间村落 · Ⅲ',
    '杺墹嵃-2-儃僗08': '魔界强敌 · Ⅷ',
    '杺墹嵃-2-儔僗僩儃僗02': '灭世决战（最终 Boss · Ⅱ）',
    '忔傝暔1': '扬帆远航 · Ⅰ',
    '忔傝暔2': '疾驰旅途 · Ⅱ',
    '懌挿j- Ownfault': '往事与悔意（Ownfault）',
    '梔惛2': '妖精之森 · Ⅱ',
    '帋楙': '古代试炼',
    '儃僗4': '古帝王座 · 激战（Boss 4）',
    'DS-ba03': '黑龙咆哮（DS Battle 03）',
    "懌挿- Across the Street, Cross One's Heart": '宿敌交锋 · 希冯（Across the Street）',
    'boss10': '机关战车 · 洛基（Boss 10）',
    'DS-ba05': '苍穹巨神 · 空之巨人（DS Battle 05）',
    'battle05a': '宿命会战（Battle 05a）',
    '懌挿j- Hypocrisy Imprint': '虚伪之印（Hypocrisy Imprint）'
  };

  // Only 'J*' fanfares/inn/victory tracks are one-shot jingles; SE* & K0* (waves, rain, wind, heartbeat) are looping ambient BGM!
  const JINGLE_PREFIXES = ['J'];

  // Map UTF-8 aliases or non-lowercase extensions to exact filenames in assets_original/Sound/
  const SE_FILE_ALIASES = {
    '打撃1': '懪寕1.wav',
    '打撃2': '懪寕2.wav',
    '打撃3': '懪寕3.wav',
    '打撃4': '懪寕4.wav',
    'FOOTSTP3': 'FOOTSTP3.WAV',
    'footstp3': 'FOOTSTP3.WAV'
  };

  const CORE_BATTLE_SES = ['懪寕1', '懪寕2', '僟儊乕僕1', '僟儊乕僕2', '杺朄1', '夞暅2', '摝憱'];

  class AudioManager {
    constructor() {
      this.bgmManifest = {};
      this.currentName = '';
      this.currentOpts = {};
      this.memorizedName = '';
      this.lastLoopBgm = '';
      this.lastLoopOpts = {};
      this.battleSavedBgm = '';
      this.battleSavedOpts = {};
      this.currentAudio = null;
      this.bgmPlayedOnce = false;
      this.bgmPlayStartMs = 0;
      this._lastBgmTime = 0;
      this.volume = 0.72;
      this.muted = false;
      this._bgmMul = 1.0;
      this._seMul = 1.0;
      this._bgAutoMuted = false;
      this._loadVolumePrefs();
      this._installBgMuteWatch();
      this.seCtx = null;
      this.seBufferCache = new Map();
      this.seLoading = new Map();
      this._coreSePreloaded = false;
      this._blobUrlCache = new Map();
      this._blobLoading = new Map();
      this._blobOrder = [];
      this.onTrackChange = null;
      this._playSeq = 0;
      this._fadingAudios = new Set();
      this._installUnlockWatchdog();
    }

    _loadVolumePrefs() {
      try {
        const g = (k, d) => { const v = localStorage.getItem(k); return v === null ? d : Number(v); };
        const master = g('ruina_vol_master', 72);
        const bgm = g('ruina_vol_bgm', 100);
        const se = g('ruina_vol_se', 100);
        this.volume = Math.max(0, Math.min(1, master / 100));
        this._bgmMul = Math.max(0, Math.min(1, bgm / 100));
        this._seMul = Math.max(0, Math.min(1, se / 100));
        this._bgMuteEnabled = localStorage.getItem('ruina_vol_bgmute') === '1';
        this.muted = localStorage.getItem('ruina_vol_muted') === '1';
      } catch (e) {
        this._bgMuteEnabled = false;
        this.muted = false;
      }
    }

    saveAudioSettings(cfg) {
      try {
        if ('master' in cfg) {
          this.volume = Math.max(0, Math.min(1, Number(cfg.master) / 100));
          localStorage.setItem('ruina_vol_master', String(cfg.master));
          this.setVolume(this.volume);
        }
        if ('bgm' in cfg) {
          this._bgmMul = Math.max(0, Math.min(1, Number(cfg.bgm) / 100));
          localStorage.setItem('ruina_vol_bgm', String(cfg.bgm));
          this._applyBgmVol();
        }
        if ('se' in cfg) {
          this._seMul = Math.max(0, Math.min(1, Number(cfg.se) / 100));
          localStorage.setItem('ruina_vol_se', String(cfg.se));
        }
        if ('bgmute' in cfg) {
          this._bgMuteEnabled = !!cfg.bgmute;
          localStorage.setItem('ruina_vol_bgmute', this._bgMuteEnabled ? '1' : '0');
        }
      } catch (e) {}
    }

    getAudioSettings() {
      return {
        master: Math.round(this.volume * 100),
        bgm: Math.round(this._bgmMul * 100),
        se: Math.round(this._seMul * 100),
        bgmute: !!this._bgMuteEnabled,
        muted: !!this.muted
      };
    }

    _applyBgmVol() {
      const a = this.currentAudio;
      if (!a) return;
      const gain = a._trackGain !== undefined ? a._trackGain : 1.0;
      const target = (this.muted || this._bgAutoMuted) ? 0 : Math.min(1, this.volume * gain * this._bgmMul);
      a._targetVol = target;
      a.volume = target;
    }

    _installBgMuteWatch() {
      try {
        document.addEventListener('visibilitychange', () => {
          if (!this._bgMuteEnabled) return;
          if (document.hidden) {
            if (!this._bgAutoMuted) {
              this._bgAutoMuted = true;
              this._applyBgmVol();
            }
          } else if (this._bgAutoMuted) {
            this._bgAutoMuted = false;
            this._applyBgmVol();
          }
        });
      } catch (e) {}
    }

    _releaseAudio(audio) {
      if (!audio) return;
      audio._released = true;
      this._fadingAudios.delete(audio);
      try {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      } catch (_) {}
    }

    _ensureSeContext() {
      if (this.seCtx) return this.seCtx;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        this.seCtx = new AC();
      } catch (e) {
        this.seCtx = null;
      }
      return this.seCtx;
    }

    _resolveSeUrl(name) {
      const mapped = SE_FILE_ALIASES[name] || (name + '.wav');
      return 'assets_original' + String.fromCharCode(47) + 'Sound' + String.fromCharCode(47) + encodeURIComponent(mapped);
    }

    _preloadSeBuffer(name) {
      if (!name || name === '(OFF)') return null;
      if (this.seBufferCache.has(name)) return Promise.resolve(this.seBufferCache.get(name));
      if (this.seLoading.has(name)) return this.seLoading.get(name);
      const ctx = this._ensureSeContext();
      if (!ctx) return null;
      const url = this._resolveSeUrl(name);
      const p = fetch(url)
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .then((arr) => (arr ? ctx.decodeAudioData(arr) : null))
        .then((buf) => {
          if (buf) this.seBufferCache.set(name, buf);
          this.seLoading.delete(name);
          return buf;
        })
        .catch(() => {
          this.seLoading.delete(name);
          return null;
        });
      this.seLoading.set(name, p);
      return p;
    }

    _installUnlockWatchdog() {
      const resumeIfStalled = () => {
        if (this.seCtx && this.seCtx.state === 'suspended') {
          this.seCtx.resume().catch(() => {});
        }
        if (!this._coreSePreloaded) {
          this._coreSePreloaded = true;
          CORE_BATTLE_SES.forEach((n) => this._preloadSeBuffer(n));
        }
        const a = this.currentAudio;
        if (!a || !this.currentName || a.ended) return;
        if (a.paused) {
          const target = this.muted ? 0 : (a._targetVol !== undefined ? a._targetVol : this.volume);
          a.volume = target;
          a.play().catch(() => {});
        }
      };
      window.addEventListener('pointerdown', resumeIfStalled, true);
      window.addEventListener('keydown', resumeIfStalled, true);
    }

    unlockFromUserGesture() {
      const ctx = this._ensureSeContext();
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      const a = this.currentAudio;
      if (a && this.currentName && a.paused && !a.ended) {
        const target = this.muted ? 0 : (a._targetVol !== undefined ? a._targetVol : this.volume);
        a.volume = target;
        a.play().catch(() => {});
      }
    }

    isJingle(name) {
      if (!name) return false;
      return JINGLE_PREFIXES.some((p) => name.startsWith(p)) || name === '僎乕儉僆乕僶乕3';
    }

    getSavableBgm() {
      if (this.currentName && this.currentName !== '(OFF)' && !this.isJingle(this.currentName)) {
        return this.currentName;
      }
      if (this.lastLoopBgm && this.lastLoopBgm !== '(OFF)' && !this.isJingle(this.lastLoopBgm)) {
        return this.lastLoopBgm;
      }
      return '';
    }

    async init() {
      try {
        const res = await fetch('assets_hd/bgm_manifest.json');
        if (res.ok) {
          const manifest = await res.json();
          this.bgmManifest = manifest;
        }
      } catch (e) {
        console.warn('BGM manifest load failed:', e);
      }
    }

    getLabel(name) {
      if (!name || name === '(OFF)') return '静谧无声';
      return TRACK_LABELS[name] || name;
    }

    getAllTracks() {
      return Object.keys(this.bgmManifest).map((key) => ({
        key,
        url: this.bgmManifest[key],
        label: this.getLabel(key)
      }));
    }

    setVolume(v) {
      this.volume = Math.max(0, Math.min(1, v));
      if (this.currentAudio) {
        const gain = this.currentAudio._trackGain !== undefined ? this.currentAudio._trackGain : 1.0;
        const target = (this.muted || this._bgAutoMuted) ? 0 : Math.min(1, this.volume * gain * this._bgmMul);
        this.currentAudio._targetVol = target;
        this.currentAudio.volume = target;
      }
    }

    _getMidiTrackSpec() {
      const name = this.currentName || '';
      // Authentic RM2000 MIDI total tick counts matched to rendered OGG durations:
      // - overture (Map 40 True Ending, 3:32 / 212s): cues 8150..48400 -> 51600 ticks
      // - main1    (Map 41 Normal Ending, 2:04 / 124s): cues 13400..127200 -> 135000 ticks
      if (name === 'main1') return { totalTicks: 135000, defaultDur: 124 };
      if (name === 'overture') return { totalTicks: 51600, defaultDur: 212 };
      return { totalTicks: 51600, defaultDur: 185 };
    }

    hasBgmPlayedOnce() {
      if (this.bgmPlayedOnce) return true;
      const a = this.currentAudio;
      const spec = this._getMidiTrackSpec();
      if (!a) return (performance.now() - this.bgmPlayStartMs) / 1000 >= spec.defaultDur;
      const dur = (a.duration && isFinite(a.duration) && a.duration > 1) ? a.duration : spec.defaultDur;
      // When audio is actively playing, trust audio.currentTime so slow loads/tab switches never cut credits early
      if (!a.paused && !isNaN(a.currentTime) && a.currentTime > 0) {
        if (a.currentTime >= dur - 0.35) {
          this.bgmPlayedOnce = true;
          return true;
        }
        return false;
      }
      if ((performance.now() - this.bgmPlayStartMs) / 1000 >= dur) {
        this.bgmPlayedOnce = true;
        return true;
      }
      return false;
    }

    getMidiPositionTicks() {
      const a = this.currentAudio;
      const spec = this._getMidiTrackSpec();
      const elapsed = a && !isNaN(a.currentTime) && a.currentTime > 0
        ? a.currentTime
        : Math.max(0, (performance.now() - this.bgmPlayStartMs) / 1000);
      const dur = (a && a.duration && isFinite(a.duration) && a.duration > 10) ? a.duration : spec.defaultDur;
      if (this.bgmPlayedOnce) return spec.totalTicks + 2000;
      return Math.floor((elapsed / dur) * spec.totalTicks);
    }

    toggleMute() {
      this.muted = !this.muted;
      try { localStorage.setItem('ruina_vol_muted', this.muted ? '1' : '0'); } catch (e) {}
      if (this.currentAudio) {
        const gain = this.currentAudio._trackGain !== undefined ? this.currentAudio._trackGain : 1.0;
        const target = (this.muted || this._bgAutoMuted) ? 0 : Math.min(1, this.volume * gain * this._bgmMul);
        this.currentAudio._targetVol = target;
        this.currentAudio.volume = target;
      }
      if (this.muted && this._fadingAudios.size > 0) {
        for (const a of Array.from(this._fadingAudios)) {
          this._clearFade(a);
          this._releaseAudio(a);
        }
      }
      return this.muted;
    }

    // BGM 走同源 fetch -> Blob URL（不依赖 127.0.0.1 本地回环服务器）
    _getBgmBlobUrl(name) {
      const cached = this._blobUrlCache.get(name);
      if (cached) {
        this._touchBlobOrder(name);
        return Promise.resolve(cached);
      }
      if (this._blobLoading.has(name)) return this._blobLoading.get(name);
      const rawUrl = this.bgmManifest[name];
      if (!rawUrl) return Promise.resolve(null);
      const fetchBlob = (attempt) => fetch(rawUrl)
        .then((res) => (res.ok ? res.blob() : null))
        .then((blob) => {
          if (blob && blob.size > 0) {
            const objUrl = URL.createObjectURL(blob);
            this._blobUrlCache.set(name, objUrl);
            this._blobOrder.push(name);
            this._trimBlobCache();
            return objUrl;
          }
          if (attempt < 1) {
            return new Promise((r) => setTimeout(r, 250)).then(() => fetchBlob(attempt + 1));
          }
          return null;
        })
        .catch(() => {
          if (attempt < 1) {
            return new Promise((r) => setTimeout(r, 250)).then(() => fetchBlob(attempt + 1));
          }
          return null;
        });
      const p = fetchBlob(0).then((u) => {
        this._blobLoading.delete(name);
        return u;
      });
      this._blobLoading.set(name, p);
      return p;
    }

    clearBgmBlobCache() {
      const keep = this.currentName;
      for (const [name, url] of this._blobUrlCache) {
        if (name === keep) continue;
        try { URL.revokeObjectURL(url); } catch (_) {}
      }
      const next = new Map();
      const order = [];
      if (keep && this._blobUrlCache.has(keep)) {
        next.set(keep, this._blobUrlCache.get(keep));
        order.push(keep);
      }
      this._blobUrlCache = next;
      this._blobOrder = order;
    }

    _touchBlobOrder(name) {
      const i = this._blobOrder.indexOf(name);
      if (i >= 0) {
        this._blobOrder.splice(i, 1);
        this._blobOrder.push(name);
      }
    }

    _trimBlobCache() {
      const MAX = 6;
      let guard = 0;
      while (this._blobOrder.length > MAX && guard < 64) {
        guard++;
        const old = this._blobOrder.shift();
        if (old === this.currentName) {
          this._blobOrder.push(old);
          continue;
        }
        const u = this._blobUrlCache.get(old);
        this._blobUrlCache.delete(old);
        if (u) {
          try { URL.revokeObjectURL(u); } catch (_) {}
        }
      }
    }

    playBGM(name, opts = {}) {
      if (!name || name === '(OFF)') {
        this.stopBGM(opts.fade || 400);
        return;
      }
      const url = this.bgmManifest[name];
      if (!url) {
        console.info('[Audio] BGM not in rendered set:', name);
        return;
      }

      const trackGain = (opts.volume !== undefined && opts.volume > 0 ? opts.volume / 100 : 1.0);
      const targetVol = (this.muted || this._bgAutoMuted) ? 0 : Math.min(1, this.volume * trackGain * this._bgmMul);
      const isJingle = this.isJingle(name);

      // Same track already active: keep seamlessly playing (or unpause if autoplay-stalled) without teardown race!
      if (this.currentName === name && this.currentAudio && !this.currentAudio.ended) {
        this.currentAudio._trackGain = trackGain;
        this.currentAudio._targetVol = targetVol;
        if (this.currentAudio.paused) {
          this.currentAudio.volume = targetVol;
          this.currentAudio.play().catch(() => {});
        } else {
          this.currentAudio.volume = targetVol;
        }
        return;
      }

      const seq = ++this._playSeq;
      const prev = this.currentAudio;
      this.currentAudio = null;
      if (prev) {
        this._clearFade(prev);
        this._fadeOutAndStop(prev, 320);
      }

      this.currentName = name;
      this.currentOpts = opts;
      if (this.onTrackChange) this.onTrackChange(name, this.getLabel(name));

      this._getBgmBlobUrl(name).then((blobUrl) => {
        if (seq !== this._playSeq) return;
        if (!blobUrl) {
          console.warn('[Audio] BGM load failed:', name);
          return;
        }

        const audio = new Audio(blobUrl);
        audio.loop = !isJingle;
        audio._trackGain = trackGain;
        audio._targetVol = targetVol;
        audio._seq = seq;
        this.bgmPlayedOnce = false;
        this.bgmPlayStartMs = performance.now();
        this._lastBgmTime = 0;
        audio.addEventListener('timeupdate', () => {
          if (this.currentAudio !== audio) return;
          const ct = audio.currentTime || 0;
          const dur = audio.duration || 0;
          if ((this._lastBgmTime > 5 && ct < this._lastBgmTime - 2) || (dur > 5 && ct >= dur - 0.35)) {
            this.bgmPlayedOnce = true;
          }
          this._lastBgmTime = ct;
        });
        audio.addEventListener('ended', () => {
          if (this.currentAudio === audio) this.bgmPlayedOnce = true;
        });

        if (!isJingle) {
          this.lastLoopBgm = name;
          this.lastLoopOpts = { volume: opts.volume };
        } else if (!opts.noAutoResume && name !== '僎乕儉僆乕僶乕3') {
          audio.addEventListener('ended', () => {
            if (this.currentAudio === audio && this.lastLoopBgm) {
              this.playBGM(this.lastLoopBgm, { ...this.lastLoopOpts, fadein: 300 });
            }
          }, { once: true });
        }

        // One-time retry on transient audio load error
        let retried = false;
        audio.addEventListener('error', () => {
          if (audio._released || retried || this.currentAudio !== audio) return;
          retried = true;
          setTimeout(() => {
            if (audio._released || this.currentAudio !== audio) return;
            audio.src = blobUrl;
            audio.load();
            audio.volume = this.muted ? 0 : (audio._targetVol || this.volume);
            audio.play().catch(() => {});
          }, 300);
        });

        const fadeMs = Math.min(1200, opts.fadein || 350);
        audio.volume = fadeMs <= 50 ? targetVol : Math.min(targetVol, 0.05);

        this.currentAudio = audio;

        const playPromise = audio.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise.then(() => {
            if (this.currentAudio !== audio) {
              this._releaseAudio(audio);
              return;
            }
            this._fadeIn(audio, fadeMs);
          }).catch(() => {
            // Will be resumed automatically by persistent unlock watchdog on next gesture
            if (this.currentAudio === audio) {
              audio.volume = this.muted ? 0 : audio._targetVol;
            }
          });
        } else {
          this._fadeIn(audio, fadeMs);
        }
      });
    }

    stopBGM(fadeMs = 500) {
      this._playSeq++;
      const prev = this.currentAudio;
      this.currentAudio = null;
      if (prev) {
        this._clearFade(prev);
        this._fadeOutAndStop(prev, fadeMs);
      }
      this.currentName = '';
      this.lastLoopBgm = '';
      this.lastLoopOpts = {};
      if (this.onTrackChange) this.onTrackChange('', '静谧无声');
    }

    memorizeBGM() {
      const candidate = this.getSavableBgm();
      if (candidate) this.memorizedName = candidate;
    }

    playMemorizedBGM() {
      const target = (this.memorizedName && !this.isJingle(this.memorizedName))
        ? this.memorizedName
        : this.lastLoopBgm;
      if (target) this.playBGM(target, { fadein: 350 });
    }

    // Separate battle BGM stack so battle encounters never overwrite RM2K event 11530/11540 memorized BGM!
    pushBattleBGM() {
      const candidate = this.getSavableBgm();
      this.battleSavedBgm = candidate || '';
      this.battleSavedOpts = candidate ? { ...this.lastLoopOpts } : {};
    }

    popBattleBGM() {
      const target = this.battleSavedBgm;
      this.battleSavedBgm = '';
      const opts = this.battleSavedOpts || {};
      this.battleSavedOpts = {};
      if (target && !this.isJingle(target)) {
        this.playBGM(target, { ...opts, fadein: 350 });
      } else {
        this.stopBGM(350);
      }
    }

    _playSeBuffer(ctx, buf, gainVal) {
      if (!ctx || !buf || this.muted || gainVal <= 0.001) return false;
      try {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const gain = ctx.createGain();
        gain.gain.value = gainVal;
        src.connect(gain);
        gain.connect(ctx.destination);
        src.start(0);
        return true;
      } catch (e) {
        return false;
      }
    }

    playSE(name, volume = 80) {
      if (this.muted || !name || name === '(OFF)') return;
      const gainVal = Math.max(0, Math.min(1, (volume / 100) * this.volume * this._seMul * 0.9));
      if (gainVal <= 0.001) return;

      const ctx = this._ensureSeContext();
      const canFetchWebAudio = !!(ctx && (!window.location || window.location.protocol !== 'file:'));
      if (canFetchWebAudio) {
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        const cached = this.seBufferCache.get(name);
        if (cached) {
          if (ctx.state === 'running' && this._playSeBuffer(ctx, cached, gainVal)) return;
          if (ctx.state === 'suspended') {
            ctx.resume().then(() => this._playSeBuffer(ctx, cached, gainVal)).catch(() => {});
            return;
          }
        } else {
          // Single fetch + decode via Web Audio, then play from decoded buffer (eliminates duplicate HTTP requests!)
          const p = this._preloadSeBuffer(name);
          if (p) {
            p.then((buf) => {
              if (this.muted || !buf) return;
              if (ctx.state === 'running') {
                this._playSeBuffer(ctx, buf, gainVal);
              } else {
                ctx.resume().then(() => this._playSeBuffer(ctx, buf, gainVal)).catch(() => {});
              }
            });
            return;
          }
        }
      }

      // Fallback for file:// or environments without Web Audio
      const url = this._resolveSeUrl(name);
      try {
        const audio = new Audio(url);
        audio.volume = gainVal;
        audio.play().catch(() => {});
      } catch (e) {}
    }

    _clearFade(audio) {
      if (audio && audio._fadeTimer) {
        clearInterval(audio._fadeTimer);
        audio._fadeTimer = null;
      }
    }

    _fadeIn(audio, ms) {
      this._clearFade(audio);
      if (this.currentAudio !== audio) return;
      if (ms <= 50) {
        audio.volume = this.muted ? 0 : (audio._targetVol !== undefined ? audio._targetVol : this.volume);
        return;
      }
      const start = performance.now();
      const startVol = audio.volume;
      audio._fadeTimer = setInterval(() => {
        if (this.currentAudio !== audio) {
          this._clearFade(audio);
          return;
        }
        const target = this.muted ? 0 : (audio._targetVol !== undefined ? audio._targetVol : this.volume);
        const t = Math.min(1, (performance.now() - start) / ms);
        audio.volume = this.muted ? 0 : (startVol + (target - startVol) * t);
        if (t >= 1) this._clearFade(audio);
      }, 30);
    }

    _fadeOutAndStop(audio, ms) {
      this._clearFade(audio);
      const startVol = audio.volume;
      if (ms <= 30 || startVol <= 0.01 || audio.paused || this.muted) {
        this._releaseAudio(audio);
        return;
      }
      this._fadingAudios.add(audio);
      const start = performance.now();
      audio._fadeTimer = setInterval(() => {
        if (this.muted) {
          this._clearFade(audio);
          this._releaseAudio(audio);
          return;
        }
        const t = Math.min(1, (performance.now() - start) / ms);
        audio.volume = Math.max(0, startVol * (1 - t));
        if (t >= 1) {
          this._clearFade(audio);
          this._releaseAudio(audio);
        }
      }, 30);
    }
  }

  window.RuinaAudio = new AudioManager();
})();
