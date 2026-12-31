# 規則帳本

本檔為套件設計與開發階段之規則帳本(藍圖),為要求程式碼須長成什麼樣,或由規格產出之測試(項目/說明/流程)有哪些,包含軸、單一擁有者、已知限制、破壞性變更紀錄,以及對應是哪些測試檔案或指令等,由agent自行編列、擴充與維護.當前已做到哪些記於`sgud/state/state.md`.過長時依類型拆為`rulebook_<類型>.md`,本檔只留索引.

## R1 內容相同之新物件不觸發重建: `isPropUnchanged`之單一擁有者為w-component-vue,本套件不留複本且三個watcher皆以其略過

- **規則**:父組件於模板以物件字面值傳入prop時,每次重繪皆產生新物件;`WEchartsVue.vue`之`theme`、`initOptions`、`loadingOptions`三個watcher之處理函數,須以首句`if (isPropUnchanged(nv, ov)) { return }`略過內容未變之觸發(同一參照之物件代表內部異動,視為已變更).`isPropUnchanged`一律自`w-component-vue/src/js/isPropUnchanged.mjs`深層匯入(與`domResize`同一慣例),`src/`下不得有同名本地檔或同名自寫函數;其語意由w-component-vue擁有,需改行為者依處理要點1向其提建議,不在本套件另寫.
- **站點全集**(盤點指令:`git grep -n "isPropUnchanged" -- src`,預期恰4筆,皆在`src/components/WEchartsVue.vue`:1筆匯入、3筆判斷):

| 站點(`watch`鍵) | 判定為未變更時略過之動作 | 判準 |
|---|---|---|
| `theme`(deep) | 要求重建圖表(`nRebuild++`,R8) | 已套 |
| `initOptions`(deep) | 要求重建圖表(`nRebuild++`,R8) | 已套 |
| `loadingOptions`(deep) | 重新顯示讀取中動畫(`updateLoading`) | 已套 |
| `nRebuild` | — | 刻意不套:元件自己之計數,改變即須重建(R8) |
| `options`、`optionsAuto`(deep) | — | 刻意不套:新物件以整體置換處理,同一參照之內部異動以合併更新處理(R2) |
| `group`、`loading` | — | 刻意不套:字串與布林prop,無新物件問題 |
| `autoresize`(deep) | — | 刻意不套:與使用中之設定比較啟用狀態與節流,物件內之`onResize`函數不列入比較(R5) |
| `$listeners` | — | 刻意不套:每次重繪皆為新物件,由`syncEvents`比對事件名稱(R3) |

- **對應測試**:`test/unit-wiring-isPropUnchanged.test.mjs`(原始碼掃描型接線守門:4案掃真檔、11案掃描器自測夾具含各種變異與別名等正例),掃描工具`test/tools/scanWatcherWiring.mjs`;指令`npm test`.守門斷言:匯入來源恰為共用模組之預設匯入、三個watcher之處理函數首句為`if (<匯入名>(nv, ov)) { return }`且其後仍有動作、識別字無多餘引用、`src/`下無同名本地檔且僅`WEchartsVue.vue`引用、匯入目標於已安裝版本可解析.`isPropUnchanged`本身之行為測試在w-component-vue,本套件不重測.
- **新增watcher時**:新增依內容比對新物件之watcher者,於上表登錄站點,並把其鍵加入`test/tools/scanWatcherWiring.mjs`之`GUARDED_WATCHERS`.
- **已知限制**:①守門以AST掃描,不執行watcher,故不證明執行期行為,執行期行為由`test/unit-WEchartsVue.test.mjs`(父層重繪給同內容之新物件時不重建)驗證;②掃描器用eslint 8之`Linter.defineRule`取AST,eslint升至9須改寫(檔頭已註記);③`isPropUnchanged`對「頂層為陣列」之prop於同一參照時回true(`isobj`不含陣列),本套件三個prop型別為字串或物件,不受影響,2026-12-13裁定維持與原複本相同.

## R2 `options`之更新方式,與`manualUpdate`不走訪其內容

- **規則**:①`options`參照改變者以`updateChart(true)`整體置換,原物件內變更者以`updateChart(false)`合併更新,`updateOptions`有給`notMerge`者以其為準,值為`undefined`或`null`者視為未給(跨套件規格〈輸入參數之檢測機制〉V5),其餘鍵原樣傳入;②深度監聽只掛在計算屬性`optionsAuto`(`manualUpdate`為true時為null),不得於`options`直接加`deep`,否則`manualUpdate`仍逐一走訪資料(10萬點`[x, y]`資料每次更新約20毫秒,不走訪者約0.1毫秒);③切換`manualUpdate`之當下不重繪.
- **刻意之界限**:原物件內刪減`series`者,舊系列仍會顯示,為ECharts合併更新之既定行為,不改預設之合併方式,由README〈更新 options〉說明`replaceMerge`、`notMerge`與改給新物件三種作法.`manualUpdate`由true改為false時,同時在原物件內所做之修改不重繪,因不走訪即無從得知.同一批內把`manualUpdate`由false改為true又改回false者,會以相同內容多重繪一次,不另加判斷:資料與畫面皆相同(2026-12-29裁定).`options`與`theme`(或`initOptions`)同一批內變更者,先更新舊圖表才重建,理由相同.
- **盤點指令**:`git grep -n "setOption(" -- src/components/WEchartsVue.vue`,預期1筆(`applyOptions`;`init`與`updateChart`皆經它,R8).
- **對應測試**:`unit-WEchartsVue`之〈options〉〈manualUpdate〉(以讀取計數確認不走訪);`e2e-WEchartsVue`前兩案(以畫布像素判定).

## R3 事件轉發:圖表上每個事件名稱只綁一個轉發函數,以`$emit`分派

- **規則**:`syncEvents`比對`$listeners`之事件名稱(剝除`~`、`!`、`&`)與已綁者,只增減差異;轉發函數為`(...args) => vo.$emit(name, ...args)`,不直接把`$listeners`之函數交給ECharts,否則掛載後之增減與`.once`皆不生效.於`init`與`$listeners`變更時呼叫.`init`於建立圖表後、`setOption`之前以新的登記表綁定,使`setOption`拋錯時事件亦已綁定,且不沿用舊圖表之登記;首次繪製所觸發之`updated`、`rendered`、`finished`因此亦轉發,時點早於父層之`mounted`(`lazyUpdate: true`者於下一幀才繪製,晚於父層之`mounted`;`finished`沒有參數).
- **盤點指令**:`git grep -nE "\.(on|off)\(" -- src/components`,預期2筆(`checkLazy`判定用之登記與解除各1,R8;轉發之綁定與解除只在`syncEvents`以`[method]`呼叫).
- **對應測試**:`unit-WEchartsVue`之〈事件〉;`e2e-WEchartsVue`之滑鼠點擊案.
- **同類元件之現況**:w-plot-vue以`v-on="$listeners"`交給內層之Vue元件,語意相同;w-highcharts-vue不轉發事件.

## R4 圖表實例一律經`getChart()`取得

- **規則**:除`init`與`clear`寫入`vo.chart`,及`getChart`本身外,一律以`getChart()`取得實例;已dispose者視為無圖表而回傳null,不得對已釋放之實例操作.
- **盤點指令**:`git grep -nE "(vo|this)\.chart\b" -- src/components`,預期3筆(`init`、`clear`、`getChart`各1).
- **對應測試**:`unit-WEchartsVue`之〈釋放〉;`e2e-WEchartsVue`之外部dispose案與卸載案.

## R5 `autoresize`之比較與上限

- **規則**:①與使用中之`resizeOpt`比較啟用狀態與`throttle`,皆相同者不更換設定(更換會重建偵測器);不與舊值比較,因原物件內變更時新舊值為同一參照;②`throttle`超過計時器上限2147483647視為未給,用預設100(跨套件規格〈輸入參數之檢測機制〉K3),以`iseint(v, { use: 'timer' })`判定.
- **計時值之站點**:本套件之計時值只有`parseAutoresize`之`throttle`一處(盤點指令:`git grep -nE "throttle:|setTimeout|setInterval|debounce" -- src/js src/components`,預期5筆:`parseAutoresize.mjs`之JSDoc範例4筆,`genResizeOpt`取用其結果1筆).
- **固定之維度**:`initOptions`給`width`或`height`(非`'auto'`)者,該維度不隨容器變化.`onDomResize`呼叫`chart.resize()`不帶尺寸即可:ECharts保留`init`時所給者,canvas與svg皆然;不得改為帶`'auto'`,那會使固定之維度改隨容器.
- **刻意之界限**:`getContainerSize`之參數為HTML元素,傳入無`clientWidth`之物件會得`NaN`,不檢查:它是交給`v-domresize`之內部函數,只收到元件自己之容器元素;同類元件w-highcharts-vue之同名函數寫法相同.
- **對應測試**:`unit-autoresize`;`unit-WEchartsVue`之〈autoresize〉;`e2e-WEchartsVue`之視窗縮放案(固定時鐘並扣住計時器,故節流與否之判定不受機器快慢影響)與固定維度案.

## R6 物件型prop之預設值與傳入物件

- **規則**:物件型prop之預設值寫`() => ({})`,不寫`() => {}`(後者回傳undefined);交給ECharts而會被寫入者(`showLoading`之設定)給複本,不改到使用端之物件,否則watcher會誤判內容已變更.
- **盤點指令**:`git grep -nE "default: \(\) => \{\}" -- src`,預期0筆.
- **傳給ECharts之物件**:`setOption`(ECharts自行複製)、`init`之`theme`(ECharts自行複製)與`opts`(只讀)不需複本;`showLoading`須給複本.
- **對應測試**:`unit-WEchartsVue`之〈預設值〉〈group與讀取中動畫〉.

## R7 測試之分層與e2e映射

- **分層**:`unit-WEchartsVue`以`test/tools/loadVue.mjs`於node掛載真Vue與真echarts(伺服端繪製),不含echarts-gl、真實繪製、尺寸偵測、滑鼠事件;此四者中後三者由`e2e-WEchartsVue`以無頭瀏覽器驗.
- **比對圖表、元素、元件是否為同一物件**:用測試檔內之`same`(`assert.ok(a === b)`),不用`assert.equal`:不相等時Node會展開整個互相參照之物件,記憶體可達數GB.
- **改動範圍 → e2e檔**:`src/components/WEchartsVue.vue`、`src/js/*.mjs`、`test/tools/e2e-setup.mjs`任一改動,皆跑`e2e-WEchartsVue`(全套件只有此檔,約10秒).

| e2e契約 | 本套件之落地 |
|---|---|
| 啟動瀏覽器 | `e2e-setup.mjs`之`createE2e`,經`w-playwright`之`launchChromium`;每案全新瀏覽器 |
| 服務與埠 | 不適用:頁面以`setContent`載入本機檔,不起伺服器;一切網路請求攔下並斷言為0 |
| 被測之碼 | 由現行`src`編譯至`test/_tmp/`,測完刪除;`E2E_SRC_DIR`可改指他版`src`以確認測試會失敗 |
| 操作 | 真滑鼠點擊父層頁面之按鈕與圖表;改變視窗大小 |
| 標準圖 | 不設:元件本身無版面,以畫布像素之顏色、畫面文字與實例狀態斷言 |

## R8 重建圖表一律以`nRebuild`要求;`setOption`曾拋錯之圖表於下次更新時重建

- **規則**:①要重建圖表者只累加`nRebuild`,由其watcher呼叫`reinit`,不直接呼叫`reinit`;`nRebuild`之watcher須列於會累加它之各watcher之後,Vue依建立順序執行,故同一批內之多項變更只重建一次,仍於該批內完成,重建途中又變更者於同一批內再重建而不遺漏.②`setOption`一律經`applyOptions`:呼叫前記`failed`為true,完成才改為false;`updateChart`遇`failed`為true者改為要求重建.
  ③`updateOptions`給`lazyUpdate: true`者,ECharts於下一幀才套用,其拋錯不經`applyOptions`,由`checkLazy`判定:ECharts套用完成即送出`updated`,拋錯者不送,故於該幀之後仍未收到者記`failed`為true(ECharts之幀迴圈先登記,本處之函數於其後執行);沒有`requestAnimationFrame`之環境(例如預設之jsdom),ECharts以16毫秒之計時器代替幀,本處亦以計時器代之,延遲不可短於16毫秒.於該判定之前即再更新者(例如使用端於拋錯時隨即改`options`),把`lazyUpdate`改以存取器傳入:ECharts停在處理中時於讀取設定之前即返回,未被讀取即表示本次被略過,立即累加`nRebuild`.未給`lazyUpdate`者之路徑與傳入之物件皆不變.
- **延後套用之量測**(2026-12-31,真瀏覽器;21種輸入×掛載時或更新時×換新物件或原物件內補正,延後與否各84格):改前延後者20格未恢復;改後與未延後者相同,只餘1格(`series.coordinateSystem`為未知名稱者,ECharts只警告而不拋錯,原物件內移除該鍵不會被合併更新移除,屬R2之既定行為).
- **為何須重建**:ECharts於套用設定時拋錯(缺座標軸、未知之元件類型等)後停在處理中之狀態,同一實例其後之`setOption`皆被略過;於繪製時拋錯者(使用端之格式化函數拋錯)雖可續用,由外部分不出是哪一種,故一律重建.
- **刻意之界限**:`updateOptions`同時給`lazyUpdate: true`與`silent: true`者,ECharts不送出`updated`,拋錯後實例仍可用者(例如格式化函數拋錯)不重建,停在處理中者照常重建.使用端於延後套用之同一幀內以`getChart().off('updated')`清除全部`updated`之監聽者,判定用之監聽(與元件自己之轉發)一併被清除,該次記為失敗,後果為下次變更`options`時多重建一次,不另防範(同時給`silent: true`者本就不判定).`manualUpdate`為true者由使用端自行更新,元件不自動恢復;使用端直接對`getChart()`所得實例呼叫`setOption`而拋錯者,元件無從得知.
- **盤點指令**:`git grep -nE "nRebuild|reinit\(" -- src/components/WEchartsVue.vue`,預期10筆(註解3、宣告1、累加4、watcher 1、呼叫`reinit`1);`git grep -n "applyOptions" -- src`,預期3筆(定義1,`init`、`updateChart`各1).
- **對應測試**:`unit-WEchartsVue`之〈setOption拋錯後之恢復〉〈theme與initOptions〉;`e2e-WEchartsVue`之拋錯恢復案、延後套用而拋錯之兩案與首次繪製案.

## R9 元件所用之ECharts以靜態屬性`echarts`交出

- **規則**:元件之選項物件以靜態屬性`echarts`交出`iniEcharts()`所得之命名空間(同一個變數,不另匯入),`src`與`dist`皆同.註冊於模組層之內容(`registerTheme`、`registerMap`、`connect`、`registerTransform`等)只對同一份ECharts有效:`dist`內含自己之一份,以`src`引用而使用端之ECharts版本不同或未去重者亦為兩份,故說明與示範一律以`WEchartsVue.echarts`呼叫,不寫`echarts.registerTheme`.
- **刻意之界限**:不提供各函數之轉發(`WEchartsVue.registerTheme`等),也不另由套件入口具名匯出(`dist`之匯出為元件本身).
- **對應測試**:`unit-WEchartsVue`之〈靜態屬性echarts〉;`e2e-WEchartsVue`之主題與連動案.
