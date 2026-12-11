# js/devices/dm1997 — Digital Monster 1997 Ver.1–5（一般版磚機）

第一階段拆檔（v219，`dev` 分支）：**只搬不改**，做法跟 `js/devices/dm20/` 一樣。
程式碼從共用檔逐行搬過來，`Engine.*` / `Battle.*` / `Devices.*` 的對外名稱全部保留，改成轉呼叫這裡。
存檔 key `digivice-save-v1` 和所有存檔欄位都沒變。

| 檔案 | 內容 | 從哪裡搬來 |
|---|---|---|
| `data.js` → `Dm1997Data` | 1997 規則常數：叫喚 20 分、關燈叫喚 20/60 分、拒食後 1 小時不餓、吵醒後清醒 10 分、大便 3 小時、受傷 6 小時/飢餓 12 小時死亡、受傷 20 次、超飽鎖 1 小時、DP 8 小時、大便上限 8、叫喚上限 15、勝場分 15、孵化 5 分、Ver.1/2 能量溢出 10 | `js/engine.js` |
| `profiles.js` → `Dm1997Profiles` | `LAYOUT_1997`（v25 量測，DM20 也用）、`LAYOUT_1997C`（v187 COLOR 玻璃）、`dm1997Profile()` | `js/devices/registry.js` |
| `engine.js` → `Dm1997Engine` | 韌體公式：完全體骰子 `rollPerfect`、對戰受傷 `rollBattleInjury`、加成 `enhancement` | `js/engine.js` |
| `battle.js` → `Dm1997Battle` | 韌體勝率表 0x0D7A（`TABLE`）、`UPSET`、`STAGE_VAL`、`selfWinChance`、`initiatorWinsOutOf16`、`resolveBattle`、`start1997CpuBattle`、`build1997CpuHits` | `js/battle.js` |

載入順序：4 個檔放在 `save.js` 之後、`js/devices/dm20/*` 之前（所以也在 `battle.js`、`registry.js`、`engine.js` 之前）。
classic `<script>`、ES5，載入時不讀其他全域。Node 測試直接 `require` 共用檔時，共用檔會用 `deviceModule()` 自己 `require` 這裡。
`resolveBattle` 等透過 `create(host)` 拿 `battle.js` 的 `EvolutionData` 和 `mulberry` 亂數，同一個 seed 打出一樣的結果。

## 刻意留在原處（共用）的部分

- `js/engine.js` 的照顧/時間主體：`defaultState`、`migrateState`、`tick`/`simStep`、進化、叫喚、睡眠、餵食、訓練、治療、死亡。
  這份「1997 引擎」同時也在跑 DM20（只是多了 `isDm20` 分支），兩者交錯在同一個函式裡，拆開就是改寫，風險太高。
  `is1997Brick` / `isVer1Brick` / `eggHatchMinutes` / `proteinEnergy` / `lightsCallTimeout` 也留下，因為它們要判斷 DM20，
  而且有測試直接比對 `engine.js` 原始碼（例如 `lightsCallTimeout` 那一行）。
- `js/battle.js` 的連線對戰碼（`makeOffer` / `acceptOffer` / `applyResult` / `pack` / `unpack` / `snapshot` / `pickCpuFoe`）和 `mulberry`：1997 與 DM20 共用。
- `js/devices/registry.js` 的註冊、`profileFor`、`ENABLED_FAMILIES`、時鐘：所有機型共用（註冊順序不變：1997 五台先、DM20 後）。
- `js/ui.js` 完全沒動：1997 的畫面、按鍵、訓練、對戰畫面都在 `ui.js` 大 IIFE 的閉包裡，而且有大量測試直接比對 `ui.js` 原始碼。
- `js/evolution-data.js`、`attack-dots.js`、`sprites.js` 的角色圖都沒動。

## 測試配合調整（只改路徑，不放寬）

- `tests/v187-color-glass-icons-battle.test.js`：`LAYOUT_1997C` 和 `dm1997Profile` 改讀 `dm1997/profiles.js`，並另外檢查 registry 從那裡取用。
- `tests/shell-aspect.test.js`：1997 外殼長寬比改讀 `dm1997/profiles.js`。
- `tests/ver2-5-original.test.js`：`DISTURB_AWAKE_SEC = 10 * 60` 改讀 `dm1997/data.js`，並檢查 `engine.js` 從那裡取用。
- `tests/battle-cpu-1997.test.js`：在 vm 裡先載入 `dm1997/battle.js` 再載入 `battle.js`（跟 index.html 的順序一樣）。
