# 狀態(現況)

本檔記錄當前已開發功能之最新狀態,只記現況,不寫過程(過程寫入`sgud/exp/experience.md`).規則帳本為藍圖(`sgud/rule/rulebook.md`),兩者比對即知尚未做到者.

## 內容相同之新物件不觸發重建(規則帳本R1)

- **做到哪裡**:`WEchartsVue.vue`之`theme`、`initOptions`、`loadingOptions`三個watcher皆以`isPropUnchanged(nv, ov)`為真即略過;`isPropUnchanged`自`w-component-vue/src/js/isPropUnchanged.mjs`深層匯入,本套件已無本地複本.
- **測試**:`test/unit-wiring-isPropUnchanged.test.mjs`(接線守門,15案)全綠;`test/unit-autoresize.test.mjs`不再含`isPropUnchanged`案(搬至w-component-vue).`npm test`共30案全綠(2026-12-13).
- **建置**:`vue-cli-service build`(輸出改指暫存夾以免動`dist/`)通過,產物之來源對照內含`w-component-vue/src/js/isPropUnchanged.mjs`、不含`src/js/isPropUnchanged.mjs`.
- **相依**:`w-component-vue`下限`^2.5.100`,已安裝版含該模組.
- **已知缺口**:元件之watcher與渲染行為無node下之行為測試(node無DOM,元件載入即因echarts-gl需瀏覽器全域而失敗),只有原始碼掃描型之接線守門;真瀏覽器驗證之作法見處理要點3.
- **最近一次驗證**:2026-12-13,版本1.0.77(`package.json`),本輪未發布.
