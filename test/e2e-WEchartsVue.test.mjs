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
        await click('over') //超過計時器上限, 以預設100毫秒節流, 最終尺寸必到達
        await resize([660, 640, 620, 600])
        await c.page.waitForFunction(() => window.vm.$refs.ec.getChart().getWidth() === 300)
        let n = (await text()).split(',').length
        assert.ok(n < 5, `應有節流, 實際重繪${n}次`)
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
