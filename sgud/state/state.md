# 狀態(現況)

本檔記錄當前已開發功能之最新狀態,只記現況,不寫過程(過程寫入`sgud/exp/experience.md`).規則帳本為藍圖(`sgud/rule/rulebook.md`),兩者比對即知尚未做到者.

| 功能 | 做到哪裡 | 規則帳本 | 測試 |
|---|---|---|---|
| 內容相同之新物件不觸發重建 | `theme`、`initOptions`、`loadingOptions`三個watcher(皆deep)以`isPropUnchanged(nv, ov)`為真即略過;該函數自`w-component-vue`深層匯入,本套件無複本 | R1 | `unit-wiring-isPropUnchanged`、`unit-WEchartsVue`、`e2e-WEchartsVue` |
| `options`更新與`manualUpdate` | 新物件整體置換,原物件內變更合併更新;`manualUpdate`為true時不走訪`options`內容 | R2 | `unit-WEchartsVue`、`e2e-WEchartsVue` |
| 事件轉發 | 掛載後增減之監聽生效,`.once`只觸發一次 | R3 | 同上 |
| 圖表實例之取得與釋放 | 一律經`getChart()`,已dispose者視為無圖表;卸載後不留監聽、觀察器、計時器 | R4 | 同上 |
| 容器尺寸監聽(`autoresize`) | 經`v-domresize`;原物件內改`throttle`生效;`throttle`超過2147483647視為未給 | R5 | `unit-autoresize`、`unit-WEchartsVue`、`e2e-WEchartsVue` |
| 物件型prop之預設值與傳入物件 | 未給為`{}`;傳入之`loadingOptions`不被寫入 | R6 | `unit-WEchartsVue` |

## 已知缺口與待辦

- e2e以各套件之瀏覽器檔載入echarts與echarts-gl,不驗發布之打包檔(`dist/`)能否載入.
- echarts-gl之3D圖表只於對拍時比對設定,無固定之測試案.

## 最近一次驗證

- 2026-12-28(ec1733),版本1.0.96之後:外審發現之修正輪.改後行為見README〈Breaking changes〉,經過見經驗〈2026-12-28〉.`npm test`共69案全綠(單元與守門61、e2e 8);另以真瀏覽器隨機操作640步,逐步與原生echarts所畫之圖比對,0處不同.
