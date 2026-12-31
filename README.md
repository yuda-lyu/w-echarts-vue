# w-echarts-vue
A vue component for echarts.

![language](https://img.shields.io/badge/language-JavaScript-orange.svg) 
[![language](https://img.shields.io/badge/vue-2.x-brightgreen.svg)](https://github.com/vuejs/vue) 
[![npm version](http://img.shields.io/npm/v/w-echarts-vue.svg?style=flat)](https://npmjs.org/package/w-echarts-vue) 
[![license](https://img.shields.io/npm/l/w-echarts-vue.svg?style=flat)](https://npmjs.org/package/w-echarts-vue) 
[![npm download](https://img.shields.io/npm/dt/w-echarts-vue.svg)](https://npmjs.org/package/w-echarts-vue) 
[![npm download](https://img.shields.io/npm/dm/w-echarts-vue.svg)](https://npmjs.org/package/w-echarts-vue)
[![jsdelivr download](https://img.shields.io/jsdelivr/npm/hm/w-echarts-vue.svg)](https://www.jsdelivr.com/package/npm/w-echarts-vue)

Echarts(full build) and echarts-gl(3D charts) are bundled in this package, no need to load them from cdn.

## 定位

以Vue2封裝ECharts與ECharts GL之圖表元件套件

## 何時用 / 不適用

- 適用:以 ECharts 的 `options` 畫 2D 圖表,或用 ECharts GL 畫 `bar3D`、`scatter3D`、`surface` 等 3D 圖表
- 適用:不想另外自 CDN 載入 ECharts(本體與 GL 已打包在內),並需要轉發全部圖表事件、以 `getChart()` 取得內部實例
- 不適用:要用 Highcharts 或 Highstock 者請用 w-highcharts-vue
- 不適用:只要長條、圓餅、玫瑰圖等現成設定者,請用 w-plot-vue

## API 一覽

<!-- wpt:api:start files=components/WEchartsVue.vue -->

| 名稱 | 參數 | 說明 |
| --- | --- | --- |
| WEchartsVue | [options], [theme], [initOptions], [updateOptions], [group], [manualUpdate], [loading], [loadingOptions], [autoresize] | echarts繪圖組件, 已內含echarts全量圖表與組件, 以及echarts-gl之3D圖表(bar3D, line3D, scatter3D, surface等), 不須自cdn額外引用 事件:* |

<!-- wpt:api:end -->

## Example
To view some examples for more understanding, visit examples:

> **all components:** [web](//yuda-lyu.github.io/w-echarts-vue/examples/app.html) [[source code](https://github.com/yuda-lyu/w-echarts-vue/blob/master/docs/examples/app.html)]

## Installation

### Using npm(ES6 module):
```alias
npm i w-echarts-vue
```
Import component(UMD module):
```alias
//choose component
<w-echarts-vue
    ...
></w-echarts-vue>

//import
import WEchartsVue from 'w-echarts-vue'

//component
Vue.component('w-echarts-vue',WEchartsVue)
```
Import component(source code):
```alias
//choose component
<w-echarts-vue
    ...
></w-echarts-vue>

//import
import WEchartsVue from 'w-echarts-vue/src/components/WEchartsVue.vue'

//component
Vue.component('w-echarts-vue',WEchartsVue)
//or
export default {
    components: {
        WEchartsVue,
        //or
        'w-echarts-vue': WEchartsVue,
    },
    ...
}
```

### In a browser(UMD module):

Add script for vue.
```alias
<script src="https://cdn.jsdelivr.net/npm/vue@2.x/dist/vue.min.js"></script>
```

Add script for w-echarts-vue.
```alias
<script src="https://yuda-lyu.github.io/w-echarts-vue/dist/w-echarts-vue.umd.js"></script>
```

Directly use:
```alias
//app and component
<div id="app">
    <w-echarts-vue
        ...
    ></w-echarts-vue>
</div>

//component
Vue.component('w-echarts-vue', window['w-echarts-vue'])

//new
new Vue({
    el: '#app',
    data: {
        ...
    }
})
```

## 用法

元件沒有預設高度,須給尺寸(改寫自本 README〈Components〉與 `src/AppZoneWEchartsVue.vue`):

```vue
<template>
    <w-echarts-vue style="width:620px; height:300px;" :options="options"></w-echarts-vue>
</template>

<script>
import WEchartsVue from 'w-echarts-vue'

export default {
    components: { WEchartsVue },
    data: function() {
        return {
            options: {
                title: { text: 'sales' },
                xAxis: { type: 'category', data: ['a', 'b', 'c'] },
                yAxis: { type: 'value' },
                series: [{ type: 'bar', data: [5, 20, 36] }],
            },
        }
    },
}
</script>
```

## Components

| component | tag | description |
| --- | --- | --- |
| WEchartsVue | `w-echarts-vue` | Echarts chart, use `options` for [echarts settings](https://echarts.apache.org/examples/en/index.html) |

The component has no default height, remember to give it a size:
```alias
<w-echarts-vue
    style="width:620px; height:300px;"
    :options="options"
></w-echarts-vue>
```

All echarts events(`click`, `legendselectchanged`, `datazoom`, `finished`...) are forwarded:
```alias
<w-echarts-vue
    :options="options"
    @click="ev=>{console.log('click',ev)}"
    @finished="()=>{console.log('finished')}"
></w-echarts-vue>
```

Use `getChart` for accessing the inner chart instance:
```alias
//template
<w-echarts-vue
    ref="ec"
    :options="options"
></w-echarts-vue>

//chart, an instance of echarts.ECharts, returns null before initialization
let chart = this.$refs.ec.getChart()
```

### 主題與連動

元件之靜態屬性 `echarts` 為元件所用之同一份 ECharts,註冊主題、註冊地圖與跨圖表連動皆以它呼叫.使用端另行載入之 ECharts 與元件所用者不同份,對其註冊者元件讀不到:
```alias
import WEchartsVue from 'w-echarts-vue'

//theme, 註冊後以名稱指定
WEchartsVue.echarts.registerTheme('myTheme', { backgroundColor: '#123456' })

//connect, 連動 group 相同之圖表
WEchartsVue.echarts.connect('myGroup')

//template
<w-echarts-vue theme="myTheme" group="myGroup" :options="optionsA"></w-echarts-vue>
<w-echarts-vue theme="myTheme" group="myGroup" :options="optionsB"></w-echarts-vue>
```

- 以 `<script>` 載入者為 `window['w-echarts-vue'].echarts`.
- `theme` 亦可直接給主題物件(`:theme="{ backgroundColor: '#123456' }"`),不須註冊.

### 更新 options

| 使用端之改法 | 更新方式 |
| --- | --- |
| 給新物件(`this.options = {...}`) | 整體置換(`notMerge: true`),新物件沒有之系列即移除 |
| 在原物件內修改(`this.options.series[0].data.push(1)`) | 合併更新(`notMerge: false`) |
| `manualUpdate` 為 `true` | 不更新,也不走訪 `options` 之內容;由使用端以 `getChart().setOption(...)` 更新 |

- 在原物件內修改者,須為 Vue 2 偵測得到之改法:陣列之元素以 `splice` 置換(`data.splice(0, 1, 9)`,不用 `data[0] = 9`),原本沒有之鍵則整個換成新物件.
- 合併更新時,ECharts 不移除既有之系列:在原物件內刪掉 `series` 之一項後,該系列仍會顯示.要移除者擇一:改給新物件,或給 `:updateOptions="{ replaceMerge: ['series'] }"`.
- `updateOptions` 有給 `notMerge` 者,以其為準;值為 `undefined` 或 `null` 者視為未給.
- `options` 之內容使 ECharts 拋錯時(例如長條圖未給座標軸),其後變更 `options` 即以新內容重建圖表而恢復;`updateOptions` 給 `lazyUpdate: true`(於下一幀才套用)者亦同.`manualUpdate` 為 `true` 者不自動恢復:請變更 `theme` 或 `initOptions`,或以 `:key` 重新建立元件.
- `theme` 與 `initOptions` 變更時重建圖表,兩者同時變更只重建一次.
- 資料量大時(例如數萬點之 `[x, y]` 資料)建議用 `manualUpdate`;由 `true` 改為 `false` 之當下不重繪,其後變更 `options` 才自動重繪.

### 事件

- ZRender 事件以 `zr:` 前綴綁定,例如 `@zr:click`.
- 首次繪製所觸發之事件(`updated`、`rendered`,以及無動畫時之 `finished`)亦轉發,時點早於父層之 `mounted`;`updateOptions` 給 `lazyUpdate: true` 者於下一幀才繪製,故晚於父層之 `mounted`.
- 事件之處理函數收到 ECharts 之事件參數物件;`finished` 沒有參數.
- 於 `rendered`、`finished` 之處理函數內要呼叫 `getChart().setOption(...)` 者,請延至 `$nextTick`:ECharts 可能仍在處理前一次更新而略過該次呼叫.
- 掛載後增減之監聽(例如以 `v-on="listeners"` 給予,而 `listeners` 改變)隨之生效.
- `.once` 只觸發一次,圖表因 `theme` 或 `initOptions` 變更而重建後亦不再觸發.`.capture`、`.passive` 為 DOM 事件之修飾字,對元件事件無作用.

## Breaking changes

版本晚於 1.0.99:

- **沒有 `requestAnimationFrame` 之環境(例如預設之 jsdom)中,`updateOptions` 可給 `lazyUpdate: true`**:原本拋錯.使用端無須修改.

版本晚於 1.0.98:

- **`updateOptions` 給 `lazyUpdate: true` 而 `options` 之內容使 ECharts 拋錯後,其後變更 `options` 會重建圖表**:原本不重建.直接綁在 `getChart()` 所得實例上之監聽,請於重建後重新綁定,並重新取得實例.未給 `lazyUpdate` 者不變.

版本晚於 1.0.97:

- **`updateOptions` 之 `notMerge` 為 `undefined` 或 `null` 時視為未給**:原本會使新給之 `options` 物件變成合併更新,舊系列仍在.要合併更新者請給 `false`.
- **首次繪製與重建後之繪製所觸發之事件會轉發**:原本收不到 `updated`,無動畫時亦收不到 `finished`.處理函數用到父層於 `mounted` 才建立之物件者,請先判斷是否已建立;依次數計算者,請計入首次.
- **`options` 之內容使 ECharts 拋錯後,其後變更 `options` 會重建圖表**:原本多數情形下圖表不再更新,掛載時即拋錯者事件亦不轉發.直接綁在 `getChart()` 所得實例上之監聽,請於重建後重新綁定,並重新取得實例.
- **同時變更 `theme` 與 `initOptions` 只重建一次**:原本重建兩次.使用端無須修改.

版本晚於 1.0.96:

- **`manualUpdate` 由 `true` 改為 `false` 時,同時在原物件內所做之修改不重繪**:原本會重繪.請於改為 `false` 之後(`$nextTick`)再修改,或同時改給新物件.
- **在原物件內修改 `theme` 會重建圖表**:原本不生效,須改給新物件.不要重建者,請勿修改已傳入之 `theme` 物件.
- **在原物件內修改 `autoresize` 之 `throttle` 會生效**:原本仍用舊值.物件內原本沒有 `throttle` 者,請整個換成新物件.
- **`autoresize` 之 `throttle` 超過 2147483647 時視為未給,以預設 100 毫秒節流**:原本變成完全不節流.
- **`.once` 只觸發一次**:原本每次都觸發.每次都要收到者,請移除 `.once`.
- **掛載後新增之監聽會收到事件,移除者不再收到**:原本只有掛載當時之監聽有效.
- **自行呼叫 `getChart().dispose()` 後,`getChart()` 回傳 `null`**:原本仍回傳已釋放之實例.取用前請先判斷是否為 `null`.
- **`options`、`initOptions`、`updateOptions`、`loadingOptions` 未給時,元件內之值為 `{}`**:原本為 `undefined`.
- **傳入之 `loadingOptions` 不再被寫入 ECharts 之預設值**:原本會多出 `textColor` 等鍵.要取用預設值者請自行給予.

## Documentation
To view documentation or get support, visit [docs](https://yuda-lyu.github.io/w-echarts-vue/global.html).
