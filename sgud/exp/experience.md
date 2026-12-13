# 累積經驗

本檔為執行工作時特有之累積經驗,留給後續之嘗試、執行與判斷,由agent自行編列、擴充與維護.過長時抽出舊者為`experience_<年月日>.md`,並於本檔註明何時抽出.

## 2026-12-13 `isPropUnchanged`改自w-component-vue深層匯入(規則帳本R1)

- **元件在node下無法載入,接線以AST掃描守門**:實測`import('./src/js/iniEcharts.mjs')`於node即拋`self is not defined`(echarts-gl需瀏覽器全域),`.vue`亦無載入器,故不走「載入元件選項物件後直接呼叫watcher」,改以`vue/compiler-sfc`之`parse`取`<script>`、eslint(devDependency)之`Linter`取AST,斷言匯入來源與三個watcher首句之判斷.Vue 2.7之`parse`遇多個`<script>`不報錯而擇一,須另以標籤數檢查.
- **守門須有「正對照」**:把全檔識別字改名為別名(行為不變)仍須綠;首版曾把匯入名稱釘死為`isPropUnchanged`,真檔變異之正對照(M6)才現形,已改為取匯入之區域名稱.變異驗證法:於鏡像根(只複製檔案、不建目錄連結)植入變異,以鏡像根為工作目錄跑守門測試;鏡像放在套件之`./tmp/`下時,裸名匯入向上解析到套件之`node_modules`,不必另裝.
- **驗建置不可直接`npm run build`**:`vue-cli-service build`預設輸出到`dist/`,驗證用`--dest ./tmp/<案名>/build`,並以`git status`確認`dist/`與`docs/`無變動.
- **共用化之收尾清單**:刪本地複本、刪其單元測試案(行為測試由共用模組之擁有者負責)、補接線守門、改處理要點內之指向、核對相依下限、以`git grep`確認無殘留匯入.
