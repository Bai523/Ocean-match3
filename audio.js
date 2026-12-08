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
  var stepIdx = 0, nextTime = 0;
  function schedule() {
    if (!ctx || !curTrack) return;
    var tr = TRACKS[curTrack], step = 60 / tr.bpm / 2;
    while (nextTime < ctx.currentTime + 0.25) {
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
    musicGain.gain.setValueAtTime(0, t); musicGain.gain.linearRampToValueAtTime(1, t + 0.8);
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
        curTrack = track; musicGain = off.createGain(); musicGain.connect(musicBus);
        stepIdx = 0; nextTime = 0.01;
        // 讓排程器以為「現在」是結尾，一次排完整段
        Object.defineProperty(off, 'currentTime', { value: secs - 0.3, configurable: true });
        schedule();
        delete off.currentTime;
      }
      ctx = saved[0]; master = saved[1]; sfxBus = saved[2]; musicBus = saved[3]; noiseBuf = saved[4];
      lastPlay = saved[5]; curTrack = saved[6]; musicGain = saved[7]; stepIdx = saved[8]; nextTime = saved[9];
      return off.startRendering().then(function (buf) {
        var peak = 0, last = 0;
        for (var ch = 0; ch < buf.numberOfChannels; ch++) {
          var d = buf.getChannelData(ch);
          for (var i = 0; i < d.length; i++) { var a = Math.abs(d[i]); if (a > peak) peak = a; if (a > 0.001 && i > last) last = i; }
        }
        return { played: played, skipped: skipped, sources: sources, peak: +peak.toFixed(3),
          peakDb: +(20 * Math.log10(peak || 1e-9)).toFixed(1), seconds: +(last / 44100).toFixed(2) };
      });
    },
    _render: function (name, opts) { return window.Sfx._renderSeq([[0, name, opts]], 2.5); }
  };
})();
