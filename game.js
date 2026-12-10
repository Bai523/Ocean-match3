// game.js — 程式負責的檔案：棋盤邏輯、消除判斷、掉落、戰鬥、輸入、關卡
// 畫面一律透過 window.Art（art.js）繪製，介面約定見 INTERFACE.md。

(() => {
  const ROWS = 8, COLS = 8;
  const N = Art.COLOR_COUNT;
  // ======================= 戰鬥設定 =======================
  // 所有可以調整的數值都集中在這裡。標【暫定】的是使用者還沒指定、先由我們決定的值（見 DESIGN.md）。
  const CONFIG = {
    // 第一百二十八節：所有關卡、所有怪物（一般、菁英、頭目）的最大 HP ＝ 關卡表寫的 hp × monsterHpScale，四捨五入成整數（最低 1）。
    // 關卡表裡的 hp 保留原始值（修改前），實際血量在建立 LEVELS 時統一換算；攻擊、防禦、間隔、能力不受影響。製作人指定 3/4。
    monsterHpScale: 0.75,
    player: { hp: 100, guardHeal: 2 },           // 玩家血量【暫定】；guardHeal：每一擊成功閃避或格擋時恢復的 HP（DESIGN.md 第四十六節，製作人指定初始值 2）
    comboStep: 0.25,                             // 連鎖倍率：第 n 波傷害 ×(1 + 0.25 × (n − 1))【暫定】
    // 爆擊（使用者指定）：每次生物攻擊（一顆攻擊光點）各自判定一次；爆擊時「Combo 加成後的攻擊力」× mult，再照原本規則扣怪物防禦。
    // 爆擊率依 Combo 順序（第幾波消除）：第 1 波 10%（基礎）、之後每波 +5%，第 6 波起固定 35%
    crit: { mult: 2, rates: [0.10, 0.15, 0.20, 0.25, 0.30, 0.35] },
    evadeCap: 0.6,                               // 迴避率上限 60%
    // 生物效果。key 是 Art.palette[顏色].animal
    // levels = Lv.1～Lv.7 的數值【已定案】（數值企劃 v1.0，製作人 2026-12-07 確認，見 DESIGN.md 第三十九節、BALANCE-v1.md A 節）；level = 目前等級
    creatures: {
      fish:    { name: '小丑魚', effect: 'single', level: 1, levels: [10, 13, 16, 20, 24, 29, 34] },       // 單體傷害，打最前面的怪物
      star:    { name: '海星',   effect: 'aoe', hits: 5, level: 1, levels: [3, 4, 5, 6, 8, 10, 12] },      // 每段傷害；5 段範圍，每段打全部怪物、每段扣防禦
      crab:    { name: '螃蟹',   effect: 'pierce', level: 1, levels: [7, 9, 11, 14, 17, 20, 24] },        // 無視防禦，打最前面的怪物
      turtle:  { name: '海龜',   effect: 'defense', level: 1, levels: [2, 2.5, 3, 3.5, 4, 4.5, 5] },           // 玩家防禦 +N（怪物攻擊後重置）
      octopus: { name: '章魚',   effect: 'evade', level: 1, levels: [0.04, 0.05, 0.06, 0.07, 0.08, 0.09, 0.10] }, // 玩家迴避 +N（怪物攻擊後重置）
      jelly:   { name: '水母',   effect: 'weaken', level: 1, levels: [1, 1.5, 2, 3, 4, 5, 6] },        // 最前面的怪物防禦 −N（最低 0；該怪物攻擊後重置）
    },
    // 升級花費：Lv.1→2、→3、→4、→5、→6、→7【已定案】（數值企劃 v1.0；單隻升滿 2,830、六種 16,980）
    upgradeCost: [100, 180, 300, 480, 720, 1050],
    // 金幣【已定案】（數值企劃 v1.0，DESIGN.md 第三十八、三十九節）：
    //   首次通關：各關 firstClear 固定金幣（不受時間、星數影響）。
    //   重玩：round(firstClear × replayPct × replayCoef[min(已通關次數 − 1, 最後一格)])。通關次數每關獨立，重置進度也不清除。
    reward: { replayPct: 0.4, replayCoef: [1.0, 0.8, 0.6, 0.4, 0.25] },
    // 怪物掉落「隨機金幣池」【已定案】（B-2a）：每場總額 = firstClear × pct ×（90%：隨機 0.6～1.2 倍；10%：幸運金幣袋 2 倍）× 重玩係數。
    //   每隻怪物血量降到 75%／50%／25% 時各有 chance 機率掉一份，擊倒（0%）時一定掉；金幣池依隨機權重分給這些掉落點，每份至少 1 枚。
    //   幸運金幣袋：額外的部分在最後一隻怪物被擊倒時才一次噴出。戰鬥中只累計到本場，通關才入帳；失敗、重新開始一律不算。
    coinPool: { pct: 0.1, normal: [0.6, 1.2], luckyChance: 0.1, luckyMult: 2, marks: [0.75, 0.5, 0.25], chance: 0.6 },
    // 光點：flyTime／stagger 只在美術沒載入（沒有 Art.spawnOrb）時備用；實際飛行秒數由 art.js 依距離決定（DESIGN.md 第四十五節）；grace 保險時間；
    //       maxPerWave 每波最多幾顆（同種生物合併）；aoeHitGap 海星 5 段之間的間隔
    orb: { flyTime: 0.45, stagger: 0.03, grace: 0.5, maxPerWave: 10, aoeHitGap: 0.07 },
    // 長按敵人查看名稱（DESIGN.md 第五十二節）：holdSec 按住幾秒進入查看模式【暫定 0.4】；
    //   moveTol 進入前手指／滑鼠移動超過幾像素就取消（避免和滑動混淆）；fadeSec 放開後淡出秒數
    namePeek: { holdSec: 0.4, moveTol: 12, fadeSec: 0.18 },
    // 關卡開場劇情演出（DESIGN.md 第五十四節）：typeCps 逐字顯示每秒幾個字（第六十四節改為 16）；
    //   guardSec 文字剛顯示完整後，這段時間內的點擊不換下一句（避免快速連點跳過沒讀到的台詞）【暫定 0.25】；fadeSec 劇情結束淡出秒數
    // typeCps：劇情逐字顯示每秒幾個字（第六十四節：38 → 16【暫定】）；punctPause：標點後額外停頓（秒）【暫定】，
    //   停頓加在標點（或緊接在後的 」』） 等收尾符號）顯示之後；最後一個字之後不停頓
    story: { typeCps: 16, guardSec: 0.25, fadeSec: 0.3, punctPause: { '，': 0.12, ',': 0.12, '、': 0.12, '。': 0.22, '？': 0.25, '?': 0.25, '！': 0.25, '!': 0.25 } },
    // 海豚大合體（海豚 + 道具）：撞擊時每隻活著的怪物受到最大生命值 × ratio 的傷害
    dolphinSuper: { ratio: 1 / 3 }, // 海豚大合體／金海豚召喚：每隻存活怪物受最大生命值 1/3（約 33.3%）傷害（第一百零五節，原 0.5）
    // 玩家危險階段（DESIGN.md 第四十三、四十四節）：怪物攻擊動畫速度與畫面四周紅色光暈共用這張表，階段才不會不一致。
    //   由上往下取第一個「玩家目前 HP ÷ 最大 HP ≥ hp」的階段。glow：紅光透明度在 lo～hi 之間以 period 秒為一次變化，
    //   wave = breath（緩慢呼吸）／flash（規律閃爍）／beat（心跳脈動）；shake：紅光層晃動幅度（px，只晃紅光，不晃棋盤）。
    // 關卡進入：共用海洋泡泡轉場（DESIGN.md 第四十九節）【暫定】。七章共用同一套流程，只換顏色與少量粒子。
    //   times：變暗 → 泡泡湧出 → 完全遮蔽（此時切換場景）→ 新場景浮現（秒）
    //   maxBubbles：泡泡上限（桌機）；mobileBubbles：觸控／小螢幕上限
    //   各章：water 遮蔽用的海水漸層（上、下）、bubble 泡泡主色（兩色交錯）、spark 特殊粒子 {color, shape, n}、glow 額外光效
    dive: {
      times: { darken: 0.3, rise: 0.5, cover: 0.2, reveal: 0.5 },
      maxBubbles: 170, mobileBubbles: 90,
      themes: [
        { water: ['#2fb7c9', '#0d6f8f'], bubble: ['#8ff3ea', '#bfe9ff'], spark: { color: '#ff9a8a', shape: 'dot', n: 14 } },                    // 1 珊瑚礁：青綠、淺藍＋珊瑚色微光
        { water: ['#5f9a3a', '#1f4f2c'], bubble: ['#c8ef7a', '#7fe0b8'], spark: { color: '#e6f5a8', shape: 'mote', n: 22 } },                   // 2 海藻森林：黃綠、青綠＋浮游粒子
        { water: ['#4f6b7c', '#1f2f3a'], bubble: ['#a9c0cf', '#8aa4b6'], spark: { color: '#ffd23d', shape: 'glint', n: 9 } },                   // 3 沉船遺跡：藍灰＋金色閃光
        { water: ['#3b2f8f', '#140f3f'], bubble: ['#9d8cff', '#7fb0ff'], spark: { color: '#d78bff', shape: 'glow', n: 18 } },                   // 4 深海水母：藍紫＋螢光紫粒子
        { water: ['#9fdcf2', '#4d9ec4'], bubble: ['#e6fbff', '#a8e8ff'], spark: { color: '#ffffff', shape: 'crystal', n: 16 } },                // 5 極地冰海：冰藍、透明白＋冰晶
        { water: ['#55687a', '#1d2833'], bubble: ['#9fb4c6', '#7f95a8'], spark: { color: '#ff4a4a', shape: 'dot', n: 8 }, glow: 'alert' },     // 6 鯊魚要塞：灰藍＋少量紅色警示光
        { water: ['#3a1f55', '#0f0718'], bubble: ['#8a5cc4', '#5b3a8a'], spark: { color: '#ffd76a', shape: 'glint', n: 12 }, glow: 'breath' }, // 7 深海城堡：深紫＋皇家金光點＋紫光呼吸
      ],
    },
    // 遠方生物剪影（DESIGN.md 第五十節）【暫定】：頁面背景上偶爾游過的暗色剪影，用現有怪物美術，只是裝飾。
    //   max 同時最多幾隻（一群魚算一隻）；gameGap／menuGap 兩隻之間的空檔（秒）；quietAlpha 玩家操作中／大量特效時的透明度倍率
    //   各章：color 剪影色、alpha 基本透明度、species [{ type 現有怪物美術, size 大小範圍 px, dur 游過畫面的秒數, school 幾隻一群, band 高度範圍（畫面比例）, faceRight 美術是否朝右 }]
    //   第七十一節【暫定】多樣化：除了各章 species，再加入「怪物池」（主選單＝圖鑑收錄的全部怪物；戰鬥＝該章關卡出場的怪物），
    //     pool 設定：tiers 各級 佔整池的比例 w（同級平分）／體型倍率 scale／佔用量 load；size 普通怪基準大小 px；dur 游過秒數；
    //     artClamp 個別怪物原本美術倍率（MONSTERS.scale）的保留範圍；recent 最近幾種不重複（不超過候選種類的 1/3）；
    //     maxLoad 同時佔用量上限（普通 1、菁英 1.5、頭目 2、魚群 1）→ 大型怪物出現時自動少放小型的。
    swimmers: {
      max: 3, maxLoad: 3, gameGap: [8.5, 17], menuGap: [11.5, 20.5], quietAlpha: 0.45,
      pool: {
        w: 12,                                   // 整個怪物池對上各章 species（每種權重 1）的抽選權重
        size: [48, 62], dur: [26, 38], recent: 6, artClamp: [0.9, 1.15],
        tiers: {
          normal: { w: 0.76, scale: 1,    load: 1 },
          elite:  { w: 0.14, scale: 1.25, load: 1.5 },
          rare:   { w: 0.10, scale: 1.55, load: 2, durMul: 1.2 }, // 頭目：更少、游得更慢
        },
      },
      themes: [
        { color: '#062a4a', alpha: 0.30, species: [ // 1 珊瑚礁：小型魚群、遠方大型魚影
          { type: 'banditfish', size: [16, 22], dur: [24, 32], school: 6, bob: 4 },
          { type: 'grouper', size: [70, 95], dur: [30, 40] } ] },
        { color: '#05302a', alpha: 0.32, species: [ // 2 海藻森林：魚影、大型生物（下方被昆布擋住一部分）
          { type: 'gobysniper', size: [18, 24], dur: [24, 32], school: 5, bob: 4 },
          { type: 'kelpeel', size: [80, 110], dur: [32, 42], band: [0.35, 0.6] } ] },
        { color: '#081a26', alpha: 0.34, species: [ // 3 沉船遺跡：魚影、遠方鯊魚影
          { type: 'barracuda', size: [26, 34], dur: [24, 30], school: 4, bob: 3 },
          { type: 'bullshark', size: [80, 110], dur: [30, 40] } ] },
        { color: '#1a2363', alpha: 0.30, species: [ // 4 深海水母：深海魚影、緩慢的奇特生物
          { type: 'angler', size: [60, 80], dur: [34, 44] },
          { type: 'megajelly', size: [70, 95], dur: [40, 52], bob: 14 } ] },
        { color: '#1a4f78', alpha: 0.28, species: [ // 5 極地冰海：冰山後方的大型生物、極地生物
          { type: 'iceseal', size: [70, 95], dur: [30, 40] },
          { type: 'chinstrap', size: [20, 26], dur: [22, 30], school: 4, bob: 5 } ] },
        { color: '#08131e', alpha: 0.36, species: [ // 6 鯊魚要塞：鯊魚巡邏、遠方鯊魚隊伍
          { type: 'hammerhead', size: [34, 44], dur: [26, 34], school: 3, bob: 3 },
          { type: 'bullshark', size: [80, 105], dur: [30, 40] } ] },
        { color: '#1f1240', alpha: 0.34, species: [ // 7 深海城堡：大型鯊魚影、巡邏生物
          { type: 'greatwhite', size: [100, 140], dur: [36, 46] },
          { type: 'thresher', size: [40, 50], dur: [26, 34], school: 2, bob: 4 } ] },
      ],
    },
    playerDanger: [
      { hp: 0.5,  speed: 2.0,  glow: null },
      { hp: 0.3,  speed: 1.5,  glow: null },
      { hp: 0.15, speed: 1.0,  glow: { lo: 0.15, hi: 0.3,  period: 2.4, wave: 'breath', shake: 0 } },
      { hp: 0.05, speed: 0.65, glow: { lo: 0.3,  hi: 0.55, period: 1.2, wave: 'flash',  shake: 0 } },
      { hp: 0,    speed: 0.65, glow: { lo: 0.45, hi: 0.8,  period: 0.8, wave: 'beat',   shake: 2 } },
    ],
    // 怪物攻擊動畫的瀕死減速（DESIGN.md 第四十三節）：各段秒數 = base ÷ 速度，速度取自上面 playerDanger，
    //   每一段（預警、每一段攻擊、治療、水母化、補防、面板淡入淡出）開始時才決定，播到一半不會變速。
    //   base = 2026-12-08 加速前的原始秒數（1.0 倍）；attack = 撲擊一段（中點命中），最短 minAttack 秒。只改動畫等待，不改傷害與結算。
    monsterAnim: {
      base: { warn: 1.0, skillExtra: 0.5, attack: 0.55, guard: 0.35, healPrep: 0.45, healEnd: 0.25, healNone: 0.25, jellifyEnd: 0.5, fadeIn: 0.3, fadeOut: 0.35 },
      minAttack: 0.35,
    },
    // 怪物攻擊時面板變暗程度 dim（0~1）
    // 兄弟救援戰（企畫書第六節）。seconds = 藍色倒數條的秒數（每關 5 分鐘方案：180／210 → 450／480【暫定】，DESIGN.md 第四十一節）
    rescue: {
      // ability：救出後的永久能力 = 四連道具被消除時，額外觸發「消除 4 隻該生物」的效果（沿用該生物原本的計算）
      xiaoq:  { name: '小Ｑ', seconds: 450, ability: 'turtle', abilityName: '防禦強化', abilityText: '防禦' },
      rocket: { name: '火箭', seconds: 480, ability: 'fish',   abilityName: '攻擊強化', abilityText: '攻擊', slim: true }, // 火箭體型比較纖細
    },
    // 頭目特殊招式【暫定】（企畫書：救援頭目與鯊魚王的攻擊方式尚未定案）。every = 每第幾次攻擊是招式；怪物本身數值不變。
    //   harden：攻擊後防禦 +def，直到牠下一次攻擊；multi：連續 hits 刀，每刀攻擊力 = atk × mult（各自扣防禦、各自判定迴避）；power：一擊攻擊力 = atk × mult
    bossSkills: {
      wreckcrab:    { name: '鐵殼硬化', every: 3, kind: 'harden', def: 5, text: '攻擊後<b>防禦 +5</b>，直到牠下一次攻擊。<br><small>螃蟹無視防禦、水母可以削弱防禦！</small>' },
      sharkgeneral: { name: '連續斬', every: 3, kind: 'multi', hits: 2, mult: 0.7, text: '連砍<b>兩刀</b>，每刀都會被你的防禦減傷。<br><small>先多消海龜疊防禦！</small>' },
      sharkking:    { name: '霸主怒濤', every: 3, kind: 'power', mult: 1.5, text: '強力一擊，傷害是平常的 <b>1.5 倍</b>。<br><small>先疊好防禦或迴避！</small>' },
    },
    // 第 1 章小兵的特殊能力（企畫書「第一章：珊瑚礁海域－小兵設計」）。怪物的血量／防禦／攻擊／間隔寫在關卡表，這裡只放能力參數。
    //   fixedDamage：每一次受到的傷害固定為 N（每隻生物的每一段攻擊各算一次；海豚大合體不受限制）
    //   heal：不攻擊，改成每 every 步治療一次「生命百分比（目前 HP ÷ 最大 HP）最低、且有受傷」的敵方夥伴，
    //         治療量 = 目標最大 HP × pct（不超過最大 HP）；沒有受傷的夥伴就不治療。self：能不能治療自己。
    minions: {
      // defClass：防禦型的層級（使用者指定「防禦型敵人都是防禦高、攻擊偏低」）。普通防禦型／重裝防禦型／極端防禦型；沒有寫的就不是防禦型
      armorclam:   { role: '高防禦型', defClass: '極端防禦型' },
      banditfish:  { role: '普通型' },
      gemurchin:   { role: '特殊防禦型', defClass: '極端防禦型', fixedDamage: 1 },
      nurseshrimp: { role: '治療輔助型', heal: { pct: 0.03, self: false } }, // 製作人 2026-12-09 指定：pct 3%【已定案】（治癒型統一降為 3%）、不能治療自己（self: false；原 2026-12-07 可以治療自己）
      // 第 2 章小兵（企畫書「第二章：海藻森林海域－小兵設計」）
      seahorse:    { role: '普通型' },
      eelguard:    { role: '菁英型' },
      gobysniper:  { role: '高攻擊、低生命型' },
      //   jellify（水母化）：不攻擊；倒數（關卡表的 every）到 0 時，把面板上所有「一般方塊」變成水母方塊（道具完全不動），
      //   之後玩家被硬控 lockTurns 回合：每回合自動經過一步（怪物照常倒數、攻擊），結束後恢復操作。
      seaslug:     { role: '特殊干擾型', jellify: { lockTurns: 2 } }, // 觸發間隔、硬控回合數【暫定】
      // 第 3 章小兵（企畫書「第三章：沉船遺跡－小怪設定」）
      lobster:     { role: '重裝戰士' },                 // 能力未確認：沒有特殊技能
      seasnake:    { role: '高速突襲型' },               // 每 1 步攻擊一次：關卡表 every: 1（沿用原本的攻擊倒數）
      angler:      { role: '菁英型' },                   // 沿用既有的深海燈籠魚王（原本沒有技能）
      //   guard：每次攻擊完成後 ① 治療血量百分比最低、有受傷的夥伴（不含自己）目標最大 HP × healPct（不超過最大 HP）② 所有活著的敵人防禦 +defUp（持續到戰鬥結束或這隻鱟死亡）。
      //   每隻鱟各自記錄自己加給每個敵人的防禦；鱟死亡時只移除牠自己加的部分，而且只移除一次。
      horseshoe:   { role: '防禦支援型', defClass: '普通防禦型', guard: { healPct: 0.03, defUp: 1 } }, // healPct 3%【已定案】（製作人 2026-12-09：治癒型統一降為 3%；原暫用 5%）；治療對象：血量百分比最低的受傷夥伴，不能治療自己【已定案】（製作人 2026-12-09，原本只治療自己）
      // 第 4 章小怪（企畫書「第四章：深海水母海域－五種螢光水母敵人」）
      //   lure（範圍攻擊吸引）：場上有藍色水母時，海星的全體攻擊整次改由「目前 HP 最高」的藍色水母承受，其他敵人不受傷；
      //   每次海星攻擊命中時重新判定；藍色水母全倒後恢復全體攻擊。只影響海星，海豚大合體不受影響。
      bluejelly:   { role: '重裝防禦型', defClass: '重裝防禦型', lure: true },
      pinkjelly:   { role: '治療型', heal: { pct: 0.03, self: false } }, // 治療比例 pct 3%【已定案】（製作人 2026-12-09：治癒型統一降為 3%；原暫用 10%）；沿用護士清潔蝦的治療流程
      greenjelly:  { role: '毒液侵襲型', pierce: true },                 // 攻擊無視玩家防禦（閃避照常判定）；單次傷害，沒有中毒或持續傷害
      orangejelly: { role: '敏捷型', hits: 2 },                         // 每次輪到攻擊時連續攻擊 2 次，每次各自判定閃避、防禦與傷害
      purplejelly: { role: '全能型' },                                  // 沒有特殊技能：生命值特別高
      // 第 5 章敵人（企畫書「第五章：極地冰海－敵人設計規格」）：休息章節，戰鬥定位與特殊能力都尚未指定。
      //   只用血量／防禦／攻擊／間隔區分，不加任何能力（之後確認能力時再加在這裡）
      emperorpenguin: { role: '未指定' }, // 帝王企鵝
      crabeaterseal:  { role: '未指定' }, // 食蟹海豹
      chinstrap:      { role: '未指定' }, // 帽帶企鵝
      furseal:        { role: '未指定' }, // 南極毛皮海獅（呼呼大睡的外觀，沒有睡眠等特殊機制）
      // 第 6 章：鯊魚軍團（企畫書「第六章：鯊魚軍事要塞」）
      barracuda:  { role: '一般小兵' },                                   // 普通數值、沒有特殊技能
      grouper:    { role: '普通防禦型', defClass: '普通防禦型' },          // 普通生命、防禦較高、攻擊偏低
      bullshark:  { role: '重裝防禦型', defClass: '重裝防禦型' },          // 生命高、防禦高、攻擊低；特殊技能未確認
      hammerhead: { role: '高速連續攻擊型', hits: 2 },                     // 每回合攻擊 2 次（沿用橘色水母的連續攻擊處理）
      // 第 7 章：鯊魚王精銳部隊（企畫書「第七章：鯊魚王的深海城堡」）
      greatwhite: { role: '全能強壯型' },                                   // 生命、攻擊、防禦都高；沒有特殊技能
      thresher:   { role: '敏捷連續攻擊型', hits: 3 },                     // 每回合攻擊 3 次（同一套連續攻擊處理，每次各自判定）
      // 歷代舊魔王以一般敵人身分重新登場：能力完全沿用原本的頭目設定（CONFIG.bossSkills 依種類生效，例如沉船守衛蟹的鐵殼硬化）
      sharkcaptain: { role: '全能型' },
      kelpeel:      { role: '高體力、低攻擊型' }, // 使用者決定：第 7 章改為高體低攻（2-7 頭目關的數值寫在關卡表，不受影響）
      wreckcrab:    { role: '特殊防禦型' },
      megajelly:    { role: '高生命值消耗戰型' },
    },
    // 敵人原始數值（章節敵人過渡用）：每種一般敵人「首次登場」時的血量／防禦／攻擊／間隔。
    // 關卡裡只寫 { type: 'banditfish' } 就會沿用這組原始數值；有寫的欄位（hp、def…）會蓋過原始值。
    // 舊敵人跨章節再出現時不會自動升降數值；要調整就在該關卡的 monsters 裡明確寫出欄位。
    // 頭目不列在這裡，頭目數值一律寫在各自的頭目關。
    // 數值企劃 v1.0（2026-12-07，製作人整包通過，具體數值【暫定】）：下面是新數值（血量依首次登場章節下修、非防禦型攻擊約 ×1.5、防禦是實際值）。
    // 行尾註解是舊版的說明，原數值見 BALANCE-v1.md C-1。
    enemies: {
      puffer:      { hp: 240, def: 1, atk: 10, every: 3 }, // 1-1
      banditfish:  { hp: 180, def: 1, atk: 8, every: 3 }, // 1-3
      armorclam:   { hp: 210, def: 10, atk: 5, every: 4 }, // 1-4。防禦型攻擊偏低：atk【暫定】原 9
      gemurchin:   { hp: 80, def: 0, atk: 5, every: 3 }, // 1-5。防禦型攻擊偏低：atk【暫定】原 8；hp 使用者指定 40 → 80
      nurseshrimp: { hp: 130, def: 2, atk: 0, every: 2 }, // 1-6
      eel:         { hp: 650, def: 2, atk: 8, every: 2 }, // 原 2-1 首次登場數值
      urchin:      { hp: 250, def: 9, atk: 7, every: 4 }, // 原 2-2 首次登場數值
      seahorse:    { hp: 220, def: 4, atk: 14, every: 3 }, // 2-3
      eelguard:    { hp: 390, def: 7, atk: 20, every: 4 }, // 2-4
      gobysniper:  { hp: 90, def: 2, atk: 24, every: 3 }, // 2-5
      seaslug:     { hp: 170, def: 3, atk: 0, every: 5 }, // 2-6
      hermit:      { hp: 550, def: 7, atk: 9, every: 3 }, // 3-2
      lobster:     { hp: 240, def: 13, atk: 18, every: 4 }, // 3-3
      seasnake:    { hp: 110, def: 4, atk: 9, every: 1 }, // 3-3
      horseshoe:   { hp: 150, def: 8, atk: 5, every: 4 }, // 3-4。防禦型攻擊偏低：atk【暫定】原 8（使用者指定調低）
      angler:      { hp: 300, def: 11, atk: 23, every: 3 }, // 3-6
      // 第 4 章螢光水母：數值全部【暫定，待平衡調整】
      bluejelly:   { hp: 240, def: 15, atk: 6, every: 4 }, // 防禦非常高、攻擊偏低
      pinkjelly:   { hp: 140, def: 5, atk: 0, every: 3 }, // 治療型：倒數到 0 時治療，不攻擊
      greenjelly:  { hp: 170, def: 5, atk: 15, every: 3 }, // 無視玩家防禦
      orangejelly: { hp: 150, def: 4, atk: 9, every: 3 }, // 每回合 2 次 × 6
      purplejelly: { hp: 600, def: 9, atk: 18, every: 4 }, // 生命值特別高（一般小怪多在 300～800）
      // 第 5 章極地動物：數值全部【暫定，尚未定案，待平衡調整】，只做基本數值差異
      emperorpenguin: { hp: 350, def: 9, atk: 18, every: 3 }, // 均衡
      crabeaterseal:  { hp: 450, def: 8, atk: 17, every: 4 }, // 血量較多
      chinstrap:      { hp: 230, def: 5, atk: 14, every: 2 }, // 血少、攻擊頻繁
      furseal:        { hp: 430, def: 10, atk: 24, every: 5 }, // 攻擊間隔長、一擊較重
      // 第 6 章鯊魚軍團：數值全部【暫定，尚未定案】，依定位做相對差異（一般小兵為基準）
      barracuda:  { hp: 280, def: 9, atk: 20, every: 3 }, // 一般小兵：普通
      grouper:    { hp: 300, def: 17, atk: 8, every: 4 }, // 普通防禦型：生命普通、防禦較高、攻擊偏低
      bullshark:  { hp: 490, def: 22, atk: 7, every: 4 }, // 重裝防禦型：生命高、防禦高、攻擊低
      hammerhead: { hp: 420, def: 6, atk: 12, every: 3 }, // 高速連續攻擊型：生命高、防禦低、每回合 2 次 × 8
      // 第 7 章精銳鯊魚：數值【暫定，尚未定案】
      greatwhite: { hp: 450, def: 18, atk: 26, every: 4 }, // 全能強壯型：生命、防禦、攻擊都高
      thresher:   { hp: 300, def: 9, atk: 11, every: 3 }, // 敏捷連續攻擊型：每回合 3 次 × 7；不是防禦型
      // 歷代舊魔王：沿用各自頭目關目前的數值（1-7、2-7、3-7、4-7），沒有因為跨章節而升降
      sharkcaptain: { hp: 240, def: 8, atk: 27, every: 4 }, // 1-7
      kelpeel:      { hp: 600, def: 8, atk: 7, every: 4 }, // 第 7 章：高體低攻【暫定】（原沿用 2-7 的 600/6/13/4）
      wreckcrab:    { hp: 560, def: 10, atk: 27, every: 4 }, // 3-7
      megajelly:    { hp: 760, def: 13, atk: 32, every: 4 }, // 4-7
    },
    // 怪物防禦全面提高（強化水母的戰術價值）【暫定，待平衡測試】：
    //   實際防禦 = 原始防禦 + add[章] + round(原始防禦 × pct[章])；章 = 這隻怪物出場的章節（同一種舊敵人在後面章節出場時加得比較多）
    //   原始防禦仍寫在 CONFIG.enemies 與關卡表（含關卡覆寫、頭目）；這裡只在建立關卡時統一加上去，所以全部怪物都會套到。
    //   用「固定加值 + 少量比例」：低防禦怪物也有減傷，但不會追上高防禦怪物；高防禦怪物加得較多、仍然最耐打。
    //   頭目招式「鐵殼硬化 +5」與盾牌戰士鱟「全體防禦 +1」不變。
    // 數值企劃 v1.0（2026-12-07）：改成每種怪物直接寫固定防禦（符合第二十節「跨章節不升降」），這裡全部歸零、保留結構備用。
    defenseUp: { add: [0, 0, 0, 0, 0, 0, 0], pct: [0, 0, 0, 0, 0, 0, 0] },
    stunRoundTime: 1.1, // 硬控時每回合自動經過前的停頓（秒）
    monsterWarn: { dim: 0.55 }, // 預警、淡入淡出的秒數改由 monsterAnim 依玩家 HP 決定
    monsterDeathShake: 1.0,                      // 死亡時先劇烈晃動的秒數（之後才翻肚往下漂）【暫定，使用者要求加長；原 0.5】
    monsterDeathTime: 1.8,                       // 怪物死亡動畫長度（秒）：翻肚後往下漂，漂出戰鬥視窗、經過頁面、掉出畫面下緣【暫定，原 0.7】
    // 每關的 stars = [三星秒數, 二星秒數]【暫定，實機測試後可能整體放寬】；firstClear = 首次通關金幣【已定案】（重玩獎勵見 CONFIG.reward）。
    // 數值企劃 v1.0（2026-12-07）：49 關的怪物數值、星數門檻、首通獎勵都換成 BALANCE-v1.md 的方案；各關行尾的「原 …」註解是更早的歷史數值。
    // 關卡表【暫定】。monsters 由左到右排列，單體攻擊打最左邊還活著的那隻
    // hp 血量（原始值；實際最大 HP ＝ hp × CONFIG.monsterHpScale，第一百二十八節）、def 防禦、atk 攻擊力、every 每幾步攻擊一次
    // req：解鎖本章需要的總星數【暫定】（第 1～7 章各擴充成 7 關、各多 12 顆星，之後章節的門檻跟著提高）（第一百二十八節起道具不再依章節限制，allowedItems 已移除）
    // 難度設計：第 1 章 Lv.1 就能過；第 2 章建議先升級 2～3 次（電光鰻攻擊頻繁、海膽防禦高，要靠螃蟹／水母）；
    //           第 3 章建議主力生物升到 Lv.3 左右，頭目燈籠魚王血多攻高。
    //           第 4～6 章【暫定】沿用現有怪物、數值逐章提高，可合成彩虹寶石；每章第 3 關是頭目關（boss: true）。
    // 新增章節：在陣列最後加一個 { name, title, req, levels: [...] } 即可，關卡 id 用「章-關」。
    // 2026-12-07 每關至少 5 分鐘方案（DESIGN.md 第四十一節、BALANCE-v3-保底與HP.md 第 7 節）：
    //   血量 P2（一般玩家每關約 6.5 分鐘）【已定案】，各關倍率 ×2.7～×13、依定位分配（一般 1.0、菁英 1.1、防禦型 0.9、輔助型 0.85、頭目 1.0）【暫定】。
    //   攻擊力【暫定】：防禦型固定 3；頭目 ×0.7；海蛇、綠水母、紫水母 ×0.35；其他 ×0.5（四捨五入）。防禦、間隔、能力不變。
    //   星數門檻【暫定】：第 1 章 450／700 秒，第 2～7 章 390／625 秒。
    chapters: [
      { name: '第 1 章', title: '珊瑚礁海域', req: 0, levels: [
        { id: '1-1', stars: [450, 700], firstClear: 70,
          monsters: [{ type: 'puffer', hp: 3160, def: 1, atk: 5, every: 3 }] },
        { id: '1-2', stars: [450, 700], firstClear: 80,
          monsters: [{ type: 'puffer', hp: 1900, def: 1, atk: 4, every: 3 },
                     { type: 'puffer', hp: 1900, def: 1, atk: 4, every: 3 }] },
        // 1-3～1-6：第 1 章小兵關（企畫書第一章小兵設計）。怪物數值、星數門檻、金幣【暫定】
        { id: '1-3', stars: [450, 700], firstClear: 85, // 俠盜蝴蝶魚：普通型
          monsters: [{ type: 'banditfish', hp: 1900, def: 1, atk: 4, every: 3 },
                     { type: 'banditfish', hp: 1900, def: 1, atk: 4, every: 3 }] },
        { id: '1-4', stars: [450, 700], firstClear: 90, // 盔甲巨蛤蜊：高防禦，靠螃蟹（無視防禦）
          monsters: [{ type: 'armorclam', hp: 1470, def: 10, atk: 3, every: 4 },
                     { type: 'banditfish', hp: 1180, def: 1, atk: 4, every: 3 }] },
        { id: '1-5', stars: [450, 700], firstClear: 95, // 紫鑽海膽：每次只受 1 傷害，靠海星多段、道具大量消除
          monsters: [{ type: 'gemurchin', hp: 510, def: 0, atk: 3, every: 3 },
                     { type: 'banditfish', hp: 1420, def: 1, atk: 4, every: 3 }] },
        { id: '1-6', stars: [450, 700], firstClear: 100, // 護士清潔蝦：每 2 步治療受傷最重的夥伴
          monsters: [{ type: 'banditfish', hp: 2250, def: 1, atk: 5, every: 3 },
                     { type: 'nurseshrimp', hp: 1230, def: 2, atk: 0, every: 2 }] },
        { id: '1-7', boss: true, stars: [450, 700], firstClear: 130, // 頭目：珊瑚礁鯊魚隊長（原 1-3；數值沿用原本的鐵殼寄居蟹）
          monsters: [{ type: 'sharkcaptain', hp: 1980, def: 6, atk: 13, every: 4 }] }, // 【暫定・頭目強化】原 600/6/14/4
      ] },
      { name: '第 2 章', title: '海藻森林海域', req: 13, levels: [
        // 章節敵人過渡（DESIGN.md 二十）：2-1 前段舊敵人 → 2-2 舊＋新混合 → 2-3～2-6 本章新敵人。只寫 type 的沿用 CONFIG.enemies 原始數值
        // （原 2-1：電光鰻 650/2/8/2；原 2-2：鐵刺海膽 450/8/7/4＋刺刺河豚 350/2/8/3）
        { id: '2-1', stars: [390, 625], firstClear: 120, // 前段：第 1 章敵人
          monsters: [{ type: 'banditfish', hp: 1680, def: 1, atk: 4, every: 3 },
                     { type: 'armorclam', hp: 1720, def: 10, atk: 3, every: 4 }] },
        { id: '2-2', stars: [390, 625], firstClear: 125, // 混合：第 1 章俠盜蝴蝶魚＋本章海馬騎士
          monsters: [{ type: 'banditfish', hp: 1850, def: 1, atk: 4, every: 3 },
                     { type: 'seahorse', hp: 2180, def: 4, atk: 7, every: 3 }] },
        // 2-3～2-6：第 2 章小兵關（企畫書第二章小兵設計）。怪物數值、星數門檻、金幣【暫定】
        { id: '2-3', stars: [390, 625], firstClear: 130, // 海馬騎士：普通型
          monsters: [{ type: 'seahorse', hp: 1910, def: 4, atk: 7, every: 3 },
                     { type: 'seahorse', hp: 1910, def: 4, atk: 7, every: 3 }] },
        { id: '2-4', stars: [390, 625], firstClear: 135, // 海鰻守衛：菁英型（比海馬騎士強）
          monsters: [{ type: 'eelguard', hp: 2580, def: 7, atk: 10, every: 4 },
                     { type: 'seahorse', hp: 970, def: 4, atk: 7, every: 3 }] },
        { id: '2-5', stars: [390, 625], firstClear: 140, // 蝦虎魚狙擊手：高攻低血，躲在後面，要優先指定打倒
          monsters: [{ type: 'seahorse', hp: 2930, def: 4, atk: 7, every: 3 },
                     { type: 'gobysniper', hp: 1170, def: 2, atk: 12, every: 3 }] },
        { id: '2-6', stars: [390, 625], firstClear: 150, // 海蛞蝓：每 5 步水母化＋硬控 2 回合
          monsters: [{ type: 'seahorse', hp: 2580, def: 4, atk: 7, every: 3 },
                     { type: 'seaslug', hp: 1480, def: 3, atk: 0, every: 5 }] },
        { id: '2-7', boss: true, stars: [390, 625], firstClear: 200, // 原 2-3。頭目：海藻巨鰻【暫定平衡】頭目最強、海膽改當護衛；整體難度和原本相近（原本 鰻 450/3/7/2、海膽 600/9/9/4）
          monsters: [{ type: 'kelpeel', hp: 2380, def: 8, atk: 11, every: 4 },
                     { type: 'urchin', hp: 860, def: 7, atk: 3, every: 4 }] },
      ] },
      { name: '第 3 章', title: '沉船遺跡', req: 26, levels: [
        // 章節敵人過渡（DESIGN.md 二十）：3-1 前段舊敵人 → 3-2 舊＋新混合 → 3-3～3-6 本章新敵人。只寫 type 的沿用 CONFIG.enemies 原始數值
        // （原 3-1：鐵刺海膽 700/10/10/4＋電光鰻 550/4/8/2；原 3-2：鐵殼寄居蟹 550/7/9/3＋電光鰻 400/4/6/3＋刺刺河豚 350/3/7/3）
        { id: '3-1', stars: [390, 625], firstClear: 160, // 前段：第 2 章敵人
          monsters: [{ type: 'seahorse', hp: 1650, def: 4, atk: 7, every: 3 },
                     { type: 'eelguard', hp: 3420, def: 7, atk: 10, every: 4 }] },
        { id: '3-2', stars: [390, 625], firstClear: 170, // 混合：第 2 章海馬騎士＋本章龍蝦重裝戰士
          monsters: [{ type: 'seahorse', hp: 2560, def: 4, atk: 7, every: 3 },
                     { type: 'lobster', hp: 2030, def: 13, atk: 9, every: 4 }] },
        // 3-3～3-6：第 3 章小兵關（企畫書第三章小怪設定）。怪物數值、星數門檻、金幣【暫定】
        { id: '3-3', stars: [390, 625], firstClear: 175, // 龍蝦重裝戰士＋海蛇刀疤刺客（每步攻擊）
          monsters: [{ type: 'lobster', hp: 2820, def: 13, atk: 9, every: 4 },
                     { type: 'seasnake', hp: 1400, def: 4, atk: 3, every: 1 }] },
        { id: '3-4', stars: [390, 625], firstClear: 180, // 盾牌戰士鱟：攻擊後自我治療＋全體防禦 +1
          monsters: [{ type: 'lobster', hp: 2410, def: 13, atk: 9, every: 4 },
                     { type: 'horseshoe', hp: 1800, def: 8, atk: 3, every: 4 }] },
        { id: '3-5', stars: [390, 625], firstClear: 190, // 兩隻鱟：防禦增益各自累積、各自移除
          monsters: [{ type: 'seasnake', hp: 1460, def: 4, atk: 3, every: 1 },
                     { type: 'horseshoe', hp: 1710, def: 8, atk: 3, every: 4 },
                     { type: 'horseshoe', hp: 1710, def: 8, atk: 3, every: 4 }] },
        { id: '3-6', stars: [390, 625], firstClear: 200, // 鮟鱇魚菁英（沿用深海燈籠魚王）＋鱟
          monsters: [{ type: 'angler', hp: 2980, def: 11, atk: 12, every: 3 },
                     { type: 'horseshoe', hp: 1160, def: 8, atk: 3, every: 4 }] },
        { id: '3-7', boss: true, rescue: 'xiaoq', stars: [390, 625], firstClear: 275, // 原 3-3。救援小Ｑ；頭目：沉船守衛蟹
          monsters: [{ type: 'wreckcrab', hp: 4170, def: 10, atk: 18, every: 4 }] }, // 【暫定・頭目強化】原 1400/5/14/3
      ] },
      { name: '第 4 章', title: '深海水母海域', req: 39, needRescue: 'xiaoq', levels: [
        // 第 4 章擴充成 7 關（章節敵人過渡，DESIGN.md 二十）：4-1 舊 → 4-2 混合 → 4-3～4-6 螢光水母 → 4-7 頭目。只寫 type 的沿用 CONFIG.enemies 原始數值
        // （原 4-1：鐵殼寄居蟹 800/8/12/3＋刺刺河豚 500/4/10/3；原 4-2：電光鰻 650/5/9/2＋鐵刺海膽 850/11/11/4）。新關卡的星數門檻、金幣【暫定】
        { id: '4-1', stars: [390, 625], firstClear: 205, // 前段：第 3 章敵人
          monsters: [{ type: 'lobster', hp: 3400, def: 13, atk: 9, every: 4 },
                     { type: 'horseshoe', hp: 2110, def: 8, atk: 3, every: 4 }] },
        { id: '4-2', stars: [390, 625], firstClear: 215, // 混合：第 3 章鮟鱇魚菁英＋本章藍色水母（吸引海星攻擊，保護鮟鱇魚）
          monsters: [{ type: 'angler', hp: 3490, def: 11, atk: 12, every: 3 },
                     { type: 'bluejelly', hp: 1500, def: 15, atk: 3, every: 4 }] },
        { id: '4-3', stars: [390, 625], firstClear: 225, // 綠色水母（無視防禦）＋粉紅色水母（治療）
          monsters: [{ type: 'greenjelly', hp: 3770, def: 5, atk: 5, every: 3 },
                     { type: 'pinkjelly', hp: 2660, def: 5, atk: 0, every: 3 }] },
        { id: '4-4', stars: [390, 625], firstClear: 230, // 橘色水母（每回合 2 次）＋藍色水母
          monsters: [{ type: 'orangejelly', hp: 2170, def: 4, atk: 5, every: 3 },
                     { type: 'bluejelly', hp: 3020, def: 15, atk: 3, every: 4 }] },
        { id: '4-5', stars: [390, 625], firstClear: 240, // 紫色水母（高生命）＋粉紅色水母
          monsters: [{ type: 'purplejelly', hp: 5270, def: 9, atk: 6, every: 4 },
                     { type: 'pinkjelly', hp: 950, def: 5, atk: 0, every: 3 }] },
        { id: '4-6', stars: [390, 625], firstClear: 250, // 兩隻藍色水母：海星攻擊由目前 HP 最高的那隻承受
          monsters: [{ type: 'greenjelly', hp: 1270, def: 5, atk: 5, every: 3 },
                     { type: 'bluejelly', hp: 1630, def: 15, atk: 3, every: 4 },
                     { type: 'orangejelly', hp: 1180, def: 4, atk: 5, every: 3 },
                     { type: 'bluejelly', hp: 1630, def: 15, atk: 3, every: 4 }] },
        { id: '4-7', boss: true, stars: [390, 625], firstClear: 335, // 原 4-3。頭目：深海巨型水母（數值沿用原本）
          monsters: [{ type: 'megajelly', hp: 4930, def: 13, atk: 20, every: 4 }] }, // 【暫定・頭目強化】原 1900/7/16/3
      ] },
      { name: '第 5 章', title: '極地冰海', req: 52, levels: [
        // 第 5 章擴充成 7 關（章節敵人過渡，DESIGN.md 二十）：5-1 舊 → 5-2 混合 → 5-3～5-6 極地動物 → 5-7 頭目。只寫 type 的沿用 CONFIG.enemies 原始數值
        // （原 5-1：鐵刺海膽 1000/12/12/4＋鐵殼寄居蟹 900/9/13/3；原 5-2：電光鰻 750/6/10/2 ×2＋刺刺河豚 600/5/11/3）。新關卡的星數門檻、金幣【暫定】
        { id: '5-1', stars: [390, 625], firstClear: 250, // 前段：第 4 章水母
          monsters: [{ type: 'purplejelly', hp: 5920, def: 9, atk: 6, every: 4 },
                     { type: 'greenjelly', hp: 1440, def: 5, atk: 5, every: 3 }] },
        { id: '5-2', stars: [390, 625], firstClear: 260, // 混合：第 4 章橘色水母＋本章帝王企鵝
          monsters: [{ type: 'orangejelly', hp: 1410, def: 4, atk: 5, every: 3 },
                     { type: 'emperorpenguin', hp: 5090, def: 9, atk: 9, every: 3 }] },
        { id: '5-3', stars: [390, 625], firstClear: 270, // 帝王企鵝＋帽帶企鵝
          monsters: [{ type: 'emperorpenguin', hp: 4360, def: 9, atk: 9, every: 3 },
                     { type: 'chinstrap', hp: 2530, def: 5, atk: 7, every: 2 }] },
        { id: '5-4', stars: [390, 625], firstClear: 280, // 食蟹海豹＋帽帶企鵝
          monsters: [{ type: 'crabeaterseal', hp: 4840, def: 8, atk: 9, every: 4 },
                     { type: 'chinstrap', hp: 2510, def: 5, atk: 7, every: 2 }] },
        { id: '5-5', stars: [390, 625], firstClear: 290, // 南極毛皮海獅＋帝王企鵝
          monsters: [{ type: 'furseal', hp: 3760, def: 10, atk: 12, every: 5 },
                     { type: 'emperorpenguin', hp: 3070, def: 9, atk: 9, every: 3 }] },
        { id: '5-6', stars: [390, 625], firstClear: 300, // 四種中的三種同場
          monsters: [{ type: 'crabeaterseal', hp: 2950, def: 8, atk: 9, every: 4 },
                     { type: 'furseal', hp: 3240, def: 10, atk: 12, every: 5 },
                     { type: 'chinstrap', hp: 1470, def: 5, atk: 7, every: 2 }] },
        { id: '5-7', boss: true, stars: [390, 625], firstClear: 400, // 原 5-3。頭目：冰海巨型海豹（數值沿用原本）
          monsters: [{ type: 'iceseal', hp: 5450, def: 16, atk: 22, every: 4 }] }, // 【暫定・頭目強化】原 2500/9/18/3
      ] },
      { name: '第 6 章', title: '鯊魚軍事要塞', req: 65, levels: [
        // 第 6 章擴充成 7 關（章節敵人過渡，DESIGN.md 二十）：6-1 舊 → 6-2 混合 → 6-3～6-6 鯊魚軍團 → 6-7 頭目（救援火箭）。只寫 type 的沿用 CONFIG.enemies 原始數值
        // （原 6-1：鐵殼寄居蟹 1100/10/15/3＋鐵刺海膽 1100/13/13/4；原 6-2：電光鰻 900/7/12/2＋鐵刺海膽 1000/13/14/4＋刺刺河豚 750/6/12/3）。新關卡的星數門檻、金幣【暫定】
        { id: '6-1', stars: [390, 625], firstClear: 290, // 前段：第 5 章敵人
          monsters: [{ type: 'crabeaterseal', hp: 4110, def: 8, atk: 9, every: 4 },
                     { type: 'emperorpenguin', hp: 3690, def: 9, atk: 9, every: 3 }] },
        { id: '6-2', stars: [390, 625], firstClear: 305, // 混合：第 5 章南極毛皮海獅＋本章梭魚
          monsters: [{ type: 'furseal', hp: 5100, def: 10, atk: 12, every: 5 },
                     { type: 'barracuda', hp: 2920, def: 9, atk: 10, every: 3 }] },
        { id: '6-3', stars: [390, 625], firstClear: 315, // 梭魚＋石斑魚
          monsters: [{ type: 'barracuda', hp: 3550, def: 9, atk: 10, every: 3 },
                     { type: 'grouper', hp: 3390, def: 17, atk: 3, every: 4 }] },
        { id: '6-4', stars: [390, 625], firstClear: 330, // 石斑魚＋雙髻鯊（每回合 2 次）
          monsters: [{ type: 'grouper', hp: 2960, def: 17, atk: 3, every: 4 },
                     { type: 'hammerhead', hp: 4570, def: 6, atk: 6, every: 3 }] },
        { id: '6-5', stars: [390, 625], firstClear: 340, // 公牛鯊（重裝）＋梭魚
          monsters: [{ type: 'bullshark', hp: 3700, def: 22, atk: 3, every: 4 },
                     { type: 'barracuda', hp: 2380, def: 9, atk: 10, every: 3 }] },
        { id: '6-6', stars: [390, 625], firstClear: 350, // 公牛鯊＋雙髻鯊
          monsters: [{ type: 'bullshark', hp: 3370, def: 22, atk: 3, every: 4 },
                     { type: 'hammerhead', hp: 3180, def: 6, atk: 6, every: 3 }] },
        { id: '6-7', boss: true, rescue: 'rocket', stars: [390, 625], firstClear: 470, // 原 6-3。救援火箭；頭目：鯊魚大將軍（數值沿用原本）
          monsters: [{ type: 'sharkgeneral', hp: 5890, def: 19, atk: 25, every: 4 }] }, // 【暫定・頭目強化】原 3200/11/20/3
      ] },
      // 第 7 章：鯊魚王篇。解鎖星數、怪物與數值都是【暫定】。needRescue：要先救出火箭才開放（企畫書：救出火箭後直接進入鯊魚王篇）
      { name: '第 7 章', title: '鯊魚王的深海城堡', req: 78, needRescue: 'rocket', levels: [
        // 第 7 章擴充成 7 關【關卡數量與組合都是暫定，企畫書保留彈性】：
        //   前期 7-1、7-2 鯊魚精銳 → 中期 7-3～7-5 歷代魔王逐一回歸、與鯊魚混合 → 7-6 歷代魔王聯合守衛戰（四隻同場）→ 7-7 鯊魚王
        // （原 7-1：鐵殼寄居蟹 1300/11/16/3＋電光鰻 1000/8/13/2；原 7-2：鐵刺海膽 1200/14/15/4＋電光鰻 1000/8/13/2＋刺刺河豚 850/7/13/3）
        { id: '7-1', stars: [390, 625], firstClear: 330, // 第 6 章公牛鯊＋大白鯊
          monsters: [{ type: 'bullshark', hp: 3570, def: 22, atk: 3, every: 4 },
                     { type: 'greatwhite', hp: 4150, def: 18, atk: 13, every: 4 }] },
        { id: '7-2', stars: [390, 625], firstClear: 345, // 大白鯊＋長尾鯊（每回合 3 次）
          monsters: [{ type: 'greatwhite', hp: 5450, def: 18, atk: 13, every: 4 },
                     { type: 'thresher', hp: 3180, def: 9, atk: 6, every: 3 }] },
        { id: '7-3', stars: [390, 625], firstClear: 360, // 珊瑚礁鯊魚隊長回歸＋長尾鯊
          monsters: [{ type: 'sharkcaptain', hp: 4310, def: 8, atk: 19, every: 4 },
                     { type: 'thresher', hp: 5250, def: 9, atk: 6, every: 3 }] },
        { id: '7-4', stars: [390, 625], firstClear: 375, // 海藻巨鰻回歸＋大白鯊
          monsters: [{ type: 'kelpeel', hp: 4840, def: 8, atk: 5, every: 4 },
                     { type: 'greatwhite', hp: 4150, def: 18, atk: 13, every: 4 }] },
        { id: '7-5', stars: [390, 625], firstClear: 390, // 沉船守衛蟹、深海巨型水母回歸
          monsters: [{ type: 'wreckcrab', hp: 3850, def: 10, atk: 19, every: 4 },
                     { type: 'megajelly', hp: 5200, def: 13, atk: 22, every: 4 }] },
        { id: '7-6', boss: true, stars: [390, 625], firstClear: 420, // 歷代魔王聯合守衛戰：四隻同場（頭目音樂、紫色總血條；不是最終頭目）
          // 使用者決定：攻擊間隔拉長且四隻同步（同一回合一起攻擊），方便玩家先疊防禦、再針對特定敵人破防。間隔 6【暫定】
          monsters: [{ type: 'sharkcaptain', hp: 1120, def: 8, atk: 19, every: 6 },
                     { type: 'kelpeel', hp: 2770, def: 8, atk: 5, every: 6 },
                     { type: 'wreckcrab', hp: 2580, def: 10, atk: 19, every: 6 },
                     { type: 'megajelly', hp: 3500, def: 13, atk: 22, every: 6 }] },
        { id: '7-7', boss: true, final: true, backdrop: 'throne', // 戰鬥背景：城堡內的王座廳
          stars: [390, 625], firstClear: 530, // 原 7-3。最終頭目：鯊魚王（數值、招式、劇情都不變）
          monsters: [{ type: 'sharkking', hp: 7200, def: 22, atk: 26, every: 4 }] }, // 【暫定・頭目強化】原 3900/12/22/3
      ] },
    ],
  };
  const creatureValue = (cr) => cr.levels[Math.max(0, Math.min(cr.levels.length, cr.level) - 1)];
  // 關卡的每隻怪物先套上 CONFIG.enemies 的原始數值，再用關卡裡寫的欄位覆蓋（現有關卡都寫滿欄位，結果不變）
  // 再依章節套上 CONFIG.defenseUp 的防禦提高（baseDef 保留原始防禦，除錯用）
  const raiseDef = (def, ci) => {
    const u = CONFIG.defenseUp, k = Math.min(ci, u.add.length - 1);
    return def + u.add[k] + Math.round(def * u.pct[k]);
  };
  const withBase = (l, ci) => l.monsters.map(d => {
    const m = { ...(CONFIG.enemies[d.type] || {}), ...d };
    if (typeof m.hp === 'number') { m.baseHp = m.hp; m.hp = Math.max(1, Math.round(m.hp * CONFIG.monsterHpScale)); } // 第一百二十八節：最大 HP × 3/4（baseHp 保留原始值，除錯用）
    if ([m.hp, m.atk, m.every, m.def].some(v => typeof v !== 'number')) console.warn('關卡 ' + l.id + ' 的怪物 ' + d.type + ' 缺少數值，請在 CONFIG.enemies 或關卡中補上');
    else { m.baseDef = m.def; if (!(CONFIG.minions[m.type] || {}).fixedDamage) m.def = raiseDef(m.def, ci); } // 固定傷害的紫鑽海膽防禦維持 0（使用者指定）
    return m;
  });
  const LEVELS = CONFIG.chapters.flatMap((ch, ci) => ch.levels.map((l, li) => ({ ...l, monsters: withBase(l, ci), chapter: ch.name, chapterIndex: ci, indexInChapter: li })));
  const MONSTER_NAME = { puffer: '刺刺河豚', hermit: '鐵殼寄居蟹', eel: '電光鰻', urchin: '鐵刺海膽', angler: '深海燈籠魚王', sharkking: '鯊魚王',
    sharkcaptain: '珊瑚礁鯊魚隊長', kelpeel: '海藻巨鰻', wreckcrab: '沉船守衛蟹', megajelly: '深海巨型水母', iceseal: '冰海巨型海豹', sharkgeneral: '鯊魚大將軍',
    armorclam: '盔甲巨蛤蜊', banditfish: '俠盜蝴蝶魚', gemurchin: '紫鑽海膽', nurseshrimp: '護士清潔蝦',
    seahorse: '海馬騎士', eelguard: '海鰻守衛', gobysniper: '蝦虎魚狙擊手', seaslug: '海蛞蝓',
    lobster: '龍蝦重裝戰士', horseshoe: '盾牌戰士鱟', seasnake: '海蛇刀疤刺客',
    bluejelly: '藍色水母', pinkjelly: '粉紅色水母', greenjelly: '綠色水母', orangejelly: '橘色水母', purplejelly: '紫色水母',
    emperorpenguin: '帝王企鵝', crabeaterseal: '食蟹海豹', chinstrap: '帽帶企鵝', furseal: '南極毛皮海獅',
    barracuda: '梭魚', grouper: '石斑魚', bullshark: '公牛鯊', hammerhead: '雙髻鯊', greatwhite: '大白鯊', thresher: '長尾鯊' }; // 美術還沒提供 Art.MONSTERS 時用
  // 海洋生物圖鑑（DESIGN.md 第五十九節）。收錄範圍 = 關卡表裡實際出場的怪物種類（依首次登場順序，分母動態計算）。
  //   發現條件【已定案】：怪物進入戰鬥就算發現（不用擊敗、不用通關、戰敗也保留）。稀有度分級給獎勵【已定案】。
  //   tiers.reward：各稀有度的解鎖金幣【已定案】（製作人 2026-12-08 選方案 A：一般 15、菁英 30、稀有 80）。
  //     設成 null 的話解鎖按鈕會停用、顯示「獎勵金額待確認」。
  //   rarity：稀有度分類（頭目 = 稀有【已定案】；其他【建議方案】）（依資料盤點，見 DESIGN.md 第五十九節）；desc：圖鑑介紹文字【暫定】
  const CODEX = {
    tiers: {
      normal: { name: '一般', reward: 15 },
      elite:  { name: '菁英', reward: 30 },
      rare:   { name: '稀有', reward: 80 }, // 製作人 2026-12-08 指定：頭目就是稀有（不再另外分「頭目」級）
    },
    rarity: {
      sharkcaptain: 'rare', kelpeel: 'rare', wreckcrab: 'rare', megajelly: 'rare', iceseal: 'rare', sharkgeneral: 'rare', sharkking: 'rare',
      eelguard: 'elite', angler: 'elite', greatwhite: 'elite', thresher: 'elite',
    }, // 沒列出的都是 normal
    desc: {
      puffer: '珊瑚礁裡最常見的小麻煩。一緊張就把自己鼓成刺球，其實膽子很小。',
      banditfish: '戴著眼罩的蝴蝶魚，專門在珊瑚礁裡偷別人的點心。',
      armorclam: '殼又硬又厚，一般攻擊很難打進去。螃蟹的鉗子是牠的剋星。',
      gemurchin: '全身像寶石一樣閃亮的海膽。不管打得多用力，每次都只會掉一點點血。',
      nurseshrimp: '珊瑚礁的小護士，會幫受傷的同伴治療。先打倒牠，戰鬥會輕鬆很多。',
      sharkcaptain: '鯊魚王派駐在珊瑚礁的隊長，負責看守第一片海域。',
      seahorse: '騎士精神滿滿的海馬，總是挺直身子守護海藻森林。',
      eelguard: '海藻森林的菁英守衛，躲在海藻裡伺機出擊。',
      gobysniper: '躲在後方瞄準的神射手。血不多但攻擊很痛，記得優先打倒牠。',
      seaslug: '色彩鮮豔的海蛞蝓，會把方塊變成水母，讓你暫時動彈不得。',
      kelpeel: '盤據在海藻森林深處的巨鰻，身體跟海藻一樣長。',
      urchin: '陪在海藻巨鰻身邊的護衛，滿身鐵刺、防禦很高。',
      lobster: '穿著厚重盔甲的龍蝦戰士，在沉船遺跡裡巡邏。',
      seasnake: '臉上帶疤的海蛇刺客，動作飛快，每一步都會出手。',
      horseshoe: '背著古老盾牌的鱟，會替全體同伴加強防禦。',
      angler: '頭上掛著燈籠的鮟鱇魚，在漆黑的沉船裡格外顯眼。',
      wreckcrab: '守護沉船寶藏的巨蟹，攻擊之後殼會變得更硬。',
      bluejelly: '發出藍光的大水母，會挺身替同伴擋下海星的全體攻擊。',
      pinkjelly: '溫柔的粉紅水母，會幫同伴治療，但治不了自己。',
      greenjelly: '帶著毒液的綠水母，攻擊會無視你的防禦。',
      orangejelly: '動作靈活的橘水母，每次攻擊都會連打兩下。',
      purplejelly: '螢光水母裡體型最大的一種，生命值特別高。',
      megajelly: '統領螢光水母群的巨大水母，是深海裡最耐打的對手。',
      emperorpenguin: '極地海域的企鵝之王，各方面都很均衡。',
      chinstrap: '下巴有一條黑線的企鵝，個子小但出手很頻繁。',
      crabeaterseal: '最愛吃磷蝦的海豹，皮厚血多。',
      furseal: '總是呼呼大睡的海獅。很久才攻擊一次，但打起來很重。',
      iceseal: '冰海的霸主，龐大的身軀擋住了通往鯊魚要塞的路。',
      barracuda: '鯊魚軍團的基本兵力，數量多、速度快。',
      grouper: '皮厚肉粗的石斑魚，在軍團裡負責擋在最前面。',
      hammerhead: '頭像鐵鎚的鯊魚，一回合會連續攻擊兩次。',
      bullshark: '鯊魚軍團的重裝兵，生命和防禦都非常高。',
      sharkgeneral: '鯊魚要塞的總指揮官，揮刀可以連砍兩次。',
      greatwhite: '鯊魚王身邊的精銳，攻擊、防禦、生命樣樣都強。',
      thresher: '甩著長尾巴的精銳鯊魚，一回合連續攻擊三次。',
      sharkking: '深海城堡的主人，也是這趟冒險的最終對手。',
    },
  };
  // 圖鑑收錄的怪物：依關卡順序第一次出場的種類（不重複）；first = 首次登場關卡
  const CODEX_LIST = (() => {
    const seen = new Map();
    LEVELS.forEach((lv) => lv.monsters.forEach((m) => { if (!seen.has(m.type)) seen.set(m.type, { type: m.type, first: lv.id, chapterIndex: lv.chapterIndex }); }));
    return [...seen.values()];
  })();

  // 第二版道具：消除形狀 → 產生的道具（橫 4 連與直 4 連分開判斷）
  const ITEM_NAME = { lineH: '橫向消除', lineV: '直向消除', bomb: '炸彈', laser: '雷射', rainbow: '彩虹寶石', dolphin: '海豚' };
  const EFFECT_NAME = {
    lineH: '橫向消除', lineV: '直向消除', bomb: '炸彈 3×3', laser: '十字雷射', rainbow: '彩虹清色',
    bigBomb: '5×5 大爆炸', cross3: '3 排 + 3 列', boardClear: '清空全場', rainbowSpecial: '彩虹變身',
    dolphin: '海豚清外圈', dolphin2: '海豚清外兩圈', dolphinTransform: '外圈變道具', dolphinSuper: '海豚大合體',
  };

  // ---------- 動畫手感參數（集中在這裡微調） ----------
  const SWAP_SPEED = 4.75;        // 交換速度（格/秒），舊值 8；一次交換約 0.21 秒，緩入緩出
  const SWAP_BACK_SPEED = 4;      // 沒連成、彈回原位的速度（格/秒），約 0.25 秒，結尾帶一點回彈
  const BOUNCE_PAUSE = 0.08;      // 換過去後停頓多久才彈回（秒）
  const BACK_OVERSHOOT = 1.7;     // 彈回時超過原位的程度（0 = 不超過，1.7 ≈ 超過約 1/10 格）
  const GRAVITY = 32;             // 掉落加速度（格/秒²），舊值 45
  const LAND_BOUNCE = 0.1;        // 落地回彈高度（格），掉得越快彈越高，最多這麼高
  const LAND_BOUNCE_TIME = 0.16;  // 落地回彈時間（秒）
  // 第一百零一節：格擋／閃避獎勵道具的轉變提示【暫定】：外框發光＋一次輕微彈跳，全長 REWARD_FX_TIME 秒後自然淡出
  const REWARD_FX_TIME = 0.7, REWARD_BOUNCE_TIME = 0.35, REWARD_BOUNCE = 0.18;
  const MATCH_SHOW = 0.1;         // 組合辨識展示（秒）【暫定】：消除前先把這一波連成的組合框出來、微微脈動，之後才開始消除（使用者要求再縮短：0.25 → 0.15 → 0.1）
  const CLEAR_DELAY = 0.3;        // 消除前停頓（秒），舊值 0.25 → 0.35；加入組合辨識展示後縮短為 0.3，避免整體節奏變慢太多
  const CLEAR_DELAY_SPECIAL = 0.45;// 有道具發動時的停頓（秒），舊值 0.4 → 0.5；同上縮短為 0.45
  const CLEAR_DELAY_DEBUG = 1.4;  // 除錯模式的停頓（秒）
  const CLEAR_SHRINK = 0.22;      // 停頓最後這段時間方塊縮小消失（秒）

  // 緩動函數
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const easeOutBack = (t) => 1 + (BACK_OVERSHOOT + 1) * Math.pow(t - 1, 3) + BACK_OVERSHOOT * Math.pow(t - 1, 2);

  const $ = (id) => document.getElementById(id);

  // ---------- 音效（audio.js 的 window.Sfx，見 INTERFACE.md） ----------
  // 一律先檢查 Sfx 是否存在並包 try/catch：音效出錯或還沒做好，遊戲照常進行。
  function sfx(name, opts) {
    try { if (window.Sfx && typeof window.Sfx.play === 'function') window.Sfx.play(name, opts); } catch (e) { /* 忽略音效錯誤 */ }
  }
  // 第一百一十九節：關卡音樂＝第 N 章一般主題（ch N_battle）或頭目變奏（ch N_boss）。
  //   只看關卡資料的 boss: true（和紫色血條、隱藏背景剪影同一個判斷），不看怪物階級，所以有菁英怪的一般關卡仍是一般主題
  //   第一百二十一節（製作人要求）：第 1 章恢復成第一百一十九節以前遊戲原本的戰鬥音樂 'battle'／頭目音樂 'boss'（audio.js 原始 TRACKS，逐字未改）
  function levelMusic(lv) {
    if (!lv.chapterIndex) return lv.boss ? 'boss' : 'battle';
    return 'ch' + (lv.chapterIndex + 1) + (lv.boss ? '_boss' : '_battle');
  }
  function music(track) {
    try { if (window.Sfx && typeof window.Sfx.music === 'function') window.Sfx.music(track); } catch (e) { /* 忽略 */ }
  }
  function sfxQuery(fn) {
    try { return !!(window.Sfx && typeof window.Sfx[fn] === 'function' && window.Sfx[fn]()); } catch (e) { return false; }
  }
  function sfxSet(fn, on) {
    try { if (window.Sfx && typeof window.Sfx[fn] === 'function') window.Sfx[fn](on); } catch (e) { /* 忽略 */ }
  }
  const canvas = $('board');
  const ctx = canvas.getContext('2d');
  const mcanvas = $('monsterCanvas');
  // 海底玻璃風主題（第五十三節）：網址加 ?theme=classic 時，這次開啟暫時關掉、改看原本風格（不存檔）
  // 深海螢光玻璃風（第六十節）疊在玻璃風上面：?theme=glass 只關掉深海螢光、回到第五十三節的玻璃風；?theme=classic 兩個都關
  { const th = new URLSearchParams(location.search).get('theme');
    if (th === 'classic') document.body.classList.remove('theme-glass', 'theme-deepsea', 'theme-menu');
    if (th === 'glass') document.body.classList.remove('theme-deepsea', 'theme-menu');
    if (th === 'deep') document.body.classList.remove('theme-menu'); } // 主頁面深海螢光玻璃（第六十九節）：?theme=deep 臨時看第六十節原本的樣子
  const mctx = mcanvas.getContext('2d');

  // ---------- 狀態 ----------
  let board, busy, over, selected, hint, idleTime;
  // 戰鬥狀態
  let levelIndex = 0, monsters = [], playerHp = 0, playerDef = 0, playerEva = 0;
  let coins = 0, levelCoins = 0, levelStart = 0, elapsed = 0;
  let levelGold = 0; // 本場金海豚召喚已入帳的金幣（只給結算面板顯示用，第五十一節）
  let killTime = null; // 怪物總血量歸零那一刻的通關秒數（計時在此停止）；null = 尚未歸零
  let lastGuard = [];
  let lastAttacks = [], lastHeals = [], lastResult = null, hitTimer = 0, rng = Math.random, battleToken = 0;
  let mw = 520, mh = 170;
  let floats = [], debugGroups = [], waiters = [], lastEvents = [];
  let matchShow = null; // 組合辨識展示中：{ groups: [{ color, cells, loops }], keys: Set, spots: [[r, c]], t }
  let debug = false, time = 0, nextId = 1, dragStart = null;
  let size = 0, cell = 0, ox = 8, oy = 8;
  let clearDelay = CLEAR_DELAY;
  // 怪物攻擊時的面板鎖定：boardLocked = true 時玩家完全不能操作；boardDim 只影響畫面（0 = 正常，1 = 最暗）
  let boardLocked = false, boardDim = 0, boardDimTarget = 0;
  // 硬控（海蛞蝓水母化）：stunTurns > 0 時面板保持鎖定，回合由 stunRounds 自動經過
  let stunTurns = 0, lastJellify = null, stunLog = [], lureLog = [];

  const randColor = () => Math.floor(Math.random() * N);
  const inBounds = (r, c) => r >= 0 && r < ROWS && c >= 0 && c < COLS;
  let timeScale = 1; // 測試用：動畫加速倍率（Game.setSpeed）
  // 戰鬥暫停（第六十三節）：paused = true 時戰鬥時間停止。sleep／pTimeout 只計算「沒有暫停」的時間，
  // 所以暫停中所有等待中的戰鬥流程（怪物攻擊、消除停頓、光點保險計時）都停在原地，恢復後從剩下的時間繼續
  let paused = false;
  const sleepReal = (ms) => new Promise((res) => {
    let left = ms, last = performance.now();
    const tick = () => {
      const now = performance.now();
      if (!paused) left -= now - last;
      last = now;
      if (left <= 0) res(); else setTimeout(tick, Math.min(left, 50));
    };
    setTimeout(tick, Math.max(0, Math.min(left, 50)));
  });
  const sleep = (ms) => sleepReal(ms / timeScale);
  const pTimeout = (fn, ms) => { sleepReal(ms).then(fn); return 0; }; // 可暫停的 setTimeout（呼叫端的 finish 本身防重複）

  function newPiece(color, r, c, startY = r) {
    return { id: nextId++, color, kind: 'normal', x: c, y: startY, vy: 0, scale: 1, dying: false, dieT: 0 };
  }

  // ---------- 1. 找出所有連線（每條線記成一筆資料） ----------
  // 彩虹寶石與海豚沒有顏色，不參與連線
  const ITEM_KINDS = ['lineH', 'lineV', 'bomb', 'laser', 'rainbow']; // 「道具方塊」（海豚另外判斷）；kind === 'normal' 是一般方塊
  const colorless = (p) => p.kind === 'rainbow' || p.kind === 'dolphin';
  const linkable = (p) => p && !colorless(p);
  function findLines() {
    const lines = [];
    // 橫排：每一行從左往右數
    for (let r = 0; r < ROWS; r++) {
      let c = 0;
      while (c < COLS) {
        const p = board[r][c];
        if (!linkable(p)) { c++; continue; }
        let e = c + 1;
        while (e < COLS && linkable(board[r][e]) && board[r][e].color === p.color) e++;
        if (e - c >= 3) {
          const cells = [];
          for (let k = c; k < e; k++) cells.push([r, k]);
          lines.push({ dir: 'h', row: r, start: c, len: e - c, color: p.color, cells });
        }
        c = e;
      }
    }
    // 直排：每一列從上往下數
    for (let c = 0; c < COLS; c++) {
      let r = 0;
      while (r < ROWS) {
        const p = board[r][c];
        if (!linkable(p)) { r++; continue; }
        let e = r + 1;
        while (e < ROWS && linkable(board[e][c]) && board[e][c].color === p.color) e++;
        if (e - r >= 3) {
          const cells = [];
          for (let k = r; k < e; k++) cells.push([k, c]);
          lines.push({ dir: 'v', col: c, start: r, len: e - r, color: p.color, cells });
        }
        r = e;
      }
    }
    return lines;
  }

  // ---------- 2. 把有共用格子的線合成一組，並判斷形狀 ----------
  function groupLines(lines) {
    const parent = lines.map((_, i) => i);
    const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    const owner = new Map();
    lines.forEach((ln, i) => {
      for (const [r, c] of ln.cells) {
        const k = r * COLS + c;
        if (owner.has(k)) parent[find(i)] = find(owner.get(k));
        else owner.set(k, i);
      }
    });

    const byRoot = new Map();
    lines.forEach((ln, i) => {
      const root = find(i);
      if (!byRoot.has(root)) byRoot.set(root, { lines: [], cells: new Map() });
      const g = byRoot.get(root);
      g.lines.push(ln);
      for (const [r, c] of ln.cells) g.cells.set(r * COLS + c, [r, c]);
    });

    const groups = [...byRoot.values()];
    for (const g of groups) {
      const hs = g.lines.filter((l) => l.dir === 'h');
      const vs = g.lines.filter((l) => l.dir === 'v');
      const maxLen = Math.max(...g.lines.map((l) => l.len));
      g.cross = null;
      let shape = null;
      // 找橫線與直線的交點，並看交點落在線的端點還是中間
      for (const h of hs) {
        for (const v of vs) {
          if (v.col >= h.start && v.col < h.start + h.len && h.row >= v.start && h.row < v.start + v.len) {
            g.cross = [h.row, v.col];
            const endH = v.col === h.start || v.col === h.start + h.len - 1;
            const endV = h.row === v.start || h.row === v.start + v.len - 1;
            shape = endH && endV ? 'L' : 'T';
          }
        }
      }
      // 優先順序：同一條直線 5 連以上（彩虹）> L/T > 4 連 > 3 連（5 連和別的線交叉也算彩虹）
      // 海豚不由形狀產生，改由「兩個道具互換」產生（見 comboOf 的 spawnDolphin）
      if (maxLen >= 6) g.type = 'six';
      else if (maxLen >= 5) g.type = 'five';
      else if (shape) g.type = shape;
      else if (maxLen === 4) g.type = 'four';
      else g.type = 'three';
      g.color = g.lines[0].color;
      // 這組會產生哪種道具
      g.item = {
        six: 'rainbow', five: 'rainbow', L: 'bomb', T: 'laser', three: null,
        four: g.lines.find((l) => l.len === 4)?.dir === 'v' ? 'lineV' : 'lineH',
      }[g.type];
    }
    return groups;
  }

  // ---------- 找一步可以消的走法（提示、死局判斷用） ----------
  function swapCells(a, b) {
    const t = board[a.r][a.c];
    board[a.r][a.c] = board[b.r][b.c];
    board[b.r][b.c] = t;
  }

  function findMove() {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        for (const [dr, dc] of [[0, 1], [1, 0]]) {
          const a = { r, c }, b = { r: r + dr, c: c + dc };
          if (!inBounds(b.r, b.c)) continue;
          // 換彩虹、或兩個道具互換，一定是有效的一步
          if (comboOf(board[a.r][a.c], board[b.r][b.c])) return [a, b];
          swapCells(a, b);
          const ok = findLines().length > 0;
          swapCells(a, b);
          if (ok) return [a, b];
        }
      }
    }
    return null;
  }

  // ---------- 開局：保證沒有現成的三連，而且至少有一步可走 ----------
  function initBoard() {
    do {
      board = [];
      for (let r = 0; r < ROWS; r++) {
        board.push([]);
        for (let c = 0; c < COLS; c++) {
          let color;
          do {
            color = randColor();
          } while (
            (c >= 2 && board[r][c - 1].color === color && board[r][c - 2].color === color) ||
            (r >= 2 && board[r - 1][c].color === color && board[r - 2][c].color === color)
          );
          board[r].push(newPiece(color, r, c, r - ROWS - 1));
        }
      }
    } while (!findMove());
  }

  // ---------- 掉落與補充 ----------
  function applyGravity() {
    for (let c = 0; c < COLS; c++) {
      let write = ROWS - 1;
      for (let r = ROWS - 1; r >= 0; r--) {
        if (board[r][c]) {
          if (r !== write) { board[write][c] = board[r][c]; board[r][c] = null; }
          write--;
        }
      }
      const missing = write + 1;
      for (let r = write; r >= 0; r--) board[r][c] = newPiece(randColor(), r, c, r - missing);
    }
  }

  // ---------- 洗牌（沒有步可走時） ----------
  async function shuffle() {
    addFloat('沒有可走的步，重新洗牌', ROWS / 2, COLS / 2 - 0.5, true, 1.6);
    await sleep(700);
    const pieces = board.flat();
    let tries = 0;
    do {
      const colors = pieces.map((p) => p.color);
      for (let i = colors.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [colors[i], colors[j]] = [colors[j], colors[i]];
      }
      pieces.forEach((p, i) => (p.color = colors[i]));
      if (++tries > 200) pieces.forEach((p) => (p.color = randColor()));
    } while (findLines().length || !findMove());
    pieces.forEach((p) => (p.scale = 0));
    await sleep(300);
  }

  // ---------- 道具：交換組合判斷 ----------
  // p = 玩家拖過去的那顆，q = 被換的那顆。回傳組合效果，不是組合就回傳 null。
  function comboOf(p, q) {
    if (!p || !q) return null;
    // 海豚：和一般方塊換 → 清外圈；和道具換（橫／直消除、炸彈、雷射、彩虹）→ 海豚大合體；
    // 兩隻海豚 → 金海豚召喚（DESIGN.md 第四十八節）：走海豚大合體同一套流程，撞擊後額外得到本關首次通關金幣（原本的「清外兩圈」不再觸發）
    if (p.kind === 'dolphin' && q.kind === 'dolphin')
      return { effect: 'dolphinSuper', golden: true, kind: 'dolphin', color: null, consume: [p, q], at: p };
    if (p.kind === 'dolphin' || q.kind === 'dolphin') {
      const [dp, o] = p.kind === 'dolphin' ? [p, q] : [q, p];
      if (o.kind === 'normal') return { effect: 'dolphin', color: null, consume: [dp], at: dp };
      if (ITEM_KINDS.includes(o.kind)) return { effect: 'dolphinSuper', kind: o.kind, color: null, consume: [dp, o], at: dp };
      return null;
    }
    // 以下兩個都是道具（不含海豚）的互換：組合效果照常發動，並在玩家換過去的那格留下一隻海豚（spawnDolphin）
    if (p.kind === 'rainbow' && q.kind === 'rainbow')
      return { effect: 'boardClear', color: null, consume: [p, q], at: p, spawnDolphin: true };
    if (p.kind === 'rainbow' || q.kind === 'rainbow') {
      const [rb, o] = p.kind === 'rainbow' ? [p, q] : [q, p];
      if (o.kind === 'normal') return { effect: 'rainbow', color: o.color, consume: [rb], at: rb };
      return { effect: 'rainbowSpecial', kind: o.kind, color: o.color, consume: [rb], at: rb, spawnDolphin: true };
    }
    if (p.kind === 'normal' || q.kind === 'normal') return null;
    const ks = [p.kind, q.kind];
    const isLine = (k) => k === 'lineH' || k === 'lineV';
    let effect;
    if (ks.includes('laser')) effect = 'cross3';
    else if (isLine(ks[0]) && isLine(ks[1])) effect = 'laser';
    else if (ks[0] === 'bomb' && ks[1] === 'bomb') effect = 'bigBomb';
    else effect = 'cross3'; // 消除 + 炸彈
    return { effect, color: p.color, consume: [p, q], at: p, spawnDolphin: true };
  }

  // 道具效果的範圍（格子清單）
  function areaOf(effect, r, c) {
    const out = [];
    const rows = (r0, r1) => { for (let i = r0; i <= r1; i++) for (let j = 0; j < COLS; j++) out.push([i, j]); };
    const cols = (c0, c1) => { for (let j = c0; j <= c1; j++) for (let i = 0; i < ROWS; i++) out.push([i, j]); };
    const box = (d) => { for (let i = r - d; i <= r + d; i++) for (let j = c - d; j <= c + d; j++) out.push([i, j]); };
    switch (effect) {
      case 'lineH': rows(r, r); break;
      case 'lineV': cols(c, c); break;
      case 'laser': rows(r, r); cols(c, c); break;
      case 'bomb': box(1); break;
      case 'bigBomb': box(2); break;
      case 'cross3': rows(r - 1, r + 1); cols(c - 1, c + 1); break;
      case 'boardClear': rows(0, ROWS - 1); break;
      case 'dolphin': case 'dolphinTransform': case 'dolphin2': { // 外圈（dolphin2 = 外面兩圈）
        const d = effect === 'dolphin2' ? 2 : 1;
        for (let i = 0; i < ROWS; i++)
          for (let j = 0; j < COLS; j++)
            if (Math.min(i, j, ROWS - 1 - i, COLS - 1 - j) < d) out.push([i, j]);
        break;
      }
    }
    return out.filter(([i, j]) => inBounds(i, j));
  }


  function locate(p) {
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++) if (board[r][c] === p) return [r, c];
    return null;
  }

  // ---------- 玩家交換 ----------
  async function trySwap(a, b) {
    if (boardLocked || dialogOpen || paused) return; // 怪物攻擊中、對話框開著、暫停中：任何來源的交換都不處理
    busy = true;
    comboFx = null; // 新的一步：上一次的 Combo 提示不延續
    selected = null;
    hint = null;
    idleTime = 0;
    const pa = board[a.r][a.c], pb = board[b.r][b.c];
    const combo = comboOf(pa, pb); // 換彩虹或兩個道具互換：不用連成線也算有效
    pa.swapping = pb.swapping = true;
    swapCells(a, b);
    tweenTo(pa, b, 1 / SWAP_SPEED, easeInOut);
    tweenTo(pb, a, 1 / SWAP_SPEED, easeInOut);
    sfx('swap');
    await waitSettle();
    if (!combo && findLines().length === 0) {
      // 沒連成就彈回來，不扣步數
      await sleep(BOUNCE_PAUSE * 1000);
      sfx('swapFail');
      swapCells(a, b);
      tweenTo(pa, a, 1 / SWAP_BACK_SPEED, easeOutBack);
      tweenTo(pb, b, 1 / SWAP_BACK_SPEED, easeOutBack);
      await waitSettle();
      pa.swapping = pb.swapping = false;
      busy = false;
      return;
    }
    pa.swapping = pb.swapping = false;
    bagsOpen = false; collectAllBags('auto'); // 第一百零八節：下一個攻擊環節開始 → 地上還沒收的金幣袋自動飛向金幣欄
    lastEvents = [];
    lastAttacks = [];
    if (debug) $('debugLog').textContent = '';
    const token = battleToken; // 中途回主選單或重開，這一步的後續就不處理
    holdHpBuffers(); // 第一百二十九節：一輪攻防開始——玩家與怪物總血條的緩衝層停在原位，整輪結束才一起結算
    pathPieces.clear();
    pathLog = [];
    let waves;
    if (combo && combo.effect === 'dolphinSuper') {
      await dolphinSuper(combo); // 全盤消除 → 漩渦 → 巨大海豚撞擊（busy 全程為 true，玩家不能操作）
      if (token !== battleToken) return;
      waves = await resolveBoard(); // 補滿後若有自然連線，照一般規則處理
    } else {
      waves = await resolveBoard({ swap: [b, a], initial: combo });
    }
    if (token !== battleToken) return;
    await settleOrbs(); // 等所有光點抵達、效果結算完，才判定死亡、過關與怪物攻擊
    if (token !== battleToken) return;
    // 保險：能力數值可能因保險計時先套用，但兄弟的衝刺（路徑判定）還沒跑完 → 再等兄弟抵達（最多 3 秒）
    if (has('cameoActive')) await waitUntil(token, () => !Art.cameoActive(), 3);
    if (token !== battleToken) return;
    // 兄弟（小Ｑ、火箭）衝刺經過的方塊：兄弟抵達、這一步的連鎖都結束後，用一般的消除流程統一清除（第四十七節）。
    // 這一輪消除中再出場的兄弟不做路徑清除（pathPass），避免無限連鎖。怪物全倒就不再清。
    while (pathPieces.size) {
      const list = [...pathPieces];
      pathPieces.clear();
      if (monsters.every((m) => !alive(m))) { list.forEach((p) => { p.pathMark = 0; }); break; }
      pathPass = true;
      try { waves = await resolveBoard({ extra: list, comboStart: waves }); } finally { pathPass = false; }
      if (token !== battleToken) return;
      await settleOrbs();
      if (token !== battleToken) return;
    }
    monsters.forEach((m) => { m.predHp = m.hp; });
    await playDeaths(token); // HP 歸零的怪物：等受擊表現播完 → 死亡音效 → 死亡動畫
    if (token !== battleToken) return;
    if (debug) lastEvents.forEach((ev) => logBattle(ev.battle));
    if (monsters.every((m) => !alive(m))) {
      await waitUntil(token, () => monsters.every((m) => (m.deadT == null && !m.dieQueued) || m.deadT >= 1), deathTotal() + 1.6); // 等死亡動畫（晃動＋漂落）播完
      if (token !== battleToken) return;
      await lootPhase(token, true); // 第一百零九節：過關前也進入收集階段（點擊或 5 秒自動），全部入帳才結算
      if (token !== battleToken) return;
      releaseHpBuffers(); // 第一百三十三節：過關——金幣袋全部入帳後血條才放開（直接追上，不停頓、不播結算音，勝利流程時機不變）
      if (rescueState === 'running') {
        await rescueSuccess(); // 救援成功演出：籠子打開 → 對話
        if (token !== battleToken) return;
      }
      const defeat = [...(DEFEAT_STORY[LEVELS[levelIndex].id] || []), ...(LEVELS[levelIndex].final ? ENDING_STORY : [])];
      if (defeat.length) {
        await showDialog(defeat); // 頭目戰敗劇情（鯊魚王）＋最終結局
        if (token !== battleToken) return;
      }
      win();
    } else {
      await showPendingTutorials(); // 這一步第一次出現的生物／道具：說明框（暫停計時，按勾勾繼續）
      if (token !== battleToken) return;
      const monsterPhase = await monsterTurn(); // 第一百三十四節：這一步有沒有怪物攻擊階段
      if (token !== battleToken) return;
      if (playerHp > 0 && stunTurns > 0) {
        await stunRounds(token);
        if (token !== battleToken) return;
      }
      if (playerHp <= 0) lose();
      else {
        // 第一百三十三節：順序＝攻防全部結束 → 金幣袋收集（全部入帳）→ 停頓 → 兩條血條同步結算 → 恢復亮度、解鎖
        // 第一百三十四節：只有「這一步有怪物攻擊階段」才結算。怪物沒出手的步數不停頓、不結算，兩條緩衝層繼續停住，
        // 把玩家回合（連續好幾步）的扣血累積到下一次怪物攻擊階段後一起結算。
        const settle = monsterPhase === true && needSettle();
        await lootPhase(token, settle); // 第一百零九節：戰利品收集階段（全部入帳才往下）；後面還要結算 → 收完不解鎖
        if (token !== battleToken) return;
        if (settle) {
          await settleHpBars(token, true); // 停頓 HP_BUFFER.pause 秒 → 結算動畫＋音效（busy／boardLocked 一直維持，棋盤不能操作）
          if (token !== battleToken) return;
          boardDimTarget = 0;
          await sleep(animDur('fadeOut') * 1000); // 面板恢復亮度後才解鎖
          if (token !== battleToken) return;
          unlockBoard();
        } // 不結算：緩衝層維持停住（下一步開頭 holdHpBuffers 會再確認一次）
      }
    }
    saveGame(); // 怪物掉的金幣也存起來
    busy = false;
  }

  // ---------- 消除 → 道具發動 → 掉落 → 連鎖，直到盤面穩定 ----------
  // opts.swap：玩家換過的兩格（道具優先放這裡）；opts.initial：交換組合效果
  // opts.extra：兄弟衝刺路徑經過的方塊（第四十七節），在第一波和其他消除一起照一般規則清除；opts.comboStart：接續前面的 Combo 波數。回傳最後的波數
  async function resolveBoard(opts = {}) {
    let combo = opts.comboStart || 0;
    let initial = opts.initial || null;
    let extra = opts.extra || null;
    const swapKeys = (opts.swap || []).map((p) => p.r * COLS + p.c);
    const key = (r, c) => r * COLS + c;
    while (true) {
      const lines = findLines();
      if (!lines.length && !initial && !extra) break;
      combo++;
      const groups = groupLines(lines);
      const clear = new Map(), protect = new Set(), queue = [], fired = [], created = [];
      let transformed = 0;

      // 把一格加進消除清單；如果是還沒發動的道具，排進發動佇列
      const add = (r, c, cause) => {
        if (!inBounds(r, c)) return;
        const k = key(r, c);
        if (protect.has(k) || clear.has(k)) return;
        const p = board[r][c];
        if (!p || p.dying) return;
        clear.set(k, [r, c]);
        if (p.kind !== 'normal' && !p.activated) queue.push({ r, c, p, cause });
      };
      // 剩下（不在消除清單裡）最多的顏色，給被波及的彩虹用
      const commonColor = () => {
        const cnt = new Array(N).fill(0);
        for (let r = 0; r < ROWS; r++)
          for (let c = 0; c < COLS; c++) {
            const p = board[r][c];
            if (p && !colorless(p) && !clear.has(key(r, c)) && !protect.has(key(r, c))) cnt[p.color]++;
          }
        return cnt.indexOf(Math.max(...cnt));
      };
      const fire = (effect, r, c, color, cause) => {
        if (effect === 'rainbow' && color == null) color = commonColor();
        fired.push({ effect, r, c, color, cause });
        sfx('specialFire', { effect: effect === 'rainbowSpecial' ? 'rainbow' : effect });
        if (typeof Art.spawnSpecial === 'function') {
          Art.spawnSpecial(effect === 'rainbowSpecial' ? 'rainbow' : effect,
            ox + (c + 0.5) * cell, oy + (r + 0.5) * cell, cell,
            { x: ox, y: oy, w: cell * COLS, h: cell * ROWS }, color);
        }
        if (effect === 'rainbow' || effect === 'rainbowSpecial') {
          for (let i = 0; i < ROWS; i++)
            for (let j = 0; j < COLS; j++) {
              const p = board[i][j];
              if (!p || colorless(p) || p.color !== color) continue;
              if (protect.has(key(i, j)) || clear.has(key(i, j))) continue;
              if (effect === 'rainbowSpecial' && p.kind === 'normal') p.kind = opts.initial.kind; // 同色寶石全部變成該道具
              add(i, j, effect);
            }
        } else if (effect === 'dolphinTransform') {
          // 外圈格子全部變成那種道具，保留各自顏色，不立即發動
          for (const [i, j] of areaOf(effect, r, c)) {
            const p = board[i][j];
            if (!p || p.dying || clear.has(key(i, j)) || protect.has(key(i, j))) continue;
            p.kind = opts.initial.kind;
            p.activated = false;
            p.scale = 0.5;
            transformed++;
          }
        } else {
          for (const [i, j] of areaOf(effect, r, c)) add(i, j, effect);
        }
      };

      // 1. 決定每組產生的道具：玩家換過去的格子 > 交點 > 最長線的中間 > 組內其他格
      for (const g of groups) {
        // 第一百二十八節：道具不再依章節限制，所有章節都照消除形狀產生（4 連、L 形炸彈、T 形雷射、5 連彩虹；DESIGN.md 第八節）
        if (!g.item) continue;
        const cands = [];
        for (const k of swapKeys) if (g.cells.has(k)) cands.push(g.cells.get(k));
        if (g.cross && g.item !== 'dolphin') cands.push(g.cross);
        const longest = g.lines.reduce((m, l) => (l.len > m.len ? l : m));
        cands.push(longest.cells[Math.floor(longest.len / 2)]);
        cands.push(...g.cells.values());
        const spot = cands.find(([r, c]) => board[r][c].kind === 'normal' && !protect.has(key(r, c)));
        if (!spot) continue;
        protect.add(key(spot[0], spot[1]));
        g.spot = spot;
        created.push({ r: spot[0], c: spot[1], kind: g.item, color: g.color });
      }

      // 1.5 組合辨識展示：先把這一波連成的組合標出來（每組用該生物顏色的外框＋底光、方塊輕微脈動，道具生成位置畫金色圈），
      //     停 MATCH_SHOW 秒才開始消除。第一次消除的生物在這時候就跳出介紹框：棋盤停在這個組合狀態，按確認後才接著消除、落下。
      if (groups.length) {
        matchShow = {
          groups: groups.map((g) => ({ color: g.color, cells: [...g.cells.values()], loops: outlineLoops([...g.cells.values()]) })),
          keys: new Set(groups.flatMap((g) => [...g.cells.keys()])),
          spots: created.map((cr) => [cr.r, cr.c]), t: 0,
        };
        await sleep(MATCH_SHOW * 1000);
        await introCreatures(groups.flatMap((g) => [...g.cells.values()]));
        matchShow = null;
      }

      // 2. 組內其他格子消除（組內的道具會被引爆）
      for (const g of groups) for (const [r, c] of g.cells.values()) add(r, c, 'line');

      // 3. 交換組合效果（只在第一波）
      if (initial) {
        // 兩個道具互換：玩家換過去的那格（opts.swap[0]）保留下來，之後變成海豚，不被這次效果清除
        const dolphinAt = initial.spawnDolphin && opts.swap && opts.swap[0];
        if (dolphinAt) protect.add(key(dolphinAt.r, dolphinAt.c));
        for (const p of initial.consume) {
          const pos = locate(p);
          p.activated = true;
          if (pos) add(pos[0], pos[1], 'swap');
        }
        const at = locate(initial.at) || [0, 0];
        fire(initial.effect, at[0], at[1], initial.color, 'swap');
        if (dolphinAt && board[dolphinAt.r][dolphinAt.c]) created.push({ r: dolphinAt.r, c: dolphinAt.c, kind: 'dolphin', color: board[dolphinAt.r][dolphinAt.c].color, fromCombo: true });
        initial = null;
      }
      // 3.5 兄弟衝刺路徑經過的方塊：還在盤面上的照一般規則消除（生物效果照常、道具照常引爆）；每顆只會被加一次（clear 以格子去重）
      if (extra) {
        for (const p of extra) {
          p.pathMark = 0;
          const pos = locate(p);
          if (pos) add(pos[0], pos[1], 'brother');
        }
        extra = null;
      }

      // 4. 範圍內的道具連鎖發動
      while (queue.length) {
        const { r, c, p, cause } = queue.shift();
        if (p.activated) continue;
        p.activated = true;
        fire(p.kind, r, c, colorless(p) ? null : p.color, cause);
      }

      // 4.5 被道具波及、或交換組合清掉的生物也可能是第一次消除：一樣在消除前先介紹（介紹過的不會再出現）
      await introCreatures([...clear.values()]);

      // 5. 浮動文字：只顯示道具「發動」的效果名稱。連線形狀與道具生成不再顯示文字（使用者指定），
      //    生成的道具靠外觀與彈出動畫辨識。
      if (fired.length) addFloat(EFFECT_NAME[fired[0].effect] + '！', fired[0].r, fired[0].c, true, 1.2);

      // 6. 套用：產生道具、標記消除
      for (const cr of created) {
        const p = board[cr.r][cr.c];
        p.kind = cr.kind;
        p.activated = false;
        p.scale = 0.4; // 小小彈出
        sfx('specialCreate', { kind: cr.kind });
        noteTutorial('i_' + (cr.kind === 'lineV' ? 'lineH' : cr.kind)); // 新手教學：第一次產生這種道具
      }
      sfx('match', { combo, count: clear.size });
      // 每隻被消除的生物觸發效果（含被道具波及的格子）
      const battle = battleWave([...clear.values()].map(([r, c]) => ({ p: board[r][c], r, c })), combo);
      for (const [r, c] of clear.values()) {         // 新手教學：第一次消除這種生物
        const p = board[r][c];
        if (!colorless(p)) noteTutorial('c_' + Art.palette[p.color].animal);
      }
      for (const [r, c] of clear.values()) {
        const p = board[r][c];
        p.dying = true;
        Art.spawnClear(ox + (c + 0.5) * cell, oy + (r + 0.5) * cell, cell, colorless(p) ? 0 : p.color);
      }
      lastEvents.push({ wave: combo, groups: groups.map((g) => g.type), created, fired, cleared: clear.size, transformed, battle });
      if (debug) { debugGroups = groups; logDebug(groups, combo, created, fired, clear.size, transformed); }
      if (combo >= 2) showCombo(combo, battle.mult); // 掉落後形成的第 2 波起才算 Combo

      clearDelay = debug ? CLEAR_DELAY_DEBUG : fired.length ? CLEAR_DELAY_SPECIAL : CLEAR_DELAY;
      await sleep(clearDelay * 1000);
      for (let r = 0; r < ROWS; r++)
        for (let c = 0; c < COLS; c++)
          if (board[r][c] && board[r][c].dying) board[r][c] = null;
      debugGroups = [];
      applyGravity();
      await waitSettle();
    }
    if (!findMove()) await shuffle();
    return combo;
  }

  // ---------- 海豚大合體（海豚 + 道具）／金海豚召喚（海豚 + 海豚，combo.golden）----------
  // 金海豚：攻擊、動畫、結算順序完全沿用海豚大合體，只多「撞擊完成後 + 本關 firstClear 金幣」（立即入帳並存檔，每次召喚只發一次）
  // 1. 全盤消除：所有方塊消失，但不引爆盤面上的道具、不觸發生物效果（避免多餘連鎖）
  // 2～3. 海洋漩渦登場，巨大海豚衝出撞向怪物群（Art.spawnDolphinStrike）
  // 4. 撞擊時，每隻活著的怪物受到「最大生命值 × 1/3（約 33.3%，CONFIG.dolphinSuper.ratio）」傷害（無視防禦，不超過剩餘血量）
  async function dolphinSuper(combo) {
    const token = battleToken;
    const rec = {
      wave: 1, mult: 1, creatures: {}, hits: monsters.map(() => ({ normal: 0, aoe: 0, pierce: 0 })),
      weakened: monsters.map(() => 0), coins: 0, coinRolled: monsters.map(() => false), orbs: 0,
    };
    const e = { name: '巨大海豚', count: 1, dmg: monsters.map(() => 0), def: 0, eva: 0, weaken: monsters.map(() => 0) };
    const golden = !!combo.golden;
    const ev = { wave: 1, groups: [], created: [], fired: [{ effect: 'dolphinSuper', with: combo.kind, golden }], cleared: 0, transformed: 0, battle: rec, superHits: [] };
    lastEvents.push(ev);

    // 1. 全盤消除
    sfx('specialFire', { effect: 'boardClear' });
    addFloat(golden ? '金海豚召喚！' : '海豚大合體！', ROWS / 2 - 1, COLS / 2 - 0.5, true, 1.6);
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++) {
        const p = board[r][c];
        if (!p) continue;
        p.activated = true; // 道具不再發動
        p.dying = true;
        ev.cleared++;
        Art.spawnClear(ox + (c + 0.5) * cell, oy + (r + 0.5) * cell, cell, colorless(p) ? 0 : p.color);
      }
    clearDelay = CLEAR_DELAY_SPECIAL;
    await sleep(CLEAR_DELAY_SPECIAL * 1000);
    if (token !== battleToken) return;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) board[r][c] = null;

    // 2～4. 漩渦 → 巨大海豚 → 撞擊扣血
    const impact = () => {
      if (token !== battleToken) return;
      monsters.forEach((m, i) => {
        if (!alive(m)) return;
        const d = Math.min(m.hp, Math.max(1, Math.round(m.maxHp * CONFIG.dolphinSuper.ratio)));
        ev.superHits.push({ monster: monsterName(m, i), maxHp: m.maxHp, hpBefore: m.hp, damage: d, hpAfter: m.hp - d });
        m.predHp = m.hp - d;
        hitMonster(i, d, 'pierce', rec, e);
      });
      sfx('orbHit', { kind: 'pierce', amount: ev.superHits.reduce((s, h) => s + h.damage, 0) });
      if (golden) ev.goldCoins = goldenReward(); // 撞擊完成後才發放；impact 只會被呼叫一次（finish 的 done 旗標）
      if (debug) logLine(`🐬 海豚大合體：${ev.superHits.map((h) => `${h.monster} −${h.damage}（最大 ${h.maxHp} × ${(CONFIG.dolphinSuper.ratio * 100).toFixed(1)}%）→ ${h.hpAfter}`).join('、')}`);
    };
    await new Promise((res) => {
      let done = false, timer = 0;
      const finish = () => { if (done) return; done = true; clearTimeout(timer); impact(); res(); };
      const rect = canvas.getBoundingClientRect(), mrect = mcanvas.getBoundingClientRect();
      let at = null;
      if (has('spawnDolphinStrike')) {
        at = Art.spawnDolphinStrike({
          x: rect.left + ox + (cell * COLS) / 2, y: rect.top + oy + (cell * ROWS) / 2, R: cell * COLS * 0.32,
          to: { x: mrect.left + mrect.width / 2, y: mrect.top + mrect.height / 2 },
          targets: monsters.map((m, i) => (alive(m) ? monsterPage(i) : null)).filter(Boolean),
          onImpact: finish, golden,
        });
      }
      // 保險：動畫被暫停（背景分頁）或美術函式不存在時，時間到就自己結算
      timer = pTimeout(finish, ((typeof at === 'number' ? at : 1.2) + CONFIG.orb.grace) * 1000);
    });
    if (token !== battleToken) return;
    await sleep(350); // 讓撞擊特效先播一下再補滿方塊
    if (token !== battleToken) return;
    applyGravity();
    await waitSettle();
  }

  // 金海豚獎勵：本關首次通關金幣（LEVELS[].firstClear，不乘重玩倍率、不看通關次數／時間／星數），不動首次通關紀錄。
  // 立即加進金幣並存檔（製作人指定：撞擊後立即入帳）。回傳發放的金額
  function goldenReward() {
    const amount = LEVELS[levelIndex].firstClear || 0;
    if (amount <= 0) return 0;
    coins += amount;
    saveGame();
    updateHud();
    coinDrop(mw / 2, mh * 0.55, Math.min(24, amount)); // 金幣飛散，飛向金幣欄（畫面上最多 24 枚，實際金額看文字）
    addFloat(`金海豚 +${amount} 金幣！`, 0.6, COLS / 2 - 0.5, true, 2.2, 'gold');
    sfx('unlock');
    for (let i = 0; i < 4; i++) setTimeout(() => sfx('coin'), 150 + i * 110);
    levelGold += amount; // 結算面板「金海豚召喚」那一行（已入帳，結算時不再加一次）
    lastGolden = { level: LEVELS[levelIndex].id, amount, coinsAfter: coins };
    if (debug) logLine(`🐬✨ 金海豚：+${amount} 金幣（本關首次通關金幣），目前 ${coins}`);
    return amount;
  }
  let lastGolden = null;

  // ======================= 戰鬥 =======================
  const alive = (m) => m.hp > 0;
  // 目前防禦 = 基礎防禦 − 水母削弱（最低 0）
  // harden：沉船守衛蟹「鐵殼硬化」暫時加的防禦；buffDef：盾牌戰士鱟加的防禦（所有鱟的加總，原始防禦 def 不動）
  const curDef = (m) => Math.max(0, m.def + (m.harden || 0) + (m.buffDef || 0) - m.weaken);
  const minionOf = (m) => CONFIG.minions[m.type] || null;
  const healerOf = (m) => (minionOf(m) || {}).heal || null; // 治療型（護士清潔蝦）：不攻擊
  const guardOf = (m) => (minionOf(m) || {}).guard || null; // 盾牌戰士鱟
  const jellifyOf = (m) => (minionOf(m) || {}).jellify || null; // 水母化（海蛞蝓）：不攻擊
  const lureOf = (m) => !!(minionOf(m) || {}).lure;              // 藍色水母：吸引海星的範圍攻擊
  const pierceOf = (m) => !!(minionOf(m) || {}).pierce;          // 綠色水母：攻擊無視玩家防禦
  const hitsOf = (m) => (minionOf(m) || {}).hits || 1;           // 橘色水母：每次輪到攻擊幾次
  // 承受海星範圍攻擊的藍色水母：活著的藍色水母中「目前 HP」最高的一隻（同 HP 取最前面）；沒有就回傳 -1
  function lureTarget() {
    let best = -1;
    monsters.forEach((m, k) => { if (alive(m) && lureOf(m) && (best < 0 || m.hp > monsters[best].hp)) best = k; });
    return best;
  }
  // 一次攻擊（一隻生物的一段）對怪物造成的傷害：紫鑽海膽固定 fixedDamage；其他照原公式（pierce 無視防禦）
  // 保底傷害（製作人 2026-12-07 指定，避免玩家太挫折）：怪物防禦 ≥ 攻擊力時至少扣 1（原本是 0）。
  //   所有攻擊型生物都適用（小丑魚、海星每一段、火箭能力）；每隻生物、每一段各算一次。紫鑽海膽本來就固定 1。
  const perHit = (m, raw, pierce) => {
    const mi = minionOf(m);
    if (mi && mi.fixedDamage != null) return mi.fixedDamage;
    return Math.round(pierce ? raw : Math.max(1, raw - curDef(m)));
  };
  const monsterName = (m, i) => {
    const base = (Art.MONSTERS && Art.MONSTERS[m.type] && Art.MONSTERS[m.type].name) || MONSTER_NAME[m.type] || m.type;
    return monsters.filter((x) => x.type === m.type).length > 1 ? `${base} #${i + 1}` : base;
  };
  const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const has = (name) => typeof Art[name] === 'function';

  // 怪物在怪物區的位置（死掉的也佔位，其他怪物不會移動）
  function monsterLayout(i) {
    const n = monsters.length + (rescueOf() ? 1 : 0); // 救援戰：最右邊留一格給籠子（籠子不是怪物，不能被選為目標）
    const sz = Math.min(mw / (n + 0.6), mh) * 0.62;
    const L = { cx: (mw * (i + 1)) / (n + 1), cy: mh * 0.52, sz };
    const m = monsters[i];
    if (m && Art.monsterHudOffset) fitMonsterUi(L, m.type);
    return L;
  }
  // 頭上 UI 的定位（所有怪物共用）：
  //   1. 血條高度依怪物圖「實際的上緣」自動計算（Art.monsterHudOffset），大型怪物的圖不會頂到 UI。
  //   2. UI 的圖示列如果會超出怪物區上緣，就把這隻怪物往下移；往下移的空間不夠（圖或名牌會超出下緣）時，
  //      才把怪物圖等比例縮小到剛好放得下。UI 本身維持原本大小（hudSize），不跟著縮放。
  //   3. 頭目名牌不超出怪物區下緣。
  // 結果寫回 L：cy（可能下移）、sz（怪物圖大小，可能縮小）、hudSize、hudY、nameY。
  const UI_MARGIN = 1; // 和怪物區邊緣至少留 1 像素
  const fitCache = new Map();
  function fitMonsterUi(L, type) {
    const key = `${type}|${mw}|${mh}|${L.sz}`;
    let f = fitCache.get(key);
    if (!f) {
      const info = Art.MONSTERS[type] || {}, b = Art.monsterBounds(type);
      const offPx = (s) => s * Art.monsterHudOffset(type);       // 血條上緣在中心上方幾像素（圖大小 s）
      const above = Art.hudRowAbove(L.sz) + UI_MARGIN;            // 圖示列高出血條的像素（UI 大小固定）
      const plateH = info.boss && Art.nameplateHeight ? Art.nameplateHeight(L.sz) : 0;
      const below = b.bottom + 0.03;                              // 圖的下緣（含上下漂浮）
      const nameK = info.nameY || 0.62;                           // 頭目名牌中心在圖中心下方 nameK × 怪物大小
      // 圖中心以下要留的像素：圖的下緣；頭目還要留名牌（名牌維持原本和身體的相對位置，不往上擠去蓋住身體）
      const bottomPx = (s) => Math.max(s * below, plateH ? s * nameK + plateH / 2 : 0);
      let s = L.sz, cy = L.cy;
      // UI 會超出上緣時才調整（原本放得下的怪物完全不動）：
      //   先往下移，最多移到圖（頭目含名牌）的下緣碰到怪物區下緣；還是不夠，才把圖等比例縮小到剛好放得下
      if (cy < above + offPx(s)) {
        const floor = Math.max(cy, mh - UI_MARGIN - bottomPx(s));
        if (above + offPx(s) > floor) {
          const R = mh - UI_MARGIN - above, k = Art.monsterHudOffset(type);
          s = Math.min(R / (k + below), plateH ? (R - plateH / 2) / (k + nameK) : Infinity);
        }
        cy = above + offPx(s);
      }
      let nameY = null;
      if (plateH) nameY = Math.min(cy + s * nameK, mh - UI_MARGIN - plateH / 2);
      f = { cy, s, hudY: cy - offPx(s), nameY };
      fitCache.set(key, f);
    }
    L.cy = f.cy; L.hudSize = L.sz; L.sz = f.s; L.hudY = f.hudY; L.nameY = f.nameY;
  }
  // 頁面座標（給飛行光點用）
  function pageOf(el) {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  // 兄弟衝刺路徑（第四十七節）：被經過的方塊先記下來（以方塊本身記錄，不是格子位置；掉落後照樣找得到），抵達後統一清除
  let pathPieces = new Set(), pathPass = false;
  function boardPage() {
    const rect = canvas.getBoundingClientRect();
    return { x: rect.left + ox, y: rect.top + oy, cell, rows: ROWS, cols: COLS };
  }
  function markPath(r, c) {
    const p = inBounds(r, c) && board[r][c];
    if (!p || p.dying || pathPieces.has(p)) return; // 已經要被消除、或已經記過：不重複
    if (p.kind === 'dolphin' || ITEM_KINDS.includes(p.kind)) return; // 道具（橫／直消除、炸彈、雷射、彩虹寶石、海豚）：兄弟路徑不清除、不引爆（留在盤面、不閃白光；製作人 2026-12-08 指定）
    p.pathMark = 1;
    pathPieces.add(p);
    pathLog.push([r, c]);
  }
  let pathLog = []; // 這一步兄弟衝刺記下的格子（測試／除錯用）
  function cellPage(r, c) {
    const rect = canvas.getBoundingClientRect();
    return { x: rect.left + ox + (c + 0.5) * cell, y: rect.top + oy + (r + 0.5) * cell };
  }
  function monsterPage(i) {
    const rect = mcanvas.getBoundingClientRect(), L = monsterLayout(i);
    return { x: rect.left + L.cx, y: rect.top + L.cy };
  }
  // 怪物區的數字與金幣（美術函式不存在時用簡單文字代替）
  let fallbackFx = [];
  function damageNumber(x, y, amount, kind, crit = false) {
    if (has('spawnDamageNumber')) return Art.spawnDamageNumber(x, y, amount, kind, crit ? { crit: true } : undefined);
    const text = (crit ? '爆擊 ' : '') + (kind === 'miss' ? 'MISS' : kind === 'heal' ? `+${amount}` : kind === 'weaken' ? `防禦 −${amount}` : `-${amount}`);
    const color = { normal: '#fff', aoe: '#ffd23d', pierce: '#ff7a59', miss: '#9ff6ff', heal: '#7dffa8', playerHit: '#ff4d4d', weaken: '#59b6ff' }[kind] || '#fff';
    fallbackFx.push({ text, x, y, t: 0, color });
  }
  // ---------- 隨機金幣池（CONFIG.coinPool，DESIGN.md 第三十九節）----------
  // 開場就決定這一場的總額與掉落點；總額和時間、步數無關。levelCoins 是本場受傷掉落的合計（第一百一十七節起每枚飛到金幣欄就入帳，不再等通關）。
  let coinPlan = null;
  function planCoinPool() {
    const lv = LEVELS[levelIndex], cp = CONFIG.coinPool;
    const base = lv.firstClear * cp.pct * rewardCoef(lv.id);
    const normal = cp.normal[0] + Math.random() * (cp.normal[1] - cp.normal[0]);
    const lucky = Math.random() < cp.luckyChance;
    const total = Math.max(1, Math.round(base * (lucky ? cp.luckyMult : normal)));
    const spread = lucky ? Math.max(1, Math.min(total, Math.round(base * normal))) : total; // 幸運時戰鬥中看起來和平常一樣，多的留到最後
    let pts = [];
    monsters.forEach((m, i) => {
      for (const at of cp.marks) if (Math.random() < cp.chance) pts.push({ i, at, w: 0.5 + Math.random() });
      pts.push({ i, at: 0, w: 0.5 + Math.random(), kill: true }); // 擊倒時一定掉
    });
    if (spread < pts.length) { // 金幣比掉落點少：優先保留擊倒點
      pts.sort((a, b) => (!!b.kill - !!a.kill) || (b.w - a.w)); // 2026-12-09 修正：一般掉落點沒有 kill 欄位，原本相減得到 NaN、排序失效，擊倒點可能被刪掉（重玩金幣池變小時金幣袋會不見）
      pts = pts.slice(0, spread);
    }
    const sumW = pts.reduce((s, p) => s + p.w, 0);
    let left = spread - pts.length;
    pts.forEach((p) => { p.n = 1 + Math.floor((left * p.w) / sumW); });
    let rest = spread - pts.reduce((s, p) => s + p.n, 0);
    while (rest-- > 0) pts[Math.floor(Math.random() * pts.length)].n++;
    coinPlan = { total, lucky, bag: total - spread, pts };
  }
  function dropPoolCoins(i, L, rec) {
    if (!coinPlan) return;
    const m = monsters[i], ratio = Math.max(0, m.hp) / m.maxHp;
    for (const p of coinPlan.pts) {
      if (p.done || p.i !== i || (p.at > 0 ? ratio > p.at : m.hp > 0)) continue;
      p.done = true;
      if (p.kill) { m.bagN = (m.bagN || 0) + p.n; rec.coins += p.n; continue; } // 第一百零八節：擊倒掉落改成金幣袋（爆炸時掉出、收集到金幣欄才入帳）
      levelCoins += p.n; rec.coins += p.n; // levelCoins：本場怪物受傷掉落的合計（結算顯示用；第一百一十七節起每枚飛到金幣欄就入帳）
      poolCoinDrop(L.cx + (Math.random() - 0.5) * L.sz * 0.4, L.cy, p.n);
      sfx('coin');
    }
    if (coinPlan.bag > 0 && !coinPlan.bagDone && monsters.every((x) => x.hp <= 0)) { // 幸運金幣袋：最後一隻倒下才揭曉
      coinPlan.bagDone = true;
      m.luckyN = coinPlan.bag; rec.coins += coinPlan.bag; // 第一百零八節：幸運金幣袋是另一袋，跟最後一隻的擊倒金幣袋一起掉出（提示文字改在掉出時）
    }
  }

  // ---------- 受傷掉落金幣：飛到金幣欄就入帳（DESIGN.md 第一百一十七節）----------
  // 每枚金幣 = 1 金幣，光點抵達金幣欄時入帳 1。還在飛的（換關、輸贏、回選單）由 flushBags → flushPoolCoins 一次入帳；
  // 每筆掉落記錄剩下幾枚未入帳（left），抵達和清算都從 left 扣，同一枚不會入帳兩次。
  let poolDrops = [], poolSaveT = 0;
  function creditPool(d, n) {
    n = Math.min(n, d.left);
    if (n <= 0) return;
    d.left -= n; coins += n;
    updateHud();
    clearTimeout(poolSaveT); poolSaveT = setTimeout(saveGame, 300); // 一串金幣連續抵達：合併成一次存檔
    if (!d.left) poolDrops = poolDrops.filter((x) => x !== d);
  }
  function flushPoolCoins() {
    const list = poolDrops; poolDrops = [];
    let any = false;
    for (const d of list) if (d.left > 0) { coins += d.left; d.left = 0; any = true; }
    if (any) { clearTimeout(poolSaveT); saveGame(); updateHud(); }
  }
  function poolCoinDrop(x, y, n) {
    const d = { left: n };
    poolDrops.push(d);
    if (has('spawnCoinDrop')) Art.spawnCoinDrop(x, y, n, () => creditPool(d, 1));
    else { fallbackFx.push({ text: `+${n} 金幣`, x, y: y + 20, t: 0, color: '#ffd23d' }); creditPool(d, n); }
  }

  function coinDrop(x, y, count) {
    if (has('spawnCoinDrop')) return Art.spawnCoinDrop(x, y, count);
    fallbackFx.push({ text: `+${count} 金幣`, x, y: y + 20, t: 0, color: '#ffd23d' });
  }

  // ---------- 怪物死亡掉落金幣袋（DESIGN.md 第一百零八節）----------
  // 金額：隨機金幣池裡這隻怪物的「擊倒掉落」（第三十九節，數值不變）；最後一隻另有幸運金幣袋時多掉一袋（幸運袋）。
  // 流程：死亡爆炸那一刻（spawnDeathFall 的 onBoom）在怪物位置出現 → 往下掉到戰鬥區下方沙地、輕彈 → 在地上等待（呼吸金光）
  //   → 第一百零九節起：這一步的攻擊與怪物回合結束後進入「戰利品收集階段」（lootPhase）：棋盤鎖定、維持變暗，袋子閃爍可點；
  //   點一下飛向金幣欄；BAG.autoSec 秒沒點就全部自動收；全部入帳才恢復三消。過關前同樣收完才結算。
  // 入帳：飛到金幣欄那一刻直接加進錢包並存檔（製作人指定：抵達就進錢包，失敗也保留）。每袋只入帳一次（credited）。
  // 失敗、重新開始、換關、回主選單：還沒入帳的袋子立即入帳並移除，不會留到下一場。
  const BAG = { size: 0.55, min: 34, max: 58, drop: 0.62, drift: 0.5, ground: 0.95, bounce: [0.2, 0.07], bounceT: [0.2, 0.12],
    fly: 0.55, gap: 0.15, flyScale: 0.35,
    autoSec: 5, // 第一百零九節：收集階段多久沒點就自動收集全部（秒）【暫定，初始測試值；只在 lootPhase() 用到】
    tier: { minion: { k: 1, max: 58 }, elite: { k: 1.08, max: 62 }, boss: { k: 1.15, max: 68 } } }; // 【暫定】大小（怪物的 0.55 倍）、掉落 0.62 秒、飛行 0.55 秒、自動收集每袋錯開 0.15 秒；階級只影響外觀
  // 第一百零九節：金幣袋階級＝怪物階級（沿用圖鑑的分類：art.js 標 boss 的是頭目，CONFIG.minions 定位含「菁英」的是菁英，其餘小兵）。只換外觀，不影響金額
  function bagTier(m) {
    if (Art.MONSTERS && Art.MONSTERS[m.type] && Art.MONSTERS[m.type].boss) return 'boss';
    return /菁英/.test((CONFIG.minions[m.type] || {}).role || '') ? 'elite' : 'minion';
  }
  // 三種造型（輪廓與裝飾都不同）：小兵＝綁紅繩的布袋；菁英＝藍緞帶蝴蝶結＋金邊下擺＋盾牌徽章；頭目＝袋口冒出金幣、頂著王冠、金腰帶＋寶石＋鉚釘
  const BAG_SVG = (tier, lucky) => {
    const g = `bagG-${tier}-${lucky ? 1 : 0}`;
    const cloth = { minion: ['#f2c27a', '#c98a3c', '#7d4f1e'], elite: ['#8fc4ff', '#3f78d0', '#1c3a7a'], boss: ['#d99bff', '#8a3fd0', '#3e1270'] }[tier];
    const c = lucky ? ['#fff3a8', '#f7b733', '#b86e00'] : cloth;
    const grad = `<defs><radialGradient id="${g}" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="${c[0]}"/><stop offset="0.6" stop-color="${c[1]}"/><stop offset="1" stop-color="${c[2]}"/></radialGradient></defs>`;
    const shine = '<path d="M17 34 Q15 40 17 45" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="3" stroke-linecap="round"/>';
    if (tier === 'elite') return `<svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">${grad}
    <path d="M23 20 Q32 24 41 20 L44 11 Q38 14 35 8 Q32 12 29 8 Q26 14 20 11 Z" fill="url(#${g})" stroke="#13254a" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M23 21 Q6 33 8 47 Q10 60 32 60 Q54 60 56 47 Q58 33 41 21 Z" fill="url(#${g})" stroke="#13254a" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M9.5 50 Q32 58 54.5 50" fill="none" stroke="#ffd23d" stroke-width="4"/><path d="M10 50 Q32 58 54 50" fill="none" stroke="#8a5a00" stroke-width="1" stroke-dasharray="2 3"/>
    <path d="M30 22 Q17 13 16 21 Q16 29 30 24 Z" fill="#ffd23d" stroke="#7a4a00" stroke-width="1.8" stroke-linejoin="round"/><path d="M34 22 Q47 13 48 21 Q48 29 34 24 Z" fill="#ffd23d" stroke="#7a4a00" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M30 24 L26 33 L29.5 31.5 L31 35 L32 25 Z" fill="#ffd23d" stroke="#7a4a00" stroke-width="1.4" stroke-linejoin="round"/><path d="M34 24 L38 33 L34.5 31.5 L33 35 L32 25 Z" fill="#ffd23d" stroke="#7a4a00" stroke-width="1.4" stroke-linejoin="round"/>
    <circle cx="32" cy="22.8" r="3.4" fill="#ffe27a" stroke="#7a4a00" stroke-width="1.6"/>
    <path d="M32 34 L42 37 Q42 47 32 52 Q22 47 22 37 Z" fill="#eef3f8" stroke="#3c4a62" stroke-width="2" stroke-linejoin="round"/>
    <path d="M32 37.5 L33.9 41.6 L38.3 42 L35 44.9 L36 49.2 L32 47 L28 49.2 L29 44.9 L25.7 42 L30.1 41.6 Z" fill="#ffc928" stroke="#8a5a00" stroke-width="1" stroke-linejoin="round"/>${shine}</svg>`;
    if (tier === 'boss') return `<svg viewBox="0 -8 64 72" width="100%" height="100%" aria-hidden="true">${grad}
    <circle cx="24" cy="15" r="5.5" fill="#ffd23d" stroke="#8a5a00" stroke-width="1.6"/><circle cx="41" cy="15.5" r="5.5" fill="#ffd23d" stroke="#8a5a00" stroke-width="1.6"/>
    <path d="M22 11 L23.5 -2 L28 4 L32 -6 L36 4 L40.5 -2 L42 11 Z" fill="#ffd23d" stroke="#7a4a00" stroke-width="2" stroke-linejoin="round"/>
    <circle cx="32" cy="-3.5" r="2" fill="#ff4a6a"/><circle cx="23.7" cy="0" r="1.6" fill="#5ad1ff"/><circle cx="40.3" cy="0" r="1.6" fill="#5ad1ff"/><path d="M22.5 9 L41.5 9" stroke="#b07a00" stroke-width="2"/>
    <path d="M21 21 Q32 27 43 21 L47 13 Q32 18 17 13 Z" fill="url(#${g})" stroke="#2a0a4a" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M22 22 Q2 34 5 49 Q8 63 32 63 Q56 63 59 49 Q62 34 42 22 Z" fill="url(#${g})" stroke="#2a0a4a" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M7 40 Q32 49 57 40" fill="none" stroke="#ffd23d" stroke-width="5"/><path d="M7.5 40 Q32 49 56.5 40" fill="none" stroke="#8a5a00" stroke-width="1"/>
    <circle cx="15" cy="43.2" r="2.3" fill="#fff3b0" stroke="#8a5a00" stroke-width="1"/><circle cx="49" cy="43.2" r="2.3" fill="#fff3b0" stroke="#8a5a00" stroke-width="1"/>
    <path d="M32 38 L40 47 L32 58 L24 47 Z" fill="#ff4a6a" stroke="#7a0a20" stroke-width="2" stroke-linejoin="round"/><path d="M32 41 L36 47 L32 47 Z" fill="rgba(255,255,255,.7)"/>
    <path d="M55 22 l1.2 3 3 1.2 -3 1.2 -1.2 3 -1.2 -3 -3 -1.2 3 -1.2 Z M9 28 l1 2.4 2.4 1 -2.4 1 -1 2.4 -1 -2.4 -2.4 -1 2.4 -1 Z" fill="#fff"/>${shine}</svg>`;
    return `<svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">${grad}
    <path d="M22 20 Q32 25 42 20 L46 12 Q40 15 36 9 Q32 13 28 9 Q24 15 18 12 Z" fill="url(#${g})" stroke="#4a2a08" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M23 21 Q8 34 10 48 Q12 60 32 60 Q52 60 54 48 Q56 34 41 21 Z" fill="url(#${g})" stroke="#4a2a08" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M21 21 Q32 26 43 21" fill="none" stroke="#d2302b" stroke-width="4" stroke-linecap="round"/>
    <circle cx="32" cy="43" r="10" fill="#ffd23d" stroke="#8a5a00" stroke-width="2"/><circle cx="32" cy="43" r="5.5" fill="none" stroke="#fff6b0" stroke-width="1.6"/>${shine}</svg>`;
  };
  let bags = [], bagsOpen = false, bagRaf = 0, bagLast = 0, bagLog = [], levelBag = 0, levelLucky = false, lootIdle = 0, lootLog = [];
  const kickBags = () => { if (!bagRaf) bagRaf = requestAnimationFrame(bagTick); };
  function canvasBox() { const r = mcanvas.getBoundingClientRect(); return { l: r.left + scrollX, t: r.top + scrollY, w: r.width, h: r.height, sx: r.width / mw }; }
  // 怪物爆炸那一刻：在怪物位置生成這隻的金幣袋（每隻只生成一次）
  function spawnBags(m, i, token) {
    if (m.bagSpawned || token !== battleToken) return;
    m.bagSpawned = true;
    const list = [];
    if (m.bagN > 0) list.push({ n: m.bagN, lucky: false });
    if (m.luckyN > 0) list.push({ n: m.luckyN, lucky: true });
    if (!list.length) return;
    const B = canvasBox(), L = monsterLayout(i), tier = bagTier(m), T = BAG.tier[tier];
    const size = Math.max(BAG.min, Math.min(T.max, L.sz * B.sx * BAG.size * T.k));
    list.forEach((it, k) => {
      const el = document.createElement('div');
      el.className = 'coin-bag ' + tier + (it.lucky ? ' lucky' : '');
      el.innerHTML = BAG_SVG(tier, it.lucky) + `<span class="coin-bag-n">+${it.n}</span>`;
      el.style.width = el.style.height = size + 'px';
      document.body.appendChild(el);
      const x0 = L.cx * B.sx + (list.length > 1 ? (k ? 0.45 : -0.45) * size : 0), y0 = L.cy * B.sx;
      const clampX = (x) => Math.max(size / 2 + 4, Math.min(B.w - size / 2 - 4, x));
      let xg = clampX(x0 + (Math.random() - 0.5) * size * BAG.drift * 2);
      for (let tries = 0; tries < 8; tries++) { // 和地上其他袋子錯開，不疊在一起
        const hit = bags.find((o) => o.state !== 'flying' && Math.abs(o.xg - xg) < size * 0.9);
        if (!hit) break;
        const dir = xg >= hit.xg ? 1 : -1;
        let nx = clampX(hit.xg + dir * size * 0.95);
        if (Math.abs(nx - hit.xg) < size * 0.9) nx = clampX(hit.xg - dir * size * 0.95); // 貼邊推不過去：換另一邊
        xg = nx;
      }
      const b = { id: bagLog.length + 1, n: it.n, lucky: it.lucky, size, el, token, state: 'drop', t: 0, x: x0, y: y0, x0, y0, xg,
        rot0: (Math.random() < 0.5 ? -1 : 1) * (18 + Math.random() * 14), credited: false };
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault(); e.stopPropagation();
        if (b.state === 'ready' && !paused && !dialogOpen && !over) { lootIdle = 0; collectBag(b, 0, 'tap'); } // 點一下：重新計算 5 秒
      });
      bags.push(b);
      bagLog.push({ id: b.id, n: b.n, lucky: b.lucky, tier, mon: i, spawnAt: Math.round(performance.now()) });
    });
    if (m.luckyN > 0) { addFloat('幸運金幣袋！', 0.4, COLS / 2 - 0.5, true, 1.6); sfx('unlock'); }
    sfx('coin');
    kickBags();
  }
  // 開始收集：立刻標記成 flying（之後不能再觸發），延遲 delay 秒後起飛；抵達金幣欄才入帳
  function collectBag(b, delay, how) {
    if (b.state === 'flying' || b.credited) return;
    b.state = 'flying'; b.fd = delay; b.ft = 0; b.flyFrom = null;
    b.el.classList.remove('ready');
    const lg = bagLog.find((x) => x.id === b.id);
    if (lg) { lg.how = how; lg.collectAt = Math.round(performance.now()); }
    if (!(delay > 0)) pickBag(b); // 第一百一十節：點擊（或不用排隊的自動收集）→ 狀態已切成收集中，立刻播撿拾音效
    kickBags();
  }
  // 第一百一十節：撿拾音效。金幣袋真正開始飛向金幣欄的那一刻播一次（picked 擋重複）；抵達金幣欄時不再播
  //   手動點擊：collectBag 當下；自動收集（一袋袋錯開）：輪到這一袋起飛時。
  function pickBag(b) {
    if (b.picked) return;
    b.picked = true;
    sfx('coin');
    const lg = bagLog.find((x) => x.id === b.id);
    if (lg) lg.sfxAt = Math.round(performance.now());
  }
  // 自動收集所有還沒收的袋子（下一個攻擊環節開始、過關前），一袋袋錯開；回傳全部抵達大約要幾秒
  function collectAllBags(how) {
    let k = 0, last = 0;
    for (const b of bags) {
      if (b.state === 'flying' || b.credited) { last = Math.max(last, (b.fd || 0) + BAG.fly - (b.ft || 0)); continue; }
      const wait = b.state === 'drop' ? Math.max(0, BAG.drop + BAG.bounceT[0] + BAG.bounceT[1] - b.t) : 0; // 還在掉：先落地
      const d = Math.max(wait, BAG.gap * k++);
      collectBag(b, d, how);
      last = Math.max(last, d + BAG.fly);
    }
    return last;
  }
  function creditBag(b) {
    if (b.credited) return;
    b.credited = true;
    coins += b.n; levelBag += b.n;
    if (b.lucky) levelLucky = true;
    saveGame();
    updateHud();
    const lg = bagLog.find((x) => x.id === b.id);
    if (lg) { lg.creditAt = Math.round(performance.now()); lg.coinsAfter = coins; }
    if (debug) logLine(`💰 金幣袋 +${b.n}${b.lucky ? '（幸運）' : ''}，目前 ${coins}`);
  }
  // 失敗、重開、換關、回主選單：沒入帳的立即入帳，全部移除（不留到下一場，也不會重複入帳）
  function flushBags() {
    flushPoolCoins(); // 第一百一十七節：還在飛的受傷掉落金幣一起入帳
    for (const b of bags) { creditBag(b); b.el.remove(); }
    bags = [];
    bagsOpen = false;
  }
  // 這一步結束、玩家可以再消除：地上的袋子開放點擊
  function openBags() {
    bagsOpen = true;
    for (const b of bags) if (b.state === 'ground') { b.state = 'ready'; b.el.classList.add('ready'); }
  }
  // ---------- 戰利品收集階段（第一百零九節）----------
  // 還有沒入帳的金幣袋，或已倒下、還沒爆炸掉出袋子的怪物
  const bagWaiting = (m) => !alive(m) && !m.bagSpawned && (m.bagN > 0 || m.luckyN > 0);
  const lootPending = () => bags.some((b) => !b.credited) || monsters.some(bagWaiting);
  // 這一步的攻擊與怪物回合都結束後才進入：面板鎖定並維持變暗 → 袋子落地後閃爍、開放點擊
  //   → 玩家點擊收集；BAG.autoSec 秒沒點（暫停、說明框開著時不計時）→ 剩下的全部自動收集 → 全部入帳後面板恢復亮度、解除鎖定。
  //   沒有袋子：直接結束，不鎖定。保險：袋子遲遲沒出現或動畫停住（背景分頁）也不會卡住流程。
  async function lootPhase(token, keepLocked = false) {
    if (!lootPending()) return;
    const log = { start: Math.round(performance.now()) };
    lootLog.push(log);
    lockBoard();
    await waitUntil(token, () => !monsters.some(bagWaiting) && !bags.some((b) => b.state === 'drop'), deathTotal() + 2); // 等還沒爆炸的怪物掉出袋子、袋子落地
    if (token !== battleToken) return;
    openBags();
    log.open = Math.round(performance.now());
    lootIdle = 0;
    let auto = false, last = performance.now();
    while (token === battleToken && bags.some((b) => !b.credited)) {
      await sleep(50);
      const now = performance.now();
      if (!paused && !dialogOpen) lootIdle += (now - last) / 1000;
      last = now;
      if (!auto && lootIdle >= BAG.autoSec) { auto = true; log.auto = Math.round(now); collectAllBags('auto'); }
      if (lootIdle >= BAG.autoSec + 4) { for (const b of [...bags]) { creditBag(b); b.el.remove(); } bags = []; log.forced = true; } // 保險：動畫停住也照樣入帳、結束
    }
    if (token !== battleToken) return;
    bagsOpen = false;
    log.end = Math.round(performance.now());
    if (keepLocked) return; // 過關：直接進結算，不恢復棋盤
    boardDimTarget = 0;
    await sleep(animDur('fadeOut') * 1000);
    if (token !== battleToken) return;
    unlockBoard();
    log.unlock = Math.round(performance.now());
  }
  function bagTick(ts) {
    bagRaf = 0;
    const now = performance.now(), dt = bagLast ? Math.min(0.25, (now - bagLast) / 1000) : 0; // 依實際經過時間（掉幀時不變慢）
    bagLast = now;
    if (!bags.length) { bagLast = 0; return; }
    const B = canvasBox(), coinsEl = $('coins'), cr = coinsEl.getBoundingClientRect();
    const tx = cr.left + scrollX + cr.width * 0.25, ty = cr.top + scrollY + cr.height / 2;
    for (let i = bags.length - 1; i >= 0; i--) {
      const b = bags[i], s = b.size, yg = B.h * BAG.ground - s / 2;
      if (!paused) b.t += dt;
      let px, py, sc = 1, rot = 0, op = 1;
      if (b.state === 'flying' && b.fd <= 0) {
        if (!b.flyFrom) { b.flyFrom = [B.l + b.x, B.t + b.y]; pickBag(b); } // 從目前位置（頁面座標）起飛；自動收集排隊的袋子在這時播撿拾音效
        if (!paused) b.ft += dt;
        const [fx, fy] = b.flyFrom;
        const k = Math.min(1, b.ft / BAG.fly), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        const cx = (fx + tx) / 2, cy = Math.min(fy, ty) - 60; // 往上拱的平順弧線
        const u = 1 - e;
        px = u * u * fx + 2 * u * e * cx + e * e * tx;
        py = u * u * fy + 2 * u * e * cy + e * e * ty;
        sc = 1 - (1 - BAG.flyScale) * e; rot = Math.sin(k * Math.PI) * 20; op = k > 0.9 ? 1 - (k - 0.9) / 0.1 : 1;
        if (k >= 1) {
          creditBag(b); // 抵達：只入帳＋金幣欄回饋，不重播撿拾音效（第一百一十節）
          const box = coinsEl.closest('.stat');
          if (box) { // 金幣欄彈一下（沿用光點的 orb-pop-coin）＋數字放大
            box.classList.remove('orb-pop', 'orb-pop-coin', 'bag-pop'); void box.offsetWidth;
            box.classList.add('orb-pop', 'orb-pop-coin', 'bag-pop');
            clearTimeout(box._bagT); box._bagT = setTimeout(() => box.classList.remove('orb-pop', 'orb-pop-coin', 'bag-pop'), 500);
          }
          b.el.remove(); bags.splice(i, 1);
          continue;
        }
      } else {
        if (b.state === 'flying' && !paused) b.fd -= dt; // 排隊等起飛：先照常掉落／停在地上
        // 掉落：只往下（不往上噴），重力式加速、輕微旋轉 → 落地兩次小彈跳 → 停在沙地
        const td = BAG.drop, [b1, b2] = BAG.bounceT;
        if (b.t < td) {
          const k = b.t / td;
          b.x = b.x0 + (b.xg - b.x0) * k; b.y = b.y0 + (yg - b.y0) * k * k;
          rot = b.rot0 * Math.sin(k * Math.PI * 1.5) * (1 - k * 0.6);
        } else if (b.t < td + b1 + b2) {
          const t2 = b.t - td, first = t2 < b1, d = first ? t2 / b1 : (t2 - b1) / b2;
          b.x = b.xg; b.y = yg - s * BAG.bounce[first ? 0 : 1] * 4 * d * (1 - d);
          if (first && d < 0.25) sc = 1 - 0.12 * (1 - d / 0.25); // 落地瞬間壓扁一點
        } else {
          b.x = b.xg; b.y = yg;
          if (b.state === 'drop') { b.state = bagsOpen ? 'ready' : 'ground'; b.el.classList.add('landed'); if (bagsOpen) b.el.classList.add('ready'); }
        }
        if (b.t < 0.16) sc = 0.5 + 0.6 * (b.t / 0.16); else if (b.t < 0.26) sc = 1.1 - (b.t - 0.16); // 出現時彈出一下
        px = B.l + b.x; py = B.t + b.y;
      }
      b.el.style.transform = `translate(${(px - s / 2).toFixed(1)}px, ${(py - s / 2).toFixed(1)}px) rotate(${rot.toFixed(1)}deg) scale(${sc.toFixed(3)})`;
      b.el.style.opacity = op;
    }
    if (bags.length) kickBags(); else bagLast = 0;
  }

  // ======================= 光點：抵達目標時才套用效果 =======================
  // 每顆光點抵達（Art 呼叫 onArrive）或保險時間到時，才扣血／加防禦／加迴避／削弱。
  // 這一步所有光點都結算完，才判定怪物死亡、過關與怪物攻擊（見 trySwap）。
  let pendingOrbs = [];
  let orbRide = null; // 設定時，launchOrb 改由兄弟特效（spawnBrotherCameo）帶到目標：{ cbs: 抵達時要呼叫的 finish, eta: 預計抵達秒數 }
  // target：這顆光點鎖定的怪物編號（攻擊、削弱用；沒有就不填）。用來判斷「鎖定某隻怪物的光點是否都結算完」。
  function launchOrb(from, to, color, kind, apply, idx, target = -1) {
    const token = battleToken;
    let done = false, timer = 0, resolveP;
    const locked = target >= 0 ? monsters[target] : null;
    if (locked) locked.incoming = (locked.incoming || 0) + 1;
    const promise = new Promise((res) => (resolveP = res)).then(() => {
      // 這顆光點（含海星的 5 段）結算完：鎖定的怪物少一顆待抵達光點；HP 歸零且已沒有光點飛向牠的怪物立刻開始死亡動畫
      if (locked) locked.incoming--;
      if (token === battleToken) earlyDeaths(token);
    });
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      // 重新開始或離開關卡後才抵達的舊光點：不套用
      if (token !== battleToken) return resolveP();
      Promise.resolve(apply()).then(resolveP, resolveP);
    };
    let expected = null;
    if (orbRide) {
      // 兄弟能力：不另外發光點，數值跟著兄弟一起飛，兄弟衝到目標時才套用
      orbRide.cbs.push(finish);
      expected = orbRide.eta;
    } else if (has('spawnOrb')) {
      const ret = Art.spawnOrb(from.x, from.y, to.x, to.y, color, kind, finish);
      if (typeof ret === 'number') expected = ret;
    }
    if (expected == null) {
      // 美術沒有回傳飛行時間（不支援 onArrive）：自己計時，一顆顆錯開
      timer = pTimeout(finish, ((CONFIG.orb.flyTime + idx * CONFIG.orb.stagger) * 1000) / timeScale);
    } else {
      // 保險：預計時間 + 0.5 秒還沒抵達就自己套用（例如瀏覽器在背景暫停動畫）
      timer = pTimeout(finish, (expected + CONFIG.orb.grace) * 1000);
    }
    pendingOrbs.push(promise);
    return promise;
  }
  // 等這一步所有光點（含連鎖中新發出的）都結算完
  async function settleOrbs() {
    while (pendingOrbs.length) {
      const list = pendingOrbs;
      pendingOrbs = [];
      await Promise.all(list);
    }
  }
  // 光點要飛向的怪物：依「預估剩餘血量」挑最前面還沒被打死的那隻
  function predictTarget() {
    const i = monsters.findIndex((m) => alive(m) && m.predHp > 0);
    return i >= 0 ? i : monsters.findIndex(alive);
  }
  // 單體攻擊（小丑魚、螃蟹）的目標：玩家點選的怪物優先；沒有選、已死亡，
  // 或預估會被飛行中的光點打死時，沿用原本的 predictTarget()
  function attackTarget() {
    if (targetIndex != null) {
      const m = monsters[targetIndex];
      if (m && alive(m) && m.predHp > 0) return targetIndex;
    }
    return predictTarget();
  }

  // ---------- 點擊怪物：設定單體攻擊目標 ----------
  let targetIndex = null; // null = 沒有指定目標
  function monsterAt(e) {
    const rect = mcanvas.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    let best = -1, bestD = Infinity;
    monsters.forEach((m, i) => {
      if (!alive(m)) return;
      const L = monsterLayout(i);
      const d = Math.hypot(x - L.cx, (y - L.cy) * 0.8);
      if (d < L.sz * 0.75 && d < bestD) { best = i; bestD = d; }
    });
    return best;
  }
  function setTarget(i) {
    targetIndex = i;
  }
  mcanvas.addEventListener('click', (e) => {
    if (peek.eatClick) { peek.eatClick = false; return; } // 長按查看名稱後放開：不當成短按（不指定目標）
    if (over) return;
    const i = monsterAt(e);
    if (i < 0) return;
    setTarget(targetIndex === i ? null : i); // 再點一次同一隻 = 取消指定
    sfx('click');
  });
  mcanvas.addEventListener('pointermove', (e) => {
    mcanvas.style.cursor = !over && monsterAt(e) >= 0 ? 'pointer' : '';
  });

  // ---------- 長按敵人查看名稱（第五十二節） ----------
  // 按住敵人 CONFIG.namePeek.holdSec 秒 → 進入查看模式：游標／手指旁出現薄荷綠提示光點，敵人旁出現名稱泡泡。
  // 按住期間滑到哪隻敵人就立刻顯示哪隻（不重新計時）；滑到空白處兩者隱藏；放開／取消／失去焦點就淡出結束。
  // 名稱泡泡與提示光點是整頁共用的兩個 DOM 元素（pointer-events: none，不攔截任何操作），只在查看模式中每幀更新位置。
  const peek = { id: null, timer: 0, active: false, eatClick: false, x: 0, y: 0, sx: 0, sy: 0, touch: false, mon: null, shownText: '' };
  const peekName = document.createElement('div');
  peekName.className = 'peek-name';
  const peekHint = document.createElement('div');
  peekHint.className = 'peek-hint';
  peekHint.innerHTML = '<i class="ring"></i><i class="dot d1"></i><i class="dot d2"></i><i class="dot d3"></i>';
  document.body.append(peekName, peekHint);
  // 敵人的正式名稱：直接讀 art.js 怪物資料的 name（同種不同個體同名，不加編號）；沒有名稱時顯示備援文字
  const officialName = (m) => (m && Art.MONSTERS && Art.MONSTERS[m.type] && Art.MONSTERS[m.type].name) || MONSTER_NAME[m && m.type] || '未知的敵人';
  function peekEnd() {
    clearTimeout(peek.timer);
    peek.timer = 0;
    if (peek.id != null && mcanvas.hasPointerCapture && mcanvas.hasPointerCapture(peek.id)) try { mcanvas.releasePointerCapture(peek.id); } catch (_) {}
    peek.id = null; peek.active = false; peek.mon = null;
    peekName.classList.remove('show');
    peekHint.classList.remove('show');
  }
  function peekActivate() {
    peek.timer = 0;
    if (peek.id == null || over) return peekEnd();
    peek.active = true;
    peek.eatClick = true; // 放開後的 click 不再觸發指定目標
    peekHint.classList.remove('pop'); void peekHint.offsetWidth; peekHint.classList.add('pop'); // 啟動時的擴散光圈（重新播放）
    peekUpdate();
  }
  mcanvas.addEventListener('pointerdown', (e) => {
    peek.eatClick = false; // 上一次長按如果沒有產生 click（觸控常見），不能吃掉這一次的短按
    if (peek.id != null) peekEnd(); // 多指：只處理第一根
    if (over || (e.pointerType === 'mouse' && e.button !== 0) || monsterAt(e) < 0) return;
    peek.id = e.pointerId;
    peek.touch = e.pointerType !== 'mouse';
    peek.x = peek.sx = e.clientX; peek.y = peek.sy = e.clientY;
    try { mcanvas.setPointerCapture(e.pointerId); } catch (_) {} // 滑出怪物區也繼續收到移動與放開
    peek.timer = setTimeout(peekActivate, CONFIG.namePeek.holdSec * 1000);
  });
  mcanvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== peek.id) return;
    peek.x = e.clientX; peek.y = e.clientY;
    if (!peek.active && Math.hypot(peek.x - peek.sx, peek.y - peek.sy) > CONFIG.namePeek.moveTol) peekEnd(); // 還沒進入就移動：當成一般操作
    else if (peek.active) peekUpdate(); // 查看模式中：滑到哪隻立刻切換（不等下一幀）
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    mcanvas.addEventListener(type, (e) => { if (e.pointerId === peek.id) peekEnd(); });
  window.addEventListener('blur', peekEnd);
  document.addEventListener('visibilitychange', () => { if (document.hidden) peekEnd(); });
  mcanvas.addEventListener('contextmenu', (e) => { if (peek.id != null || peek.active) e.preventDefault(); }); // 手機長按不跳出系統選單
  // 查看模式中拖動手指：不讓頁面捲動（捲動會讓瀏覽器取消這次觸控）
  mcanvas.addEventListener('touchmove', (e) => { if (peek.active) e.preventDefault(); }, { passive: false });
  // 每幀更新（只在查看模式中）：找出游標／手指下的敵人，擺放名稱泡泡與提示光點
  function peekUpdate() {
    if (!peek.active) return;
    if (over || $('gameScreen').hidden) return peekEnd(); // 戰鬥結束、切換畫面：立即清除
    const br = mcanvas.getBoundingClientRect(), k = mcanvas.clientWidth / mw || 1;
    const rect = { left: br.left + mcanvas.clientLeft, top: br.top + mcanvas.clientTop }; // 畫布內容區（扣掉外框）
    const i = monsterAt({ clientX: peek.x, clientY: peek.y }); // 只會找到活著的敵人；死亡或被移除的自動不顯示
    const m = i >= 0 ? monsters[i] : null;
    peek.mon = m;
    // 提示光點：滑鼠在游標右上方；觸控放在手指上方，避免被手指蓋住
    peekHint.style.transform = `translate(${peek.x + (peek.touch ? 0 : 16)}px, ${peek.y - (peek.touch ? 46 : 16)}px)`;
    peekHint.classList.toggle('show', !!m);
    if (!m) { peekName.classList.remove('show'); return; }
    // 頭目（身體下方本來就有頭目名牌）：不另外跳名稱泡泡，改讓原本的名牌亮起薄荷綠外框（drawMonsters 的 peek 狀態）
    const L = monsterLayout(i);
    if (L.nameY != null && Art.MONSTERS && Art.MONSTERS[m.type] && Art.MONSTERS[m.type].boss) { peekName.classList.remove('show'); return; }
    const text = officialName(m);
    if (peek.shownText !== text) { peekName.textContent = text; peek.shownText = text; }
    peekName.classList.add('show');
    // 名稱泡泡位置（第五十二節）【已定案】：所有敵人一律固定在敵人身體正下方、水平置中，不改到左右側或上方。
    //   靠近戰鬥區下緣放不下時，依序：縮短和身體的間距（4 → 0 像素）→ 縮小泡泡（最小 0.72 倍）→ 仍放不下就往上貼齊下緣（稍微疊在身體下緣），
    //   確保泡泡完整留在戰鬥區內、文字完整可讀。左右靠邊時只在水平方向往內側移，仍在敵人下方。
    const w = peekName.offsetWidth, h = peekName.offsetHeight; // 泡泡原始大小（不含縮放）
    const M = 2;
    const bb = Art.monsterBounds ? Art.monsterBounds(m.type) : {};
    const bodyBottom = L.cy + L.sz * (bb.bottom ?? 0.45);
    let sc = 1, gap = 4;
    const room = () => mh - M - bodyBottom - gap; // 身體下方可用高度
    if (room() < h / k) gap = Math.max(0, gap - (h / k - room()));
    if (room() < h / k) sc = Math.max(0.72, room() / (h / k));
    const bw = (w / k) * sc, bh = (h / k) * sc;
    const x = Math.max(M, Math.min(mw - M - bw, L.cx - bw / 2));
    const y = Math.min(mh - M - bh, bodyBottom + gap);
    peekName.style.transform = `translate(${rect.left + x * k}px, ${rect.top + y * k}px) scale(${sc})`;
  }
  const buffTarget = (id) => pageOf($(id).closest('.buff') || $(id));

  // 一波消除的生物效果。pieces = [{ p, r, c }]（含被道具波及的格子）
  // 同一種生物的格子合併成幾顆光點（每波最多約 CONFIG.orb.maxPerWave 顆），每顆帶 n 隻的效果。
  function battleWave(pieces, wave) {
    const mult = 1 + CONFIG.comboStep * (wave - 1);
    const rec = {
      wave, mult, creatures: {}, hits: monsters.map(() => ({ normal: 0, aoe: 0, pierce: 0 })),
      weakened: monsters.map(() => 0), coins: 0, coinRolled: monsters.map(() => false), orbs: 0,
    };
    const byAnimal = new Map();
    for (const it of pieces) {
      if (colorless(it.p)) continue; // 彩虹、海豚沒有生物效果
      const animal = Art.palette[it.p.color] && Art.palette[it.p.color].animal;
      if (!CONFIG.creatures[animal]) continue;
      if (!byAnimal.has(animal)) byAnimal.set(animal, []);
      byAnimal.get(animal).push(it);
    }
    const total = [...byAnimal.values()].reduce((s, l) => s + l.length, 0);
    let idx = 0;
    for (const [animal, list] of byAnimal) {
      const cr = CONFIG.creatures[animal];
      const e = rec.creatures[animal] = { name: cr.name, count: list.length, dmg: monsters.map(() => 0), def: 0, eva: 0, weaken: monsters.map(() => 0) };
      const nOrbs = Math.min(list.length, Math.max(1, Math.round((CONFIG.orb.maxPerWave * list.length) / total)));
      for (let k = 0; k < nOrbs; k++) {
        const chunk = list.slice(Math.floor((k * list.length) / nOrbs), Math.floor(((k + 1) * list.length) / nOrbs));
        const { r, c, p } = chunk[0];
        launchEffect(cr, chunk.length, cellPage(r, c), Art.palette[p.color].base, rec, e, mult, idx++);
      }
    }
    // 兄弟永久能力：救出後，每個四連道具（橫／直消除，不論顏色）被消除時，
    // 額外觸發「消除 4 隻某生物」的效果，沿用該生物原本的計算（launchEffect），四連道具原本的效果不變。
    //   小Ｑ「防禦強化」= 4 隻海龜的防禦；火箭「攻擊強化」= 4 隻小丑魚的攻擊。
    const lines = pieces.filter((it) => it.p.kind === 'lineH' || it.p.kind === 'lineV');
    let cameo = 0; // 兩兄弟同一波觸發：第二位延後、往旁邊錯開出場
    if (lines.length) {
      for (const [id, br] of Object.entries(CONFIG.rescue)) {
        if (!save.rescued[id]) continue;
        const animal = br.ability, cr = CONFIG.creatures[animal];
        const col = Art.palette.findIndex((p) => p.animal === animal);
        if (!cr || col < 0) continue;
        const e = rec.creatures[animal] || (rec.creatures[animal] = { name: cr.name, count: 0, dmg: monsters.map(() => 0), def: 0, eva: 0, weaken: monsters.map(() => 0) });
        (rec.brother || (rec.brother = {}))[id] = lines.length;
        // 特效：兄弟從第一個四連道具的位置跳出來、喊出能力名稱，衝向目標（一波只出現一次，避免太亂）。
        // 能力數值跟著兄弟一起飛：兄弟衝到目標時才套用（防禦欄彈一下發光、數值增加；怪物受擊閃爍、跳傷害），不另外發光點。
        let ride = null;
        if (has('spawnBrotherCameo')) {
          const from = cellPage(lines[0].r, lines[0].c);
          const ti = cr.effect === 'defense' ? -1 : attackTarget();
          const to = ti >= 0 ? monsterPage(ti) : buffTarget('defText');
          ride = { cbs: [], eta: null };
          const cbs = ride.cbs;
          // 火箭（攻擊型兄弟）：命中時在「實際被打中的怪物」身上播放專屬爆炸（每一次有效命中一個），取代一般命中閃光
          const boom = cr.effect !== 'defense' && has('spawnRocketBoom');
          const shell = cr.effect === 'defense' && has('spawnShellBurst');
          const arrive = () => {
            if (shell) { // 小Ｑ（防禦型兄弟）抵達防禦欄：數值增加、防禦欄發光（命中回饋），再加上專屬的龜殼盾牌特效
              const before = playerDef;
              cbs.forEach((f) => f());
              if (playerDef > before) Art.spawnShellBurst(to.x, to.y); // 重新開始後才抵達（沒有套用）就不播
              return;
            }
            if (!boom) { cbs.forEach((f) => f()); return; }
            const hits = [];
            hitListener = (i) => hits.push(i);
            try { cbs.forEach((f) => f()); } finally { hitListener = null; }
            if (!hits.length && ti >= 0 && monsters[ti] && monsters[ti].deadT == null) hits.push(ti); // 目標已歸零、沒有可打的：照樣在原本目標身上爆炸（不造成傷害）
            const seen = {};
            for (const i of hits) {
              const n = (seen[i] = (seen[i] || 0) + 1) - 1; // 同一隻被打中多次：每次稍微錯開位置
              const L = monsterLayout(i), p = monsterPage(i), k = mcanvas.getBoundingClientRect().width / mw || 1;
              Art.spawnRocketBoom(p.x + (n ? (n % 2 ? 1 : -1) * L.sz * k * 0.18 : 0), p.y, L.sz * k);
            }
          };
          const eta = Art.spawnBrotherCameo(from.x + cameo * 46, from.y - cameo * 30, to.x, to.y,
            { slim: !!br.slim, label: `${br.name} ${br.abilityName}！`, color: cr.effect === 'defense' ? '#6cf0a0' : '#ffd23d', delay: cameo * 0.35,
              kind: cr.effect === 'defense' ? 'defense' : (boom ? null : 'attack'), onArrive: arrive,
              ...(pathPass ? {} : { board: boardPage(), onCell: markPath }), // 衝刺經過的格子（第四十七節）
              // 火箭（攻擊型）：繞遠路的大弧線，往棋盤外側彎，避免和一般攻擊光點的路徑重疊被遮住【暫定 0.55】
              ...(cr.effect !== 'defense' ? { arc: 0.55, arcSide: from.x < canvas.getBoundingClientRect().left + canvas.getBoundingClientRect().width / 2 ? -1 : 1 } : {}) });
          if (typeof eta === 'number') ride.eta = eta; else ride = null; // 美術不支援抵達回呼：照舊發光點
          cameo++;
        }
        orbRide = ride;
        try {
          for (const { r, c } of lines) launchEffect(cr, 4, cellPage(r, c), Art.palette[col].base, rec, e, mult, idx++);
        } finally { orbRide = null; }
      }
    }
    rec.orbs = idx;
    return rec;
  }

  // ---------- 怪物死亡流程 ----------
  // 【製作人 2026-12-07 指定】HP 歸零、而且「鎖定這隻怪物的光點」都已結算完，就立刻開始這隻的死亡動畫（earlyDeaths），
  // 不必等整步（其他怪物的光點、後續連鎖）結束。光點結算完時檢查（launchOrb）。
  // 沒有光點的傷害（例如海豚大合體）或其他漏網的，照舊在整步結束後由 playDeaths 處理。
  // 開始死亡動畫前的步驟：
  //   1. 進入「等待死亡」：HP 已是 0，不再受到有效傷害（之後抵達的攻擊照原本規則轉給其他活著的怪物或不生效），
  //      但已經發動的受擊表現照常播完（受擊閃爍、命中星光與水花、火箭爆炸等），用特效的播放狀態判斷，不寫死秒數
  //   2. 開始死亡動畫（deadT 從 0 跑到 1）：先劇烈晃動＋閃白，再爆炸、翻肚往下漂
  //   3. 死亡音效在「爆炸那一刻」播放（使用者指定；由特效層爆炸時回呼，聲音和畫面對齊）
  // 每隻只會跑一次（dieQueued）；多隻同時歸零時一起處理。重新開始、離開關卡（battleToken 改變）就停止。
  // 保險：特效狀態異常（例如分頁在背景、動畫暫停）時，最多等 maxSec 秒就繼續，流程不會卡住。
  async function waitUntil(token, cond, maxSec) {
    let waited = 0, last = performance.now(); // 暫停的時間不算（第六十三節）
    while (token === battleToken && !cond() && waited < maxSec * 1000) {
      await sleep(16);
      const now = performance.now();
      if (!paused) waited += now - last;
      last = now;
    }
  }
  function earlyDeaths(token) {
    monsters.forEach((m) => {
      if (alive(m) || m.deadT != null || m.dieQueued || m.incoming > 0) return;
      m.dieQueued = true;
      (async () => {
        await waitUntil(token, () => !(m.hurt > 0), 0.6); // 等這隻最後的受擊閃爍播完
        if (token === battleToken) beginDeath(m, token);
      })();
    });
  }
  async function playDeaths(token) {
    const dying = monsters.filter((m) => !alive(m) && m.deadT == null && !m.dieQueued);
    if (!dying.length) return;
    dying.forEach((m) => { m.dieQueued = true; });
    await waitUntil(token, () => !dying.some((m) => m.hurt > 0) && !(has('hitFxActive') && Art.hitFxActive()), 1.5);
    if (token !== battleToken) return;
    dying.forEach((m) => beginDeath(m, token));
  }
  function beginDeath(m, token) {
    const dieSfx = (m) => () => { if (token === battleToken) { sfx('monsterDie', { type: m.type }); spawnBags(m, monsters.indexOf(m), token); } }; // 所有敵人統一用同一個爆炸聲；第一百零八節：爆炸那一刻掉出金幣袋
    setTimeout(() => spawnBags(m, monsters.indexOf(m), token), (CONFIG.monsterDeathShake + 0.6) * 1000); // 保險：特效層沒播到爆炸（背景分頁等）也照樣掉出（只會生成一次）
    {
      m.deadT = 0;
      m.deathSeed = Math.random(); // 往下漂的方向、飄移、搖擺、旋轉每次隨機
      // 交給整頁特效層畫：怪物離開戰鬥視窗後，玩家仍看得到它漂過頁面
      if (has('spawnDeathFall')) {
        const i = monsters.indexOf(m), L = monsterLayout(i), r = mcanvas.getBoundingClientRect(), sx = r.width / mw;
        Art.spawnDeathFall(m.type, r.left + L.cx * sx, r.top + L.cy * sx, L.sz * sx, { seed: m.deathSeed, wound: m.woundK || 0, time, life: deathTotal(), shake: CONFIG.monsterDeathShake / deathTotal(), onBoom: dieSfx(m) });
        m.fallOnLayer = true;
      } else dieSfx(m)(); // 沒有特效層：直接播
    }
  }
  const deathTotal = () => CONFIG.monsterDeathShake + CONFIG.monsterDeathTime; // 死亡動畫總長：先晃動、再漂落
  // HP 已經歸零、還在等待死亡的怪物被已發動的攻擊打到：只播受擊閃爍（不造成傷害）
  function hurtFlash(i) {
    const m = monsters[i];
    if (m && !alive(m) && m.deadT == null) m.hurt = 1;
  }

  // 對第 i 隻怪物造成傷害（命中時呼叫）：扣血、跳數字、受傷閃爍、每波第一次命中時判定掉金幣
  let hitListener = null; // 設定時，每次有效命中都通知（火箭爆炸特效用，只讀不改數值）
  function hitMonster(i, d, kind, rec, e, yOff = 0, crit = false) {
    if (rescueCheckTimeout()) return; // 倒數已經歸零（還沒輪到畫面更新偵測）：這一擊不算，避免成功與失敗同時成立
    if (hitListener) hitListener(i);
    const m = monsters[i], L = monsterLayout(i);
    m.hp -= Math.min(m.hp, d);
    if (m.hp <= 0) removeGuardBuff(i); // 盾牌戰士鱟死亡：移除牠加的防禦（只做一次）
    if (m.hp <= 0 && targetIndex === i) targetIndex = null; // 指定的目標死亡：清除
    rec.hits[i][kind] += d;
    e.dmg[i] += d;
    m.hurt = 1;
    if (killTime == null && monsters.every((x) => x.hp <= 0)) killTime = (performance.now() - levelStart) / 1000; // 最後一擊命中：計時停止
    damageNumber(L.cx + (rng() - 0.5) * L.sz * 0.5, L.cy - L.sz * 0.3 + yOff, d, kind, crit);
    dropPoolCoins(i, L, rec); // 隨機金幣池：血量降到門檻時噴金幣（只累計到本場，通關才入帳）
    updateHud();
  }

  // 第 wave 波（Combo 順序）的爆擊率：超過表格長度就用最後一格（第 6 波起固定 35%）
  const critRate = (wave) => { const r = CONFIG.crit.rates; return r[Math.max(0, Math.min(r.length, wave) - 1)]; };

  // 發射一顆帶 n 隻生物效果的光點
  // 傷害計算順序：① 生物基礎攻擊力 val ② × Combo 倍率 mult ③ 依 Combo 順序（rec.wave）取爆擊率 ④ 爆擊判定（這一顆光點＝一次攻擊，只判定一次）
  //   ⑤ 爆擊成功 → 攻擊力 × CONFIG.crit.mult ⑥ 每一段照原本規則扣怪物防禦（perHit），得到最終傷害
  function launchEffect(cr, n, from, color, rec, e, mult, idx) {
    const val = creatureValue(cr);
    let raw = val * mult;
    let crit = false;
    if (cr.effect === 'single' || cr.effect === 'pierce' || cr.effect === 'aoe') { // 會造成傷害的攻擊才判定爆擊（防禦、迴避、削弱沒有傷害）
      const rate = critRate(rec.wave), roll = rng();
      crit = roll < rate;
      if (crit) { raw *= CONFIG.crit.mult; e.crits = (e.crits || 0) + 1; }
      (rec.critRolls || (rec.critRolls = [])).push({ creature: cr.name, n, wave: rec.wave, rate, roll: +roll.toFixed(4), crit, atk: +(val * mult).toFixed(2), finalAtk: +raw.toFixed(2) });
    }
    if (cr.effect === 'single' || cr.effect === 'pierce') {
      const i = attackTarget(); // 玩家指定的目標優先
      if (i < 0) return;
      const pierce = cr.effect === 'pierce';
      monsters[i].predHp -= perHit(monsters[i], raw, pierce) * n;
      launchOrb(from, monsterPage(i), color, 'attack', () => {
        const t = alive(monsters[i]) ? i : monsters.findIndex(alive);
        if (t < 0) { hurtFlash(i); return; } // 全部歸零：原本的目標照樣受擊閃爍
        const per = perHit(monsters[t], raw, pierce);
        sfx('orbHit', { kind: pierce ? 'pierce' : 'attack', amount: per * n });
        hitMonster(t, per * n, pierce ? 'pierce' : 'normal', rec, e, 0, crit);
      }, idx, i);
    } else if (cr.effect === 'aoe') {
      // 海星第 2～5 段：每段在被打的怪物身上補一個小型命中脈衝（只是特效，第一段由光點命中特效負責）
      const pulse = (t) => { if (has('spawnHitPulse')) { const P = monsterPage(t); Art.spawnHitPulse(P.x, P.y, color); } };
      const i = predictTarget();
      if (i < 0) return;
      const lure = lureTarget();
      if (lure >= 0) {
        // 藍色水母「範圍攻擊吸引」：整次海星攻擊（cr.hits 段）只打藍色水母一隻，其他敵人不受傷。
        // 光點抵達時重新判定目前 HP 最高的藍色水母；承受的那隻在途中被打倒時改由下一隻承受，藍色水母全倒就恢復全體攻擊。
        monsters[lure].predHp -= perHit(monsters[lure], raw, false) * n * cr.hits;
        launchOrb(from, monsterPage(lure), color, 'attack', async () => {
          let t = -1;
          for (let h = 0; h < cr.hits; h++) {
            const token = battleToken;
            if (h) await sleep(CONFIG.orb.aoeHitGap * 1000);
            if (token !== battleToken) return;
            if (t < 0 || !alive(monsters[t])) {
              t = lureTarget();
              lureLog.push({ hit: h, target: t >= 0 ? monsterName(monsters[t], t) : null, index: t, hps: monsters.map((m) => (lureOf(m) && alive(m) ? m.hp : null)) });
              if (t >= 0 && h === 0) {
                sfx('orbHit', { kind: 'aoe', amount: perHit(monsters[t], raw, false) * n });
                const L = monsterLayout(t);
                damageNumber(L.cx, L.cy + L.sz * 0.2, '吸引', 'lure');
              }
              if (debug) logLine(t >= 0 ? `🫧 海星範圍攻擊被 ${monsterName(monsters[t], t)} 吸引（第 ${h + 1} 段起）` : `🫧 藍色水母都被打倒了：第 ${h + 1} 段起恢復全體攻擊`);
            }
            if (t >= 0) { hitMonster(t, perHit(monsters[t], raw, false) * n, 'aoe', rec, e, -h * 6, crit); if (h) pulse(t); }
            else monsters.forEach((m, k) => { if (alive(m)) { hitMonster(k, perHit(m, raw, false) * n, 'aoe', rec, e, -h * 6, crit); if (h) pulse(k); } });
          }
        }, idx, lure);
        return;
      }
      monsters.forEach((m) => { if (alive(m)) m.predHp -= perHit(m, raw, false) * n * cr.hits; });
      // 全體攻擊：對每隻活著的怪物各發一顆光點，抵達那隻怪物時才對牠結算 5 段傷害
      let first = true;
      monsters.forEach((m0, t) => {
        if (!alive(m0)) return;
        launchOrb(from, monsterPage(t), color, 'attack', async () => {
          const m = monsters[t];
          if (!alive(m)) { hurtFlash(t); return; }
          if (first) { // 命中音效只播一次；amount = 第一段對所有活著怪物的總傷害
            first = false;
            sfx('orbHit', { kind: 'aoe', amount: monsters.reduce((s, x) => s + (alive(x) ? perHit(x, raw, false) * n : 0), 0) });
          }
          for (let h = 0; h < cr.hits; h++) {
            const token = battleToken;
            if (h) await sleep(CONFIG.orb.aoeHitGap * 1000);
            if (token !== battleToken) return;
            if (alive(m)) { hitMonster(t, perHit(m, raw, false) * n, 'aoe', rec, e, -h * 6, crit); if (h) pulse(t); }
            else hurtFlash(t); // 前幾段已經打倒：剩下幾段照樣播受擊閃爍
          }
        }, idx, t);
      });
    } else if (cr.effect === 'defense') {
      launchOrb(from, buffTarget('defText'), color, 'defense', () => {
        playerDef += val * n;
        e.def += val * n;
        sfx('orbHit', { kind: 'defense', amount: val * n });
        updateHud();
      }, idx);
    } else if (cr.effect === 'evade') {
      launchOrb(from, buffTarget('evaText'), color, 'evade', () => {
        const before = playerEva;
        playerEva = Math.min(CONFIG.evadeCap, +(playerEva + val * n).toFixed(4));
        e.eva += playerEva - before;
        sfx('orbHit', { kind: 'evade', amount: +(playerEva - before).toFixed(4) });
        updateHud();
      }, idx);
    } else if (cr.effect === 'weaken') {
      // 削弱目標怪物的防禦（不造成傷害），最多削到 0。玩家有指定目標時削弱牠，否則削弱最前面那隻
      const i = attackTarget();
      if (i < 0) return;
      launchOrb(from, monsterPage(i), color, 'weaken', () => {
        const t = alive(monsters[i]) ? i : monsters.findIndex(alive);
        if (t < 0) return;
        const m = monsters[t], before = curDef(m), L = monsterLayout(t);
        m.weaken = Math.min(m.def + (m.buffDef || 0), m.weaken + val * n); // 鱟加的防禦也可以被削弱
        const cut = before - curDef(m);
        e.weaken[t] += cut;
        rec.weakened[t] += cut;
        sfx('orbHit', { kind: 'weaken', amount: +cut.toFixed(1) });
        if (cut > 0) damageNumber(L.cx, L.cy + L.sz * 0.15, +cut.toFixed(1), 'weaken');
        updateHud();
      }, idx, i);
    }
  }

  // 玩家每走一步之後：怪物倒數，到 0 的怪物攻擊
  async function monsterTurn() {
    const attackers = [];
    monsters.forEach((m, i) => {
      if (!alive(m)) return;
      m.countdown--;
      if (m.countdown <= 0) attackers.push(i);
    });
    lastAttacks = [];
    lastHeals = [];
    if (!attackers.length) return false; // 第一百三十四節：回傳 false＝這一步沒有怪物出手
    const token = battleToken;
    lockBoard(); // 1. 鎖定面板並開始變暗
    holdHpBuffers(); // 第一百二十九節：保險（硬控回合、測試直接呼叫時也成立）
    let attacked = false;
    for (const i of attackers) {
      if (healerOf(monsters[i])) { // 治療型：這一回合治療（或沒人受傷就跳過），不攻擊、不重置玩家防禦／迴避
        await monsterHeal(i);
        if (token !== battleToken) return;
        monsters[i].countdown = monsters[i].every; // 每次輪到只治療一次，倒數重新開始
        continue;
      }
      if (jellifyOf(monsters[i])) { // 水母化：不攻擊、不重置玩家防禦／迴避
        await monsterJellify(i);
        if (token !== battleToken) return;
        monsters[i].countdown = monsters[i].every;
        continue;
      }
      attacked = true;
      await monsterWarn(i);   // 2. 預警：怪物蓄力
      if (token !== battleToken) return;
      await monsterAttack(i); // 3. 正式攻擊（動作完整播完才往下）
      if (token !== battleToken) return;
      monsters[i].countdown = monsters[i].every;
      if (debug && monsters[i].weaken) logLine(`  ↺ ${monsterName(monsters[i], i)} 的削弱重置，防禦回到 ${monsters[i].def}`);
      monsters[i].weaken = 0; // 這隻怪物攻擊後，水母的削弱效果重置
      if (skillNext(monsters[i])) noteTutorial('b_' + monsters[i].type); // 下一次是招式：第一次遇到時說明（下一步走完後顯示）
      if (playerHp <= 0) break;
    }
    if (attacked) {
      // 怪物攻擊之後，玩家的防禦與迴避全部重置
      if (debug) logLine(`  ↺ 玩家防禦 ${playerDef} → 0、迴避 ${Math.round(playerEva * 100)}% → 0%`);
      playerDef = 0;
      playerEva = 0;
      updateHud();
    }
    // 第一百三十三節：血條不在這裡結算，改由 trySwap 在硬控回合、金幣袋收集都結束後統一結算。玩家倒下：直接放開讓它自己追（失敗流程照原本立即進行）
    if (playerHp <= 0) releaseHpBuffers();
    // 4. 面板恢復亮度，亮度恢復後才解除鎖定（玩家死亡時直接解除，交給失敗畫面）
    // 第一百零九節：接著要收集金幣袋 → 面板維持變暗、不解鎖，交給 lootPhase；第一百三十三節：還要結算血條 → 同樣維持，交給 trySwap
    const loot = playerHp > 0 && stunTurns === 0 && (lootPending() || needSettle());
    if (playerHp > 0 && stunTurns === 0 && !loot) { // 硬控中：面板維持變暗，不淡出
      boardDimTarget = 0;
      await sleep(animDur('fadeOut') * 1000);
      if (token !== battleToken) return;
    }
    if (!loot) unlockBoard(playerHp <= 0);
    return true; // 第一百三十四節：這一步有怪物攻擊階段
  }

  function lockBoard() {
    boardLocked = true;
    boardDimTarget = 1;
    selected = null; dragStart = null; hint = null; // 取消選取與拖曳，避免鎖定前按下的手勢在解鎖後生效
  }
  function unlockBoard(instant) {
    if (instant) stunTurns = 0;       // 重開、換關、回選單、玩家死亡：硬控一律解除
    else if (stunTurns > 0) return;    // 硬控中：怪物回合結束也不解鎖，交給 stunRounds
    boardLocked = false;
    boardDimTarget = 0;
    if (instant) boardDim = 0;
  }

  // 怪物攻擊動畫速度（第四十三節）：玩家 HP 比例越低越慢；animDur(key) = 這一段現在要播幾秒
  // 玩家危險階段：怪物攻擊速度與低血量紅光共用（CONFIG.playerDanger）
  function dangerStage() {
    const st = CONFIG.playerDanger, r = playerHp / CONFIG.player.hp;
    return st.find((t) => r >= t.hp) || st[st.length - 1];
  }
  function monsterAnimSpeed() { return dangerStage().speed; }
  // 低血量紅光（第四十四節）：每格畫面讓強度、週期、波形平順靠近目前階段，受傷不重播；只改畫面，不擋點擊
  const dangerFx = { env: 0, lo: 0, hi: 0, period: 2.4, shake: 0, phase: 0, w: { breath: 0, flash: 0, beat: 0 }, shown: -1, el: null };
  const reduceMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  // 遠方生物剪影的怪物池（第七十一節）：主選單＝圖鑑收錄的全部怪物；戰鬥＝該章關卡實際出場的怪物。tier 沿用圖鑑稀有度（normal／elite／rare＝頭目）
  const SWIM_POOL = (() => {
    const item = (type) => ({ type, tier: CODEX.rarity[type] || 'normal' }); // 同 codexTier（那個在後面才定義）
    const chapters = [];
    LEVELS.forEach((lv) => {
      const set = chapters[lv.chapterIndex] || (chapters[lv.chapterIndex] = new Set());
      lv.monsters.forEach((m) => set.add(m.type));
    });
    return { menu: CODEX_LIST.map((c) => item(c.type)), chapters: chapters.map((set) => [...(set || [])].map(item)) };
  })();
  // 遠方生物剪影的活動程度（第五十節）：選關偶爾、戰鬥低頻；玩家操作中／特效多時變淡、不生成；結算面板、轉場、減少動態時淡出停止
  function updateSwimmers(dt) {
    if (!Art.stepSwimmers) return;
    const menu = document.body.classList.contains('screen-menu');
    const resultOpen = $('overlay').classList.contains('show');
    let mode = menu ? 'menu' : 'game';
    if (resultOpen || diving || reduceMotion.matches) mode = 'off';
    else if (!menu && (busy || dialogOpen || pendingOrbs.length)) mode = 'quiet';
    const chapter = menu ? 0 : (LEVELS[levelIndex].chapterIndex || 0);
    Art.stepSwimmers(dt, { mode, chapter, cfg: CONFIG.swimmers, pool: menu ? SWIM_POOL.menu : SWIM_POOL.chapters[chapter] });
  }
  function updateDangerGlow(dt) {
    const fx = dangerFx;
    if (!fx.el) fx.el = document.getElementById('dangerGlow');
    if (!fx.el) return;
    const active = !$('gameScreen').hidden && !over && !dialogOpen && playerHp > 0;
    const g = active ? dangerStage().glow : null;
    const k = Math.min(1, dt * 2.5); // 參數約 0.4 秒內跟上新階段
    fx.env = approach(fx.env, g ? 1 : 0, dt / 0.6); // 出現／消失約 0.6 秒
    if (g) {
      fx.lo += (g.lo - fx.lo) * k; fx.hi += (g.hi - fx.hi) * k;
      fx.period += (g.period - fx.period) * k; fx.shake += (g.shake - fx.shake) * k;
      for (const key in fx.w) fx.w[key] += ((key === g.wave ? 1 : 0) - fx.w[key]) * k;
    } else fx.shake += (0 - fx.shake) * k;
    fx.phase = (fx.phase + dt / fx.period) % 1; // 相位連續累加：換階段只改變快慢，不會從頭重播
    const p = fx.phase, bump = (x, c, wd) => // 以 c 為中心、半寬 wd 的平滑小山（每個週期的開頭與結尾都是 0，接得起來）
      { const d = Math.abs(x - c) / wd; return d < 1 ? 0.5 + 0.5 * Math.cos(Math.PI * d) : 0; };
    const wave = fx.w.breath * (0.5 - 0.5 * Math.cos(2 * Math.PI * p))
      + fx.w.flash * bump(p, 0.15, 0.15)
      + fx.w.beat * Math.min(1, bump(p, 0.1, 0.1) + 0.65 * bump(p, 0.32, 0.1));
    const level = reduceMotion.matches ? (fx.lo + fx.hi) / 2 : fx.lo + (fx.hi - fx.lo) * Math.min(1, wave);
    const op = +(fx.env * level).toFixed(3);
    if (op !== fx.shown) { fx.el.style.opacity = op; fx.shown = op; }
    const sh = reduceMotion.matches ? 0 : fx.shake * fx.env * Math.min(1, wave);
    fx.el.style.transform = sh > 0.05 ? `translate(${((Math.random() - 0.5) * 2 * sh).toFixed(1)}px, ${((Math.random() - 0.5) * 2 * sh).toFixed(1)}px)` : '';
  }
  function animDur(key) {
    const a = CONFIG.monsterAnim, d = a.base[key] / monsterAnimSpeed();
    return key === 'attack' ? Math.max(a.minAttack, d) : d;
  }
  // 預警：怪物蓄力（只有動畫，不影響傷害）
  async function monsterWarn(i) {
    const m = monsters[i], sk = skillNext(m) ? bossSkill(m) : null;
    const warn = animDur('warn');
    m.chargeT = 0; m.chargeDur = warn;
    if (sk) { // 招式：面板上方喊出招式名稱，蓄力多 skillExtra 秒
      addFloat(`${sk.name}！`, ROWS / 2 - 2, COLS / 2 - 0.5, true, warn + 0.9, 'skill');
      sfx('monsterAttack', { type: m.type });
    }
    await sleep((warn + (sk ? animDur('skillExtra') : 0)) * 1000);
    m.chargeT = null;
  }
  // 治療型小兵（護士清潔蝦）：治療生命百分比最低、且有受傷的夥伴（同百分比取最前面那隻）；治療後不超過最大 HP
  function healTarget(i) {
    const h = healerOf(monsters[i]);
    let best = -1;
    monsters.forEach((m, k) => {
      if (!alive(m) || m.hp >= m.maxHp || (k === i && !h.self)) return;
      if (best < 0 || m.hp / m.maxHp < monsters[best].hp / monsters[best].maxHp) best = k;
    });
    return best;
  }
  async function monsterHeal(i) {
    const m = monsters[i], h = healerOf(m), t = healTarget(i);
    if (t < 0) { // 沒有受傷的夥伴：不做無效治療
      lastHeals.push({ healer: monsterName(m, i), target: null, amount: 0 });
      if (debug) logLine(`💉 ${monsterName(m, i)}：沒有受傷的夥伴，這回合不治療`);
      await sleep(animDur('healNone') * 1000);
      return;
    }
    const tm = monsters[t];
    m.healT = 0; // 治療動作（美術：綠色光圈），不用紅色攻擊預警
    await sleep(animDur('healPrep') * 1000);
    await launchOrb(monsterPage(i), monsterPage(t), '#7dffb0', 'heal', () => {
      if (!alive(tm)) return;
      const before = tm.hp;
      const amount = Math.min(tm.maxHp - tm.hp, Math.max(1, Math.round(tm.maxHp * h.pct)));
      tm.hp += amount;
      tm.predHp = tm.hp;
      const L = monsterLayout(t);
      damageNumber(L.cx, L.cy - L.sz * 0.2, amount, 'heal');
      sfx('orbHit', { kind: 'heal', amount });
      lastHeals.push({ healer: monsterName(m, i), target: monsterName(tm, t), before, amount, after: tm.hp, maxHp: tm.maxHp });
      if (debug) logLine(`💉 ${monsterName(m, i)} 治療 ${monsterName(tm, t)} +${amount}（最大 ${tm.maxHp} × ${Math.round(h.pct * 100)}%）→ ${tm.hp}`);
      updateHud();
    }, 0);
    await sleep(animDur('healEnd') * 1000);
    m.healT = null;
  }
  // 海蛞蝓「水母化」：面板上所有一般方塊變成水母方塊（道具：kind 不是 normal 的格子完全不動），接著硬控 lockTurns 回合
  async function monsterJellify(i) {
    const m = monsters[i], jf = jellifyOf(m);
    const jelly = Art.palette.findIndex((p) => p.animal === 'jelly');
    const warn = animDur('warn');
    m.chargeT = 0; m.chargeDur = warn;
    addFloat('水母化！', ROWS / 2 - 2, COLS / 2 - 0.5, true, warn + 1.2, 'skill');
    sfx('monsterAttack', { type: m.type });
    await sleep(warn * 1000);
    m.chargeT = null;
    let changed = 0, kept = 0;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (!p) continue;
      if (p.kind !== 'normal') { kept++; continue; } // 道具保留
      if (p.color !== jelly) changed++;
      p.color = jelly;
      p.bounceT = 0; p.bounceAmp = 0.12; // 小小彈一下
    }
    stunTurns = Math.max(stunTurns, jf.lockTurns); // 連續觸發不疊加，只重新算成 lockTurns
    lastJellify = { by: monsterName(m, i), changed, kept, lockTurns: jf.lockTurns };
    if (debug) logLine(`🫧 ${monsterName(m, i)} 水母化：${changed} 格變成水母，保留 ${kept} 個道具；硬控 ${jf.lockTurns} 回合`);
    await sleep(animDur('jellifyEnd') * 1000);
  }
  // 硬控回合：玩家不能操作，每回合自動經過一步（怪物倒數、攻擊照常），回合數歸零後恢復操作
  async function stunRounds(token) {
    while (stunTurns > 0) {
      lockBoard();
      await sleep(CONFIG.stunRoundTime * 1000);
      if (token !== battleToken) return;
      stunTurns--;
      stunLog.push(stunTurns);
      await monsterTurn();
      if (token !== battleToken) return;
      if (playerHp <= 0) return;
    }
    if (!lootPending() && !needSettle()) unlockBoard(); // 第一百三十三節：後面還要收金幣袋或結算血條 → 維持鎖定與變暗
  }
  const bossSkill = (m) => CONFIG.bossSkills[m.type] || null;
  const skillNext = (m) => { const sk = bossSkill(m); return !!sk && (m.attackNo + 1) % sk.every === 0; }; // 下一次攻擊是不是招式

  async function monsterAttack(i) {
    const m = monsters[i];
    const sk = skillNext(m) ? bossSkill(m) : null;
    m.attackNo++;
    m.harden = 0; // 鐵殼硬化只維持到牠下一次攻擊
    const hits = sk && sk.kind === 'multi' ? sk.hits : hitsOf(m); // 橘色水母：一般攻擊也連續 2 次
    const atk = sk && (sk.kind === 'multi' || sk.kind === 'power') ? Math.round(m.atk * sk.mult) : m.atk;
    const token = battleToken;
    for (let h = 0; h < hits; h++) {
      const dur = animDur('attack'); // 每一段開始時依當下 HP 決定（前一段把玩家打進危險區，下一段就變慢）
      m.attackT = 0; m.attackDur = dur;
      sfx('monsterAttack', { type: m.type });
      await sleep(dur * 500); // 動作進行到一半時命中
      if (token !== battleToken) return; // 重開、換關、回選單：攻擊中斷，剩下的段數不再命中
      monsterHit(m, i, atk, sk, h, hits); // 每一次命中各自判定閃避、防禦與傷害
      await sleep(dur * 500);
      if (token !== battleToken) return;
      if (playerHp <= 0) break;
    }
    if (sk && sk.kind === 'harden' && playerHp > 0) {
      m.harden = sk.def;
      addFloat(`防禦 +${sk.def}`, -0.6, COLS / 2 - 0.5, true, 1.2); // 棋盤上緣提示
      updateHud();
    }
    if (guardOf(m) && playerHp > 0 && alive(m)) await guardAfterAttack(i);
  }
  // 盾牌戰士鱟：攻擊完成後 ① 治療血量百分比最低、有受傷的夥伴（不含自己；2026-12-09 製作人指定，原本是自我治療）② 所有活著的敵人防禦 +defUp。
  // m.given[k] = 這隻鱟目前加給第 k 隻敵人的防禦；敵人身上的 buffDef = 所有鱟 given 的加總。
  async function guardAfterAttack(i) {
    const m = monsters[i], g = guardOf(m);
    let t = -1; // 治療對象：同百分比取最前面那隻；沒有受傷的夥伴就不治療
    monsters.forEach((x, k) => {
      if (k === i || !alive(x) || x.hp >= x.maxHp) return;
      if (t < 0 || x.hp / x.maxHp < monsters[t].hp / monsters[t].maxHp) t = k;
    });
    const tm = t >= 0 ? monsters[t] : null;
    const heal = tm ? Math.min(tm.maxHp - tm.hp, Math.max(1, Math.round(tm.maxHp * g.healPct))) : 0; // 不超過最大 HP
    const rec = { guard: monsterName(m, i), target: tm ? monsterName(tm, t) : null, heal: 0, defUp: [] };
    if (heal > 0) {
      const Lt = monsterLayout(t);
      tm.hp += heal;
      tm.predHp = tm.hp;
      rec.heal = heal;
      damageNumber(Lt.cx, Lt.cy - Lt.sz * 0.25, heal, 'heal');
      sfx('orbHit', { kind: 'heal', amount: heal });
    }
    if (!m.given) m.given = monsters.map(() => 0);
    monsters.forEach((t, k) => {
      if (!alive(t)) return;
      m.given[k] += g.defUp;
      t.buffDef = (t.buffDef || 0) + g.defUp;
      rec.defUp.push(monsterName(t, k));
      const Lk = monsterLayout(k);
      damageNumber(Lk.cx, Lk.cy + Lk.sz * 0.1, g.defUp, 'defUp');
    });
    sfx('orbHit', { kind: 'defense', amount: g.defUp });
    lastGuard.push(rec);
    if (debug) logLine(`🛡 ${monsterName(m, i)}：治療 ${rec.target || '（沒有受傷的夥伴）'} +${heal}、全體防禦 +${g.defUp}`);
    updateHud();
    await sleep(animDur('guard') * 1000);
  }
  // 鱟死亡：只移除這隻鱟自己加的防禦，buffDef 不會低於 0（原始防禦 def 從來沒有被改過）；buffRemoved 保證只做一次
  function removeGuardBuff(i) {
    const m = monsters[i];
    if (!guardOf(m) || m.buffRemoved) return;
    m.buffRemoved = true;
    if (!m.given) return;
    monsters.forEach((t, k) => {
      const v = m.given[k] || 0;
      if (!v) return;
      t.buffDef = Math.max(0, (t.buffDef || 0) - v);
      if (alive(t) && k !== i) { const Lk = monsterLayout(k); damageNumber(Lk.cx, Lk.cy + Lk.sz * 0.1, v, 'weaken'); }
    });
    lastGuard.push({ guardDied: monsterName(m, i), removed: [...m.given] });
    if (debug) logLine(`🛡 ${monsterName(m, i)} 被打倒：移除牠加的防禦 ${m.given.join('、')}`);
    m.given = monsters.map(() => 0);
  }
  // 一次命中：先判定迴避；沒迴避就受到 攻擊 − 防禦 傷害（招式只改攻擊力，公式不變）
  // 綠色水母（pierce）：防禦不扣傷害（閃避照常判定）
  // 成功閃避／格擋的回血（第四十六節）：每一擊判定一次，只在 monsterHit 內呼叫；不超過最大 HP，滿血回 0。回傳實際恢復量
  function guardHeal() {
    const amount = Math.max(0, Math.min(CONFIG.player.guardHeal, CONFIG.player.hp - playerHp));
    if (amount <= 0) return 0;
    playerHp += amount;
    sfx('playerHeal', { amount });
    // 回饋：玩家血條綠光彈一下 + 血條上方浮出綠色「+N」（只是畫面）
    const bar = document.querySelector('.player-hp'), box = document.querySelector('.player');
    if (bar) {
      bar.classList.remove('orb-pop', 'orb-pop-heal');
      void bar.offsetWidth; // 重新觸發 CSS 動畫
      bar.classList.add('orb-pop', 'orb-pop-heal');
      clearTimeout(bar._healTimer);
      bar._healTimer = setTimeout(() => bar.classList.remove('orb-pop', 'orb-pop-heal'), 500);
    }
    if (box) {
      const pop = document.createElement('span');
      pop.className = 'heal-pop';
      pop.textContent = `+${amount}`;
      pop.style.left = `${32 + (healPopNo++ % 3) * 9}%`; // 連續回血時左右錯開，不會疊在一起
      box.appendChild(pop);
      setTimeout(() => pop.remove(), 1000);
    }
    return amount;
  }
  let healPopNo = 0;
  // 第一百節：成功閃避或完全格擋（實際傷害 0）的獎勵——（第一百零六節起改成：玩家實際扣血時才觸發，觸發點在 monsterHit 的命中分支）
  //   棋盤上隨機一個「一般方塊」變成 4 連道具（橫向或直向隨機）。
  // 只在 monsterHit 的成功分支呼叫，每一擊最多一次；保留原本顏色（＝生物種類）；道具方塊、海豚、正在消除的格子不選。
  // 沒有可選的一般方塊就跳過。轉換方式和 4 連產生道具相同（kind、activated、彈出動畫、音效、新手教學）。
  function guardReward() {
    const cands = [];
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const p = board && board[r] && board[r][c];
      if (p && p.kind === 'normal' && !p.dying) cands.push([r, c]);
    }
    if (!cands.length) return null;
    const [r, c] = cands[Math.floor(Math.random() * cands.length)]; // 用 Math.random，不動到閃避判定的亂數序列
    const p = board[r][c];
    p.kind = Math.random() < 0.5 ? 'lineH' : 'lineV';
    p.activated = false;
    p.rewardT = 0; // 轉變提示（第一百零一節）：每顆道具各自計時，結束時清掉
    sfx('specialCreate', { kind: p.kind });
    noteTutorial('i_lineH');
    if (debug) logLine(`  🎁 獎勵：(${r},${c}) 變成${ITEM_NAME[p.kind]}道具`);
    return { r, c, kind: p.kind, color: p.color };
  }
  // 第一百零四節：延遲生成。每一次觸發（第一百零六節起是「每一段實際扣血」）各自開一個等待中的獎勵，從那一擊開始各自計時，互不重置、互不合併。
  //   時間到才挑方塊（當下重新看棋盤，不預先鎖定格子）；guardReward() 只挑一般方塊，所以兩次不會選到同一格。
  //   執行前確認：還是同一場戰鬥（battleToken）、還沒結束（over）、沒有對話框、棋盤靜止（沒有消除／掉落／交換中）；
  //   棋盤還在動就每 0.1 秒再看一次；兩次轉換至少相隔 gap 秒，讓每顆新道具的提示都看得清楚（只延後，不取消）。
  //   重開、換關、回主選單（battleToken 改變）或過關／戰敗（over）→ 取消。等待用可暫停的 sleep，暫停中不計時。
  const GUARD_REWARD = { delay: 0.8, gap: 0.25, retry: 0.1 }; // 秒【暫定】
  let lastGuardRewardAt = -1e9;
  const guardRewardLog = []; // 測試用紀錄：每一個獎勵的等待與結果
  function boardSettled() {
    if (!board || matchShow) return false;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (!p || p.dying || p.tween || p.swapping || p.x !== c || p.y !== r) return false;
    }
    return true;
  }
  async function queueGuardReward(rec) {
    const token = battleToken;
    const entry = { monster: rec.monster, hitNo: rec.hitNo, kind: rec.missed ? 'evade' : 'block', hitAt: performance.now(), state: 'waiting' };
    guardRewardLog.push(entry);
    await sleep(GUARD_REWARD.delay * 1000);
    for (;;) {
      if (token !== battleToken || over || playerHp <= 0) { entry.state = 'cancelled'; return; } // 第一百零六節：玩家已倒下（即將失敗結算）也取消
      if (dialogOpen || !boardSettled()) { entry.deferred = (entry.deferred || 0) + 1; await sleep(GUARD_REWARD.retry * 1000); continue; }
      const wait = lastGuardRewardAt + GUARD_REWARD.gap * 1000 - performance.now();
      if (wait > 0) { await sleep(wait); continue; }
      break;
    }
    lastGuardRewardAt = performance.now();
    const r = guardReward();
    rec.reward = r;
    entry.at = performance.now();
    entry.state = r ? 'done' : 'skipped';
    entry.result = r;
  }
  function monsterHit(m, i, atk, sk, hitNo = 0, hitCount = 1) {
    const pierce = pierceOf(m);
    const def = pierce ? 0 : playerDef, eva = playerEva;
    const roll = rng();
    const rec = { monster: monsterName(m, i), atk, def, playerDef, pierce, eva, roll, missed: roll < eva, damage: 0, healed: 0, skill: sk ? sk.name : null, hitNo: hitNo + 1, hitCount };
    if (rec.missed) {
      rec.healed = guardHeal();
      playerHitText(rec.healed ? `閃避！+${rec.healed}` : '閃避！', 'evade'); // 面板中央大字（滿血沒回到血就不顯示 +N）
      sfx('evade'); // 第一百零六節起：閃避不再生成 4 連道具
    } else {
      // 傷害 = 攻擊 − 防禦；≤ 0 視為格擋，不扣血（使用者指定，原本最少扣 1）
      rec.damage = Math.max(0, atk - def);
      rec.blocked = rec.damage === 0;
      const before = playerHp;
      playerHp = Math.max(0, playerHp - rec.damage);
      rec.shown = before - playerHp; // 顯示的數字 = 實際扣掉的血量（減傷後）
      if (rec.blocked) {
        rec.healed = guardHeal();
        playerHitText(rec.healed ? `格擋！+${rec.healed}` : '格擋！', 'block');
        sfx('orbHit', { kind: 'defense', amount: 0 }); // 防禦音效，不播受傷音效、不閃紅（第一百零六節起：格擋不再生成 4 連道具）
      } else {
        playerHitText(`-${rec.shown}`, 'hit');
        sfx('playerHit', { damage: rec.damage });
        document.body.classList.add('player-hit');
        clearTimeout(hitTimer);
        hitTimer = setTimeout(() => document.body.classList.remove('player-hit'), 400);
        if (rec.shown > 0) queueGuardReward(rec); // 第一百零六節：這一段攻擊實際扣到血（≥1）→ 延遲 0.8 秒生成 4 連道具（每一段各算一次）
      }
    }
    rec.hpAfter = playerHp;
    lastAttacks.push(rec);
    if (debug) {
      logLine(`👹 ${rec.monster} ${sk ? `「${sk.name}」` : '攻擊'}（攻擊力 ${atk}）：` + (rec.missed
        ? `被迴避了！（迴避率 ${Math.round(eva * 100)}%），回血 +${rec.healed}，玩家血量 ${playerHp}/${CONFIG.player.hp}`
        : rec.blocked ? `被格擋了！（${atk} − 防禦 ${def} ≤ 0），回血 +${rec.healed}，玩家血量 ${playerHp}/${CONFIG.player.hp}` : `命中，造成 ${rec.damage} 傷害（${atk} − 防禦 ${def}），玩家血量 ${playerHp}/${CONFIG.player.hp}`));
    }
    updateHud();
  }

  // 依關卡的星級門檻（lv.stars = [三星秒數, 二星秒數]）換算星數。通關判定與上方的即時預覽共用這一條規則。
  function starsForTime(lv, t) {
    const [t3, t2] = lv.stars;
    return t <= t3 ? 3 : t <= t2 ? 2 : 1;
  }

  // ---------- 計時器旁的即時星級預覽（只改畫面，不碰存檔與通關結果） ----------
  let previewStars = null, previewToken = 0;
  function setStarPreview(n) {
    if (n === previewStars) return;
    const els = $('starPreview').children;
    for (let i = 0; i < els.length; i++) {
      const on = i < n, wasOn = previewStars != null && i < previewStars;
      els[i].classList.toggle('off', !on);
      if (on && !wasOn) popStar(els[i]); // 新亮起的星星：放大閃光
    }
    previewStars = n; // 變暗的星星由 CSS transition 慢慢降低亮度
  }
  function popStar(el) {
    el.classList.remove('pop');
    void el.offsetWidth; // 重新觸發動畫
    el.classList.add('pop');
  }
  // 通關：依最終星數一顆顆點亮
  function starPreviewWin(stars) {
    const token = ++previewToken;
    const els = $('starPreview').children;
    for (const el of els) { el.classList.add('off'); el.classList.remove('pop'); }
    previewStars = 0;
    for (let i = 0; i < stars; i++) {
      setTimeout(() => {
        if (token !== previewToken) return; // 已經換關或重開
        els[i].classList.remove('off');
        popStar(els[i]);
        previewStars = i + 1;
      }, 350 + i * 380);
    }
  }
  function resetStarPreview() {
    previewToken++;
    previewStars = null;
    setStarPreview(3);
  }

  // 通關金幣【已定案】：首次通關給 firstClear；之後 = firstClear × replayPct × replayCoef[min(通關次數 − 1, 最後一格)]。和時間、星數無關。
  const clearsOf = (id) => (save && save.clears[id]) || 0;
  const rewardCoef = (id) => { const n = clearsOf(id), c = CONFIG.reward.replayCoef; return n === 0 ? 1 : c[Math.min(n - 1, c.length - 1)]; };
  const clearReward = (lv) => clearsOf(lv.id) === 0 ? lv.firstClear : Math.round(lv.firstClear * CONFIG.reward.replayPct * rewardCoef(lv.id));

  function win() {
    elapsed = killTime != null ? killTime : (performance.now() - levelStart) / 1000;
    const lv = LEVELS[levelIndex];
    const [t3, t2] = lv.stars; // 結算畫面顯示門檻用
    const stars = starsForTime(lv, elapsed);
    starPreviewWin(stars);
    const first = clearsOf(lv.id) === 0;
    const reward = clearReward(lv); // 首次通關固定；重玩依該關通關次數遞減（不看時間與星數）
    flushBags(); // 保險：正常流程在這之前已收完
    const lucky = levelLucky; // 幸運金幣袋已收進金幣欄（第一百零八節）
    coins += reward; // 第一百一十七節：怪物受傷掉落的金幣已在飛到金幣欄時入帳（levelCoins 只是結算顯示）
    save.clears[lv.id] = clearsOf(lv.id) + 1;
    // 最佳紀錄：星數取最高、時間取最短（星數不重複累加）
    const chaptersBefore = unlockBaseline || CONFIG.chapters.map((c, i) => chapterUnlocked(i)); // 救援戰在演出時就記下救出，所以用救出前的解鎖狀態
    unlockBaseline = null;
    const prev = save.best[lv.id];
    const newStars = !prev || stars > prev.stars, newTime = !prev || elapsed < prev.time;
    save.best[lv.id] = { stars: Math.max(prev ? prev.stars : 0, stars), time: Math.min(prev ? prev.time : Infinity, elapsed) };
    saveGame();
    updateHud();
    const unlockedNow = CONFIG.chapters.filter((c, i) => !chaptersBefore[i] && chapterUnlocked(i)).map((c) => c.name);
    const next = nextLevelInfo();
    const lastInChapter = lv.indexInChapter === CONFIG.chapters[lv.chapterIndex].levels.length - 1;
    // ---- 結算面板文字（DESIGN.md 第五十一節）：只改呈現方式，金額都是上面原本的計算結果 ----
    // 附加訊息：每則一行；major = 重要成就（較醒目），其餘小字。只放這一場真的發生、程式能可靠判斷的事件。
    const notes = [];
    const note = (text, major = false) => notes.push(`<div class="rp-note${major ? ' major' : ''}">${text}</div>`);
    if (lv.final) note(`🏆 救出所有兄弟、打倒鯊魚王！<br><b>海洋三消大冒險・全劇終</b>${prev ? '' : '<br>感謝遊玩！可以重玩各關卡挑戰三星。'}`, true);
    if (rescueFirst) note(`🐬 救出${rescueFirst.name}！永久獲得「${rescueFirst.abilityName}」：四連道具被消除時，額外獲得 4 隻${CONFIG.creatures[rescueFirst.ability].name}的${rescueFirst.abilityText}`, true);
    if (unlockedNow.length) note(`🎉 ${unlockedNow.join('、')}解鎖了！`, true);
    if (first) note('首次通關！');
    if (stars === 3) note('獲得三星評價！');
    if (lucky) note('發現幸運金幣袋！');
    if (levelGold > 0) note('金海豚帶來額外金幣！');
    if (prev && newStars) note('最佳星數更新！');
    if (prev && newTime) note('最佳時間更新！');
    if (next.msg && !lv.final) note(next.msg); // 下一章還沒解鎖的提示；全破時改顯示全劇終說明
    const total = reward + levelCoins + levelBag + levelGold; // 第一百零八節：金幣袋已入帳，只是合計顯示；怪物受傷掉落也已入帳（第一百一十七節）； 金海豚已在撞擊時入帳，這裡只是合計顯示（製作人指定算進合計）
    const row = (label, value, extra = '') => `<div class="rp-row"><span class="rp-label">${label}${extra}</span><span class="rp-val">+${value} 金幣</span></div>`;
    showOverlay(lv.final ? '全劇終' : lastInChapter ? `${lv.chapter}完成！` : '過關！', '★'.repeat(stars) + '☆'.repeat(3 - stars),
      `<div class="rp-time">通關時間 <b>${fmtTime(elapsed)}</b><small>三星 ${fmtTime(t3)} 內 · 二星 ${fmtTime(t2)} 內</small></div>` +
      `<div class="rp-rows">` +
        row(first ? '首次通關獎勵' : '通關獎勵', reward) +
        (levelCoins > 0 ? row('怪物掉落', levelCoins, '<span class="rp-tag">已入帳</span>') : row('怪物掉落', levelCoins)) + // 第一百一十七節：已在戰鬥中入帳
        (levelBag > 0 ? row('擊倒金幣袋', levelBag, `<span class="rp-tag">${lucky ? '含幸運金幣袋・' : ''}已入帳</span>`) : '') +
        (levelGold > 0 ? row('金海豚召喚', levelGold, '<span class="rp-tag">已入帳</span>') : '') +
      `</div>` +
      `<div class="rp-total">本次共獲得 <b>${total}</b> 金幣</div>` +
      `<div class="rp-clears">本關已通關 ${clearsOf(lv.id)} 次</div>` +
      (notes.length ? `<div class="rp-notes">${notes.join('')}</div>` : ''),
      // 按鈕：一般關卡「下一關」、每章最後一關「下一章」、最終關 7-7 不顯示（沿用原本的 nextLevelInfo 與轉場流程）
      { next: next.index >= 0 && !lv.final, nextLabel: lastInChapter ? '下一章' : '下一關', again: '重玩本關' });
    music(null); // 結算畫面：停背景音樂，讓過關音效清楚
    sfx('win', { stars: 0 }); // 過關開場音；每顆星的音效由頒獎動畫逐顆播放
    playStarAward(stars);
    if (unlockedNow.length) sfx('unlock');
    lastResult = { result: 'win', stars, time: elapsed, reward, first, clears: clearsOf(lv.id), levelCoins, bagCoins: levelBag, lucky, golden: levelGold, total, next: next.index >= 0 ? LEVELS[next.index].id : null, unlocked: unlockedNow, ending: !!lv.final };
  }

  function lose() {
    flushBags(); // 第一百零八節：地上的金幣袋直接入帳（失敗也保留）
    elapsed = (performance.now() - levelStart) / 1000;
    const left = monsters.reduce((s, m) => s + m.hp, 0), total = monsters.reduce((s, m) => s + m.maxHp, 0);
    saveGame();
    showOverlay('被打倒了…', '', `撐了 ${fmtTime(elapsed)}<br>怪物剩餘血量 ${left} / ${total}<br>多消海龜加防禦、章魚加迴避，或回主選單升級生物再挑戰！`,
      { next: false, again: '再試一次' });
    music(null);
    sfx('lose');
    lastResult = { result: 'lose', time: elapsed };
  }

  // ======================= 存檔、主選單、升級商店 =======================
  const SAVE_KEY = 'oceanMatch3.save.v1';
  const SHOP_ORDER = ['fish', 'star', 'crab', 'turtle', 'jelly', 'octopus'];
  let save = null;

  function defaultSave() {
    // tutorials：看過的新手教學；story：看過的劇情（都只記 true，看過就不再出現）
    // clears：各關通關次數（決定首次通關／重玩獎勵；清除存檔時保留，見 resetSave）
    return { coins: 0, levels: Object.fromEntries(Object.keys(CONFIG.creatures).map((k) => [k, 1])), best: {}, chapters: [0], unlockAll: false, tutorials: {}, story: {}, rescued: {}, clears: {}, codex: {} };
  }
  // localStorage 可能被停用（無痕視窗等），讀寫都包 try/catch，失敗就只存在記憶體
  function loadSave() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e) { s = null; }
    save = Object.assign(defaultSave(), s || {});
    save.levels = Object.assign(defaultSave().levels, save.levels || {});
    save.tutorials = save.tutorials || {}; // 舊存檔沒有這兩欄：補上空的
    save.story = save.story || {};
    save.rescued = save.rescued || {}; // 救出的兄弟（永久能力）
    save.clears = save.clears || {};
    save.codex = save.codex || {}; // 海洋生物圖鑑（第五十九節）：{ 種類: { seen, firstLevel, firstAt, unlocked, claimed } }
    if (!save.clearsV1) { // 數值企劃 v1.0 以前的存檔：有最佳紀錄的關卡已經領過通關金幣，通關次數至少算 1 次（之後不再給首通），只做一次
      for (const id of Object.keys(save.best)) save.clears[id] = Math.max(save.clears[id] || 0, 1);
      save.clearsV1 = true;
    }
    if (!save.ch1x7) { // 第 1 章擴充成 7 關：舊存檔的 1-3（頭目關）紀錄搬到 1-7，只做一次
      if (save.best['1-3'] && !save.best['1-7']) { save.best['1-7'] = save.best['1-3']; delete save.best['1-3']; }
      save.ch1x7 = true;
    }
    if (!save.ch2x7) { // 第 2 章擴充成 7 關：舊存檔的 2-3（頭目關）紀錄搬到 2-7，只做一次
      if (save.best['2-3'] && !save.best['2-7']) { save.best['2-7'] = save.best['2-3']; delete save.best['2-3']; }
      save.ch2x7 = true;
    }
    if (!save.ch3x7) { // 第 3 章擴充成 7 關：舊存檔的 3-3（救援小Ｑ頭目關）紀錄與劇情紀錄搬到 3-7，只做一次（救出小Ｑ的紀錄不受影響）
      if (save.best['3-3'] && !save.best['3-7']) { save.best['3-7'] = save.best['3-3']; delete save.best['3-3']; }
      if (save.story['3-3'] && !save.story['3-7']) { save.story['3-7'] = save.story['3-3']; delete save.story['3-3']; }
      save.ch3x7 = true;
    }
    if (!save.ch4x7) { // 第 4 章擴充成 7 關：舊存檔的 4-3（頭目關）紀錄搬到 4-7，只做一次
      if (save.best['4-3'] && !save.best['4-7']) { save.best['4-7'] = save.best['4-3']; delete save.best['4-3']; }
      save.ch4x7 = true;
    }
    if (!save.ch5x7) { // 第 5 章擴充成 7 關：舊存檔的 5-3（頭目關）紀錄搬到 5-7，只做一次
      if (save.best['5-3'] && !save.best['5-7']) { save.best['5-7'] = save.best['5-3']; delete save.best['5-3']; }
      save.ch5x7 = true;
    }
    if (!save.ch6x7) { // 第 6 章擴充成 7 關：舊存檔的 6-3（救援火箭頭目關）紀錄與劇情紀錄搬到 6-7，只做一次（救出火箭的紀錄不受影響）
      if (save.best['6-3'] && !save.best['6-7']) { save.best['6-7'] = save.best['6-3']; delete save.best['6-3']; }
      if (save.story['6-3'] && !save.story['6-7']) { save.story['6-7'] = save.story['6-3']; delete save.story['6-3']; }
      save.ch6x7 = true;
    }
    if (!save.ch7x7) { // 第 7 章擴充成 7 關：舊存檔的 7-3（鯊魚王）紀錄與劇情紀錄搬到 7-7，只做一次
      if (save.best['7-3'] && !save.best['7-7']) { save.best['7-7'] = save.best['7-3']; delete save.best['7-3']; }
      if (save.story['7-3'] && !save.story['7-7']) { save.story['7-7'] = save.story['7-3']; delete save.story['7-3']; }
      save.ch7x7 = true;
    }
    applySave();
  }
  function applySave() {
    coins = save.coins;
    for (const [k, cr] of Object.entries(CONFIG.creatures))
      cr.level = Math.max(1, Math.min(cr.levels.length, save.levels[k] || 1));
  }
  function saveGame() {
    save.coins = coins;
    for (const [k, cr] of Object.entries(CONFIG.creatures)) save.levels[k] = cr.level;
    // 已解鎖章節：星數夠了就解鎖，解鎖後不會再鎖回去
    CONFIG.chapters.forEach((ch, i) => { if (chapterReqMet(i) && !save.chapters.includes(i)) save.chapters.push(i); });
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* 無法存檔時照常遊玩 */ }
  }

  const totalStars = () => Object.values(save.best).reduce((s, b) => s + (b.stars || 0), 0);
  // 章節解鎖條件：總星數夠，且（若有 needRescue）已救出該兄弟
  const chapterReqMet = (ci) => { const ch = CONFIG.chapters[ci]; return ch.req <= totalStars() && (!ch.needRescue || !!save.rescued[ch.needRescue]); };
  const chapterReqText = (ch) => `需要 ${ch.req} ★${ch.needRescue ? `並救出${CONFIG.rescue[ch.needRescue].name}` : ''}`;
  const chapterUnlocked = (ci) => save.unlockAll || chapterReqMet(ci) || save.chapters.includes(ci);
  // 關卡開放：章節已解鎖，且同一章內前一關已通關
  function levelUnlocked(i) {
    const lv = LEVELS[i];
    if (!chapterUnlocked(lv.chapterIndex)) return false;
    if (save.unlockAll || lv.indexInChapter === 0) return true;
    return !!save.best[LEVELS[i - 1].id];
  }

  function showScreen(name) {
    if (name !== 'menu' && document.body.classList.contains('screen-menu')) menuPosSave(); // 離開主選單：記下瀏覽位置（第六十五節）
    document.body.classList.toggle('screen-menu', name === 'menu');
    document.body.classList.toggle('screen-game', name === 'game');
    $('menuScreen').hidden = name !== 'menu';
    $('gameScreen').hidden = name !== 'game';
    menuBgScroll();
  }

  // 主選單海底背景輕微捲動（第六十一節）：視窗捲動進度 0～1 寫到 .page-bg 的 --menu-scroll，
  // CSS 依此把背景往上移最多 24px（style.css body.screen-menu > .page-bg）。只在主選單、每格最多更新一次。
  let menuBgRaf = 0;
  function menuBgScroll() {
    if (menuBgRaf) return;
    menuBgRaf = requestAnimationFrame(() => {
      menuBgRaf = 0;
      const bg = document.querySelector('.page-bg');
      if (!bg || !document.body.classList.contains('screen-menu')) return;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      // 第九十三節：支援合成器視差（FG_SDA）時背景捲動由 CSS 捲動時間軸處理，這裡不再每格寫入
      if (!AB.has('nobg') && !FG_SDA) bg.style.setProperty('--menu-scroll', p.toFixed(4));
      if (FG_RNG && FG_SDA && max !== fgMaxSet) { // 第九十四節 A/B：視差範圍＝0～可捲動最大值時，終點位移要用同一個最大值
        fgMaxSet = max; for (const fb of document.querySelectorAll('.fg-bubbles')) fb.style.setProperty('--fgmax', Math.max(0, max) + 'px'); // 前景（近景）與後景（中、遠景）兩個容器都要寫
      }
      panelFocusUpdate(max);
      fgLanes();
      fgWorldUpdate();
    });
  }

  // 主頁面前景泡泡（第七十節）：移動完全交給 CSS 動畫（顯示卡處理，不佔主執行緒）。
  //   程式只做一件事：面板跑道（有 --px）的泡泡，水平位置＝主選單面板欄位（.app）左緣＋欄寬×px，一定從面板前方經過；只在尺寸改變時重算。
  let fgLaneKey = '';
  function fgLanes() {
    if (!document.body.classList.contains('screen-menu')) return;
    const app = document.querySelector('.app');
    if (!app) return;
    const vw = document.documentElement.clientWidth;
    const r = app.getBoundingClientRect(), key = Math.round(r.left) + '|' + Math.round(r.width) + '|' + vw;
    if (key === fgLaneKey) return;
    fgLaneKey = key;
    for (const el of document.querySelectorAll('.fg-bubble')) {
      const cs = el.style, px = cs.getPropertyValue('--px').trim();
      // 兩側跑道（第八十一節）：--sl／--sr＝面板左側／右側空白寬度的比例（0＝視窗邊緣／面板邊緣，1＝另一邊）
      const sl = cs.getPropertyValue('--sl').trim(), sr = cs.getPropertyValue('--sr').trim();
      let x = null;
      if (px !== '') x = r.left + r.width * parseFloat(px);
      else if (sl !== '') x = Math.max(0, r.left) * parseFloat(sl);
      else if (sr !== '') x = r.right + Math.max(0, vw - r.right) * parseFloat(sr);
      if (x !== null) el.style.left = x.toFixed(0) + 'px';
    }
  }

  // 泡泡自然擺動（第八十三節）：每顆泡泡在載入時隨機決定自己的擺動參數（之後不再改，不會每格亂跳）。
  //   水平位移＝三組平滑往返擺動相加：主擺動 a1／p1、快的小擺動 a2／p2、慢的漂移 a3／p3。
  //   週期是上浮時間 --t 乘上不同的隨機比例（彼此不成整數比）→ 合起來不重複、不規則；每顆週期與相位不同 → 不會同步。
  //   幅度以各層原本的 --sw（近 14～18、中 8～10、遠 4～5px）為準，三組合計最大約 1.1 倍；初始方向隨機（幅度取正或負）。
  //   上浮本身（fgRise，等速、一直往上）完全不動，所以速度比例 1.5：1：0.45 和世界座標視差（第七十八節）都不受影響。
  const FG_WOBBLE = { a1: [0.45, 0.6], a2: [0.2, 0.32], a3: [0.15, 0.28], p1: [0.24, 0.36], p2: [0.11, 0.17], p3: [0.5, 0.75] };
  (function fgWobbleInit() {
    const rnd = ([lo, hi]) => lo + Math.random() * (hi - lo);
    for (const el of document.querySelectorAll('.fg-bubble')) {
      const cs = el.style, sw = parseFloat(cs.getPropertyValue('--sw')) || 6, t = parseFloat(cs.getPropertyValue('--t')) || 30;
      for (const k of ['1', '2', '3']) {
        const amp = sw * rnd(FG_WOBBLE['a' + k]) * (Math.random() < 0.5 ? -1 : 1); // 負值＝先往另一邊
        const per = t * rnd(FG_WOBBLE['p' + k]);
        cs.setProperty('--a' + k, amp.toFixed(2) + 'px');
        cs.setProperty('--p' + k, per.toFixed(2) + 's');
        cs.setProperty('--d' + k, (-Math.random() * per * 2).toFixed(2) + 's'); // 隨機相位（往返一次＝2 個 per）
      }
    }
  })();

  // 前景泡泡世界座標視差（第七十八節，取代第七十七節的「速度反應偏移」）：
  //   每顆泡泡在海洋世界裡沿著一條無限延伸的垂直柱狀軌跡上浮（CSS fgRise 一個循環＝柱子的一段，循環接縫在畫面外、透明度 0）。
  //   頁面捲動＝玩家視角在海中上下移動：視角下移 Δ，深度倍率 k 的泡泡在畫面上相對上移 k×Δ。
  //   作法：不加任何位移，而是把泡泡在自己軌跡上的「位置」前後挪 k×Δ（換算成動畫時間＝k×Δ÷該泡泡上浮速度，改 animation.startTime）。
  //   → 上浮動畫照常進行、不會和 transform 互相覆寫；停止捲動就停止挪動，沒有復位、回彈或衰減；位移量只取決於視角位置，不累加誤差。
  //   背景（.page-bg）是最遠的平面，沿用第六十一節（整段捲動只移 24px，約 0.01）；面板是內容，倍率 1。
  // 近／中／遠 視差倍率（第七十八節，`20261208dz` 起依物理一致）：同一台往下移的相機，畫面位移 ∝ 1／距離；
  //   泡泡實際浮力上升速度相同時，畫面上浮速度也 ∝ 1／距離 → 視差倍率比例＝上浮速度比例 1.5：1：0.45。
  //   整體再乘 0.8：面板（頁面內容，倍率 1）位在近景與中景之間 → 近景在面板前方（1.2 > 1），中、遠景在面板後方，
  //   沒有任何一層和面板等速（企劃書：不可跟著頁面內容等距移動）。
  const FG_WORLD_K = { n: 1.2, m: 0.8, f: 0.36 };
  // 第八十八節：滑動視差分兩步，避免手機上一格一格卡（第八十七節每次捲動都改 --d，手機每次都要重新同步動畫）。
  //   1. 捲動中：只改外層 .fg-bubble 的 transform（位移 T＝−k×視角變化），上浮動畫在中層 <b>，完全不碰 → 和捲動一樣順。
  //   2. 折算：泡泡移到畫面外，或停止捲動 0.2 秒後，把 T 換算成動畫時間點寫進 --d，同時把 T 歸零（位置不變）。
  //      這樣位移不會一直留著，泡泡之後自然循環時也不會在畫面中間冒出來。
  //   泡泡畫面位置＝世界軌跡（動畫時間點）＋T，兩者合起來始終等於「世界位置 − k×視角」。
  //   狀態掛在泡泡元素上：回到主選單動畫重建時，沿用最後的 --d，泡泡的世界位置也延續。
  // 第九十節：滑動視差改由合成器（顯示卡，與頁面捲動同一條執行緒）直接套用。
  //   原因：頁面捲動由合成器處理，一直很順；泡泡位移卻要等主執行緒（JS）每格寫入。手機滑動時主執行緒忙，
  //   一秒只更新十幾次 → 頁面平滑移動、泡泡卻一次跳一兩百 px（一大格一大格）。電腦 CPU 快，看不出來。
  //   作法：CSS 捲動時間軸動畫 fgPar（theme-menu.css）讓外層 translate ＝ −k × scrollY，和捲動同一格更新。
  //   JS 只在回收、換算時寫一次固定位移（transform），平常捲動完全不寫。瀏覽器不支援時退回舊做法（每格由 JS 寫）。
  const AB = new Set((new URLSearchParams(location.search).get('ab') || '').split(',').filter(Boolean)); // 第九十二節 A/B 測試開關
  if (AB.has('all')) ['noloop', 'noglass', 'nobg', 'nobub'].forEach((k) => AB.add(k));
  AB.forEach((k) => document.body.classList.add('ab-' + k));
  // 第九十四節 A/B：泡泡視差的兩種寫法差異（背景已在手機上順、泡泡卻一頓一頓，兩者只差這兩點）
  //   tf＝視差動畫改用 transform（JS 的位移改寫在 translate）；rng＝範圍改用預設的「0～可捲動最大值」；tfrng＝兩者都改（和背景完全相同的做法）
  const FG_TF = AB.has('tf') || AB.has('tfrng'), FG_RNG = AB.has('rng') || AB.has('tfrng');
  let fgMaxSet = -1;
  // 第九十六節：容許手機主執行緒的捲動位置比畫面落後幾次更新（實測模擬：落後 2 次開始有泡泡在畫面內消失、4 次時大量在畫面內冒出；取 6 次留餘量）
  const FG_LAG = 6;
  // 第九十七節（第九十九節改回）：手機（主要指標是觸控，沿用專案既有的 (pointer: coarse) 判斷，與手機音效解鎖相同）停用滑動視差：
  //   泡泡只保留自身的上浮與擺動（CSS 動畫），頁面捲動不再改變泡泡位置，也不回收、不換算。電腦版完全照舊
  const FG_STILL = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  if (FG_STILL) document.body.classList.add('fg-still');
  const FG_SDA = !!(window.CSS && CSS.supports && CSS.supports('animation-timeline: scroll()') && CSS.supports('animation-range: 0px 1px'));
  const fgWorld = new WeakMap(); // 泡泡元素 → { y, T, X, S, d0, off, dms, dur, vh, k, dist, top, s, dxv, an, lead }
  const fgDbg = { scrolls: 0, updates: 0, lastDy: 0, rebases: 0, hist: [] };
  let fgIdleTimer = 0, fgLastY = 0; // fgLastY：視差最後一次處理到的捲動位置
  function fgState(el, y, vh) {
    const cs = el.style;
    let w = fgWorld.get(el);
    if (!w) { // 第一次：以目前視角登記起點（載入時就會跑一次，不必等第一次捲動）
      w = { y, T: 0, X: 0, S: 1, d0: parseFloat(cs.getPropertyValue('--d')) * 1000 || 0, off: 0, dur: parseFloat(cs.getPropertyValue('--t')) * 1000, vh: 0, an: null };
      w.dms = w.d0; // 目前寫在 --d 的延遲（毫秒），由程式自己記，不回頭讀瀏覽器
      w.dxv = parseFloat(cs.getPropertyValue('--dx')) || 0; // 斜向漂移量（vw），第七十五節
      w.k = FG_WORLD_K[el.classList.contains('n') ? 'n' : el.classList.contains('m') ? 'm' : 'f'];
      w.s = parseFloat(cs.getPropertyValue('--s')) || 0;
      w.lead = 0;
      fgWorld.set(el, w);
      if (FG_SDA && y) fgApply(el, w); // 合成器已經套用 −k×scrollY；登記當下要抵銷，讓泡泡維持 CSS 原本的位置
    }
    if (w.vh !== vh) { // 高度改變才重算：一個循環走的垂直距離（同 fgRise 100% 關鍵影格）、起點位置
      const ry = cs.getPropertyValue('--ry').trim(), y0 = cs.getPropertyValue('--y0').trim();
      w.vh = vh;
      w.dist = (ry ? parseFloat(ry) / 100 * vh : vh) + w.s + 40;
      w.top = (y0 ? parseFloat(y0) / 100 : 1) * vh + w.s / 2; // 動畫進度 0 時泡泡中心的畫面高度
    }
    return w;
  }
  // 上浮動畫目前的進度 0～1（拿不到時回傳 null）。第八十九節：用「動畫時間 − 自己記的延遲」計算，
  //   不讀 getComputedTiming()：剛改完 --d、瀏覽器還沒重算樣式時，那裡會回傳舊延遲的進度，造成一次錯誤換算（畫面內跳動）
  function fgProgress(el, w) {
    if (!w.an || w.an.playState === 'idle' || !w.an.effect) {
      const inner = el.firstElementChild;
      w.an = inner && inner.getAnimations ? inner.getAnimations().find(a => a.animationName === 'fgRise') || null : null;
    }
    const ct = w.an ? w.an.currentTime : null;
    if (typeof ct !== 'number' || !(w.dur > 0)) return null;
    const p = ((ct - w.dms) / w.dur) % 1;
    return p < 0 ? p + 1 : p;
  }
  // 外層位移：垂直 T（視差）＋水平 X、縮放 S（換算進度時補償斜向漂移與 fgRise 的 0.94→1.06 縮放，讓位置、大小完全不變）
  //   縮放寫在內層 <i> 的 scale（--fs）：寫在外層會連中層的上浮位移一起放大，位置會偏
  //   第九十節：合成器模式下，畫面上的垂直位移＝這裡寫的 (T + k×w.y) ＋ 合成器的 (−k×目前捲動)。
  //   寫入時用的 w.y 和 T 是同一個時間點的值，所以不管主執行緒慢幾格，合起來都正好是 T 在目前捲動位置的值
  function fgApply(el, w) {
    const ty = w.T + (FG_SDA ? w.k * w.y : 0);
    if (FG_TF) el.style.translate = (ty || w.X) ? w.X.toFixed(1) + 'px ' + ty.toFixed(1) + 'px' : '';
    else el.style.transform = (ty || w.X) ? 'translate3d(' + w.X.toFixed(1) + 'px,' + ty.toFixed(1) + 'px,0)' : '';
    const fs = w.S !== 1 ? w.S.toFixed(4) : '';
    if (fs !== (w.fs || '')) { w.fs = fs; if (fs) el.style.setProperty('--fs', fs); else el.style.removeProperty('--fs'); }
  }
  // 第八十九節：把泡泡移到軌跡上的進度 pNew（0～1），同時位移 T 歸零。進度差換算成動畫時間寫進 --d
  function fgSetProgress(el, w, p, pNew, keep) { // keep：原地換算，補償水平位置與大小
    // 延遲一律換算到 (−週期, 0]：無限循環的動畫差整數個週期位置相同；延遲若變成正數，剛開頁不久時動畫會退回「尚未開始」，泡泡會跳回起點
    let d = (w.d0 - w.off - (pNew - p) * w.dur) % w.dur;
    if (d > 0) d -= w.dur;
    d = Math.round(d); // 寫進 CSS 的是整數毫秒，自己記的也要一樣
    w.off = w.d0 - d;
    w.dms = d;
    w.T = 0;
    if (keep) {
      w.X -= w.dxv / 100 * window.innerWidth * (pNew - p);
      w.S *= (0.94 + 0.12 * p) / (0.94 + 0.12 * pNew);
    } else { w.X = 0; w.S = 1; } // 回收（在畫面外）：回到原本的路線與大小
    el.style.setProperty('--d', (d / 1000).toFixed(3) + 's');
    fgApply(el, w);
    fgDbg.rebases++;
  }
  // 把泡泡中心放到畫面高度 cy：盡量換算成軌跡進度（T 歸零）；軌跡不夠長（超出起點）時，差額留在位移 T
  //   第九十節：目標高度超過軌跡終點（在上緣外、軌跡快走完）時，改放在軌跡中段（0.5），差額留在位移：
  //   否則它很快就循環，循環後整顆往下跳一個週期，剛好落在下緣附近被看到
  function fgPlace(el, w, p, cy, keep) {
    const q = (w.top - cy) / w.dist;
    const pNew = q > 0.97 ? 0.5 : Math.min(0.999, Math.max(0.001, q)); // 不放在 0／1 接縫上，避免進度在 0 與 0.9999 之間誤判
    fgSetProgress(el, w, p, pNew, keep);
    const rest = cy - (w.top - pNew * w.dist);
    if (Math.abs(rest) > 0.5) { w.T = rest; fgApply(el, w); }
  }
  // 整理一顆泡泡（第八十九節）：
  //   出了上緣 → 放到下緣外剛好看不到的位置；出了下緣 → 放到上緣外（回收在畫面外完成，之後隨滑動或上浮從邊緣自然進入）
  //   還在畫面內 → 原地換算（位置完全不變）
  // 舊做法是固定跳一個週期（週期只比螢幕高一點），快速滑動時常常落在畫面內，看起來就是一大格消失又出現
  //   第九十節：合成器模式下，主執行緒寫入時，畫面可能已經又捲了一兩格。回收位置再往外多放「這一格的移動量 × 2」（最多 0.6 個畫面高），
  //   避免泡泡一放上去就已經在畫面內
  //   只回收「正在離開」的泡泡：在上緣外且往上走 → 放到下緣外；在下緣外且往下走 → 放到上緣外。
  //   正在從畫面外靠近的泡泡不動它（只原地換算），讓它自己從邊緣進來。dir：泡泡在畫面上的移動方向（>0 往下，<=0 往上；停手時是自然上浮）
  //   idle：停手後整理。不加額外距離；滑動時放得太遠的泡泡（在下緣外、往上浮）拉回到下緣外剛好看不到處，畫面不會變稀疏
  function fgSettle(el, w, p, dir, idle) {
    const cy = w.top - p * w.dist + w.T, pad = w.s / 2 + 12; // pad：半徑＋光暈與擺動的餘量
    // 第九十六節：手機主執行緒的捲動位置會落後畫面（合成器）幾格。放到對面邊緣外時多留「落後 FG_LAG＋1 次更新」的捲動距離，
    //   否則畫面已經多捲了一段，泡泡會直接出現在畫面裡（原本只留 2 次、最多 0.3 畫面高；現在最多 0.8 畫面高）
    const lead = FG_SDA && !idle ? Math.min(w.vh * 0.8, w.lead * (FG_LAG + 1)) : 0;
    const out = pad + (FG_SDA && !idle ? Math.min(w.vh * 0.8, w.lead * FG_LAG) : 0); // 與 fgWorldUpdate 相同的離場距離（第九十六節）
    if (cy < -out && dir <= 0) fgPlace(el, w, p, w.vh + pad + lead, false);
    else if (cy > w.vh + out && dir > 0) fgPlace(el, w, p, -pad - lead, false);
    else if (idle && cy > w.vh + pad + 2) fgPlace(el, w, p, w.vh + pad, false);
    else fgPlace(el, w, p, cy, true);
  }
  // 動畫循環時泡泡會從「目前位置」跳到「目前位置＋一個週期」：兩個位置任何一個在畫面內，循環就會被看到（突然出現或突然消失），要先處理
  function fgWrapVisible(w, cy) {
    const r = w.s / 2, on = (c) => c - r < w.vh - 1 && c + r > 1;
    return on(cy) || on(cy + w.dist);
  }
  function fgRebaseAll() {
    fgIdleTimer = 0;
    // 第九十節：主執行緒還沒處理到最新的捲動位置（還在滑、或手機主執行緒落後）→ 不算停手，0.2 秒後再看。
    //   否則會用舊的捲動位置計算擺放位置，泡泡會被放進畫面內
    if (Math.abs(window.scrollY - fgLastY) > 0.5) {
      if (document.body.classList.contains('screen-menu')) fgIdleTimer = setTimeout(fgRebaseAll, 200);
      return;
    }
    let left = false;
    for (const el of document.querySelectorAll('.fg-bubble')) {
      const w = fgWorld.get(el);
      if (!w || (!w.T && !w.X && w.S === 1)) continue;
      const p = fgProgress(el, w);
      if (p === null) { left = true; continue; }
      if (w.T && FG_SDA) {
        // 第九十一節：合成器模式下，停手後不再把畫面內泡泡「原地換算」。換算要改正在跑的動畫時間（--d）、外層位移與縮放，
        //   瀏覽器得重建合成器上的動畫，手機上會讓畫面內每顆泡泡在停手後一起輕微抽一下。位移 T 留著沒關係（畫面由合成器算），
        //   只處理看不到的泡泡，以及「動畫循環點會被看到」這種少見情況
        const cy = w.top - p * w.dist + w.T, pad = w.s / 2 + 12;
        if (cy < -pad) fgPlace(el, w, p, w.vh + pad, false);                  // 在上緣外、往上浮走 → 下緣外（看不到）
        else if (cy > w.vh + pad + 2) fgPlace(el, w, p, w.vh + pad, false);   // 滑動時放得太遠 → 拉回下緣外剛好看不到處
        // 循環點會出現在畫面內 → 只有這時才原地換算。判斷範圍＝「下次檢查（0.5 秒後）之前就會循環」：
        //   最短週期 19 秒的最後 3% 只有約 0.57 秒，和 0.5 秒的檢查間隔太接近，手機主執行緒稍慢就可能漏掉
        else if (p > Math.min(0.97, 1 - 800 / w.dur) && fgWrapVisible(w, cy)) fgPlace(el, w, p, cy, true);
      } else if (w.T) fgSettle(el, w, p, -1, true); // 不支援合成器視差的瀏覽器：沿用第八十九節
      else { // 只剩水平／縮放補償：等泡泡自然浮出畫面（上緣外）時再歸零，看不到
        const cy = w.top - p * w.dist, pad = w.s * w.S / 2 + 12;
        if (cy < -pad || cy > w.vh + pad) { w.X = 0; w.S = 1; fgApply(el, w); }
      }
      if (w.T || w.X || w.S !== 1) left = true; // 還有差額或補償 → 0.5 秒後再處理一次，位置不變
    }
    if (left && document.body.classList.contains('screen-menu')) fgIdleTimer = setTimeout(fgRebaseAll, 500);
  }
  function fgWorldUpdate() {
    if (FG_STILL || !document.body.classList.contains('screen-menu') || reduceMotion.matches) return; // 手機不做捲動視差（第九十七、九十九節）
    // 高度用泡泡容器的實際高度（CSS 100lvh＝和關鍵影格裡的 vh 同一個基準），第八十六節
    const box = document.querySelector('.fg-bubbles');
    const y = window.scrollY, vh = box ? box.clientHeight : window.innerHeight;
    if (vh < 100) return; // 視窗高度異常（例如被隱藏）時先不算
    fgDbg.updates++;
    fgLastY = y;
    let moved = false;
    for (const el of document.querySelectorAll('.fg-bubble')) {
      const w = fgState(el, y, vh);
      const dy = y - w.y;
      if (!dy) continue;
      w.y = y;
      fgDbg.lastDy = dy;
      moved = true;
      w.T -= w.k * dy; // 視角下移（dy>0）→ 泡泡相對往上；上移則往下（合成器模式下這只是記帳，畫面由合成器移動）
      w.lead = w.k * Math.abs(dy);
      const p = fgProgress(el, w);
      if (p === null) { if (!FG_SDA) fgApply(el, w); continue; }
      const cy = w.top - p * w.dist + w.T, pad = w.s / 2 + 12, dir = -dy; // dy>0：視角下移，泡泡往上
      // 第九十六節：這裡的 cy 是用主執行緒的捲動位置算的，手機上會比畫面落後幾格 → 要超出邊緣再多「落後 FG_LAG 次更新」的距離才算離開，
      //   否則畫面上還看得到的泡泡會被收走（突然消失）。晚一點回收看不出來（泡泡已在畫面外）
      const out = pad + (FG_SDA ? Math.min(vh * 0.8, w.lead * FG_LAG) : 0);
      // 正在離開畫面 → 回收到對面邊緣外；動畫快跑完一圈（進度 > 0.97）而循環後的位置在畫面內 → 先換算，避免動畫循環時在畫面內跳一個週期
      if ((cy < -out && dir <= 0) || (cy > vh + out && dir > 0) || (p > 0.97 && fgWrapVisible(w, cy))) fgSettle(el, w, p, dir, false);
      else if (!FG_SDA) fgApply(el, w); // 平常只改位移，不碰動畫（第八十八節）；合成器模式下完全不寫
    }
    if (moved) { const now = performance.now(); fgDbg.hist.push([now, Math.abs(fgDbg.lastDy)]); while (fgDbg.hist.length && now - fgDbg.hist[0][0] > 2000) fgDbg.hist.shift(); }
    if (moved) { clearTimeout(fgIdleTimer); fgIdleTimer = setTimeout(fgRebaseAll, 200); } // 停止捲動 0.2 秒後原地換算
  }
  // 第九十二節：手機 A/B 測試開關。只有網址帶 ?ab= 時才生效，平常完全不影響。可用逗號組合：
  //   noloop＝主選單時不畫看不到的棋盤／怪物，也不畫背景剪影；noglass＝卡片不做霧面玻璃；
  //   nobg＝背景層不模糊、不捲動；nobub＝前景泡泡不模糊；all＝以上全部
  //   （AB 本身宣告在 FG_SDA 前面，泡泡視差也要用）
  // 手機診斷（第八十七節）：網址加 ?dbg=1 時在左上角顯示版本、捲動位置、捲動事件與視差更新次數、第一顆泡泡目前的 --d。平常不顯示
  if (/[?&]dbg=1/.test(location.search)) {
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;left:4px;top:4px;z-index:9999;background:rgba(0,0,0,.75);color:#9ff;font:12px/1.4 monospace;padding:4px 6px;border-radius:6px;pointer-events:none;white-space:pre';
    document.body.appendChild(box);
    window.addEventListener('scroll', () => { fgDbg.scrolls++; }, { passive: true });
    const ua = navigator.userAgent, uaShort = ((ua.match(/iPhone|iPad|Android [\d.]+/) || ['PC'])[0]) + ' ' +
      ((ua.match(/CriOS\/\d+|FxiOS\/\d+|EdgA?\/\d+|SamsungBrowser\/\d+|Chrome\/\d+|Version\/[\d.]+(?= .*Safari)|Firefox\/\d+/) || ['?'])[0]);
    let frames = [], longs = [];
    let lastDraw = 0;
    const tick = () => {
      const now = performance.now();
      if (frames.length && now - frames[frames.length - 1] > 25) longs.push(now); // 第九十二節：兩格間隔超過 25ms（掉格）
      while (longs.length && now - longs[0] > 5000) longs.shift();
      frames.push(now); while (frames.length && now - frames[0] > 1000) frames.shift();
      requestAnimationFrame(tick);
      if (now - lastDraw < 250) return; // 第九十一節：診斷文字每 0.25 秒更新一次（原本每格都改文字、讀動畫，會增加主執行緒負擔）
      lastDraw = now;
      const hist = fgDbg.hist.filter(h => now - h[0] < 2000), hz = hist.length / 2, maxDy = hist.reduce((m, h) => Math.max(m, h[1]), 0);
      const b = document.querySelector('.fg-bubble.n'), an = b && b.firstElementChild && b.firstElementChild.getAnimations().find(a => a.animationName === 'fgRise');
      const v = (document.querySelector('script[src*="game.js"]') || {}).src || '';
      box.textContent = 'v=' + v.split('v=')[1] + '\nscrollY=' + Math.round(scrollY) + ' 高=' + (document.querySelector('.fg-bubbles') || {}).clientHeight +
        '\n捲動事件=' + fgDbg.scrolls + ' 視差更新=' + fgDbg.updates + ' 上次dy=' + Math.round(fgDbg.lastDy) + ' 折算=' + fgDbg.rebases +
        '\n近景--d=' + (b ? b.style.getPropertyValue('--d') : '-') + ' 位移=' + (b ? b.style.transform.replace(/translate3d\(0px?, |, 0px?\)/g, '') : '-') + ' 動畫時間=' + (an ? Math.round(an.currentTime) : '-') +
        '\n減少動態=' + reduceMotion.matches + ' 合成器視差=' + (FG_SDA ? '開' : '關(JS每格寫)') + ' ' + uaShort +
        '\n測試開關=' + ([...AB].join(',') || '無') + '｜近5秒掉格 ' + longs.length + ' 次' +
        '\n主執行緒 ' + frames.length + ' 格/秒｜近2秒視差更新 ' + hz.toFixed(1) + ' 次/秒、單次最大捲動 ' + Math.round(maxDy) + 'px';
    };
    tick();
  }




  // 主選單雙層螢光焦點（第六十二節）：
  //   第一焦點＝按鈕（滑鼠指著、可以按的關卡按鈕／購買按鈕）→ .bf-on，冰青色清楚光效。
  //   第二焦點＝面板（章節卡片／升級卡片）→ 同一時間最多一個 .pf-on，薄荷青綠柔和輪廓光；
  //     所屬按鈕被指著時面板加 .pf-dim 降低亮度（保留微光），按鈕永遠比面板亮。
  // 面板焦點（第六十七節 Hover 優先）：滑鼠所在的面板（章節卡片或升級卡片，不論捲到哪裡）＞ 最接近視窗中央的面板 ＞ 底部升級狀態（沒有 Hover 時都不亮）。
  //   滑鼠指著別的面板時，原本的中央焦點面板降到微光（.pf-dim）保留；最底部沒有中央焦點。
  // 按鈕焦點也包含面板外的上方按鈕列（音效／音樂／音量／圖鑑）與「清除存檔」，只在主選單。
  const PANEL_SEL = '#chapterList > .chapter, #shopList > .shop-item';
  const CENTER_SEL = '#chapterList > .chapter'; // 可以成為中央焦點的面板（升級卡片不算）
  const BTN_SEL = '.level-btn:not(:disabled), .buy-btn:not(:disabled), .audio-toggles > .btn:not(:disabled):not(.audio-unlock), #resetSaveBtn';
  let pfOn = null, pfSub = null, pfCenter = null, pfBtn = null, bfOn = null, pfBottom = false, pfMouse = false, pfHover = null;
  // 中央焦點：與視窗中央帶狀區域（band，null＝不限）重疊的面板中，中心最接近畫面中央的；目前的面板有 40px 緩衝
  function pfNearest(sel, band, cur) {
    const mid = window.innerHeight / 2;
    let best = null, bestD = Infinity, curD = Infinity;
    for (const el of document.querySelectorAll(sel)) {
      const r = el.getBoundingClientRect();
      if (r.bottom <= 0 || r.top >= window.innerHeight) continue;
      if (band != null && (r.bottom < mid - band || r.top > mid + band)) continue;
      const d = Math.abs((r.top + r.bottom) / 2 - mid);
      if (el === cur) curD = d;
      if (d < bestD) { best = el; bestD = d; }
    }
    return (cur && cur.isConnected && curD !== Infinity && curD <= bestD + 40) ? cur : best;
  }
  function panelFocusUpdate(max) {
    if (menuRestoring) { // 主選單位置恢復中（第六十五節）：先不亮任何面板，避免捲動途中一路閃過
      if (pfOn) { pfOn.classList.remove('pf-on', 'pf-dim'); pfOn = null; }
      if (pfSub) { pfSub.classList.remove('pf-on', 'pf-dim'); pfSub = null; }
      return;
    }
    const y = window.scrollY;
    // 底部升級狀態：依實際捲動位置判斷；進入 ≤4px、離開 >40px（緩衝，避免邊界反覆切換）
    if (max > 0) pfBottom = pfBottom ? y >= max - 40 : y >= max - 4;
    else pfBottom = false;
    // 重新渲染（例如升級後商店重畫）後，原本指著的按鈕被換掉：用 :hover 找回
    if (pfBtn && (!pfBtn.isConnected || pfBtn.disabled)) pfBtn = pfMouse ? document.querySelector('.level-btn:hover:not(:disabled), .buy-btn:hover:not(:disabled)') : null;
    if (pfHover && !pfHover.isConnected) pfHover = pfMouse ? document.querySelector('#chapterList > .chapter:hover, #shopList > .shop-item:hover') : null;
    const btnPanel = pfBtn ? pfBtn.closest(PANEL_SEL) : null;
    const hoverPanel = pfHover || btnPanel;
    // 中央焦點只看章節卡片：升級卡片不適用中央焦點，只在滑鼠指著時亮（製作人指定，第六十七節）
    if (!pfBottom) pfCenter = pfNearest(CENTER_SEL, window.innerHeight * 0.18, pfCenter);
    // 第六十七節：Hover 最優先，不受捲動位置與底部狀態限制（原本不在底部時，指著升級卡片空白處不會亮）
    let target, sub = null;
    if (hoverPanel) {
      target = hoverPanel;
      if (!pfBottom && pfCenter && pfCenter !== hoverPanel) sub = pfCenter; // 原中央焦點降到微光
    } else {
      target = pfBottom ? null : pfCenter; // 底部、沒有 Hover：都不亮（第六十二節製作人指定）
    }
    for (const el of [pfOn, pfSub]) if (el && el !== target && el !== sub) el.classList.remove('pf-on', 'pf-dim');
    if (target) target.classList.add('pf-on');
    if (sub) sub.classList.add('pf-on', 'pf-dim');
    pfOn = target; pfSub = sub;
    if (pfOn) pfOn.classList.toggle('pf-dim', !!btnPanel && btnPanel === pfOn);
    if (pfBtn !== bfOn) {
      if (bfOn) bfOn.classList.remove('bf-on');
      if (pfBtn) pfBtn.classList.add('bf-on');
      bfOn = pfBtn;
    }
  }
  // 只認滑鼠：觸控點擊不會留下停留狀態；指著面板空白處不算按鈕焦點
  document.querySelector('.app').addEventListener('pointerover', (e) => {
    pfMouse = e.pointerType === 'mouse';
    pfBtn = pfMouse ? e.target.closest(BTN_SEL) : null;
    pfHover = pfMouse ? e.target.closest(PANEL_SEL) : null;
    menuBgScroll();
  });
  // 離開按鈕時清掉（移到停用的按鈕上，部分瀏覽器不會送 pointerover，靠這裡清除）
  document.querySelector('.app').addEventListener('pointerout', (e) => {
    if (pfBtn && pfBtn.contains(e.target) && !(e.relatedTarget && pfBtn.contains(e.relatedTarget))) { pfBtn = null; menuBgScroll(); }
  });
  document.querySelector('.app').addEventListener('pointerleave', () => { pfBtn = null; pfHover = null; menuBgScroll(); });
  window.addEventListener('scroll', menuBgScroll, { passive: true });
  window.addEventListener('resize', menuBgScroll, { passive: true });

  function showMenu() {
    peekEnd(); // 長按查看名稱中切換畫面：立即清除
    if (pauseMode) closePausePanel(); setPaused(false); // 暫停面板一律關掉（第六十三節）
    flushBags(); // 第一百零八節
    bossShadowPrebuild(); // 第一百一十三節
    battleToken++;
    rescueState = null;
    pendingOrbs = [];
    killTime = null;
    over = true;
    busy = false;
    unlockBoard(true);
    $('overlay').classList.remove('show');
    document.body.classList.remove('player-hit');
    saveGame();
    delete document.body.dataset.ch; // 主選單用預設的珊瑚礁背景
    delete document.body.dataset.bg;
    showScreen('menu');
    renderMenu();
    menuPosRestore(); // 回到上次離開主選單時的瀏覽位置（第六十五節）
    music('menu');
    syncAudioButtons();
  }

  // ======================= 主選單瀏覽位置記憶（第六十五節）=======================
  // 主選單的捲動容器就是整個視窗（document）。離開主選單時記下：
  //   y：捲動位置；edge：'top'／'bottom'／null（貼齊頂端或底部就記成邊界，回來一樣貼齊）；
  //   anchor：當時最接近畫面中央的面板（章節卡片／升級卡片）與它離視窗頂端的距離——內容高度改變時用它定位。
  // 只存在記憶體（重新整理或第一次進主選單從最上方開始）。
  let menuPos = null, menuRestoreRaf = 0, menuRestoring = false;
  const docTop = (el) => { let t = 0; for (let e = el; e; e = e.offsetParent) t += e.offsetTop; return t; }; // 版面位置（不受螢光焦點的位移／縮放影響）
  const panelKey = (el) => (el.dataset.ch ? `#chapterList > .chapter[data-ch="${el.dataset.ch}"]` : `#shopList > .shop-item[data-creature="${el.dataset.creature}"]`);
  function menuPosSave() {
    if (menuRestoring) menuRestoreStop(); // 恢復動畫還沒跑完就離開：以目前位置為準
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const y = window.scrollY;
    const el = pfNearest(PANEL_SEL, null, null);
    menuPos = {
      y,
      edge: y <= 4 ? 'top' : max > 0 && y >= max - 4 ? 'bottom' : null,
      anchor: el ? { sel: panelKey(el), top: docTop(el) - y } : null,
    };
  }
  function menuPosTarget() {
    const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    if (!menuPos || menuPos.edge === 'top') return 0;
    if (menuPos.edge === 'bottom') return max;
    let y = menuPos.y;
    const el = menuPos.anchor && document.querySelector(menuPos.anchor.sel);
    if (el) y = docTop(el) - menuPos.anchor.top; // 讓同一個面板回到相同的畫面高度
    return Math.min(max, Math.max(0, Math.round(y)));
  }
  function menuRestoreStop() {
    if (menuRestoreRaf) cancelAnimationFrame(menuRestoreRaf);
    menuRestoreRaf = 0;
    if (menuRestoring) { menuRestoring = false; menuBgScroll(); } // 恢復結束：螢光焦點依目前位置重新判斷
  }
  function menuPosRestore() {
    menuRestoreStop();
    if (!menuPos) return; // 第一次進主選單：維持原本行為
    // 要往下恢復時，從這一刻起就暫停面板螢光，避免回到主選單的第一格畫面先亮起最上方的面板
    if (menuPos.edge !== 'top') { menuRestoring = true; panelFocusUpdate(0); }
    // 內容（章節、商店）在 renderMenu 已經同步建好；等下一格畫面確定排版後再定位，避免被之後的初始化蓋掉
    requestAnimationFrame(() => {
      if ($('menuScreen').hidden) { menuRestoring = false; return; }
      const to = menuPosTarget();
      const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (to <= 4 || reduce) { window.scrollTo(0, to); menuRestoring = false; menuBgScroll(); return; }
      // 平滑恢復：從頂端捲到記錄的位置，0.35～0.7 秒（距離越遠越久），先快後慢；過程中面板螢光暫停，到位後才依位置判斷
      window.scrollTo(0, 0);
      const dur = Math.min(700, 350 + to * 0.15), t0 = performance.now();
      menuRestoring = true;
      const tick = (now) => {
        if (!menuRestoring) return;
        const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
        window.scrollTo(0, Math.round(to * e));
        if (k < 1) menuRestoreRaf = requestAnimationFrame(tick);
        else { menuRestoreRaf = 0; window.scrollTo(0, menuPosTarget()); menuRestoreStop(); } // 最後再對一次位置（排版若有變動）
      };
      menuRestoreRaf = requestAnimationFrame(tick);
    });
  }
  // 玩家自己滑動（滾輪、觸控、鍵盤）時立即停止恢復動畫，不搶捲動
  ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach((ev) => window.addEventListener(ev, () => { if (menuRestoring) menuRestoreStop(); }, { passive: true }));

  // 效能：章節區塊的主題小圖／背景是會動的 SVG；捲到畫面外（上下各留 150px 緩衝）的區塊加上 .offscreen，
  // 暫時拿掉背景圖（style.css），瀏覽器就不用一直更新看不到的動畫；捲回來之前就恢復
  // ---- 關卡按鈕的視覺狀態（深海螢光玻璃風，第六十節）：只影響外觀，不影響解鎖、星數與存檔 ----
  // 另外存一份介面用的小紀錄（不在遊戲存檔裡）：entered = 進過的關卡、announced = 已播過「剛解鎖光波」的關卡。
  // 第一次使用時：已通關的算進過；目前已開放的關卡算已播過光波（舊玩家不會一次爆出一整片光波）。
  const LEVELFX_KEY = 'oceanMatch3.levelfx.v1';
  let levelFx = null;
  function levelFxStore() {
    if (levelFx) return levelFx;
    try { levelFx = JSON.parse(localStorage.getItem(LEVELFX_KEY) || 'null'); } catch (e) { levelFx = null; }
    if (!levelFx || typeof levelFx !== 'object') {
      levelFx = { entered: {}, announced: {} };
      LEVELS.forEach((lv, i) => {
        if (save.best[lv.id] || clearsOf(lv.id)) levelFx.entered[lv.id] = true;
        if (levelUnlocked(i)) levelFx.announced[lv.id] = true;
      });
      levelFxSave();
    }
    levelFx.entered = levelFx.entered || {}; levelFx.announced = levelFx.announced || {};
    return levelFx;
  }
  function levelFxSave() { try { localStorage.setItem(LEVELFX_KEY, JSON.stringify(levelFx)); } catch (e) { /* 存不了就只在這次開啟有效 */ } }
  function levelFxEntered(id) { const f = levelFxStore(); if (!f.entered[id]) { f.entered[id] = true; levelFxSave(); } }
  // 剛解鎖的關卡：按鈕真的出現在畫面上（主選單、沒被捲到看不見）時才播一次光波，播完記下來，不再重播
  let waveObserver = null;
  function levelWaveWatch(btn, id, order) {
    const play = () => {
      const f = levelFxStore();
      if (f.announced[id]) return;
      f.announced[id] = true; levelFxSave();
      btn.style.setProperty('--wave-delay', (order * 0.35).toFixed(2) + 's'); // 同時解鎖好幾關：依序錯開
      btn.classList.add('lv-wave');
      setTimeout(() => btn.classList.remove('lv-wave'), 2600 + order * 350);
    };
    if (!('IntersectionObserver' in window)) { if (!$('menuScreen').hidden) play(); return; }
    if (!waveObserver) waveObserver = new IntersectionObserver((entries) => entries.forEach((en) => {
      if (!en.isIntersecting || $('menuScreen').hidden) return;
      waveObserver.unobserve(en.target);
      if (en.target._wave) en.target._wave();
    }), { threshold: 0.6 });
    btn._wave = play;
    waveObserver.observe(btn);
  }

  // 生物升級標題列固定在畫面上緣時加上霧面底（第六十六節）：標題前的 0 高度標記捲出畫面上緣 = 標題已固定住
  if ('IntersectionObserver' in window && document.querySelector('.shop-sentinel')) {
    const shopHead = document.querySelector('.shop-heading');
    new IntersectionObserver(([en]) => shopHead.classList.toggle('stuck', !en.isIntersecting && en.boundingClientRect.top < (en.rootBounds ? en.rootBounds.top : 0)),
      { rootMargin: '-6px 0px 0px 0px' }).observe(document.querySelector('.shop-sentinel'));
  }

  let chapterObserver = null;
  function renderMenu() {
    if (!chapterObserver && 'IntersectionObserver' in window)
      chapterObserver = new IntersectionObserver((entries) => entries.forEach((en) => en.target.classList.toggle('offscreen', !en.isIntersecting)), { rootMargin: '150px 0px' });
    if (chapterObserver) chapterObserver.disconnect();
    if (waveObserver) waveObserver.disconnect();
    const fx = levelFxStore();
    // 唯一焦點：依關卡順序第一個「已開放、還沒通關」的關卡；其他新關卡只有很淡的群體微光
    const focusIdx = LEVELS.findIndex((lv, i) => levelUnlocked(i) && !save.best[lv.id]);
    let newOrder = 0, waveOrder = 0;
    $('menuStars').textContent = totalStars();
    $('menuCoins').textContent = coins;
    const list = $('chapterList');
    list.innerHTML = '';
    CONFIG.chapters.forEach((ch, ci) => {
      const open = chapterUnlocked(ci);
      const box = document.createElement('div');
      box.className = 'chapter' + (open ? '' : ' locked');
      box.dataset.ch = ci + 1; // 章節區塊的專屬背景（style.css .chapter[data-ch]::before）
      if (chapterObserver) chapterObserver.observe(box);
      box.innerHTML = `<div class="chapter-title"></div><div class="chapter-req"></div><div class="chapter-levels"></div>`;
      box.querySelector('.chapter-title').textContent = `${ch.name}　${ch.title || ''}`;
      box.querySelector('.chapter-req').textContent = open ? (ch.req ? `已解鎖（${chapterReqText(ch)}）` : '') : `${chapterReqText(ch)} 解鎖（目前 ${totalStars()} ★）`;
      const row = box.querySelector('.chapter-levels');
      LEVELS.forEach((lv, i) => {
        if (lv.chapterIndex !== ci) return;
        const ok = levelUnlocked(i), best = save.best[lv.id];
        const b = document.createElement('button');
        // 視覺狀態（第六十節）：lv-focus 目前最值得挑戰、lv-new 已開放但還沒進過、lv-open 進過但還沒通關；cleared／locked 沿用原本
        const isNew = ok && !best && !fx.entered[lv.id];
        const vis = !ok ? '' : best ? '' : i === focusIdx ? ' lv-focus' : isNew ? ' lv-new' : ' lv-open';
        b.className = 'level-btn' + (ok ? '' : ' locked') + (best ? ' cleared' : '') + vis + (isNew ? ' is-new' : '');
        b.disabled = !ok;
        b.dataset.level = lv.id;
        b.innerHTML = `<span class="lv-glow" aria-hidden="true"></span><span class="lv-ripple" aria-hidden="true"></span><span class="lv-hex" aria-hidden="true"></span><span class="level-name"></span><span class="level-stars"></span><span class="level-best"></span>`;
        if (isNew) {
          // 群體微光：每顆的呼吸、浮動、波紋起點都錯開（不同步變亮）；每顆新關卡都有同一套動畫，只是起點不同
          const k = newOrder++;
          b.style.setProperty('--lv-d', (-(k * 1.37) % 3.6).toFixed(2) + 's');
          b.style.setProperty('--lv-f', (-(k * 2.11) % 5.2).toFixed(2) + 's');
          b.style.setProperty('--lv-r', (-(k * 1.9) % 4.8).toFixed(2) + 's');
        }
        if (i === focusIdx) b.classList.add('lv-shine'); // 反光掃過只給唯一焦點（同狀態的新關卡表現一致）
        if (ok && !fx.announced[lv.id]) levelWaveWatch(b, lv.id, waveOrder++);
        b.querySelector('.level-name').textContent = lv.id;
        const st = best ? best.stars : 0;
        b.querySelector('.level-stars').textContent = '★'.repeat(st) + '☆'.repeat(3 - st);
        const n = clearsOf(lv.id);
        // 不顯示下一次金幣與係數。分成兩段：窄螢幕時「最佳…」「通關…」各一行，不會只剩「次」掉到下一行（第五十七節）
        if (best) b.title = `最佳 ${fmtTime(best.time)}・通關 ${n} 次`; // 深海螢光風的徽章不放時間與次數，滑鼠停留時看得到
        b.querySelector('.level-best').innerHTML = best ? `<span>最佳 ${fmtTime(best.time)}</span><span class="lb-sep">・</span><span>通關 ${n} 次</span>` : n ? `通關 ${n} 次` : ok ? '尚未通關' : '未開放';
        b.addEventListener('click', () => { if (levelUnlocked(i)) enterLevel(i); });
        row.appendChild(b);
      });
      list.appendChild(box);
    });
    renderShop();
    renderCodexEntry();
  }

  // 商店說明文字：目前數值 → 下一級數值
  function creatureDesc(cr, v) {
    switch (cr.effect) {
      case 'single': return { label: '單體傷害', text: `${v}` };
      case 'aoe': return { label: '範圍傷害', text: `${v} ×${cr.hits} 段` };
      case 'pierce': return { label: '無視防禦傷害', text: `${v}` };
      case 'defense': return { label: '玩家防禦', text: `+${v}` };
      case 'evade': return { label: '玩家迴避', text: `+${Math.round(v * 100)}%` };
      case 'weaken': return { label: '削弱敵方防禦', text: `−${v}` };
    }
    return { label: '', text: `${v}` };
  }

  function renderShop() {
    const list = $('shopList');
    list.innerHTML = '';
    for (const key of SHOP_ORDER) {
      const cr = CONFIG.creatures[key];
      const max = cr.level >= cr.levels.length;
      const cost = max ? 0 : CONFIG.upgradeCost[cr.level - 1];
      const now = creatureDesc(cr, cr.levels[cr.level - 1]);
      const item = document.createElement('div');
      item.className = 'shop-item';
      item.dataset.creature = key;
      item.dataset.lv = cr.level;              // style.css 用來畫等級進度條
      item.dataset.max = cr.levels.length;
      item.innerHTML = `<canvas class="shop-icon" width="56" height="56"></canvas><div class="shop-info"><div class="shop-name"></div><div class="shop-lv"></div><div class="shop-desc"></div></div><button class="buy-btn"></button>`;
      item.querySelector('.shop-name').textContent = cr.name;
      item.querySelector('.shop-lv').textContent = `Lv.${cr.level} / ${cr.levels.length}`;
      item.querySelector('.shop-desc').textContent = max
        ? `${now.label} ${now.text}（已滿級）`
        : `${now.label} ${now.text} → ${creatureDesc(cr, cr.levels[cr.level]).text}`;
      const btn = item.querySelector('.buy-btn');
      btn.textContent = max ? '已滿級' : `${cost} 金幣`;
      btn.disabled = max || coins < cost;
      if (max) btn.classList.add('max');
      btn.addEventListener('click', () => buyUpgrade(key, item));
      // 生物圖示
      const icon = item.querySelector('.shop-icon');
      const color = Art.palette.findIndex((p) => p.animal === key);
      const dpr = window.devicePixelRatio || 1;
      icon.width = icon.height = Math.round(56 * dpr);
      const ictx = icon.getContext('2d');
      ictx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (color >= 0) Art.drawPiece(ictx, color, 'normal', 0, 0, 56, { scale: 1, selected: false, hint: false, time: 0 });
      list.appendChild(item);
    }
    menuBgScroll(); // 面板重畫後重新判斷螢光焦點（第六十二節）
  }

  // ======================= 海洋生物圖鑑（DESIGN.md 第五十九節）=======================
  // 狀態：未遇見（沒有紀錄）→ 已遇見（seen）→ 已解鎖（unlocked + claimed，領取解鎖金幣，只能一次）
  const codexRec = (type) => save.codex[type] || null;
  const codexTier = (type) => CODEX.rarity[type] || 'normal';
  const codexReward = (type) => CODEX.tiers[codexTier(type)].reward; // null = 金額待確認
  const codexName = (type) => (Art.MONSTERS && Art.MONSTERS[type] && Art.MONSTERS[type].name) || MONSTER_NAME[type] || type;
  function codexCounts() {
    let seen = 0, unlocked = 0, ready = 0;
    for (const e of CODEX_LIST) {
      const r = codexRec(e.type);
      if (r && r.seen) seen++;
      if (r && r.unlocked) unlocked++;
      else if (r && r.seen && codexReward(e.type) != null) ready++;
    }
    return { total: CODEX_LIST.length, seen, unlocked, unseen: CODEX_LIST.length - seen, ready };
  }
  // 首次發現：同種類只記一次（同場多隻也一樣），立刻存檔，不等結算；不暫停戰鬥，只跳一個不擋操作的提示
  function codexDiscover(types, levelId) {
    const fresh = [];
    for (const t of new Set(types)) {
      if (!CODEX_LIST.some((e) => e.type === t)) continue;
      const r = save.codex[t] || (save.codex[t] = {});
      if (r.seen) continue;
      r.seen = true; r.firstLevel = levelId; r.firstAt = Date.now();
      fresh.push(t);
    }
    if (!fresh.length) return fresh;
    saveGame();
    codexToast(fresh);
    return fresh;
  }
  let codexToastTimer = null;
  function codexToast(types) {
    let el = $('codexToast');
    if (!el) { el = document.createElement('div'); el.id = 'codexToast'; el.className = 'codex-toast'; el.setAttribute('aria-live', 'polite'); document.body.appendChild(el); }
    el.innerHTML = `<b>📖 發現新的海洋生物！</b><span></span>`;
    el.querySelector('span').textContent = '圖鑑已新增：' + types.map(codexName).join('、');
    el.classList.remove('show');
    clearTimeout(codexToastTimer);
    // 進關卡的泡泡轉場還蓋著畫面：稍等一下再出現，停留約 3 秒
    codexToastTimer = setTimeout(() => {
      el.classList.add('show');
      codexToastTimer = setTimeout(() => el.classList.remove('show'), 3200);
    }, 900);
  }
  // 戰鬥特性：從現有能力設定組出說明（不另外維護一份，能力改了這裡跟著變）
  function codexAbility(type) {
    const out = [];
    const bs = CONFIG.bossSkills[type];
    if (bs) out.push(`<b>${bs.name}</b>：${bs.text.replace(/<br>\s*<small>.*$/, '')}`);
    const m = CONFIG.minions[type] || {};
    const base = CONFIG.enemies[type] || {};
    if (m.fixedDamage) out.push(`每次受到的傷害固定為 <b>${m.fixedDamage}</b>（海豚大合體除外）`);
    if (m.heal) out.push(`不攻擊；定期治療受傷最重的${m.heal.self ? '夥伴（包含自己）' : '夥伴（不含自己）'}，回復最大 HP 的 ${Math.round(m.heal.pct * 100)}%`);
    if (m.jellify) out.push(`不攻擊；倒數結束時把一般方塊變成水母方塊，並讓你 <b>${m.jellify.lockTurns}</b> 回合無法操作`);
    if (m.guard) out.push(`攻擊後治療受傷最重的夥伴（不含自己），回復最大 HP 的 ${Math.round(m.guard.healPct * 100)}%，並讓所有敵人防禦 +${m.guard.defUp}`);
    if (m.lure) out.push('海星的全體攻擊會由牠替同伴承受');
    if (m.pierce) out.push('攻擊<b>無視你的防禦</b>（迴避照常判定）');
    if (m.hits) out.push(`每次攻擊連續 <b>${m.hits}</b> 下`);
    if (base.every === 1) out.push('<b>每一步</b>都會攻擊');
    return out;
  }
  function codexRole(type) {
    if (Art.MONSTERS && Art.MONSTERS[type] && Art.MONSTERS[type].boss) return '頭目';
    const r = (CONFIG.minions[type] || {}).role;
    return r && r !== '未指定' ? r : '';
  }
  // 圖鑑用的怪物圖：用現有怪物美術畫到暫存畫布、裁掉空白後快取；剪影 = 同一張圖填成深色
  const codexArt = {};
  function codexSprite(type, dark) {
    const key = type + (dark ? '|d' : '');
    if (codexArt[key]) return codexArt[key];
    let src = codexArt[type];
    if (!src) {
      const S = 100, box = 320;
      const c = document.createElement('canvas'); c.width = c.height = box;
      const g = c.getContext('2d');
      try { Art.drawMonster(g, type, box / 2, box / 2, S, { time: 0, portrait: true, noShadow: true }); } catch (e) { /* 畫不出來就留白 */ }
      const px = g.getImageData(0, 0, box, box).data;
      let x0 = box, y0 = box, x1 = -1, y1 = -1;
      for (let y = 0; y < box; y++) for (let x = 0; x < box; x++) if (px[(y * box + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 < 0) { x0 = y0 = 0; x1 = y1 = box - 1; }
      src = document.createElement('canvas');
      src.width = x1 - x0 + 1; src.height = y1 - y0 + 1;
      src.getContext('2d').drawImage(c, -x0, -y0);
      codexArt[type] = src;
    }
    if (!dark) return src;
    const d = document.createElement('canvas'); d.width = src.width; d.height = src.height;
    const dg = d.getContext('2d');
    dg.drawImage(src, 0, 0);
    dg.globalCompositeOperation = 'source-in';
    dg.fillStyle = '#04182e';
    dg.fillRect(0, 0, d.width, d.height);
    codexArt[key] = d;
    return d;
  }
  function codexPaint(canvas, type, dark, cssSize) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = canvas.height = Math.round(cssSize * dpr);
    const g = canvas.getContext('2d');
    const img = codexSprite(type, dark);
    const pad = cssSize * 0.08, room = cssSize - pad * 2;
    const k = Math.min(room / img.width, room / img.height);
    const w = img.width * k, h = img.height * k;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.drawImage(img, (cssSize - w) / 2, (cssSize - h) / 2, w, h);
  }
  // 主選單的圖鑑入口：進度＋可解鎖數量
  function renderCodexEntry() {
    const btn = $('codexBtn');
    if (!btn) return;
    const n = codexCounts();
    btn.title = `海洋生物圖鑑：已發現 ${n.seen} / ${n.total}・已解鎖 ${n.unlocked} / ${n.total}`;
    btn.setAttribute('aria-label', btn.title + (n.ready ? `，${n.ready} 種可解鎖` : ''));
    const badge = btn.querySelector('.codex-badge');
    badge.hidden = !n.ready;
    badge.textContent = n.ready ? `${n.ready}` : '';
  }
  let codexDetailType = null;
  let codexListScroll = 0; // 第一百二十二節：進入詳細頁前圖鑑列表的捲動位置（真正捲動的是 .codex-body）；只存在記憶體，不寫存檔
  function openCodex() {
    $('codexPanel').hidden = false;
    document.body.classList.add('codex-open');
    renderCodex();
    codexListScroll = 0; // 每次打開圖鑑仍從最上方開始（和原本相同）
    codexShowDetail(null);
  }
  function closeCodex() {
    $('codexPanel').hidden = true;
    document.body.classList.remove('codex-open');
    codexDetailType = null;
    renderMenu();
  }
  function renderCodex() {
    const n = codexCounts();
    $('codexSeen').textContent = `${n.seen} / ${n.total}`;
    $('codexUnlocked').textContent = `${n.unlocked} / ${n.total}`;
    $('codexUnseen').textContent = `${n.unseen}`;
    $('codexCoins').textContent = coins;
    const grid = $('codexGrid');
    grid.innerHTML = '';
    CONFIG.chapters.forEach((ch, ci) => {
      const list = CODEX_LIST.filter((e) => e.chapterIndex === ci);
      if (!list.length) return;
      const h = document.createElement('div');
      h.className = 'codex-chapter';
      h.textContent = `${ch.name}　${ch.title || ''}`;
      grid.appendChild(h);
      for (const e of list) {
        const r = codexRec(e.type);
        const state = r && r.unlocked ? 'unlocked' : r && r.seen ? 'seen' : 'unseen';
        const b = document.createElement('button');
        b.className = 'codex-card ' + state + (state === 'seen' && codexReward(e.type) != null ? ' ready' : '');
        b.dataset.type = e.type;
        b.innerHTML = `<canvas class="codex-pic"></canvas><span class="codex-name"></span>${state === 'unlocked' ? '<i class="codex-mark" aria-label="已解鎖">✔</i>' : ''}`;
        b.querySelector('.codex-name').textContent = state === 'unseen' ? '？？？' : codexName(e.type);
        b.setAttribute('aria-label', state === 'unseen' ? '尚未遇見' : codexName(e.type));
        codexPaint(b.querySelector('canvas'), e.type, state === 'unseen', 64);
        b.addEventListener('click', () => codexShowDetail(e.type));
        grid.appendChild(b);
      }
    });
  }
  function codexShowDetail(type) {
    const body = $('codexGrid').parentNode; // .codex-body：列表與詳細頁共用的捲動容器
    if (type && !$('codexGrid').hidden) codexListScroll = body.scrollTop; // 第一百二十二節：從列表進詳細頁前記下位置
    codexDetailType = type;
    const det = $('codexDetail');
    $('codexGrid').hidden = !!type;
    det.hidden = !type;
    $('codexFoot').hidden = !type; // 「返回圖鑑」在面板右下角，只在詳細頁顯示（第五十九節）
    // 第一百二十二節：同一個同步步驟裡切換顯示並設定捲動（瀏覽器在畫下一格前才排版），不會先閃到最上方；
    //   列表的圖都是同步畫在固定大小的 canvas 上，沒有延遲載入造成的高度變化
    body.scrollTop = type ? 0 : codexListScroll;
    if (!type) return;
    const e = CODEX_LIST.find((x) => x.type === type);
    const r = codexRec(type);
    const state = r && r.unlocked ? 'unlocked' : r && r.seen ? 'seen' : 'unseen';
    det.className = 'codex-detail ' + state;
    codexPaint($('codexDetailPic'), type, state === 'unseen', 132);
    $('codexDetailName').textContent = state === 'unseen' ? '？？？' : codexName(type);
    const tags = $('codexDetailTags');
    tags.innerHTML = '';
    const info = $('codexDetailInfo');
    info.innerHTML = '';
    const act = $('codexDetailAction');
    act.innerHTML = '';
    if (state === 'unseen') {
      info.innerHTML = '<p class="codex-hint">還沒有遇見這種海洋生物。<br>在冒險中遇到牠，就會記錄到圖鑑裡。</p>';
      return;
    }
    const addTag = (t, cls) => { const s = document.createElement('span'); s.className = 'codex-tag ' + (cls || ''); s.textContent = t; tags.appendChild(s); };
    addTag(CODEX.tiers[codexTier(type)].name, 'tier-' + codexTier(type));
    const role = codexRole(type);
    if (role) addTag(role);
    const ch = CONFIG.chapters[e.chapterIndex];
    const rows = [['棲息海域', `${ch.name}　${ch.title || ''}`], ['首次發現', r.firstLevel ? `關卡 ${r.firstLevel}` : '—']];
    const dl = document.createElement('dl');
    dl.className = 'codex-rows';
    for (const [k, v] of rows) { const dt = document.createElement('dt'); dt.textContent = k; const dd = document.createElement('dd'); dd.textContent = v; dl.append(dt, dd); }
    info.appendChild(dl);
    if (state === 'unlocked') {
      // 介紹文字彈性分行（第五十九節 59.10）：先切成句子（「。！？」之後），全部接在一起排；
      // 再由 codexFlowDesc 量實際排版，只有「接在後面會被拆成兩行、但自己一行放得下」或「接在後面只剩很短一截」的句子才另起一行。原文不變
      const p = document.createElement('p'); p.className = 'codex-desc';
      for (const sent of (CODEX.desc[type] || '').match(/[^。！？!?]+[。！？!?]+[」』）)]*|[^。！？!?]+$/g) || []) {
        const sp = document.createElement('span'); sp.className = 'codex-sent'; sp.textContent = sent.trim(); p.appendChild(sp);
      }
      info.appendChild(p);
      codexFlowDesc(p);
      const ab = codexAbility(type);
      const box = document.createElement('div'); box.className = 'codex-ability';
      box.innerHTML = '<div class="codex-sub">戰鬥特性</div>' + (ab.length ? '<ul>' + ab.map((x) => `<li>${x}</li>`).join('') + '</ul>' : '<p>沒有特殊能力。</p>');
      info.appendChild(box);
      act.innerHTML = '<div class="codex-done">✔ 已解鎖</div>';
      return;
    }
    const p = document.createElement('p'); p.className = 'codex-hint'; p.textContent = '解鎖圖鑑後可以查看完整介紹與戰鬥特性。'; info.appendChild(p);
    const reward = codexReward(type);
    const btn = document.createElement('button');
    btn.className = 'btn primary codex-unlock';
    if (reward == null) { btn.disabled = true; btn.textContent = '解鎖圖鑑（獎勵金額待確認）'; }
    else btn.innerHTML = `解鎖圖鑑　<b>+${reward}</b> 金幣`;
    btn.addEventListener('click', () => codexUnlock(type, btn));
    act.appendChild(btn);
  }
  // 介紹文字彈性分行（第五十九節 59.10）：依目前文字區寬度，逐句檢查第 2 句起是否需要另起一行。
  // 需要另起一行的條件（兩者之一）：
  //   1. 接在前一句後面會被拆成兩行，但這句自己一行就放得下（拆開很可惜）。
  //   2. 接在後面時，第一行只放得下不到 25% 寬度的一小截（尷尬斷行）。
  // 本身就超過一行寬的長句，照常接在後面、由瀏覽器自然換行。視窗大小改變時重算。
  function codexFlowDesc(p) {
    if (!p || !p.isConnected) return;
    p.querySelectorAll('br.codex-br').forEach((b) => b.remove());
    const W = p.clientWidth;
    if (!W) return;
    const sents = p.querySelectorAll('.codex-sent');
    for (let k = 1; k < sents.length; k++) {
      const rects = [...sents[k].getClientRects()].filter((r) => r.width > 0);
      if (rects.length < 2) continue; // 整句在同一行：直接接著
      const total = rects.reduce((a, r) => a + r.width, 0);
      if (total <= W + 1 || rects[0].width < W * 0.25) {
        const br = document.createElement('br'); br.className = 'codex-br';
        sents[k].before(br);
      }
    }
  }
  window.addEventListener('resize', () => { if (!$('codexPanel').hidden && !$('codexDetail').hidden) codexFlowDesc($('codexDetail').querySelector('.codex-desc')); }, { passive: true });

  // 解鎖：先確認還沒領過、先寫入已領取，再發金幣並存檔——連點、重繪、動畫重播都不會重複發放
  function codexUnlock(type, btn) {
    const r = codexRec(type);
    if (!r || !r.seen || r.claimed || r.unlocked) return 0;
    const reward = codexReward(type);
    if (reward == null) return 0;
    r.claimed = true; r.unlocked = true; r.unlockedAt = Date.now();
    coins += reward;
    saveGame();
    if (btn) btn.disabled = true;
    sfx('unlock');
    setTimeout(() => sfx('coin'), 180);
    if (btn && typeof Art.spawnUpgradeEffect === 'function') { const p = pageOf(btn); Art.spawnUpgradeEffect(p.x, p.y, `+${reward} 金幣`); }
    renderCodex();
    codexShowDetail(type);
    const det = $('codexDetail');
    det.classList.remove('just-unlocked'); void det.offsetWidth; det.classList.add('just-unlocked');
    return reward;
  }
  $('codexBtn').addEventListener('click', openCodex);
  $('codexClose').addEventListener('click', closeCodex);
  $('codexBack').addEventListener('click', () => codexShowDetail(null));
  $('codexPanel').addEventListener('click', (ev) => { if (ev.target === $('codexPanel')) closeCodex(); });
  document.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Escape' || $('codexPanel').hidden) return;
    if (codexDetailType) codexShowDetail(null); else closeCodex();
  });

  function buyUpgrade(key, item) {
    const cr = CONFIG.creatures[key];
    if (cr.level >= cr.levels.length) return false;
    const cost = CONFIG.upgradeCost[cr.level - 1];
    if (coins < cost) return false;
    coins -= cost;
    cr.level++;
    saveGame();
    renderMenu();
    sfx('upgrade');
    if (item && typeof Art.spawnUpgradeEffect === 'function') {
      const el = $('shopList').querySelector(`[data-creature="${key}"]`) || item;
      const p = pageOf(el);
      Art.spawnUpgradeEffect(p.x, p.y);
    }
    return true;
  }

  // 第一個還沒開放的下一關（過關畫面的「下一關」按鈕用）
  function nextLevelInfo() {
    const n = levelIndex + 1;
    if (n >= LEVELS.length) return { index: -1, msg: '目前的章節都完成了！' };
    if (levelUnlocked(n)) return { index: n };
    const ch = CONFIG.chapters[LEVELS[n].chapterIndex];
    if (ch.needRescue && !save.rescued[ch.needRescue] && ch.req <= totalStars()) return { index: -1, msg: `${ch.name}要先在救援戰救出${CONFIG.rescue[ch.needRescue].name}才能前往！` };
    return { index: -1, msg: `${ch.name}${chapterReqText(ch)}才能解鎖（目前 ${totalStars()} ★），重玩關卡拿更多星星吧！` };
  }

  // ---------- 血量緩衝層（雙層血條，只影響顯示） ----------
  // 第一百三十四節：玩家回合（從上次怪物攻擊後到下次怪物攻擊前的所有步數）＋怪物攻擊階段期間，兩條緩衝層都停在原位（hold），實際血量照常立即更新；
  // 怪物攻擊階段（含硬控回合）結束、金幣袋全部入帳、停頓 pause 秒後，settleHpBars() 讓玩家血條與怪物總血條同時開始追（dur 秒、ease-out），
  // 期間面板變暗、棋盤鎖定，兩條都追完才往下走；不播任何結算音效。回血超過緩衝層時直接對齊；回血但仍低於緩衝層只改終點。
  // 不在一輪攻防中（hold 為 false）時受擊：立即從目前位置開始追（例如測試直接扣血）。
  // 歷史：delay／dur 0.25／0.6 → 0.4／0.95 → 0.55／1.3 → 0.55／2.0（第一百二十七節）→ 受擊後 3 秒／2.0（第一百二十八節）→ 整輪結算 1.0（第一百二十九節）
  const HP_BUFFER = { pause: 1.0, dur: 1.0, ease: 2 }; // pause：攻防結束到開始結算的停頓秒數（第一百三十二節）；dur：結算追趕秒數；兩者都是企劃書建議的初始值【暫定，待實機調整】；ease：2 次方 ease-out
  const makeBuffer = (v) => ({ shown: v, target: v, from: v, k: 1, hold: false });
  function snapBuffer(b, v) { b.shown = b.target = b.from = v; b.k = 1; }
  function setBuffer(b, v) {
    if (v === b.target) return;
    if (v >= b.shown) { snapBuffer(b, v); return; } // 回血超過緩衝層／換關：直接對齊
    if (v > b.target || b.hold) { b.target = v; return; } // 回血但仍低於緩衝層，或一輪攻防還沒結束：只改終點
    b.from = b.shown; b.k = 0; b.target = v;         // 不在攻防中受擊：從目前位置開始追
  }
  function updateBuffer(b, dt) {
    if (b.hold || b.k >= 1) return;
    b.k = Math.min(1, b.k + dt / HP_BUFFER.dur);
    const e = 1 - Math.pow(1 - b.k, HP_BUFFER.ease); // ease-out（次方越小越平均）
    b.shown = Math.max(b.target, Math.min(b.shown, b.from + (b.target - b.from) * e)); // 只降不升
    if (b.k >= 1) b.shown = b.target;
  }
  let totalHpBuffer = makeBuffer(1);
  let playerHpBuffer = makeBuffer(1); // 第一百二十六節：玩家血條的緩衝層（與敵人總血量條同一套參數）
  const monsterHpRatio = () => {
    const tot = monsters.reduce((a, m) => a + m.maxHp, 0);
    return tot ? monsters.reduce((a, m) => a + Math.max(0, m.hp), 0) / tot : 0;
  };
  const playerHpRatio = () => Math.max(0, playerHp) / CONFIG.player.hp;
  function resetHpBuffers() {
    for (const m of monsters) m.hpBuf = makeBuffer(Math.max(0, m.hp) / m.maxHp);
    totalHpBuffer = makeBuffer(monsterHpRatio()); // 新物件：上一場未播完的停住與動畫一併清掉
    playerHpBuffer = makeBuffer(playerHpRatio());
  }
  // 第一百二十九節：一輪攻防的結算
  function holdHpBuffers() { totalHpBuffer.hold = playerHpBuffer.hold = true; }
  // 第一百三十三節：有沒有實際扣血、等著結算（緩衝層高於實際 HP）
  const needSettle = () => [totalHpBuffer, playerHpBuffer].some((b) => b.shown > b.target + 1e-9);
  function releaseHpBuffers() { // 放開兩條：有落差的從目前位置開始追（不等、不播音效）
    for (const b of [totalHpBuffer, playerHpBuffer]) {
      b.hold = false;
      if (b.shown > b.target + 1e-9) { b.from = b.shown; b.k = 0; } else snapBuffer(b, b.target); // 兩條從目前位置同時起算
    }
  }
  // 兩條同時開始追；dim：結算期間面板變暗（呼叫端負責鎖盤：玩家攻擊中靠 busy、怪物回合靠 boardLocked）。
  // 兩條都沒有扣血 → 不變暗、不播音效、不等待，回傳 false。
  // 等待：看緩衝層本身有沒有在動；暫停時不前進；畫面完全停住（分頁在背景）累積 1.5 秒才放行，避免流程卡死。
  async function settleHpBars(token, dim) {
    const bs = [totalHpBuffer, playerHpBuffer];
    if (bs.every((b) => b.k >= 1 && b.shown <= b.target + 1e-9)) { releaseHpBuffers(); return false; } // 沒有扣血：不停頓、不結算
    if (dim) boardDimTarget = 1;
    // 第一百三十二節：結算前停頓 HP_BUFFER.pause 秒——緩衝層仍停住、不播音效，面板維持變暗、棋盤維持鎖定；遊戲暫停時不計時
    for (let w = 0, last = performance.now(); w < HP_BUFFER.pause * 1000;) {
      await sleep(16);
      if (token !== battleToken) return false;
      const now = performance.now();
      if (!paused) w += Math.min(250, now - last);
      last = now;
    }
    releaseHpBuffers(); // 兩條同時開始追（第一百三十四節：不播任何結算音效）
    let sig = '', stall = 0, last = performance.now();
    while (token === battleToken && bs.some((b) => !b.hold && b.k < 1)) {
      await sleep(16);
      const now = performance.now(), s = bs.map((b) => b.k).join('|');
      if (s !== sig) { sig = s; stall = 0; } else if (!paused) stall += Math.min(250, now - last);
      last = now;
      if (stall > 1500) break;
    }
    return true;
  }
  function updateHpBars(dt) {
    for (const m of monsters) {
      if (!m.hpBuf) m.hpBuf = makeBuffer(Math.max(0, m.hp) / m.maxHp);
      setBuffer(m.hpBuf, Math.max(0, m.hp) / m.maxHp);
      updateBuffer(m.hpBuf, dt);
    }
    const ratio = monsterHpRatio();
    setBuffer(totalHpBuffer, ratio);
    updateBuffer(totalHpBuffer, dt);
    const bar = $('monsterHpBar'), buf = $('monsterHpBuffer');
    const w1 = (ratio * 100).toFixed(2) + '%', w2 = (totalHpBuffer.shown * 100).toFixed(2) + '%';
    if (bar.style.width !== w1) bar.style.width = w1;
    if (buf && buf.style.width !== w2) buf.style.width = w2;
    // 第一百二十六節：玩家緩衝層。回血時跟實際血條一樣用 0.35 秒 CSS 過渡一起上升（不會露出一截黃色）；扣血時每幀由這裡計算
    setBuffer(playerHpBuffer, playerHpRatio());
    updateBuffer(playerHpBuffer, dt);
    const pb = $('playerHpBuffer');
    if (pb) {
      const w3 = (playerHpBuffer.shown * 100).toFixed(2) + '%';
      if (pb.style.width !== w3) {
        const up = parseFloat(pb.style.width || '100') < playerHpBuffer.shown * 100;
        pb.style.transition = up ? 'width ' + PLAYER_HP_ANIM.up + 's ease' : 'none';
        pb.style.width = w3;
      }
    }
  }

  // ---------- 受傷外觀（所有怪物共用）----------
  // 個別 HP 嚴格低於最大 HP 的 50% → 受傷外觀；回到 50% 以上（含剛好 50%）→ 正常。
  // 只有真正跨過門檻才切換（m.wounded 改變），切換時外觀在 WOUND_FADE 秒內漸變（m.woundK 0↔1），同一狀態下再受擊不會重播。
  // 死亡動畫開始後（deadT 有值）凍結，不再切換。只影響外觀，不影響任何數值。
  const WOUND_RATIO = 0.5, WOUND_FADE = 0.25;
  const isWounded = (m) => m.hp < m.maxHp * WOUND_RATIO;
  function updateWound(m, dt) {
    if (m.deadT != null) return;
    const w = isWounded(m);
    if (w !== !!m.wounded) m.wounded = w;
    const target = m.wounded ? 1 : 0;
    const k = m.woundK || 0;
    if (k !== target) m.woundK = target > k ? Math.min(1, k + dt / WOUND_FADE) : Math.max(0, k - dt / WOUND_FADE);
  }

  // 每幀：怪物動畫與怪物區繪製
  function updateMonsters(dt) {
    updateHpBars(dt);
    for (const m of monsters) {
      m.hurt = Math.max(0, m.hurt - dt / 0.35);
      updateWound(m, dt);
      if (m.attackT != null) { m.attackT += dt / (m.attackDur || animDur('attack')); if (m.attackT >= 1) m.attackT = null; }
      if (m.chargeT != null) m.chargeT = Math.min(1, m.chargeT + dt / (m.chargeDur || animDur('warn')));
      if (m.healT != null) m.healT += dt;
      if (m.deadT != null && m.deadT < 1) m.deadT = Math.min(1, m.deadT + dt / deathTotal());
    }
  }

  const uiPass = [];
  // ---------- 章節頭目背景剪影（DESIGN.md 第一百一十一節）----------
  // 自由巡游＋隨機浮現／隱沒（第一百一十二節），在地面線以上活動（第一百一十六節）。對應：每章最後一個 boss 關（X-7）的第一隻怪物 = 該章頭目（7 章是 7-7 鯊魚王）。剪影用 art.js 現有的怪物圖產生（和圖鑑剪影同方法），不另做造型。
  // 只有美術存在（Art.MONSTERS 有這個種類）才畫；沒有就不畫，不會拿別章的頭目代替。
  // 在 art.js 背景底色之後、光束／地形／植物之前畫（drawMonsterBackdrop 的 far），所以一定在怪物、特效、介面之下；不接收任何點擊。
  const BOSS_SHADOW = {
    alpha: 0.22,           // 【暫定】整體透明度（暗色、低調，不搶怪物）；製作人 2026-12-09 要求再淡：0.32 → 0.22
    color: '#020d1f',      // 剪影顏色（深海暗藍）
    blur: 2,               // 預先模糊（px，遠處水中的朦朧感；瀏覽器不支援就不模糊）
    rim: { color: '#bfe6ff', blur: 5, alpha: [0.07, 0.07, 0.07, 0.22, 0.055, 0.18, 0.21] }, // 【暫定】輪廓外圍淡淡的水光（深色背景的章節才看得出輪廓）；alpha 依章節 1～7（跟著本體一起降為約 0.7 倍）
    size: 0.6,             // 【暫定】剪影高度 = 戰鬥畫布高 × size × 遠近倍率（第一百一十四節：0.85 → 0.6，遠景）
    depth: [0.85, 1.05],   // 【暫定】遠近倍率範圍（慢慢靠近／游遠）
    topClip: 0.45,         // 【暫定】往上最多可有 45% 身體超出畫面上緣（局部露出背、頭）
    groundGap: 0.02,       // 【暫定】剪影（含呼吸放大與傾斜）下緣和地面線之間至少留畫布高 2%（第一百一十六節：下界改為地面線）
    speed: 0.035,          // 【暫定】巡游速度（每秒畫布寬的比例，約 18px／秒）
    accel: 0.6,            // 速度跟上目標速度的快慢（越小越慢越柔）
    turnSec: 3,            // 【暫定】左右轉身所需秒數（身體先變窄再翻面，不會瞬間翻轉）
    clip: 0.3,             // 最多有 30% 的身體可以超出畫面（不會整隻跑出去）
    tilt: 0.12,            // 上下游動時身體傾斜的最大弧度
    firstDelay: [0.5, 2.5],// 【暫定】進關後第一次浮現前的等待（秒，下同；都在範圍內隨機）
    fadeIn: [3, 5],        // 【暫定】浮現
    hold: [8, 16],         // 【暫定】停留
    fadeOut: [3, 5.5],     // 【暫定】隱沒
    hidden: [5, 12],       // 【暫定】隱沒後到下次浮現的間隔（隱沒時仍持續巡游）
    breathe: 0.015, breathSec: 9, // 呼吸起伏（±1.5%，9 秒一輪）
    artFace: -1,           // 怪物美術本身朝左（頭在左）；剪影向右游時左右翻轉
    face: {},              // 個別頭目美術朝向和上面不同時填 1／-1
  };
  const bossShadowArt = {};
  function chapterBossType(ch) { // ch：0 起算
    const list = LEVELS.filter((l) => l.chapterIndex === ch && l.boss && l.monsters && l.monsters.length);
    const lv = list.find((l) => l.final) || list[list.length - 1];
    const type = lv && lv.monsters[0].type;
    return type && Art.MONSTERS && Art.MONSTERS[type] ? type : null;
  }
  // 剪影圖：每種頭目、每章只做一次。照戰鬥畫布高度用小尺寸產生（讀像素的成本約為原本 1/8，避免進關卡頓），
  // 本體與輪廓水光事先合成成一張，每幀只畫一次（第一百一十三節）。
  function bossShadowSprite(type, ch) {
    const key = type + '|' + ch + '|' + mh;
    if (bossShadowArt[key] !== undefined) return bossShadowArt[key];
    let out = null;
    try {
      const C = BOSS_SHADOW, S = Math.max(50, Math.min(200, Math.round(mh * 0.55))), box = Math.round(S * 3.2);
      const kb = S / 260; // 模糊半徑跟著尺寸縮放（原本以 S=260 調的）
      const c = document.createElement('canvas'); c.width = c.height = box;
      const g = c.getContext('2d', { willReadFrequently: true });
      Art.drawMonster(g, type, box / 2, box / 2, S, { time: 0, portrait: true, noShadow: true });
      const px = g.getImageData(0, 0, box, box).data;
      let x0 = box, y0 = box, x1 = -1, y1 = -1;
      for (let y = 0; y < box; y++) for (let x = 0; x < box; x++) if (px[(y * box + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 >= 0) {
        const bBody = Math.max(0.5, C.blur * kb * 2.2), bRim = Math.max(1, C.rim.blur * kb * 2.2);
        const pad = Math.ceil(bRim * 3 + 2), W = x1 - x0 + 1 + pad * 2, H = y1 - y0 + 1 + pad * 2;
        const mk = () => { const v = document.createElement('canvas'); v.width = W; v.height = H; return v; };
        out = mk();
        const o = out.getContext('2d');
        const rimRel = Math.min(1, (C.rim.alpha[ch] || 0) / C.alpha); // 輪廓光相對本體的濃度（畫的時候整張乘 alpha）
        if (rimRel > 0) {
          const rim = mk(), r = rim.getContext('2d');
          r.filter = `blur(${bRim}px)`; r.drawImage(c, -x0 + pad, -y0 + pad); r.filter = 'none';
          r.globalCompositeOperation = 'source-in'; r.fillStyle = C.rim.color; r.fillRect(0, 0, W, H);
          r.globalCompositeOperation = 'destination-out'; r.drawImage(c, -x0 + pad, -y0 + pad);
          o.globalAlpha = rimRel; o.drawImage(rim, 0, 0); o.globalAlpha = 1;
        }
        const body = mk(), b = body.getContext('2d');
        b.filter = `blur(${bBody}px)`; b.drawImage(c, -x0 + pad, -y0 + pad); b.filter = 'none';
        b.globalCompositeOperation = 'source-in'; b.fillStyle = C.color; b.fillRect(0, 0, W, H);
        o.drawImage(body, 0, 0);
      }
    } catch (e) { out = null; }
    bossShadowArt[key] = out;
    return out;
  }
  // 在選單閒置時先把 7 章的剪影做好（一次做一章），進關的第一幀就不用再做，避免卡一下
  function bossShadowPrebuild() {
    if (!mh || !window.Art || !Art.drawMonster) return;
    const idle = window.requestIdleCallback || ((f) => setTimeout(f, 200));
    let ch = 0;
    const next = () => {
      if (ch >= 7) return;
      const type = chapterBossType(ch); if (type) bossShadowSprite(type, ch);
      ch++; idle(next, { timeout: 2000 });
    };
    idle(next, { timeout: 2000 });
  }
  let bossShadowInfo = null; // 測試用：最後一次畫的剪影
  let bs = null; // 剪影的巡游狀態；startLevel（換關、重新開始）時清掉
  const bsRnd = (r) => r[0] + Math.random() * (r[1] - r[0]);
  const bsEase = (t) => t * t * (3 - 2 * t);
  function bossShadowReset() { bs = null; }
  function bsPick(b) { // 下一個巡游目標：至少隔 15～30% 畫布寬，避免在小範圍來回
    // 多半沿目前方向繼續游（前方還有空間時），靠近邊緣才轉身，避免來回折返
    const ahead = b.face > 0 ? 0.92 - b.x : b.x - 0.08;
    let tx = 0.5;
    if (ahead > 0.22 && Math.random() < 0.8) tx = b.x + b.face * (0.15 + Math.random() * (ahead - 0.15));
    else for (let n = 0; n < 20; n++) { tx = 0.08 + Math.random() * 0.84; if (Math.abs(tx - b.x) >= 0.3) break; }
    b.tx = tx; b.ty = Math.random(); b.td = bsRnd(BOSS_SHADOW.depth); b.wt = 0; // ty：在上方活動帶內的比例（0 = 最高，1 = 最低）
  }
  function bsInit(ch, type) {
    const face = Math.random() < 0.5 ? 1 : -1;
    bs = { ch, type, x: 0.15 + Math.random() * 0.7, y: null, d: bsRnd(BOSS_SHADOW.depth), vx: 0, vy: 0, face, flipK: face, phase: 'hidden', t: 0, dur: bsRnd(BOSS_SHADOW.firstDelay), a: 0, last: time, cycles: 0 };
    bsPick(bs);
  }
  // 活動範圍（第一百一十六節）：下界 = 背景的實際地面線（art.js 的 GROUND，和畫地面用同一份資料），
  // 取剪影左右寬度範圍內地面的最高點；剪影含呼吸放大、最大傾斜後的下緣，至少高出地面 groundGap。
  // 上緣最多 45% 身體超出畫面；左右最多 30% 超出。全部用畫布比例計算，手機、桌面或尺寸改變都一樣。
  function bsTheme() { const L = LEVELS[levelIndex]; return L.backdrop || L.chapterIndex + 1; }
  function bsBottomLimit(h, xc, dw, w) { // 剪影中心在 xc（畫布比例）時，下緣最低可到的像素
    const half = dw / 2 / w;
    const top = Art.backdropGroundTop ? Art.backdropGroundTop(bsTheme(), xc - half, xc + half) : 0.8;
    return h * (top - BOSS_SHADOW.groundGap);
  }
  function bsBounds(b, w, h, ratio, xc = b.x) { // 依目前大小算中心點可在的範圍（畫布比例）
    const C = BOSS_SHADOW, dh = h * C.size * b.d, dw = dh * ratio;
    const mx = Math.min(0.5, (dw * (0.5 - C.clip)) / w);
    const ext = (dh * (1 + C.breathe)) / 2 + (dw / 2) * Math.sin(C.tilt + 0.03); // 下緣離中心最遠的距離（含呼吸、傾斜）
    const y0 = (dh * (0.5 - C.topClip)) / h, y1 = Math.max(y0, (bsBottomLimit(h, xc, dw, w) - ext) / h);
    return { x0: mx, x1: 1 - mx, y0, y1 };
  }
  function bsStep(b, dt, w, h, ratio) {
    const C = BOSS_SHADOW;
    // 浮現 → 停留 → 隱沒 → 間隔，時間都隨機
    b.t += dt;
    if (b.t >= b.dur) {
      b.t = 0;
      if (b.phase === 'hidden') { b.phase = 'in'; b.dur = bsRnd(C.fadeIn); }
      else if (b.phase === 'in') { b.phase = 'hold'; b.dur = bsRnd(C.hold); }
      else if (b.phase === 'hold') { b.phase = 'out'; b.dur = bsRnd(C.fadeOut); }
      else { b.phase = 'hidden'; b.dur = bsRnd(C.hidden); b.cycles++; }
    }
    const u = Math.min(1, b.t / b.dur);
    b.a = b.phase === 'in' ? bsEase(u) : b.phase === 'hold' ? 1 : b.phase === 'out' ? 1 - bsEase(u) : 0;
    // 巡游（隱沒時也照常游，所以再出現時延續原本的位置）
    const B = bsBounds(b, w, h, ratio);
    if (b.y == null) b.y = B.y0 + Math.random() * (B.y1 - B.y0);
    b.tx = Math.max(B.x0, Math.min(B.x1, b.tx));
    const Bt = bsBounds(b, w, h, ratio, b.tx), ty = Bt.y0 + b.ty * (Bt.y1 - Bt.y0); // 目標高度依目標位置的地面計算
    const dx = (b.tx - b.x) * w, dy = (ty - b.y) * h, dist = Math.hypot(dx, dy);
    if (Math.abs(dx) > 0.07 * w) b.face = dx > 0 ? 1 : -1; // 目標夠遠才決定朝向（接近目標的小幅超過不會轉身）
    b.flipK += Math.sign(b.face - b.flipK) * Math.min(Math.abs(b.face - b.flipK), (2 / C.turnSec) * dt); // 轉身：-1 ↔ 1 慢慢過渡
    const go = Math.max(0, b.flipK * b.face); // 還在轉身時幾乎不前進
    const spd = C.speed * w * Math.min(1, dist / (0.12 * w)) * (0.25 + 0.75 * go);
    const k = Math.min(1, dt * C.accel);
    b.vx += ((dist > 0 ? (dx / dist) * spd : 0) - b.vx) * k;
    b.vy += ((dist > 0 ? (dy / dist) * spd * 0.6 : 0) - b.vy) * k;
    b.x = Math.max(B.x0, Math.min(B.x1, b.x + (b.vx * dt) / w));
    b.y += (b.vy * dt) / h;
    const Bn = bsBounds(b, w, h, ratio); // 移動後依新位置的地面再檢查一次：下緣一定在地面線之上
    b.y = Math.max(Bn.y0, Math.min(Bn.y1, b.y));
    b.d += (b.td - b.d) * Math.min(1, dt * 0.08);
    b.wt += dt;
    if (dist < 0.05 * w || b.wt > 30) bsPick(b);
  }
  function drawBossShadow(ctx, w, h) {
    const ch = LEVELS[levelIndex].chapterIndex;
    // 第一百一十五節：正式頭目關（關卡資料 boss: true，和頭目音樂、紫色血條同一個判斷）完全不畫預告剪影，
    // 也不淡出、不保留巡游狀態；離開後進一般關（含菁英怪關）由 bsInit 重新開始。
    if (LEVELS[levelIndex].boss) { bs = null; bossShadowInfo = { ch: ch + 1, type: null, bossLevel: true, drawn: false }; return; }
    const type = chapterBossType(ch);
    if (!type) { bs = null; bossShadowInfo = { ch: ch + 1, type: null }; return; }
    const img = bossShadowSprite(type, ch);
    if (!img) { bs = null; bossShadowInfo = { ch: ch + 1, type, drawn: false }; return; }
    if (!bs || bs.ch !== ch || bs.type !== type) bsInit(ch, type); // 換章：換成新章頭目、重新開始巡游
    const C = BOSS_SHADOW, ratio = img.width / img.height;
    const dt = Math.max(0, Math.min(0.25, time - bs.last)); bs.last = time;
    bsStep(bs, dt, w, h, ratio);
    const k = 1 + C.breathe * Math.sin((time * Math.PI * 2) / C.breathSec);
    const dh = h * C.size * bs.d * k, dw = dh * ratio;
    const cx = w * bs.x, cy = h * bs.y;
    const pulse = 0.88 + 0.12 * Math.sin((time * Math.PI * 2) / C.breathSec + 0.7);
    const sx = Math.sin((bs.flipK * Math.PI) / 2); // 轉身時寬度先縮窄再展開
    const tiltV = Math.max(-1, Math.min(1, bs.vy / (C.speed * w * 0.6 || 1)));
    bossShadowInfo = { ch: ch + 1, type, phase: bs.phase, a: +bs.a.toFixed(3), x: +bs.x.toFixed(3), y: +bs.y.toFixed(3), face: bs.face, flipK: +bs.flipK.toFixed(2), cx: Math.round(cx), cy: Math.round(cy), dw: Math.round(dw), dh: Math.round(dh), cycles: bs.cycles, drawn: bs.a > 0.002 };
    if (bs.a <= 0.002) return;
    ctx.translate(cx, cy);
    ctx.rotate(tiltV * C.tilt * Math.sign(sx || 1) + 0.03 * Math.sin((time * Math.PI * 2) / 7));
    ctx.scale(sx * (C.face[type] || C.artFace), 1);
    ctx.globalAlpha = C.alpha * pulse * bs.a;
    ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
    bossShadowInfo.alpha = +ctx.globalAlpha.toFixed(3);
  }
  function bossShadowSim(sec, step = 0.1) { // 測試用：用目前畫布大小快轉巡游，回傳取樣
    const ch = LEVELS[levelIndex].chapterIndex, type = chapterBossType(ch), img = type && bossShadowSprite(type, ch);
    if (!img || LEVELS[levelIndex].boss) return null;
    if (!bs || bs.ch !== ch) bsInit(ch, type);
    const out = [];
    for (let t = 0; t < sec; t += step) { bsStep(bs, step, mw, mh, img.width / img.height); const dh = mh * BOSS_SHADOW.size * bs.d; out.push([+bs.x.toFixed(3), +bs.y.toFixed(3), bs.phase, +bs.a.toFixed(2), +bs.flipK.toFixed(2), +bs.d.toFixed(2), Math.round(bs.y * mh - dh / 2), Math.round(bs.y * mh + dh * (1 + BOSS_SHADOW.breathe) / 2 + (dh * img.width / img.height / 2) * Math.sin(BOSS_SHADOW.tilt + 0.03)), Math.round(Art.backdropGroundY(bsTheme(), bs.x) * mh), Math.round(bsBottomLimit(mh, bs.x, dh * img.width / img.height, mw))]); } // 後四項：上緣、最低下緣（含傾斜）、該處地面、下緣上限（px）
    return out;
  }

  function drawMonsters(dt) {
    mctx.clearRect(0, 0, mw, mh);
    if (has('drawMonsterBackdrop')) Art.drawMonsterBackdrop(mctx, mw, mh, time, LEVELS[levelIndex].backdrop || LEVELS[levelIndex].chapterIndex + 1, drawBossShadow); // 每章各自的戰鬥背景；第一百一十一節：章節頭目剪影畫在背景底色之後
    else {
      const g = mctx.createLinearGradient(0, 0, 0, mh);
      g.addColorStop(0, '#0a3d6e'); g.addColorStop(1, '#06264a');
      mctx.fillStyle = g; mctx.fillRect(0, 0, mw, mh);
    }
    monsters.forEach((m, i) => {
      m.peekK = approach(m.peekK || 0, peek.active && peek.mon === m ? 1 : 0, dt / CONFIG.namePeek.fadeSec); // 頭目名牌的查看發光（淡入淡出）
      if (m.deadT != null && (m.deadT >= 1 || m.fallOnLayer)) return; // 死亡動畫結束後移除；往下漂的動畫改在整頁特效層畫
      const L = monsterLayout(i);
      const st = { time, wound: m.woundK || 0, hurt: m.hurt, attack: m.attackT || 0, charge: m.chargeT || 0, dead: m.deadT || 0, deathSeed: m.deathSeed, hpRatio: Math.max(0, m.hp) / m.maxHp, bufferRatio: m.hpBuf ? m.hpBuf.shown : Math.max(0, m.hp) / m.maxHp, countdown: m.countdown, skillNext: skillNext(m), heal: !!healerOf(m), jellify: !!jellifyOf(m), healing: m.healT, defense: curDef(m), baseDefense: m.def + (m.buffDef || 0), buffed: (m.buffDef || 0) > 0, atk: healerOf(m) || jellifyOf(m) ? null : m.atk, atkHits: hitsOf(m), pierce: pierceOf(m), lure: lureOf(m), targeted: targetIndex === i, peek: m.peekK || 0 };
      if (L.hudY != null) Object.assign(st, { hudY: L.hudY, hudSize: L.hudSize, nameY: L.nameY ?? undefined });
      st.nameMaxW = mw / (monsters.length + (rescueOf() ? 1 : 0) + 1) - 4; // 頭目名牌最多占一格寬，相鄰名牌不重疊（第五十七節）
      if (has('drawMonster')) Art.drawMonster(mctx, m.type, L.cx, L.cy, L.sz, { ...st, ui: 'skip' });
      else drawMonsterFallback(m, i, L, st);
      uiPass.push([m, L, st]);
    });
    // 第二輪：所有怪物的頭上 UI 與頭目名牌畫在全部怪物圖之上，不會被相鄰的大型怪物蓋住
    uiPass.sort((a, b) => (a[2].peek > 0) - (b[2].peek > 0)); // 長按查看中的頭目最後畫：完整名牌蓋在相鄰名牌上面
    if (has('drawMonster')) for (const [m, L, st] of uiPass) Art.drawMonster(mctx, m.type, L.cx, L.cy, L.sz, { ...st, ui: 'only' });
    uiPass.length = 0;
    drawRescue(dt);
    if (has('updateAndDrawMonsterEffects')) Art.updateAndDrawMonsterEffects(mctx, dt);
    mctx.save();
    mctx.textAlign = 'center';
    mctx.font = 'bold 18px sans-serif';
    for (let k = fallbackFx.length - 1; k >= 0; k--) {
      const f = fallbackFx[k];
      f.t += dt / 0.9;
      if (f.t >= 1) { fallbackFx.splice(k, 1); continue; }
      mctx.globalAlpha = 1 - f.t;
      mctx.fillStyle = f.color;
      mctx.fillText(f.text, f.x, f.y - f.t * 30);
    }
    mctx.restore();
  }

  // 美術還沒做好怪物時的替代圖形：圓形 + 名稱 + 血條 + 倒數
  function drawMonsterFallback(m, i, L, st) {
    const { cx, sz } = L;
    const cy = L.cy + Math.sin(Math.PI * st.attack) * sz * 0.25 + Math.sin(time * 2 + i) * 3;
    const shake = st.hurt > 0 ? Math.sin(time * 60) * 4 * st.hurt : 0;
    mctx.save();
    mctx.globalAlpha = 1 - st.dead;
    mctx.fillStyle = st.hurt > 0.5 ? '#ffffff' : ({ hermit: '#c77b3c', eel: '#4fd1ff', urchin: '#6b5b95', angler: '#2c3e70' }[m.type] || '#e9b949');
    mctx.beginPath();
    mctx.arc(cx + shake, cy, sz * 0.38 * (1 - st.dead * 0.5), 0, Math.PI * 2);
    mctx.fill();
    mctx.fillStyle = '#fff';
    mctx.textAlign = 'center';
    mctx.font = 'bold 13px sans-serif';
    mctx.fillText(monsterName(m, i), cx, cy + 4);
    const bw = sz * 0.8, by = cy - sz * 0.55;
    mctx.fillStyle = 'rgba(0,0,0,.5)'; mctx.fillRect(cx - bw / 2, by, bw, 6);
    mctx.fillStyle = '#ffd6a0'; mctx.fillRect(cx - bw / 2, by, bw * (st.bufferRatio ?? st.hpRatio), 6);
    mctx.fillStyle = '#ff5d55'; mctx.fillRect(cx - bw / 2, by, bw * st.hpRatio, 6);
    mctx.fillStyle = '#ffe45c';
    mctx.fillText(`⚔ ${st.countdown}${st.defense ? `　🛡 ${st.defense}` : ''}`, cx, cy + sz * 0.6);
    mctx.restore();
  }

  // ---------- 動畫 ----------
  function isSettled() {
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++) {
        const p = board[r][c];
        if (p && (p.x !== c || p.y !== r)) return false;
      }
    return true;
  }
  const waitSettle = () => new Promise((res) => waiters.push(res));

  // 讓一顆方塊用指定時間與緩動，從目前位置移到 pos 那格
  function tweenTo(p, pos, dur, ease) {
    p.tween = { fx: p.x, fy: p.y, tx: pos.c, ty: pos.r, t: 0, dur, ease };
  }

  function approach(v, target, step) {
    if (Math.abs(target - v) <= step) return target;
    return v + Math.sign(target - v) * step;
  }

  function updatePieces(dt) {
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++) {
        const p = board[r][c];
        if (!p) continue;
        if (p.tween) {
          // 交換：照時間跑緩動曲線
          const tw = p.tween;
          tw.t = Math.min(1, tw.t + dt / tw.dur);
          const e = tw.ease(tw.t);
          p.x = tw.fx + (tw.tx - tw.fx) * e;
          p.y = tw.fy + (tw.ty - tw.fy) * e;
          if (tw.t >= 1) { p.x = tw.tx; p.y = tw.ty; p.tween = null; }
        } else if (p.y < r && !p.swapping) {
          // 掉落：重力加速，落地時依速度給一點回彈
          p.x = approach(p.x, c, SWAP_SPEED * dt);
          p.vy += GRAVITY * dt;
          p.y = Math.min(r, p.y + p.vy * dt);
          if (p.y === r) {
            p.bounceAmp = LAND_BOUNCE * Math.min(1, p.vy / 12);
            p.bounceT = 0;
          }
        } else {
          p.x = approach(p.x, c, SWAP_SPEED * dt);
          p.y = approach(p.y, r, SWAP_SPEED * dt);
        }
        if (p.y === r) p.vy = 0;
        if (p.bounceT != null) {
          p.bounceT += dt;
          if (p.bounceT >= LAND_BOUNCE_TIME) p.bounceT = null;
        }
        if (p.rewardT != null) { // 獎勵道具轉變提示計時（第一百零一節），時間到清除標記
          p.rewardT += dt;
          if (p.rewardT >= REWARD_FX_TIME || p.dying) p.rewardT = null;
        }
        if (p.dying) {
          p.dieT += dt;
          p.scale = Math.max(0, 1 - Math.max(0, p.dieT - (clearDelay - CLEAR_SHRINK)) / CLEAR_SHRINK);
        } else if (p.scale < 1) {
          p.scale = Math.min(1, p.scale + dt * 4);
        }
      }
  }

  // 第一百零一節：格擋／閃避獎勵道具的轉變提示（只畫在畫面上，不改方塊資料，也不擋操作）
  // 彈跳：前 REWARD_BOUNCE_TIME 秒放大到 1 + REWARD_BOUNCE 再回到 1
  function rewardBounce(p) {
    if (p.rewardT == null || p.rewardT >= REWARD_BOUNCE_TIME) return 1;
    return 1 + REWARD_BOUNCE * Math.sin(Math.PI * p.rewardT / REWARD_BOUNCE_TIME);
  }
  // 發光外框：快速亮起、再慢慢淡出。畫在面板變暗層之上，怪物回合變暗時也看得清楚；
  // 同時把這顆道具以同樣的淡出比例疊畫一次（不受變暗），淡完就和其他方塊一樣。
  function drawRewardFx() {
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++) {
        const p = board[r][c];
        if (!p || p.rewardT == null || p.dying) continue;
        const u = Math.min(1, p.rewardT / REWARD_FX_TIME);
        const a = u < 0.15 ? u / 0.15 : Math.pow(1 - (u - 0.15) / 0.85, 1.6);
        const x = ox + p.x * cell, y = oy + p.y * cell, k = rewardBounce(p);
        ctx.save();
        ctx.beginPath();
        ctx.rect(ox, oy, cell * COLS, cell * ROWS);
        ctx.clip();
        if (boardDim > 0) {
          ctx.globalAlpha = a * boardDim;
          Art.drawPiece(ctx, p.color, p.kind, x, y, cell, { scale: p.scale * k, selected: false, hint: false, time });
        }
        const inset = cell * (0.5 - 0.47 * k);
        ctx.globalAlpha = a;
        ctx.strokeStyle = '#fff1a8';
        ctx.lineWidth = Math.max(2, cell * 0.06);
        ctx.shadowColor = 'rgba(255,215,90,0.95)';
        ctx.shadowBlur = cell * 0.3;
        ctx.beginPath();
        ctx.roundRect(x + inset, y + inset, cell - inset * 2, cell - inset * 2, cell * 0.18);
        ctx.stroke();
        ctx.restore();
      }
  }
  // 怪物攻擊預警：面板蓋一層暗色與紅色警戒邊框（只畫在畫面上，不改方塊資料）
  function drawBoardDim() {
    const w = cell * COLS, h = cell * ROWS, k = boardDim;
    ctx.save();
    ctx.fillStyle = `rgba(2,10,30,${CONFIG.monsterWarn.dim * k})`;
    ctx.fillRect(ox, oy, w, h);
    const pulse = 0.55 + 0.45 * Math.sin(time * 9);
    ctx.strokeStyle = `rgba(255,70,60,${0.75 * k * pulse})`;
    ctx.lineWidth = 4;
    ctx.shadowColor = 'rgba(255,60,50,0.9)';
    ctx.shadowBlur = 14 * k;
    ctx.strokeRect(ox + 2, oy + 2, w - 4, h - 4);
    ctx.restore();
    if (stunTurns > 0) drawStun(k);
  }
  // 硬控提示：面板中央「水母化硬控中 剩 N 回合」
  function drawStun(k) {
    const x = ox + (cell * COLS) / 2, y = oy + (cell * ROWS) / 2;
    const n = Math.max(stunTurns, 0);
    ctx.save();
    ctx.globalAlpha = k;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fs = Math.max(18, cell * 0.55);
    ctx.font = `900 ${fs}px "Segoe UI", "Microsoft JhengHei", sans-serif`;
    const text = `水母化硬控中　剩 ${n} 回合`;
    const tw = ctx.measureText(text).width + fs * 1.4, th = fs * 1.8;
    ctx.fillStyle = 'rgba(30,60,140,0.85)';
    ctx.beginPath(); ctx.roundRect(x - tw / 2, y - th / 2, tw, th, th / 2); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = '#9fd8ff'; ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(text, x, y + fs * 0.04);
    ctx.restore();
  }

  // ---------- 繪製 ----------
  function draw() {
    ctx.clearRect(0, 0, size, size);
    Art.drawBoard(ctx, ox, oy, cell, ROWS, COLS);

    ctx.save();
    ctx.beginPath();
    ctx.rect(ox, oy, cell * COLS, cell * ROWS);
    ctx.clip();
    if (matchShow) { matchShow.t += lastDt; drawMatchShow(false); }
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++) {
        const p = board[r][c];
        if (!p) continue;
        const isSel = selected && selected.r === r && selected.c === c;
        const isHint = hint && hint.some((h) => h.r === r && h.c === c);
        // 落地回彈只影響畫面位置，不影響邏輯位置
        const hop = p.bounceT != null ? Math.sin(Math.PI * p.bounceT / LAND_BOUNCE_TIME) * p.bounceAmp : 0;
        const showK = matchShow && matchShow.keys.has(r * COLS + c) ? 1 + 0.07 * Math.sin(matchShow.t * 18) : 1; // 組合辨識：輕微脈動
        Art.drawPiece(ctx, p.color, p.kind, ox + p.x * cell, oy + (p.y - hop) * cell, cell,
          { scale: p.scale * showK * rewardBounce(p), selected: isSel, hint: isHint, time });
        if (p.pathMark) { // 兄弟衝刺經過、即將清除：白光閃爍（第四十七節）
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.35 + 0.25 * Math.sin(time * 22);
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(ox + (p.x + 0.5) * cell, oy + (p.y - hop + 0.5) * cell, cell * 0.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    if (matchShow) drawMatchShow(true);
    ctx.restore();

    if (debugGroups.length) drawDebug();
    Art.updateAndDrawEffects(ctx, lastDt, cell);
    if (boardDim > 0) drawBoardDim();
    drawRewardFx();
    drawCombo();

    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i];
      f.t += lastDt / f.dur;
      if (f.t >= 1) { floats.splice(i, 1); continue; }
      if (f.style && has('drawPlayerHitText')) Art.drawPlayerHitText(ctx, f.text, ox + (f.c + 0.5) * cell, oy + (f.r + 0.5) * cell, f.t, cell, f.style);
      else Art.drawFloatText(ctx, f.text, ox + (f.c + 0.5) * cell, oy + (f.r + 0.5) * cell, f.t, cell, f.big);
    }
  }

  function addFloat(text, r, c, big, dur = 1, style = null) {
    floats.push({ text, r, c, big, t: 0, dur, style });
  }
  // Combo 提示：面板中央顯示「COMBO n ×倍率」。同一時間只有一個，新的一波直接取代舊的（重新彈出）
  const COMBO_TEXT_TIME = 1.1; // 秒
  let comboFx = null;
  function showCombo(n, mult) {
    comboFx = { n, mult, t: 0 };
  }
  function drawCombo() {
    if (!comboFx) return;
    comboFx.t += lastDt / COMBO_TEXT_TIME;
    if (comboFx.t >= 1) { comboFx = null; return; }
    const x = ox + (cell * COLS) / 2, y = oy + (cell * ROWS) / 2;
    if (has('drawComboText')) Art.drawComboText(ctx, x, y, comboFx.n, comboFx.mult, comboFx.t, cell);
    else Art.drawFloatText(ctx, `COMBO ${comboFx.n} ×${comboFx.mult.toFixed(2)}`, x, y, comboFx.t, cell, true);
  }

  // 怪物攻擊命中玩家：面板中央的大字（kind: 'hit' 扣血 | 'evade' 閃避 | 'block' 格擋）
  const PLAYER_HIT_TEXT_TIME = 0.9; // 秒
  function playerHitText(text, kind) {
    addFloat(text, ROWS / 2 - 0.5, COLS / 2 - 0.5, true, PLAYER_HIT_TEXT_TIME, kind);
  }

  // 一個組合的外輪廓：把組合內所有格子合成一個區域，只留「旁邊不是同組格子」的邊，串成封閉折線（格線座標 [c, r]）。
  // 直線、L、T、十字都是一個完整輪廓，橫線與直線交會處不會出現兩個框重疊。
  function outlineLoops(cells) {
    const inSet = new Set(cells.map(([r, c]) => r * COLS + c));
    const has = (r, c) => r >= 0 && r < ROWS && c >= 0 && c < COLS && inSet.has(r * COLS + c);
    const edges = new Map(); // 起點 "x,y" → 終點 [x, y] 清單（順時針）
    const add = (x0, y0, x1, y1) => { const k = x0 + ',' + y0; (edges.get(k) || edges.set(k, []).get(k)).push([x1, y1]); };
    for (const [r, c] of cells) {
      if (!has(r - 1, c)) add(c, r, c + 1, r);
      if (!has(r, c + 1)) add(c + 1, r, c + 1, r + 1);
      if (!has(r + 1, c)) add(c + 1, r + 1, c, r + 1);
      if (!has(r, c - 1)) add(c, r + 1, c, r);
    }
    const loops = [];
    for (const [k, list] of edges) {
      while (list.length) {
        const [sx, sy] = k.split(',').map(Number), pts = [[sx, sy]];
        let cur = list.pop();
        while (!(cur[0] === sx && cur[1] === sy)) {
          pts.push(cur);
          const nx = edges.get(cur[0] + ',' + cur[1]);
          if (!nx || !nx.length) break;
          cur = nx.pop();
        }
        // 只留轉角（去掉同一直線上的中間點）
        const corners = pts.filter((p, i) => {
          const a = pts[(i - 1 + pts.length) % pts.length], b = pts[(i + 1) % pts.length];
          return (p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]) !== 0;
        });
        if (corners.length >= 4) loops.push(corners);
      }
    }
    return loops;
  }
  // 沿輪廓畫圓角路徑（內凹、外凸轉角都用同樣的圓角，轉折自然）
  function outlinePath(loops, inset) {
    ctx.beginPath();
    const rad = cell * 0.22;
    for (const pts of loops) {
      const P = pts.map(([x, y]) => [ox + x * cell, oy + y * cell]);
      const n = P.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const m0 = mid(P[0], P[1]);
      ctx.moveTo(m0[0], m0[1]);
      for (let i = 1; i <= n; i++) ctx.arcTo(P[i % n][0], P[i % n][1], P[(i + 1) % n][0], P[(i + 1) % n][1], rad);
      ctx.closePath();
    }
  }
  // 組合辨識展示：front=false 畫在方塊下面（整個組合一塊柔和底光），front=true 畫在方塊上面（一個連續外框、道具生成位置的金色圈）
  function drawMatchShow(front) {
    const k = Math.min(1, matchShow.t / 0.03); // 0.03 秒就完整顯示（展示只有 0.1 秒，要馬上看得清楚）
    const pal = (g) => Art.palette[g.color] || Art.palette[0];
    ctx.save();
    ctx.lineJoin = 'round';
    if (!front) {
      for (const g of matchShow.groups) {
        ctx.fillStyle = pal(g).light || '#ffffff';
        ctx.globalAlpha = 0.34 * k;
        outlinePath(g.loops); ctx.fill('evenodd');
      }
    } else {
      ctx.globalAlpha = k;
      for (const g of matchShow.groups) {
        ctx.shadowColor = pal(g).base || '#ffffff'; ctx.shadowBlur = cell * 0.18;
        ctx.strokeStyle = pal(g).base || '#ffffff'; ctx.lineWidth = Math.max(3, cell * 0.07);
        outlinePath(g.loops); ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = Math.max(1.5, cell * 0.03);
        outlinePath(g.loops); ctx.stroke();
      }
      for (const [r, c] of matchShow.spots) { // 道具會生成在這格
        const pulse = 0.5 + 0.5 * Math.sin(matchShow.t * 14);
        ctx.strokeStyle = '#ffd23d'; ctx.shadowColor = '#ffb020'; ctx.shadowBlur = cell * 0.2;
        ctx.lineWidth = Math.max(3, cell * 0.075);
        ctx.beginPath(); ctx.arc(ox + (c + 0.5) * cell, oy + (r + 0.5) * cell, cell * (0.44 + 0.03 * pulse), 0, Math.PI * 2); ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 除錯模式：把橫線、直線、交點框出來
  function drawDebug() {
    ctx.save();
    ctx.lineWidth = 3;
    ctx.font = `bold ${cell * 0.22}px sans-serif`;
    for (const g of debugGroups) {
      for (const ln of g.lines) {
        const [r0, c0] = ln.cells[0];
        const w = ln.dir === 'h' ? ln.len : 1, h = ln.dir === 'v' ? ln.len : 1;
        ctx.strokeStyle = ln.dir === 'h' ? '#00e5ff' : '#ff3df2';
        ctx.setLineDash(ln.dir === 'h' ? [] : [6, 4]);
        ctx.beginPath();
        ctx.roundRect(ox + c0 * cell + 3, oy + r0 * cell + 3, w * cell - 6, h * cell - 6, 10);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      if (g.cross) {
        const [r, c] = g.cross;
        ctx.strokeStyle = '#ffe45c';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(ox + (c + 0.5) * cell, oy + (r + 0.5) * cell, cell * 0.42, 0, Math.PI * 2);
        ctx.stroke();
        ctx.lineWidth = 3;
      }
    }
    ctx.restore();
  }

  const TYPE_NAME = { three: '3連', four: '4連', L: 'L形', T: 'T形', five: '5連', six: '6連' };
  const CAUSE_NAME = { line: '被連線消除', swap: '玩家交換組合' };
  const pos = (r, c) => `(行 ${r}, 列 ${c})`;
  function logDebug(groups, combo, created = [], fired = [], cleared = 0, transformed = 0) {
    const out = [`── 第 ${combo} 波消除 ──`];
    const el = $('debugLog');
    const flush = () => { el.textContent += out.join('\n') + '\n\n'; el.scrollTop = el.scrollHeight; };
    if (!groups.length) out.push('（沒有連線，由交換組合發動）');
    groups.forEach((g, i) => {
      out.push(`第 ${i + 1} 組：${TYPE_NAME[g.type]}`);
      for (const ln of g.lines) {
        const pos = ln.dir === 'h' ? `行: ${ln.row}` : `列: ${ln.col}`;
        out.push(`  { 方向: "${ln.dir === 'h' ? '橫' : '直'}", ${pos}, 起點: ${ln.start}, 長度: ${ln.len}, 顏色: "${Art.palette[ln.color].name}" }`);
      }
      if (g.cross) out.push(`  交點：${pos(g.cross[0], g.cross[1])}`);
      if (g.spot) out.push(`  ★ 產生道具：${ITEM_NAME[g.item]}（${g.item}）於 ${pos(g.spot[0], g.spot[1])}`);
    });
    fired.forEach((f, i) => {
      const color = f.color != null && Art.palette[f.color] ? `，顏色 ${Art.palette[f.color].name}` : '';
      const cause = CAUSE_NAME[f.cause] || `被「${EFFECT_NAME[f.cause]}」波及，連鎖發動`;
      out.push(`💥 發動 ${i + 1}：${EFFECT_NAME[f.effect]}（${f.effect}）於 ${pos(f.r, f.c)}${color}；${cause}`);
    });
    if (transformed) out.push(`  🐬 外圈 ${transformed} 格變成道具（不立即發動）`);
    out.push(`  本波共消除 ${cleared} 格${created.length ? `，產生 ${created.length} 個道具` : ''}`);
    flush();
  }
  // 這一步所有光點結算完後，列出每一波的戰鬥結果
  function logBattle(battle) {
    const out = [];
    {
      out.push(`⚔ 第 ${battle.wave} 波戰鬥（傷害倍率 ×${battle.mult}，${battle.orbs} 顆光點，抵達後才生效）`);
      for (const e of Object.values(battle.creatures)) {
        const dmg = e.dmg.reduce((a, b) => a + b, 0);
        const per = monsters.length > 1 ? `（${e.dmg.map((d, i) => `${monsterName(monsters[i], i)} ${d}`).join('、')}）` : '';
        let what = '';
        if (dmg) what = `共 ${dmg} 傷害${per}${e.crits ? `（💥 爆擊 ${e.crits} 次）` : ''}`;
        else if (e.def) what = `防禦 +${e.def} → ${playerDef}`;
        else if (e.eva) what = `迴避 +${Math.round(e.eva * 100)}% → ${Math.round(playerEva * 100)}%`;
        else if (e.weaken.some((w) => w > 0)) what = `削弱防禦 ${e.weaken.map((w, i) => w > 0 ? `${monsterName(monsters[i], i)} −${+w.toFixed(1)} → ${+curDef(monsters[i]).toFixed(1)}` : '').filter(Boolean).join('、')}`;
        else what = '沒有效果（目標已不存在或已達上限）';
        out.push(`  ${e.name} ×${e.count}：${what}`);
      }
      if (battle.critRolls && battle.critRolls.length) out.push(`  🎯 爆擊判定（爆擊率 ${Math.round(critRate(battle.wave) * 100)}%）：${battle.critRolls.map((c) => `${c.creature}×${c.n} ${c.crit ? `💥爆擊 攻擊 ${c.atk} → ${c.finalAtk}` : '未爆擊'}`).join('、')}`);
      if (battle.coins) out.push(`  💰 怪物掉落 ${battle.coins} 金幣`);
      out.push(`  怪物血量：${monsters.map((m, i) => `${monsterName(m, i)} ${m.hp}/${m.maxHp}（防禦 ${+curDef(m).toFixed(1)}）`).join('、')}`);
    }
    logLine(out.join('\n'));
  }
  function logLine(text) {
    const el = $('debugLog');
    el.textContent += text + '\n';
    el.scrollTop = el.scrollHeight;
  }

  // ---------- 主迴圈 ----------
  let lastTs = 0, lastDt = 0;
  function frame(ts) {
    step(ts);
    requestAnimationFrame(frame);
  }
  // 備用計時器：瀏覽器暫停 requestAnimationFrame 時（例如分頁在背景），遊戲邏輯仍會繼續
  setInterval(() => {
    const now = performance.now();
    if (now - lastTs > 120) step(now);
  }, 50);

  function step(ts) {
    lastDt = paused ? 0 : Math.min(0.05, (ts - lastTs) / 1000 || 0) * timeScale; // 暫停：棋盤、怪物、對話框逐字、提示計時都停
    lastTs = ts;
    time += lastDt;
    updatePieces(lastDt);
    boardDim = approach(boardDim, boardDimTarget, lastDt / animDur(boardDimTarget > boardDim ? 'fadeIn' : 'fadeOut'));
    updateDangerGlow(lastDt);
    const abMenu = AB.has('noloop') && document.body.classList.contains('screen-menu'); // 第九十二節 A/B 測試
    if (!abMenu) updateSwimmers(lastDt);
    updateDialogTyping(paused ? 0 : Math.min(0.05, lastDt / (timeScale || 1))); // 劇情逐字顯示（不受遊戲速度影響）
    updateMonsters(lastDt);
    rescueCheckTimeout(); // 救援倒數歸零 → 立即失敗
    if (!abMenu) drawMonsters(lastDt);
    peekUpdate();
    if (!over) {
      const secs = killTime != null ? killTime : ((pauseStart ?? performance.now()) - levelStart) / 1000; // 對話框開著時計時暫停
      const t = fmtTime(secs);
      if ($('timer').textContent !== t) $('timer').textContent = t;
      setStarPreview(starsForTime(LEVELS[levelIndex], secs)); // 即時星級預覽
    }
    if (!busy && !over && !boardLocked && !dialogOpen) {
      idleTime += lastDt;
      if (idleTime > 5 && !hint) hint = findMove();
    }
    if (!abMenu) draw();
    if (waiters.length && isSettled()) {
      const w = waiters; waiters = [];
      w.forEach((res) => res());
    }
  }

  // ---------- 輸入：點兩下交換，或直接拖曳 ----------
  function cellAt(e) {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left - ox, y = e.clientY - rect.top - oy;
    const c = Math.floor(x / cell), r = Math.floor(y / cell);
    return inBounds(r, c) ? { r, c } : null;
  }
  const adjacent = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.c - b.c) === 1;

  canvas.addEventListener('pointerdown', (e) => {
    if (busy || over || boardLocked || dialogOpen || paused) return;
    const pos = cellAt(e);
    if (!pos) return;
    idleTime = 0;
    hint = null;
    if (selected && adjacent(selected, pos)) {
      trySwap(selected, pos);
      return;
    }
    selected = selected && selected.r === pos.r && selected.c === pos.c ? null : pos;
    dragStart = { ...pos, x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragStart || busy || over || boardLocked || dialogOpen || paused) return;
    const dx = e.clientX - dragStart.x, dy = e.clientY - dragStart.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < cell * 0.4) return;
    const to = Math.abs(dx) > Math.abs(dy)
      ? { r: dragStart.r, c: dragStart.c + Math.sign(dx) }
      : { r: dragStart.r + Math.sign(dy), c: dragStart.c };
    const from = { r: dragStart.r, c: dragStart.c };
    dragStart = null;
    if (inBounds(to.r, to.c)) trySwap(from, to);
  });
  const endDrag = () => (dragStart = null);
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  // ---------- 介面 ----------
  // 效能（第五十八節）：數值沒變就不寫回畫面，避免每次更新都讓瀏覽器重新排版
  const setText = (id, v) => { const e = $(id), s = String(v); if (e.textContent !== s) e.textContent = s; };
  // 第一百零六節【暫定】：扣血 0.35 → 0.9 秒（CSS transition）。
  // 第一百二十六節：改成雙層血條——實際血量（綠）扣血時立即到位（down: 0），慢慢下降改由緩衝層（playerHpBuffer）呈現（第一百三十四節起：怪物攻擊階段結束、金幣袋入帳、停頓後與怪物總血條一起結算）；回血仍 0.35 秒
  const PLAYER_HP_ANIM = { down: 0, up: 0.35, ease: 'cubic-bezier(0.3, 0.6, 0.4, 1)' };
  let lastPlayerPct = null;
  const setWidth = (id, pct) => { const e = $(id), s = pct.toFixed(2) + '%'; if (e.style.width !== s) e.style.width = s; };
  function updateHud() {
    const lv = LEVELS[levelIndex];
    const cur = monsters.reduce((a, m) => a + m.hp, 0), tot = monsters.reduce((a, m) => a + m.maxHp, 0);
    setText('levelChapter', lv.chapter); setText('levelLabel', lv.id); // 第一百一十八節：上「第 X 章」、下關卡編號
    setText('coins', coins); // 第一百一十七節：只顯示目前持有的金幣總數
    setWidth('monsterHpBar', tot ? (cur / tot) * 100 : 0);
    setText('monsterHpText', `${cur} / ${tot}`);
    { // 第一百零六節：玩家血條「扣血」時放慢（只改顯示；實際血量與文字照樣立即更新），回血／換關照舊 0.35 秒
      const e = $('playerHpBar'), pct = (playerHp / CONFIG.player.hp) * 100;
      if (lastPlayerPct != null && pct !== lastPlayerPct) {
        const down = pct < lastPlayerPct;
        e.style.transitionDuration = down ? PLAYER_HP_ANIM.down + 's' : PLAYER_HP_ANIM.up + 's';
        e.style.transitionTimingFunction = down ? PLAYER_HP_ANIM.ease : 'ease';
      }
      lastPlayerPct = pct;
      setWidth('playerHpBar', pct);
    }
    setText('playerHpText', `${playerHp} / ${CONFIG.player.hp}`);
    setText('defText', playerDef);
    setText('evaText', Math.round(playerEva * 100) + '%');
  }

  function showOverlay(title, stars, text, btns = { next: false, again: '再試一次' }) {
    over = true;
    awardToken++; // 中止上一次還沒播完的頒獎動畫
    $('overlay').querySelector('.panel').classList.remove('awarding');
    qqClear(); // 第一百零二節：上一場的海豚 QQ 不留到新的結算
    $('overlayTitle').textContent = title;
    $('overlayStars').textContent = stars;
    $('overlayText').innerHTML = text;
    $('nextBtn').style.display = btns.next ? '' : 'none';
    $('nextBtn').textContent = btns.nextLabel || '下一關';
    $('againBtn').textContent = btns.again;
    $('overlay').classList.add('show');
  }

  // ---------- 通關頒獎：星星一顆顆從上方降落 ----------
  // 星數由 win() 依原本的通關時間評價決定，這裡只負責演出。
  // 演出期間隱藏獎勵文字與按鈕，全部星星落地後才顯示。
  const STAR_AWARD = { startDelay: 0.35, drop: 0.45, gap: 0.3, afterLast: 0.45 }; // 秒
  let awardToken = 0;
  function playStarAward(stars) {
    const token = ++awardToken;
    const panel = $('overlay').querySelector('.panel');
    const box = $('overlayStars');
    box.textContent = '';
    const slots = [];
    for (let i = 0; i < 3; i++) {
      const s = document.createElement('span');
      s.className = 'ostar' + (i < stars ? ' pending' : ' empty'); // 沒拿到的星星一直是暗的空位
      s.textContent = '★';
      s.style.setProperty('--drop', STAR_AWARD.drop + 's');
      box.appendChild(s);
      slots.push(s);
    }
    panel.classList.add('awarding');
    const step = STAR_AWARD.drop + STAR_AWARD.gap;
    for (let i = 0; i < stars; i++) {
      const last = i === stars - 1;
      setTimeout(() => {
        if (token !== awardToken) return;
        slots[i].classList.remove('pending');
        slots[i].classList.add('drop');
      }, (STAR_AWARD.startDelay + i * step) * 1000);
      setTimeout(() => { // 落地：點亮、光芒、氣泡、音效
        if (token !== awardToken) return;
        slots[i].classList.add('landed');
        if (last) slots[i].classList.add('final');
        starBubbles(slots[i]);
        sfx('starLand', { index: i, final: last });
      }, (STAR_AWARD.startDelay + i * step + STAR_AWARD.drop * 0.7) * 1000);
    }
    setTimeout(() => {
      if (token !== awardToken) return;
      panel.classList.remove('awarding'); // 顯示獎勵資訊與按鈕
      qqEnter(stars, token); // 第一百零二節：星星全部落定後，海豚 QQ 才進場
    }, (STAR_AWARD.startDelay + (stars - 1) * step + STAR_AWARD.drop + STAR_AWARD.afterLast) * 1000);
  }

  // ---------- 第一百零二節：結算畫面的海豚 QQ 進場與待機【暫定】 ----------
  // 只在 playStarAward 播完（全部星星落定）時呼叫，失敗結算不會走到這裡。
  // 第一百零三節：整體放慢；三星改成「探頭 → 游到起跳點 → 蓄力 → 躍起並在空中翻轉 → 落回輕輕起伏」。
  // 第一百零五節：改成環境角色。畫布鋪滿整個結算畫面（#overlay，pointer-events: none），進場後在「活動舞台」
  //   （面板四周各外擴一段、不超出畫面）裡自由巡游：選一個安全的目標點 → 慢慢游過去 → 停一下、轉身 → 再選下一個。
  //   安全 = 海豚整個身體範圍不碰標題、星星、結算文字（時間、金幣、說明）與按鈕（各外擴 8px），而且整段路線都安全。
  //   awardToken 改變（重玩、換關、回選單、新的結算）或結算畫面關掉就停止並移除。
  // 第一百零六節：活動舞台縮回「結算面板之內」（面板邊框內縮 6px）。畫布改放進面板裡、疊在面板底色之上、
  //   所有文字與按鈕之下（面板本身 overflow 會把畫布裁成面板的圓角形狀），海豚整個身體不會出面板。
  //   禁區改量到每一行文字與有底色的區塊本身，平常只在空白處游；面板裡的空白被文字隔成幾塊，
  //   所以每游 2～4 段會「從文字後面穿過去」換到另一塊空白（穿過時變淡，文字永遠在海豚上面，不會被蓋住）。
  const QQ_FX = {
    cheer: { peek: 0.8, glide: 0.8, crouch: 0.4, leap: 2.4, settle: 0.6, turns: 1 }, // 三星（合計 5 秒）；turns：空中翻轉圈數
    calm: { peek: 1.0, hold: 0.5, glide: 1.6 },  // 一、二星：探頭 1 秒 → 停一下 0.5 秒 → 悠閒游入 1.6 秒（合計 3.1 秒）
    roam: { inset: 6, speedK: 0.6, hover: [0.8, 1.8], turn: 1.6, hop: [40, 260], pad: 6, bubble: [3.5, 6], cross: [2, 4], crossHop: [100, 420], behindAlpha: 0.45 },
    // cross：每游幾段穿過一次文字後面；crossHop：穿越那一段的距離；behindAlpha：在文字後面時的透明度倍率
    // inset：舞台 = 結算面板內縮 6px（第一百零六節，原本面板外擴 140／150px）；speedK：巡游速度 = 身長 × 0.6／秒；hover：每段之間停留秒數；
    // turn：轉身速度（每秒）；hop：每段距離範圍；pad：重要資訊外擴的安全距離；bubble：泡泡間隔秒數
    color: 'rgba(205, 238, 255, 0.5)',         // 剪影色：淡水藍、半透明，融入畫面不搶星星
  };
  function qqClear() {
    const old = document.querySelector('#overlay .rp-qq');
    if (old) old.remove();
  }
  // 量出結算畫面的安全範圍（座標都是相對於 #overlay 左上角）。
  // 用排版位置（offsetLeft／offsetTop，不含 transform）量，星星落地彈跳、面板彈入的動畫不會讓位置量歪。
  function qqLayout(ov, panel) {
    const or = ov.getBoundingClientRect(), pr = panel.getBoundingClientRect();
    const px = pr.left - or.left + panel.clientLeft, py = pr.top - or.top + panel.clientTop - panel.scrollTop;
    const box = (el) => {
      let l = 0, t = 0, e = el;
      while (e && e !== panel) { l += e.offsetLeft; t += e.offsetTop; e = e.offsetParent; }
      if (e !== panel) { const r = el.getBoundingClientRect(); return { l: r.left - or.left, r: r.right - or.left, t: r.top - or.top, b: r.bottom - or.top }; }
      return { l: px + l, r: px + l + el.offsetWidth, t: py + t, b: py + t + el.offsetHeight };
    };
    const tEl = $('overlayTitle'), tb = box(tEl);
    const range = document.createRange();
    range.selectNodeContents(tEl);
    const tw = range.getBoundingClientRect().width; // 標題文字本身的寬度（h2 本身是整行寬）
    const title = { l: (tb.l + tb.r) / 2 - tw / 2, r: (tb.l + tb.r) / 2 + tw / 2, t: tb.t, b: tb.b };
    const stars = [...$('overlayStars').children].map(box);
    if (!stars.length) return null;
    // 結算文字：每一行文字各自一塊（Range 的每一行方框）＋有底色或框線的區塊（獎勵列）整塊
    const rel = (r) => ({ l: r.left - or.left, r: r.right - or.left, t: r.top - or.top, b: r.bottom - or.top });
    const texts = [];
    const walk = (el) => {
      for (const n of el.childNodes) {
        if (n.nodeType === 3) {
          if (!n.textContent.trim()) continue;
          range.selectNodeContents(n);
          for (const r of range.getClientRects()) if (r.width && r.height) texts.push(rel(r));
        } else if (n.nodeType === 1 && n.offsetParent !== null) {
          const cs = getComputedStyle(n);
          const filled = cs.backgroundImage !== 'none' || !/rgba\(.*,\s*0\)|transparent/.test(cs.backgroundColor) || parseFloat(cs.borderTopWidth) > 0;
          if (filled) texts.push(rel(n.getBoundingClientRect())); else walk(n);
        }
      }
    };
    walk($('overlayText'));
    const blocks = [title, ...stars, ...texts, ...[...panel.querySelectorAll('.overlay-buttons .btn')].filter((b) => b.offsetParent).map((b) => rel(b.getBoundingClientRect()))];
    const pad = QQ_FX.roam.pad, ins = QQ_FX.roam.inset;
    const W = panel.clientWidth, H = panel.clientHeight; // 畫布 = 面板可視範圍（內框）
    const P = { l: pr.left - or.left, r: pr.right - or.left, t: pr.top - or.top, b: pr.bottom - or.top };
    const radius = parseFloat(getComputedStyle(panel).borderTopLeftRadius) || 0;
    return {
      W, H, panel: P, radius, ox: P.l + panel.clientLeft, oy: P.t + panel.clientTop, scroll: panel.scrollTop,
      blocks: blocks.map((b) => ({ l: b.l - pad, r: b.r + pad, t: b.t - pad, b: b.b + pad })),
      stage: { l: P.l + ins, r: P.r - ins, t: P.t + ins, b: P.b - ins },
      row: { l: Math.min(title.l, ...stars.map((s) => s.l)), r: Math.max(title.r, ...stars.map((s) => s.r)), cy: (Math.min(...stars.map((s) => s.t)) + Math.max(...stars.map((s) => s.b))) / 2 },
    };
  }
  function qqEnter(stars, token) {
    qqClear();
    if (!stars || !has('drawQQSilhouette')) return;
    const ov = $('overlay'), panel = ov.querySelector('.panel');
    let M = qqLayout(ov, panel);
    if (!M) return;
    const cv = document.createElement('canvas');
    cv.className = 'rp-qq';
    cv.setAttribute('aria-hidden', 'true');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const fit = () => { cv.width = Math.round(M.W * dpr); cv.height = Math.round(M.H * dpr); cv.style.width = M.W + 'px'; cv.style.height = M.H + 'px'; };
    fit();
    panel.insertBefore(cv, panel.firstChild); // 第一百零六節：放進面板，在文字與按鈕下面
    const g = cv.getContext('2d');
    const L = Math.round(Math.max(34, Math.min(48, (M.panel.r - M.panel.l) * 0.11))); // 身長（第一百零六節：依面板寬）：電腦 47px、手機約 38px
    // 安全判斷：中心 (x, y)、半寬 hw、半高 hh 的方框在舞台內、不碰任何重要資訊
    const free = (x, y, hw, hh) => {
      const S = M.stage;
      if (x - hw < S.l || x + hw > S.r || y - hh < S.t || y + hh > S.b) return false;
      const rc = M.radius; // 圓角：身體方框的四個角都要在圓角裡面
      if (rc > 0) for (const [cx, cy] of [[x - hw, y - hh], [x + hw, y - hh], [x - hw, y + hh], [x + hw, y + hh]]) {
        const ox = Math.max(M.panel.l + rc - cx, 0, cx - (M.panel.r - rc)), oy = Math.max(M.panel.t + rc - cy, 0, cy - (M.panel.b - rc));
        if (ox > 0 && oy > 0 && Math.hypot(ox, oy) > rc - QQ_FX.roam.inset) return false;
      }
      for (const b of M.blocks) if (x + hw > b.l && x - hw < b.r && y + hh > b.t && y - hh < b.b) return false;
      return true;
    };
    const HW = L * 0.5, HH = L * 0.3;                    // 巡游時的身體範圍（含上下起伏與微微傾斜）
    const pathFree = (x0, y0, x1, y1, hw = HW, hh = HH) => {
      const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 5));
      for (let k = 0; k <= n; k++) if (!free(x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n, hw, hh)) return false;
      return true;
    };
    // 進場那一側：標題＋星星列兩旁，舞台裡比較寬的一邊；落點 = 那一側空白的中間（不安全就找最近的安全點）
    const rs = M.stage.r - M.row.r, ls = M.row.l - M.stage.l;
    const s = rs >= ls ? 1 : -1;
    const edge = s > 0 ? M.stage.r : M.stage.l;
    let ax = s > 0 ? (M.row.r + M.stage.r) / 2 : (M.stage.l + M.row.l) / 2, ay = M.row.cy;
    if (!free(ax, ay, HW, HH)) {
      let best = null;
      for (let rad = 6; rad < 400 && !best; rad += 6) for (let a = 0; a < 24 && !best; a++) {
        const x = ax + Math.cos(a / 24 * Math.PI * 2) * rad, y = ay + Math.sin(a / 24 * Math.PI * 2) * rad;
        if (free(x, y, HW, HH)) best = [x, y];
      }
      if (!best) { cv.remove(); return; } // 畫面上找不到安全位置就不出場（不擠壓結算資訊）
      [ax, ay] = best;
    }
    const cheer = stars >= 3;
    const C = QQ_FX.cheer, K = QQ_FX.calm, R = QQ_FX.roam;
    const cheerDur = C.peek + C.glide + C.crouch + C.leap + C.settle, calmDur = K.peek + K.hold + K.glide;
    const enterDur = reduceMotion.matches ? 0 : cheer ? cheerDur : calmDur;
    const clamp01 = (u) => Math.max(0, Math.min(1, u));
    const ease = (u) => u * u * (3 - 2 * u), easeOut = (u) => 1 - (1 - u) * (1 - u);
    let xHide = edge + s * L * 0.6, xPeek = edge - s * L * 0.05; // 從舞台邊緣慢慢探出（同時淡入）
    // 三星起跳點（往進場那一側退一點，整段路線安全才用）與躍起高度（翻轉時整隻身體都在安全範圍內）
    let xa = ax + s * L * 0.4;
    if (!pathFree(ax, ay, xa, ay)) xa = ax;
    let H = 0;
    for (let h = Math.min(L * 1.6, ay - M.stage.t - L * 0.5); h >= 8; h -= 4) {
      let ok = true;
      for (let k = 0; k <= 20 && ok; k++) { const u = k / 20; ok = free(xa + (ax - xa) * ease(u), ay - h * Math.sin(Math.PI * u), L * 0.5, L * 0.5); }
      if (ok) { H = h; break; }
    }
    const speed = L * R.speedK;                            // 巡游速度（px／秒）
    const bubbles = [];
    const puff = (x, y, n) => { for (let k = 0; k < n; k++) bubbles.push({ x: x + (Math.random() - 0.5) * L * 0.4, y: y + (Math.random() - 0.5) * L * 0.2, r: 1.5 + Math.random() * 2.2, vy: 14 + Math.random() * 12, t: 0, life: 0.9 + Math.random() * 0.5 }); };
    const rnd = (a, b) => a + Math.random() * (b - a);
    // 巡游狀態：hover（停留、轉身）→ swim（沿直線慢慢游到目標，先加速後減速）→ hover …
    const roam = { mode: 'hover', x: ax, y: ay, face: -s, left: rnd(R.hover[0], R.hover[1]), target: null, from: null, dur: 0, u: 0, tries: 0, cross: false, untilCross: Math.round(rnd(R.cross[0], R.cross[1])), dim: 1 };
    const pickCross = () => { // 穿越：目標點本身安全、但走直線會經過文字後面（換到另一塊空白）
      let best = null, bestScore = -1;
      for (let k = 0; k < 120; k++) {
        const x = rnd(M.stage.l + HW, M.stage.r - HW), y = rnd(M.stage.t + HH, M.stage.b - HH);
        const d = Math.hypot(x - roam.x, y - roam.y);
        if (d < R.crossHop[0] || d > R.crossHop[1] || !free(x, y, HW, HH) || pathFree(roam.x, roam.y, x, y)) continue;
        const score = d * (0.6 + Math.random()) * (Math.abs(y - roam.y) > d * 0.8 ? 0.6 : 1); // 較長、偏橫向，但也會上下換到別塊空白
        if (score > bestScore) { bestScore = score; best = [x, y]; }
      }
      return best;
    };
    const pickTarget = () => {
      let best = null, bestScore = -1;
      for (let k = 0; k < 90; k++) {
        const x = rnd(M.stage.l + HW, M.stage.r - HW), y = rnd(M.stage.t + HH, M.stage.b - HH);
        const d = Math.hypot(x - roam.x, y - roam.y);
        if (d < R.hop[0] || d > R.hop[1] || !free(x, y, HW, HH) || !pathFree(roam.x, roam.y, x, y)) continue;
        const score = d * (0.6 + Math.random()) * (Math.abs(y - roam.y) > d * 0.8 ? 0.4 : 1); // 偏好較長、以橫向為主的路線（直上直下看起來不自然）
        if (score > bestScore) { bestScore = score; best = [x, y]; }
      }
      return best;
    };
    let t0 = null, last = 0, nextPuff = rnd(R.bubble[0], R.bubble[1]), puffedLeap = false, puffedLand = false, relayout = 1;
    let wagPh = 0, wagAmp = 0.25, bobT = 0;
    const frame = (now) => {
      if (token !== awardToken || !cv.isConnected || !ov.classList.contains('show')) { cv.remove(); return; }
      if (t0 == null) t0 = now;
      const t = (now - t0) / 1000, dt = Math.min(0.05, t - last); last = t;
      relayout -= dt;
      if (relayout <= 0) { // 每秒重新量一次（面板捲動、視窗大小改變）
        relayout = 1;
        const nm = qqLayout(ov, panel);
        if (nm) {
          const resized = nm.W !== M.W || nm.H !== M.H;
          const dx = nm.ox - M.ox, dy = nm.oy - M.oy - (nm.scroll - M.scroll); // 面板移動（視窗大小改變、捲動）：海豚跟著面板一起移動
          if (dx || dy) {
            ax += dx; ay += dy; xa += dx; xHide += dx; xPeek += dx; roam.x += dx; roam.y += dy;
            for (const q of [roam.from, roam.target]) if (q) { q[0] += dx; q[1] += dy; }
            for (const b of bubbles) { b.x += dx; b.y += dy; }
          }
          M = nm; if (resized) fit();
        }
      }
      let x, y, pitch = 0, face = -s, wagSpeed = 4.5, amp = 0.26, phase = 'roam', alpha = 1;
      if (t < enterDur && cheer) {
        phase = 'cheer';
        const t1 = C.peek, t2 = t1 + C.glide, t3 = t2 + C.crouch, t4 = t3 + C.leap;
        if (t < t1) { // 從旁邊慢慢探出
          const u = t / t1;
          x = xHide + (xPeek - xHide) * easeOut(u); y = ay; alpha = easeOut(u); wagSpeed = 5; amp = 0.24; phase = 'cheer-peek';
        } else if (t < t2) { // 滑到起跳點
          x = xPeek + (xa - xPeek) * ease((t - t1) / C.glide); y = ay; wagSpeed = 5.5; amp = 0.28; phase = 'cheer-glide';
        } else if (t < t3) { // 蓄力：身體往下沉一點、頭稍微低下再回來
          const v = (t - t2) / C.crouch;
          x = xa; y = ay + 4 * Math.sin(Math.PI * v); pitch = 0.14 * Math.sin(Math.PI * v); wagSpeed = 3.5; amp = 0.2; phase = 'cheer-crouch';
        } else if (t < t4) { // 躍起：柔和的弧線往上、在空中慢慢翻轉（後空翻），再沿弧線落回
          const u = (t - t3) / C.leap;
          x = xa + (ax - xa) * ease(u);
          y = ay - H * Math.sin(Math.PI * u);
          const flip = ease(clamp01((u - 0.1) / 0.8));
          pitch = -Math.PI * 2 * C.turns * flip - 0.3 * Math.sin(Math.PI * 2 * u);
          wagSpeed = 6; amp = 0.34; phase = 'cheer-leap';
          if (!puffedLeap) { puffedLeap = true; puff(xa, ay + L * 0.12, 4); }
        } else { // 落回：輕輕沉下再浮起，接上巡游
          const v = (t - t4) / C.settle;
          x = ax; y = ay + 4 * Math.sin(Math.PI * v) * (1 - v); phase = 'cheer-settle';
          if (!puffedLand) { puffedLand = true; puff(ax, ay + L * 0.12, 3); }
        }
      } else if (t < enterDur) {
        phase = 'calm';
        if (t < K.peek) { // 慢慢探頭（同時淡入）
          const u = t / K.peek;
          x = xHide + (xPeek - xHide) * easeOut(u); alpha = easeOut(u); wagSpeed = 4; amp = 0.22;
        } else if (t < K.peek + K.hold) {
          x = xPeek; wagSpeed = 3.5; amp = 0.2;
        } else { // 悠閒滑行游入
          x = xPeek + (ax - xPeek) * ease((t - K.peek - K.hold) / K.glide); wagSpeed = 4.5; amp = 0.26;
        }
        const w = Math.sin(Math.PI * 3 * t / calmDur);  // 1.5 次輕微起伏，進場結束時剛好回到 0
        y = ay + 2 * w;
        pitch = 0.05 * w;
      } else { // 自由巡游
        if (roam.mode === 'hover') {
          roam.left -= dt;
          if (!roam.target) {
            roam.cross = roam.untilCross <= 0;
            roam.target = roam.cross ? pickCross() : pickTarget();
            if (!roam.target && !roam.cross) { roam.target = pickCross(); roam.cross = !!roam.target; } // 這塊空白太小、找不到目標：直接穿越
            if (!roam.target) { roam.cross = false; roam.left = Math.max(roam.left, 0.6); }
          }
          const want = roam.target && Math.abs(roam.target[0] - roam.x) > 8 ? Math.sign(roam.target[0] - roam.x) : roam.face >= 0 ? 1 : -1;
          roam.face += Math.max(-R.turn * dt, Math.min(R.turn * dt, want - roam.face)); // 停下來時慢慢轉身
          if (roam.left <= 0 && roam.target && Math.abs(want - roam.face) < 0.05) {
            if (free(roam.target[0], roam.target[1], HW, HH) && (roam.cross || pathFree(roam.x, roam.y, roam.target[0], roam.target[1]))) { // 出發前再確認一次（畫面可能捲動過）
              roam.untilCross = roam.cross ? Math.round(rnd(R.cross[0], R.cross[1])) : roam.untilCross - 1;
              roam.face = want; roam.mode = 'swim'; roam.from = [roam.x, roam.y]; roam.u = 0;
              roam.dur = Math.hypot(roam.target[0] - roam.x, roam.target[1] - roam.y) / speed * 1.4;
            } else roam.target = null;
          }
          wagSpeed = 3; amp = 0.18;
        } else {
          roam.u = Math.min(1, roam.u + dt / roam.dur);
          const e = ease(roam.u), [fx, fy] = roam.from, [tx, ty] = roam.target;
          roam.x = fx + (tx - fx) * e; roam.y = fy + (ty - fy) * e;
          const v = 6 * roam.u * (1 - roam.u);             // 相對速度（0 → 1.5 → 0）
          pitch = Math.max(-0.35, Math.min(0.35, Math.atan2(ty - fy, Math.abs(tx - fx) + 1))) * Math.min(1, v);
          wagSpeed = 3 + 3 * v / 1.5; amp = 0.2 + 0.1 * v / 1.5;
          if (roam.u >= 1) { roam.mode = 'hover'; roam.left = rnd(R.hover[0], R.hover[1]); roam.target = null; roam.cross = false; }
        }
        bobT += dt;
        x = roam.x; y = roam.y + Math.sin(bobT * 1.4) * 2.5;
        face = Math.abs(roam.face) < 0.12 ? (roam.face < 0 ? -0.12 : 0.12) : roam.face; // 轉身時身體變窄再翻面
        pitch += -Math.sin(bobT * 1.4) * 0.05;
        phase = 'roam-' + roam.mode + (roam.cross && roam.mode === 'swim' ? '-cross' : '');
        roam.dim += ((free(roam.x, roam.y, HW * 0.8, HH * 0.8) ? 1 : R.behindAlpha) - roam.dim) * Math.min(1, dt * 3); // 在文字後面時變淡
        alpha = roam.dim;
        nextPuff -= dt;
        if (nextPuff <= 0 && !reduceMotion.matches) { nextPuff = rnd(R.bubble[0], R.bubble[1]); puff(x + face * L * 0.4, y - L * 0.08, 1); }
      }
      if (reduceMotion.matches) { amp = 0; pitch = 0; x = ax; y = ay; face = -s; alpha = 1; }
      wagAmp += (amp - wagAmp) * Math.min(1, dt * 4);
      wagPh += dt * wagSpeed;
      const wag = Math.sin(wagPh) * wagAmp;
      const top = M.scroll + 'px';
      if (cv.style.top !== top) cv.style.top = top; // 面板捲動時畫布跟著留在面板可視範圍
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, M.W, M.H);
      g.save();
      g.translate(-M.ox, -M.oy); // 計算用的座標相對於結算畫面，畫的時候換成面板內的座標
      for (let k = bubbles.length - 1; k >= 0; k--) { // 少量小泡泡：往上飄、淡出
        const b = bubbles[k];
        b.t += dt; b.y -= b.vy * dt;
        if (b.t >= b.life) { bubbles.splice(k, 1); continue; }
        g.globalAlpha = 0.55 * (1 - b.t / b.life);
        g.strokeStyle = 'rgba(225, 245, 255, 1)';
        g.lineWidth = 1;
        g.beginPath(); g.arc(b.x, b.y, b.r, 0, Math.PI * 2); g.stroke();
      }
      g.globalAlpha = alpha;
      Art.drawQQSilhouette(g, x, y, L, pitch, wag, face, QQ_FX.color, dpr);
      g.globalAlpha = 1;
      g.restore();
      cv._qq = { t: +t.toFixed(2), x: +x.toFixed(1), y: +y.toFixed(1), face: +face.toFixed(2), phase, pitch: +pitch.toFixed(3), alpha: +alpha.toFixed(2), L, H, anchor: [ax, ay], side: s, M };
      if (!reduceMotion.matches || t < 0.1) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
  // 星星落地時冒出幾顆小氣泡
  function starBubbles(el) {
    for (let k = 0; k < 4; k++) {
      const b = document.createElement('i');
      b.className = 'ostar-bubble';
      b.style.left = 25 + Math.random() * 50 + '%';
      b.style.animationDelay = (k * 0.07) + 's';
      b.style.setProperty('--size', 5 + Math.random() * 5 + 'px');
      el.appendChild(b);
      setTimeout(() => b.remove(), 1200);
    }
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1); // 效能：高解析度手機（3 倍）最多用 2 倍解析度，畫素少一半多，看起來幾乎一樣
    size = rect.width;
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ox = oy = 8;
    cell = (size - 16) / COLS;
    // 怪物區：大小由 style.css 決定，這裡只配合解析度
    const mr = mcanvas.getBoundingClientRect();
    mw = mr.width || 520;
    mh = mr.height || 170;
    mcanvas.width = Math.round(mw * dpr);
    mcanvas.height = Math.round(mh * dpr);
    mctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // 開始某一關（i = LEVELS 的索引）
  function startLevel(i) {
    levelIndex = Math.max(0, Math.min(LEVELS.length - 1, i));
    bossShadowReset(); // 第一百一十一節：換關／重新開始，剪影重新開始巡游
    flushBags(); levelBag = 0; levelLucky = false; bagLog = []; lootLog = []; // 第一百零八節：上一場沒收的金幣袋入帳後移除，這一場重新計算
    if (pauseMode) closePausePanel(); setPaused(false); // 新的一場不會停在暫停狀態（第六十三節）
    battleToken++;
    unlockBoard(true); // 重新開始或換關：解除上一場的攻擊鎖定
    awardToken++;      // 頒獎動畫還沒播完就離開：停止後續步驟
    targetIndex = null;
    comboFx = null;
    resetStarPreview();
    pendingOrbs = []; // 上一場還在飛的光點不再等待（抵達時也會因戰鬥編號不同而忽略）
    if (LEVELS[levelIndex].backdrop) document.body.dataset.bg = LEVELS[levelIndex].backdrop; // 關卡專用背景（7-7 王座廳）：整頁也一起換
    else delete document.body.dataset.bg;
    document.body.dataset.ch = LEVELS[levelIndex].chapterIndex + 1; // 頁面背景跟著章節換（style.css 的 body[data-ch]）
    showScreen('game');
    resize(); // 戰鬥畫面剛顯示，重新量棋盤與怪物區大小
    monsters = LEVELS[levelIndex].monsters.map((d) => ({
      ...d, maxHp: d.hp, predHp: d.hp, countdown: d.every, weaken: 0, hurt: 0, attackT: null, chargeT: null, deadT: null, attackNo: 0, harden: 0, buffDef: 0, given: null, buffRemoved: false,
    }));
    resetHpBuffers(); // 換關／重新開始：緩衝層直接等於實際血量，不從上一關的值滑下來
    planCoinPool();
    playerHp = CONFIG.player.hp;
    playerDef = 0;
    playerEva = 0;
    levelCoins = 0;
    levelGold = 0;
    levelStart = performance.now();
    elapsed = 0;
    killTime = null;
    $('timer').textContent = fmtTime(0);
    music(levelMusic(LEVELS[levelIndex])); // 第一百一十九節：依章節＋是否正式頭目關選曲（菁英怪不影響）
    lastHeals = []; lastJellify = null; stunLog = []; lastGuard = []; lureLog = [];
    document.querySelector('.monster-hp').classList.toggle('boss-hp', !!LEVELS[levelIndex].boss); // 頭目戰：總血量條改紫色
    lastAttacks = [];
    lastResult = null;
    fallbackFx = [];
    busy = false;
    over = false;
    selected = null;
    hint = null;
    idleTime = 0;
    floats = [];
    debugGroups = [];
    matchShow = null;
    document.body.classList.remove('player-hit');
    $('debugLog').textContent = debug ? `── ${LEVELS[levelIndex].id} 開始 ──\n` : '';
    $('overlay').classList.remove('show');
    pauseStart = null; // 重開：計時已經歸零，不用補回對話框暫停的時間
    rescueState = LEVELS[levelIndex].rescue ? 'running' : null; // 救援戰：倒數跟著關卡計時（開場對話時暫停，所以看完才開始）
    rescueOpen = 0; rescueFailT = 0; rescueFirst = null; unlockBaseline = null;
    closeDialog();
    pendingTutorials = [];
    initBoard();
    updateHud();
    codexDiscover(monsters.map((m) => m.type), LEVELS[levelIndex].id); // 圖鑑：怪物進入戰鬥就算發現，立即存檔（第五十九節）
    levelFxEntered(LEVELS[levelIndex].id); // 關卡按鈕：進過就不再是「新關卡」（第六十節，只影響外觀）
    introLevel();
  }
  // 開場：劇情 → 第一次遇到有特殊能力的小兵時說明一次（沿用新手教學的存檔紀錄）
  async function introLevel() {
    const token = battleToken;
    await playLevelStory(LEVELS[levelIndex].id);
    if (token !== battleToken) return;
    for (const m of monsters) noteTutorial('m_' + m.type);
    await showPendingTutorials();
  }
  const restart = () => startLevel(levelIndex);

  // ======================= 關卡進入：共用海洋泡泡轉場（DESIGN.md 第四十九節）=======================
  // 用在「選關畫面 → 戰鬥」以及戰鬥中的重新開始、結算畫面的再玩一次／下一關。流程：變暗 → 泡泡湧出 → 完全遮蔽時呼叫 startLevel（同步完成初始化）→ 等兩格畫面讓新場景畫好 → 泡泡散去、新場景浮現。
  // 轉場期間：diving = true，再點任何關卡都忽略；轉場畫布本身也攔下所有點擊。關卡計時在轉場結束時才從 0 開始。
  let diving = false;
  async function enterLevel(i) {
    if (diving) return;
    diving = true;
    peekEnd(); // 長按查看名稱中轉場：立即清除
    // 從戰鬥中出發（重新開始／下一關）：先停住舊的這一場，轉場期間不再結算光點、勝負或頒獎
    if (document.body.classList.contains('screen-game')) { flushBags(); battleToken++; awardToken++; pendingOrbs = []; over = true; } // 第一百零八節：轉場前先收掉金幣袋
    const ch = LEVELS[i] ? LEVELS[i].chapterIndex : 0;
    const theme = CONFIG.dive.themes[ch] || CONFIG.dive.themes[0];
    let token = null;
    try {
      await Art.playDiveTransition({
        theme, times: CONFIG.dive.times, maxBubbles: CONFIG.dive.maxBubbles, mobileBubbles: CONFIG.dive.mobileBubbles,
        reduced: reduceMotion.matches,
        sfx,
        onCover: () => { startLevel(i); token = battleToken; },
      });
    } catch (e) {
      if (token == null) { startLevel(i); token = battleToken; } // 特效出錯也一定要進關卡
    } finally {
      diving = false;
    }
    // 轉場期間計時不算：浮現結束時把計時歸零（開場對話框已經打開的話，從對話框打開那一刻算起，對話框關閉時照原本規則補回）
    if (token === battleToken && !over && killTime == null) levelStart = pauseStart ?? performance.now();
  }

  // ======================= 對話框：開場劇情與新手教學共用 =======================
  // 對話框開著時：玩家不能操作棋盤、關卡計時暫停（關閉後把暫停的時間補回 levelStart）。
  let dialogOpen = false, dialogPages = [], dialogIndex = 0, dialogDone = null, pauseStart = null;
  // 劇情演出（第五十四節）：只套用在劇情頁（kind 為 story 的頁面）；新手教學頁維持原本的顯示方式。
  //   typing：逐字顯示中的狀態；readyAt：文字顯示完整的時間（防連點）；dialogSeq：每次開／關對話框加一（淡出結束時確認還是同一個對話框）
  let typing = null, readyAt = 0, dialogSeq = 0, dialogClosing = false, lastSpeaker = null;
  const isStoryPage = (pg) => !pg.kind || pg.kind === 'story';
  function showDialog(pages) {
    closeDialog();
    return new Promise((res) => {
      dialogPages = pages; dialogIndex = 0; dialogDone = res; dialogOpen = true;
      if (pauseStart == null) pauseStart = performance.now();
      selected = null; dragStart = null; hint = null;
      lastSpeaker = null;
      $('dialog').hidden = false;
      renderDialogPage(true);
    });
  }
  function renderDialogPage(first = false) {
    const pg = dialogPages[dialogIndex];
    const story = isStoryPage(pg);
    const dlg = $('dialog');
    // 劇情：開場時背景（棋盤）柔和變暗、少量氣泡；換句時不重播整個對話框的彈出動畫，只讓文字淡入
    dlg.className = 'dialog ' + (pg.kind || 'story') + (story && first ? ' enter' : '') + (story && !pg.icon ? ' narration' : '') + (story && pg.name ? ' named' : '');
    $('dialogName').textContent = pg.name || '';
    $('dialogText').innerHTML = pg.text;
    $('dialogOk').textContent = pg.button || (dialogIndex < dialogPages.length - 1 ? '▶' : '✔');
    const speaker = pg.icon ? (pg.name || '') + JSON.stringify(pg.icon) : null;
    if (!story || first || speaker !== lastSpeaker) drawDialogIcon(pg.icon, story); // 同一個角色連續說話：頭像不重畫、不重新登場
    const icon = $('dialogIcon');
    if (story && speaker && speaker !== lastSpeaker) { icon.classList.remove('enter'); void icon.offsetWidth; icon.classList.add('enter'); } // 角色登場：淡入＋輕微游進
    lastSpeaker = story ? speaker : null;
    const card = dlg.querySelector('.dialog-card');
    if (!story || first) { card.classList.remove('pop'); void card.offsetWidth; card.classList.add('pop'); }
    const body = dlg.querySelector('.dialog-body');
    if (story && !first) { body.classList.remove('swap'); void body.offsetWidth; body.classList.add('swap'); }
    startTyping(story);
  }
  // 逐字顯示：把台詞裡的每一段文字（含 <b>、<br>、<small> 等排版）先清空，再依序一個字一個字補回去，排版不變
  function startTyping(story) {
    typing = null;
    $('dialog').classList.remove('ready');
    if (!story) { readyAt = performance.now(); $('dialog').classList.add('ready'); return; }
    const nodes = [], walker = document.createTreeWalker($('dialogText'), NodeFilter.SHOW_TEXT);
    let total = 0;
    for (let n = walker.nextNode(); n; n = walker.nextNode()) { const full = [...n.nodeValue]; nodes.push({ n, full }); total += full.length; n.nodeValue = ''; }
    // 每個字的出現時間：基本間隔 1 / typeCps 秒，標點後再加 punctPause（第六十四節）
    const chars = nodes.flatMap((x) => x.full), base = 1 / CONFIG.story.typeCps, pp = CONFIG.story.punctPause || {};
    const CLOSERS = '」』）)】》"';
    const at = []; let t = 0, hold = 0, pending = 0;
    for (let k = 0; k < chars.length; k++) {
      t += base + hold; hold = 0;
      at.push(t); // 前 k + 1 個字在 t 秒時全部出現
      const ch = chars[k], next = chars[k + 1];
      if (next == null) break; // 最後一個字之後不停頓
      pending = Math.max(pending, pp[ch] || 0);
      if (CLOSERS.includes(next)) continue; // 標點後緊接收尾符號（例如「！」）：停頓延到收尾符號之後
      hold = pending; pending = 0;
    }
    typing = { nodes, total, shown: 0, t: 0, at };
    updateDialogTyping(0);
  }
  function setTyped(count) {
    let left = count;
    for (const { n, full } of typing.nodes) { const k = Math.max(0, Math.min(full.length, left)); n.nodeValue = full.slice(0, k).join(''); left -= full.length; }
  }
  function finishTyping() {
    if (!typing) return;
    setTyped(typing.total);
    typing = null;
    readyAt = performance.now();
    $('dialog').classList.add('ready'); // 點擊提示（繼續按鈕輕輕浮動）
  }
  function updateDialogTyping(dt) {
    if (!typing) return;
    typing.t += dt;
    let k = typing.shown;
    while (k < typing.total && typing.at[k] <= typing.t) k++;
    if (k >= typing.total) return finishTyping();
    if (k !== typing.shown) { typing.shown = k; setTyped(k); }
  }
  function drawDialogIcon(icon, story = false) {
    const cv = $('dialogIcon'), c = cv.getContext('2d');
    const dpr = window.devicePixelRatio || 1, S = story ? 96 : 72; // 劇情頁頭像較大
    cv.width = S * dpr; cv.height = S * dpr;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, S, S);
    cv.hidden = !icon;
    cv.classList.toggle('qq', !!(icon && icon.qq)); // QQ 頭像自帶玻璃外環：外框改透明，不重複一圈
    if (!icon) return;
    try {
      if (icon.monster && typeof Art.drawMonster === 'function') Art.drawMonster(c, icon.monster, S / 2 + 2, S / 2 + 4, S * 0.52, { time: 1, portrait: true }); // 怪物頭像（鯊魚王）
      else if (icon.whale && typeof Art.drawWhale === 'function') Art.drawWhale(c, S / 2, S / 2 + 4, S * 1.1); // 大鯨魚頭像
      else if (icon.qq && typeof Art.drawQQPortrait === 'function') Art.drawQQPortrait(c, S / 2, S / 2, S); // QQ 頭像（沒有黃色圓環，改玻璃外環）
      else if (icon.brother && typeof Art.drawBrother === 'function') Art.drawBrother(c, S / 2, S / 2 + 2, S * 0.95, { slim: icon.slim }); // 兄弟頭像
      else Art.drawPiece(c, icon.color || 0, icon.kind || 'normal', 4, 4, S - 8, { scale: 1, time: 0 });
    } catch (e) { /* 美術函式出錯就不畫 */ }
  }
  function dialogNext() {
    if (!dialogOpen || dialogClosing) return;
    if (typing) { finishTyping(); sfx('click'); return; } // 文字還沒顯示完：先顯示完整，不換下一句
    if (performance.now() - readyAt < CONFIG.story.guardSec * 1000) return; // 剛顯示完整：避免連點跳過
    sfx('click');
    if (dialogIndex < dialogPages.length - 1) { dialogIndex++; renderDialogPage(); return; }
    const done = dialogDone;
    if (!isStoryPage(dialogPages[dialogIndex])) { closeDialog(); if (done) done(); return; }
    // 劇情結束：角色與對話框淡出、棋盤恢復亮度；淡出期間仍算對話中（棋盤不能操作），結束後才正式開始（只觸發一次）
    dialogClosing = true;
    $('dialog').classList.add('closing');
    const seq = dialogSeq;
    setTimeout(() => {
      if (seq !== dialogSeq) return; // 淡出途中已經被別的流程關掉或換成新的對話框
      closeDialog();
      if (done) done();
    }, CONFIG.story.fadeSec * 1000);
  }
  function closeDialog() {
    if (pauseStart != null) { levelStart += performance.now() - pauseStart; pauseStart = null; } // 補回暫停的時間
    dialogOpen = false; dialogDone = null; dialogClosing = false; typing = null; dialogSeq++;
    $('dialog').hidden = true;
  }
  // 劇情頁：點對話區任何地方都能繼續（按鈕本身另有監聽，不重複觸發）；新手教學維持只按按鈕
  $('dialog').addEventListener('click', (e) => {
    if (e.target.closest('#dialogOk') || !dialogOpen || !isStoryPage(dialogPages[dialogIndex])) return;
    dialogNext();
  });
  $('dialogOk').addEventListener('click', dialogNext);
  document.addEventListener('keydown', (e) => { if (dialogOpen && !paused && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); dialogNext(); } });

  // ---------- 劇情（企畫書 3.2：初次進入第一關播放 QQ 開場台詞；之後每章第一關的劇情在下一階段加入） ----------
  const QQ_ICON = { kind: 'dolphin', color: 0, qq: true }; // qq：用 QQ 專屬頭像（玻璃外環，第五十五節）；海豚道具的教學圖示不受影響
  const STORY = {
    '1-1': [
      { name: 'QQ', icon: QQ_ICON, text: '可惡的鯊魚壞蛋，竟然綁架了我的兄弟們！' },
      { name: 'QQ', icon: QQ_ICON, text: '兄弟們，我來了！' },
      { name: 'QQ', icon: QQ_ICON, text: '我會率領海洋軍團把你們救出來的！', button: '✔ 出發！' },
    ],
  };
  // 救援戰開場（第一次進入時；看完才開始倒數，因為對話框開著時計時暫停）
  STORY['3-7'] = [ // 救援小Ｑ（原 3-3）
    { name: 'QQ', icon: QQ_ICON, text: '是小Ｑ！他被關在籠子裡……還在呼呼大睡！' },
    { kind: 'tutorial', name: '救援戰', icon: QQ_ICON, text: '在小Ｑ下方的<b>藍色倒數條</b>歸零前打倒頭目，就能救出小Ｑ！<br><small>倒數條歸零，小Ｑ就會睡死……</small>', button: '✔ 救人！' },
  ];
  // ---------- 各章第一關的章節劇情（企畫書第四、五節；第一次進入時播放，看過就不再出現） ----------
  // 旁白依企畫書各章劇情改寫；角色台詞是配合劇情寫的短句，之後可以再調整。
  const XQ_ICON = { brother: true };
  const WHALE = '大鯨魚'; // 大鯨魚是 QQ 的弟弟（體型最大、年紀最小）
  const WHALE_ICON = { whale: true };
  STORY['2-1'] = [
    { name: '', text: 'QQ 一行人沿著鯊魚留下的線索，來到海藻茂密、視線不佳的海藻森林。' },
    { name: '', text: '許多鯊魚陣營的海洋生物，正躲在海藻後面盯著他們……' },
    { name: WHALE, icon: WHALE_ICON, text: '「QQ大哥……這裡好暗，我有點怕……」' },
    { name: 'QQ', icon: QQ_ICON, text: '「別怕，跟緊我！鯊魚壞蛋的線索就在前面！」', button: '✔ 前進！' },
  ];
  STORY['3-1'] = [
    { name: '', text: 'QQ 一行人來到滿是古老沉船與海底遺跡的海域。' },
    { name: '', text: '他們打聽到——小Ｑ就被關在這片遺跡的最深處！' },
    { name: 'QQ', icon: QQ_ICON, text: '「小Ｑ，再撐一下，我們馬上就來救你！」', button: '✔ 前進！' },
  ];
  STORY['4-1'] = [
    { name: '', text: '救出小Ｑ後，QQ 一行人繼續追查火箭的下落。' },
    { name: '', text: '他們潛入光線稀少的深海，四周漂著一隻隻發光的水母，好像藏著未知的危險。' },
    { name: '小Ｑ', icon: XQ_ICON, text: '「好暗喔……我又有點想睡了……」' },
    { name: 'QQ', icon: QQ_ICON, text: '「不准睡！我們還要去救火箭！」', button: '✔ 前進！' },
  ];
  STORY['5-1'] = [
    { name: '', text: 'QQ 一行人來到寒冷的極地海域。' },
    { name: '', text: '鯊魚陣營已經在這裡建立了重要據點——離火箭被關的地方越來越近了。' },
    { name: WHALE, icon: WHALE_ICON, text: '「好、好冷……」' },
    { name: '小Ｑ', icon: XQ_ICON, text: '「唔……好想睡覺喔……」' },
    { name: 'QQ', icon: QQ_ICON, text: '「再忍耐一下，火箭就在前面等我們！」', button: '✔ 前進！' },
  ];
  STORY['6-1'] = [
    { name: '', text: 'QQ 一行人終於追蹤到鯊魚陣營的核心基地——鯊魚軍事要塞。' },
    { name: '', text: '火箭就被關押在這裡！' },
    { name: 'QQ', icon: QQ_ICON, text: '「突破鯊魚軍團的最後防線，把火箭救出來！」', button: '✔ 前進！' },
  ];
  // 第 7 章開場（企畫書第五章：兄弟團聚，QQ 提議去找鯊魚王比試）
  STORY['7-1'] = [
    { name: '', text: 'QQ、小Ｑ、火箭與大鯨魚終於團聚了！' },
    { name: '', text: '救援任務已經完成，但他們發現——<br>鯊魚王的城堡就在附近。' },
    { name: 'QQ', icon: QQ_ICON, text: '「既然都已經到這裡了，不然去找鯊魚王比試一下吧！」' },
    { name: '', text: '兄弟們決定一起前往鯊魚王的城堡，展開最後的挑戰！', button: '✔ 出發！' },
  ];
  // 鯊魚王最終戰（使用者補充的企畫書）：登場時高傲自信、戰敗後坦然認可對手。台詞照原文。
  const SHARK_ICON = { monster: 'sharkking' };
  STORY['7-7'] = [ // 鯊魚王登場（原 7-3）
    { name: '鯊魚王', icon: SHARK_ICON, text: '「哼！鯊魚家族一直以來都是海洋中最強大的霸主！」' },
    { name: '鯊魚王', icon: SHARK_ICON, text: '「區區一隻海豚，也敢挑戰本王嗎？」', button: '✔ 開戰！' },
  ];
  // 打倒頭目後、過關結算前播放（每次都播）
  const DEFEAT_STORY = {
    '7-7': [ // 鯊魚王戰敗（原 7-3）
      { name: '鯊魚王', icon: SHARK_ICON, text: '「沒想到……我竟然會輸給你們……」' },
      { name: '鯊魚王', icon: SHARK_ICON, text: '「我輸了，你們海豚實在是太強了！」' },
      { name: '鯊魚王', icon: SHARK_ICON, text: '「我承認，你們確實有實力！」' },
    ],
  };
  // 最終結局【暫定】（企畫書「章節最終結局」尚未定案）：鯊魚王戰敗台詞之後播放，每次打倒鯊魚王都播。
  // 角色個性沿用既有設定：小Ｑ愛睡、火箭纖細、大鯨魚是年紀最小的弟弟。
  const ROCKET_ICON = { brother: true, slim: true };
  const ENDING_STORY = [
    { name: '', text: '鯊魚王坦然認輸，深海城堡恢復了平靜。' },
    { name: 'QQ', icon: QQ_ICON, text: '「哈哈！沒想到我們真的打贏鯊魚王了！」' },
    { name: '火箭', icon: ROCKET_ICON, text: '「嘿嘿，我們海豚家族果然最強！」' },
    { name: '小Ｑ', icon: XQ_ICON, text: '「打完了嗎……那我可以回家睡覺了吧……」' },
    { name: WHALE, icon: WHALE_ICON, text: '「QQ大哥好厲害！我們一起回家吧！」' },
    { name: '', text: '就這樣，QQ 兄弟們一起踏上回家的路。', button: '✔ 回家！' },
  ];
  STORY['6-7'] = [ // 救援火箭（原 6-3）
    { name: 'QQ', icon: QQ_ICON, text: '是火箭！他也被關在籠子裡……一樣在呼呼大睡！' },
    { kind: 'tutorial', name: '救援戰', icon: QQ_ICON, text: '在火箭下方的<b>藍色倒數條</b>歸零前打倒頭目，就能救出火箭！<br><small>倒數條歸零，火箭就會睡死……</small>', button: '✔ 救人！' },
  ];
  async function playLevelStory(id) {
    const lv = LEVELS[levelIndex];
    const repeat = lv && (lv.rescue || lv.final || lv.indexInChapter === 0); // 救援戰開場、最終頭目登場、各章第一關劇情：每次進入都播放
    if (!STORY[id] || (save.story[id] && !repeat)) return;
    const token = battleToken;
    await showDialog(STORY[id]);
    if (token !== battleToken) return;
    save.story[id] = true;
    saveGame();
  }

  // ---------- 新手教學（企畫書第三節：第一次消除某種生物、第一次產生某種道具時說明一次） ----------
  // 合成規則維持目前版本（使用者決定）：4 連 → 橫／直消除、L → 炸彈、T → 雷射、直線 5 連 → 彩虹、兩個道具互換 → 海豚。
  const iconOf = (animal) => ({ color: Math.max(0, Art.palette.findIndex((p) => p.animal === animal)) });
  const TUTORIALS = {
    c_fish:    { name: '小丑魚', icon: () => iconOf('fish'), text: '攻擊一隻怪物，造成高額單體傷害。<br><small>點怪物可以指定小丑魚、螃蟹、水母的目標。</small>' },
    c_crab:    { name: '螃蟹', icon: () => iconOf('crab'), text: '攻擊一隻怪物，<b>無視防禦</b>，對付硬殼怪物很有用。' },
    c_star:    { name: '海星', icon: () => iconOf('star'), text: '對<b>所有怪物</b>連續攻擊。' },
    c_jelly:   { name: '水母', icon: () => iconOf('jelly'), text: '<b>降低怪物的防禦</b>，讓其他攻擊打得更痛。' },
    c_turtle:  { name: '海龜', icon: () => iconOf('turtle'), text: '<b>增加你的防禦</b>，減少受到的傷害。<br><small>怪物攻擊後會重置。</small>' },
    c_octopus: { name: '章魚', icon: () => iconOf('octopus'), text: '<b>提高閃避率</b>，有機會完全躲開攻擊。<br><small>怪物攻擊後會重置。</small>' },
    i_lineH:   { name: '4 連道具', icon: () => ({ color: iconOf('fish').color, kind: 'lineH' }), text: '4 個連成一線就會出現。<br>消除時清掉<b>一整排或一整列</b>！', qq: '哇！一次清掉一整排！' },
    i_bomb:    { name: '炸彈', icon: () => ({ color: iconOf('fish').color, kind: 'bomb' }), text: '連成 L 形就會出現。<br>消除時<b>炸掉周圍一圈</b>！', qq: '轟！好大的威力！' },
    i_laser:   { name: '雷射', icon: () => ({ color: iconOf('fish').color, kind: 'laser' }), text: '連成 T 形就會出現。<br>消除時<b>清掉十字的一排和一列</b>！', qq: '這道光好帥！' },
    i_rainbow: { name: '彩虹方塊', icon: () => ({ kind: 'rainbow' }), text: '5 個連成一直線就會出現。<br>和任何方塊交換，<b>清掉全場那種顏色</b>！', qq: '好漂亮的彩虹！' },
    i_dolphin: { name: '海豚方塊', icon: () => ({ kind: 'dolphin' }), text: '兩個道具互換時會出現。<br>和一般方塊交換<b>清掉最外圈</b>；和道具交換發動<b>海豚大合體</b>！', qq: '是我們海豚家族的力量！' },
  };
  // 第 1 章特殊小兵：第一次進入有牠的關卡時說明一次（普通型的俠盜蝴蝶魚不說明）
  TUTORIALS.m_armorclam   = { name: '盔甲巨蛤蜊', icon: () => ({ monster: 'armorclam' }), text: '穿著厚重盔甲，<b>防禦力極高</b>，一般攻擊幾乎打不痛。<br><small>用<b>螃蟹</b>的無視防禦攻擊，或先用水母削弱防禦！</small>' };
  TUTORIALS.m_gemurchin   = { name: '紫鑽海膽', icon: () => ({ monster: 'gemurchin' }), text: '水晶尖刺超堅硬，<b>每次攻擊只會受到 1 點傷害</b>。<br><small>海星的每一段攻擊都算一次，多消海星！海豚大合體不受限制。</small>' };
  TUTORIALS.m_nurseshrimp = { name: '護士清潔蝦', icon: () => ({ monster: 'nurseshrimp' }), text: '不會攻擊，但每隔 2 步會<b>治療</b>受傷最重的夥伴（不會治療自己）。<br><small>點牠指定為目標，優先打倒牠！</small>' };
  TUTORIALS.m_eelguard    = { name: '海鰻守衛', icon: () => ({ monster: 'eelguard' }), text: '<b>菁英</b>守衛，攻擊、防禦、血量都比海馬騎士高。<br><small>先用水母削弱防禦，或用螃蟹硬打！</small>' };
  TUTORIALS.m_gobysniper  = { name: '蝦虎魚狙擊手', icon: () => ({ monster: 'gobysniper' }), text: '血量很少，但<b>攻擊力很高</b>。<br><small>點牠指定為目標，優先打倒牠！</small>' };
  TUTORIALS.m_seaslug     = { name: '海蛞蝓', icon: () => ({ monster: 'seaslug' }), text: '看起來呆呆的，倒數歸零時會<b>水母化</b>：<br>面板上的方塊全部變成水母（道具不受影響），而且你會被<b>硬控 2 回合</b>不能操作！<br><small>倒數變成藍色時要小心，趁早打倒牠！</small>' };
  TUTORIALS.m_lobster     = { name: '龍蝦重裝戰士', icon: () => ({ monster: 'lobster' }), text: '穿著厚重盔甲的<b>重裝戰士</b>，血多又硬。<br><small>螃蟹無視防禦、水母削弱防禦都很有效！</small>' };
  TUTORIALS.m_seasnake    = { name: '海蛇刀疤刺客', icon: () => ({ monster: 'seasnake' }), text: '動作超快，<b>每一步都會攻擊</b>。<br><small>傷害不高，但會一直累積，記得疊防禦！</small>' };
  TUTORIALS.m_horseshoe   = { name: '盾牌戰士鱟', icon: () => ({ monster: 'horseshoe' }), text: '每次攻擊後會<b>治療</b>受傷最重的夥伴（不會治療自己），並讓<b>所有敵人防禦 +1</b>（會一直累積）。<br><small>打倒牠，牠加的防禦就會全部消失！</small>' };
  TUTORIALS.m_bluejelly   = { name: '藍色水母', icon: () => ({ monster: 'bluejelly' }), text: '防禦非常高。只要牠在場上，<b>海星的範圍攻擊會全部被牠吸走</b>，其他敵人不會受傷！<br><small>有好幾隻時，由目前血量最高的那隻承受。用螃蟹（無視防禦）或水母（削弱防禦）對付牠；海豚大合體不受影響。</small>' };
  TUTORIALS.m_pinkjelly   = { name: '粉紅色水母', icon: () => ({ monster: 'pinkjelly' }), text: '倒數歸零時<b>不攻擊</b>，改為<b>治療</b>血量比例最低的夥伴。<br><small>大家都滿血時不會治療。先打倒牠，敵人就不會一直回血！</small>' };
  TUTORIALS.m_greenjelly  = { name: '綠色水母', icon: () => ({ monster: 'greenjelly' }), text: '毒液攻擊<b>無視你的防禦</b>，海龜的防禦擋不住！<br><small>章魚的迴避仍然有效。</small>' };
  TUTORIALS.m_orangejelly = { name: '橘色水母', icon: () => ({ monster: 'orangejelly' }), text: '動作很快，每次輪到牠都會<b>連續攻擊 2 次</b>。<br><small>每一下都會分別計算迴避和防禦。</small>' };
  TUTORIALS.m_purplejelly = { name: '紫色水母', icon: () => ({ monster: 'purplejelly' }), text: '各方面都很平均，最大的特色是<b>血量特別多</b>，要有耐心慢慢打。' };
  TUTORIALS.m_emperorpenguin = { name: '帝王企鵝', icon: () => ({ monster: 'emperorpenguin' }), text: '極地冰海的居民，<b>沒有特殊能力</b>，各項數值平均。' };
  TUTORIALS.m_crabeaterseal  = { name: '食蟹海豹', icon: () => ({ monster: 'crabeaterseal' }), text: '圓滾滾的海豹，<b>沒有特殊能力</b>，血量比較多。' };
  TUTORIALS.m_chinstrap      = { name: '帽帶企鵝', icon: () => ({ monster: 'chinstrap' }), text: '圍著<b>藍色小圍巾</b>的企鵝，白臉上那條細細的黑線就是牠名字裡的「帽帶」。<b>沒有特殊能力</b>；血量少，但攻擊比較頻繁。' };
  TUTORIALS.m_furseal        = { name: '南極毛皮海獅', icon: () => ({ monster: 'furseal' }), text: '一直在呼呼大睡……<b>沒有特殊能力</b>，攻擊間隔很長，但打起來比較痛。' };
  TUTORIALS.m_barracuda  = { name: '梭魚', icon: () => ({ monster: 'barracuda' }), text: '鯊魚軍團的一般士兵，<b>沒有特殊能力</b>，各項數值普通。' };
  TUTORIALS.m_grouper    = { name: '石斑魚', icon: () => ({ monster: 'grouper' }), text: '穿著護甲的防禦兵：<b>防禦較高</b>，但攻擊偏低。<br><small>用螃蟹（無視防禦）或水母（削弱防禦）對付牠。</small>' };
  TUTORIALS.m_bullshark  = { name: '公牛鯊', icon: () => ({ monster: 'bullshark' }), text: '全身厚重裝甲的重裝兵：<b>血量多、防禦高</b>，但攻擊力低。<br><small>很耐打，螃蟹和水母是好幫手。</small>' };
  TUTORIALS.m_hammerhead = { name: '雙髻鯊', icon: () => ({ monster: 'hammerhead' }), text: '高速突擊兵，每次輪到牠都會<b>連續攻擊 2 次</b>；血量多，但防禦很低。<br><small>每一下都會分別計算迴避和防禦。</small>' };
  TUTORIALS.m_greatwhite = { name: '大白鯊', icon: () => ({ monster: 'greatwhite' }), text: '鯊魚王的精銳戰士：<b>血量、攻擊、防禦都很高</b>，沒有特殊能力。<br><small>先疊好防禦，再用螃蟹、水母慢慢削。</small>' };
  TUTORIALS.m_thresher   = { name: '長尾鯊', icon: () => ({ monster: 'thresher' }), text: '用長尾巴高速突擊，每次輪到牠都會<b>連續攻擊 3 次</b>。<br><small>每一下都會分別計算迴避和防禦。</small>' };
  TUTORIALS.m_angler      = { name: '深海燈籠魚王', icon: () => ({ monster: 'angler' }), text: '<b>菁英</b>怪物，血量、防禦、攻擊都特別高。<br><small>準備好道具再一口氣打倒牠！</small>' };
  // 頭目招式：第一次看到紫色倒數（下一次是招式）時說明一次
  for (const [type, sk] of Object.entries(CONFIG.bossSkills))
    TUTORIALS['b_' + type] = { name: `頭目招式「${sk.name}」`, icon: () => ({ monster: type }), text: `攻擊倒數變成<b>紫色</b>時，下一次攻擊就是招式！<br>${sk.text}` };
  // ======================= 兄弟救援戰（企畫書第六節） =======================
  // 狀態只會從 running 變成 success 或 fail 其中一個，之後不會再變，成功與失敗不會同時發生：
  //   success：頭目全滅（killTime 有值）的那一刻倒數就停止，之後 win() 前播放救援演出。
  //   fail：倒數歸零且頭目還活著 → 立即結束戰鬥（battleToken++ 中止這一步剩下的流程）。
  // 倒數用關卡計時（實際經過時間；只有對話框開著時暫停），玩家發呆時照樣倒數。
  let rescueState = null, rescueOpen = 0, rescueFailT = 0, rescueFirst = null, unlockBaseline = null;
  function rescueOf() {
    const lv = LEVELS[levelIndex];
    return lv && lv.rescue && CONFIG.rescue[lv.rescue] ? { id: lv.rescue, ...CONFIG.rescue[lv.rescue] } : null;
  }
  const levelSecs = () => ((pauseStart ?? performance.now()) - levelStart) / 1000;
  function rescueLeft() {
    const r = rescueOf();
    if (!r) return null;
    if (rescueState === 'fail') return 0;
    return Math.max(0, r.seconds - (killTime != null ? killTime : levelSecs()));
  }
  function rescueCheckTimeout() {
    if (rescueState !== 'running' || over || killTime != null || rescueLeft() > 0) return false;
    rescueTimeout();
    return true;
  }
  async function rescueTimeout() {
    const r = rescueOf();
    rescueState = 'fail';
    flushBags(); // 第一百零八節
    battleToken++; // 中止這一步還沒跑完的消除、光點與怪物攻擊
    const token = battleToken;
    pendingOrbs = [];
    over = true; busy = false;
    lockBoard();
    monsters.forEach((m) => { m.chargeT = null; });
    music(null);
    sfx('lose');
    lastResult = { result: 'rescueFail', time: r.seconds };
    await sleep(2200); // 先看一下睡得更熟的搞笑演出
    if (token !== battleToken) return;
    showOverlay(`${r.name}睡死了……`, '💤', `藍色倒數條歸零了，${r.name}還是叫不醒……<br>在倒數結束前打倒頭目，再試一次吧！`, { next: false, again: '再試一次' });
  }
  const RESCUE_LINES = {
    xiaoq: [
      { name: '小Ｑ', icon: { brother: true }, text: '「我在哪……？」<br>「我還沒睡飽餒……」' },
      { name: 'QQ', icon: QQ_ICON, text: '「小Ｑ！你終於醒了！」<br>「你被鯊魚壞蛋抓走了！我們是來救你的！」' },
    ],
    rocket: [
      { name: '火箭', icon: { brother: true, slim: true }, text: '「我在哪……？」<br>「我還沒睡飽餒……」' },
      { name: 'QQ', icon: QQ_ICON, text: '「火箭！你也被鯊魚壞蛋抓走了！」<br>「快醒醒，我們已經把你救出來了！」' },
    ],
  };
  async function rescueSuccess() {
    const r = rescueOf(), token = battleToken;
    rescueState = 'success';
    sfx('unlock');
    await sleep(1500); // 籠子升起、海豚醒來（drawRescue 依 rescueOpen 播放）
    if (token !== battleToken) return;
    unlockBaseline = CONFIG.chapters.map((c, i) => chapterUnlocked(i)); // 救出兄弟可能解鎖章節（第 7 章）：記下救出前的狀態給結算畫面比較
    rescueFirst = save.rescued[r.id] ? null : r; // 第一次救出：解鎖永久能力（結算畫面註明）
    save.rescued[r.id] = true;
    saveGame();
    if (RESCUE_LINES[r.id]) await showDialog(RESCUE_LINES[r.id]); // 每次救援成功都播放兄弟對話
  }
  function drawRescue(dt) {
    const r = rescueOf();
    if (!r) return;
    if (rescueState === 'success') rescueOpen = Math.min(1, rescueOpen + dt / 1.2);
    if (rescueState === 'fail') rescueFailT = Math.min(1, rescueFailT + dt / 0.6);
    const L = monsterLayout(monsters.length), left = rescueLeft();
    if (has('drawRescueCage')) Art.drawRescueCage(mctx, L.cx, L.cy - L.sz * 0.16, L.sz * 1.0,
      { time, remain: left / r.seconds, label: fmtTime(Math.ceil(left)), name: r.name, open: rescueOpen, fail: rescueFailT, slim: !!r.slim });
  }

  let pendingTutorials = [];
  // 第一次消除某種生物：在消除動畫之前立刻介紹（cells 依消除順序；同時有多種新生物時依序一頁一頁介紹）。
  // 介紹框開著時 resolveBoard 停在這裡：棋盤保持目前組合、不會落下、怪物不會攻擊，關卡計時由 showDialog 暫停。
  async function introCreatures(cells) {
    for (const [r, c] of cells) {
      const p = board[r][c];
      if (p && !colorless(p)) noteTutorial('c_' + Art.palette[p.color].animal);
    }
    // 介紹框避開這次的組合：放在組合上方、下方空間比較大的那一邊（棋盤上緣或下緣）；背景只稍微變暗，玩家看得到組合
    const rows = cells.map(([r]) => r), top = Math.min(...rows), bottom = ROWS - 1 - Math.max(...rows);
    await showPendingTutorials((id) => id.startsWith('c_'), bottom >= top ? 'match-intro place-bottom' : 'match-intro place-top');
  }
  function noteTutorial(id) {
    if (!TUTORIALS[id] || save.tutorials[id] || pendingTutorials.includes(id)) return;
    pendingTutorials.push(id);
  }
  // filter：只顯示符合的教學（消除途中只介紹生物 c_，道具與怪物招式照舊在這一步結束後才顯示）
  async function showPendingTutorials(filter = null, place = '') { // place：額外加在對話框上的 class（消除途中的介紹用）
    const ids = pendingTutorials.filter((id) => !filter || filter(id));
    if (!ids.length) return;
    ids.sort((a, b) => (a[0] === b[0] ? 0 : a[0] === 'c' ? -1 : 1)); // 先介紹生物，再介紹道具
    pendingTutorials = pendingTutorials.filter((id) => !ids.includes(id));
    const token = battleToken;
    await showDialog(ids.map((id) => {
      const t = TUTORIALS[id];
      return { kind: 'tutorial' + (place ? ' ' + place : ''), name: t.name, icon: t.icon(), text: t.text + (t.qq ? `<div class="dialog-qq">QQ：「${t.qq}」</div>` : '') };
    }));
    if (token !== battleToken) return;
    ids.forEach((id) => (save.tutorials[id] = true));
    saveGame();
  }

  // 重新開始、再玩一次、下一關也走泡泡轉場（第四十九節，製作人要求）；測試用的 Game.restart 仍直接切換
  // 戰鬥下方的「重新開始本關」「主選單」改成先問一次（第六十三節）；結算畫面的按鈕照舊直接執行
  $('restartBtn').addEventListener('click', () => pauseConfirm('restart', 'battle'));
  $('againBtn').addEventListener('click', () => enterLevel(levelIndex));
  $('nextBtn').addEventListener('click', () => { const n = nextLevelInfo(); if (n.index >= 0) enterLevel(n.index); });
  $('menuBtn').addEventListener('click', () => pauseConfirm('menu', 'battle'));
  $('toMenuBtn').addEventListener('click', showMenu);
  $('resetSaveBtn').addEventListener('click', () => {
    if (!confirm('確定要清除存檔嗎？金幣、生物等級、星數與最佳紀錄都會歸零，無法復原。（各關的通關次數與海洋生物圖鑑會保留）')) return;
    resetSave();
  });
  function resetSave() {
    const keep = save.clears || {}; // 各關歷史通關次數不歸零（企劃書：重置進度不可重新領首通獎勵）
    const keepCodex = save.codex || {}; // 圖鑑紀錄也不歸零：已發現、已解鎖、已領取的獎勵都保留，不能重複領（第五十九節）
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* 忽略 */ }
    save = defaultSave();
    save.clears = keep; save.clearsV1 = true; save.codex = keepCodex;
    applySave();
    saveGame();
    renderMenu();
  }
  // ======================= 戰鬥暫停與二次確認（第六十三節）=======================
  // 面板狀態 pauseMode：null（關）／'pause'（暫停面板）／'menu'（返回主選單確認）／'restart'（重新開始確認）
  // pauseFrom：確認面板從哪裡打開（'pause' → 取消回到暫停面板；'battle' → 取消直接回到戰鬥）
  // 任何一個面板開著時戰鬥都是暫停的；確認後先解除暫停，再走原本的返回主選單／重新開始流程（舊的這一場由 battleToken 中止）
  let pauseMode = null, pauseFrom = null, pauseActing = false, pauseOwnsClock = false;
  function setPaused(p) {
    if (p === paused) return;
    paused = p;
    const now = performance.now();
    if (p) {
      // 關卡計時（含救援倒數、星級預覽）沿用對話框的暫停方式；對話框已經暫停計時的話不重複處理
      pauseOwnsClock = pauseStart == null;
      if (pauseOwnsClock) pauseStart = now;
      selected = null; dragStart = null; hint = null;
      peekEnd();
    } else if (pauseOwnsClock && pauseStart != null) {
      levelStart += now - pauseStart; pauseStart = null; pauseOwnsClock = false;
    }
    if (has('setPaused')) Art.setPaused(p); // 特效層的光點、衝擊也一起停住
    document.body.classList.toggle('battle-paused', p);
  }
  const canPause = () => !$('gameScreen').hidden && !over && !diving;
  const PAUSE_TEXT = {
    pause: { title: '⏸ 暫停中', text: '戰鬥已暫停，準備好再繼續。' },
    menu: { title: '確定返回主選單嗎？', text: '目前的戰鬥進度將會結束，確定要離開嗎？' },
    restart: { title: '確定重新開始本關嗎？', text: '重新開始後，目前的戰鬥進度將會重置，確定要重新開始嗎？' },
  };
  function renderPausePanel() {
    const t = PAUSE_TEXT[pauseMode];
    $('pauseTitle').textContent = t.title;
    $('pauseText').textContent = t.text;
    $('pausePanel').dataset.mode = pauseMode;
    const box = $('pauseBtns');
    box.innerHTML = '';
    const add = (label, cls, fn) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn ' + cls; b.textContent = label;
      b.addEventListener('click', fn);
      box.appendChild(b);
      return b;
    };
    let safe;
    if (pauseMode === 'pause') {
      safe = add('▶ 繼續遊戲', 'primary pause-main', pauseResume);
      add('↻ 重新開始本關', 'pause-sub', () => pauseConfirm('restart', 'pause'));
      add('⌂ 主選單', 'pause-sub', () => pauseConfirm('menu', 'pause'));
    } else {
      // 製作人指定：取消在左、確認在右，確認按鈕是主要按鈕（薄荷螢光）；鍵盤預設焦點仍放在取消，誤按 Enter 不會離開或重置
      safe = add(pauseFrom === 'pause' ? '取消' : '繼續遊戲', 'pause-sub', pauseCancel);
      add(pauseMode === 'menu' ? '返回主選單' : '重新開始', 'primary pause-main', pauseConfirmed);
    }
    safe.focus({ preventScroll: true }); // 預設焦點放在安全的按鈕：誤按 Enter 只會繼續／取消
  }
  function openPausePanel(mode, from) {
    pauseMode = mode; pauseFrom = from;
    setPaused(true);
    $('pausePanel').hidden = false;
    renderPausePanel();
  }
  function closePausePanel() {
    pauseMode = null; pauseFrom = null;
    $('pausePanel').hidden = true;
  }
  function pauseOpen() {
    if (pauseMode || pauseActing || !canPause()) return;
    openPausePanel('pause', 'battle');
  }
  function pauseResume() {
    if (pauseActing) return;
    closePausePanel();
    setPaused(false);
  }
  function pauseConfirm(mode, from) {
    if (pauseActing) return;
    // 戰鬥已經結束（結算中）或轉場中：沒有進度會遺失，照原本流程直接執行
    if (!pauseMode && !canPause()) {
      if (diving) return;
      if (mode === 'menu') showMenu(); else enterLevel(levelIndex);
      return;
    }
    openPausePanel(mode, from);
  }
  function pauseCancel() {
    if (pauseActing) return;
    if (pauseFrom === 'pause') { pauseMode = 'pause'; pauseFrom = 'battle'; renderPausePanel(); return; } // 回到暫停面板，仍然暫停
    pauseResume();
  }
  function pauseConfirmed() {
    if (pauseActing || !pauseMode) return;
    pauseActing = true; // 防連點：確認只執行一次
    const mode = pauseMode;
    $('pauseBtns').querySelectorAll('button').forEach((b) => { b.disabled = true; });
    closePausePanel();
    setPaused(false); // 先解除暫停，等待中的舊流程才能結束（battleToken 會讓它們不再生效）
    try {
      if (mode === 'menu') showMenu(); else enterLevel(levelIndex);
    } finally {
      pauseActing = false;
    }
  }
  $('pauseBtn').addEventListener('click', pauseOpen);
  // 鍵盤：Escape ＝ 取消／繼續（不會觸發離開或重置）；面板開著時 Enter 只作用在目前有焦點的按鈕（預設是安全的那顆）
  document.addEventListener('keydown', (e) => {
    if (!pauseMode || e.key !== 'Escape') return;
    e.preventDefault();
    if (pauseMode === 'pause') pauseResume(); else pauseCancel();
  });

  // 除錯模式：一般玩家看不到，網址加 ?debug=1 才顯示按鈕（開發用；功能本身不變）
  if (new URLSearchParams(location.search).get('debug') === '1') $('debugBtn').hidden = false;
  $('debugBtn').addEventListener('click', () => {
    debug = !debug;
    $('debugBtn').classList.toggle('on', debug);
    $('debugPanel').classList.toggle('show', debug);
    $('debugLog').textContent = debug ? '除錯模式已開啟：消除時會放慢，並框出判斷結果，下方列出每波戰鬥與怪物攻擊。\n青色實線 = 橫線，粉紅虛線 = 直線，黃圈 = 交點\n\n' : '';
  });
  window.addEventListener('resize', () => { if (!$('gameScreen').hidden) resize(); });

  // 音效／音樂開關（狀態由 audio.js 自己存）
  function syncAudioButtons() {
    const hasSfx = !!window.Sfx;
    const s = hasSfx && sfxQuery('sfxOn'), m = hasSfx && sfxQuery('musicOn');
    $('sfxBtn').classList.toggle('on', s);
    $('musicBtn').classList.toggle('on', m);
    $('sfxBtn').textContent = s ? '🔊 音效' : '🔇 音效';
    $('musicBtn').textContent = m ? '🎵 音樂' : '🎵 音樂（關）';
    $('sfxBtn').disabled = $('musicBtn').disabled = !hasSfx;
  }
  $('sfxBtn').addEventListener('click', () => {
    sfxSet('setSfxOn', !sfxQuery('sfxOn'));
    syncAudioButtons();
    sfx('click'); // 打開時聽得到確認音；關掉時 audio.js 不會出聲
  });
  $('musicBtn').addEventListener('click', () => {
    sfxSet('setMusicOn', !sfxQuery('musicOn'));
    syncAudioButtons();
    sfx('click');
  });
  // ---------- 音量面板（⚙ 音量）：背景音樂／遊戲音效兩個獨立滑桿 ----------
  // 拖動時即時改變音量（audio.js 直接調整各自的匯流排）並自動保存；放開遊戲音效滑桿時播一聲試聽
  function sfxVolGet(fn, dflt) {
    try { const v = window.Sfx && typeof window.Sfx[fn] === 'function' ? window.Sfx[fn]() : dflt; return typeof v === 'number' ? v : dflt; } catch (e) { return dflt; }
  }
  function syncVolumeSliders() {
    const mv = Math.round(sfxVolGet('musicVolume', 0.7) * 100), sv = Math.round(sfxVolGet('sfxVolume', 0.8) * 100);
    $('musicVol').value = mv; $('musicVolText').textContent = mv + '%';
    $('sfxVol').value = sv; $('sfxVolText').textContent = sv + '%';
    $('musicVol').disabled = $('sfxVol').disabled = !window.Sfx;
  }
  $('musicVol').addEventListener('input', (ev) => {
    $('musicVolText').textContent = ev.target.value + '%';
    sfxSet('setMusicVolume', ev.target.value / 100);
  });
  $('sfxVol').addEventListener('input', (ev) => {
    $('sfxVolText').textContent = ev.target.value + '%';
    sfxSet('setSfxVolume', ev.target.value / 100);
  });
  $('sfxVol').addEventListener('change', () => sfx('coin')); // 放開滑桿：用目前音量試聽一聲
  function setVolPanel(open) {
    $('volPanel').hidden = !open;
    $('volBtn').classList.toggle('on', open);
    $('volBtn').setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) syncVolumeSliders();
  }
  $('volBtn').addEventListener('click', () => setVolPanel($('volPanel').hidden));
  document.addEventListener('pointerdown', (ev) => { // 點面板以外的地方就收起來
    if ($('volPanel').hidden) return;
    if (ev.target.closest && (ev.target.closest('#volPanel') || ev.target.closest('#volBtn'))) return;
    setVolPanel(false);
  });
  syncVolumeSliders();
  // ---------- 手機的「點我開啟聲音」按鈕 ----------
  // 瀏覽器規定要玩家操作後才能播放聲音；手機上只有點到按鈕（click）時一定會解鎖，點棋盤、滑動頁面不一定算（使用者回報要先點音效／音樂按鈕才有聲音）。
  // 觸控裝置上，聲音還沒開始播放、而且音效或音樂有打開時，畫面下方浮出這顆按鈕；點一下（audio.js 在 click 時解鎖）就有聲音，播放後自動隱藏。
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  function syncAudioUnlock() {
    let st = 'running';
    try { st = window.Sfx && typeof window.Sfx._state === 'function' ? window.Sfx._state() : 'running'; } catch (e) { /* 忽略 */ }
    const want = coarse && st !== 'running' && (sfxQuery('sfxOn') || sfxQuery('musicOn'));
    if ($('audioUnlock').hidden === want) $('audioUnlock').hidden = !want;
  }
  $('audioUnlock').addEventListener('click', () => setTimeout(syncAudioUnlock, 150)); // 點擊音由下方「一般按鈕的點擊音」播放
  if (coarse) { syncAudioUnlock(); setInterval(syncAudioUnlock, 500); }
  // 一般按鈕的點擊音（音效開關自己處理）
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest && ev.target.closest('button');
    if (!b || b.disabled || b.id === 'sfxBtn' || b.id === 'musicBtn') return;
    sfx('click');
  });
  syncAudioButtons();

  // 開啟頁面：讀存檔，先到主選單（背景先準備好第一關的盤面）
  loadSave();
  // 測試捷徑（第五十六節）：網址加 ?dev=max → 全關卡解鎖＋生物升到最高級（先備份原存檔，只備份一次）；?dev=restore → 還原備份
  (() => {
    const dev = new URLSearchParams(location.search).get('dev');
    if (dev !== 'max' && dev !== 'restore') return;
    const BACKUP_KEY = SAVE_KEY + '.backup';
    try {
      if (dev === 'max') {
        if (!localStorage.getItem(BACKUP_KEY)) localStorage.setItem(BACKUP_KEY, localStorage.getItem(SAVE_KEY) || 'null');
        save.unlockAll = true;
        for (const cr of Object.values(CONFIG.creatures)) cr.level = cr.levels.length;
        saveGame();
      } else {
        const b = localStorage.getItem(BACKUP_KEY);
        if (b !== null) {
          if (b === 'null') localStorage.removeItem(SAVE_KEY); else localStorage.setItem(SAVE_KEY, b);
          localStorage.removeItem(BACKUP_KEY);
          loadSave();
        }
      }
    } catch (e) { /* 無法存取 localStorage 時略過 */ }
    history.replaceState(null, '', location.pathname); // 拿掉參數，重新整理不會再套用一次
  })();
  levelIndex = 0;
  monsters = LEVELS[0].monsters.map((d) => ({ ...d, maxHp: d.hp, predHp: d.hp, countdown: d.every, weaken: 0, hurt: 0, attackT: null, deadT: null, attackNo: 0, harden: 0, buffDef: 0, given: null, buffRemoved: false }));
  playerHp = CONFIG.player.hp;
  initBoard();
  showMenu();
  requestAnimationFrame(frame);

  // 給測試與除錯用
  window.Game = {
    ROWS, COLS, CONFIG, LEVELS,
    get board() { return board; },
    set board(b) { board = b; },
    get state() {
      return {
        busy, over, boardLocked, stunTurns, targetIndex, dialogOpen, paused, pauseMode,
        rescue: rescueOf() ? { state: rescueState, left: rescueLeft() } : null, rescued: { ...save.rescued }, dialogName: dialogOpen ? $('dialogName').textContent : null, boardDim: +boardDim.toFixed(3), matchShow: matchShow ? matchShow.groups.map((g) => ({ cells: g.cells.length, loops: g.loops.map((l) => l.length) })) : null, screen: $('gameScreen').hidden ? 'menu' : 'game', level: LEVELS[levelIndex].id, playerHp, playerDef, playerEva, coins, levelCoins,
        elapsed: (over ? elapsed : killTime != null ? killTime : (performance.now() - levelStart) / 1000),
        killTime,
        monsters: monsters.map((m, i) => ({ name: monsterName(m, i), hp: m.hp, maxHp: m.maxHp, def: m.def, curDef: curDef(m), weaken: m.weaken, harden: m.harden, buffDef: m.buffDef, given: m.given ? [...m.given] : null, buffRemoved: m.buffRemoved, attackNo: m.attackNo, skillNext: skillNext(m), atk: m.atk, countdown: m.countdown, dead: !alive(m), wounded: !!m.wounded, woundK: +(m.woundK || 0).toFixed(2) })),
      };
    },
    findLines, groupLines, findMove, trySwap, restart, comboOf, areaOf,
    get lastAttacks() { return lastAttacks; },  // 上一步怪物攻擊結果
    get bossShadow() { return bossShadowInfo; }, // 第一百一十一節：章節頭目剪影（測試用）
    chapterBoss(ch) { return chapterBossType(ch); },
    bossShadowSim(sec, step) { return bossShadowSim(sec, step); },
    bossShadowCfg: BOSS_SHADOW, // 測試、微調用（同一個物件，改了立刻生效）
    get coinBags() { return { open: bagsOpen, levelBag, idle: +lootIdle.toFixed(2), loot: lootLog, autoSec: BAG.autoSec, bags: bags.map((b) => ({ id: b.id, n: b.n, lucky: b.lucky, tier: b.el.className.split(' ')[1], state: b.state, credited: b.credited, x: Math.round(b.x), y: Math.round(b.y), size: Math.round(b.size) })), log: bagLog }; }, // 第一百零八節：金幣袋狀態（測試用）
    collectBag(id) { const b = bags.find((x) => x.id === id); if (b && b.state === 'ready' && !paused && !dialogOpen && !over) collectBag(b, 0, 'tap'); return !!b; }, // 同點擊（測試用）
    get guardRewardLog() { return guardRewardLog; }, // 受傷延遲獎勵的紀錄（第一百零四節；第一百零六節起由實際扣血觸發，測試用）
    guardRewardCfg: GUARD_REWARD,                  // 延遲秒數等設定（測試用，可直接改）
    get lastHeals() { return lastHeals; },      // 上一步治療型小兵的治療結果
    get lastPath() { return pathLog; },          // 上一步兄弟衝刺經過、記下要清除的格子（第四十七節）
    get lastGolden() { return lastGolden; },     // 上一次金海豚獎勵（第四十八節）
    get lastJellify() { return lastJellify; },  // 最近一次水母化
    get lastGuard() { return lastGuard; },      // 盾牌戰士鱟：治療、加防禦、死亡移除的紀錄（本關累積）
    get lureLog() { return lureLog; },          // 藍色水母：每次判定承受海星攻擊的對象（本關累積）
    get stunLog() { return stunLog; },          // 硬控回合紀錄（每經過一回合記下剩餘回合）
    get lastResult() { return lastResult; },    // 過關／失敗結果
    // 直接跳關：id（例如 '1-3'）或索引
    enter(level) { return enterLevel(typeof level === 'string' ? LEVELS.findIndex((l) => l.id === level) : level); }, // 測試用：走選關轉場
    get diving() { return diving; },
    goto(level) { startLevel(typeof level === 'string' ? LEVELS.findIndex((l) => l.id === level) : level); },
    // ---- 第二階段：存檔、選單、商店 ----
    showMenu,
    get save() { return JSON.parse(JSON.stringify(save)); },          // 目前存檔內容（複本）
    readStorage() { try { return JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { return null; } },
    setSave(obj) { save = Object.assign(defaultSave(), obj); applySave(); saveGame(); renderMenu(); },
    resetSave,                                                         // 清除存檔（不跳確認）
    addCoins(n) { coins += n; saveGame(); renderMenu(); updateHud(); },
    unlockAll(on = true) { save.unlockAll = on; saveGame(); renderMenu(); },
    levelFx: () => levelFxStore(), // 關卡按鈕視覺狀態的介面紀錄（第六十節，測試用）
    // 圖鑑測試用（第五十九節）：testRewards 只改這次開啟的記憶體，不存檔，不是正式金額
    codex: { list: () => CODEX_LIST.map((e) => ({ ...e, tier: codexTier(e.type), rec: codexRec(e.type) })), counts: codexCounts, discover: codexDiscover, unlock: (t) => codexUnlock(t, null), open: openCodex, close: closeCodex, detail: codexShowDetail,
      testRewards(map) { for (const [k, v] of Object.entries(map)) CODEX.tiers[k].reward = v; } },
    setCreatureLevel(key, lv) { CONFIG.creatures[key].level = lv; saveGame(); renderMenu(); },
    buy: (key) => buyUpgrade(key, null),                               // 和按商店按鈕一樣
    totalStars: () => totalStars(),
    levelUnlocked: (id) => levelUnlocked(LEVELS.findIndex((l) => l.id === id)),
    chapterUnlocked,
    setSpeed(k) { timeScale = k || 1; },
    get monsterAnimSpeed() { return monsterAnimSpeed(); },          // 目前怪物攻擊動畫倍速（第四十三節）
    get dangerGlow() { return { stage: CONFIG.playerDanger.indexOf(dangerStage()), opacity: dangerFx.shown, env: +dangerFx.env.toFixed(2) }; }, // 低血量紅光（第四十四節）                               // 動畫加速（只給測試用）
    // 設定玩家數值：{ hp, def, eva }
    setPlayer({ hp, def, eva } = {}) {
      if (hp != null) playerHp = hp;
      if (def != null) playerDef = def;
      if (eva != null) playerEva = eva;
      updateHud();
    },
    // 設定怪物數值：i = 第幾隻，{ hp, countdown, def, atk }
    setTarget(i) { setTarget(i); },
    dialogNext() { dialogNext(); },
    setRescued(id, v) { if (v) save.rescued[id] = true; else delete save.rescued[id]; saveGame(); }, // 測試用                                     // 測試用：按下對話框的勾勾／下一頁                                     // 測試用：指定單體攻擊目標（null = 取消）
    setMonster(i, o = {}) { Object.assign(monsters[i], o); updateHud(); },
    // 雙層血條目前的比例（測試用）：total 為總血條，monsters 為每隻怪物頭上的小血條
    hpBars: () => ({
      total: { hp: monsterHpRatio(), buffer: totalHpBuffer.shown, hold: totalHpBuffer.hold },
      player: { hp: playerHpRatio(), buffer: playerHpBuffer.shown, hold: playerHpBuffer.hold }, // 第一百二十九節：hold＝一輪攻防還沒結算
      monsters: monsters.map((m) => ({ hp: Math.max(0, m.hp) / m.maxHp, buffer: m.hpBuf ? m.hpBuf.shown : null })),
    }),
    // 換掉亂數（測試迴避、金幣用），不給參數就恢復 Math.random
    setRandom(fn) { rng = fn || Math.random; },
    // 把計時調成已經過了 sec 秒（測星數）
    setElapsed(sec) { levelStart = performance.now() - sec * 1000; },
    get lastEvents() { return lastEvents; },  // 上一步每一波的：形狀、產生的道具、發動的效果、消除格數
    // 測試用：讓 n 隻某種生物直接發動一次效果（不經過消除，走和消除相同的 battleWave），例：testCreature('starfish', 1)
    testCreature(animal, n = 1, wave = 1) { // wave：當作第幾波（Combo 順序）結算，測試連鎖倍率與爆擊率用
      const col = Art.palette.findIndex((p) => p.animal === animal);
      if (col < 0) return null;
      return battleWave(Array.from({ length: n }, (_, k) => ({ r: 3, c: k % COLS, p: { color: col, kind: 'normal' } })), wave);
    },
    critRate(wave) { return critRate(wave); },
    // 測試用：直接經過一次怪物回合（和玩家走一步後的 monsterTurn 完全相同）
    testMonsterTurn: () => monsterTurn(),
    // 測試用：每隻怪物的版面（cx、cy、怪物圖大小 sz、UI 大小 hudSize、血條位置 hudY、名牌位置 nameY）與怪物區大小
    layouts: () => ({ mw, mh, list: monsters.map((m, i) => ({ type: m.type, ...monsterLayout(i) })) }),
    // 測試用：擺盤面。spec 是 8 個字串，每字元一格：
    //   0~5 = 一般寶石顏色；後面可接記號：h=lineH v=lineV b=bomb x=laser；* = 彩虹；@ = 海豚
    //   例：'0 1 2h 3 * 5 0 1'（以空白分隔）
    load(spec) {
      board = spec.map((row, r) => row.trim().split(/\s+/).map((t, c) => {
        const p = newPiece(t === '*' || t === '@' ? 0 : +t[0], r, c, r);
        p.kind = t === '*' ? 'rainbow' : t === '@' ? 'dolphin' : ({ h: 'lineH', v: 'lineV', b: 'bomb', x: 'laser' }[t[1]] || 'normal');
        return p;
      }));
      over = false; busy = false; selected = null; hint = null;
      $('overlay').classList.remove('show');
    },
    dump() {
      const m = { normal: '', lineH: 'h', lineV: 'v', bomb: 'b', laser: 'x' };
      return board.map((row) => row.map((p) => (!p ? '.' : p.kind === 'rainbow' ? '*' : p.kind === 'dolphin' ? '@' : p.color + m[p.kind])).join(' '));
    },
  };
})();
