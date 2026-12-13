# 回饋

本檔記錄執行工作時發現、需交由自有套件、全域技能或全域設定主責處理之調整提案(一條一列),僅為紀錄與提案,不因此自行修改他套件、全域技能或全域設定.

| 日期 | 類別 | 對象 | 內容 | 依據 |
|---|---|---|---|---|
| 2026-12-13 | 自有套件 | w-component-vue、w-package-tools(擇一) | 各`w-*-vue`包裝套件皆有「watcher以共用模組略過內容未變之觸發」之同類接線,本套件為此新寫了掃描`.vue`之守門工具(`vue/compiler-sfc`取script、eslint之`Linter`取AST,斷言匯入來源與watcher首句判斷).同類守門將在姊妹套件重複出現,建議抽為共用之測試輔助(輸入SFC原始碼與「watcher名稱＋共用模組路徑」,回傳違規代碼),不各自複製 | `test/tools/scanWatcherWiring.mjs`;`test/unit-wiring-isPropUnchanged.test.mjs` |
| 2026-12-13 | 全域技能 | role-coder-for-test §11 | 補一句現成作法:Vue 2.7之`vue/compiler-sfc`不匯出babel解析器(只有`parse`、`parseComponent`、`compileScript`等),且其`parse`遇多個`<script>`不報錯而擇一;無直接JS解析器之Vue專案可用已為devDependency之eslint(8.x)`Linter.defineRule`取AST,另以`<script`標籤數檢查多區塊 | 實測`require('vue/compiler-sfc')`匯出清單;`test/tools/scanWatcherWiring.mjs`檔頭註解 |
