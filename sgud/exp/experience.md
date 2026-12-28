# 累積經驗

本檔為執行工作時特有之累積經驗,留給後續之嘗試、執行與判斷,由agent自行編列、擴充與維護.過長時抽出舊者為`experience_<年月日>.md`,並於本檔註明何時抽出.

## 2026-12-28 外審發現之修正輪(ec1733;規則帳本R2～R7)

- **元件可於node掛載**(更正下節[元件在node下無法載入]之作法限制):以`module.registerHooks`編譯`.vue`、以不含echarts-gl之真echarts取代`iniEcharts.mjs`,配最小之DOM替身即可執行watcher、事件與釋放;echarts須有`canvas.getContext`(回傳null即改用內建之字寬估算).
- **比對圖表實例不用`assert.equal`**:修前紅之執行因此用到8.1GB而被終止.失敗訊息須展開兩個互相參照之實例;改以`assert.ok(a === b)`.
- **`afterEach`內之斷言失敗會中止該檔其後各案**:逐案檢查[無錯誤、無警告]者包在案內執行,修前才看得到完整之紅案清單.
- **e2e不把echarts併入元件編譯**:併入者編譯行程逾1GB且需10餘秒;改以外部引用約1秒.
- **讀圖表畫布之像素**:多次對同一畫布`getImageData`,瀏覽器會發出警告;先轉繪至1x1畫布再讀.
- **變異檢查期間不得同時跑任何讀`src`之測試**:變異檢查會就地暫改`src`,而真瀏覽器測試與單元測試所取之測試鎖類別不同,不會互相等待;全套因此曾與變異檢查重疊,雖全綠亦不採信,於還原並核對雜湊後重跑.
- **外審未提而由同形掃描查得者**:`showLoading`把預設值寫入傳入之`loadingOptions`,使父層每次重繪都被判為內容已變更而重新顯示動畫.查[傳入物件是否被第三方寫入],應比對呼叫前後之鍵.

## 2026-12-13 `isPropUnchanged`改自w-component-vue深層匯入(規則帳本R1)

- **元件在node下無法載入,接線以AST掃描守門**:實測`import('./src/js/iniEcharts.mjs')`於node即拋`self is not defined`(echarts-gl需瀏覽器全域),`.vue`亦無載入器,故不走「載入元件選項物件後直接呼叫watcher」,改以`vue/compiler-sfc`之`parse`取`<script>`、eslint(devDependency)之`Linter`取AST,斷言匯入來源與三個watcher首句之判斷.Vue 2.7之`parse`遇多個`<script>`不報錯而擇一,須另以標籤數檢查.
- **守門須有「正對照」**:把全檔識別字改名為別名(行為不變)仍須綠;首版曾把匯入名稱釘死為`isPropUnchanged`,真檔變異之正對照(M6)才現形,已改為取匯入之區域名稱.變異驗證法:於鏡像根(只複製檔案、不建目錄連結)植入變異,以鏡像根為工作目錄跑守門測試;鏡像放在套件之`./tmp/`下時,裸名匯入向上解析到套件之`node_modules`,不必另裝.
- **驗建置不可直接`npm run build`**:`vue-cli-service build`預設輸出到`dist/`,驗證用`--dest ./tmp/<案名>/build`,並以`git status`確認`dist/`與`docs/`無變動.
- **共用化之收尾清單**:刪本地複本、刪其單元測試案(行為測試由共用模組之擁有者負責)、補接線守門、改處理要點內之指向、核對相依下限、以`git grep`確認無殘留匯入.
