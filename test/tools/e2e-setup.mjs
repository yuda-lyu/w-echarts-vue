import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import wpw from 'w-playwright'
import rollupFiles from 'w-package-tools/src/rollupFiles.mjs'


//e2e-setup: 真瀏覽器(無頭)測試之編譯、啟動與開頁
//- 元件由現行src以rollup編譯至test/_tmp/<代號>/, 不依賴./dist; 環境變數E2E_SRC_DIR可改指他版src, 供確認測試於修正前會失敗
//- 與發布之打包檔不同處: echarts與echarts-gl不併入元件, 改以其套件內同版之瀏覽器檔載入(併入時編譯須逾1GB記憶體與10餘秒); 併入後能否載入由發布之建置流程負責
//- 頁面以setContent載入本機檔案, 不起伺服器故不占埠; 頁面之一切網路請求皆攔下並記錄, 測試不連網


let root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')


//buildComponent, 編譯元件, 回傳umd檔之路徑
async function buildComponent(fdTar) {
    await rollupFiles({
        fns: 'WEchartsVue.vue',
        fdSrc: path.join(path.resolve(process.env.E2E_SRC_DIR || path.join(root, 'src')), 'components'),
        fdTar,
        format: 'umd',
        nameDistType: 'kebabCase',
        globals: { 'vue': 'Vue', 'echarts': 'echarts', 'echarts-gl': 'echarts-gl' },
        external: ['vue', 'echarts', 'echarts-gl'],
        targets: 'new',
        bMinify: false,
        bSourcemap: false,
        bLog: false,
    })
    let fp = path.join(fdTar, 'w-echarts-vue.umd.js')
    if (!fs.existsSync(fp)) {
        throw new Error(`編譯元件失敗, 找不到${fp}`)
    }
    return fp
}


//trackResource, 於載入各套件前注入頁面: 記錄仍存活之監聽、計時器、觀察器, 供比較掛載前與卸載後
function trackResource() {
    let live = { listener: new Map(), timer: new Set(), observer: new Set(), frames: 0 }
    window.__live = live

    //listener, 以對象、類型、函數、capture識別
    let keyOf = (type, fn, opt) => `${type}|${!!(opt && typeof opt === 'object' ? opt.capture : opt)}`
    let P = EventTarget.prototype
    let { addEventListener, removeEventListener } = P
    P.addEventListener = function(type, fn, opt) {
        if (fn) {
            let t = this || window
            let m = live.listener.get(t) || new Map()
            live.listener.set(t, m)
            let k = keyOf(type, fn, opt)
            m.set(k, (m.get(k) || new Set()).add(fn))
        }
        return addEventListener.call(this, type, fn, opt)
    }
    P.removeEventListener = function(type, fn, opt) {
        let m = live.listener.get(this || window)
        let s = m && m.get(keyOf(type, fn, opt))
        if (s) {
            s.delete(fn)
        }
        return removeEventListener.call(this, type, fn, opt)
    }

    //timer
    let { setTimeout: st, clearTimeout: ct, setInterval: si, clearInterval: ci } = window
    window.setTimeout = (fn, ms, ...a) => {
        let id = st(() => {
            live.timer.delete(id)
            fn(...a)
        }, ms)
        live.timer.add(id)
        return id
    }
    window.setInterval = (fn, ms, ...a) => {
        let id = si(fn, ms, ...a)
        live.timer.add(id)
        return id
    }
    window.clearTimeout = (id) => {
        live.timer.delete(id)
        ct(id)
    }
    window.clearInterval = (id) => {
        live.timer.delete(id)
        ci(id)
    }

    //frames, 累計要求之影格數
    let raf = window.requestAnimationFrame
    window.requestAnimationFrame = (fn) => {
        live.frames++
        return raf.call(window, fn)
    }

    //observer
    for (let name of ['ResizeObserver', 'MutationObserver', 'IntersectionObserver']) {
        let C = window[name]
        window[name] = class extends C {
            observe(...a) {
                live.observer.add(this)
                return super.observe(...a)
            }

            disconnect() {
                live.observer.delete(this)
                return super.disconnect()
            }
        }
    }

    //只計頁面共用對象(window、document、body)上之監聽, 圖表自身元素之監聽隨元素移除
    window.__count = () => {
        let listener = 0
        for (let t of [window, document, document.documentElement, document.body]) {
            let m = live.listener.get(t)
            if (m) {
                m.forEach((s) => {
                    listener += s.size
                })
            }
        }
        return { listener, timer: live.timer.size, observer: live.observer.size }
    }
}


/**
 * 建立e2e測試之執行環境
 *
 * @param {String} name 輸入代號字串，中介資料置於test/_tmp/<代號>/
 * @returns {Object} 回傳物件{timeout,setup,teardown,open}，setup編譯元件，teardown刪除中介資料，
 * open(template,data,methods)以全新瀏覽器開啟宿主頁並掛載父層元件，回傳{page,errors,requests,close}
 */
function createE2e(name) {
    let fd = path.join(root, 'test', '_tmp', name)
    let fpUmd = ''

    //setup, 先啟動一次瀏覽器, 使缺檔時之安裝發生於before而不占各案之時限
    let setup = async () => {
        let browser = await wpw.launchChromium({ headless: true, autoInstall: true })
        await browser.close()
        fpUmd = await buildComponent(fd)
    }

    let teardown = () => {
        fs.rmSync(fd, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 })
        try {
            fs.rmdirSync(path.dirname(fd))
        }
        catch (err) {} //尚有其他測試檔之中介資料時保留
    }

    //父層元件之資料與方法以原始碼字串傳入頁面執行, 使其函數於頁面內建立
    let open = async (template, setupInPage) => {
        let browser = await wpw.launchChromium({ headless: true })
        let page = await browser.newPage({ viewport: { width: 800, height: 600 } })
        let errors = []
        let requests = []
        await page.route('**/*', (route) => {
            requests.push(route.request().url())
            return route.abort()
        })
        page.on('pageerror', (err) => {
            errors.push(`pageerror: ${err.message}`)
        })
        page.on('console', (m) => {
            if (m.type() === 'error' || m.type() === 'warning') {
                errors.push(`${m.type()}: ${m.text().split('\n')[0]}`)
            }
        })
        await page.setContent('<!doctype html><html><body style="margin:0"><div id="app"></div></body></html>')
        await page.evaluate(`(${trackResource.toString()})()`)
        for (let rel of ['vue/dist/vue.js', 'echarts/dist/echarts.js', 'echarts-gl/dist/echarts-gl.js']) {
            await page.addScriptTag({ path: path.join(root, 'node_modules', rel) })
        }
        await page.addScriptTag({ path: fpUmd })
        await page.evaluate((template) => {
            let Vue = window.Vue
            Vue.config.productionTip = false
            Vue.config.devtools = false
            let m = window['w-echarts-vue']
            Vue.component('w-echarts-vue', m.default || m)

            //genOptions, 三根長條(值5、20、36), 座標軸範圍固定且無動畫, 供以像素判斷
            window.genOptions = (color, types = ['bar']) => ({
                animation: false,
                color: [color, '#00aa00'],
                grid: { left: 40, right: 20, top: 20, bottom: 30 },
                xAxis: { type: 'category', data: ['a', 'b', 'c'] },
                yAxis: { type: 'value', min: 0, max: 40 },
                series: types.map((type, i) => ({ type, name: `s${i}`, data: [5, 20, 36] })),
            })
            window.mountHost = (opt) => {
                window.vm = new Vue({ el: '#app', template, ...opt })
            }
        }, template)
        try {
            await page.evaluate(`mountHost((${setupInPage.toString()})())`)
            await frames(page)
        }
        catch (err) {
            await browser.close() //呼叫端取不到close, 不關閉則測試行程不結束
            throw err
        }
        return { page, errors, requests, close: () => browser.close() }
    }

    return { timeout: wpw.LAUNCH_HOOK_TIMEOUT_MS, setup, teardown, open }
}


//frames, 等候頁面繪製數個影格
async function frames(page, n = 3) {
    await page.evaluate((n) => new Promise((resolve) => {
        let f = () => {
            if (n-- <= 0) {
                resolve()
                return
            }
            requestAnimationFrame(f)
        }
        f()
    }), n)
}


//getBar, 取得第i類別長條內某數值處之頁面座標與畫布上之顏色, 圖表不存在時為null
async function getBar(page, i, value = 3) {
    return await page.evaluate(([i, value]) => {
        let ec = window.vm.$refs.ec
        let chart = ec && ec.getChart()
        if (!chart) {
            return null
        }
        let [x, y] = chart.convertToPixel({ gridIndex: 0 }, [i, value])
        let cv = ec.$el.querySelector('canvas')
        let r = cv.getBoundingClientRect()
        let k = cv.width / r.width
        let one = document.createElement('canvas') //先轉繪至1x1畫布再讀, 直接多次讀取圖表畫布者瀏覽器會發出警告
        one.width = 1
        one.height = 1
        let ctx = one.getContext('2d')
        ctx.drawImage(cv, Math.round(x * k), Math.round(y * k), 1, 1, 0, 0, 1, 1)
        let d = ctx.getImageData(0, 0, 1, 1).data
        let hex = d[3] === 0 ? '' : '#' + Array.from(d).slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('')
        return { x: r.left + x, y: r.top + y, color: hex, width: r.width, height: r.height }
    }, [i, value])
}


export {
    createE2e,
    frames,
    getBar
}
