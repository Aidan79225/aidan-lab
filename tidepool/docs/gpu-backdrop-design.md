# Little Tide Pool 0.4.x：「舞台」背景設計方案（最終版）

## 摘要

1. 桌面背景改用一張**固定不變的「舞台」Svg**。它只在池子「看起來不同」時才重畫，畫的是完整的平靜池塘：每隻生物停在同一時刻的位置，沒有殘影。shader 沒跑時，這張圖本身就是完成品。
2. 底部中央加一座**「洞穴」(Den)**，是真正的前景岩石。sprite 圖集和資料點都藏在裡面，大部分時候被輸入框蓋住。shader 跑起來後會把洞穴畫成乾淨的岩石，生物也會游到它後面。
3. shader 的做法是「抹掉舊位置，畫到新位置」：
   - 每隻會動的東西，先在它定格的位置抹掉（半透明或加光的東西可以精確還原，不透明的 sprite 用補圖），再依時間畫到它現在的位置。
   - 小幅擺動（根部生物、角落水草）不搬動，直接扭曲畫面。
   - 第 0 幀等於 Svg 本身，所以接手時看不出縫。
4. 光線（黃昏、夜晚）用 `values` 平滑漸變，不會觸發重啟。重畫有防抖，並盡量併到漲退潮那一刻；每次重畫的約 1 秒停頓，看起來只是「定格一下」，不會跳位。
5. 第一步是 0.3.8 的五個「淘汰實驗」，用現有的 eel sprite 測成本、資料點精度、重啟間隔和補圖品質。任何一項失敗，就在動大工程之前停下。

---

## 最終設計

### 我依據的 API（types 檔 `claude-code.d.ts`，已逐行核對）

- **L15960–15971**：Backdrop 的 Svg 只能是純向量。**不准** `data:` URL、base64、`<image>`；`href` 只能指本地 `#fragment`。所以資料只能用向量方塊畫，`<use href="#key">` 可以用。
- **L19016**：Svg 最多 131072 字元。
- **L18312–18318**：`values` 最多 8 個，10 bit，會漸變。值改太多次時，app 會「clears the shader's buffers」，所以只能送狀態，不能送串流。
- **L25373–25393**：`buffer` 的 `size` ≤ 2048，可設 `float:32`、`filter:'nearest'`，可以讀自己。`once` 不准讀 time、values，也不准讀「a buffer that moves」。
- **L25395**：`picture` 只能有一個，輸出是 premultiplied。
- **L25398–25426**：`shapes` 支援 `instances`，`cover` ≤ 8 且照申報量計費，可用 `into: Buffer | scene`（scene 就是 picture 本身）。`hide:true` 時，`a`/`b` 不計入成本。
- **L25429**：pass 最多 24 個，`fps` 只能 30 或 60。
- **L25105–25117**：迴圈最多 64 圈；以執行期索引讀的 list 最多 16 項；常數總共約 16384 bit。所以資料必須放在 Svg 裡，不能放 `table`。
- **L25233–25253**：內建量有 `time`、`dt`、`frame`、`first`、`fresh`、`still`、`size`、`composer`；`fwidth` 在 L25218。

### 1. 固定 Svg 的內容、何時重畫、單獨顯示時的樣子

**做法**：在 `pool_picture.js` 新增 `stagePicture(session, {tmPose})`，等於 `paintPicture` 開啟 `isCalm`、`isStill` 且不畫 `TRAIL`。

**本體**：

- 時刻 `tmPose` 的完整平靜池塘：每隻生物、雲、船、海鷗、光柱、焦散、微粒、氣泡、星星都在。
- **環境層保留**，這點採 incremental 的做法，沒有採 atlas 的「只交給 shader」。好處是單獨顯示時和今天的靜止畫面一樣豐富，1 秒停頓時也不會有東西閃掉。

**洞穴 Den**（x 140–660，y 390–500，單位為 800×500 viewBox）：

- 可見範圍：視窗寬高比 ≥ 1.04 時整座都看得到。寬高比 a < 1.6 時，可見範圍是 x 400±250a；超寬到 2.4 時，可見範圍是 y ≥ 167。
- 外形是一條深色岩石懸壁，屬於真正的前景景物。

**圖集**（x 140–400，在 `beforeLight` 畫，所以和生物吃同樣的光）：

- 上層是深色岩棚 `#2a2f3a`，y 390–445；下層是淺色沙條 `#e9dcb6`，y 445–500。
- 每個要搬動的繪圖 key 在兩層的同一相對位置各蓋一次，用 `context.use(key)`，每格大約 80 字元。
- 每層留一塊 3×3 的空白角，當作打光參考（沿用 trial 的算法）。
- 用 shelf 排版：每層 2 排、每排高 26。依目前規劃，最多約 22 種（12 物種、3 種 resident 形態、nod 氣泡、雲、船、海鷗 3 幀、左右水草葉片）。

**資料點**（x 404–660，在打光之後畫，所以顏色準確，沿用 `paintDots` 的位置）：

- 每點 4×4 單位，間距 5，共 51 欄 × 22 列 = 1122 格。
- 寫法是 `<path fill="#rrggbb" d="Mx yh4v4h-4z"/>`，每點約 42 字元；實際用約 750 點，約 32k 字元。
- 首尾各放一個 `KNOWN` 檢查點，視窗太窄讀不到時就能察覺。

**單獨顯示時**：看到的是完整池塘，加上一座岩洞，洞裡棚上「歇著」小生物，洞口有一排彩色碎點，平常被輸入框蓋住。這是唯一的「雜訊」，見 §8 風險 6。

**shader 跑起來時**：洞穴當前景，用解析式重畫成乾淨岩石（平色加輪廓，照常打光），圖集和資料點都不會出現。trial 的「沙地遮角」不再需要，「遮角蓋到底部中央東西」的問題也一起消失。

**重畫鍵**：`stageKey = pictureKey(session, true)`。

- 裡面已含 `SHOWN` 上限，所以買超過上限不會重畫。已核對 `pool_picture.js` L502 起。
- 另外加兩項：`ATLAS_VERSION`，以及「天空桶」（只有雨、彩虹出現或消失這類非線性的變化）。
- 光線**不在**鍵裡。

**防抖**（取自 atlas）：

- 鍵必須穩定 1.5 秒，而且兩次重畫至少隔 5 秒。
- 換棲地時立刻重畫。
- 15 秒內有漲退潮翻轉時，其他變化等到那一刻一起重畫。
- `register.tsx` 每 100 ms 的 `$.clock.every` 只比對鍵。來源字串相同時 app 什麼都不送，所以 CPU 也省下今天每秒 10 張、每張 10 萬字元的重畫。

**字數預算**：本體上限 = 131072 − 資料約 32k − 圖集約 4k − 洞穴約 2k，約 90k，今天是 100k。`DETAILS` 密度梯會多加兩個條件：`movers ≤ 120`、`leaners ≤ 96`。極端密度時可能比今天少畫幾隻，見「放棄或延後」。

### 2. 資料編碼（每點 24 bit RGB；E3 失敗時退回每通道 6 bit）

- **Header**（4 點）：
  - `KNOWN (37,200,113)`；
  - 版本與計數：`movers 7`、`leaners 7`、`hab 1`、`dusk0 5`、`night0 4`；
  - `tmPose mod 2π·k` 等相位基準；
  - 校驗和：所有資料點 byte 總和 mod 2²⁴。
- **種類表**：每種 2 點，最多 32 種。內容是 `cellX 9 | cellY 7 | cellW 7 | cellH 6 | trueScale 8 | additive 1 | flipFrames 2`。
- **前景輪廓**：27 點 = 80 byte。內容是前景（岩壁 `scene.fore`、角落水草、洞穴）頂端的 y，每 10 單位一個，量化到 1 單位。由 `svg_context.js` 新增的 `extent()` 從前景層路徑點算出。
- **Mover 記錄**：4 點 = 96 bit，最多 120 筆。

| 點  | 欄位                                                                                                                    |
| --- | ----------------------------------------------------------------------------------------------------------------------- |
| d0  | `kind 6 \| xMode 2 (none/swing/sweep) \| yMode 2 \| turns 1 \| facing 1 \| hop 1 \| stretch 3 \| scale 8 (log2 −3..+3)` |
| d1  | `x0 12 (−400..1200, 0.39u) \| y0 12 (−100..600, 0.17u)`                                                                 |
| d2  | `xRange 11 (swing 0..1023；sweep span) \| xRate 13 (0..2 rad/s 或 1/period)`                                            |
| d3  | `xPhase 12 \| yRange 6 (0..64u) \| yRate 6 (查表)`                                                                      |

y 擺動的相位放在種類共用的預設，或放在 d3 的低位。如果 parity 測試顯示 y 相位精度不夠，就把 mover 擴成 5 點，上限降到 100 筆。

- **Leaner 記錄**：2 點 = 48 bit，最多 96 筆。內容是 `pivotX 12 | pivotY 12 | preset 4（振幅與速率查表）| phase 12 | reach 4 | spare 4`。
- **總量**：4 + 64 + 27 + 480 + 192 = 767 點，小於 1122。
- **退路**：E3 若顯示藍色或 P3 螢幕不準，改用每通道 6 bit（每點 18 bit）。mover 變 6 點、上限降到 90；圖集縮窄，讓出位置給資料點。
- **讀取方式**：`told: Buffer = buffer({size:[128,8], float:32, filter:'nearest'}, …)`，**會自我修復**。
  - 如果 `told.at(0,0).w ≠ 1`（第一幀、`fresh`、或 values 清空 buffer 之後），就從 `scene` 重新解碼；否則回傳自己。
  - 不用 `once`，因為「once 能否讀 scene」還沒驗證（E4）。
  - 平時每幀只做一次讀自己，接近零成本。
  - `KNOWN` 或校驗和失敗時，畫面只顯示舞台本身，也就是不動的完成品，絕不會出現雜訊。

### 3. 每種動作怎麼由時間重現

- **時鐘**：`t = time`，也就是 shader 自重啟起算的秒數。所有相位都存成 `tmPose` 時刻的值，所以第 0 幀精確等於 Svg。
- **浮點精度**：JS 用 float64 算好 `angle mod 2π` 再寫入，GPU 永遠看不到大的 epoch 秒數。

| 動作                        | 對象                                              | shader 公式                                                                                                            |
| --------------------------- | ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| swing x + y 擺動，會轉身    | goby、eel、seal、礁魚、octopus、resident、visitor | `x = x0 + R·(sin(φ+ωt) − sin φ)`，y 同理（等同 `swungAgo` 反向）                                                       |
| swing x，會轉身             | shrimp、mantis、snail、lobster、走動的 resident   | 同上，y 固定                                                                                                           |
| swing x，不轉身             | urchin、crab、otter                               | crab 另加 `y −= 1.5u·\|sin(8(T+t)+9a)\|·\|cos(φ+ωt)\|`，`said` 新增 `hop` 欄位                                         |
| 拉伸                        | octopus                                           | `long = 1 − 0.05·cos(φy+ωy t)`，縮放為 `(sx·long, s/long)`                                                             |
| otter 浮在水面              | otter                                             | `y = waveY(x, T+t) + 1.5u`，`waveYOf` 是三個 sin，常數由測試釘住                                                       |
| sweep 循環                  | 雲、船、海鷗、遠處魚群、上升氣泡、bloom 光點      | `x = from + span·fract(done + t/period)`。海鷗另有 soar 的 y 擺動，拍翅依 `sin(7τ+2k)` 從 3 幀中選一；船加 `sin(1.2τ)` |
| nod 氣泡                    | 飢餓物種提示                                      | y swing，速率 2.2，幅度 2                                                                                              |
| 根部傾斜                    | algae、coral、anemone、barnacle                   | **扭曲**：在 `reach` 框內以 4 單位羽化，取樣點為 `R(−Δθ)(p−pivot)+pivot`，`Δθ = A(sin(φ+ωt) − sin φ)`                  |
| 角落水草 10 片              | 已知顏色 `rgba(6,42,58,0.86)`                     | 精確反合成 `B = (C−αc)/(1−α)`，再畫出當下的 tilt                                                                       |
| 光柱 5 道、焦散             | 加光層                                            | `out = base − shaft(pose) + shaft(now)`，在半解析度 buffer 計算                                                        |
| 微粒、bloom、星星閃爍、月光 | 半透明或加光                                      | 定格位置精確抹除，再在現在位置畫回；常數由 `pool_painter.js` 新增的 `AMBIENT` export 提供，painter 自己也讀這組常數    |
| 浪線、浮沫亮點              | 水面帶                                            | 在 `surfaceY ± 8u` 內做垂直扭曲：`y' = y − (wave(x,t) − wave(x,tmPose))`                                               |

- **轉身與縮放**：shader 照抄 painter 自己的 `across` 規則：`k = clamp(5v,−1,1)`，|k| < 0.18 時取 ±0.18。目標是和定格畫面一致，不是和面板的 CSS `fl/fr` 關鍵影格一致。縮放為 `scale·sx·stretch` 與 `scale/stretch`。
- **取樣圖集**：`(p − pos)/(scale·(sx, 1/stretch))/m + cell`，其中 `m` 是圖集的縮小比例。放大時用 `smoothstep(0.5 ± fwidth)` 銳化 alpha（取自 atlas）。
- **漂移**：`xRate` 有 13 bit，10 分鐘內誤差 < 0.5u，而且只影響下一次交接。

### 4. 繪製、成本、深度與光線

**Pass 順序**（9 個，上限 24）：

1. `told`：解碼並自我修復。
2. `pose`：`buffer({size:[128,1], float:32})`，每幀每筆記錄算一次 `(x, y, sx, sy)`（取自 fallback）。兩個 shapes pass 都在 `place` 讀它，讀不到時退回在 `place` 內直接算（見 E5）。
3. `plate`：會自我修復的 buffer。
   - 平時回傳自己；`told` 剛重建時改為複製 `scene`。
4. `erase`：`shapes({count:4, draw:'strip', instances:120, cover:1, into: plate})`，**只在重建那一幀**畫，其餘幀一律 `hide:true`，`a`/`b` 不計成本。
   - 對每筆記錄的定格框：半透明處（α < 0.85）精確解出背景；不透明處用框左右各 3 個取樣做線性內插（trial 的角落補法）。
   - 這取代了 incremental 原本「每像素迴圈 64 筆」的 `base`，因為那樣塞不下 120 筆，也超過 64 圈的上限。
5. `ambient`：半解析度，計算光柱、焦散的差值。
6. `picture`：
   - 依序取 `plate` 樣本，套水草與根部扭曲，加上 ambient 差值，處理浪線帶；
   - 解光（`dusk0`/`night0`）再依 `values` 重新打光；
   - 用解析式重畫乾淨的洞穴，最後畫信號點。
7. `shapes` 遠處魚群（數量少，畫在最後面）。
8. `shapes` movers：`instances:120`，依記錄順序畫，記錄由 painter 的 `put` 順序寫出，所以實例順序就是深度順序。
   - 每個像素乘上 `1 − cover(y)`，`cover` 取自前景輪廓，所以魚會游到岩壁、水草、洞穴**後面**。這修掉了 trial 的「畫在前景上」問題。
   - **靜物遮擋**（取自 fallback）：凡是和某隻 walker 擺動框重疊的海星、裝飾、牡蠣，都給一筆零動作記錄，依原順序重畫，從第一版起深度就正確。
9. `shapes` 粒子：`draw:'points'`，約 62 個。

**光線**：

- `pool_painter.js` 把 vignette、四段 dusk 漸層、0.56 的 night 罩層整理成 `LIGHT` export，painter 自己也讀它。這是純重構，web 版行為不變。
- 每像素的光是 `c' = c·m + o` 的仿射式。
- sprite 依岩棚和沙條的打光參考解出 alpha 與顏色，先解掉圖集位置的光，再依它在畫面上的位置重新打光，最後輸出 premultiplied 的 `vec4((S·m+o)·α, α)`。

**成本**（1512×945 點，×2 像素，約 5.7 Mpx）：

| 部分        | 估計                                                      |
| ----------- | --------------------------------------------------------- |
| picture     | 約 4 次取樣、約 150 ALU                                   |
| movers      | 120 × 約 1,200u² × 3 次取樣，約 0.4 個視窗                |
| leaner 扭曲 | 只在 `reach` 框內 1 次取樣                                |
| 合計        | 每幀約 1,000 萬次取樣，30 fps 時是整合式 GPU 的幾個百分點 |

沒有任何迴圈接近 64 圈：光柱 5、水草 10、補圖 6。預設 `fps:30`，E2 通過再開 60。

### 5. 約 1 秒的停頓

**頻率**：

- 潮池：`TIDE_PERIOD = 90`、`TIDE_HIGH_FROM = 60`（`sim.js` L68–69），每 90 秒翻轉 2 次。漲退潮今天本來就會瞬間跳一下，購買、雨、彩虹等變化都併到這兩次。
- 礁區：沒有潮汐，大約每分鐘 1 次以內，閒置的白天則完全沒有。
- 連續購買：最多每 5 秒 1 次。超過 `SHOWN` 上限就是 0 次。

**緩和方式**：`game.ts` 保存 `motionClock {T0, emittedAt}`。

- 重畫時：`tmPose₂ = tmPose₁ + (w − emittedAt) − ĝ`，`ĝ = 1.0 秒`。
- 這樣單獨顯示的 Svg 正好是舊 shader 最後一幀的凍結畫面，新 shader 從這裡接著動。殘差是 `|g − ĝ|·速度`，約 10u 以內。
- 環境層也在 Svg 裡，停頓期間沒有東西會閃掉。
- 這個時鐘只給背景用，domain 的計時仍用牆鐘時間。

### 6. `values`（用 5 個，留 3 個空位）

| 名稱    | 範圍     | 用途                                                                                           |
| ------- | -------- | ---------------------------------------------------------------------------------------------- |
| `dusk`  | 0..1     | 以 1/32 為一階送出（40 秒的轉換約每 1.2 秒一階），由引擎平滑；picture pass 從 `dusk0` 重新打光 |
| `night` | 0..1     | 同上；星星、月亮依 night 精確地加減                                                            |
| `hold`  | 0..1     | 凍結 t（trial 的 still 模式；也配合 `still`）                                                  |
| `debug` | 0..3     | 0 關閉；1 顯示記錄框；2 只顯示 plate；3 顯示幀時間條                                           |
| `nudge` | −2..2 秒 | 若某台機器的 ĝ 不準，可手動校正                                                                |

每次最多同時改 2 個值，所以很少觸發清空 buffer；真的清了也會自我修復。tide 和 bloom 保留在鍵裡，原因見「放棄或延後」。

### 7.（見下方「分階段」）

### 8.（見下方「風險」）

---

## 分階段

**0.3.8：淘汰實驗（只在 `/tidepool trial` 裡，預設仍是 10 fps，約 1–2 天）**

- **E1 間隔**：在 `first` 那一幀閃信號點，用 60 fps 錄影量 20 次重啟的 g 與它的分散。
- **E2 成本**：把現有 eel 做成 120 個 instance 走 swing 路徑，加上 erase、plate 重建、重新打光。整合式 GPU 筆電打字 10 分鐘，信號點要一直是綠的；用 `claude plugin validate` 記下 `frameMs` 和 `startMs`。
- **E3 資料點**：1122 個計數圖樣的點，24 bit 和 6-bit/通道各一套，在 P3 螢幕上也要全綠。
- **E4**：`once` 能不能讀 `scene`。
- **E5**：shapes 是否遵守 instance 順序、`into: scene` 是否畫在 picture 之後、`place` 能不能讀 `pose`。
- **E6（取自 atlas）**：用滿員潮池和滿員礁區手做定格框，打開 `debug=2` 只看 plate，並放大一隻來自 40 單位格的 orca，在 1920×1080 和 Retina 上截圖。
- **測試**：pane 測試新增各步驟。
- **主人看得到的**：trial 裡一群 eel 以 30 fps 游動。

**0.4.0：舞台和全部生物（trial 步驟 `stage`，約 1 週）**

- **新檔**：`src/adapter/claude/stage.js`（版面、`encodeStage`、`decodeStage`、JS 鏡像 `motionAt(record, t)`、`packAtlas`）和 `stage_shader.ts`。
- **修改**：`pool_picture.js` 加 `stagePicture`；`game.ts` 加 `stageKey`、防抖、`motionClock`；`svg_context.js` 加 `extent()`；presenter 只新增 `LIGHT`、`AMBIENT` export 和 `said.hop`、`said.stretch` 欄位。
- **測試**（`claude plugin test`，不需 GPU）：
  - 每個欄位在範圍兩端的 round-trip。
  - **相位 parity**：滿員潮池和滿員礁區，在 t ∈ {0, 0.5, 60, 600} 秒時，`motionAt(decode(encode(r)), t)` 和 painter 在 `tmPose+t` 的位置差 ≤ 0.5u，轉身方向一致。
  - 容量：最高密度時 `movers ≤ 120`、`leaners ≤ 96`、來源 ≤ 131072。
  - 資料點和圖集格都在洞穴內，彼此不重疊。
  - shader 常數用 regex 比對 `stage.js`、`LIGHT`、`AMBIENT`、`waveYOf`。
  - pane 測試：狀態不變時 10 個時鐘 tick 來源都相同；購買後要過 1.5 秒防抖才換；mobile 仍拿到單純的 Svg。
- **主人看得到的**：在 trial 裡，所有生物在 30 fps 下移動，而且會躲到岩石後面。

**0.4.1：景物和光線（約 1 週）**

- 雲、船、海鷗、魚群、氣泡、bloom、nod 都能搬動；光柱、焦散、浪線、水草、星星可以精確加減；dusk 和 night 走 `values`。
- 移除 `gpu_swim*` 和它們的測試。
- **主人看得到的**：trial 的畫面和 10 fps 版完全對等，而且黃昏是平滑變化的。

**0.4.2：桌面預設切換**

- `register.tsx` 只負責接線：desktop 回傳 `<Shader module="../src/adapter/claude/stage_shader.ts" values={game.stageValues()}><Svg source={game.stagePicture()} …/></Shader>`；`mobile` 維持 10 fps 靜圖不變。
- 新增 `/tidepool backdrop smooth|classic`，給 GPU 拒跑 shader 的人用。hook 無法偵測這種情況（L18269–18273）。`text.js` 加中英文字串，README 也更新。
- **主人看得到的**：打開就是流暢的池塘。

**0.4.3：打磨**：依實際回報調整防抖和 ĝ；E2 允許的話開 60 fps。

**真機驗證（每一版都做）**：

- 信號點：綠 = 正在解碼，紅 = 校驗失敗，沒有 = 沒在跑。
- `debug` 1–3。
- 60 fps 錄影逐幀檢查重啟時的連續性。
- 1280×800、1920×1080、2560×1080、1000×900、Retina。
- 開啟 Reduce Motion，確認單獨的舞台是完成品。
- 工作管理員的 GPU %，以及打字延遲。
- 看完整的 90 秒潮汐週期，數停頓次數。

---

## 風險與第一個淘汰實驗

1. **GPU 成本和 app 的「太慢」門檻**（E2）：這是最致命的一項，所以放在最前面。失敗時，只搬約 16 隻最大的游泳生物，但這會違背「不砍功能」，必須由主人決定。
2. **補圖在紋理沙地上的品質**（E6）：walker 只移動 ±12–46u，殘影可能露出來。退路是 walker 和根部生物不搬動，改用扭曲處理；補圖只用在水、天空背景上的游泳生物。
3. **24 bit 精度和色彩管理**（E3）：退路是 6-bit/通道，容量降到 90 隻。
4. **g 的分散**（E1）：會影響交接時的跳動量，可用 `nudge` 校正。
5. **API 未知數**（E4、E5）：`once` 讀 scene、`place` 讀 buffer、shapes 畫在 picture 之後、隱藏時 `cover` 怎麼計費。
6. **單獨顯示時的洞穴**：輸入框很小或是寬螢幕時，彩色碎點會露出來。
7. **大型生物放大後變糊**：orca 這類從小格放大 3–8 倍，可能比單獨顯示的定格畫面模糊。
8. **公式重複**：光線、浪、環境層、轉身曲線的公式在 shader 裡重寫，可能和 painter 漂移。測試把常數釘在 painter 的 export 上。

**最便宜的第一刀**：0.3.8 的 E2 加 E6，大約半天。E2 用現有 eel 做 120 個 instance、跑整合式 GPU；E6 用手做的滿員定格框看 plate。兩項任一失敗，就在動 painter 之前停下來重新設計。

---

## 放棄或延後的東西（老實說）

- **沒有 GPU、軟體算圖、Reduce Motion 時**：桌面背景是**靜止**的，不是今天的 10 fps。逃生口是 `classic`。
- **漲退潮仍會讓 shader 重啟**：潮池每 90 秒 2 次、每次 1 秒定格。潮汐今天本來就瞬間跳，所以不算退步。改成用 `values` 漸變需要重排水面上的生物，延到 0.4.4 視需要再做。
- **bloom 仍在重畫鍵裡**：bloom 很少發生，重啟一次可以接受。
- **極端密度下可能少畫幾隻**：字數預算從 100k 降到約 90k，加上 120/96 的上限。測試會量出實際差多少。
- **海鷗只有 3 個拍翅幀**：比畫面上的連續變形略粗。
- **單獨顯示時看得到洞穴和碎點**；圖集解析度可能讓大型生物略糊。

---

## 評審分數

| 設計                | 評審 1 | 評審 2 | 評審 3 | 平均 |
| ------------------- | ------ | ------ | ------ | ---- |
| incremental（基礎） | 8      | 7      | 8      | 7.67 |
| atlas               | 5.5    | 7.5    | 6      | 6.33 |
| fallback            | 6      | 5.5    | 4.5    | 5.33 |

**採用的移植**：

- **來自 atlas**：120 筆以上的容量目標、防抖（穩定 1.5 秒、至少隔 5 秒）、`SHOWN` 上限不觸發重畫、`turn()` 對齊 painter、`fwidth` 銳化、`debug` 和 `nudge`、orca 與 plate 實驗。
- **來自 fallback**：洞穴當作真正前景、`pose` buffer、零動作遮擋記錄、扭曲取代搬動、水草精確反合成、6-bit 退路、併入潮汐的重畫、t ∈ {0, 0.5, 60, 600} 的 parity 測試。

**修正的錯誤**：

- PNG `<image>` 被 L15962 禁止，資料只用向量方塊。
- buffer 被 `values` 清空：所有持久 buffer 都會自我修復（L18316）。
- incremental 的 64 圈 `base` 迴圈改成 shapes 的 `erase`。
- atlas 的容量算錯（2×2 單位格塞不下），改用 4×4、間距 5，並重新核算為 767/1122 點。

本次沒有修改任何檔案。相關路徑如下：

- C:/Users/Aidan/aidan-lab/tidepool/src/adapter/claude/pool_picture.js
- C:/Users/Aidan/aidan-lab/tidepool/src/adapter/claude/game.ts
- C:/Users/Aidan/aidan-lab/tidepool/src/adapter/claude/svg_motion.js
- C:/Users/Aidan/aidan-lab/tidepool/src/presenter/pool_painter.js
- C:/Users/Aidan/aidan-lab/tidepool/hooks/register.tsx
