# js/devices/dm20 — Digital Monster Ver.20th（DM20 磚機）

第一階段拆檔（v218，`dev` 分支）：**只搬不改**。程式碼從共用檔逐行搬過來，
原本的函式名稱和 `Engine.*` / `Battle.*` / `Devices.*` 對外介面全部保留，改成轉呼叫這裡。

| 檔案 | 內容 | 從哪裡搬來 |
|---|---|---|
| `data.js` → `Dm20Data` | DM20 規則常數：叫喚 10 分、7:00 起床、清醒 15 分、死亡條件、進化分鐘表、睡覺時間、DP、午睡 3 小時、大便上限 4、打牆門檻、組隊訓練 6 種循環 | `js/engine.js` |
| `profiles.js` → `Dm20Profiles` | `DM20_EGGS`（蛋 → 外殼）和 `dm20Profile()` | `js/devices/registry.js` |
| `engine.js` → `Dm20Engine` | `dm20PerfectChance`、打牆訓練、組隊訓練、燈泡選單（開燈/關燈/午睡） | `js/engine.js` |
| `battle.js` → `Dm20Battle` | 「!」蓄力、組隊射擊表、DM20 戰力表、命中率、單人招式、`resolveDm20` | `js/battle.js` |

載入順序：這 4 個檔放在 `save.js` 之後、`battle.js` 之前（也就在 `registry.js`、`engine.js` 之前）。
一律是 classic `<script>`、ES5，載入時不讀其他全域。Node 測試直接 `require` 共用檔時，
共用檔會自己 `require` 這裡的檔案（`dm20Module()`）。

共用檔需要的 1997 小工具（`mon`、`markCount`、`STAGE_TRAIN_BATTLE`、`clearStrengthCall`、
`setLights`、`isSleepHours`；戰鬥用的 `EvolutionData` 和 `mulberry` 亂數）是透過
`create(host)` 傳進來的，所以同一個 seed 打出來的戰鬥、同一個存檔跑出來的結果完全相同。

## 第一階段刻意留在原處的部分（之後第二階段處理）

- `js/engine.js` 裡 `simStep`、進化、死亡、叫喚、睡眠、餵食等大函式中的 `isDm20(state)` 分支。
  這些分支跟 1997 的流程交錯在同一個函式裡，少一個 return 就會改到 1997；第二階段改成兩隻寵物時本來就要重寫，
  所以現在不硬拆。
- `js/ui.js` 的 DM20 畫面與按鍵（打牆、組隊訓練、蓄力、DM20 對戰畫面、v207–v217 的連線對戰與血條、Album/Connect 選單）。
  這些都是 `ui.js` 大 IIFE 內的閉包，跟 1997 共用 `battleFx`、連線狀態、`blitMon`、`drawShot` 等；
  而且約 20 個測試直接比對 `ui.js` 原始碼。要搬得先做 `Dm20UI` + host（照 `penHost()`），屬於下一步。
- `js/evolution-data.js` 的 DM20 進化分支（共用資料，分支順序會影響 1997）。
- 存檔 key `digivice-save-v1` 和匯出前綴 `DM20.` 不變。

## 驗證

- `golden-1997.js`（60 條 1997 生命、每小時雜湊）與 v217 逐位元相同。
- `golden-dm20.js`（DM20 生命模擬 + 每個搬走函式的掃描）與 v217 逐位元相同。
- `tests/sw-assets-sync.test.js`：`index.html` 和 `sw.js` 一致、檔案都存在，並用「沒有 require 的瀏覽器順序」載入一次確認接線正確。
