// Little Tide Pool — drawing, input, saving. The rules live in sim.js.
(function () {
  "use strict";
  const S = window.Sim;
  const $ = id => document.getElementById(id);
  const SAVE_KEY = "little-tide-pool.v1";

  // Where a portal SDK (ads, gameplay events) gets wired in at submission time.
  const Platform = window.Platform || { gameplayStart() {}, gameplayStop() {}, happyTime() {} };

  // ---------- text ----------
  const TEXT = {
    en: {
      title: "Little Tide Pool", perSec: "/s", lang: "中文",
      algae: "Algae", barnacle: "Barnacle", snail: "Snail", crab: "Crab", anemone: "Anemone", goby: "Goby", starfish: "Starfish", octopus: "Octopus", lobster: "Lobster", eel: "Moray eel", otter: "Sea otter", seal: "Seal",
      bloomOn: "In bloom ×2", blooming: "All fed · bloom {0}%", toastBloom: "Every mouth is fed — the pool blooms! ×2",
      feeds: "eaten {0}/{1}", toastAch: "Achievement: {0}", toastUp: "{0} — level {1}",
      book: "Book", tabDex: "Creatures", tabAch: "Deeds", tabPearl: "Pearls", tabDecor: "Decor",
      d_carpet: "Carpet plants", d_red: "Red stem plant", d_seiryu: "Seiryu stone", d_wood: "Driftwood", d_brain: "Brain coral", d_stag: "Staghorn coral",
      d_fan: "Sea fan", d_amphora: "Amphora", d_air: "Air stone", d_arch: "Rock arch", d_chest: "Treasure chest", d_wreck: "Shipwreck",
      decorHead: "The things real aquarists build a scene from. They change nothing but the view, and they stay through every spring tide. Drag one to place it; tap it to turn it around.",
      decorOwn: "Placed: {0}", decorFull: "The pool holds {0} pieces at most.", putAway: "Put one away", toastDecor: "{0} — drag it where you like!",
      ach_decor: "Place {0} decorations", ach_habs: "Find a second shore", close: "Close",
      dexBest: "Most kept: {0}", dexUnknown: "Not seen yet.",
      achHead: "Each deed done adds +2% to everything, for good. Now +{0}%.",
      pearlHead: "{0} of {1} pearls left to spend. Spent pearls still give their +10%. A pool can own {2} pearls at most.", pearlNone: "Pearls come with a spring tide. Grow the pool until one is ready.",
      lvl: "{0}/{1}", maxed: "Done",
      ach_algae: "Keep {0} algae", ach_total: "{0} creatures in the pool", ach_fed: "{0} kinds, every one fed", ach_bloom: "Bring the pool into bloom {0}×", ach_tides: "See {0} tides",
      ach_taps: "Tap {0} times", ach_drift: "Catch {0} glowing bubbles", ach_spring: "Ride {0} spring tides", ach_pearls: "Own {0} pearls", ach_level: "Expand the pool {0}×",
      ach_all: "Gather {0} nutrients in all", ach_mile: "{0} of a single kind", ach_dex: "Discover all {0} kinds",
      up_tap: "Strong fingers", upd_tap: "A tap is worth twice as much", up_drift: "Fat bubbles", upd_drift: "A glowing bubble is worth twice as much",
      up_room: "Deeper pool", upd_room: "+10 room", up_cheap: "Gentle waters", upd_cheap: "Creatures cost 5% less",
      up_tide: "Higher tides", upd_tide: "High tide gives +0.25× more", up_harmony: "Close neighbours", upd_harmony: "+5% more per kind when all are fed",
      up_offline: "Long nights", upd_offline: "+4 h of earning while away", up_start: "Head start", upd_start: "A new pool begins with far more nutrients",
      up_auto: "Helpful current", upd_auto: "Glowing bubbles collect themselves",
      up_guests: "A welcoming shore", upd_guests: "Visitors come a fifth sooner", up_bloom: "Deep bloom", upd_bloom: "A pool in bloom gives +0.5× more", up_shells: "Generous guests", upd_shells: "Every visitor leaves one more shell",
      dailyTitle: "Today's gift", dailyBody: "Day {0} in a row.\nThe tide left {1} shells on the sand for you.\nCome back tomorrow for more (up to 8 a day).",
      setTitle: "Your save", setBody: "The game saves itself in this browser. Copy the save to keep it safe or move it to another device.", copySave: "Copy save", loadSave: "Load a save", doLoad: "Load it",
      copied: "Save copied. Keep it somewhere safe.", copyHint: "Select all of this and copy it:", pasteHint: "Paste a save here:", badSave: "That is not a save from this game.",
      f_algae: "Makes its food from sunlight. Everything here starts with it.", f_barnacle: "Glued to the rock for life, it combs the water with feathery legs.",
      f_snail: "Scrapes algae off the rock with a tongue covered in tiny teeth.", f_crab: "Walks sideways because its knees only bend that way.",
      f_anemone: "Looks like a flower, but it is an animal with stinging arms.", f_goby: "Can remember the layout of its pool and jump to the next one.",
      f_starfish: "Has no brain and no blood, and can regrow a lost arm.", f_octopus: "Three hearts, blue blood, and it can taste with its arms.",
      f_lobster: "Never stops growing, and about one in two million is blue.", f_eel: "Has a second set of jaws in its throat.",
      f_otter: "Keeps a favourite stone in a pocket of skin under its arm.", f_seal: "Can sleep underwater and hold its breath for half an hour.",
      coral: "Coral", urchin: "Sea urchin", shrimp: "Cleaner shrimp", clown: "Clownfish", trigger: "Triggerfish", shark: "Reef shark", lion: "Lionfish", mantis: "Mantis shrimp", ray: "Spotted ray", grouper: "Grouper", dolphin: "Dolphin", orca: "Orca",
      f_lion: "Its striped fins are a warning: every spine carries venom.", f_mantis: "Punches as fast as a bullet, and sees colours we have no names for.",
      f_ray: "A flat cousin of the sharks that finds buried prey by its electricity.", f_grouper: "Swallows its meal whole, and can change from female to male.",
      f_dolphin: "Sleeps with half its brain at a time, and calls its friends by name.", f_orca: "The largest dolphin of all. Families pass their hunting tricks down the generations.",
      f_coral: "A colony of tiny animals that farm algae inside their own bodies.", f_urchin: "Walks on hundreds of tube feet and chews rock with five teeth.",
      f_shrimp: "Runs a cleaning station: fish queue up to have their teeth picked.", f_clown: "Every one is born male, and the biggest of a group becomes the female.",
      f_trigger: "Blows jets of water at urchins to flip them over.", f_shark: "A blacktip reef shark keeps to the same small patch of reef for years.",
      h_tide: "Tide pool", h_reef: "Coral reef", sunny: "Sunlit ×{1} · {0}s", dusk: "Sun returns in {0}s", toastSun: "The sun is on the reef! ×1.5",
      habTitle: "A second shore", habBody: "With {0} pearls to your name, the way to a coral reef lies open.\nIt keeps its own nutrients and creatures, and has no tide: there it is the sun that counts.\nBoth shores go on living while you are at the other. A second shore also lets you own 800 more pearls.",
      habGo: "Go and see", habLater: "Later", habLocked: "Opens at {0} pearls",
      awayTitle: "While you were at the other shore", awayBody: "This one gathered {0} nutrients.",
      shells: "You have {0} shells. Visitors leave them when you greet them.", plusShells: " +{0} shells",
      hermit: "Hermit crab", puffer: "Pufferfish", turtle: "Sea turtle", jelly: "Jellyfish", seahorse: "Seahorse",
      f_hermit: "Has no shell of its own, so it moves into empty ones and trades up as it grows.", f_puffer: "Gulps water to swell to three times its size when startled.",
      f_turtle: "Decades later it finds its way back to the beach where it hatched.", f_jelly: "No brain, no heart, no bones, and it has drifted the seas for 500 million years.",
      f_seahorse: "It swims standing up, and it is the father who carries the young.",
      g_hermit: "Leaves nutrients behind.", g_puffer: "Leaves a good deal of nutrients.", g_turtle: "Leaves a great pile of nutrients.", g_jelly: "Comes only at night. Brings the pool straight into bloom.", g_seahorse: "Very rare. Carries a pearl.",
      guestHead: "Visitors come and go as they please. Tap one to greet it.", guestMet: "Greeted: {0}",
      toastGuest: "{0} came by!", toastGuestPearl: "{0} left a pearl!", toastGuestBloom: "{0} made the pool bloom!", hintGuest: "A visitor is passing through — tap it!",
      ach_visit: "Greet {0} visitors", ach_guests: "Meet all {0} kinds of visitor",
      hintDrag: "Drag a creature to move it. Tap one to pet it.",
      harmony: "Harmony {0}%", low: "Low tide {0}s", high: "High tide ×1.5 · {0}s", cap: "Pool {0}/{1}", pearls: "Pearls {0}/{2} (+{1}%)",
      each: "+{0}/s each", eats: "eats {0} {1}", fed: "{0}% fed", nextAt: "×2 at {0}", locked: "Own a {0} to discover", max: "Max",
      expand: "Expand the pool (+25 room) — {0}", expandMax: "The pool is as big as it gets",
      spring: "Spring tide: start over with +{0} pearls", springFull: "Spring tide: +{0} pearls — the shell is full!",
      hintFull2: "The shell can hold no more pearls this time. Let the spring tide come.",
      springTitle: "Spring tide", springBody: "A great tide washes the pool clean.\nYou start again, with {0} new pearls.\nEach pearl adds +10% to everything, forever,\nand can be spent in the book.\nThe shell holds {1} at most this time, and 10 more after each tide.",
      go: "Let it come", cancel: "Not yet", ok: "OK",
      backTitle: "While you were away", backBody: "The pool kept living for {0}.\nIt gathered {1} nutrients.",
      resetTitle: "Start from nothing?", resetBody: "This erases the pool and your pearls.", reset: "Erase",
      hintFirst: "Buy your first algae. It makes nutrients on its own.",
      hintHungry: "{0} is only {1}% fed — add more {2}.",
      hintFull: "The pool is full. Expand it to make room.",
      hintHigh: "Glowing bubbles! Tap them.",
      fold: "Shop",
      hintTap: "Tap the water for a few extra nutrients.",
      play: "Play", tagline: "Keep every mouth fed.", logo: ["Little", "Tide Pool"],
      toastHigh: "The tide is in! ×1.5",
      toastMile: "{0} ×{1} — output and food doubled!", toastNew: "New arrival: {0}!", toastExpand: "The pool grew!",
      hintSpring: "A spring tide is ready: start over with permanent pearls.",
      h: "h", m: "m",
    },
    zh: {
      title: "小潮池", perSec: "/秒", lang: "EN",
      algae: "海藻", barnacle: "藤壺", snail: "海螺", crab: "螃蟹", anemone: "海葵", goby: "鰕虎", starfish: "海星", octopus: "章魚", lobster: "龍蝦", eel: "海鱔", otter: "海獺", seal: "海豹",
      bloomOn: "盛放中 ×2", blooming: "全員吃飽 · 盛放 {0}%", toastBloom: "每一張嘴都吃飽了 — 潮池盛放！×2",
      feeds: "被吃 {0}/{1}", toastAch: "成就：{0}", toastUp: "{0} — 等級 {1}",
      book: "圖鑑", tabDex: "生物", tabAch: "成就", tabPearl: "珍珠", tabDecor: "佈置",
      d_carpet: "前景草皮", d_red: "紅色水草", d_seiryu: "青龍石", d_wood: "沉木", d_brain: "腦珊瑚", d_stag: "鹿角珊瑚",
      d_fan: "海扇", d_amphora: "陶罐", d_air: "氣泡石", d_arch: "石拱門", d_chest: "寶箱", d_wreck: "沉船",
      decorHead: "真實水族造景會用到的東西。只改變外觀、不影響數值，大潮之後也會留著。拖曳可以擺放，輕點可以轉向。",
      decorOwn: "已擺放：{0}", decorFull: "潮池最多擺 {0} 件。", putAway: "收起一件", toastDecor: "{0} — 拖到你喜歡的位置！",
      ach_decor: "擺放 {0} 件裝飾", ach_habs: "找到第二片海岸", close: "關閉",
      dexBest: "最多養過：{0}", dexUnknown: "還沒見過。",
      achHead: "每完成一項，所有產量永久 +2%。目前 +{0}%。",
      pearlHead: "還有 {0} / {1} 顆珍珠可以花。花掉的珍珠仍然保有 +10%。一個潮池最多擁有 {2} 顆珍珠。", pearlNone: "珍珠要靠大潮取得。把潮池養大，等大潮準備好。",
      lvl: "{0}/{1}", maxed: "已滿",
      ach_algae: "養 {0} 株海藻", ach_total: "潮池裡有 {0} 隻生物", ach_fed: "{0} 種生物全部吃飽", ach_bloom: "讓潮池盛放 {0} 次", ach_tides: "看過 {0} 次潮汐",
      ach_taps: "點擊 {0} 次", ach_drift: "接到 {0} 顆發亮泡泡", ach_spring: "經歷 {0} 次大潮", ach_pearls: "擁有 {0} 顆珍珠", ach_level: "擴大潮池 {0} 次",
      ach_all: "累積取得 {0} 養分", ach_mile: "同一種養到 {0} 隻", ach_dex: "發現全部 {0} 種生物",
      up_tap: "有力的手指", upd_tap: "點擊的收穫加倍", up_drift: "飽滿的泡泡", upd_drift: "發亮泡泡的收穫加倍",
      up_room: "更深的潮池", upd_room: "多 10 格空間", up_cheap: "溫和的海水", upd_cheap: "生物便宜 5%",
      up_tide: "更高的潮水", upd_tide: "漲潮加成再 +0.25 倍", up_harmony: "好鄰居", upd_harmony: "全員吃飽時每種生物多 +5%",
      up_offline: "漫長的夜", upd_offline: "離開時多累積 4 小時", up_start: "搶先起步", upd_start: "新潮池一開始就有更多養分",
      up_auto: "貼心的海流", upd_auto: "發亮泡泡會自己收下",
      up_guests: "好客的海岸", upd_guests: "訪客快兩成出現", up_bloom: "深度盛放", upd_bloom: "盛放加成再 +0.5 倍", up_shells: "大方的客人", upd_shells: "每位訪客多留一枚貝殼",
      dailyTitle: "今天的禮物", dailyBody: "連續第 {0} 天。\n潮水在沙灘上留了 {1} 枚貝殼給你。\n明天再來會更多（每天最多 8 枚）。",
      setTitle: "你的存檔", setBody: "遊戲會自動存在這個瀏覽器裡。把存檔複製起來可以備份，或搬到另一台裝置。", copySave: "複製存檔", loadSave: "讀取存檔", doLoad: "讀取",
      copied: "存檔已複製，找個地方收好。", copyHint: "全選這段文字並複製：", pasteHint: "把存檔貼在這裡：", badSave: "這不是這個遊戲的存檔。",
      f_algae: "靠陽光自己製造養分，這裡的一切都從它開始。", f_barnacle: "一輩子黏在岩石上，用羽毛般的腳撈水裡的食物。",
      f_snail: "用長滿小牙齒的舌頭把岩石上的海藻刮下來。", f_crab: "橫著走，是因為牠的膝蓋只能往那邊彎。",
      f_anemone: "看起來像花，其實是有刺絲觸手的動物。", f_goby: "記得住潮池的地形，能準確跳到隔壁的池子。",
      f_starfish: "沒有腦也沒有血，斷掉的腕還能再長回來。", f_octopus: "三顆心臟、藍色的血，還能用腕足嚐味道。",
      f_lobster: "一生都在長大，大約兩百萬隻才有一隻藍色的。", f_eel: "喉嚨裡還藏著第二副顎。",
      f_otter: "會把最喜歡的石頭收在腋下的皮囊裡。", f_seal: "能在水裡睡覺，憋氣可以超過半小時。",
      coral: "珊瑚", urchin: "海膽", shrimp: "清潔蝦", clown: "小丑魚", trigger: "砲彈魚", shark: "黑鰭礁鯊", lion: "獅子魚", mantis: "螳螂蝦", ray: "藍斑魟", grouper: "石斑", dolphin: "海豚", orca: "虎鯨",
      f_lion: "條紋魚鰭是警告：每一根棘刺都有毒。", f_mantis: "出拳快得像子彈，還看得見我們叫不出名字的顏色。",
      f_ray: "鯊魚的扁平親戚，靠電感應找出埋在沙裡的獵物。", f_grouper: "一口把食物整個吞下，還能從母的變成公的。",
      f_dolphin: "睡覺時一次只睡半邊腦，還會用名字呼喚朋友。", f_orca: "其實是最大的海豚，一家人會把獵食的技巧一代代傳下去。",
      f_coral: "是一大群小動物，在自己體內養藻類當糧食。", f_urchin: "靠幾百隻管足走路，用五顆牙啃岩石。",
      f_shrimp: "開清潔站營業，魚會排隊讓牠剔牙。", f_clown: "出生時全是公的，群體裡最大的那隻會變成母的。",
      f_trigger: "會對著海膽噴水，把牠翻過來吃。", f_shark: "黑鰭礁鯊會好幾年都守在同一小片礁區。",
      h_tide: "潮池", h_reef: "珊瑚礁", sunny: "日照 ×{1} · {0}秒", dusk: "{0}秒後日出", toastSun: "陽光照進珊瑚礁！產量 ×1.5",
      habTitle: "第二片海岸", habBody: "你已經有 {0} 顆珍珠，通往珊瑚礁的路打開了。\n那裡有自己的養分和生物，沒有潮汐，靠的是陽光。\n你在其中一邊時，另一邊也會繼續生活。多一片海岸，也能多擁有 800 顆珍珠。",
      habGo: "去看看", habLater: "晚點再去", habLocked: "擁有 {0} 顆珍珠後開放",
      awayTitle: "你在另一片海岸的時候", awayBody: "這裡累積了 {0} 養分。",
      shells: "你有 {0} 枚貝殼。和訪客打招呼，牠們就會留下貝殼。", plusShells: " +{0} 枚貝殼",
      hermit: "寄居蟹", puffer: "河豚", turtle: "海龜", jelly: "水母", seahorse: "海馬",
      f_hermit: "自己沒有殼，住在撿來的空殼裡，長大了就換一個。", f_puffer: "受驚時會吞水，把自己脹成三倍大。",
      f_turtle: "幾十年後還找得到自己出生的那片沙灘。", f_jelly: "沒有腦、沒有心臟、沒有骨頭，卻在海裡漂了五億年。",
      f_seahorse: "站著游泳，而且是由爸爸懷小孩。",
      g_hermit: "會留下一些養分。", g_puffer: "會留下不少養分。", g_turtle: "會留下一大堆養分。", g_jelly: "只在晚上出現，能讓潮池立刻盛放。", g_seahorse: "非常稀有，身上帶著一顆珍珠。",
      guestHead: "訪客來去自如，看到就點一下打招呼。", guestMet: "打過招呼：{0} 次",
      toastGuest: "{0}來作客了！", toastGuestPearl: "{0}留下一顆珍珠！", toastGuestBloom: "{0}讓潮池盛放了！", hintGuest: "有訪客經過 — 快點牠！",
      ach_visit: "招呼 {0} 位訪客", ach_guests: "見過全部 {0} 種訪客",
      hintDrag: "可以把生物抓起來換位置，輕點則是摸摸牠。",
      harmony: "平衡 {0}%", low: "退潮 {0}秒", high: "漲潮 ×1.5 · {0}秒", cap: "潮池 {0}/{1}", pearls: "珍珠 {0}/{2}（+{1}%）",
      each: "每隻 +{0}/秒", eats: "吃 {0} 個{1}", fed: "吃飽 {0}%", nextAt: "滿 {0} 隻 ×2", locked: "先養一隻{0}才會出現", max: "最多",
      expand: "擴大潮池（多 25 格）— {0}", expandMax: "潮池已經最大了",
      spring: "大潮：帶著 +{0} 顆珍珠重新開始", springFull: "大潮：+{0} 顆珍珠 — 貝殼裝滿了！",
      hintFull2: "這一輪貝殼裝不下更多珍珠了，讓大潮來吧。",
      springTitle: "大潮", springBody: "一場大潮把潮池沖刷乾淨。\n你會重新開始，並得到 {0} 顆新珍珠。\n每顆珍珠讓所有產量永久 +10%，\n還能在圖鑑裡拿來升級。\n這一輪貝殼最多裝 {1} 顆，每次大潮後多 10 顆。",
      go: "讓它來", cancel: "再等等", ok: "好",
      backTitle: "你不在的時候", backBody: "潮池自己過了 {0}。\n累積了 {1} 養分。",
      resetTitle: "全部重來？", resetBody: "這會清空潮池和珍珠。", reset: "清空",
      hintFirst: "先買第一株海藻，它會自己產生養分。",
      hintHungry: "{0}只吃到 {1}% — 多養一些{2}。",
      hintFull: "潮池滿了，擴大它才有空位。",
      hintHigh: "有發亮的泡泡，快點它！",
      fold: "商店",
      hintTap: "點水面可以多拿一點養分。",
      play: "開始", tagline: "讓每一張嘴都吃飽。", logo: ["小潮池"],
      toastHigh: "漲潮了！產量 ×1.5",
      toastMile: "{0}滿 {1} 隻 — 產量和食物量翻倍！", toastNew: "新住民：{0}！", toastExpand: "潮池變大了！",
      hintSpring: "大潮準備好了：重新開始可以拿到永久的珍珠。",
      h: "小時", m: "分",
    },
  };
  let lang = (navigator.language || "en").toLowerCase().startsWith("zh") ? "zh" : "en";
  const t = (key, ...a) => TEXT[lang][key].replace(/\{(\d)\}/g, (_, i) => a[i]);

  // ---------- state ----------
  let st = S.newState(Date.now());
  let muted = false, musicOff = false, mode = 1; // muted silences everything; musicOff leaves the effects on
  let awayPending = 0;

  const lean = map => Object.fromEntries(Object.entries(map).filter(e => !/^d\d+$/.test(e[0])).map(e => [e[0], { dx: e[1].dx, dy: e[1].dy, lx: 0, ly: 0, swim: e[1].swim }]));
  let stopSaving = false; // set while a loaded save is waiting for the page to restart
  function save() {
    if (stopSaving) return;
    st.last = Date.now();
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ st, muted, musicOff, lang, moved: lean(moved), movedAway })); } catch (e) { /* storage may be blocked in an iframe */ }
  }
  function load() {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { raw = null; }
    if (!raw || !raw.st || typeof raw.st.n !== "number") return;
    const fresh = S.newState(Date.now());
    st = Object.assign(fresh, raw.st, { counts: Object.assign(fresh.counts, raw.st.counts) });
    muted = !!raw.muted; musicOff = !!raw.musicOff;
    if (TEXT[raw.lang]) lang = raw.lang;
    for (const k in raw.moved || {}) moved[k] = { dx: +raw.moved[k].dx || 0, dy: +raw.moved[k].dy || 0, lx: 0, ly: 0, swim: !!raw.moved[k].swim };
    Object.assign(movedAway, raw.movedAway);
    if (st.shells === 0 && !raw.st.hab) st.shells = Object.values(st.visits).reduce((a, b) => a + b, 0); // visitors greeted before shells existed still left theirs
    S.openHabitats(st); st.pearls = Math.min(st.pearls, S.pearlMax(st)); // saves from before there was a limit
    awayPending = (Date.now() - st.last) / 1000;
  }

  // ---------- sound ----------
  let ac = null;
  function beep(freq, dur, vol) {
    if (muted) return;
    try {
      ac = ac || Music.context();
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = "sine"; o.frequency.value = freq;
      g.gain.setValueAtTime(vol || 0.06, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
      o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + dur);
    } catch (e) { /* no audio is fine */ }
  }

  // ---------- pool canvas (the shapes themselves are in art.js) ----------
  const A = window.Art, rnd = A.rnd;
  const SHOWN = { algae: 26, barnacle: 30, snail: 20, crab: 16, anemone: 16, goby: 14, starfish: 12, octopus: 8, lobster: 8, eel: 6, otter: 4, seal: 4, coral: 24, urchin: 18, shrimp: 16, clown: 14, trigger: 10, shark: 5, lion: 8, mantis: 8, ray: 5, grouper: 5, dolphin: 4, orca: 3 };
  const ICON_AT = { goby: [46, 44, 2.3], octopus: [44, 40, 1.75], barnacle: [38, 66, 2.9], algae: [44, 80, 1.9], starfish: [44, 64, 2.6], crab: [44, 70, 1.9], anemone: [44, 76, 2], snail: [40, 68, 2.4], lobster: [46, 64, 1.75], eel: [58, 46, 1.75], otter: [46, 58, 1.5], seal: [48, 46, 1.6],
    d_carpet: [44, 56, 2.1], d_red: [44, 80, 2], d_seiryu: [44, 74, 2.3], d_wood: [46, 76, 2.1], d_brain: [44, 60, 2.3], d_stag: [44, 78, 2.2], d_fan: [44, 76, 2.3],
    d_amphora: [42, 64, 2.1], d_air: [44, 78, 1.6], d_arch: [44, 76, 1.6], d_chest: [44, 66, 2.3], d_wreck: [46, 74, 1.25],
    lion: [46, 48, 2.1], mantis: [44, 68, 1.9], ray: [52, 46, 1.6], grouper: [46, 46, 1.75], dolphin: [44, 48, 1.3], orca: [46, 52, 1.25],
    coral: [44, 78, 2.2], urchin: [44, 66, 2.1], shrimp: [40, 70, 1.9], clown: [46, 44, 2.3], trigger: [44, 44, 2], shark: [48, 48, 1.5],
    hermit: [42, 70, 2.3], puffer: [44, 46, 2.3], turtle: [42, 48, 1.75], jelly: [44, 36, 2], seahorse: [46, 50, 2.1] };
  const icon88 = (c, id) => { const a = ICON_AT[id]; A.put(c, id, a[0], a[1], a[2], 1, 0.5, A.ICON, 1, false); };
  const FONT = 'ui-rounded, "SF Pro Rounded", "Hiragino Maru Gothic ProN", "Arial Rounded MT Bold", "PingFang TC", system-ui, sans-serif';
  const cv = $("pool"), cx = cv.getContext("2d");
  let W = 300, H = 300, tideLevel = 0, scene = null, washT = -1;
  const floats = [], ripples = [], drifts = [], sparks = [];
  const seen = {}, born = {};
  let driftTimer = 2;
  const tap = { x: 0, y: 0, t: -9 };
  let vis = null, visTimer = 35; // whoever is passing through, and how long until the next
  const moved = {}, movedAway = {}, things = []; let held = null; // creatures you have carried somewhere, and the one in your hand
  const hearts = []; let nextHeart = 0, combo = 0, lastTap = -9, reveal = null, wasHigh = false, wasBloom = false;

  function resize() {
    const box = cv.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(50, box.width); H = Math.max(50, box.height);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    scene = A.buildScene(W, H, dpr, st.level, st.hab); scene.level = st.level; scene.hab = st.hab;
  }
  const surfaceY = () => H * (0.3 - 0.12 * tideLevel);
  const waveY = (x, tm) => surfaceY() + Math.sin(x * 0.03 + tm * 1.5) * 3 + Math.sin(x * 0.011 - tm * 0.8) * 2;

  // A newly bought creature pops in with a little overshoot.
  function popScale(id, i, tm) {
    const b = born[id];
    if (!b || i < b.from) return 1;
    const k = (tm - b.t) / 0.45;
    if (k >= 1) return 1;
    const q = k - 1, s = 2.2;
    return Math.max(0.01, 1 + (s + 1) * q * q * q + s * q * q);
  }

  function drawPool(tm, r) {
    if (scene.level !== st.level || scene.hab !== st.hab) resize(); // an expanded pool has more growing in it
    const c = cx, fy = scene.fy, u = scene.u, sy = surfaceY();
    // one day lasts four tides: light, a warm dusk, a blue night, dawn
    const dayP = (st.tideT % 360) / 360, ramp = (a, b, x) => Math.max(0, Math.min(1, (x - a) / (b - a)));
    const night = ramp(0.55, 0.66, dayP) - ramp(0.9, 1, dayP);
    const dusk = Math.max(0, 1 - Math.abs(dayP - 0.56) / 0.09) + Math.max(0, 1 - Math.abs(dayP - 0.96) / 0.06);
    // a shower passes once a day, and leaves a rainbow
    const rain = Math.min(ramp(0.27, 0.3, dayP), 1 - ramp(0.37, 0.4, dayP)), bow = Math.min(ramp(0.39, 0.42, dayP), 1 - ramp(0.48, 0.52, dayP));
    const turn = v => { const k = Math.max(-1, Math.min(1, v * 5)); return Math.abs(k) < 0.18 ? (k < 0 ? -0.18 : 0.18) : k; }; // turning round takes a moment
    for (const sp of S.SPECIES) {
      const n = st.counts[sp.id], was = seen[sp.id] || 0;
      if (n > was) born[sp.id] = { from: was, t: tm };
      seen[sp.id] = n;
    }
    c.drawImage(scene.sky, 0, 0, W, H);
    // the sun crosses the sky by day and sinks, large and orange, at dusk
    const sunK = Math.min(1, dayP / 0.6), sunX = W * (0.14 + 0.72 * sunK), sunY = H * (0.135 - Math.sin(sunK * Math.PI) * 0.085), sunUp = 1 - ramp(0.56, 0.64, dayP) + ramp(0.93, 1, dayP) * 0;
    if (sunUp > 0.01) {
      const low = 1 - Math.sin(sunK * Math.PI), sr = (11 + low * 6) * u, warm = Math.round(250 - low * 70);
      const g = c.createRadialGradient(sunX, sunY, sr * 0.5, sunX, sunY, sr * 5); g.addColorStop(0, `rgba(255,${warm},${Math.round(200 - low * 120)},${0.6 * sunUp})`); g.addColorStop(1, "rgba(255,240,190,0)");
      c.fillStyle = g; c.fillRect(sunX - sr * 5, sunY - sr * 5, sr * 10, sr * 10);
      c.fillStyle = `rgba(255,${warm},${Math.round(215 - low * 110)},${sunUp})`; c.beginPath(); c.arc(sunX, sunY, sr, 0, 7); c.fill();
    }
    if (bow > 0.01) {
      const cols = ["255,90,90", "255,170,70", "255,235,90", "110,220,120", "90,170,255", "170,120,240"];
      c.lineWidth = 5 * u;
      cols.forEach((col, i) => { c.strokeStyle = `rgba(${col},${0.5 * bow})`; c.beginPath(); c.arc(W * 0.42, sy + H * 0.1, H * 0.34 - i * 5 * u, Math.PI, 0); c.stroke(); });
    }
    for (let k = 0; k < 3; k++) { // clouds that drift, grey when it rains
      const x = (((tm * (0.006 + k * 0.002) + k * 0.41) % 1.4) - 0.2) * W, y = H * (0.045 + k * 0.035), q = (20 + k * 7) * u, shade = Math.round(255 - rain * 70);
      c.fillStyle = `rgba(${shade},${shade},${Math.min(255, shade + 8)},${0.85})`;
      for (let j = -1; j <= 1; j++) { c.beginPath(); c.ellipse(x + j * q * 0.8, y + Math.abs(j) * q * 0.2, q * 0.78, q * 0.38, 0, 0, 7); c.fill(); }
    }
    if (rain > 0.01) {
      c.fillStyle = `rgba(70,90,120,${0.3 * rain})`; c.fillRect(0, 0, W, sy + 6);
      c.strokeStyle = `rgba(225,240,255,${0.6 * rain})`; c.lineWidth = 1.3 * u; c.beginPath();
      for (let i = 0; i < 70; i++) {
        const x = rnd(i * 1.9 + 4) * W * 1.1, y = ((rnd(i * 5.3) + tm * (1.6 + rnd(i) * 0.8)) % 1) * (sy + 10);
        c.moveTo(x - y * 0.12, y); c.lineTo(x - y * 0.12 - 2 * u, y + 11 * u);
      }
      c.stroke();
    }
    { // far off: a little boat on the horizon, gulls overhead by day
      const bx = (((tm * 0.004 + 0.35) % 1.2) - 0.1) * W, by = H * 0.152 + Math.sin(tm * 1.2) * 1, q = 7 * u;
      c.fillStyle = "#7a4a3a"; c.beginPath(); c.moveTo(bx - q, by - q * 0.35); c.lineTo(bx + q, by - q * 0.35); c.lineTo(bx + q * 0.6, by); c.lineTo(bx - q * 0.7, by); c.closePath(); c.fill();
      c.fillStyle = "#fff"; c.beginPath(); c.moveTo(bx, by - q * 0.4); c.lineTo(bx, by - q * 1.9); c.lineTo(bx + q * 0.9, by - q * 0.5); c.closePath(); c.fill();
      c.fillStyle = "#ffb3a0"; c.beginPath(); c.moveTo(bx - q * 0.12, by - q * 0.4); c.lineTo(bx - q * 0.12, by - q * 1.5); c.lineTo(bx - q * 0.7, by - q * 0.5); c.closePath(); c.fill();
      c.strokeStyle = `rgba(60,70,90,${0.8 * (1 - night)})`; c.lineWidth = 1.6 * u; c.lineCap = "round";
      for (let k = 0; k < 3; k++) {
        const gx = (((tm * (0.022 + k * 0.006) + k * 0.47) % 1.4) - 0.2) * W, gy = H * (0.05 + k * 0.028) + Math.sin(tm * 0.8 + k * 2) * 5, flap = Math.sin(tm * 7 + k * 2) * 3 * u, g = (5 + k) * u;
        c.beginPath(); c.moveTo(gx - g, gy - flap); c.quadraticCurveTo(gx - g * 0.4, gy - g * 0.5, gx, gy); c.quadraticCurveTo(gx + g * 0.4, gy - g * 0.5, gx + g, gy - flap); c.stroke();
      }
    }

    c.save();
    c.beginPath(); c.moveTo(0, H);
    for (let x = 0; x <= W + 12; x += 12) c.lineTo(x, waveY(x, tm));
    c.lineTo(W, H); c.closePath(); c.clip();
    c.drawImage(scene.under, 0, 0, W, H);

    // light: shafts from the surface, a moving net of caustics on the sand
    const lean = (0.5 - (0.14 + 0.72 * Math.min(1, dayP / 0.6))) * 260 * u; // shafts lean away from the sun
    c.globalCompositeOperation = "lighter";
    for (let i = 0; i < 5; i++) {
      const x = W * (0.08 + i * 0.21) + Math.sin(tm * 0.25 + i * 1.7) * 26, w = (34 + (i % 2) * 30) * u;
      const g = c.createLinearGradient(0, sy, 0, fy);
      g.addColorStop(0, `rgba(255,255,220,${(0.13 + 0.09 * tideLevel) * (1 - night * 0.6)})`); g.addColorStop(1, "rgba(255,255,220,0)");
      c.fillStyle = g; c.beginPath(); c.moveTo(x, sy - 6); c.lineTo(x + w, sy - 6); c.lineTo(x + w * 1.5 + lean, fy + 10); c.lineTo(x + lean - w * 0.5, fy + 10); c.closePath(); c.fill();
    }
    c.lineWidth = 2.4 * u; c.strokeStyle = "rgba(255,255,215,0.11)";
    for (let k = 0; k < 6; k++) {
      c.beginPath();
      for (let x = -10; x <= W + 20; x += 14) {
        const y = fy + 6 + k * (H - fy) / 6 + Math.sin(x * 0.021 + tm * 0.9 + k * 1.9) * 7 * u + Math.sin(x * 0.047 - tm * 1.3 + k) * 4 * u;
        if (x < 0) c.moveTo(x, y); else c.lineTo(x, y);
      }
      c.stroke();
    }
    c.globalCompositeOperation = "source-over";

    const mood = id => (r.per[id] ? r.per[id].fed : 1);
    const each = (id, fn) => {
      const n = Math.min(st.counts[id], SHOWN[id]);
      // the golden ratio spreads them evenly however many there are
      for (let i = 0; i < n; i++) fn((i * 0.618034 + rnd(id.length * 13.7 + id.charCodeAt(1))) % 1, rnd(i * 3.1 + id.charCodeAt(0)), popScale(id, i, tm) * (0.88 + 0.24 * rnd(i * 9.7 + id.length)), i); // no two quite the same size
    };
    // where one really is: its own path, shifted to wherever you last set it down, or in your hand
    things.length = 0;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const place = (id, i, x, y, swim) => {
      const key = id + i, m = moved[key], bx = x, by = y;
      if (held && held.key === key) { x = held.x; y = held.y; }
      else if (m) { // still drifting down from where it was let go, if it has not settled yet
        x = clamp(x + m.dx * W, 16 * u, W - 16 * u) + m.lx + Math.sin(m.ly * 0.07) * 3 * u; y = (swim ? clamp(y + m.dy * H, sy + 20 * u, fy - 8 * u) : clamp(y + m.dy * H, fy + 8, H - 6 * u)) + m.ly;
      }
      things.push({ key, id, x, y, bx, by, swim });
      return [x, y];
    };
    const grip = (id, i) => (held && held.key === id + i ? 1.18 : 1);
    const sand = b => fy + 6 + b * (H - fy) * 0.62;
    const near = b => 0.8 + 0.4 * b; // lower on the screen is nearer to you, so bigger
    // a tap startles whoever is close to it
    const hop = (x, y) => {
      const k = tm - tap.t, d = Math.hypot(x - tap.x, y - tap.y), reach = 95 * u;
      return k < 0 || k > 0.45 || d > reach ? 0 : Math.sin(k / 0.45 * Math.PI) * 15 * u * (1 - d / reach);
    };

    // far away: a school of small fish, only silhouettes
    c.fillStyle = "rgba(14,92,122,0.38)";
    for (let i = 0; i < 11; i++) {
      const x = (((tm * 0.018 + i * 0.045 + rnd(i * 2.2) * 0.05) % 1.3) - 0.15) * W, y = sy + (fy - sy) * (0.32 + rnd(i * 3.7) * 0.16) + Math.sin(tm + i) * 4, q = (4 + rnd(i) * 2.5) * u;
      c.beginPath(); c.ellipse(x, y, q, q * 0.42, 0, 0, 7); c.fill();
      c.beginPath(); c.moveTo(x - q * 0.8, y); c.lineTo(x - q * 1.6, y - q * 0.5); c.lineTo(x - q * 1.6, y + q * 0.5); c.closePath(); c.fill();
    }

    let firstBarnacle = null;
    each("barnacle", (a, b, p) => {
      const k = A.ROCKS[Math.floor(a * 2.999)], ang = Math.PI * (1.14 + 0.72 * rnd(a * 91)), d = 0.5 + 0.38 * b;
      const bx = k.x * W + Math.cos(ang) * k.w * W * d, by = fy + 6 + Math.sin(ang) * k.h * H * d;
      if (!firstBarnacle) firstBarnacle = [bx, by - 14 * u];
      A.put(c, "barnacle", bx, by, u * 0.9 * p, 1, tm, a, mood("barnacle"), false);
    });

    // everything on the sand is drawn back to front
    const floor = [];
    const lay = (id, i, x, y, sc, dir, a, shadow, jumps) => { if (i !== null) { [x, y] = place(id, i, x, y, false); sc *= grip(id, i); } floor.push([id, x, y, sc, dir, a, shadow, jumps]); };
    each("algae", (a, b, p) => lay("algae", null, (0.06 + 0.88 * a) * W, sand(b * b * 0.75) - 4, u * near(b * b * 0.75) * 1.1 * p, 1, a, false, false));
    // an alarmed anemone pulls itself in
    st.decor.forEach((d, i) => {
      let [x, y] = place("d", i, d.x * W, sand(d.y), false); things[things.length - 1].decor = i;
      floor.push(["d_" + d.id, x, y, u * 1.55 * near(d.y) * grip("d", i), d.f ? -1 : 1, 0.3, true, false]);
    });
    each("coral", (a, b, p) => lay("coral", null, (0.06 + 0.88 * a) * W, sand(b * b * 0.7) - 2, u * near(b * b * 0.7) * 1.15 * p, a > 0.5 ? 1 : -1, a, false, false));
    each("urchin", (a, b, p, i) => lay("urchin", i, (0.08 + 0.84 * a) * W + Math.sin(tm * 0.08 + a * 6) * 12 * u, sand(0.15 + b * 0.8), u * 1.1 * near(b) * p, 1, a, true, true));
    each("shrimp", (a, b, p, i) => {
      const ph = tm * 0.3 + a * 6;
      lay("shrimp", i, (0.15 + 0.7 * a) * W + Math.sin(ph) * 30 * u, sand(0.1 + b * 0.85), u * 1.1 * near(b) * p, turn(Math.cos(ph)), a, true, true);
    });
    each("mantis", (a, b, p, i) => {
      const ph = tm * 0.22 + a * 6;
      lay("mantis", i, (0.16 + 0.68 * a) * W + Math.sin(ph) * 30 * u, sand(0.2 + b * 0.75), u * 1.25 * near(b) * p, turn(Math.cos(ph)), a, true, true);
    });
    each("anemone", (a, b, p, i) => { const x = (0.08 + 0.84 * a) * W, y = sand(b * 0.6); lay("anemone", i, x, y, u * 1.2 * near(b * 0.6) * p * (1 - hop(x, y - 10 * u) / (15 * u) * 0.4), 1, a, true, false); });
    each("starfish", (a, b, p, i) => lay("starfish", i, (0.08 + 0.84 * a) * W, sand(0.15 + b * 0.8), u * 1.1 * near(b) * p, 1, a, true, true));
    each("snail", (a, b, p, i) => {
      const ph = tm * 0.12 + a * 6;
      lay("snail", i, (0.13 + 0.74 * a) * W + Math.sin(ph) * 26 * u, sand(b), u * near(b) * p, turn(Math.cos(ph)), a, true, true);
    });
    each("crab", (a, b, p, i) => {
      const ph = tm * 0.45 + a * 6;
      lay("crab", i, (0.15 + 0.7 * a) * W + Math.sin(ph) * 34 * u, sand(0.1 + b * 0.85) - Math.abs(Math.sin(tm * 8 + a * 9)) * 1.5 * u * Math.abs(Math.cos(ph)), u * 1.1 * near(b) * p, 1, a, true, true);
    });
    each("lobster", (a, b, p, i) => {
      const ph = tm * 0.2 + a * 6;
      lay("lobster", i, (0.16 + 0.68 * a) * W + Math.sin(ph) * 30 * u, sand(0.2 + b * 0.75), u * 1.25 * near(b) * p, turn(Math.cos(ph)), a, true, true);
    });
    c.lineCap = "round"; c.lineWidth = 3 * u;
    for (const f of floor) if (f[0] === "snail") { // a snail leaves a damp trail behind it
      const back = f[4] > 0 ? -1 : 1, g = c.createLinearGradient(f[1], 0, f[1] + back * 46 * u, 0);
      g.addColorStop(0, "rgba(120,92,48,0.32)"); g.addColorStop(1, "rgba(120,92,48,0)");
      c.strokeStyle = g; c.beginPath(); c.moveTo(f[1] + back * 6 * u, f[2] + 1); c.lineTo(f[1] + back * 46 * u, f[2] + 1); c.stroke();
    }
    const spot = {}; if (firstBarnacle) spot.barnacle = firstBarnacle;
    for (const f of floor) if (!spot[f[0]]) spot[f[0]] = [f[1], f[2] - 30 * f[3]];
    for (const f of floor) if (f[0][1] === "_") f[9] = f[2] - 4 * u; // a creature standing level with an ornament is in front of it
    floor.sort((p, q) => (p[9] || p[2]) - (q[9] || q[2]));
    if (r.harmony >= 0.999 && r.kinds > 1 && tm > nextHeart && floor.length) { // a well-fed pool is a happy one
      const f = floor[Math.floor(Math.random() * floor.length)];
      if (f[0] !== "algae" && f[0] !== "coral" && f[0][1] !== "_") { hearts.push({ x: f[1], y: f[2] - 26 * f[3], a: 0, q: 4.5 * u }); nextHeart = tm + 0.8; }
    }
    for (const f of floor) A.put(c, f[0], f[1], f[2] - (f[7] ? hop(f[1], f[2]) : 0), f[3], f[4], tm, f[5], mood(f[0]), f[6]);

    if (st.pearls > 0) A.put(c, "oyster", W * 0.66, sand(0.6), u * 1.45, 1, tm, 0.2, 1, true);
    for (const [id, speed, reach, sc, top, room] of [["ray", 0.12, 0.38, 1.4, 9000, 0], ["clown", 0.28, 0.34, 1.2, 40, 90], ["lion", 0.16, 0.3, 1.35, 60, 130], ["trigger", 0.18, 0.36, 1.45, 46, 110], ["grouper", 0.11, 0.34, 1.7, 80, 150], ["shark", 0.14, 0.4, 1.9, 54, 130], ["dolphin", 0.22, 0.42, 1.9, 34, 150], ["orca", 0.1, 0.36, 2.5, 60, 170]]) each(id, (a, b, p, i) => {
      const ph = tm * (speed + b * 0.08) + a * 6, dir = turn(Math.cos(ph));
      const low = top > 999; // the ray keeps close to the sand
      const [x, y] = place(id, i, (0.5 + Math.sin(ph) * reach) * W, (low ? fy - (18 + b * 34) * u : sy + top * u + b * Math.max(10, fy - sy - room * u)) + Math.sin(tm * 0.8 + a * 9) * 5, true);
      if (!spot[id]) spot[id] = [x, y - 16 * u * sc];
      const dart = hop(x, y);
      A.put(c, id, x + dir * dart * 2, y, u * sc * near(b) * p * grip(id, i), dir, tm, a, mood(id), false, 1 + dart * 0.01);
    });
    each("eel", (a, b, p, i) => {
      const ph = tm * 0.2 + a * 6, dir = turn(Math.cos(ph));
      const [x, y] = place("eel", i, (0.5 + Math.sin(ph) * 0.34) * W, fy - 34 * u - b * (fy - sy) * 0.3 + Math.sin(tm * 0.7 + a * 9) * 5, true);
      if (!spot.eel) spot.eel = [x, y - 14 * u];
      A.put(c, "eel", x, y - hop(x, y) * 0.5, u * 1.3 * p * grip("eel", i), dir, tm, a, mood("eel"), false);
    });
    each("goby", (a, b, p, i) => {
      const ph = tm * (0.25 + b * 0.2) + a * 6;
      const [x, y] = place("goby", i, (0.5 + Math.sin(ph) * 0.36) * W, sy + 30 * u + b * (fy - sy - 60 * u) + Math.sin(tm + a * 9) * 5, true);
      const dart = hop(x, y), dir = turn(Math.cos(ph));
      if (!spot.goby) spot.goby = [x, y - 12 * u];
      A.put(c, "goby", x + dir * dart * 2.5, y, u * 1.2 * near(b) * p * grip("goby", i), dir, tm, a, mood("goby"), false, 1 + dart * 0.012);
    });
    each("seal", (a, b, p, i) => {
      const ph = tm * 0.13 + a * 6, dir = turn(Math.cos(ph));
      const [x, y] = place("seal", i, (0.5 + Math.sin(ph) * 0.38) * W, sy + 50 * u + b * (fy - sy - 110 * u) + Math.sin(tm * 0.6 + a * 9) * 6, true);
      if (!spot.seal) spot.seal = [x, y - 22 * u];
      A.put(c, "seal", x, y - hop(x, y) * 0.6, u * 1.7 * p * grip("seal", i), dir, tm, a, mood("seal"), false);
    });
    const otters = [];
    each("otter", (a, b, p) => { // they float; drawn later, on top of the surface
      const x = (0.16 + 0.68 * a) * W + Math.sin(tm * 0.15 + a * 6) * 40 * u;
      otters.push([x, p, a]); if (!spot.otter) spot.otter = [x, sy - 6 * u];
      things.push({ key: null, id: "otter", x, y: sy - 4 * u });
    });
    each("octopus", (a, b, p, i) => {
      const bob = Math.sin(tm * 0.9 + a * 9);
      const [x, y] = place("octopus", i, (0.16 + 0.68 * a) * W + Math.sin(tm * 0.2 + a * 6) * 30 * u, sy + 44 * u + b * (fy - sy - 96 * u) + bob * 8, true);
      if (!spot.octopus) spot.octopus = [x, y - 30 * u];
      A.put(c, "octopus", x, y - hop(x, y), u * 1.35 * p * grip("octopus", i), 1, tm, a, mood("octopus"), false, 1 - Math.cos(tm * 0.9 + a * 9) * 0.05);
    });

    if (vis) { // a visitor, with a little light of its own so it is noticed
      const v = vis, cross = (v.dir > 0 ? -0.12 + 1.24 * v.a : 1.12 - 1.24 * v.a) * W, age = v.a * v.span, popIn = Math.min(1, age / 0.5), popOut = Math.min(1, (v.span - age) / 0.5);
      let x = cross, y, sc = 1.5, dir = v.dir, shadow = false;
      if (v.id === "turtle") { y = sy + (0.25 + 0.4 * v.y) * (fy - sy) + Math.sin(tm * 1.1) * 8 * u; sc = 1.8; }
      else if (v.id === "puffer") { y = sy + (0.3 + 0.4 * v.y) * (fy - sy) + Math.sin(tm * 2.3) * 6 * u; sc = v.caught ? 2.1 : 1.45; }
      else if (v.id === "hermit") { y = sand(0.3 + 0.5 * v.y); sc = 1.45; shadow = true; }
      else if (v.id === "jelly") { x = (0.15 + 0.7 * v.x) * W + Math.sin(tm * 0.8) * 12 * u; y = fy - 10 * u - v.a * (fy - sy - 50 * u); dir = 1; sc = 1.6 * Math.min(popIn, popOut); }
      else { x = (0.15 + 0.7 * v.x) * W; y = fy - 50 * u - v.y * 60 * u + Math.sin(tm * 1.5) * 5 * u; sc = 1.6 * Math.min(popIn, popOut); }
      y -= v.out * 46 * u; sc *= 1 - v.out * 0.85; v.px = x; v.py = y - (shadow ? 10 * u : 0);
      c.globalCompositeOperation = "lighter";
      const gl = (30 + Math.sin(tm * 4) * 4) * u, g = c.createRadialGradient(x, v.py, 3, x, v.py, gl); g.addColorStop(0, "rgba(255,240,160,0.34)"); g.addColorStop(1, "rgba(255,240,160,0)");
      c.fillStyle = g; c.fillRect(x - gl, v.py - gl, gl * 2, gl * 2); c.globalCompositeOperation = "source-over";
      A.put(c, v.id, x, y, Math.max(0.01, u * sc), dir, tm, 0.37, 1, shadow);
      for (let i = 0; i < 3; i++) { const a = tm * 1.6 + i * 2.1, tw = Math.max(0, Math.sin(tm * 3 + i * 2)); A.blob(c, x + Math.cos(a) * 26 * u, v.py + Math.sin(a) * 18 * u, 2.2 * u * tw, 2.2 * u * tw, "#fff3a8"); }
    }
    if (reveal && reveal.t0 === 0) reveal.t0 = tm;
    if (reveal && tm - reveal.t0 < 1.8 && spot[reveal.id]) { // a newcomer gets a moment in the light
      const k = (tm - reveal.t0) / 1.8, fade = Math.sin(Math.min(1, k * 1.15) * Math.PI), x = spot[reveal.id][0], y = spot[reveal.id][1] + 22 * u;
      c.fillStyle = `rgba(4,30,50,${0.35 * fade})`; c.fillRect(0, 0, W, H);
      c.globalCompositeOperation = "lighter";
      const g = c.createRadialGradient(x, y, 4, x, y, 90 * u); g.addColorStop(0, `rgba(255,246,190,${0.42 * fade})`); g.addColorStop(1, "rgba(255,246,190,0)");
      c.fillStyle = g; c.fillRect(x - 95 * u, y - 95 * u, 190 * u, 190 * u);
      c.fillStyle = `rgba(255,250,210,${0.16 * fade})`; c.beginPath(); c.moveTo(x - 30 * u, sy); c.lineTo(x + 30 * u, sy); c.lineTo(x + 70 * u, y + 20 * u); c.lineTo(x - 70 * u, y + 20 * u); c.closePath(); c.fill();
      c.globalCompositeOperation = "source-over";
      c.strokeStyle = `rgba(255,255,255,${0.8 * (1 - k)})`; c.lineWidth = 2.5;
      for (const d of [0, 0.25]) if (k > d) { c.beginPath(); c.arc(x, y - 6 * u, (k - d) * 110 * u, 0, 7); c.stroke(); }
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + k * 2, q = (30 + k * 60) * u; A.blob(c, x + Math.cos(a) * q, y - 6 * u + Math.sin(a) * q, 2.5 * u * (1 - k), 2.5 * u * (1 - k), "#fff3a8"); }
    } else if (reveal && tm - reveal.t0 >= 1.8) reveal = null;

    // the hungriest kind says what it is missing
    let wants = null;
    for (const sp of S.SPECIES) if (sp.eats && st.counts[sp.id] && r.per[sp.id].fed < 0.999 && (!wants || r.per[sp.id].fed < r.per[wants.id].fed)) wants = sp;
    if (wants && spot[wants.id]) {
      const bx = spot[wants.id][0], by = spot[wants.id][1] - 16 * u + Math.sin(tm * 2.2) * 2, q = 15 * u;
      c.fillStyle = "rgba(255,255,255,0.95)"; c.strokeStyle = "#1d566d"; c.lineWidth = 1.6;
      c.beginPath(); c.arc(bx, by, q, 0.62 * Math.PI, 0.38 * Math.PI); c.lineTo(bx, by + q * 1.45); c.closePath(); c.fill(); c.stroke();
      c.save(); c.translate(bx - 11 * u, by - 11.5 * u); c.scale(0.25 * u, 0.25 * u); icon88(c, wants.eats); c.restore();
    }

    if (st.bloom >= 1) { // in bloom: the water turns gold and lights rise through it
      c.globalCompositeOperation = "lighter";
      const g = c.createLinearGradient(0, sy, 0, H); g.addColorStop(0, "rgba(255,220,120,0.10)"); g.addColorStop(1, "rgba(255,170,190,0.05)"); c.fillStyle = g; c.fillRect(0, sy, W, H - sy);
      for (let i = 0; i < 22; i++) {
        const a = rnd(i * 3.7 + 9), b = rnd(i * 1.3 + 4), k = (tm / (6 + a * 5) + b) % 1, x = (0.04 + 0.92 * a) * W + Math.sin(tm + i) * 8 * u, y = H - k * (H - sy), tw = 0.5 + 0.5 * Math.sin(tm * 3 + i * 2);
        A.blob(c, x, y, 7 * u, 7 * u, `rgba(255,225,130,${0.10 * tw})`); A.blob(c, x, y, 1.9 * u, 1.9 * u, `rgba(255,245,200,${0.9 * tw * Math.sin(k * Math.PI)})`);
      }
      c.globalCompositeOperation = "source-over";
    }
    // drifting specks and bubbles
    for (let i = 0; i < 30; i++) {
      const a = rnd(i * 2.3 + 5), b = rnd(i * 4.1 + 2);
      A.blob(c, ((a + tm * 0.008 * (0.4 + b)) % 1) * W, sy + 8 + ((b + Math.sin(tm * 0.3 + a * 9) * 0.03 + 1) % 1) * (fy - sy), (0.8 + a * 1.2) * u, (0.8 + a * 1.2) * u, "rgba(235,255,250,0.28)");
    }
    c.lineWidth = 1.2;
    for (let i = 0; i < 10; i++) {
      const a = rnd(i * 6.7 + 3), b = rnd(i * 1.9 + 8), p = (tm / (7 + a * 6) + a) % 1, q = (2 + a * 3.5) * u;
      const x = (0.06 + 0.88 * b) * W + Math.sin(tm * 2 + a * 9) * 4, y = fy - p * (fy - sy - 6);
      c.beginPath(); c.arc(x, y, q, 0, 7); c.fillStyle = "rgba(255,255,255,0.10)"; c.fill(); c.strokeStyle = "rgba(255,255,255,0.55)"; c.stroke();
      A.blob(c, x - q * 0.35, y - q * 0.35, q * 0.25, q * 0.25, "rgba(255,255,255,0.8)");
    }
    c.restore();

    // the surface itself
    for (const pass of [[0, "rgba(255,255,255,0.85)", 2.5], [5, "rgba(255,255,255,0.3)", 2]]) {
      c.strokeStyle = pass[1]; c.lineWidth = pass[2]; c.beginPath();
      for (let x = 0; x <= W + 12; x += 12) c.lineTo(x, waveY(x, tm) + pass[0]);
      c.stroke();
    }
    if (rain > 0.01) { // rings where the drops land
      c.strokeStyle = `rgba(255,255,255,${0.75 * rain})`; c.lineWidth = 1.3;
      for (let i = 0; i < 16; i++) {
        const k = (tm * 1.4 + rnd(i * 3.3)) % 1, x = rnd(i * 7.1 + Math.floor(tm * 1.4 + rnd(i * 3.3))) * W;
        c.beginPath(); c.ellipse(x, waveY(x, tm) + 2, (3 + k * 9) * u, (1 + k * 2.5) * u, 0, 0, 7); c.globalAlpha = 1 - k; c.stroke();
      }
      c.globalAlpha = 1;
    }
    for (const o of otters) A.put(c, "otter", o[0], waveY(o[0], tm) + 1.5 * u, u * 1.3 * o[1], 1, tm, o[2], mood("otter"), false);
    // patches of foam drifting along the surface, thicker when the tide is in
    c.fillStyle = "rgba(255,255,255,0.9)";
    for (let x = -10; x <= W + 10; x += 9 * u) {
      const patch = Math.sin(x * 0.012 + tm * 0.35) + Math.sin(x * 0.031 - tm * 0.2) * 0.6 + tideLevel * 0.5;
      if (patch < 0.55) continue;
      const q = (2.2 + (patch - 0.55) * 3.2) * u * (0.8 + 0.2 * Math.sin(x * 1.7 + tm * 2));
      c.beginPath(); c.arc(x, waveY(x, tm) - q * 0.2, q, 0, 7); c.fill();
    }
    if (tideLevel > 0.05) {
      for (let i = 0; i < 12; i++) {
        const x = rnd(i * 3.3 + 1) * W, tw = Math.max(0, Math.sin(tm * 3 + i * 2.1));
        A.blob(c, x, waveY(x, tm) + 1, 2.4 * tw * tideLevel * u, 2.4 * tw * tideLevel * u, "rgba(255,250,200,0.95)");
      }
    }
    c.drawImage(scene.fore, 0, 0, W, H);
    // nearest of all: dark weed in the bottom corners, out of focus
    c.fillStyle = "rgba(6,42,58,0.86)";
    for (const side of [0, 1]) for (let k = 0; k < 5; k++) {
      const bx = side ? W - (4 + k * 15) * u : (4 + k * 15) * u, h = H * (0.24 - k * 0.036), sway = Math.sin(tm * 0.9 + k * 1.3 + side * 2) * 9 * u + (side ? -1 : 1) * h * 0.18, w = 9 * u;
      c.beginPath(); c.moveTo(bx - w, H + 2); c.quadraticCurveTo(bx - w + sway * 0.2, H - h * 0.55, bx + sway, H - h); c.quadraticCurveTo(bx + w + sway * 0.5, H - h * 0.5, bx + w, H + 2); c.closePath(); c.fill();
    }
    { const g = c.createRadialGradient(W / 2, H * 0.55, Math.min(W, H) * 0.45, W / 2, H * 0.55, Math.max(W, H) * 0.8); g.addColorStop(0, "rgba(4,30,46,0)"); g.addColorStop(1, "rgba(4,30,46,0.32)"); c.fillStyle = g; c.fillRect(0, 0, W, H); }

    if (dusk > 0.01) { const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, `rgba(255,96,60,${0.5 * dusk})`); g.addColorStop(0.3, `rgba(255,170,80,${0.22 * dusk})`); g.addColorStop(0.6, `rgba(255,150,90,${0.06 * dusk})`); g.addColorStop(1, `rgba(90,50,130,${0.16 * dusk})`); c.fillStyle = g; c.fillRect(0, 0, W, H); }
    if (night > 0.01) {
      c.fillStyle = `rgba(8,16,62,${0.56 * night})`; c.fillRect(0, 0, W, H);
      for (let i = 0; i < 40; i++) { // stars, a moon, and its path on the water
        const x = rnd(i * 3.1 + 7) * W, y = rnd(i * 5.7 + 1) * H * 0.28, tw = 0.5 + 0.5 * Math.sin(tm * 2 + i * 1.7);
        if (y < waveY(x, tm) - 6) A.blob(c, x, y, (0.7 + rnd(i) * 1.1) * u, (0.7 + rnd(i) * 1.1) * u, `rgba(255,255,235,${night * (0.4 + 0.6 * tw)})`);
      }
      const mx = W * 0.3, my = Math.min(H * 0.1, sy - 26 * u), mr = 13 * u;
      if (my > mr) {
        let g = c.createRadialGradient(mx, my, mr * 0.6, mx, my, mr * 3.2); g.addColorStop(0, `rgba(210,230,255,${0.4 * night})`); g.addColorStop(1, "rgba(210,230,255,0)");
        c.fillStyle = g; c.fillRect(mx - mr * 4, my - mr * 4, mr * 8, mr * 8);
        A.blob(c, mx, my, mr, mr, `rgba(250,250,230,${night})`); A.blob(c, mx + mr * 0.42, my - mr * 0.2, mr * 0.86, mr * 0.86, `rgba(40,52,104,${night})`);
      }
      c.globalCompositeOperation = "lighter";
      for (let i = 0; i < 7; i++) { const w = (26 - i * 3) * u * (0.6 + 0.4 * Math.sin(tm * 3 + i * 2)), y = sy + 4 + i * 5 * u; c.fillStyle = `rgba(190,220,255,${0.22 * night})`; c.fillRect(mx - w / 2 + Math.sin(tm * 2 + i) * 3, y, w, 2 * u); }
      for (let i = 0; i < 30; i++) { // the specks in the water glow after dark
        const a = rnd(i * 2.3 + 5), b = rnd(i * 4.1 + 2), x = ((a + tm * 0.008 * (0.4 + b)) % 1) * W, y = sy + 8 + ((b + Math.sin(tm * 0.3 + a * 9) * 0.03 + 1) % 1) * (fy - sy), k = night * (0.5 + 0.5 * Math.sin(tm * 1.3 + i));
        A.blob(c, x, y, 6 * u, 6 * u, `rgba(60,255,220,${0.10 * k})`); A.blob(c, x, y, 1.8 * u, 1.8 * u, `rgba(150,255,235,${0.8 * k})`);
      }
      c.globalCompositeOperation = "source-over";
    }

    // things you tap, and what tapping gives back
    for (const d of drifts) {
      const x = d.x * W + Math.sin(tm * 1.5 + d.x * 30) * 10, y = fy - (fy - sy - 24) * d.p, q = 13 * u * (1 + Math.sin(tm * 6) * 0.07);
      d.px = x; d.py = y;
      let g = c.createRadialGradient(x, y, q * 0.5, x, y, q * 2.4); g.addColorStop(0, "rgba(255,236,140,0.55)"); g.addColorStop(1, "rgba(255,236,140,0)");
      c.fillStyle = g; c.fillRect(x - q * 2.5, y - q * 2.5, q * 5, q * 5);
      g = c.createRadialGradient(x - q * 0.3, y - q * 0.3, 1, x, y, q); g.addColorStop(0, "#fffbe0"); g.addColorStop(1, "#ffd24f");
      A.blob(c, x, y, q, q, g, "#c98a12", 1.5);
      c.save(); c.translate(x, y); c.rotate(tm * 1.5); c.fillStyle = "rgba(255,255,255,0.95)"; c.beginPath();
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, k = i % 2 ? q * 0.14 : q * 0.55; c.lineTo(Math.cos(a) * k, Math.sin(a) * k); }
      c.closePath(); c.fill(); c.restore();
    }
    for (const h of hearts) {
      c.save(); c.translate(h.x + Math.sin(h.a * 6) * 4, h.y - h.a * 34); c.globalAlpha = Math.min(1, (1 - h.a) * 2); const q = h.q * Math.min(1, h.a * 6 + 0.3);
      c.beginPath(); c.moveTo(0, q * 0.9); c.bezierCurveTo(-q * 1.6, -q * 0.3, -q * 0.7, -q * 1.4, 0, -q * 0.5); c.bezierCurveTo(q * 0.7, -q * 1.4, q * 1.6, -q * 0.3, 0, q * 0.9);
      c.fillStyle = "#ff7fa8"; c.fill(); c.strokeStyle = "#c2416d"; c.lineWidth = 1; c.stroke(); c.restore();
    }
    c.lineWidth = 2;
    for (const p of ripples) { if (p.a < 0) continue; c.strokeStyle = `rgba(255,255,255,${0.7 * (1 - p.a)})`; c.beginPath(); c.arc(p.x, p.y, 6 + p.a * 28, 0, 7); c.stroke(); }
    for (const p of sparks) if (p.a >= 0) A.blob(c, p.x, p.y, p.q * (1 - p.a * 0.5), p.q * (1 - p.a * 0.5), `rgba(${p.gold ? "255,232,130" : "255,255,255"},${0.9 * (1 - p.a)})`);
    c.textAlign = "center"; c.lineJoin = "round";
    for (const f of floats) {
      const y = f.y - f.a * 38, al = 1 - f.a * f.a;
      c.font = `800 ${f.size}px ${FONT}`;
      c.lineWidth = 4; c.strokeStyle = `rgba(10,50,70,${0.75 * al})`; c.strokeText(f.text, f.x, y);
      c.fillStyle = f.big ? `rgba(255,236,150,${al})` : `rgba(255,255,255,${al})`; c.fillText(f.text, f.x, y);
    }

    if (washT >= 0) { // the spring tide sweeping the pool clean
      const k = washT / 1.3, x = -W * 0.7 + k * W * 2.4;
      const g = c.createLinearGradient(x, 0, x + W * 0.7, 0);
      g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, "rgba(255,255,255,0.95)"); g.addColorStop(1, "rgba(160,230,240,0)");
      c.fillStyle = g; c.fillRect(0, 0, W, H);
    }
  }

  // bubbles rising off the sand: something was bought, or something worth celebrating happened
  function burst(count, gold) {
    for (let i = 0; i < count; i++) sparks.push({ x: W * (0.08 + Math.random() * 0.84), y: scene.fy + Math.random() * (H - scene.fy) * 0.5, vx: (Math.random() - 0.5) * 30, vy: -(60 + Math.random() * (gold ? 220 : 120)), a: -Math.random() * 0.3, q: 2 + Math.random() * 3.5, gold });
  }
  const calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches; // no shaking for those who ask
  function shake() { if (calm) return; const s = $("stage"); s.classList.remove("shake"); void s.offsetWidth; s.classList.add("shake"); }
  let toastTimer = 0;
  function toast(text, gold) {
    const el = $("toast"); el.textContent = text; el.className = gold ? "gold" : ""; void el.offsetWidth; el.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("show"), 2200);
  }

  function pulse(x, y, amount, big) {
    floats.push({ x, y, a: 0, big, size: big ? 22 : 15 + Math.min(combo, 12) * 0.7, text: "+" + S.fmt(amount) });
    ripples.push({ x, y, a: 0 });
    for (let i = 0; i < (big ? 14 : 5); i++) {
      const ang = Math.random() * 6.28, v = (big ? 90 : 45) * (0.4 + Math.random());
      sparks.push({ x, y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v - 30, a: 0, q: 1.5 + Math.random() * 2.5, gold: big });
    }
    if (floats.length > 30) floats.shift();
    if (big) shake();
    if (big) { const n = $("n"); n.classList.remove("bump"); void n.offsetWidth; n.classList.add("bump"); }
  }
  function collectDrift(d) {
    drifts.splice(drifts.indexOf(d), 1); pulse(d.px, d.py, S.collect(st), true); beep(880, 0.25, 0.08); beep(1320, 0.3, 0.05);
  }
  function callVisitor(id) {
    const p = (st.tideT % 360) / 360, dark = p > 0.62 && p < 0.92;
    if (!id) {
      const pool = S.VISITORS.filter(v => !v.night || dark); let k = Math.random() * pool.reduce((a, v) => a + v.weight, 0);
      id = pool.find(v => (k -= v.weight) < 0).id;
    }
    vis = { id, a: 0, span: { turtle: 22, puffer: 16, hermit: 24, jelly: 18, seahorse: 12 }[id], dir: Math.random() < 0.5 ? -1 : 1, x: Math.random(), y: Math.random(), caught: false, out: 0, px: -99, py: -99 };
    beep(1047, 0.18, 0.05); setTimeout(() => beep(1319, 0.18, 0.05), 120); setTimeout(() => beep(1568, 0.3, 0.05), 240);
  }
  function greet() {
    const v = vis, res = S.visit(st, v.id); v.caught = true;
    pulse(v.px, v.py, res.n, true); hearts.push({ x: v.px, y: v.py - 20 * scene.u, a: 0, q: 6 * scene.u }); burst(24, true);
    toast(t(res.pearl ? "toastGuestPearl" : res.bloom && st.bloom >= 1 ? "toastGuestBloom" : "toastGuest", t(v.id)) + t("plusShells", res.shells), true);
    beep(784, 0.15, 0.07); setTimeout(() => beep(988, 0.15, 0.07), 100); setTimeout(() => beep(1319, 0.35, 0.07), 200);
    if (res.bloom) wasBloom = st.bloom >= 1; // the jellyfish has already said so
    Platform.happyTime(); refresh(); save();
  }
  const point = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  cv.addEventListener("pointerdown", e => {
    const [x, y] = point(e);
    const hit = drifts.find(d => Math.hypot(d.px - x, d.py - y) < 36);
    if (hit) { collectDrift(hit); return; }
    if (vis && !vis.caught && Math.hypot(vis.px - x, vis.py - y) < 40 * scene.u) { greet(); return; }
    // a creature under the finger is picked up; a short touch only pets it
    let got = null, best = 30 * scene.u;
    for (const th of things) { const d = Math.hypot(th.x - x, th.y - (th.swim ? 0 : 10 * scene.u) - y); if (d < best) { best = d; got = th; } }
    if (got) { held = { key: got.key, th: got, x: got.x, y: got.y, ox: got.x - x, oy: got.y - y, sx: x, sy: y, far: false }; try { cv.setPointerCapture(e.pointerId); } catch (err) { /* fine */ } return; }
    if (y < surfaceY() - 6) return;
    tap.x = x; tap.y = y; tap.t = performance.now() / 1000;
    // quick taps build a run: the notes climb and every tenth tap throws up a spray
    const nowT = performance.now() / 1000; combo = nowT - lastTap < 0.6 ? combo + 1 : 0; lastTap = nowT;
    pulse(x, y, S.tap(st), false); beep(Math.min(1100, 500 + combo * 28), 0.08, 0.04);
    if (combo > 0 && combo % 10 === 0) { ripples.push({ x, y, a: -0.25 }, { x, y, a: -0.5 }); for (let i = 0; i < 12; i++) { const ang = -Math.PI * (0.15 + Math.random() * 0.7), v = 120 + Math.random() * 120; sparks.push({ x, y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, a: 0, q: 2 + Math.random() * 2.5, gold: true }); } beep(1320, 0.2, 0.05); }
  });
  cv.addEventListener("pointermove", e => {
    const [x, y] = point(e);
    if (!held) { cv.style.cursor = things.some(th => Math.hypot(th.x - x, th.y - y) < 30 * scene.u) ? "grab" : ""; return; }
    if (Math.hypot(x - held.sx, y - held.sy) > 8) { if (!held.far && held.key) beep(520, 0.08, 0.04); held.far = true; }
    if (held.far && held.key) { held.x = x + held.ox; held.y = y + held.oy; cv.style.cursor = "grabbing"; }
  });
  function letGo(e) {
    if (!held) return;
    const h = held, [x, y] = point(e); held = null; cv.style.cursor = "";
    if (h.far && h.key) { // set down where you let go; whoever lives on the sand sinks back to it
      const fy = scene.fy, u = scene.u, th = things.find(q => q.key === h.key) || h.th; // its own path has moved on while it was held
      const tx = Math.max(16 * u, Math.min(W - 16 * u, h.x)), ty = th.swim ? Math.max(surfaceY() + 20 * u, Math.min(fy - 8 * u, h.y)) : Math.max(fy + 8, Math.min(H - 6 * u, h.y));
      if (h.th.decor !== undefined) { // an ornament remembers its place for good
        const d = st.decor[h.th.decor]; d.x = tx / W; d.y = Math.max(0, Math.min(1.5, (ty - fy - 6) / ((H - fy) * 0.62)));
        moved[h.key] = { dx: 0, dy: 0, lx: h.x - tx, ly: h.y - ty, swim: false };
      } else moved[h.key] = { dx: (tx - th.bx) / W, dy: (ty - th.by) / H, lx: h.x - tx, ly: h.y - ty, swim: th.swim };
      save();
      ripples.push({ x: h.x, y: h.y, a: 0 }); beep(392, 0.12, 0.05);
      for (let i = 0; i < 6; i++) sparks.push({ x: h.x, y: h.y, vx: (Math.random() - 0.5) * 70, vy: -20 - Math.random() * 50, a: 0, q: 1.5 + Math.random() * 2, gold: false });
      return;
    }
    if (h.th.decor !== undefined) { const d = st.decor[h.th.decor]; d.f = d.f ? 0 : 1; beep(520, 0.08, 0.05); ripples.push({ x: h.th.x, y: h.th.y - 12 * scene.u, a: 0 }); save(); return; }
    // a pat on the head
    hearts.push({ x: h.th.x, y: h.th.y - 22 * scene.u, a: 0, q: 5.5 * scene.u });
    tap.x = x; tap.y = y; tap.t = performance.now() / 1000;
    pulse(x, y, S.tap(st), false); beep(740, 0.1, 0.05); setTimeout(() => beep(988, 0.12, 0.04), 70);
  }
  cv.addEventListener("pointerup", letGo); cv.addEventListener("pointercancel", letGo);

  // ---------- panel ----------
  const cards = {};
  function fill(el, text) { if (el.textContent !== text) el.textContent = text; }

  function bulk(id) {
    // how many of this species the current buy mode can get right now
    const room = S.cap(st) - S.total(st), limit = Math.min(mode, room, 500);
    let k = 0, sum = 0;
    while (k < limit && sum + S.price(st, id, k) <= st.n) { sum += S.price(st, id, k); k++; }
    return { k, sum: k ? sum : S.price(st, id) };
  }

  function buildPanel() {
    const modes = $("modes"); modes.textContent = "";
    for (const m of [1, 10, Infinity]) {
      const b = document.createElement("button"); b.type = "button";
      b.textContent = m === Infinity ? t("max") : "×" + m;
      b.className = m === mode ? "on" : "";
      b.onclick = () => { mode = m; buildPanel(); refresh(); };
      modes.appendChild(b);
    }
    const box = $("cards"); box.textContent = "";
    for (const k in cards) delete cards[k];
    const habs = $("habs"); habs.textContent = ""; habs.hidden = !S.HABITATS.some(h => h.id !== "tide" && S.habOpen(st, h.id));
    for (const h of S.HABITATS) {
      const b = document.createElement("button"); b.type = "button"; b.textContent = S.habOpen(st, h.id) ? t("h_" + h.id) : t("habLocked", h.pearls);
      b.className = h.id === st.hab ? "on" : ""; b.disabled = !S.habOpen(st, h.id); b.onclick = () => goTo(h.id); habs.appendChild(b);
    }
    for (const sp of S.speciesOf(st)) {
      const b = document.createElement("button"); b.type = "button"; b.className = "card";
      const ic = document.createElement("canvas"); ic.width = ic.height = 88;
      const nameBox = document.createElement("span"); nameBox.className = "name";
      const name = document.createElement("span"); nameBox.appendChild(name);
      if (sp.eats) { // the same picture as its prey's card, so the chain reads at a glance
        const eat = document.createElement("span"); eat.className = "eat"; const pc = document.createElement("canvas"); pc.width = pc.height = 44;
        const pg = pc.getContext("2d"); pg.scale(0.5, 0.5); icon88(pg, sp.eats);
        eat.append(pc, document.createTextNode("×" + sp.need)); nameBox.appendChild(eat);
      }
      const cost = document.createElement("span"); cost.className = "cost";
      const info = document.createElement("span"); info.className = "info";
      const bar = document.createElement("span"); bar.className = "bar"; const barIn = document.createElement("i"); bar.appendChild(barIn);
      const own = document.createElement("span"); own.className = "own";
      b.append(ic, nameBox, cost, info, bar, own); box.appendChild(b);
      const c = ic.getContext("2d");
      icon88(c, sp.id);
      b.onclick = () => {
        const { k } = bulk(sp.id);
        if (!S.unlocked(st, sp.id) || !k) { beep(160, 0.08, 0.04); return; }
        const firstEver = st.counts[sp.id] === 0, before = S.milestoneMult(st.counts[sp.id]);
        for (let i = 0; i < k; i++) S.buy(st, sp.id);
        beep(firstEver ? 990 : 660, 0.12, 0.06);
        burst(Math.min(k, 4) * 4, false);
        const reached = S.MILESTONES.filter(m => m <= st.counts[sp.id]).pop();
        if (S.milestoneMult(st.counts[sp.id]) > before) { toast(t("toastMile", t(sp.id), reached), true); burst(40, true); shake(); beep(784, 0.18, 0.07); setTimeout(() => beep(1047, 0.3, 0.07), 120); }
        else if (firstEver) toast(t("toastNew", t(sp.id)), false);
        if (firstEver) { reveal = { id: sp.id, t0: 0 }; b.classList.remove("fresh"); void b.offsetWidth; b.classList.add("fresh"); }
        b.classList.remove("pop"); void b.offsetWidth; b.classList.add("pop");
        if (firstEver) Platform.happyTime();
        refresh(); save();
      };
      cards[sp.id] = { b, name, cost, info, barIn, own };
    }
    fill($("btnFold"), (document.body.classList.contains("folded") ? "▲ " : "▼ ") + t("fold"));
    fill($("btnLang"), t("lang"));
    const icon = d => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
    $("btnMute").innerHTML = icon('<path d="M4 9.5v5h3.5l4.5 4v-13l-4.5 4z" fill="currentColor"/>' + (muted ? '<path d="M16 9.5l5 5M21 9.5l-5 5"/>' : musicOff ? '<path d="M15.5 9a4.2 4.2 0 010 6"/>' : '<path d="M15.5 9a4.2 4.2 0 010 6M18.5 6.5a8 8 0 010 11"/>'));
    $("btnBook").innerHTML = icon('<path d="M5 4.5A1.5 1.5 0 016.5 3H19v15H6.5A1.5 1.5 0 005 19.5z"/><path d="M19 18v3H6.5A1.5 1.5 0 015 19.5"/><path d="M9 8h6"/>');
    $("btnBook").title = t("book"); fill($("bookClose"), t("close"));
    $("btnReset").innerHTML = icon('<path d="M5.5 13a6.5 6.5 0 102-5"/><path d="M4 4.5v4.5h4.5"/>');
    drawTitle();
    document.title = t("title"); document.documentElement.lang = lang === "zh" ? "zh-Hant" : "en";
  }

  function refresh() {
    { const p = (st.tideT % 360) / 360, k = x => Math.max(0, Math.min(1, x)); Music.setNight(k((p - 0.55) / 0.11) - k((p - 0.9) / 0.1)); }
    const r = S.rates(st), ph = S.phase(st), reef = st.hab === "reef", tideLeft = Math.ceil(ph.left);
    for (const h of S.openHabitats(st)) { buildPanel(); dialog(t("habTitle"), t("habBody", st.pearls), [{ label: t("habLater") }, { label: t("habGo"), primary: true, run: () => goTo(h) }], "spring"); }
    fill($("n"), S.fmt(st.n));
    fill($("rate"), "+" + S.fmt(r.total) + t("perSec"));
    const hm = $("chipHarmony"), fedAll = r.harmony >= 0.999;
    fill(hm, r.kinds < 2 ? "" : st.bloom >= 1 ? t("bloomOn") : fedAll ? t("blooming", Math.floor(st.bloom * 100)) : t("harmony", Math.round(r.harmony * 100)));
    hm.className = st.bloom >= 1 ? "bloom" : fedAll ? "good" : "warn"; hm.style.setProperty("--p", Math.floor(st.bloom * 100) + "%");
    for (const a of S.checkAchievements(st)) { unseen++; toast(t("toastAch", t("ach_" + a.kind, S.fmt(a.n))), true); beep(784, 0.15, 0.06); setTimeout(() => beep(1175, 0.3, 0.06), 110); burst(18, true); if (!$("book").hidden) renderBook(); }
    $("btnBook").classList.toggle("badge", unseen > 0 || S.UPGRADES.some(up => S.canUpgrade(st, up.id)));
    const td = $("chipTide"); fill(td, reef ? t(ph.peak ? "sunny" : "dusk", tideLeft, r.tideMult) : t(ph.peak ? "high" : "low", tideLeft)); td.className = ph.peak ? "high" : "";
    td.style.setProperty("--p", Math.round(ph.p * 100) + "%");
    const full = S.total(st) >= S.cap(st);
    const cp = $("chipCap"); fill(cp, t("cap", S.total(st), S.cap(st))); cp.className = full ? "warn" : "";
    fill($("chipPearls"), st.pearls ? t("pearls", st.pearls, st.pearls * 10, S.pearlMax(st)) : "");

    let hungriest = null;
    const kinds = S.speciesOf(st);
    for (let i = 0; i < kinds.length; i++) {
      const sp = kinds[i], cd = cards[sp.id], own = st.counts[sp.id];
      if (!S.unlocked(st, sp.id)) {
        cd.b.className = "card locked"; cd.barIn.style.width = "0%"; fill(cd.name, "???"); fill(cd.cost, ""); fill(cd.own, ""); fill(cd.info, t("locked", t(kinds[i - 1].id)));
        continue;
      }
      const { k, sum } = bulk(sp.id);
      cd.b.className = "card " + (k ? "can" : "cant") + (cd.b.classList.contains("pop") ? " pop" : "") + (cd.b.classList.contains("fresh") ? " fresh" : "");
      { const nx = S.nextMilestone(own), pv = [0].concat(S.MILESTONES).filter(m => m <= own).pop(); cd.barIn.style.width = (nx ? Math.round((own - pv) / (nx - pv) * 100) : 100) + "%"; }
      fill(cd.name, t(sp.id)); fill(cd.own, own ? String(own) : "");
      fill(cd.cost, (k > 1 ? "×" + k + " " : "") + S.fmt(sum));
      cd.cost.style.setProperty("--p", (k ? 100 : Math.floor(Math.min(1, st.n / sum) * 100)) + "%");
      const bits = [t("each", S.fmt(sp.prod * S.milestoneMult(own)))];
      const nm = S.nextMilestone(own); if (nm) bits.push(t("nextAt", nm));
      const fed = r.per[sp.id].fed;
      cd.info.textContent = bits.join(" · ");
      const want = S.demandOn(st, sp.id);
      if (want > 0) { const e = document.createElement("span"); if (want > S.food(st, sp.id)) e.className = "hungry"; e.textContent = " · " + t("feeds", want, S.food(st, sp.id)); cd.info.appendChild(e); }
      if (sp.eats && own && fed < 0.999) {
        const h = document.createElement("span"); h.className = "hungry"; h.textContent = " · " + t("fed", Math.round(fed * 100));
        cd.info.appendChild(h);
        if (!hungriest || fed < hungriest.fed) hungriest = { sp, fed };
      }
    }
    const ex = $("btnExpand");
    fill(ex, st.level >= S.MAX_LEVEL ? t("expandMax") : t("expand", S.fmt(S.expandCost(st.level))));
    ex.className = "wide" + (S.canExpand(st) ? " can" : "");
    const gain = S.pearlsOnReset(st), sp = $("btnSpring");
    const shellFull = gain >= S.pearlCap(st);
    sp.hidden = gain < 1; if (gain >= 1) fill(sp, t(shellFull ? "springFull" : "spring", gain));

    let hint;
    if (S.total(st) === 0) hint = t("hintFirst");
    else if (vis && !vis.caught) hint = t("hintGuest");
    else if (hungriest) hint = t("hintHungry", t(hungriest.sp.id), Math.round(hungriest.fed * 100), t(hungriest.sp.eats));
    else if (full && st.level < S.MAX_LEVEL) hint = t("hintFull");
    else if (drifts.length) hint = t("hintHigh");
    else if (shellFull) hint = t("hintFull2");
    else if (gain >= 3 && st.pearls === 0) hint = t("hintSpring");
    else if (S.total(st) > 3 && Math.floor(st.tideT / 20) % 2) hint = t("hintDrag");
    else hint = t("hintTap");
    fill($("hint"), hint);
  }

  // ---------- title screen ----------
  function drawTitle() {
    const lines = TEXT[lang].logo, big = lines.length === 1;
    const text = (y, size, str, extra) => `<text x="300" y="${y}" font-size="${size}" ${extra}>${str}</text>`;
    const rows = big ? [[200, 168, lines[0]]] : [[112, 92, lines[0]], [232, 128, lines[1]]];
    const layer = extra => rows.map(r => text(r[0], r[1], r[2], extra)).join("");
    $("logo").innerHTML = `<svg viewBox="0 0 600 280" role="img" aria-label="${t("title")}"><defs><linearGradient id="lg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff"/><stop offset="0.55" stop-color="#fff3a8"/><stop offset="1" stop-color="#ffc24f"/></linearGradient></defs>
      <g text-anchor="middle" font-weight="900" stroke-linejoin="round" style="font-family:inherit">
      <g transform="translate(0,12)">${layer('fill="#06324a" stroke="#06324a" stroke-width="26"')}</g>
      ${layer('fill="#0e5f80" stroke="#0e5f80" stroke-width="26"')}${layer('fill="url(#lg)" stroke="#ffffff" stroke-width="5" paint-order="stroke"')}</g></svg>`;
    fill($("btnPlay"), t("play")); fill($("tagline"), t("tagline"));
    const mc = $("mascots"), c = mc.getContext("2d"); c.clearRect(0, 0, mc.width, mc.height);
    A.put(c, "starfish", 76, 176, 4.2, 1, 0.5, A.ICON, 1, false); A.put(c, "octopus", 236, 92, 4.6, 1, 0.5, A.ICON, 1, false); A.put(c, "crab", 384, 180, 4.2, 1, 0.5, A.ICON, 1, false);
  }
  let started = false;
  function start() {
    if (started) return;
    started = true; document.body.classList.remove("intro"); beep(660, 0.15, 0.06);
    try { Music.setMusic(!muted && !musicOff); } catch (e) { /* no audio is fine */ }
    Platform.gameplayStart();
    if (awayPending >= 60) welcomeBack(awayPending);
    whenFree(() => { // the day's shells, once nothing else is being said
      const now = new Date(), gift = S.claimDaily(st, Math.floor((now.getTime() - now.getTimezoneOffset() * 60000) / 864e5));
      if (gift) { dialog(t("dailyTitle"), t("dailyBody", gift.streak, gift.shells), [{ label: t("ok"), primary: true }], "spring"); save(); }
    });
  }
  function whenFree(fn) { if ($("modal").hidden) fn(); else setTimeout(() => whenFree(fn), 300); }
  $("btnPlay").onclick = start;

  // ---------- dialogs ----------
  const DIALOG_ART = {
    spring(c) { // the shell, open, in a wash of light
      const g = c.createRadialGradient(120, 70, 5, 120, 70, 110); g.addColorStop(0, "rgba(255,243,168,0.9)"); g.addColorStop(1, "rgba(255,243,168,0)"); c.fillStyle = g; c.fillRect(0, 0, 240, 120);
      A.put(c, "oyster", 120, 104, 4.2, 1, 0.6, 0.2, 1, false);
      for (const p of [[40, 40, 5], [200, 34, 6], [64, 84, 3.5], [186, 82, 4]]) A.blob(c, p[0], p[1], p[2], p[2], "rgba(255,255,255,0.9)");
    },
    back(c) { // a moon, and a snail that slept through it
      A.blob(c, 186, 34, 18, 18, "#fff7d6"); A.blob(c, 194, 28, 15, 15, "#1f6a86");
      for (const p of [[40, 26], [84, 16], [130, 38], [220, 70], [24, 66]]) A.blob(c, p[0], p[1], 1.8, 1.8, "#fff");
      A.put(c, "snail", 104, 108, 3.6, 1, 0.05, 0.983, 0.5, true);
      c.fillStyle = "#fff"; c.font = "800 20px sans-serif"; c.fillText("z", 150, 62); c.font = "800 14px sans-serif"; c.fillText("z", 166, 46);
    },
  };
  function dialog(title, body, buttons, art) {
    fill($("modalTitle"), title); fill($("modalBody"), body); $("modalText").hidden = true;
    const pic = $("modalArt"), pc = pic.getContext("2d"); pc.clearRect(0, 0, 240, 120); pic.hidden = !art; if (art) DIALOG_ART[art](pc);
    const row = $("modalBtns"); row.textContent = "";
    for (const bt of buttons) {
      const b = document.createElement("button"); b.type = "button"; b.textContent = bt.label; if (bt.primary) b.className = "primary";
      b.onclick = () => { $("modal").hidden = true; Platform.gameplayStart(); if (bt.run) bt.run(); };
      row.appendChild(b);
    }
    $("modal").hidden = false; Platform.gameplayStop();
  }
  function welcomeBack(seconds) {
    const gained = S.offline(st, seconds);
    if (gained <= 0) { S.tick(st, Math.max(0, Math.min(seconds, 60))); return; }
    const mins = Math.floor(Math.min(seconds, S.OFFLINE_CAP * (1 + S.upLevel(st, "offline"))) / 60), span = mins >= 60 ? Math.floor(mins / 60) + t("h") + " " + (mins % 60) + t("m") : mins + t("m");
    dialog(t("backTitle"), t("backBody", span, S.fmt(gained)), [{ label: t("ok"), primary: true }], "back");
  }

  // ---------- the book: what you have met, what you have done, what pearls buy ----------
  let bookTab = "dex", unseen = 0;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  function renderBook() {
    const tabs = $("bookTabs"), body = $("bookBody"); tabs.textContent = ""; body.textContent = "";
    const met = S.SPECIES.filter(sp => (st.best[sp.id] || 0) > 0).length + Object.keys(st.visits).length;
    for (const [id, label, count] of [["dex", t("tabDex"), met + "/" + (S.SPECIES.length + S.VISITORS.length)], ["ach", t("tabAch"), S.achCount(st) + "/" + S.ACHIEVEMENTS.length], ["pearl", t("tabPearl"), S.pearlsFree(st)], ["decor", t("tabDecor"), st.decor.length + "/" + S.DECOR_MAX]]) {
      const b = el("button", id === bookTab ? "on" : "", label); b.type = "button"; b.appendChild(el("small", "", String(count))); b.onclick = () => { bookTab = id; renderBook(); body.scrollTop = 0; beep(600, 0.06, 0.04); }; tabs.appendChild(b);
    }
    if (bookTab === "dex") for (const sp of S.SPECIES) {
      if (sp.hab !== "tide" && !sp.eats) body.appendChild(el("p", "note guests", t("h_" + sp.hab) + (S.habOpen(st, sp.hab) ? "" : " — " + t("habLocked", S.HABITATS.find(h => h.id === sp.hab).pearls))));
      const known = (st.best[sp.id] || 0) > 0, row = el("div", "row dex" + (known ? "" : " unknown"));
      const pic = el("canvas"); pic.width = pic.height = 88; icon88(pic.getContext("2d"), sp.id);
      const text = el("div", "text"); text.append(el("b", "", known ? t(sp.id) : "???"), el("span", "", known ? t("f_" + sp.id) : t("dexUnknown")));
      if (known) text.appendChild(el("small", "", t("dexBest", st.best[sp.id])));
      row.append(pic, text); body.appendChild(row);
    }
    if (bookTab === "dex") {
      body.appendChild(el("p", "note guests", t("guestHead")));
      for (const v of S.VISITORS) {
        const n = st.visits[v.id] || 0, row = el("div", "row dex" + (n ? "" : " unknown"));
        const pic = el("canvas"); pic.width = pic.height = 88; icon88(pic.getContext("2d"), v.id);
        const text = el("div", "text"); text.append(el("b", "", n ? t(v.id) : "???"), el("span", "", n ? t("f_" + v.id) : t("dexUnknown")));
        if (n) text.append(el("span", "gift", t("g_" + v.id)), el("small", "", t("guestMet", n)));
        row.append(pic, text); body.appendChild(row);
      }
    }
    if (bookTab === "decor") {
      body.appendChild(el("p", "note", t("decorHead") + " " + t("decorFull", S.DECOR_MAX)));
      body.appendChild(el("p", "note guests shells", t("shells", st.shells)));
      for (const d of S.DECOR) {
        const own = S.decorOwned(st, d.id), row = el("div", "row dex decor");
        const pic = el("canvas"); pic.width = pic.height = 88; icon88(pic.getContext("2d"), "d_" + d.id);
        const text = el("div", "text"); text.append(el("b", "", t("d_" + d.id)));
        if (own) { text.appendChild(el("small", "", t("decorOwn", own))); const back = el("button", "away", t("putAway")); back.type = "button"; back.onclick = () => { S.undecorate(st, d.id); beep(330, 0.1, 0.05); renderBook(); save(); }; text.appendChild(back); }
        const b = el("button", "buy shell" + (S.canDecorate(st, d.id) ? " can" : ""), String(S.decorPrice(st, d.id))); b.type = "button";
        b.onclick = () => {
          const i = S.decorate(st, d.id); if (i < 0) { beep(160, 0.08, 0.04); return; }
          st.decor[i].x = 0.3 + Math.random() * 0.4; st.decor[i].y = 0.3 + Math.random() * 0.5; moved["d" + i] = { dx: 0, dy: 0, lx: 0, ly: -H * 0.4, swim: false }; // it sinks into place
          $("book").hidden = true; toast(t("toastDecor", t("d_" + d.id)), true); beep(660, 0.12, 0.06); setTimeout(() => beep(990, 0.2, 0.06), 100); refresh(); save();
        };
        row.append(pic, text, b); body.appendChild(row);
      }
    }
    if (bookTab === "ach") {
      body.appendChild(el("p", "note", t("achHead", Math.round(S.achCount(st) * S.ACH_BONUS * 100))));
      const list = S.ACHIEVEMENTS.slice().sort((a, b) => (st.ach[a.id] ? 1 : 0) - (st.ach[b.id] ? 1 : 0)); // what is still to do comes first
      for (const a of list) {
        const done = !!st.ach[a.id], v = Math.min(a.n, S.achValue(st, a.kind)), row = el("div", "row ach" + (done ? " done" : ""));
        const text = el("div", "text"); text.append(el("b", "", t("ach_" + a.kind, S.fmt(a.n))));
        const bar = el("span", "meter"); const fillEl = el("i"); fillEl.style.width = (done ? 100 : Math.floor(v / a.n * 100)) + "%"; bar.appendChild(fillEl); text.appendChild(bar);
        row.append(el("span", "tick", done ? "✓" : ""), text, el("small", "", done ? "+2%" : S.fmt(v) + "/" + S.fmt(a.n))); body.appendChild(row);
      }
    }
    if (bookTab === "pearl") {
      body.appendChild(el("p", "note", st.pearls ? t("pearlHead", S.pearlsFree(st), st.pearls, S.pearlMax(st)) : t("pearlNone")));
      for (const up of S.UPGRADES) {
        const lv = S.upLevel(st, up.id), maxed = lv >= up.max, row = el("div", "row up");
        const text = el("div", "text"); text.append(el("b", "", t("up_" + up.id)), el("span", "", t("upd_" + up.id)));
        const pips = el("span", "pips"); for (let i = 0; i < up.max; i++) pips.appendChild(el("i", i < lv ? "on" : "")); text.appendChild(pips);
        const b = el("button", "buy" + (S.canUpgrade(st, up.id) ? " can" : "") + (maxed ? " maxed" : ""), maxed ? t("maxed") : String(S.upCost(up.id, lv))); b.type = "button";
        b.onclick = () => {
          if (!S.upgrade(st, up.id)) { beep(160, 0.08, 0.04); return; }
          beep(880, 0.15, 0.06); setTimeout(() => beep(1320, 0.25, 0.05), 90); toast(t("toastUp", t("up_" + up.id), S.upLevel(st, up.id)), true); renderBook(); refresh(); save();
        };
        row.append(text, b); body.appendChild(row);
      }
    }
  }
  $("btnBook").onclick = () => { $("book").hidden = false; unseen = 0; renderBook(); beep(600, 0.08, 0.05); };
  $("bookClose").onclick = () => { $("book").hidden = true; beep(440, 0.08, 0.04); };
  $("book").onclick = e => { if (e.target === $("book")) $("book").hidden = true; };

  function goTo(hab) {
    if (hab === st.hab || !S.habOpen(st, hab)) return;
    movedAway[st.hab] = lean(moved); for (const k in moved) delete moved[k];
    const gained = S.switchTo(st, hab, Date.now());
    Object.assign(moved, movedAway[hab]); delete movedAway[hab];
    for (const sp of S.SPECIES) seen[sp.id] = st.counts[sp.id]; // nobody pops in: they were here all along
    drifts.length = 0; vis = null; held = null; reveal = null; wasBloom = st.bloom >= 1; wasHigh = S.isHighTide(st); washT = 0;
    beep(330, 0.4, 0.06); beep(495, 0.6, 0.05);
    buildPanel(); resize(); refresh(); save();
    if (gained > 0) dialog(t("awayTitle"), t("awayBody", S.fmt(gained)), [{ label: t("ok"), primary: true }], "back");
  }

  $("btnExpand").onclick = () => { if (S.expand(st)) { beep(440, 0.2, 0.06); toast(t("toastExpand"), false); burst(24, false); shake(); refresh(); save(); } else beep(160, 0.08, 0.04); };
  $("btnSpring").onclick = () => dialog(t("springTitle"), t("springBody", S.pearlsOnReset(st), S.pearlCap(st)), [
    { label: t("cancel") },
    { label: t("go"), primary: true, run() { S.springTide(st); drifts.length = 0; for (const k in moved) delete moved[k]; washT = 0; beep(330, 0.5, 0.07); beep(660, 0.7, 0.05); Platform.happyTime(); refresh(); save(); } },
  ], "spring");
  const pack = () => { save(); return btoa(unescape(encodeURIComponent(localStorage.getItem(SAVE_KEY) || "{}"))); };
  function showText(hint, value) { const box = $("modalText"); box.hidden = false; box.value = value; box.placeholder = hint; box.focus(); box.select(); }
  $("btnReset").onclick = () => dialog(t("setTitle"), t("setBody"), [
    { label: t("copySave"), primary: true, run() {
      const text = pack(), done = () => toast(t("copied"), true);
      const byHand = () => { dialog(t("setTitle"), t("copyHint"), [{ label: t("ok"), primary: true }]); showText("", text); };
      try { navigator.clipboard.writeText(text).then(done, byHand); } catch (e) { byHand(); }
    } },
    { label: t("loadSave"), run() {
      dialog(t("setTitle"), t("pasteHint"), [{ label: t("cancel") }, { label: t("doLoad"), primary: true, run() {
        try {
          const raw = JSON.parse(decodeURIComponent(escape(atob($("modalText").value.trim()))));
          if (!raw || !raw.st || typeof raw.st.n !== "number") throw 0;
          localStorage.setItem(SAVE_KEY, JSON.stringify(raw)); window.removeEventListener("pagehide", save); stopSaving = true; location.reload();
        } catch (e) { toast(t("badSave"), false); beep(160, 0.1, 0.05); }
      } }]); showText(t("pasteHint"), "");
    } },
    { label: t("reset"), run: () => dialog(t("resetTitle"), t("resetBody"), [
    { label: t("cancel"), primary: true },
    { label: t("reset"), run() { st = S.newState(Date.now()); drifts.length = 0; for (const k in moved) delete moved[k]; for (const k in movedAway) delete movedAway[k]; buildPanel(); refresh(); save(); } },
  ]) },
    { label: t("cancel") },
  ]);
  $("btnFold").onclick = () => { document.body.classList.toggle("folded"); buildPanel(); };
  $("btnLang").onclick = () => { lang = lang === "zh" ? "en" : "zh"; buildPanel(); refresh(); save(); };
  $("btnMute").onclick = () => { // everything, then effects only, then silence
    if (muted) { muted = false; musicOff = false; } else if (!musicOff) musicOff = true; else muted = true;
    try { Music.setMusic(!muted && !musicOff); } catch (e) { /* no audio is fine */ }
    buildPanel(); save(); beep(660, 0.1, 0.05);
  };

  // ---------- loop ----------
  let prev = performance.now(), uiAt = 0, saveAt = 0, hiddenAt = 0;
  function frame(now) {
    const dt = Math.min((now - prev) / 1000, 0.5); prev = now;
    const tm = now / 1000;
    if ($("modal").hidden) {
      S.tick(st, dt);
      if (S.isHighTide(st)) {
        driftTimer -= dt;
        if (driftTimer <= 0 && drifts.length < 3) { drifts.push({ x: 0.1 + Math.random() * 0.8, p: 0, px: -99, py: -99 }); driftTimer = (3.5 + Math.random() * 3) * (st.hab === "reef" ? 4 : 1); }
      }
    }
    for (const k in moved) { // whatever was let go sinks, or swims, the rest of the way
      const m = moved[k]; if (!m.lx && !m.ly) continue;
      m.lx *= Math.exp(-dt * 4); if (Math.abs(m.lx) < 0.4) m.lx = 0;
      if (m.swim || m.ly > 0) { m.ly *= Math.exp(-dt * 3); if (Math.abs(m.ly) < 0.4) m.ly = 0; }
      else {
        m.ly = Math.min(0, m.ly + 75 * scene.u * dt);
        if (m.ly === 0) { const th = things.find(q => q.key === k); if (th) { for (let i = 0; i < 7; i++) sparks.push({ x: th.x, y: th.y, vx: (Math.random() - 0.5) * 80, vy: -10 - Math.random() * 30, a: 0, q: 2 + Math.random() * 2, gold: false }); beep(196, 0.08, 0.04); } }
      }
    }
    if (started && $("modal").hidden) {
      if (!vis) { visTimer -= dt; if (visTimer <= 0 && S.total(st) >= 5) callVisitor(); }
      else { vis.a += dt / vis.span; if (vis.caught) vis.out += dt * 1.5; if (vis.a >= 1 || vis.out >= 1) { vis = null; visTimer = (50 + Math.random() * 50) * (1 - 0.2 * S.upLevel(st, "guests")); } }
    }
    for (const d of drifts) d.p += dt / 8;
    if (S.upLevel(st, "auto")) { const ripe = drifts.find(d => d.p > 0.55 && d.px > 0); if (ripe) collectDrift(ripe); }
    if (st.bloom >= 1 && !wasBloom && started) { toast(t("toastBloom"), true); burst(50, true); beep(523, 0.25, 0.06); setTimeout(() => beep(659, 0.25, 0.06), 130); setTimeout(() => beep(784, 0.45, 0.06), 260); Platform.happyTime(); }
    wasBloom = st.bloom >= 1;
    for (let i = drifts.length - 1; i >= 0; i--) if (drifts[i].p >= 1) drifts.splice(i, 1);
    for (const f of floats) f.a += dt * 1.2;
    for (const p of ripples) p.a += dt * 2;
    for (const h of hearts) h.a += dt * 0.7;
    while (hearts.length && hearts[0].a >= 1) hearts.shift();
    for (const p of sparks) { p.a += dt * 1.6; if (p.a < 0) continue; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.fall ? 420 : -40) * dt; }
    for (let i = sparks.length - 1; i >= 0; i--) if (sparks[i].a >= 1) sparks.splice(i, 1);
    if (washT >= 0) { washT += dt; if (washT > 1.3) washT = -1; }
    while (floats.length && floats[0].a >= 1) floats.shift();
    while (ripples.length && ripples[0].a >= 1) ripples.shift();
    const high = S.isHighTide(st);
    if (high && !wasHigh && started) { // the tide comes in with a splash against the walls
      toast(t(st.hab === "reef" ? "toastSun" : "toastHigh"), true); beep(392, 0.3, 0.05); setTimeout(() => beep(523, 0.4, 0.05), 150);
      for (let i = 0; i < 46; i++) { const left = i % 2 === 0, x = left ? W * 0.04 : W * 0.96, ang = left ? -Math.PI * (0.1 + Math.random() * 0.4) : -Math.PI * (0.5 + Math.random() * 0.4), v = 80 + Math.random() * 200; sparks.push({ x, y: surfaceY(), vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, a: -Math.random() * 0.4, q: 2 + Math.random() * 3.5, gold: false, fall: true }); }
    }
    wasHigh = high;
    tideLevel += ((st.hab === "reef" ? 0.5 : high ? 1 : 0) - tideLevel) * Math.min(1, dt * 0.8);

    drawPool(tm, S.rates(st));
    if (now - uiAt > 200) { uiAt = now; refresh(); }
    if (now - saveAt > 10000) { saveAt = now; save(); }
    requestAnimationFrame(frame);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { hiddenAt = Date.now(); save(); Music.pause(); return; }
    Music.resume();
    if (hiddenAt) { prev = performance.now(); welcomeBack((Date.now() - hiddenAt) / 1000); hiddenAt = 0; }
  });
  window.addEventListener("pagehide", save);
  window.addEventListener("resize", resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe(cv);

  load(); buildPanel(); resize(); refresh();
  requestAnimationFrame(frame);

  window.__tidepool = { get st() { return st; }, save, start, things: () => things.slice(), callVisitor, get vis() { return vis; } }; // for automated checks
})();
