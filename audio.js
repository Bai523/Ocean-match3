// audio.js — 海洋三消大冒險 音效與背景音樂（音效師負責）
// 全部用 Web Audio API 即時合成，原創，不使用外部音檔或函式庫。
// 介面見 INTERFACE.md「音效：window.Sfx」。
(function () {
  'use strict';
  var KEY = 'oceanMatch3.audio.v1';
  // 音量（0～1）：玩家在「⚙ 音量」面板用滑桿調整，和開關一起存在 localStorage。初始預設 背景音樂 70%、遊戲音效 80%（使用者指定）
  var DEFAULT_MUSIC_VOL = 0.7, DEFAULT_SFX_VOL = 0.8;
  var state = { sfx: true, music: true, musicVol: DEFAULT_MUSIC_VOL, sfxVol: DEFAULT_SFX_VOL };
  function clamp01(v) { v = +v; return isFinite(v) ? Math.max(0, Math.min(1, v)) : null; }
  try { var s = JSON.parse(localStorage.getItem(KEY) || '{}');
    if (typeof s.sfx === 'boolean') state.sfx = s.sfx;
    if (typeof s.music === 'boolean') state.music = s.music;
    if (s.musicVol != null && clamp01(s.musicVol) != null) state.musicVol = clamp01(s.musicVol);
    if (s.sfxVol != null && clamp01(s.sfxVol) != null) state.sfxVol = clamp01(s.sfxVol); } catch (e) {}
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }

  var ctx = null, master, sfxBus, musicBus, noiseBuf;
  var wantedTrack = null, curTrack = null, musicTimer = null, musicGain = null;
  var lastPlay = {};          // 限流：每種音效的上次播放時間
  var THROTTLE = 0.035;       // 35 ms
  var MUSIC_VOL = 0.16, SFX_VOL = 0.55; // 音量在「預設值」（音樂 70%、音效 80%）時的匯流排增益＝原本的音量，所以預設聽起來和加滑桿前一樣
  // 實際增益：開關關閉 → 0；打開 → 音效＝基準 × 滑桿 ÷ 預設（滑桿 100% 時比原本稍大聲【暫定】）；背景音樂見下方曲線
  // 背景音樂：使用者要求提高 100% 時的上限 → 100% = 原本音量 × MUSIC_MAX_MULT【暫定】。
  //   為了讓預設 70% 仍然和原本一樣大聲，改用冪次曲線 (滑桿 / 70%)^k，k 由「100% 時剛好是 MUSIC_MAX_MULT 倍」算出；
  //   低音量區變化較細、高音量區拉得比較開，比較接近耳朵的感受
  var MUSIC_MAX_MULT = 2.5;
  var MUSIC_CURVE = Math.log(MUSIC_MAX_MULT) / Math.log(1 / DEFAULT_MUSIC_VOL);
  function musicLevel() { return state.music ? MUSIC_VOL * Math.pow(state.musicVol / DEFAULT_MUSIC_VOL, MUSIC_CURVE) : 0; }
  function sfxLevel() { return state.sfx ? SFX_VOL * state.sfxVol / DEFAULT_SFX_VOL : 0; }

  function midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }

  // 建立音訊圖（可傳入 OfflineAudioContext 供測試）
  function build(c) {
    ctx = c;
    var comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 8; comp.ratio.value = 8;
    comp.attack.value = 0.003; comp.release.value = 0.15;
    master = c.createGain(); master.gain.value = 0.85;
    master.connect(comp); comp.connect(c.destination);
    // 所有音效都接到 sfxBus、背景音樂都接到 musicBus：兩個音量各自只影響自己的匯流排
    sfxBus = c.createGain(); sfxBus.gain.value = sfxLevel(); sfxBus.connect(master);
    musicBus = c.createGain(); musicBus.gain.value = musicLevel(); musicBus.connect(master);
    noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
    var d = noiseBuf.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  // 啟動／解鎖音訊。瀏覽器只允許在「使用者操作」的事件裡開始播放：
  //   電腦：滑鼠按下、按鍵都算；手機（觸控）：手指「按下」（touchstart、觸控的 pointerdown）不算，
  //   要等手指「放開」（touchend、觸控的 pointerup）或 click 才算。原本只聽 pointerdown／touchstart，手機上
  //   AudioContext 一直停在 suspended、完全沒有聲音 → 加聽 pointerup／touchend／click，每次操作都檢查一次，直到真的在播放。
  //   另外：iPhone 的 Web Audio 預設走「鈴聲」通道，側邊靜音開關打開就完全無聲；支援 navigator.audioSession 的
  //   Safari（iOS 17 起）改成「播放」類型，像影片一樣不受靜音開關影響【暫定】。
  //   iOS 從背景切回來、來電後 ctx 會變成 interrupted：下一次操作時一樣 resume。
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
  function unlockBlip() { // 舊版 iOS 需要在使用者操作裡真的播一個聲音（無聲的 1 個取樣）才會解鎖
    try { var b = ctx.createBuffer(1, 1, ctx.sampleRate), src = ctx.createBufferSource(); src.buffer = b; src.connect(ctx.destination); src.start(0); } catch (e) {}
  }
  function start() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { build(new AC()); } catch (e) { ctx = null; return; }
      if (wantedTrack) music(wantedTrack);
    }
    if (ctx.state !== 'running') {
      unlockBlip();
      try { var pr = ctx.resume(); if (pr && pr.catch) pr.catch(function () {}); } catch (e) {}
    }
  }
  ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'click', 'keydown'].forEach(function (ev) {
    window.addEventListener(ev, start, { capture: true, passive: true });
  });

  // ---------- 基本音色 ----------
  // 單音：可滑音，指數衰減包絡
  function tone(o) {
    var t = o.t, dur = o.dur || 0.15;
    var osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f, t);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + (o.glide || dur));
    var v = o.vol == null ? 0.3 : o.vol, a = o.attack || 0.004;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(o.bus || sfxBus);
    osc.start(t); osc.stop(t + dur + 0.02);
    return osc;
  }
  // 木琴／鐘琴：基音 + 高泛音
  function mallet(f, t, vol, dur, bus) {
    tone({ f: f, t: t, dur: dur || 0.35, vol: vol, type: 'sine', bus: bus });
    tone({ f: f * 4, t: t, dur: (dur || 0.35) * 0.3, vol: vol * 0.25, type: 'sine', bus: bus });
  }
  // 泡泡：快速向上滑的正弦
  function bubble(t, f, vol) { tone({ f: f, f2: f * 2.6, t: t, dur: 0.09, glide: 0.07, vol: vol || 0.25 }); }
  // 濾波噪音（水花、爆炸、嘩啦）
  function noise(t, dur, vol, ftype, f, f2, q, bus) {
    var src = ctx.createBufferSource(), flt = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuf; src.loop = true;
    flt.type = ftype || 'bandpass'; flt.Q.value = q || 1;
    flt.frequency.setValueAtTime(f || 1200, t);
    if (f2) flt.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(flt); flt.connect(g); g.connect(bus || sfxBus);
    src.start(t); src.stop(t + dur + 0.02);
  }
  function arp(notes, t, step, vol, dur) {
    notes.forEach(function (n, i) { mallet(midi(n), t + i * step, vol, dur); });
  }

  var PENTA = [0, 2, 4, 7, 9]; // 大調五聲音階
  function pentaNote(base, idx) { return base + 12 * Math.floor(idx / 5) + PENTA[idx % 5]; }

  // ---------- 各音效 ----------
  var S = {
    click: function (t) { tone({ f: 1400, f2: 900, t: t, dur: 0.07, vol: 0.3, type: 'triangle' }); },
    swap: function (t) { bubble(t, 500, 0.2); bubble(t + 0.05, 700, 0.15); },
    swapFail: function (t) {
      tone({ f: 420, f2: 300, t: t, dur: 0.12, vol: 0.2, type: 'triangle' });
      tone({ f: 380, f2: 260, t: t + 0.11, dur: 0.14, vol: 0.18, type: 'triangle' });
    },
    match: function (t, o) {
      var c = Math.max(1, Math.min(o.combo || 1, 12));
      var root = pentaNote(72, c - 1);           // 每一波往上走五聲音階
      mallet(midi(root), t, 0.3);
      mallet(midi(root + 7), t + 0.05, 0.18);
      if ((o.count || 3) >= 4) mallet(midi(root + 12), t + 0.1, 0.15);
      bubble(t + 0.02, 600 + c * 60, 0.12);
      if (c >= 3) noise(t, 0.15, 0.05, 'highpass', 5000);  // 連鎖越高加亮晶晶
    },
    specialCreate: function (t, o) {
      var k = o.kind;
      if (k === 'dolphin') { arp([79, 83, 86, 91, 95], t, 0.05, 0.22, 0.4); bubble(t, 700, 0.2); bubble(t + 0.1, 900, 0.2); return; }
      if (k === 'rainbow') { arp([72, 76, 79, 84, 88, 91], t, 0.04, 0.2, 0.4); return; }
      if (k === 'bomb') { tone({ f: 200, f2: 400, t: t, dur: 0.2, vol: 0.25, type: 'triangle' }); mallet(midi(79), t + 0.1, 0.2); return; }
      if (k === 'laser') { tone({ f: 600, f2: 1800, t: t, dur: 0.22, vol: 0.12, type: 'square' }); mallet(midi(84), t + 0.12, 0.2); return; }
      arp([76, 81, 88], t, 0.05, 0.22, 0.3); // lineH / lineV
    },
    specialFire: function (t, o) {
      var e = o.effect;
      if (e === 'lineH' || e === 'lineV') {
        noise(t, 0.35, 0.7, 'bandpass', 600, 4000, 1.2); // 唰——水流
        tone({ f: 500, f2: 1500, t: t, dur: 0.25, vol: 0.28, type: 'triangle' }); mallet(midi(84), t + 0.18, 0.15, 0.25);
      } else if (e === 'bomb' || e === 'bigBomb') {
        var big = e === 'bigBomb';
        tone({ f: big ? 160 : 200, f2: 40, t: t, dur: big ? 0.6 : 0.4, vol: 0.5, type: 'sine' });
        noise(t, big ? 0.7 : 0.45, 0.35, 'lowpass', 2500, 200);
        for (var i = 0; i < (big ? 6 : 3); i++) bubble(t + 0.1 + i * 0.05, 400 + i * 120, 0.12);
      } else if (e === 'laser' || e === 'cross3') {
        tone({ f: 2000, f2: 300, t: t, dur: 0.35, vol: 0.22, type: 'sawtooth' });
        tone({ f: 1000, f2: 2400, t: t, dur: 0.35, vol: 0.15, type: 'square' }); tone({ f: 260, f2: 90, t: t, dur: 0.3, vol: 0.35 });
        noise(t, 0.3, 0.12, 'highpass', 3000);
      } else if (e === 'rainbow' || e === 'boardClear') {
        var n = e === 'boardClear' ? [72, 76, 79, 84, 88, 91, 96, 100] : [72, 76, 79, 84, 88, 91];
        arp(n, t, 0.045, 0.2, 0.5);
        noise(t, 0.6, 0.08, 'highpass', 6000);
        if (e === 'boardClear') tone({ f: 120, f2: 40, t: t, dur: 0.7, vol: 0.4 });
      } else if (e === 'dolphin' || e === 'dolphinTransform' || e === 'dolphin2') {
        // 海豚：嘰嘰叫的滑音 + 歡快琶音 + 水花
        for (var j = 0; j < 3; j++) {
          tone({ f: 1800, f2: 3200, t: t + j * 0.09, dur: 0.07, glide: 0.06, vol: 0.12, type: 'sine' });
        }
        arp([72, 76, 79, 84, 79, 84, 88], t + 0.28, 0.07, 0.2, 0.3);
        noise(t + 0.25, 0.5, 0.15, 'bandpass', 800, 3000, 1.5);
        if (e === 'dolphin2') arp([88, 91, 96], t + 0.8, 0.07, 0.2, 0.4);
        if (e === 'dolphinTransform') arp([84, 88, 91, 96], t + 0.8, 0.05, 0.16, 0.4);
      } else {
        noise(t, 0.3, 0.2, 'bandpass', 1000, 3000);
      }
    },
    orbHit: function (t, o) {
      var k = o.kind;
      if (k === 'attack') { mallet(1760, t, 0.2, 0.15); }                          // 叮
      else if (k === 'aoe') { for (var i = 0; i < 3; i++) mallet(2093 + i * 200, t + i * 0.03, 0.1, 0.08); } // 連擊
      else if (k === 'pierce') { tone({ f: 180, f2: 70, t: t, dur: 0.18, vol: 0.4 }); noise(t, 0.08, 0.2, 'lowpass', 1500); } // 重擊
      else if (k === 'weaken') { tone({ f: 900, f2: 400, t: t, dur: 0.12, vol: 0.15, type: 'square' }); noise(t, 0.1, 0.15, 'highpass', 3000); } // 破盾
      else if (k === 'defense') { mallet(midi(67), t, 0.18, 0.2); mallet(midi(74), t + 0.04, 0.14, 0.25); }   // 增益：低穩
      else if (k === 'evade') { tone({ f: 900, f2: 1600, t: t, dur: 0.12, vol: 0.25 }); }                     // 增益：輕飄
      else if (k === 'heal') { mallet(midi(84), t, 0.15, 0.3); }
      else mallet(1500, t, 0.15, 0.12);
    },
    monsterAttack: function (t, o) {
      if (o.type === 'eel') { tone({ f: 120, t: t, dur: 0.3, vol: 0.2, type: 'sawtooth' }); noise(t, 0.3, 0.35, 'bandpass', 3000, 6000, 2); return; }
      tone({ f: 220, f2: 110, t: t, dur: 0.25, vol: 0.35, type: 'triangle' });
      noise(t, 0.2, 0.1, 'lowpass', 900);
    },
    playerHit: function (t, o) {
      var heavy = (o.damage || 0) >= 15;
      tone({ f: heavy ? 150 : 200, f2: 60, t: t, dur: 0.3, vol: 0.45 });
      noise(t, 0.25, 0.25, 'lowpass', 1200, 300);
    },
    evade: function (t) { tone({ f: 600, f2: 2000, t: t, dur: 0.18, vol: 0.12 }); bubble(t + 0.08, 900, 0.12); },
    // 成功閃避／格擋回血：接在閃避或格擋聲後面，清脆上行的兩聲＋小泡泡
    playerHeal: function (t) { mallet(midi(84), t + 0.12, 0.16, 0.25); mallet(midi(91), t + 0.2, 0.14, 0.35); bubble(t + 0.24, 1400, 0.08); },
    // 怪物死亡（在死亡動畫爆炸那一刻播放）：使用者指定所有敵人統一只用爆炸聲——
    // 短促的「碰」：從 220Hz 往下沉的低音＋爆破雜音；不再分一般／魔王，也不接泡泡聲與叮鈴
    monsterDie: function (t) {
      tone({ f: 220, f2: 55, t: t, dur: 0.45, vol: 0.6 });
      noise(t, 0.5, 0.32, 'lowpass', 2600, 200);
    },
    coin: function (t) { mallet(midi(88), t, 0.15, 0.1); mallet(midi(93), t + 0.06, 0.15, 0.25); },
    win: function (t, o) {
      arp([72, 76, 79, 84], t, 0.12, 0.22, 0.4);
      var st = o.stars != null ? o.stars : 1; // stars: 0 = 只播開場音（星星音效由 starLand 逐顆播放）
      for (var i = 0; i < st; i++) mallet(midi(88 + i * 3), t + 0.55 + i * 0.18, 0.2, 0.5);
    },
    // 通關頒獎：每顆星落地一聲，音高逐顆升高；最後一顆加和弦與亮音
    starLand: function (t, o) {
      var i = o.index || 0;
      mallet(midi(84 + i * 4), t, 0.22, 0.45);
      bubble(t, 500 + i * 120, 0.08);
      if (o.final) {
        arp([72 + i * 4, 76 + i * 4, 79 + i * 4], t + 0.04, 0.03, 0.16, 0.6);
        noise(t + 0.05, 0.4, 0.05, 'highpass', 7000);
      }
    },
    lose: function (t) { arp([67, 64, 60, 55], t, 0.18, 0.2, 0.5); },
    upgrade: function (t) { arp([72, 79, 84, 91], t, 0.06, 0.2, 0.4); bubble(t, 600, 0.12); },
    // 關卡進入轉場（DESIGN 第四十九節）：音量都很小，不蓋過音樂
    diveDown: function (t) { noise(t, 0.45, 0.05, 'lowpass', 900, 300, 0.7); },                  // 變暗：柔和水流
    diveBubbles: function (t) { for (var i = 0; i < 6; i++) bubble(t + i * 0.06 + Math.random() * 0.03, 380 + Math.random() * 520, 0.07); }, // 泡泡湧出
    diveArrive: function (t) { noise(t, 0.6, 0.035, 'bandpass', 500, 260, 0.8); mallet(midi(72), t + 0.05, 0.05, 0.6); }, // 新場景浮現：短暫水下環境音
    unlock: function (t) { arp([67, 72, 76, 79, 84, 88], t, 0.08, 0.2, 0.5); noise(t + 0.4, 0.5, 0.06, 'highpass', 6000); }
    // 第一百三十四節：血條緩衝結算的所有專用音效（起始音、進度音、完成音）已依製作人企劃書移除
  };

  // 回傳 true = 有播放；false = 被略過（未啟動、關閉、限流、名稱不存在）
  function playAt(name, opts, now) {
    if (!S[name]) return false;
    // orbHit 依 kind 分開限流，其餘依名稱
    var key = name + (name === 'orbHit' && opts ? ':' + opts.kind : '');
    if (lastPlay[key] != null && now - lastPlay[key] < THROTTLE) return false;
    lastPlay[key] = now;
    try { S[name](now + 0.005, opts || {}); } catch (e) { return false; /* 音效不可讓遊戲壞掉 */ }
    return true;
  }
  function play(name, opts) {
    if (!ctx || !state.sfx || ctx.state !== 'running') return false;
    return playAt(name, opts, ctx.currentTime);
  }

  // ---------- 背景音樂 ----------
  // 每首：bpm、和弦根音序列、旋律（midi，0 = 休止），每格八分音符
  var TRACKS = {
    menu: { bpm: 92, wave: 'sine',
      bass: [48, 48, 45, 45, 41, 41, 43, 43],
      mel: [72, 0, 76, 79, 77, 0, 76, 72, 69, 0, 72, 76, 74, 0, 72, 0,
            65, 0, 69, 72, 74, 72, 69, 0, 67, 0, 71, 74, 72, 0, 0, 0] },
    battle: { bpm: 132, wave: 'triangle',
      bass: [48, 48, 53, 53, 50, 50, 55, 55],
      mel: [72, 74, 76, 79, 76, 74, 72, 0, 77, 76, 74, 77, 76, 0, 72, 0,
            74, 76, 77, 81, 79, 77, 76, 74, 79, 0, 76, 0, 74, 72, 74, 0] },
    boss: { bpm: 140, wave: 'triangle',
      bass: [45, 45, 46, 46, 45, 45, 40, 40],
      mel: [69, 0, 72, 69, 70, 0, 69, 0, 69, 72, 76, 75, 76, 0, 72, 0,
            69, 0, 72, 69, 70, 0, 74, 72, 71, 0, 68, 0, 64, 0, 0, 0] }
  };
  // ---------- 第一百一十九節：七章戰鬥音樂（每章「一般主題」＋「頭目變奏」，共 14 首；全部即時合成、原創） ----------
  // 寫法：mel＝旋律，每個記號一個八分音符（音名＋八度，例如 C5、Bb4；「-」延長前一個音；「.」休止；「|」只是小節線方便閱讀）
  //       chords＝每小節一個和弦；頭目版用 from 直接沿用同章一般版的 mel 與 chords，所以核心主旋律一定相同，只改速度、配器、低音與鼓
  //       bass.pat：每小節 8 格，R 根音、3 三音、5 五音、O 高八度根音、- 延長、. 休止
  //       drums：每種鼓 8 格（x 打、X 重打），fill＝每 8 小節最後一小節換的過門
  var NOTE_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  var CHORD_IV = { '': [0, 4, 7], m: [0, 3, 7], '7': [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], sus4: [0, 5, 7], dim: [0, 3, 6] };
  function noteNum(s) {
    var m = /^([A-G])([#b]?)(\d)$/.exec(s); if (!m) return 0;
    return 12 * (+m[3] + 1) + NOTE_PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  }
  function parseLine(str) { // → [{ i: 第幾格, m: midi, len: 幾格 }]
    var tok = str.replace(/\|/g, ' ').trim().split(/\s+/), out = [], last = null;
    tok.forEach(function (k, i) {
      if (k === '-') { if (last) last.len++; return; }
      if (k === '.') { last = null; return; }
      last = { i: i, m: noteNum(k), len: 1 }; out.push(last);
    });
    return { notes: out, steps: tok.length };
  }
  function parseChord(s) {
    var m = /^([A-G])([#b]?)(.*)$/.exec(s), pc = (NOTE_PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12;
    var iv = CHORD_IV[m[3]] || CHORD_IV[''], root = 54 + ((pc - 6 + 12) % 12); // 和弦根音放在 F#3～F4
    return { pc: pc, iv: iv, notes: iv.map(function (x) { return root + x; }) };
  }

  // 音色：全部接到 o.bus（＝目前這首歌的 musicGain）
  function voice(o) {
    var c = ctx, t = o.t, dur = Math.max(0.03, o.dur), v = o.vol, a = o.attack || 0.005;
    var g = c.createGain(), flt = null;
    if (o.lp) {
      flt = c.createBiquadFilter(); flt.type = 'lowpass'; flt.Q.value = o.q || 0.7;
      flt.frequency.setValueAtTime(o.lp, t);
      if (o.lpPeak) flt.frequency.linearRampToValueAtTime(o.lpPeak, t + 0.07);
      if (o.lpEnd) flt.frequency.exponentialRampToValueAtTime(o.lpEnd, t + dur);
      g.connect(flt); flt.connect(o.bus);
    } else g.connect(o.bus);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + a);
    if (o.hold) { // 持續音（管、弦、人聲）：保持到快結束再收
      var rel = Math.min(o.release || 0.12, dur * 0.5);
      g.gain.linearRampToValueAtTime(v * 0.8, t + Math.max(a + 0.01, dur - rel));
    }
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    var n = o.detune ? 2 : 1, oscs = [];
    for (var k = 0; k < n; k++) {
      var osc = c.createOscillator(); osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(o.f, t);
      if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + (o.glide || dur));
      if (o.detune) osc.detune.value = k ? o.detune : -o.detune;
      osc.connect(g); osc.start(t); osc.stop(t + dur + 0.05); oscs.push(osc);
    }
    if (o.vib) { // 顫音：0.25 秒後慢慢加深
      var lfo = c.createOscillator(), lg = c.createGain();
      lfo.frequency.value = 5.2; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(o.f * o.vib, t + 0.35);
      lfo.connect(lg); oscs.forEach(function (x) { lg.connect(x.frequency); });
      lfo.start(t); lfo.stop(t + dur + 0.05);
    }
  }
  var INST = {
    xylo: function (f, t, d, v, b) { var e = Math.min(0.55, d + 0.25); voice({ f: f, t: t, dur: e, vol: v, bus: b }); voice({ f: f * 4, t: t, dur: e * 0.3, vol: v * 0.22, bus: b }); },
    glock: function (f, t, d, v, b) { voice({ f: f, t: t, dur: 1.1, vol: v, bus: b }); voice({ f: f * 2.76, t: t, dur: 0.35, vol: v * 0.3, bus: b }); },
    pluck: function (f, t, d, v, b) { voice({ f: f, t: t, dur: Math.min(0.45, d + 0.2), vol: v, type: 'triangle', lp: 3200, lpEnd: 700, bus: b }); },
    flute: function (f, t, d, v, b) { voice({ f: f, t: t, dur: d, vol: v, attack: 0.05, hold: true, release: 0.1, vib: 0.006, bus: b });
      voice({ f: f * 2, t: t, dur: d, vol: v * 0.12, attack: 0.06, hold: true, bus: b }); },
    reed: function (f, t, d, v, b) { voice({ f: f, t: t, dur: d, vol: v, type: 'square', lp: 900, attack: 0.05, hold: true, release: 0.15, bus: b }); },
    piano: function (f, t, d, v, b) { var e = Math.max(0.6, Math.min(1.6, d + 0.4)); voice({ f: f, t: t, dur: e, vol: v, type: 'triangle', lp: 4000, lpEnd: 900, bus: b });
      voice({ f: f * 2, t: t, dur: e * 0.35, vol: v * 0.18, bus: b }); },
    strings: function (f, t, d, v, b) { voice({ f: f, t: t, dur: d, vol: v, type: 'sawtooth', detune: 7, lp: 2000, attack: 0.1, hold: true, release: 0.18, vib: 0.004, bus: b }); },
    cello: function (f, t, d, v, b) { voice({ f: f, t: t, dur: d, vol: v, type: 'sawtooth', lp: 800, attack: 0.03, hold: true, release: 0.08, bus: b }); },
    brass: function (f, t, d, v, b) { voice({ f: f, t: t, dur: d, vol: v, type: 'sawtooth', lp: 500, lpPeak: 2600, lpEnd: 1100, attack: 0.03, hold: true, release: 0.06, bus: b }); },
    horn: function (f, t, d, v, b) { voice({ f: f, t: t, dur: d, vol: v, type: 'sawtooth', lp: 400, lpPeak: 1500, lpEnd: 800, attack: 0.06, hold: true, release: 0.15, vib: 0.003, bus: b });
      voice({ f: f, t: t, dur: d, vol: v * 0.5, type: 'triangle', attack: 0.06, hold: true, release: 0.15, bus: b }); },
    glass: function (f, t, d, v, b) { var e = Math.max(1.2, d + 0.5); voice({ f: f, t: t, dur: e, vol: v, attack: 0.07, vib: 0.003, bus: b });
      voice({ f: f * 2, t: t, dur: e * 0.6, vol: v * 0.15, attack: 0.07, bus: b }); },
    synth: function (f, t, d, v, b) { voice({ f: f, t: t, dur: d, vol: v, type: 'triangle', detune: 10, lp: 1600, attack: 0.25, hold: true, release: 0.3, bus: b }); },
    sawpad: function (f, t, d, v, b) { voice({ f: f, t: t, dur: d, vol: v, type: 'sawtooth', detune: 12, lp: 1200, attack: 0.08, hold: true, release: 0.15, bus: b }); },
    choir: function (f, t, d, v, b) { voice({ f: f, t: t, dur: d, vol: v, type: 'sawtooth', detune: 12, lp: 1000, q: 2.5, attack: 0.3, hold: true, release: 0.35, vib: 0.005, bus: b }); },
    // 第一百二十節新增：空靈長笛（顫音較淺、較柔）、海洋合成器（濾波慢慢打開）、水滴、低音銅管、空靈鐘聲
    airflute: function (f, t, d, v, b) { voice({ f: f, t: t, dur: d, vol: v, attack: 0.07, hold: true, release: 0.15, vib: 0.0025, bus: b });
      voice({ f: f, t: t, dur: d, vol: v * 0.18, type: 'triangle', lp: 1800, attack: 0.08, hold: true, release: 0.15, bus: b }); },
    ocean: function (f, t, d, v, b) { voice({ f: f, t: t, dur: d, vol: v, type: 'sawtooth', detune: 14, lp: 380, lpEnd: 1300, attack: 0.6, hold: true, release: 0.5, bus: b }); },
    drop: function (f, t, d, v, b) { voice({ f: f, f2: f * 1.5, glide: 0.04, t: t, dur: 0.16, vol: v, bus: b }); },
    lowbrass: function (f, t, d, v, b) { voice({ f: f, t: t, dur: d, vol: v, type: 'sawtooth', detune: 5, lp: 280, lpPeak: 1300, lpEnd: 650, attack: 0.05, hold: true, release: 0.1, bus: b }); },
    chime: function (f, t, d, v, b) { voice({ f: f, t: t, dur: 2.2, vol: v, attack: 0.01, bus: b }); voice({ f: f * 3.01, t: t, dur: 0.9, vol: v * 0.2, bus: b }); },
    bassPluck: function (f, t, d, v, b) { voice({ f: f, t: t, dur: Math.min(d, 0.5), vol: v, type: 'triangle', lp: 1200, lpEnd: 300, bus: b }); },
    bassSoft: function (f, t, d, v, b) { voice({ f: f, t: t, dur: d, vol: v, type: 'triangle', lp: 700, attack: 0.04, hold: true, release: 0.2, bus: b }); },
    bassSaw: function (f, t, d, v, b) { voice({ f: f, t: t, dur: d, vol: v, type: 'sawtooth', lp: 650, lpEnd: 250, attack: 0.005, hold: true, release: 0.05, bus: b }); }
  };
  var DRUM = {
    k: function (t, v, b) { voice({ f: 140, f2: 45, glide: 0.12, t: t, dur: 0.24, vol: 0.55 * v, bus: b }); },
    s: function (t, v, b) { noise(t, 0.13, 0.22 * v, 'bandpass', 1800, 0, 0.9, b); voice({ f: 190, t: t, dur: 0.08, vol: 0.12 * v, type: 'triangle', bus: b }); },
    r: function (t, v, b) { noise(t, 0.06, 0.1 * v, 'bandpass', 2200, 0, 1, b); },
    h: function (t, v, b) { noise(t, 0.035, 0.07 * v, 'highpass', 8000, 0, 1, b); },
    o: function (t, v, b) { noise(t, 0.16, 0.06 * v, 'highpass', 7000, 0, 1, b); },
    c: function (t, v, b) { noise(t, 0.06, 0.06 * v, 'highpass', 5000, 0, 1, b); },
    t: function (t, v, b) { voice({ f: 105, f2: 72, glide: 0.3, t: t, dur: 0.5, vol: 0.42 * v, bus: b }); },
    w: function (t, v, b) { voice({ f: 880, t: t, dur: 0.06, vol: 0.12 * v, bus: b }); voice({ f: 1320, t: t, dur: 0.03, vol: 0.05 * v, bus: b }); },
    B: function (t, v, b) { voice({ f: 72, f2: 36, glide: 0.35, t: t, dur: 0.9, vol: 0.5 * v, bus: b }); noise(t, 0.3, 0.12 * v, 'lowpass', 260, 0, 0.7, b); }, // 第一百二十節：深沉大鼓
    C: function (t, v, b) { noise(t, 1.4, 0.1 * v, 'highpass', 3500, 0, 0.7, b); }
  };
  var DRUM_ORDER = ['B', 'k', 's', 'r', 'h', 'o', 'c', 't', 'w'];

  var CH_TRACKS = {
    // 第 1 章：第一百二十一節起恢復使用原本的 'battle'／'boss'（上方 TRACKS），不在這裡定義
    // 第 2 章 海藻森林：神祕海洋探索、若隱若現的危機（空靈長笛、海洋合成器、水滴、柔和弦樂；不用木魚與帶顫音的笛子）
    //   第一百二十五節：用「作曲技能」重新製作——36 小節五段（A1 鋪陳→A2 加入副旋律→B 對比段＋調外 A 和弦→BR 4 小節減法間奏→A3 再現）；
    //   動機「E —— F# G ——｜F# —— E D ——」（長—短—長的漂浮節奏）；記憶點＝鐘琴在句尾回應動機尾音 F#-E-D#；樂器分段進出、力度有起伏
    ch2_battle: { bpm: 100, amp: 0.43,
      // 段落：A1（1–8）｜A2（9–16）｜B（17–24）｜BR 間奏（25–28）｜A3 再現（29–36）
      mel: 'E5 - - F#5 G5 - - - | F#5 - - E5 D5 - - - | E5 - - F#5 G5 - - - | F#5 - - - D#5 - - - | G5 - - - E5 - - - | F#5 - - G5 A5 - - - | G5 - - F#5 E5 - - - | D#5 - - - - - . . | ' +
           'E5 - - F#5 G5 - - - | F#5 - - E5 D5 - - - | E5 - - F#5 G5 - - - | F#5 - - - D#5 - - - | G5 - - A5 B5 - - - | A5 - - - F#5 - - - | F#5 - - E5 D#5 - - - | E5 - - - - - . . | ' +
           'E5 - - D5 C5 - - - | D5 - - - B4 - - - | C#5 - - D5 E5 - - - | G5 - - - - - . . | G5 - - F#5 E5 - - - | F#5 - - - A5 - - - | B5 - - A5 F#5 - - - | D#5 - - - - - . . | ' +
           'E5 - - - - - F#5 - | G5 - - - - - - - | E5 - - - - - D5 - | D#5 - - - - - . . | ' +
           'E5 - - F#5 G5 - - - | F#5 - - E5 D5 - - - | E5 - - F#5 G5 - - - | F#5 - - - D#5 - - - | G5 - - A5 B5 - - - | A5 - - B5 A5 - - - | F#5 - - - D#5 - - - | E5 - - - - - . .',
      chords: 'Em D Em B7 Cmaj7 D Em B7 Em D Em B7 Cmaj7 D B7 Em C G A Em C D Bm B7 Em C Am B7 Em D Em B7 Cmaj7 D B7 Em',
      lead: [{ inst: 'airflute', vol: 0.2 }],
      lines: [{ inst: 'glock', vol: 0.035, bars: { 4: '. . . . F#6 - E6 D#6', 12: '. . . . F#6 - E6 D#6', 24: '. . . . F#6 - E6 D#6', 28: '. . . . F#6 - E6 D#6', 36: '. . . . G6 - F#6 E6' } }],
      bass: { pat: 'R-----5-', inst: 'bassSoft', vol: 0.24, on: '....xxxx xxxxxxxx xxxxxxxx .... xxxxxxxx' },
      pads: [{ style: 'sustain', inst: 'ocean', vol: 0.035 }, { style: 'sustain', inst: 'strings', vol: 0.02, on: '........ xxxxxxxx xxxxxxxx .... xxxxxxxx' }, { style: 'arp', inst: 'drop', vol: 0.05, oct: 12, every: 2, on: '........ ........ xxxxxxxx .... xxxxxxxx' }, { style: 'guide', inst: 'strings', vol: 0.04, lo: 59, on: '........ xxxxxxxx ........ xxxx xxxxxxxx' }],
      dset: { a: { k: 'x.......', c: '..x...x.' }, b: { k: 'x...x...', c: '..x...x.', h: '.x.x.x.x' }, f: { k: 'x.......', c: '..x.x.xX' } },
      dmap: '..aaaaaa aaaaaaaf bbbbbbbb ...f bbbbbbbf',
      dyn: '44555556 66666667 77778888 3345 88889998',
      hum: { lead: 0.012, bass: -0.004, jit: 0.008, vel: 0.08 },
      dv: 0.6 },
    ch2_boss: { from: 'ch2_battle', bpm: 114, amp: 0.58,
      lead: [{ inst: 'airflute', vol: 0.2 }, { inst: 'strings', vol: 0.065, oct: -12, on: '........ xxxxxxxx xxxxxxxx .... xxxxxxxx' }],
      bass: { pat: 'R.RR.RR.', inst: 'bassSaw', vol: 0.16, on: 'xxxxxxxx xxxxxxxx xxxxxxxx .... xxxxxxxx' },
      pads: [{ style: 'sustain', inst: 'ocean', vol: 0.045 }, { style: 'arp', inst: 'drop', vol: 0.05, oct: 12, every: 1, on: '........ xxxxxxxx xxxxxxxx xxxx xxxxxxxx' }, { style: 'guide', inst: 'strings', vol: 0.045, lo: 59, on: '........ xxxxxxxx ........ xxxx xxxxxxxx' }],
      dset: { a: { k: 'x..x..x.', s: '....x...', h: '.x.x.x.x' }, b: { k: 'x..x..x.', s: '....x...', h: 'xxxxxxxx' }, f: { k: 'x.......', s: '....xxxX', r: '..x.x...' }, p: { k: 'x...x...' } },
      dmap: 'aaaaaaaa aaaaaaaf bbbbbbbb pppf bbbbbbbf',
      dyn: '66666667 77777778 88889999 4456 88999999',
      crash: true,
      crashAt: [1, 17, 29],
      hum: { lead: 0.012, bass: -0.004, jit: 0.008, vel: 0.08 },
      dv: 0.85 },

    // 第 3 章 沉船遺跡：古老、優美、神祕，帶尋找夥伴的推進感（鋼琴主奏、鐘聲、大提琴四分音推進）
    //   第一百二十五節：用「作曲技能」重新製作——同上五段；動機「A B C ——｜E D C ——」（四分音級進、先上再迴轉）；
    //   B 段把同一動機放到 F 和弦上重配和聲、再上行模進，加調外 Bb 和弦與 F→G# 增二度帶古老色彩；記憶點＝鐘聲五度呼喚
    ch3_battle: { bpm: 108, amp: 0.94,
      // 段落：A1（1–8）｜A2（9–16）｜B（17–24）｜BR 間奏（25–28）｜A3 再現（29–36）
      mel: 'A4 - B4 - C5 - - - | E5 - D5 - C5 - - - | B4 - C5 - D5 - - - | E5 - - - - - . . | C5 - B4 - A4 - - - | G4 - A4 - C5 - - - | D5 - C5 - A4 - - - | B4 - - - - - . . | ' +
           'A4 - B4 - C5 - - - | E5 - D5 - C5 - - - | B4 - C5 - D5 - - - | E5 - - - - - . . | C5 - D5 - F5 - - - | D5 - - - B4 - - - | B4 - - - G#4 - - - | A4 - - - - - . . | ' +
           'A4 - B4 - C5 - - - | D5 - E5 - D5 - - - | E5 - F5 - G5 - - - | E5 - - - - - . . | F5 - E5 - D5 - - - | D5 - - - F5 - - - | E5 - F5 - G#5 - - - | E5 - - - - - . . | ' +
           'C5 - - - - - B4 - | A4 - - - - - - - | C5 - - - - - D5 - | B4 - - - - - . . | ' +
           'A4 - B4 - C5 - - - | E5 - D5 - C5 - - - | B4 - C5 - D5 - - - | E5 - - - - - . . | C5 - D5 - F5 - - - | D5 - E5 - D5 - B4 - | B4 - - - G#4 - - - | A4 - - - - - . .',
      chords: 'Am C G E F C Dm E Am C G E F G E Am F G C Am Dm Bb E E Am F Dm7 E Am C G E F G E Am',
      lead: [{ inst: 'piano', vol: 0.22 }],
      lines: [{ inst: 'chime', vol: 0.045, bars: { 4: '. . . . B5 - E6 -', 12: '. . . . B5 - E6 -', 22: '. . . . Bb5 - D6 -', 28: '. . . . B5 - E6 -', 36: '. . . . A5 - C6 E6' } }],
      bass: { pat: 'R-R-R-R-', inst: 'cello', vol: 0.12, on: 'xxxxxxxx xxxxxxxx xxxxxxxx .... xxxxxxxx' },
      pads: [{ style: 'sustain', inst: 'strings', vol: 0.03, on: '........ xxxxxxxx xxxxxxxx xxxx xxxxxxxx' }, { style: 'bell', inst: 'chime', vol: 0.05, oct: 12, every: 2, on: 'xxxxxxxx xxxxxxxx ........ .... xxxxxxxx' }, { style: 'guide', inst: 'strings', vol: 0.04, lo: 57, on: '........ xxxxxxxx xxxxxxxx .... xxxxxxxx' }],
      dset: { a: { k: 'x..x..x.', c: '..x...x.' }, b: { k: 'x..x..x.', c: '..x...x.', h: '.x.x.x.x' }, f: { k: 'x..x....', c: '....x.xx', t: 'x.x.....' } },
      dmap: '....aaaa aaaaaaaf bbbbbbfb .... bbbbbbbf',
      dyn: '55556666 66667777 77788889 4444 88889999',
      hum: { lead: 0.012, bass: -0.004, jit: 0.008, vel: 0.08 },
      dv: 0.6 },
    ch3_boss: { from: 'ch3_battle', bpm: 122, amp: 0.91,
      lead: [{ inst: 'piano', vol: 0.21 }, { inst: 'strings', vol: 0.07, oct: -12, on: '....xxxx xxxxxxxx xxxxxxxx .... xxxxxxxx' }],
      bass: { pat: 'RRRRRRRR', inst: 'cello', vol: 0.12, on: 'xxxxxxxx xxxxxxxx xxxxxxxx .... xxxxxxxx' },
      pads: [{ style: 'sustain', inst: 'strings', vol: 0.035 }, { style: 'bell', inst: 'chime', vol: 0.05, oct: 12, every: 1, on: 'xxxxxxxx xxxxxxxx ........ xxxx xxxxxxxx' }, { style: 'guide', inst: 'strings', vol: 0.045, lo: 57, on: '........ xxxxxxxx xxxxxxxx .... xxxxxxxx' }],
      dset: { a: { k: 'x..x..x.', s: '....x...', h: 'xxxxxxxx' }, b: { k: 'x..x.xx.', s: '....x...', h: 'xxxxxxxx' }, f: { k: 'x..x....', s: '....xxxX', t: 'x.x.....' }, p: { k: 'x...x...', h: 'x.x.x.x.' } },
      dmap: 'aaaaaaaa aaaaaaaf bbbbbbfb pppf bbbbbbbf',
      dyn: '66666677 77777778 88888999 5556 88999999',
      crash: true,
      crashAt: [1, 17, 29],
      hum: { lead: 0.012, bass: -0.004, jit: 0.008, vel: 0.08 },
      dv: 0.85 },

    // 第 4 章 深海水母：夢幻、唯美、優雅漂浮（玻璃琴＋柔和鋼琴、合成器長音、玻璃琶音）
    //   第一百二十五節：用「作曲技能」重新製作——同上五段；動機「A —— C D｜F ——— E」（長音上浮），第 3–4 小節是它的倒影（往下飄）；
    //   B 段 Bbm（調外）留一點潛藏的危機；BR 把動機尾音放慢一倍；記憶點＝鐘琴「G A C」小琶音
    ch4_battle: { bpm: 90, amp: 0.62,
      // 段落：A1（1–8）｜A2（9–16）｜B（17–24）｜BR 間奏（25–28）｜A3 再現（29–36）
      mel: 'A4 - - - C5 - D5 - | F5 - - - - - E5 - | D5 - - - C5 - A4 - | G4 - - - - - . . | A4 - - - C5 - D5 - | F5 - - - - - G5 - | A5 - - - G5 - E5 - | C5 - - - - - . . | ' +
           'A4 - - - C5 - D5 - | F5 - - - - - E5 - | D5 - - - C5 - A4 - | G4 - - - - - . . | A4 - - - C5 - D5 - | F5 - - - - - G5 - | G5 - - - E5 - - - | F5 - - - - - . . | ' +
           'D5 - - - F5 - - - | A5 - - - - - G5 - | F5 - - - D5 - - - | E5 - - - - - . . | F5 - - - A5 - - - | Bb5 - - - - - . . | A5 - - - - - G5 - | E5 - - - - - . . | ' +
           'C5 - - - - - - - | D5 - - - - - - - | F5 - - - - - D5 - | C5 - - - - - . . | ' +
           'A4 - - - C5 - D5 - | F5 - - - - - E5 - | D5 - - - C5 - A4 - | G4 - - - - - . . | A4 - - - C5 - D5 - | F5 - - - - - G5 - | G5 - - - E5 - D5 - | C5 - - - - - . .',
      chords: 'Fmaj7 Bbmaj7 Dm7 C Fmaj7 Bbmaj7 Am7 C7 Fmaj7 Bbmaj7 Dm7 C Fmaj7 Bbmaj7 C7 F Dm7 Bbmaj7 Gm7 C Dm7 Bbm Fmaj7 C7 Am7 Dm7 Bbmaj7 C7 Fmaj7 Bbmaj7 Dm7 C Fmaj7 Bbmaj7 C7 F',
      lead: [{ inst: 'glass', vol: 0.19 }, { inst: 'piano', vol: 0.06, on: '....xxxx xxxxxxxx xxxxxxxx .... xxxxxxxx' }],
      lines: [{ inst: 'glock', vol: 0.035, bars: { 4: '. . . . G5 A5 C6 -', 12: '. . . . G5 A5 C6 -', 20: '. . . . G5 A5 C6 -', 30: '. . . . F5 A5 C6 -', 36: '. . . . F5 A5 C6 F6' } }],
      bass: { pat: 'R---5---', inst: 'bassSoft', vol: 0.22, on: '....xxxx xxxxxxxx xxxxxxxx .... xxxxxxxx' },
      pads: [{ style: 'sustain', inst: 'synth', vol: 0.035 }, { style: 'sustain', inst: 'strings', vol: 0.02, on: '........ xxxxxxxx xxxxxxxx xxxx xxxxxxxx' }, { style: 'arp', inst: 'glass', vol: 0.022, oct: 12, every: 1, on: 'xxxxxxxx xxxxxxxx ........ xxxx xxxxxxxx' }, { style: 'guide', inst: 'strings', vol: 0.035, lo: 57, on: '........ ........ xxxxxxxx .... xxxxxxxx' }],
      dset: { g: { k: 'x...x...' }, a: { k: 'x...x...', c: '..x...x.' }, b: { k: 'x...x...', c: '..x...x.', h: '.x.x.x.x' }, f: { k: 'x.......', c: '..x.x.xx' } },
      dmap: 'gggggggg aaaaaaaa bbbbbbbf .... bbbbbbbf',
      dyn: '44445555 55556666 66777788 3333 77778888',
      hum: { lead: 0.012, bass: -0.004, jit: 0.008, vel: 0.08 },
      dv: 0.5 },
    ch4_boss: { from: 'ch4_battle', bpm: 104, amp: 0.82,
      lead: [{ inst: 'glass', vol: 0.19 }, { inst: 'piano', vol: 0.06 }, { inst: 'strings', vol: 0.06, oct: -12, on: '........ xxxxxxxx xxxxxxxx .... xxxxxxxx' }],
      bass: { pat: 'R.RR.RR.', inst: 'bassSaw', vol: 0.15, on: 'xxxxxxxx xxxxxxxx xxxxxxxx .... xxxxxxxx' },
      pads: [{ style: 'sustain', inst: 'synth', vol: 0.045 }, { style: 'arp', inst: 'glass', vol: 0.028, oct: 12, every: 1 }, { style: 'guide', inst: 'strings', vol: 0.04, lo: 57, on: '........ xxxxxxxx xxxxxxxx xxxx xxxxxxxx' }],
      dset: { a: { k: 'x..x..x.', s: '....x...', h: '.x.x.x.x' }, b: { k: 'x..x..x.', s: '....x...', h: 'xxxxxxxx' }, f: { k: 'x.......', s: '....x.xX', t: 'x..x....' }, p: { k: 'x.......' } },
      dmap: 'aaaaaaaa aaaaaaaf bbbbbbbb pppf bbbbbbbf',
      dyn: '55556666 66667777 77888899 4455 88889999',
      crash: true,
      crashAt: [1, 17, 29],
      hum: { lead: 0.012, bass: -0.004, jit: 0.008, vel: 0.08 },
      dv: 0.8 },

    // 第 5 章 極地冰海：寒冷旅程、堅持前進（G 大調；鋼琴＋鐘琴、溫暖弦樂）
    ch5_battle: { bpm: 108, amp: 0.5,
      mel: 'B5 - - - D6 - G5 - | A5 - - - F#5 - D5 - | E5 - G5 - B5 - E6 - | D6 - - - C6 - - - |' +
           'B5 - - - D6 - G6 - | F#6 - E6 - D6 - A5 - | C6 - B5 - A5 - G5 - | A5 - - - . . . . |' +
           'E5 - G5 - C6 - E6 - | D6 - - - B5 - G5 - | C6 - - - A5 - E5 - | G5 - - - B5 - - - |' +
           'E6 - - - D6 - C6 - | B5 - D6 - G6 - - - | F#6 - - - E6 - D6 - | A5 - - - - - . .',
      chords: 'G D Em C G D C D C G Am Em C G D D',
      lead: [{ inst: 'piano', vol: 0.18 }, { inst: 'glock', vol: 0.045, oct: 12 }],
      bass: { pat: 'R---5---', inst: 'bassSoft', vol: 0.24 },
      pads: [{ style: 'sustain', inst: 'strings', vol: 0.04 }],
      drums: { k: 'x...x...', h: '..x...x.' }, dv: 0.6 },
    ch5_boss: { from: 'ch5_battle', bpm: 124, amp: 0.89,
      lead: [{ inst: 'piano', vol: 0.18 }, { inst: 'glock', vol: 0.04, oct: 12 }, { inst: 'strings', vol: 0.06, oct: -12 }],
      bass: { pat: 'R.R.R.5.', inst: 'bassSaw', vol: 0.17 },
      pads: [{ style: 'sustain', inst: 'strings', vol: 0.045 }],
      drums: { k: 'x...x...', s: '..x...x.', r: '.....x.x', h: 'xxxxxxxx' }, fill: { k: 'x...x...', s: '..x.xxxx', t: 'x.......' }, crash: true, dv: 0.85 },

    // 第 6 章 鯊魚軍事要塞：沉穩、強硬、軍事壓迫、突破最後防線（低音銅管＋銅管、斷奏弦樂、深沉大鼓）
    //   第一百二十五節：用「作曲技能」重新製作——同上五段；動機「C ——— C — D Eb｜D ——」（同音反覆＋往上推，像行軍口令）；
    //   B 段轉到 Eb 大調並用調外 Db 和弦增加壓迫；BR 只剩大鼓心跳；記憶點＝每句尾的銅管兩連擊，最後一次改成三連擊
    ch6_battle: { bpm: 112, amp: 0.64,
      // 段落：A1（1–8）｜A2（9–16）｜B（17–24）｜BR 間奏（25–28）｜A3 再現（29–36）
      mel: 'C5 - - - C5 - D5 Eb5 | D5 - - - - - . . | C5 - - - C5 - D5 Eb5 | F5 - - - - - . . | Eb5 - - - Eb5 - F5 G5 | Ab5 - - - - - . . | G5 - - F5 D5 - - - | D5 - - - B4 - - - | ' +
           'C5 - - - C5 - D5 Eb5 | D5 - - - - - . . | C5 - - - C5 - D5 Eb5 | F5 - - - - - . . | Eb5 - - - Eb5 - F5 G5 | F5 - - - D5 - - - | D5 - - - B4 - - - | C5 - - - - - . . | ' +
           'Eb5 - - - C5 - - - | D5 - - - F5 - - - | G5 - - - G5 - Ab5 Bb5 | G5 - - - - - . . | Ab5 - - - Ab5 - Bb5 C6 | Ab5 - - - F5 - - - | G5 - - F5 D5 - - - | B4 - - - - - . . | ' +
           'C5 - - - - - - - | C5 - - - - - D5 - | Eb5 - - - - - - - | D5 - - - - - . . | ' +
           'C5 - - - C5 - D5 Eb5 | D5 - - - - - . . | C5 - - - C5 - D5 Eb5 | F5 - - - - - . . | Eb5 - - - Eb5 - F5 G5 | F5 - - - D5 - - - | D5 - - - B4 - - - | C5 - - - - - . .',
      chords: 'Cm G Cm Bb Ab Fm G G Cm G Cm Bb Ab Bb G Cm Ab Bb Eb Cm Ab Db G G Cm Ab Cm G Cm G Cm Bb Ab Bb G Cm',
      lead: [{ inst: 'lowbrass', vol: 0.13, oct: -12 }, { inst: 'brass', vol: 0.08, on: '....xxxx xxxxxxxx xxxxxxxx .... xxxxxxxx' }],
      lines: [{ inst: 'brass', vol: 0.06, bars: { 2: '. . . . . . D5 D5', 6: '. . . . . . C5 C5', 12: '. . . . . . F5 F5', 20: '. . . . . . G4 G4', 30: '. . . . . . D5 D5', 36: '. . . . . C5 C5 C5' } }],
      bass: { pat: 'R...R.R.', inst: 'bassSaw', vol: 0.17, on: 'xxxxxxxx xxxxxxxx xxxxxxxx .... xxxxxxxx' },
      pads: [{ style: 'stab', inst: 'cello', vol: 0.03, pat: 'x.xxx.xx', on: 'xxxxxxxx xxxxxxxx ........ .... xxxxxxxx' }, { style: 'sustain', inst: 'strings', vol: 0.025, oct: -12, on: '........ xxxxxxxx xxxxxxxx xxxx xxxxxxxx' }, { style: 'guide', inst: 'strings', vol: 0.035, lo: 60, on: '........ ........ xxxxxxxx .... xxxxxxxx' }],
      dset: { a: { B: 'x.......', k: '....x.x.', s: '....x...', h: 'x.x.x.x.' }, b: { B: 'x.......', k: '....x.x.', s: '....x..x', h: 'xxxxxxxx' }, f: { B: 'x.......', s: '..x.xxxX', t: 'x.x.....' }, p: { B: 'x...x...' } },
      dmap: 'aaaaaaaa aaaaaaaf bbbbbbbb pppf bbbbbbfb',
      dyn: '55666666 66777777 77888899 4455 88899999',
      hum: { lead: 0.012, bass: -0.004, jit: 0.008, vel: 0.08 },
      dv: 0.85 },
    ch6_boss: { from: 'ch6_battle', bpm: 122, amp: 0.61,
      lead: [{ inst: 'lowbrass', vol: 0.14, oct: -12 }, { inst: 'brass', vol: 0.09 }, { inst: 'strings', vol: 0.04, oct: 12, on: '........ xxxxxxxx xxxxxxxx .... xxxxxxxx' }],
      bass: { pat: 'R.RRR.RR', inst: 'bassSaw', vol: 0.17, on: 'xxxxxxxx xxxxxxxx xxxxxxxx .... xxxxxxxx' },
      pads: [{ style: 'stab', inst: 'cello', vol: 0.035, pat: 'xxxxxxxx', on: 'xxxxxxxx xxxxxxxx ........ .... xxxxxxxx' }, { style: 'sustain', inst: 'lowbrass', vol: 0.025, oct: -12, on: '........ xxxxxxxx xxxxxxxx xxxx xxxxxxxx' }, { style: 'guide', inst: 'strings', vol: 0.04, lo: 60, on: '........ ........ xxxxxxxx xxxx xxxxxxxx' }],
      dset: { a: { B: 'x...x...', k: '..x...xx', s: '....x...', r: '.......x', h: 'xxxxxxxx' }, b: { B: 'x...x...', k: '..x.x.xx', s: '....x..x', r: '...x...x', h: 'xxxxxxxx' }, f: { B: 'x.......', s: '..x.xxxX', t: 'x.x.....' }, p: { B: 'x...x...', s: '......x.' } },
      dmap: 'aaaaaaaa aaaaaaaf bbbbbbbb pppf bbbbbbfb',
      dyn: '66667777 77777778 88889999 5566 88999999',
      crash: true,
      crashAt: [1, 17, 29],
      hum: { lead: 0.012, bass: -0.004, jit: 0.008, vel: 0.08 },
      dv: 0.95 },

    // 第 7 章 鯊魚王城堡（製作人選「A：王者威嚴型」）：莊嚴、宏偉、尊貴、沉穩（圓號＋低音銅管、合唱、弦樂、定音鼓）
    //   第一百二十五節：用「作曲技能」重新製作——同上五段；動機「D —— F# ——｜G ————」（三度上行到長音的號角宣告），第 3–4 小節反向回答；
    //   A2 句尾借用 C 和弦（降七級）、B 段用調外 F# 與 Bb 和弦，高潮 D6 在第 23 小節；記憶點＝城堡低音鐘聲（不規則出現）
    ch7_battle: { bpm: 84, amp: 0.57,
      // 段落：A1（1–8）｜A2（9–16）｜B（17–24）｜BR 間奏（25–28）｜A3 再現（29–36）
      mel: 'D5 - - - F#5 - - - | G5 - - - - - . . | F#5 - - - D5 - - - | E5 - - - - - . . | G5 - - - B5 - - - | A5 - - - F#5 - - - | G5 - - - E5 - - - | C#5 - - - - - . . | ' +
           'D5 - - - F#5 - - - | G5 - - - - - . . | F#5 - - - D5 - - - | E5 - - - - - . . | G5 - - - B5 - - - | C6 - - - - - B5 A5 | A5 - - - - - G5 - | F#5 - - - - - . . | ' +
           'F#5 - - - D5 - - - | B4 - - - D5 - - - | E5 - - - G5 - - - | F#5 - - - - - . . | D5 - - - F#5 - - - | G5 - - - B5 - - - | D6 - - - - - C6 - | C#6 - - - - - . . | ' +
           'A5 - - - - - - - | G5 - - - - - - - | F#5 - - - - - - - | E5 - - - - - . . | ' +
           'D5 - - - F#5 - - - | G5 - - - - - . . | F#5 - - - D5 - - - | E5 - - - - - . . | G5 - - - B5 - - - | C6 - - - - - B5 A5 | A5 - - - - - G5 - | F#5 - - - - - . .',
      chords: 'D G Bm A G D Em A D G Bm A G C A D Bm G Em F# Bm G Bb A D G D A D G Bm A G C A D',
      lead: [{ inst: 'horn', vol: 0.17 }, { inst: 'lowbrass', vol: 0.08, oct: -12, on: '........ xxxxxxxx xxxxxxxx .... xxxxxxxx' }],
      lines: [{ inst: 'chime', vol: 0.06, oct: -12, bars: { 1: 'D5 . . . . . . .', 9: 'D5 . . . . . . .', 21: 'B4 . . . . . . .', 25: 'D5 . . . . . . .', 29: 'D5 . . . . . . .', 35: 'A4 . . . . . . .' } }],
      bass: { pat: 'R---R-R-', inst: 'cello', vol: 0.12, on: '....xxxx xxxxxxxx xxxxxxxx .... xxxxxxxx' },
      pads: [{ style: 'sustain', inst: 'choir', vol: 0.03, on: '........ xxxxxxxx xxxxxxxx xxxx xxxxxxxx' }, { style: 'sustain', inst: 'strings', vol: 0.03 }, { style: 'guide', inst: 'strings', vol: 0.035, lo: 57, on: '........ ........ xxxxxxxx .... xxxxxxxx' }],
      dset: { a: { B: 'x.......', t: '....x.x.' }, b: { B: 'x.......', t: '....x.x.', s: '......x.' }, f: { B: 'x.......', t: 'x.x.xxxx' }, p: { t: 'x.......' } },
      dmap: 'aaaaaaaa aaaaaafa bbbbbbbf pppp bbbbbbbf',
      dyn: '55555566 66666677 77778899 4444 88889999',
      hum: { lead: 0.012, bass: -0.004, jit: 0.008, vel: 0.08 },
      dv: 0.75 },
    ch7_boss: { from: 'ch7_battle', bpm: 92, amp: 0.54,
      lead: [{ inst: 'horn', vol: 0.17 }, { inst: 'lowbrass', vol: 0.1, oct: -12 }, { inst: 'strings', vol: 0.045, oct: 12, on: '........ xxxxxxxx xxxxxxxx .... xxxxxxxx' }],
      bass: { pat: 'R-R-R-R-', inst: 'cello', vol: 0.14, on: 'xxxxxxxx xxxxxxxx xxxxxxxx .... xxxxxxxx' },
      pads: [{ style: 'sustain', inst: 'choir', vol: 0.045 }, { style: 'sustain', inst: 'strings', vol: 0.035 }, { style: 'sustain', inst: 'lowbrass', vol: 0.025, oct: -12, on: '........ xxxxxxxx xxxxxxxx xxxx xxxxxxxx' }, { style: 'guide', inst: 'strings', vol: 0.04, lo: 57, on: '........ xxxxxxxx xxxxxxxx .... xxxxxxxx' }],
      dset: { a: { B: 'x...x...', t: '..x...xx', s: '......x.', r: '.......x' }, b: { B: 'x...x...', t: '..x.x.xx', s: '......x.', r: '...x...x' }, f: { B: 'x.......', t: 'x.x.xxxx', s: '......xX' }, p: { B: 'x.......', t: '....x...' } },
      dmap: 'aaaaaaaa aaaaaafa bbbbbbbf pppf bbbbbbbf',
      dyn: '66666677 77777788 88889999 5555 88999999',
      crash: true,
      crashAt: [1, 17, 29],
      hum: { lead: 0.012, bass: -0.004, jit: 0.008, vel: 0.08 },
      dv: 0.9 }
  };
  // amp＝整首音量校正【暫定】：一般版的平均音量對齊原本的戰鬥音樂（約 -35.5 dB）、頭目版約大 2 dB（以離線算出的平均音量對齊），所以玩家原本的音量設定聽起來不變
  // 第一百二十五節：段落編曲用的「每小節一個字」字串（空白只是分段方便閱讀）
  //   on：樂器在哪些小節出現（x＝出現、.＝休息）；dmap：每小節用哪一組鼓（字母對應 dset，.＝無鼓）；dyn：每小節力度 0～9
  function barStr(s, n) { if (!s) return null; var c = s.replace(/\s+/g, ''), a = []; for (var b = 0; b < n; b++) a.push(c[b % c.length]); return a; }
  // 解析：頭目版從一般版取 mel／chords（與點綴旋律 lines）
  Object.keys(CH_TRACKS).forEach(function (name) {
    var tr = CH_TRACKS[name], base = tr.from ? CH_TRACKS[tr.from] : tr;
    var p = parseLine(base.mel);
    tr.rich = true; tr.notes = p.notes; tr.steps = p.steps;
    tr.chordList = base.chords.trim().split(/\s+/).map(parseChord);
    tr.bassTok = tr.bass.pat.split('');
    tr.noteAt = {}; tr.notes.forEach(function (n) { tr.noteAt[n.i] = n; });
    var nb = tr.chordList.length;
    if (!tr.lines && base.lines) tr.lines = base.lines;
    tr.lines = tr.lines || [];
    [tr.bass].concat(tr.lead, tr.pads, tr.lines).forEach(function (L) { L.onA = barStr(L.on, nb); });
    tr.lines.forEach(function (L) { // 點綴旋律：{ 小節編號（從 1 起）: '8 格記號' }
      L.noteAt = {};
      Object.keys(L.bars).forEach(function (b) { parseLine(L.bars[b]).notes.forEach(function (n) { n.i += (b - 1) * 8; L.noteAt[n.i] = n; }); });
    });
    tr.sound = []; tr.notes.forEach(function (n) { for (var k = 0; k < n.len; k++) tr.sound[n.i + k] = n.m; });
    tr.dmapA = barStr(tr.dmap, nb); tr.dynA = barStr(tr.dyn, nb); tr.crashA = tr.crashAt || [1];
    if (tr.steps !== tr.chordList.length * 8 && window.console) console.warn('[music] 小節數不符', name, tr.steps, tr.chordList.length);
    TRACKS[name] = tr;
  });
  function bassMidi(ch, k) { var r = 36 + ch.pc; return k === '5' ? r + 7 : k === '3' ? r + ch.iv[1] : k === 'O' ? r + 12 : r; }
  function scheduleRich(tr, i, t, step) {
    var bus = musicGain, bar = Math.floor(i / 8), pos = i % 8, ch = tr.chordList[bar];
    var n = tr.noteAt[i];
    var on = function (L) { return !L.onA || (L.onA[bar] !== '.' && L.onA[bar] !== '0'); };
    var dynF = tr.dynA ? 0.55 + 0.05 * (+tr.dynA[bar] || 0) : 1; // 第一百二十五節：段落力度（9＝原音量）
    var H = tr.hum || {}; // 第一百二十五節：人味——旋律稍微拖後、低音稍微搶前、鼓的時間與力度有小幅隨機
    var vel = function () { return H.vel ? 1 + (Math.random() * 2 - 1) * H.vel : 1; };
    var tl = t + (H.lead || 0);
    if (n) tr.lead.forEach(function (L) { if (on(L)) INST[L.inst](midi(n.m + (L.oct || 0)), tl, n.len * step * 0.97, L.vol * dynF * vel(), bus); });
    tr.lines.forEach(function (L) { var x = L.noteAt[i]; if (x && on(L)) INST[L.inst](midi(x.m + (L.oct || 0)), tl, x.len * step * 0.97, L.vol * dynF, bus); });
    // 低音
    var bk = tr.bassTok[pos];
    if (bk !== '-' && bk !== '.' && on(tr.bass)) {
      var len = 1; while (pos + len < 8 && tr.bassTok[pos + len] === '-') len++;
      INST[tr.bass.inst](midi(bassMidi(ch, bk)), t + (H.bass || 0), len * step * 0.95, tr.bass.vol * dynF * vel(), bus);
    }
    // 和聲層
    tr.pads.forEach(function (P) {
      if (!on(P)) return;
      var o = P.oct || 0, pv = P.vol * dynF;
      if (P.style === 'sustain' && pos === 0) ch.notes.forEach(function (m) { INST[P.inst](midi(m + o), t, 8 * step, pv, bus); });
      else if (P.style === 'arp' && pos % (P.every || 1) === 0) {
        var seq = ch.notes.concat([ch.notes[0] + 12]), k = (pos / (P.every || 1)) % (seq.length * 2 - 2);
        var idx = k < seq.length ? k : seq.length * 2 - 2 - k;
        INST[P.inst](midi(seq[idx] + o), t, step * (P.every || 1), pv, bus);
      } else if (P.style === 'stab' && P.pat[pos] === 'x') ch.notes.forEach(function (m) { INST[P.inst](midi(m + o), t, step * 0.6, pv, bus); });
      else if (P.style === 'bell' && pos === 0 && bar % (P.every || 1) === 0) INST[P.inst](midi(ch.notes[0] + o), t, 1, pv, bus);
      else if (P.style === 'guide' && pos % (P.every || 4) === 0) {
        // 第一百二十五節：副旋律（和弦內音、每次只往最近的和弦音走一小步；避開主旋律同一個音，免得疊在一起聽不出兩條線）
        var lo = P.lo || 57, prev = P.g || lo + 6, lead = tr.sound[i], best = null, bd = 99;
        for (var m = lo; m <= lo + 12; m++) {
          if (ch.iv.indexOf((m - ch.pc + 120) % 12) < 0) continue;
          if (lead != null && (m - lead) % 12 === 0) continue;
          var d = Math.abs(m - prev); if (d < bd) { bd = d; best = m; }
        }
        if (best != null) { P.g = best; INST[P.inst](midi(best + o), t, step * (P.every || 4) * 0.98, pv, bus); }
      }
    });
    // 鼓：有 dmap 就照段落表（第一百二十五節）；沒有就維持舊規則（每 8 小節最後一小節用過門）
    var dv = (tr.dv || 1) * dynF, dr;
    if (tr.dmapA) dr = tr.dset[tr.dmapA[bar]] || null;
    else dr = (tr.fill && bar % 8 === 7) ? tr.fill : tr.drums;
    if (dr) DRUM_ORDER.forEach(function (k) {
      var c = dr[k] && dr[k][pos]; if (c !== 'x' && c !== 'X') return;
      var tt = (k === 'k' || k === 'B' || !H.jit) ? t : t + Math.random() * H.jit; // 大鼓對準拍子，其餘輕微拖後
      DRUM[k](tt, dv * (c === 'X' ? 1.4 : 1) * vel(), bus);
    });
    if (tr.crash && pos === 0 && tr.crashA.indexOf(bar + 1) >= 0) DRUM.C(t, dv, bus);
  }
  var stepIdx = 0, nextTime = 0;
  function schedule() {
    if (!ctx || !curTrack) return;
    var tr = TRACKS[curTrack], step = 60 / tr.bpm / 2;
    while (nextTime < ctx.currentTime + 0.25) {
      if (tr.rich) { scheduleRich(tr, stepIdx % tr.steps, nextTime, step); nextTime += step; stepIdx++; continue; } // 第一百一十九節：七章音樂
      var i = stepIdx % tr.mel.length, t = nextTime;
      var m = tr.mel[i];
      if (m) tone({ f: midi(m), t: t, dur: step * 1.6, vol: 0.22, type: tr.wave, bus: musicGain });
      if (i % 4 === 0) {
        var b = tr.bass[(i / 4) % tr.bass.length];
        tone({ f: midi(b), t: t, dur: step * 3.5, vol: 0.3, type: 'sine', bus: musicGain });
      }
      if (curTrack !== 'menu' && i % 2 === 1) { // 輕輕的打點（像氣泡）
        noise(t, 0.04, 0.12, 'highpass', 7000, 0, 1, musicGain);
      }
      nextTime += step; stepIdx++;
    }
  }
  function fadeOut(g) {
    var t = ctx.currentTime;
    g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t);
    g.gain.linearRampToValueAtTime(0, t + 0.6);
    setTimeout(function () { try { g.disconnect(); } catch (e) {} }, 900);
  }
  function music(track) {
    if (track && !TRACKS[track]) track = null;
    wantedTrack = track;
    if (!ctx) return;
    if (track === curTrack && musicGain) return;
    if (musicGain) fadeOut(musicGain);
    if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
    curTrack = track; musicGain = null;
    if (!track) return;
    musicGain = ctx.createGain(); musicGain.connect(musicBus);
    var t = ctx.currentTime;
    musicGain.gain.setValueAtTime(0, t); musicGain.gain.linearRampToValueAtTime(TRACKS[track].amp || 1, t + 0.8); // amp：各曲音量校正（第一百一十九節）
    stepIdx = 0; nextTime = t + 0.05;
    schedule(); musicTimer = setInterval(schedule, 80);
  }

  // 把匯流排音量平滑地移到 level（ramp 秒），避免爆音；拖動滑桿用短 ramp，立即聽得出變化
  function setBus(bus, level, ramp) {
    if (!ctx || !bus) return;
    var t = ctx.currentTime;
    bus.gain.cancelScheduledValues(t); bus.gain.setValueAtTime(bus.gain.value, t);
    bus.gain.linearRampToValueAtTime(level, t + (ramp == null ? 0.3 : ramp));
  }

  // 依序播放每個音效，方便試聽：Sfx.demo()
  function demo() {
    start();
    var list = [
      ['click'], ['swap'], ['swapFail'],
      ['match', { combo: 1, count: 3 }], ['match', { combo: 2 }], ['match', { combo: 3 }], ['match', { combo: 5, count: 5 }],
      ['specialCreate', { kind: 'lineH' }], ['specialCreate', { kind: 'bomb' }], ['specialCreate', { kind: 'laser' }],
      ['specialCreate', { kind: 'rainbow' }], ['specialCreate', { kind: 'dolphin' }],
      ['specialFire', { effect: 'lineH' }], ['specialFire', { effect: 'bomb' }], ['specialFire', { effect: 'bigBomb' }],
      ['specialFire', { effect: 'laser' }], ['specialFire', { effect: 'cross3' }], ['specialFire', { effect: 'rainbow' }],
      ['specialFire', { effect: 'boardClear' }], ['specialFire', { effect: 'dolphin' }],
      ['specialFire', { effect: 'dolphinTransform' }], ['specialFire', { effect: 'dolphin2' }],
      ['orbHit', { kind: 'attack' }], ['orbHit', { kind: 'aoe' }], ['orbHit', { kind: 'pierce' }],
      ['orbHit', { kind: 'weaken' }], ['orbHit', { kind: 'defense' }], ['orbHit', { kind: 'evade' }],
      ['monsterAttack', { type: 'puffer' }], ['monsterAttack', { type: 'eel' }],
      ['playerHit', { damage: 8 }], ['playerHit', { damage: 20 }], ['evade'], ['playerHeal'],
      ['monsterDie', { type: 'puffer' }],
      ['coin'], ['upgrade'], ['unlock'], ['win', { stars: 3 }], ['lose']
    ];
    var i = 0;
    (function next() {
      if (i >= list.length) return;
      var it = list[i++];
      console.log('[Sfx.demo]', it[0], JSON.stringify(it[1] || {}));
      play(it[0], it[1]);
      setTimeout(next, 1300);
    })();
    return list.length;
  }

  window.Sfx = {
    play: play,
    music: music,
    setSfxOn: function (b) { state.sfx = !!b; save(); setBus(sfxBus, sfxLevel()); },
    sfxOn: function () { return state.sfx; },
    setMusicOn: function (b) { state.music = !!b; save(); setBus(musicBus, musicLevel()); },
    musicOn: function () { return state.music; },
    // 音量 0～1（滑桿 0%～100%），立即生效並自動保存
    setSfxVolume: function (v) { var c = clamp01(v); if (c == null) return; state.sfxVol = c; save(); setBus(sfxBus, sfxLevel(), 0.05); },
    sfxVolume: function () { return state.sfxVol; },
    setMusicVolume: function (v) { var c = clamp01(v); if (c == null) return; state.musicVol = c; save(); setBus(musicBus, musicLevel(), 0.05); },
    musicVolume: function () { return state.musicVol; },
    _state: function () { return ctx ? ctx.state : 'none'; }, // 測試用：音訊狀態（running／suspended／interrupted）
    _busLevels: function () { return ctx ? { sfx: sfxBus.gain.value, music: musicBus.gain.value, sfxTarget: sfxLevel(), musicTarget: musicLevel() } : null; },
    demo: demo,
    // 測試用：七章音樂清單（名稱、速度、小節數、一輪秒數、旋律音符數）
    _tracks: function () { return Object.keys(CH_TRACKS).map(function (k) { var t = CH_TRACKS[k]; return { name: k, bpm: t.bpm, bars: t.chordList.length, steps: t.steps, loopSec: +(t.steps * 30 / t.bpm).toFixed(2), notes: t.notes.length, from: t.from || null }; }); },
    _current: function () { return curTrack; },
    _names: Object.keys(S),
    // 測試用：在 OfflineAudioContext 依時間表播放（照常限流），可附背景音樂，
    // 回傳 Promise<{ played, skipped, sources, peak, peakDb, seconds }>
    // calls: [[秒, name, opts], ...]
    // musicVol（可省略，0～1）：用指定的背景音樂滑桿音量算整段音樂，測試音量上限用
    _renderSeq: function (calls, secs, track, musicVol) {
      var saved = [ctx, master, sfxBus, musicBus, noiseBuf, lastPlay, curTrack, musicGain, stepIdx, nextTime];
      var off = new OfflineAudioContext(2, Math.ceil(44100 * secs), 44100);
      var sources = 0, played = 0, skipped = 0;
      var oc = off.createOscillator.bind(off), ob = off.createBufferSource.bind(off);
      off.createOscillator = function () { sources++; return oc(); };
      off.createBufferSource = function () { sources++; return ob(); };
      build(off); lastPlay = {}; sfxBus.gain.value = SFX_VOL; musicBus.gain.value = MUSIC_VOL;
      if (typeof musicVol === 'number') { var keep = [state.music, state.musicVol]; state.music = true; state.musicVol = musicVol; musicBus.gain.value = musicLevel(); state.music = keep[0]; state.musicVol = keep[1]; }
      calls.forEach(function (c) { if (playAt(c[1], c[2], c[0])) played++; else skipped++; });
      if (track) { // 直接排好整段音樂
        curTrack = track; musicGain = off.createGain(); musicGain.connect(musicBus); musicGain.gain.value = TRACKS[track].amp || 1;
        stepIdx = 0; nextTime = 0.01;
        // 讓排程器以為「現在」是結尾，一次排完整段
        Object.defineProperty(off, 'currentTime', { value: secs - 0.3, configurable: true });
        schedule();
        delete off.currentTime;
      }
      ctx = saved[0]; master = saved[1]; sfxBus = saved[2]; musicBus = saved[3]; noiseBuf = saved[4];
      lastPlay = saved[5]; curTrack = saved[6]; musicGain = saved[7]; stepIdx = saved[8]; nextTime = saved[9];
      return off.startRendering().then(function (buf) {
        var peak = 0, last = 0, sq = 0, cnt = 0;
        for (var ch = 0; ch < buf.numberOfChannels; ch++) {
          var d = buf.getChannelData(ch);
          for (var i = 0; i < d.length; i++) { var a = Math.abs(d[i]); sq += d[i] * d[i]; cnt++; if (a > peak) peak = a; if (a > 0.001 && i > last) last = i; }
        }
        return { played: played, skipped: skipped, sources: sources, peak: +peak.toFixed(3),
          peakDb: +(20 * Math.log10(peak || 1e-9)).toFixed(1), rmsDb: +(10 * Math.log10(sq / cnt || 1e-12)).toFixed(1), seconds: +(last / 44100).toFixed(2) };
      });
    },
    _render: function (name, opts) { return window.Sfx._renderSeq([[0, name, opts]], 2.5); }
  };
})();
