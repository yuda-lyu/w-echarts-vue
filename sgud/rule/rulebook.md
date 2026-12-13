# 規則帳本

本檔為套件設計與開發階段之規則帳本(藍圖),為要求程式碼須長成什麼樣,或由規格產出之測試(項目/說明/流程)有哪些,包含軸、單一擁有者、已知限制、破壞性變更紀錄,以及對應是哪些測試檔案或指令等,由agent自行編列、擴充與維護.當前已做到哪些記於`sgud/state/state.md`.過長時依類型拆為`rulebook_<類型>.md`,本檔只留索引.

## R1 內容相同之新物件不觸發重建: `isPropUnchanged`之單一擁有者為w-component-vue,本套件不留複本且三個watcher皆以其略過

- **規則**:父組件於模板以物件字面值傳入prop時,每次重繪皆產生新物件;`WEchartsVue.vue`之`theme`、`initOptions`、`loadingOptions`三個watcher之處理函數,須以首句`if (isPropUnchanged(nv, ov)) { return }`略過內容未變之觸發(同一參照之物件代表內部異動,視為已變更).`isPropUnchanged`一律自`w-component-vue/src/js/isPropUnchanged.mjs`深層匯入(與`domResize`同一慣例),`src/`下不得有同名本地檔或同名自寫函數;其語意由w-component-vue擁有,需改行為者依處理要點1向其提建議,不在本套件另寫.
- **站點全集**(盤點指令:`git grep -n "isPropUnchanged" -- src`,預期恰4筆,皆在`src/components/WEchartsVue.vue`:1筆匯入、3筆判斷):

| 站點(`watch`鍵) | 判定為未變更時略過之動作 | 判準 |
|---|---|---|
| `theme` | 重建圖表(`reinit`) | 已套 |
| `initOptions`(deep) | 重建圖表(`reinit`) | 已套 |
| `loadingOptions`(deep) | 重新顯示讀取中動畫(`updateLoading`) | 已套 |
| `options`(deep) | — | 刻意不套:同一參照之內部異動須以合併更新處理,新物件以整體置換處理(`notMerge: nv !== ov`) |
| `group`、`loading` | — | 刻意不套:字串與布林prop,無新物件問題 |
| `autoresize` | — | 刻意不套:以`parseAutoresize`比較啟用狀態與節流,物件內之`onResize`函數不列入比較 |

- **對應測試**:`test/unit-wiring-isPropUnchanged.test.mjs`(原始碼掃描型接線守門:4案掃真檔、11案掃描器自測夾具含各種變異與別名等正例),掃描工具`test/tools/scanWatcherWiring.mjs`;指令`npm test`.守門斷言:匯入來源恰為共用模組之預設匯入、三個watcher之處理函數首句為`if (<匯入名>(nv, ov)) { return }`且其後仍有動作、識別字無多餘引用、`src/`下無同名本地檔且僅`WEchartsVue.vue`引用、匯入目標於已安裝版本可解析.`isPropUnchanged`本身之行為測試在w-component-vue,本套件不重測.
- **新增watcher時**:新增依內容比對新物件之watcher者,於上表登錄站點,並把其鍵加入`test/tools/scanWatcherWiring.mjs`之`GUARDED_WATCHERS`.
- **已知限制**:①守門以AST掃描,不執行watcher,故不證明執行期行為,執行期行為依賴w-component-vue之測試;②掃描器用eslint 8之`Linter.defineRule`取AST,eslint升至9須改寫(檔頭已註記);③`isPropUnchanged`對「頂層為陣列」之prop於同一參照時回true(`isobj`不含陣列),本套件三個prop型別為字串或物件,不受影響,2026-12-13裁定維持與原複本相同.
