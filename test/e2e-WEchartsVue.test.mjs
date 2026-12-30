import assert from 'node:assert/strict'
import { createE2e, frames, getBar } from './tools/e2e-setup.mjs'


//以真瀏覽器(無頭)驗元件: 使用者以真滑鼠點擊父層頁面之按鈕、點擊圖表、改變視窗大小, 由畫布像素與畫面文字判定結果; 無像素標準圖(元件本身無版面)
//spec: src/components/WEchartsVue.vue之@vue-prop、@vue-event說明, 與README〈Components〉


describe('e2e WEchartsVue', function() {

    let e2e = createE2e('e2e-WEchartsVue')
    let c = null

    before(async function() {
        this.timeout(e2e.timeout)
        await e2e.setup()
    })

    after(function() {
        e2e.teardown()
    })

    afterEach(async function() {
        let t = c
        c = null
        if (t) {
            await t.close()
        }
    })

    //itc, 每案另斷言頁面無錯誤、警告與網路請求; 不置於afterEach, 否則一案失敗即中止其後各案
    let itc = (name, f) => {
        it(name, async function() {
            await f()
            assert.deepEqual(c.errors, [], '頁面不應有錯誤或警告')
            assert.deepEqual(c.requests, [], '頁面不應發出網路請求')
        })
    }

    let RED = '#ff0000'
    let BLUE = '#0000ff'
    let btns = '<div style="height:40px"><button v-for="(f, k) in acts" :key="k" :id="k" @click="f">{{k}}</button><span id="log">{{log.join(",")}}</span></div>'
    let click = async (id) => {
        await c.page.click(`#${id}`)
        await frames(c.page)
    }
    let color = async (i = 0, value = 3) => (await getBar(c.page, i, value)).color
    let text = () => c.page.innerText('#log')

    itc('初次繪製出長條; 給新options整體置換, 原物件內變更合併更新', async function() {
        c = await e2e.open(`<div>${btns}<w-echarts-vue ref="ec" style="width:400px;height:300px" :options="options"></w-echarts-vue></div>`, () => ({
            data: () => ({
                log: [],
                options: window.genOptions('#ff0000', ['bar', 'line']),
                acts: {
                    push: () => {
                        window.vm.options.series[0].data.splice(0, 1, 30)
                    },
                    splice: () => {
                        window.vm.options.series.splice(1, 1)
                    },
                    renew: () => {
                        window.vm.options = window.genOptions('#0000ff', ['bar'])
                    },
                },
            }),
        }))
        let types = () => c.page.evaluate(() => window.vm.$refs.ec.getChart().getOption().series.map((s) => s.type))
        assert.equal(await color(0), RED)
        assert.notEqual(await color(0, 25), RED) //值5之長條未達25
        await click('push')
        assert.equal(await color(0, 25), RED)
        await click('splice')
        assert.deepEqual(await types(), ['bar', 'line']) //合併更新不移除既有系列
        await click('renew')
        assert.deepEqual(await types(), ['bar'])
        assert.equal(await color(0), BLUE)
    })

    itc('manualUpdate為true時畫面不隨options改變, 改為false後之變更才重繪', async function() {
        c = await e2e.open(`<div>${btns}<w-echarts-vue ref="ec" style="width:400px;height:300px" :options="options" :manualUpdate="manual"></w-echarts-vue></div>`, () => ({
            data: () => ({
                log: [],
                manual: true,
                options: window.genOptions('#ff0000'),
                acts: {
                    renew: () => {
                        window.vm.options = window.genOptions('#0000ff')
                    },
                    inner: () => {
                        window.vm.options.series[0].data.splice(0, 1, 30)
                    },
                    auto: () => {
                        window.vm.manual = false
                    },
                },
            }),
        }))
        await click('renew')
        await click('inner')
        assert.equal(await color(0), RED)
        await click('auto')
        assert.equal(await color(0), RED)
        await click('renew')
        assert.equal(await color(0), BLUE)
        await click('inner')
        assert.equal(await color(0, 25), BLUE)
    })

    itc('theme物件內變更時以新主題重繪; 父層重繪給內容相同之新物件時不重建', async function() {
        c = await e2e.open(`<div>${btns}<i>{{n}}</i><w-echarts-vue ref="ec" style="width:400px;height:300px" :options="options" :theme="theme" :initOptions="{ renderer: 'canvas' }"></w-echarts-vue></div>`, () => ({
            data: () => {
                let options = window.genOptions('')
                delete options.color
                return {
                    log: [],
                    n: 0,
                    options,
                    theme: { color: ['#ff0000'] },
                    acts: {
                        theme: () => {
                            window.vm.theme.color = ['#0000ff']
                        },
                        rerender: () => {
                            window.vm.n++
                        },
                    },
                }
            },
        }))
        let id = () => c.page.evaluate(() => window.vm.$refs.ec.getChart().getId())
        let id0 = await id()
        await click('rerender')
        await click('rerender')
        assert.equal(await id(), id0)
        assert.equal(await color(0), RED)
        await click('theme')
        assert.equal(await color(0), BLUE)
        let id1 = await id()
        assert.notEqual(id1, id0)
        await frames(c.page, 5)
        assert.equal(await id(), id1)
    })

    itc('讀取中動畫於父層重繪給內容相同之新設定時不重新開始', async function() {
        c = await e2e.open(`<div>${btns}<i>{{n}}</i><w-echarts-vue ref="ec" style="width:400px;height:300px" :options="options" loading :loadingOptions="{ text: 'wait' }"></w-echarts-vue></div>`, () => ({
            data: () => ({
                log: [],
                n: 0,
                options: window.genOptions('#ff0000'),
                acts: {
                    rerender: () => {
                        window.vm.n++
                    }
                }
            }),
        }))
        let mark = () => c.page.evaluate(() => {
            let e = window.vm.$refs.ec.getChart()._loadingFX
            let old = !!e.__mark
            e.__mark = true
            return old
        })
        assert.equal(await mark(), false)
        await click('rerender')
        assert.equal(await mark(), true)
    })

    itc('視窗寬度改變時圖表隨之改變並通知onResize; 就地改throttle後以新節流執行', async function() {
        c = await e2e.open(`<div>${btns}<div ref="w" style="width:50vw;height:300px"><w-echarts-vue ref="ec" style="width:100%;height:100%" :options="options" :autoresize="ar"></w-echarts-vue></div></div>`, () => ({
            data: () => ({
                log: [],
                options: window.genOptions('#ff0000'),
                ar: {
                    throttle: 0,
                    onResize: () => {
                        window.vm.log.push(window.vm.$refs.ec.getChart().getWidth())
                    }
                },
                acts: {
                    slow: () => {
                        window.vm.ar.throttle = 2147483647
                    },
                    over: () => {
                        window.vm.ar.throttle = 2147483648
                    },
                    freeze: () => {
                        //固定時鐘並扣住其後所建之計時器, 由__advance推進, 使節流期間之長短與機器快慢無關
                        let now = Date.now()
                        let held = new Map()
                        let id = 0
                        Date.now = () => now
                        window.setTimeout = (fn, ms, ...a) => {
                            held.set(--id, { t: now + (ms || 0), run: () => fn(...a) })
                            return id
                        }
                        window.clearTimeout = (id) => {
                            held.delete(id)
                        }
                        window.__advance = (ms) => {
                            now += ms
                            held.forEach((v, k) => {
                                if (v.t <= now) {
                                    held.delete(k)
                                    v.run()
                                }
                            })
                        }
                    },
                },
            }),
        }))
        let resize = async (ws) => {
            await c.page.evaluate(() => {
                window.vm.log.splice(0)
            })
            for (let w of ws) {
                await c.page.setViewportSize({ width: w, height: 600 })
                await frames(c.page)
            }
            return await text()
        }
        assert.equal((await getBar(c.page, 0)).width, 400)
        assert.equal(await resize([780, 760, 740]), '390,380,370') //不節流, 每次皆重繪
        assert.equal((await getBar(c.page, 0)).width, 370)
        assert.equal(await color(0), RED)
        await click('slow')
        assert.equal(await resize([720, 700, 680]), '360') //節流期間只有首次
        let advance = async (ms) => {
            await c.page.evaluate((ms) => window.__advance(ms), ms)
            await frames(c.page)
            return await text()
        }
        await click('freeze')
        await click('over') //超過計時器上限, 以預設100毫秒節流; 更換後立即依目前尺寸重繪一次, 節流自此起算
        assert.equal((await getBar(c.page, 0)).width, 340)
        assert.equal(await resize([660, 640, 620, 600]), '') //節流期間不重繪
        assert.equal(await advance(99), '')
        await advance(10)
        assert.equal(await advance(10), '300') //逾100毫秒後以最終尺寸重繪一次; 期滿後偵測器另以計時器發出, 故分兩次推進
        assert.equal((await getBar(c.page, 0)).width, 300)
    })

    itc('initOptions固定一個維度時, 容器改變後該維度不變而另一維隨之改變, canvas與svg皆然', async function() {
        //spec: initOptions「即echarts.init之opts」, 其width、height為圖表尺寸
        c = await e2e.open(`<div>${btns}<div style="width:50vw;height:50vh" v-for="(io, k) in ios" :key="k"><w-echarts-vue ref="ecs" style="width:100%;height:100%" :options="options" :initOptions="io" :autoresize="{ throttle: 0, onResize: () => n[k]++ }"></w-echarts-vue></div></div>`, () => ({
            data: () => ({
                log: [],
                acts: {},
                options: window.genOptions('#ff0000'),
                n: [0, 0, 0, 0, 0],
                ios: [
                    { renderer: 'canvas', width: 200 },
                    { renderer: 'svg', width: 200 },
                    { renderer: 'canvas', height: 120 },
                    { renderer: 'svg', height: 120 },
                    { renderer: 'canvas', width: 200, height: 120 },
                ],
            }),
        }))
        //sizes, 圖表所報之尺寸與畫面上繪圖元素之尺寸
        let sizes = () => c.page.evaluate(() => window.vm.$refs.ecs.map((ec) => {
            let r = ec.$el.querySelector('canvas, svg').getBoundingClientRect()
            let chart = ec.getChart()
            return `${chart.getWidth()}x${chart.getHeight()} ${r.width}x${r.height}`
        }))
        let twice = (v) => `${v} ${v}`
        let n = () => c.page.evaluate(() => [...window.vm.n])
        assert.deepEqual(await sizes(), ['200x300', '200x300', '400x120', '400x120', '200x120'].map(twice))
        await c.page.setViewportSize({ width: 800, height: 500 }) //只改高
        await frames(c.page)
        assert.deepEqual(await sizes(), ['200x250', '200x250', '400x120', '400x120', '200x120'].map(twice))
        assert.deepEqual(await n(), [1, 1, 0, 0, 0]) //固定之維度不隨容器變化, 故該維改變時不重繪
        await c.page.setViewportSize({ width: 700, height: 500 }) //只改寬
        await frames(c.page)
        assert.deepEqual(await sizes(), ['200x250', '200x250', '350x120', '350x120', '200x120'].map(twice))
        assert.deepEqual(await n(), [1, 1, 1, 1, 0])
    })

    itc('掛載時與更新時options使echarts拋錯, 改給正確options後皆畫出, 真滑鼠點長條照常轉發', async function() {
        //spec: options「內容使echarts拋錯者, 改給正確內容後重建圖表而恢復」
        c = await e2e.open(`<div>${btns}<w-echarts-vue ref="ec" style="width:400px;height:300px" :options="options" @click="(ev) => log.push(ev.name)"></w-echarts-vue></div>`, () => ({
            data: () => {
                let genBad = () => {
                    let o = window.genOptions('#ff0000')
                    delete o.xAxis
                    return o
                }
                return {
                    log: [],
                    options: genBad(),
                    acts: {
                        bad: () => {
                            window.vm.options = genBad()
                        },
                        good: () => {
                            window.vm.options = window.genOptions('#0000ff')
                        },
                        fix: () => {
                            window.vm.$set(window.vm.options, 'xAxis', { type: 'category', data: ['a', 'b', 'c'] })
                        },
                    },
                }
            },
        }))
        //takeErrors, 取出已發生之頁面錯誤, 使itc之檢查只及於其後
        let takeErrors = () => c.errors.splice(0).filter((v) => v.includes('xAxis "0" not found')).length
        let hit = async (i) => {
            let p = await getBar(c.page, i)
            await c.page.mouse.click(p.x, p.y)
            await frames(c.page)
        }
        assert.ok(takeErrors() > 0, '掛載時應拋錯(前提)')
        await click('good')
        assert.equal(await color(0), BLUE)
        await hit(0)
        assert.equal(await text(), 'a')
        await click('bad')
        assert.ok(takeErrors() > 0, '更新時應拋錯(前提)')
        await click('fix')
        assert.equal(await color(0), RED)
        await hit(1)
        assert.equal(await text(), 'a,b')
    })

    itc('給lazyUpdate而於下一幀拋錯者, 改給正確options或於原物件內補正後皆畫出, 真滑鼠點長條照常轉發', async function() {
        //spec: updateOptions「lazyUpdate為true者於下一幀才套用」; options「內容使echarts拋錯者…重建圖表而恢復」
        c = await e2e.open(`<div>${btns}<w-echarts-vue ref="ec" style="width:400px;height:300px" :options="options" :updateOptions="{ lazyUpdate: true }" @click="(ev) => log.push(ev.name)"></w-echarts-vue></div>`, () => ({
            data: () => {
                //漸層之顏色無效: 於繪製至畫布時才拋錯
                let bad = () => ({ type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: 'nope(' }, { offset: 1, color: '#00f' }] })
                let genBad = () => {
                    let o = window.genOptions('#ff0000')
                    o.series[0].itemStyle = { color: bad() }
                    return o
                }
                return {
                    log: [],
                    options: genBad(),
                    acts: {
                        bad: () => {
                            window.vm.options = genBad()
                        },
                        good: () => {
                            window.vm.options = window.genOptions('#0000ff')
                        },
                        fix: () => {
                            window.vm.options.series[0].itemStyle.color = '#ff0000'
                        },
                    },
                }
            },
        }))
        let takeErrors = () => c.errors.splice(0).length
        let hit = async (i) => {
            let p = await getBar(c.page, i)
            await c.page.mouse.click(p.x, p.y)
            await frames(c.page)
        }
        assert.ok(takeErrors() > 0, '首次繪製時應拋錯(前提)')
        await click('good')
        takeErrors() //舊圖表於重建前之訊息
        await frames(c.page)
        assert.equal(await color(0), BLUE)
        await hit(0)
        assert.equal(await text(), 'a')
        await click('bad')
        assert.ok(takeErrors() > 0, '更新時應拋錯(前提)')
        await click('fix')
        takeErrors()
        await frames(c.page)
        assert.equal(await color(0), RED)
        await hit(1)
        assert.equal(await text(), 'a,b')
    })

    itc('給lazyUpdate而於下一幀拋錯、其後實例仍可用者, 於原物件內移除該設定後亦恢復: 不再拋錯, 移除者不留存', async function() {
        //spec: 同上(軸標籤之格式化函數拋錯; 合併更新不移除既有之鍵, 故須重建)
        c = await e2e.open(`<div>${btns}<w-echarts-vue ref="ec" style="width:400px;height:300px" :options="options" :updateOptions="{ lazyUpdate: true }"></w-echarts-vue></div>`, () => ({
            data: () => {
                let options = window.genOptions('#0000ff')
                options.xAxis.axisLabel = {
                    formatter: () => {
                        throw new Error('formatter')
                    },
                }
                return {
                    log: [],
                    options,
                    acts: {
                        fix: () => {
                            window.vm.$delete(window.vm.options.xAxis, 'axisLabel')
                        },
                    },
                }
            },
        }))
        await frames(c.page)
        assert.ok(c.errors.splice(0).some((v) => /formatter/.test(v)), '首次繪製時應拋錯(前提)')
        let id = await c.page.evaluate(() => window.vm.$refs.ec.getChart().getId())
        await click('fix')
        await frames(c.page)
        assert.deepEqual(c.errors.splice(0), [])
        assert.equal(await color(0), BLUE)
        let r = await c.page.evaluate(() => {
            let chart = window.vm.$refs.ec.getChart()
            return { id: chart.getId(), formatter: typeof chart.getOption().xAxis[0].axisLabel.formatter }
        })
        assert.equal(r.formatter === 'function', false)
        assert.notEqual(r.id, id)
    })

    itc('以元件之靜態屬性echarts註冊之主題與連動有效', async function() {
        //spec: README〈主題與連動〉
        c = await e2e.open('<div><w-echarts-vue v-for="k in ks" :key="k" :ref="k" style="width:400px;height:250px" :options="options" theme="themeForTest" group="groupForTest"></w-echarts-vue></div>', () => {
            let m = window['w-echarts-vue']
            window.ec = (m.default || m).echarts
            window.ec.registerTheme('themeForTest', { backgroundColor: '#123456' })
            window.ec.connect('groupForTest')
            return { data: () => ({ ks: ['a', 'b'], options: { ...window.genOptions('#ff0000'), dataZoom: [{ type: 'inside' }] } }) }
        })
        let r = await c.page.evaluate(() => {
            let [a, b] = ['a', 'b'].map((k) => window.vm.$refs[k][0].getChart())
            a.dispatchAction({ type: 'dataZoom', start: 20, end: 80 })
            return { ends: [a, b].map((v) => v.getOption().dataZoom[0].end), bg: a.getOption().backgroundColor, same: window.ec.getInstanceByDom(a.getDom()) === a }
        })
        assert.deepEqual(r, { ends: [80, 80], bg: '#123456', same: true })
    })

    itc('首次繪製所觸發之finished亦轉發; theme與initOptions同時改變時只重建一次', async function() {
        //spec: @vue-event「含首次繪製所觸發者」; theme「與initOptions同時變更時只重建一次」
        c = await e2e.open(`<div>${btns}<w-echarts-vue ref="ec" style="width:400px;height:300px" :options="options" :theme="theme" :initOptions="io" @finished="log.push($refs.ec.getChart().getId())"></w-echarts-vue></div>`, () => ({
            data: () => {
                let options = window.genOptions('')
                delete options.color
                return {
                    log: [],
                    options,
                    theme: { color: ['#ff0000'] },
                    io: { renderer: 'svg' },
                    acts: {
                        both: () => {
                            window.vm.theme = { color: ['#0000ff'] }
                            window.vm.io.renderer = 'canvas'
                        },
                    },
                }
            },
        }))
        let id = () => c.page.evaluate(() => window.vm.$refs.ec.getChart().getId())
        let id0 = await id()
        assert.equal(await text(), id0) //無動畫者於首次繪製當下即完成
        await click('both')
        let id1 = await id()
        assert.notEqual(id1, id0)
        assert.equal(await text(), `${id0},${id1}`)
        assert.equal(await color(0), BLUE)
    })

    itc('以真滑鼠點長條轉發click與zr:click; .once只觸發一次; 掛載後增減之監聽生效', async function() {
        c = await e2e.open(`<div>${btns}<w-echarts-vue ref="ec" style="width:400px;height:300px" :options="options" v-on="on" @click.once="(ev) => log.push('once-' + ev.name)"></w-echarts-vue></div>`, () => ({
            data: () => ({
                log: [],
                options: window.genOptions('#ff0000'),
                on: { 'click': (ev) => window.vm.log.push(`click-${ev.name}`), 'zr:click': () => window.vm.log.push('zr') },
                acts: {
                    swap: () => {
                        window.vm.on = { 'mousedown': (ev) => window.vm.log.push(`down-${ev.name}`) }
                    },
                    clear: () => {
                        window.vm.log = []
                    },
                },
            }),
        }))
        let hit = async (i) => {
            let p = await getBar(c.page, i)
            await c.page.mouse.click(p.x, p.y)
            await frames(c.page)
        }
        await hit(0)
        assert.deepEqual((await text()).split(',').sort(), ['click-a', 'once-a', 'zr'])
        await click('clear')
        await hit(1)
        assert.deepEqual((await text()).split(',').sort(), ['click-b', 'zr'])
        await click('swap')
        await click('clear')
        await hit(2)
        assert.equal(await text(), 'down-c')
    })

    itc('外部自行dispose後, 改變options與容器尺寸皆不產生錯誤', async function() {
        c = await e2e.open(`<div>${btns}<div style="width:50vw;height:300px"><w-echarts-vue ref="ec" style="width:100%;height:100%" :options="options"></w-echarts-vue></div></div>`, () => ({
            data: () => ({
                log: [],
                options: window.genOptions('#ff0000'),
                acts: {
                    dispose: () => {
                        window.vm.$refs.ec.getChart().dispose()
                    },
                    renew: () => {
                        window.vm.options = window.genOptions('#0000ff')
                    },
                },
            }),
        }))
        await click('dispose')
        assert.equal(await getBar(c.page, 0), null)
        await click('renew')
        await c.page.setViewportSize({ width: 700, height: 600 })
        await frames(c.page, 5)
        assert.equal(await getBar(c.page, 0), null)
    })

    itc('卸載後釋放圖表, 不留監聽、觀察器、計時器與持續之影格', async function() {
        c = await e2e.open(`<div>${btns}<w-echarts-vue ref="ec" v-if="show" style="width:400px;height:300px" :options="options" loading @click="() => {}" @zr:mousemove="() => {}"></w-echarts-vue></div>`, () => ({
            data: () => ({
                log: [],
                show: false,
                options: window.genOptions('#ff0000'),
                acts: {
                    toggle: () => {
                        window.vm.show = !window.vm.show
                    }
                },
            }),
        }))
        let count = () => c.page.evaluate(() => window.__count())
        let n0 = await count()
        for (let i = 0; i < 2; i++) {
            await click('toggle')
            let p = await getBar(c.page, 0)
            await c.page.mouse.move(p.x, p.y)
            await frames(c.page)
            let n1 = await count()
            assert.ok(n1.observer > n0.observer, '掛載期間應有尺寸觀察器(對照)')
            await c.page.evaluate(() => {
                window.__chart = window.vm.$refs.ec.getChart()
            })
            await click('toggle')
            assert.equal(await c.page.evaluate(() => window.__chart.isDisposed()), true)
            await c.page.waitForFunction((n0) => {
                let n = window.__count()
                return Object.keys(n0).every((k) => n[k] <= n0[k])
            }, n0)
        }
        //影格: 卸載後不再有程式要求影格
        let d = await c.page.evaluate(() => new Promise((resolve) => {
            let f0 = window.__live.frames
            setTimeout(() => resolve(window.__live.frames - f0), 200)
        }))
        assert.equal(d, 0)
        assert.equal(await c.page.evaluate(() => document.querySelectorAll('canvas').length), 0)
    })

})
