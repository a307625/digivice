# js/devices/dm20 — Digital Monster Ver.20th（DM20 磚機）

第一階段拆檔（v218，`dev` 分支）：**只搬不改**。程式碼從共用檔逐行搬過來，
原本的函式名稱和 `Engine.*` / `Battle.*` / `Devices.*` 對外介面全部保留，改成轉呼叫這裡。

| 檔案 | 內容 | 從哪裡搬來 |
|---|---|---|
| `data.js` → `Dm20Data` | DM20 規則常數：叫喚 10 分、7:00 起床、清醒 15 分、死亡條件、進化分鐘表、睡覺時間、DP、午睡 3 小時、大便上限 4、打牆門檻、組隊訓練 6 種循環 | `js/engine.js` |
| `profiles.js` → `Dm20Profiles` | `DM20_EGGS`（蛋 → 外殼）和 `dm20Profile()` | `js/devices/registry.js` |
| `engine.js` → `Dm20Engine` | `dm20PerfectChance`、打牆訓練、組隊訓練、燈泡選單（開燈/關燈/午睡） | `js/engine.js` |
| `battle.js` → `Dm20Battle` | 「!」蓄力、組隊射擊表、DM20 戰力表、命中率、單人招式、`resolveDm20` | `js/battle.js` |
| `ui.js` → `Dm20UI` | DM20 專屬畫面與按鍵邏輯（v221，`dev`）：打牆／組隊訓練畫面、蓄力畫面、單人對戰畫面、20 週年連線對戰畫面與 10 格血條、訓練與蓄力的開始／結束／計時、蓄力時 A／B／C 的動作、`cpuBattle` 的 DM20 兩段（開蓄力、`resolveDm20` 對戰）、DM20 連線橫幅 | `js/ui.js` |

載入順序：`data.js`、`profiles.js`、`engine.js`、`battle.js` 這 4 個檔放在 `save.js` 之後、`battle.js` 之前（也就在 `registry.js`、`engine.js` 之前）；`ui.js` 放在最後面、`js/engine.js` 與 `js/ui.js` 之前（跟 `pen20/ui.js`、`digivice/ui.js` 同一區）。
一律是 classic `<script>`、ES5，載入時不讀其他全域。Node 測試直接 `require` 共用檔時，
共用檔會自己 `require` 這裡的檔案（`dm20Module()`）。

共用檔需要的 1997 小工具（`mon`、`markCount`、`STAGE_TRAIN_BATTLE`、`clearStrengthCall`、
`setLights`、`isSleepHours`；戰鬥用的 `EvolutionData` 和 `mulberry` 亂數）是透過
`create(host)` 傳進來的，所以同一個 seed 打出來的戰鬥、同一個存檔跑出來的結果完全相同。

## 第一階段刻意留在原處的部分（之後第二階段處理）

- `js/engine.js` 裡 `simStep`、進化、死亡、叫喚、睡眠、餵食等大函式中的 `isDm20(state)` 分支。
  這些分支跟 1997 的流程交錯在同一個函式裡，少一個 return 就會改到 1997；第二階段改成兩隻寵物時本來就要重寫，
  所以現在不硬拆。
- `js/ui.js` 的 DM20 畫面與按鍵：**v221 已搬走**（見下一節）。
- `js/evolution-data.js` 的 DM20 進化分支（共用資料，分支順序會影響 1997）。
- 存檔 key `digivice-save-v1` 和匯出前綴 `DM20.` 不變。

## 第一階段最後一步：`ui.js` → `Dm20UI`（v221，`dev` 分支，只搬不改）

`js/devices/dm20/ui.js` 輸出 `root.Dm20UI`（Node 下同時 `module.exports`），不在載入時讀任何其他全域。
`js/ui.js` 跟 `penHost()` 一樣用 `dm20Host()` 把共用的 LCD／狀態／存檔工具傳進去：

- 即時 getter：`ctx`、`DOT`、`ITEM`、`MON`、`INK`、`EMO20_MS`、`state`、`train`、`charge`、`battleFx`、`view`、`linkEnded`、`linkResultWon`、`linkBattleDone`
  （這些在 `ui.js` 裡會被整個換掉，所以一定要 getter）。
- setter：`setTrain`、`setCharge`、`setBattleFx`、`setView`、`setLinkEndPose`。
- 共用函式：`fx`、`fy`、`blitMon`、`blitItem`、`items`、`animTick`、`drawBang`、`drawPowerBar`、`drawShot`、`lcdBg`、`drawDots`、`battle97Phase`、`drawBattle1997`、`attackItem`、`shotDot97`、`drawHitBurst`、`endLinkFight`、`finishLinkToPlay`、`nextTrainGen`、`persist`、`scheduleTrainResultPose`、`hideAllOverlays`、`cpuBattle`。

搬走的函式（名字不變，逐行搬；只把閉包變數改成 `H.xxx`、把共用函式用 `H.xxx.apply(H, arguments)` 的小殼轉回去）：
`drawWallTier`、`drawDm20Wall`、`drawDm20Tag`、`drawMeterStops`、`drawCharge`、`drawHpTicks`、`drawDm20Battle`、`drawDm20LinkHpBar`、`renderDm20LinkFrame`、`drawDm20LinkBattle`、
`startDm20Wall`、`startDm20Tag`、`finishDm20Wall`、`finishDm20Tag`、`stopTagMeter`、`finishCharge`，以及 `BATTLE_BANNER_DM20`、`DM20_READY_MS` 等 4 個計時常數。
`ui.js` 裡原本內嵌的 DM20 小段（`trainInput` 的 tag／wall、`tick` 的打牆視窗與蓄力計時、`cpuBattle` 的開蓄力與 `resolveDm20`、蓄力時 A／B／C）改成呼叫
`Dm20UI.trainInput / tickMinigame / beginCharge / fightCpu / chargeA / chargeB / chargeC`。
`ui.js` 用 `dm20Ui()` 找模組；找不到時（例如某些測試沙盒）DM20 畫面留白、1997 完全不受影響。

刻意留在 `ui.js` 的：`dm20Asleep()`（跟 1997 的暗睡規則共用）、`drawLinkWait` / `drawLinkBattle`（1997 連線畫面）、所有 `currentDevice().family === 'dm20'` 的共用判斷（顏色、Z 字、選單清單、圖示位置、Album／Connect 選單）。
這些跟 1997 共用同一段程式，第二階段改雙寵物時再一起處理。

驗證：`tests/dm20-ui-split.test.js`；另外用真的 `ui.js` 在假 DOM 沙盒裡跑打牆、單人蓄力→對戰、組隊蓄力→對戰、C 取消，連線畫面另外用逐幀比對，
v220（`fab22bf`）和這版的畫面指令／狀態紀錄逐筆相同。

## 驗證

- `golden-1997.js`（60 條 1997 生命、每小時雜湊）與 v217 逐位元相同。
- `golden-dm20.js`（DM20 生命模擬 + 每個搬走函式的掃描）與 v217 逐位元相同。
- `tests/sw-assets-sync.test.js`：`index.html` 和 `sw.js` 一致、檔案都存在，並用「沒有 require 的瀏覽器順序」載入一次確認接線正確。


## 第二階段 2A（v222，main）：基礎規則與 10 圖示

- **10 圖示**：上排 狀態／餵食／訓練／競技場／沖水，下排 電燈／治療／相簿／連線／叫喚（叫喚只亮燈、不能選）。
  profiles.js 的 dm20Layout() 沿用 LAYOUT_1997 的 LCD／按鈕，圖示改成每排 5 格；外殼原本印的 8 個圖示已塗掉，
  改由 icons/shell/dm20-icons/*.png 畫上（競技場獎盃、相簿書本是新畫的通用圖示，其餘 8 個取自原外殼）。
  競技場＝DM20 CPU 對戰（Single／Tag）、連線＝連線對戰房、相簿＝state.album 養過的種類（A／B 翻頁、C 離開）。
- **規則**（只在 isDm20 時生效；DM20 機身 deviceFamily 上的 Ver.1–5 蛋也算 DM20）：努力值成敗都算、取消不算；
  飢餓／力量各自 10 分鐘叫喚、各算 1 次失誤（同時歸零逾時＝2 次）；力量歸零 12 小時不會死；
  大便上限 4、WTW-S 分階段（3／30／60／70／80／100 分）±15% 隨機（Dm20Data.dm20PoopIntervalMs）；
  睡覺／午睡時進化計時、飢餓、力量、大便都暫停，DP 每小時 +10、滿 3 小時補滿；7:00 起床；夜間叫醒清醒 15 分且不算失誤。
- 驗證：tests/dm20-phase2a-rules.test.js；golden-1997.js 與 v221 逐位元相同。
