import fs from 'node:fs'
import path from 'node:path'
import module from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parse, compileTemplate } from 'vue/compiler-sfc'


//於node載入WEchartsVue.vue並以真Vue掛載, 供單元測試驗父層改變prop與監聽時之行為(不起瀏覽器, 不需建置)
//- echarts為真套件, 以其伺服端繪製模式(svg, ssr)執行; 各方法之呼叫另記錄於records
//- 比真瀏覽器少: ①echarts-gl(載入需瀏覽器全域) ②v-domresize之偵測(以只記錄指令值之替身取代) ③實際繪製與滑鼠事件; 此三者由e2e-WEchartsVue.test.mjs走真的


let root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
let KEY = '__wEchartsVueTestRecords'


//cvVue, 將單檔元件轉為ESM原始碼, 樣式不處理
function cvVue(fp) {
    let source = fs.readFileSync(fp, 'utf8')
    let d = parse({ source, filename: fp })
    let t = compileTemplate({ source: d.template.content, filename: fp })
    if (t.errors.length > 0) {
        throw new Error(`can not compile template of ${fp}: ${t.errors.join('; ')}`)
    }
    if (d.script.content.split('export default {').length !== 2) {
        throw new Error(`can not find the only one "export default {" in ${fp}`)
    }
    let script = d.script.content.replace('export default {', () => 'const __cmp = {')
    return `${script}\n${t.code}\n__cmp.render = render\n__cmp.staticRenderFns = staticRenderFns\nexport default __cmp\n`
}


//srcEcharts, 取代src/js/iniEcharts.mjs: 真echarts但不含echarts-gl, 記錄每個實例與其方法呼叫
let srcEcharts = `
import * as echarts from 'echarts'
let wrap = (o, names, calls, pre) => {
    for (let name of names) {
        let f = o[name]
        o[name] = function(...args) {
            calls.push({ name: pre + name, args })
            return f.apply(this, args)
        }
    }
}
export default () => ({
    ...echarts,
    init: (el, theme, opts) => {
        //無容器可量測, 未指定或指定為'auto'之維度以400x300代之
        let size = (v, def) => (v == null || v === 'auto' ? def : v)
        let chart = echarts.init(null, theme, { ...opts, width: size(opts.width, 400), height: size(opts.height, 300), renderer: 'svg', ssr: true })
        let calls = []
        wrap(chart, ['setOption', 'on', 'off', 'showLoading', 'hideLoading', 'resize', 'dispose'], calls, '')
        wrap(chart.getZr(), ['on', 'off', 'flush'], calls, 'zr.')
        globalThis.${KEY}.push({ el, theme, opts, chart, calls })
        return chart
    },
})
`


//srcDomResize, 取代w-component-vue之domResize: 只將指令值記於元素
let srcDomResize = `
let set = (el, binding) => {
    el.resizeValue = binding.value
}
export default () => ({ bind: set, componentUpdated: set })
`


//El, 供Vue建立與更新節點之最小元素
class El {
    constructor(tag) {
        this.tagName = String(tag).toUpperCase()
        this.childNodes = []
        this.parentNode = null
        this.attrs = {}
        this.style = {}
    }

    get nextSibling() {
        let cs = this.parentNode ? this.parentNode.childNodes : []
        return cs[cs.indexOf(this) + 1] || null
    }

    insertBefore(c, ref) {
        c.parentNode = this
        this.childNodes.splice(ref ? this.childNodes.indexOf(ref) : this.childNodes.length, 0, c)
    }

    appendChild(c) {
        this.insertBefore(c, null)
    }

    removeChild(c) {
        this.childNodes.splice(this.childNodes.indexOf(c), 1)
        c.parentNode = null
    }

    setAttribute(k, v) {
        this.attrs[k] = v
    }

    removeAttribute(k) {
        delete this.attrs[k]
    }

    addEventListener() {}
    removeEventListener() {}

    //getContext, echarts以canvas量測文字寬, 回傳null時改用其內建之估算
    getContext() {
        return null
    }
}


/**
 * 載入Vue與WEchartsVue元件, 使用後須呼叫restore還原全域與模組掛鉤
 *
 * @returns {Promise} 回傳Promise，resolve回傳物件{Vue,Cmp,records,mount,restore}，Cmp為元件，records為依建立順序之圖表紀錄{el,theme,opts,chart,calls}，
 * mount(data, genProps, genOn)以data為父層資料掛載元件並回傳{vm,ec}，genProps、genOn收到父層資料，回傳傳入元件之props與監聽
 */
async function loadVue() {

    //globals, Vue於載入時判斷是否為瀏覽器, 故須先給予
    let document = {
        createElement: (tag) => new El(tag),
        createTextNode: () => new El('#text'),
        createComment: () => new El('#comment'),
        documentElement: new El('html'),
    }
    let gs = {
        document,
        window: { document, navigator: { userAgent: 'Node.js' }, addEventListener() {}, removeEventListener() {} },
        [KEY]: [],
    }
    let olds = {}
    for (let k of Object.keys(gs)) {
        olds[k] = Object.getOwnPropertyDescriptor(globalThis, k)
        Object.defineProperty(globalThis, k, { value: gs[k], configurable: true, writable: true })
    }

    //hooks
    let hooks = module.registerHooks({
        load(url, context, nextLoad) {
            let p = url.startsWith('file:') ? new URL(url).pathname : ''
            let source = null
            if (p.endsWith('.vue')) {
                source = cvVue(fileURLToPath(url))
            }
            else if (p.endsWith('/src/js/iniEcharts.mjs')) {
                source = srcEcharts
            }
            else if (p.endsWith('/w-component-vue/src/js/domResize.mjs')) {
                source = srcDomResize
            }
            if (source === null) {
                return nextLoad(url, context)
            }
            return { format: 'module', source, shortCircuit: true }
        },
    })

    let restore = () => {
        hooks.deregister()
        for (let k of Object.keys(gs)) {
            if (olds[k]) {
                Object.defineProperty(globalThis, k, olds[k])
            }
            else {
                delete globalThis[k]
            }
        }
    }

    try {
        let Vue = (await import('vue')).default
        Vue.config.productionTip = false
        Vue.config.devtools = false
        let fp = path.join(root, 'src', 'components', 'WEchartsVue.vue')
        let Cmp = (await import(pathToFileURL(fp).href)).default
        gs.window.requestAnimationFrame = (f) => setTimeout(f, 16) //載入echarts之後才給: 其於node以16毫秒之計時器代替幀, 同時長之計時器依登記順序執行, 故先後同瀏覽器
        let mount = (data, genProps, genOn = () => ({})) => {
            let vm = new Vue({
                data: () => data,
                render(h) {
                    return h('div', [h(Cmp, { ref: 'ec', props: genProps(this), on: genOn(this) })])
                },
            }).$mount()
            return { vm, ec: vm.$refs.ec }
        }
        return { Vue, Cmp, records: globalThis[KEY], mount, restore }
    }
    catch (err) {
        restore()
        throw err
    }
}


export default loadVue
