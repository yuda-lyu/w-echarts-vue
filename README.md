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

## Documentation
To view documentation or get support, visit [docs](https://yuda-lyu.github.io/w-echarts-vue/global.html).
