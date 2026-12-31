# 狀態(現況)

本檔記錄當前已開發功能之最新狀態,只記現況,不寫過程(過程寫入`sgud/exp/experience.md`).規則帳本為藍圖(`sgud/rule/rulebook.md`),兩者比對即知尚未做到者.

| 功能 | 做到哪裡 | 規則帳本 | 測試 |
|---|---|---|---|
| 內容相同之新物件不觸發重建 | `theme`、`initOptions`、`loadingOptions`三個watcher(皆deep)以`isPropUnchanged(nv, ov)`為真即略過;該函數自`w-component-vue`深層匯入,本套件無複本 | R1 | `unit-wiring-isPropUnchanged`、`unit-WEchartsVue`、`e2e-WEchartsVue` |
| `options`更新與`manualUpdate` | 新物件整體置換,原物件內變更合併更新;`updateOptions`之`notMerge`為undefined或null視為未給;`manualUpdate`為true時不走訪`options`內容 | R2 | `unit-WEchartsVue`、`e2e-WEchartsVue` |
| 圖表之重建與拋錯後之恢復 | 同一批內之多項變更只重建一次;`setOption`拋錯後,變更`options`即重建而恢復,給`lazyUpdate: true`而於下一幀拋錯者亦同,沒有`requestAnimationFrame`之環境(例如預設之jsdom)以計時器代之 | R8 | 同上 |
| 元件所用之ECharts | 以靜態屬性`WEchartsVue.echarts`交出,供註冊主題與連動 | R9 | `unit-WEchartsVue`、`e2e-WEchartsVue` |
| 事件轉發 | 掛載後增減之監聽生效,`.once`只觸發一次;首次繪製所觸發者亦轉發 | R3 | 同上 |
| 圖表實例之取得與釋放 | 一律經`getChart()`,已dispose者視為無圖表;卸載後不留監聽、觀察器、計時器 | R4 | 同上 |
| 容器尺寸監聽(`autoresize`) | 經`v-domresize`;原物件內改`throttle`生效;`throttle`超過2147483647視為未給;`initOptions`固定之維度不隨容器變化 | R5 | `unit-autoresize`、`unit-WEchartsVue`、`e2e-WEchartsVue` |
| 物件型prop之預設值與傳入物件 | 未給為`{}`;傳入之`loadingOptions`不被寫入 | R6 | `unit-WEchartsVue` |

## 已知缺口與待辦

- e2e以各套件之瀏覽器檔載入echarts與echarts-gl,不驗發布之打包檔(`dist/`)能否載入.
- echarts-gl之3D圖表只於對拍時比對設定,無固定之測試案.
- `manualUpdate`為true而初始之`options`使echarts拋錯者,使用端自行對該圖表`setOption`無效(echarts之限制);換`theme`或`initOptions`即重建而恢復.

## 最近一次驗證

- 2027-01-01(so2061),版本晚於1.0.99:沒有`requestAnimationFrame`之環境可給`lazyUpdate: true`,規則帳本R8補一句刻意之界限.全套(含 e2e)99 passing／0 failing(單次;依賴升為 wsemi 1.9.135 後主控另跑一次相同;未做連跑 5 次與另一工作目錄).新案對改前`src/`為紅;機械變異14項全殺,單點改回2項皆轉紅.eslint 0;`readme-lint`、`eol-check`、`private-guard`通過.
- 2026-12-31(fh1951),版本晚於1.0.98:第五批外審發現之修正輪(`lazyUpdate`拋錯後之恢復、靜態屬性`echarts`、說明三處、示範兩處).改後行為見README〈Breaking changes〉,經過見經驗〈2026-12-31〉.`npm test`共98案全綠(單元與守門84、e2e 14);改動行之機械變異52項全數判殺(1項補斷言後);示範兩圖與3D長條改前改後之畫面逐位元組相同.
- 前一輪(2026-12-29,ev1848)曾以真瀏覽器同一批操作800步逐步比對畫面、設定、重建次數與事件,除README所列者外0處不同;本輪未重做.
