import assert from 'node:assert/strict'
import loadVue from './tools/loadVue.mjs'


//以真Vue與真echarts(伺服端繪製模式)掛載元件, 驗父層改變prop與監聽時元件對圖表之操作; 真瀏覽器之繪製、尺寸偵測與滑鼠事件見e2e-WEchartsVue.test.mjs
//spec: src/components/WEchartsVue.vue之@vue-prop、@vue-event說明, 與README〈Components〉


describe('WEchartsVue', function() {

    let env = null
    let vms = []
    let warns = []
    let errors = []
    let olds = {}

    before(async function() {
        env = await loadVue()
        env.Vue.config.errorHandler = (err) => {
            errors.push(err.message)
        }
    })

    after(function() {
        if (env) {
            env.restore()
        }
    })

    beforeEach(function() {
        env.records.length = 0
        warns = []
        errors = []
        for (let k of ['warn', 'error']) {
            olds[k] = console[k]
            console[k] = (...args) => {
                warns.push(args.map(String).join(' '))
            }
        }
    })

    afterEach(function() {
        for (let k of Object.keys(olds)) {
            console[k] = olds[k]
        }
        vms.forEach((vm) => vm.$destroy())
        vms = []
    })

    //itc, 每案另斷言無Vue所處理之錯誤與主控台訊息; 不置於afterEach, 否則一案失敗即中止其後各案
    let itc = (name, f) => {
        it(name, async function() {
            await f()
            assert.deepEqual(errors, [], '不應有Vue處理之錯誤')
            assert.deepEqual(warns, [], '不應有主控台警告或錯誤')
        })
    }

    //same, 比對是否為同一物件; 圖表、元素、元件互相參照, 以assert.equal比對而不相等時會展開整個物件產生差異文字而耗盡記憶體
    let same = (a, b, msg = '應為同一物件') => {
        assert.ok(a === b, msg)
    }

    let genOptions = (types = ['bar']) => ({
        xAxis: { type: 'category', data: ['a', 'b', 'c'] },
        yAxis: { type: 'value' },
        series: types.map((type, i) => ({ type, name: `s${i}`, data: [5, 20, 36] })),
    })

    //mount, 掛載後清空呼叫紀錄, 只留其後之呼叫; last為最新圖表之紀錄
    let mount = (data, genProps, genOn, keep = false) => {
        let r = env.mount(data, genProps, genOn)
        vms.push(r.vm)
        if (!keep) {
            last().calls.length = 0
        }
        return r
    }
    let last = () => env.records[env.records.length - 1]
    let argsOf = (name, rec = last()) => rec.calls.filter((c) => c.name === name).map((c) => c.args)
    let namesOf = (rec = last()) => rec.calls.map((c) => c.name)

    describe('預設值', function() {

        itc('options、initOptions、updateOptions、loadingOptions未給時為{}, 且各元件各自一份', function() {
            //spec: 各prop之「預設{}」
            let a = mount({}, () => ({})).ec
            let b = mount({}, () => ({})).ec
            for (let k of ['options', 'initOptions', 'updateOptions', 'loadingOptions']) {
                assert.deepEqual(a[k], {}, k)
                assert.ok(a[k] !== b[k], k)
            }
            assert.equal(a.theme, '')
            assert.equal(a.group, '')
            assert.equal(a.manualUpdate, false)
            assert.equal(a.loading, false)
            assert.equal(a.autoresize, true)
        })

        itc('initOptions由未給改為{}時不重建', async function() {
            //spec: initOptions「預設{}」「內容相同之新物件不視為變更」
            let { vm, ec } = mount({ io: undefined }, (d) => ({ initOptions: d.io }))
            let chart = ec.getChart()
            vm.io = {}
            await vm.$nextTick()
            same(ec.getChart(), chart)
            assert.equal(env.records.length, 1)
        })

        itc('loadingOptions未給時顯示讀取中後仍為{}', function() {
            //spec: loadingOptions「預設{}」
            let { ec } = mount({}, () => ({ loading: true }))
            assert.deepEqual(ec.loadingOptions, {}) //直接比對, 展開後才比者於undefined時亦為{}
        })

    })

    describe('靜態屬性echarts', function() {
        //spec: README〈主題與連動〉「以 WEchartsVue.echarts 註冊者, 元件讀得到」

        itc('為元件所用之同一份: 以其registerTheme註冊之主題名稱可供theme使用, 以其connect連動group相同之圖表', async function() {
            let { echarts } = env.Cmp
            echarts.registerTheme('themeForTest', { backgroundColor: '#123456' })
            let { vm } = mount({ o: genOptions() }, (d) => ({ options: { ...d.o, dataZoom: [{ type: 'inside' }] }, theme: 'themeForTest', group: 'groupForTest' }))
            let a = last().chart
            mount({ o: genOptions() }, (d) => ({ options: { ...d.o, dataZoom: [{ type: 'inside' }] }, group: 'groupForTest' }))
            let b = last().chart
            assert.equal(a.getOption().backgroundColor, '#123456')
            echarts.connect('groupForTest')
            try {
                a.dispatchAction({ type: 'dataZoom', start: 20, end: 80 })
                await vm.$nextTick()
                assert.deepEqual([a, b].map((c) => c.getOption().dataZoom[0].end), [80, 80])
            }
            finally {
                echarts.disconnect('groupForTest')
            }
            //以其init建立者亦列入紀錄, 即為元件所用之init
            let n = env.records.length
            echarts.init(null, null, {}).dispose()
            assert.equal(env.records.length, n + 1)
        })

    })

    describe('建立', function() {

        itc('以theme、initOptions建立, 並套用options、updateOptions、group與讀取中動畫', function() {
            let o = genOptions()
            let io = { locale: 'EN' }
            let uo = { lazyUpdate: false }
            let { ec } = mount({}, () => ({ options: o, theme: 'dark', initOptions: io, updateOptions: uo, group: 'g1', loading: true, loadingOptions: { text: 'wait' } }), undefined, true)
            let r = last()
            same(r.el, ec.$refs.$self)
            assert.equal(r.theme, 'dark')
            same(r.opts, io)
            assert.equal(argsOf('setOption').length, 1)
            same(argsOf('setOption')[0][0], o)
            same(argsOf('setOption')[0][1], uo)
            assert.equal(r.chart.group, 'g1')
            assert.equal(argsOf('showLoading').length, 1)
            assert.equal(argsOf('showLoading')[0][0], 'default')
            assert.equal(argsOf('showLoading')[0][1].text, 'wait')
            same(ec.getChart(), r.chart)
        })

        itc('prop給null時以空設定建立', function() {
            mount({}, () => ({ options: null, initOptions: null, updateOptions: null, loadingOptions: null, loading: true }), undefined, true)
            assert.deepEqual(argsOf('setOption')[0], [{}, {}])
            assert.deepEqual(last().opts, {})
            assert.equal(last().theme, null)
            assert.equal(argsOf('showLoading').length, 1)
        })

    })

    describe('options', function() {

        itc('給新物件時整體置換, 只更新一次', async function() {
            //spec: options「給予新物件(參照改變)採整體置換(notMerge)」
            let { vm, ec } = mount({ o: genOptions(['bar', 'line']) }, (d) => ({ options: d.o }))
            vm.o = genOptions(['line'])
            await vm.$nextTick()
            assert.equal(argsOf('setOption').length, 1)
            same(argsOf('setOption')[0][0], vm.o)
            assert.deepEqual(argsOf('setOption')[0][1], { notMerge: true })
            assert.deepEqual(ec.getChart().getOption().series.map((s) => s.type), ['line'])
        })

        itc('原物件內變更時合併更新, 含深層變更與新增第一層之鍵, 各只更新一次', async function() {
            //spec: options「原物件內變更(mutation)採合併更新」
            let { vm, ec } = mount({ o: genOptions() }, (d) => ({ options: d.o }))
            vm.o.series[0].data.push(50)
            await vm.$nextTick()
            assert.deepEqual(argsOf('setOption').map((v) => v[1]), [{ notMerge: false }])
            assert.deepEqual(ec.getChart().getOption().series[0].data, [5, 20, 36, 50])
            vm.$set(vm.o, 'title', { text: 't1' })
            await vm.$nextTick()
            assert.deepEqual(argsOf('setOption').map((v) => v[1]), [{ notMerge: false }, { notMerge: false }])
            assert.equal(ec.getChart().getOption().title[0].text, 't1')
        })

        itc('原物件內刪減series: 合併更新時舊系列仍在, updateOptions給replaceMerge或notMerge, 或改給新物件時移除', async function() {
            //spec: options「於原物件內刪減series者舊系列仍會顯示, 須改給新物件, 或以updateOptions給{replaceMerge:['series']}」
            let types = async (uo) => {
                let { vm, ec } = mount({ o: genOptions(['bar', 'line']) }, (d) => ({ options: d.o, updateOptions: uo }))
                vm.o.series.splice(1, 1)
                await vm.$nextTick()
                let r = [ec.getChart().getOption().series.map((s) => s.type)]
                vm.o = genOptions(['bar'])
                await vm.$nextTick()
                r.push(ec.getChart().getOption().series.map((s) => s.type))
                return r
            }
            assert.deepEqual(await types(undefined), [['bar', 'line'], ['bar']])
            assert.deepEqual(await types(null), [['bar', 'line'], ['bar']])
            assert.deepEqual(await types({ replaceMerge: ['series'] }), [['bar'], ['bar']])
            assert.deepEqual(await types({ notMerge: true }), [['bar'], ['bar']])
        })

        itc('updateOptions之notMerge優先於依變更方式所得者', async function() {
            let { vm } = mount({ o: genOptions() }, (d) => ({ options: d.o, updateOptions: { notMerge: false, silent: true } }))
            vm.o = genOptions(['line'])
            await vm.$nextTick()
            assert.deepEqual(argsOf('setOption').map((v) => v[1]), [{ notMerge: false, silent: true }])
        })

        itc('updateOptions之notMerge為undefined或null時視為未給, 其餘鍵原樣傳入', async function() {
            //spec: updateOptions「notMerge為undefined或null者視為未給」; options「給予新物件(參照改變)採整體置換(notMerge)」
            for (let v of [undefined, null]) {
                let uo = { notMerge: v, silent: true, replaceMerge: undefined }
                let { vm, ec } = mount({ o: genOptions(['bar', 'line']) }, (d) => ({ options: d.o, updateOptions: uo }))
                vm.o = genOptions(['bar'])
                await vm.$nextTick()
                assert.deepEqual(ec.getChart().getOption().series.map((s) => s.type), ['bar'])
                vm.o.series[0].data.push(50)
                await vm.$nextTick()
                assert.deepEqual(argsOf('setOption').map((v) => v[1]), [true, false].map((notMerge) => ({ notMerge, silent: true, replaceMerge: undefined })))
                assert.deepEqual(uo, { notMerge: v, silent: true, replaceMerge: undefined }) //不寫入傳入之物件
            }
        })

        itc('改為null時清空圖表', async function() {
            let { vm, ec } = mount({ o: genOptions() }, (d) => ({ options: d.o }))
            vm.o = null
            await vm.$nextTick()
            assert.deepEqual(argsOf('setOption').map((v) => [Object.keys(v[0]), v[1]]), [[[], { notMerge: true }]])
            assert.deepEqual(ec.getChart().getOption().series, [])
        })

    })

    describe('setOption拋錯後之恢復', function() {
        //spec: options「內容使echarts拋錯者, 改給正確內容後重建圖表而恢復」

        //genBad, 缺座標軸, echarts於setOption時同步拋錯, 且其後於同一實例之setOption皆被略過
        let genBad = () => ({ series: [{ type: 'bar', name: 's0', data: [5, 20, 36] }] })
        let MSG = 'xAxis "0" not found'

        //takeErrors, 取出並清空已發生之錯誤, 使itc之檢查只及於其後
        let takeErrors = () => errors.splice(0)

        let typesOf = (ec) => ec.getChart().getOption().series.map((s) => s.type)

        itc('對照: echarts於setOption拋錯後, 同一實例之其後setOption不生效', function() {
            mount({}, () => ({ options: genBad() }))
            assert.deepEqual(takeErrors(), [MSG])
            last().chart.setOption(genOptions())
            assert.deepEqual(last().chart.getOption().series, [])
            assert.equal(warns.splice(0).length, 1) //echarts自身之訊息
        })

        itc('掛載時拋錯, 其後增減監聽不產生錯誤, 改給正確options後畫出且事件照常轉發', async function() {
            let log = []
            let { vm, ec } = mount({ o: genBad(), on: { 'click': () => log.push('c') } }, (d) => ({ options: d.o }), (d) => ({ ...d.on }))
            let old = last()
            assert.deepEqual(takeErrors(), [MSG])
            vm.on = { 'click': () => log.push('c'), 'zr:click': () => log.push('z') }
            await vm.$nextTick()
            vm.o = genOptions(['line'])
            await vm.$nextTick()
            assert.equal(env.records.length, 2)
            assert.equal(old.chart.isDisposed(), true)
            assert.deepEqual(typesOf(ec), ['line'])
            ec.getChart().trigger('click', {})
            ec.getChart().getZr().trigger('click', {})
            assert.deepEqual(log, ['c', 'z'])
        })

        itc('更新時拋錯, 於原物件內補正後恢復, 只重建一次, 其後之更新不再重建', async function() {
            let log = []
            let { vm, ec } = mount({ o: genOptions() }, (d) => ({ options: d.o, group: 'g1', loading: true }), () => ({ 'click': () => log.push('c') }))
            vm.o = genBad()
            await vm.$nextTick()
            assert.deepEqual(takeErrors(), [MSG])
            assert.equal(env.records.length, 1)
            let { xAxis, yAxis } = genOptions()
            vm.$set(vm.o, 'yAxis', yAxis)
            vm.$set(vm.o, 'xAxis', xAxis)
            await vm.$nextTick()
            assert.equal(env.records.length, 2)
            assert.deepEqual(typesOf(ec), ['bar'])
            assert.equal(argsOf('showLoading').length, 1)
            assert.equal(ec.getChart().group, 'g1')
            ec.getChart().trigger('click', {})
            assert.deepEqual(log, ['c'])
            vm.o.series[0].data.push(50)
            await vm.$nextTick()
            vm.o = genOptions(['line'])
            await vm.$nextTick()
            assert.equal(env.records.length, 2)
            assert.deepEqual(argsOf('setOption').map((v) => v[1]), [{}, { notMerge: false }, { notMerge: true }])
        })

        itc('連續給錯誤之options時每次皆拋錯, 其後仍可恢復', async function() {
            let { vm, ec } = mount({ o: genBad() }, (d) => ({ options: d.o }))
            for (let i = 0; i < 3; i++) {
                assert.deepEqual(takeErrors(), [MSG])
                vm.o = genBad()
                await vm.$nextTick()
            }
            assert.deepEqual(takeErrors(), [MSG])
            assert.deepEqual(env.records.map((r) => !!r.chart.isDisposed()), [true, true, true, false])
            vm.o = genOptions()
            await vm.$nextTick()
            assert.deepEqual(typesOf(ec), ['bar'])
        })

        itc('重建時拋錯, 新圖表之事件仍綁定, 不沿用舊圖表之登記', async function() {
            let log = []
            let { vm, ec } = mount({ o: genBad(), t: '' }, (d) => ({ options: d.o, theme: d.t }), () => ({ 'click': () => log.push('c'), 'zr:click': () => log.push('z') }))
            vm.t = 'dark'
            await vm.$nextTick()
            assert.deepEqual(takeErrors(), [MSG, MSG])
            assert.equal(env.records.length, 2)
            assert.deepEqual([argsOf('on').map((v) => v[0]), argsOf('zr.on').filter((v) => v[0] === 'click').length], [['click'], 1])
            ec.getChart().trigger('click', {})
            ec.getChart().getZr().trigger('click', {})
            assert.deepEqual(log, ['c', 'z'])
        })

        itc('拋錯後同時改options與theme, 只重建一次', async function() {
            let { vm, ec } = mount({ o: genBad(), t: '' }, (d) => ({ options: d.o, theme: d.t }))
            takeErrors()
            vm.o = genOptions()
            vm.t = 'dark'
            await vm.$nextTick()
            assert.equal(env.records.length, 2)
            assert.equal(last().theme, 'dark')
            assert.deepEqual(typesOf(ec), ['bar'])
        })

        //stuck, 使echarts停在處理中(同其於下一幀繪製時拋錯後之狀態): 其後之setOption皆被略過而不拋錯, 只於主控台留一則訊息
        let stuck = () => {
            last().chart.__flagInMainProcess = true
        }

        itc('對照: echarts停在處理中時略過其後之setOption而不拋錯, 只留一則訊息', function() {
            let { ec } = mount({}, () => ({ options: genOptions(), updateOptions: { lazyUpdate: true } }))
            stuck()
            last().chart.setOption(genOptions(['line']), true)
            assert.deepEqual(typesOf(ec), ['bar'])
            assert.equal(warns.splice(0).length, 1) //echarts自身之訊息
        })

        itc('給lazyUpdate者, 其後之更新被echarts略過時以目前options重建一次, 事件照常轉發', async function() {
            //spec: options「內容使echarts拋錯者, 其後變更options時以新內容重建圖表而恢復」, 給lazyUpdate者同此
            let log = []
            for (let how of ['renew', 'mutate']) {
                env.records.length = 0
                let { vm, ec } = mount({ o: genOptions() }, (d) => ({ options: d.o, updateOptions: { lazyUpdate: true } }), () => ({ 'click': () => log.push(how) }))
                stuck()
                if (how === 'renew') {
                    vm.o = genOptions(['line'])
                }
                else {
                    vm.o.series.push({ type: 'line', name: 's1', data: [1, 2, 3] })
                }
                await vm.$nextTick()
                assert.equal(warns.splice(0).length, 1, how) //echarts自身之訊息
                assert.deepEqual(env.records.map((r) => !!r.chart.isDisposed()), [true, false], how)
                assert.deepEqual(argsOf('setOption').map((v) => [v[0], v[1]]), [[vm.o, { lazyUpdate: true }]], how)
                ec.getChart().trigger('click', {})
                //新圖表未被略過: 不再重建
                vm.o = genOptions()
                await vm.$nextTick()
                assert.equal(env.records.length, 2, how)
            }
            assert.deepEqual(log, ['renew', 'mutate'])
        })

        itc('給lazyUpdate而未被略過者不重建, 其updateOptions原樣傳入; 改為不給之後亦然', async function() {
            let { vm } = mount({ o: genOptions(), u: { lazyUpdate: true, silent: true, notMerge: undefined } }, (d) => ({ options: d.o, updateOptions: d.u }))
            vm.o = genOptions(['line'])
            await vm.$nextTick()
            vm.u = { silent: true }
            vm.o.series[0].data.push(50)
            await vm.$nextTick()
            vm.o = genOptions()
            await vm.$nextTick()
            assert.equal(env.records.length, 1)
            assert.deepEqual(argsOf('setOption').map((v) => ({ ...v[1] })), [
                { lazyUpdate: true, silent: true, notMerge: true },
                { lazyUpdate: undefined, silent: true, notMerge: false },
                { silent: true, notMerge: true },
            ])
        })

        //nextFrame, 等下一幀(晚於echarts與元件於先前登記者)
        let nextFrame = () => new Promise((resolve) => window.requestAnimationFrame(resolve))

        //dropPending, 使延後套用於下一幀未完成而實例仍可用(同該幀拋錯而echarts已還原其狀態者), 不真的拋錯(於計時器內拋錯即為行程之未攔截例外)
        let dropPending = () => {
            last().chart.__pendingUpdate = null
        }

        itc('給lazyUpdate而於下一幀未完成者(實例仍可用), 其後變更options時重建一次, 不再對舊圖表setOption', async function() {
            //spec: 同上; 拋錯後仍可用者若不重建, 於原物件內移除之鍵會因合併更新而留存
            for (let how of ['renew', 'mutate']) {
                env.records.length = 0
                let { vm } = mount({ o: genOptions() }, (d) => ({ options: d.o, updateOptions: { lazyUpdate: true } }))
                let old = last()
                dropPending()
                await nextFrame()
                assert.equal(env.records.length, 1, how) //未變更者不重建
                assert.equal(old.calls.filter((v) => v.name === 'off' && v.args[0] === 'updated').length, 1, how) //不留下判定用之監聽
                if (how === 'renew') {
                    vm.o = genOptions(['line'])
                }
                else {
                    vm.o.series.push({ type: 'line', name: 's1', data: [1, 2, 3] })
                }
                await vm.$nextTick()
                assert.equal(env.records.length, 2, how)
                assert.deepEqual(old.calls.filter((v) => v.name === 'setOption').length, 0, how)
                //新圖表於下一幀完成: 不再重建
                await nextFrame()
                vm.o = genOptions()
                await vm.$nextTick()
                assert.equal(env.records.length, 2, how)
            }
        })

        itc('給lazyUpdate而於下一幀完成者, 與於該幀之前即再更新者, 皆不重建; 使用端對updated之監聽不因判定而被移除', async function() {
            let nUpdated = 0
            let { vm } = mount({ o: genOptions() }, (d) => ({ options: d.o, updateOptions: { lazyUpdate: true } }), () => ({ updated: () => nUpdated++ }))
            vm.o = genOptions(['line'])
            await vm.$nextTick()
            await nextFrame()
            assert.equal(last().chart.getOption().series[0].type, 'line')
            assert.equal(nUpdated, 1)
            last().chart.trigger('updated')
            assert.equal(nUpdated, 2)
            vm.o = genOptions()
            await vm.$nextTick()
            await nextFrame()
            vm.o.series[0].data.push(50)
            await vm.$nextTick()
            assert.equal(env.records.length, 1)
            assert.equal(argsOf('setOption').length, 3)
        })

        itc('沒有requestAnimationFrame之環境, 給lazyUpdate者照常掛載: 完成者其後變更options時不重建, 未完成者重建一次', async function() {
            //spec: options「內容使echarts拋錯者, 其後變更options時以新內容重建圖表而恢復」, 給lazyUpdate者亦同; 沒有該函數時echarts以16毫秒之計時器代替幀
            let raf = window.requestAnimationFrame
            delete window.requestAnimationFrame
            try {
                let wait = () => new Promise((resolve) => setTimeout(resolve, 16)) //同時長之計時器依登記順序執行, 故晚於echarts與元件先前登記者

                //完成者
                let nUpdated = 0
                let { vm } = mount({ o: genOptions() }, (d) => ({ options: d.o, updateOptions: { lazyUpdate: true } }), () => ({ updated: () => nUpdated++ }))
                assert.deepEqual(errors, [])
                await wait()
                assert.equal(nUpdated, 1)
                vm.o = genOptions(['line'])
                await vm.$nextTick()
                await wait()
                assert.equal(env.records.length, 1)
                assert.equal(last().chart.getOption().series[0].type, 'line')

                //未完成者
                vm.o = genOptions()
                await vm.$nextTick()
                dropPending()
                await wait()
                assert.equal(env.records.length, 1) //未變更者不重建
                vm.o = genOptions(['line'])
                await vm.$nextTick()
                assert.equal(env.records.length, 2)
                await wait()
                assert.equal(last().chart.getOption().series[0].type, 'line')
            }
            finally {
                window.requestAnimationFrame = raf
            }
        })

        itc('給lazyUpdate與silent者echarts恆不送出updated, 不據以重建; 於下一幀之前已重建或卸載者不影響新圖表', async function() {
            let { vm } = mount({ o: genOptions(), t: '', u: { lazyUpdate: true, silent: true } }, (d) => ({ options: d.o, theme: d.t, updateOptions: d.u }))
            await nextFrame()
            vm.o = genOptions(['line'])
            await vm.$nextTick()
            assert.equal(env.records.length, 1)
            //舊圖表之判定於其銷毀後才執行
            vm.u = { lazyUpdate: true }
            vm.o = genOptions()
            await vm.$nextTick()
            vm.u = {}
            vm.t = 'dark'
            await vm.$nextTick()
            assert.equal(env.records.length, 2)
            await nextFrame()
            vm.o = genOptions(['line'])
            await vm.$nextTick()
            assert.equal(env.records.length, 2)
        })

        itc('未給lazyUpdate者, 更新被echarts略過時不重建(此時為使用端於其處理途中變更)', async function() {
            let { vm } = mount({ o: genOptions() }, (d) => ({ options: d.o }))
            stuck()
            vm.o = genOptions(['line'])
            await vm.$nextTick()
            assert.equal(warns.splice(0).length, 1)
            assert.equal(env.records.length, 1)
        })

        itc('重建之後為新圖表, 不沿用重建之前為延後套用之紀錄', async function() {
            let { vm } = mount({ o: genOptions(), t: '', u: { lazyUpdate: true } }, (d) => ({ options: d.o, theme: d.t, updateOptions: d.u }))
            vm.u = {}
            vm.t = 'dark'
            await vm.$nextTick()
            assert.equal(env.records.length, 2)
            assert.deepEqual(argsOf('setOption').map((v) => Object.keys(v[1])), [[]])
            stuck()
            vm.o = genOptions(['line'])
            await vm.$nextTick()
            assert.equal(warns.splice(0).length, 1)
            assert.equal(env.records.length, 2)
        })

        itc('拋錯後使用端自行dispose者, 改options時不重建', async function() {
            //spec: getChart「若自行dispose則視為無圖表而回傳null, 組件不再更新圖表, 至theme或initOptions變更時才重建」
            let { vm, ec } = mount({ o: genBad() }, (d) => ({ options: d.o }))
            takeErrors()
            ec.getChart().dispose()
            vm.o = genOptions()
            await vm.$nextTick()
            same(ec.getChart(), null)
            assert.equal(env.records.length, 1)
        })

    })

    describe('manualUpdate', function() {

        //genProbe, options內含一個每次被讀取即計數之鍵, 供確認是否走訪options內容
        let genProbe = () => {
            let n = { count: 0 }
            let o = genOptions()
            Object.defineProperty(o.series[0], 'probe', {
                enumerable: true,
                configurable: true,
                get: () => {
                    n.count++
                    return 1
                },
            })
            return { n, o }
        }

        itc('為true時變更options不更新圖表, 亦不走訪options內容; 為false時會走訪(對照)', async function() {
            //spec: manualUpdate「若為true則不走訪options內容且變更options不會自動重繪」
            for (let manualUpdate of [true, false]) {
                let { n, o } = genProbe()
                let { vm } = mount({ o }, (d) => ({ options: d.o, manualUpdate }))
                n.count = 0
                vm.o.series[0].data.push(1)
                await vm.$nextTick()
                assert.equal(argsOf('setOption').length, manualUpdate ? 0 : 1)
                assert.equal(n.count > 0, !manualUpdate, `manualUpdate=${manualUpdate}, count=${n.count}`)
                vm.o = genOptions(['line'])
                await vm.$nextTick()
                assert.equal(argsOf('setOption').length, manualUpdate ? 0 : 2)
            }
        })

        itc('由true改為false之當下不重繪, 其後變更才重繪', async function() {
            //spec: manualUpdate「由true改為false之當下不重繪(同時於原物件內所做之變更亦不計), 其後變更options才自動重繪」
            let { vm } = mount({ o: genOptions(), m: true }, (d) => ({ options: d.o, manualUpdate: d.m }))
            vm.m = false
            vm.o.series[0].data.push(1)
            await vm.$nextTick()
            assert.equal(argsOf('setOption').length, 0)
            vm.o.series[0].data.push(1)
            await vm.$nextTick()
            assert.deepEqual(argsOf('setOption').map((v) => v[1]), [{ notMerge: false }])
            vm.m = true
            await vm.$nextTick()
            vm.o.series[0].data.push(1)
            await vm.$nextTick()
            assert.equal(argsOf('setOption').length, 1)
        })

        itc('與新options同時改為false時, 以新options重繪', async function() {
            let { vm } = mount({ o: genOptions(), m: true }, (d) => ({ options: d.o, manualUpdate: d.m }))
            vm.m = false
            vm.o = genOptions(['line'])
            await vm.$nextTick()
            assert.deepEqual(argsOf('setOption').map((v) => v[1]), [{ notMerge: true }])
        })

        itc('同一批內改為false又改回true時不更新', async function() {
            let { vm } = mount({ o: genOptions(), m: true }, (d) => ({ options: d.o, manualUpdate: d.m }))
            vm.m = false
            vm.m = true
            await vm.$nextTick()
            assert.equal(argsOf('setOption').length, 0)
        })

    })

    describe('theme與initOptions', function() {

        itc('theme物件內變更時重建一次, 並以新內容套用, 不改到傳入之物件', async function() {
            //spec: theme「變更時會自動銷毀重建圖表, 主題設定物件內之變更(mutation)亦同」
            let { vm, ec } = mount({ o: genOptions(), t: { color: ['#ff0000'] } }, (d) => ({ options: d.o, theme: d.t }))
            let old = last()
            vm.t.color = ['#0000ff']
            await vm.$nextTick()
            await vm.$nextTick()
            assert.equal(env.records.length, 2)
            assert.equal(old.chart.isDisposed(), true)
            same(ec.getChart(), last().chart)
            assert.equal(ec.getChart().getVisual({ seriesIndex: 0 }, 'color'), '#0000ff')
            assert.deepEqual(JSON.parse(JSON.stringify(vm.t)), { color: ['#0000ff'] })
        })

        itc('父層每次重繪皆給內容相同之新theme、initOptions、loadingOptions、autoresize時, 不重建亦不重新顯示讀取中動畫', async function() {
            //spec: 各prop「內容相同之新物件不視為變更」
            let { vm, ec } = mount({ o: genOptions(), n: 0 }, (d) => ({
                options: d.o,
                theme: { color: ['#ff0000'], n: [d.n * 0] },
                initOptions: { locale: 'EN' },
                loading: true,
                loadingOptions: { text: 'wait' },
                autoresize: { throttle: 50, onResize: () => d.n },
            }))
            let opt = ec.$refs.$self.resizeValue
            for (let i = 0; i < 5; i++) {
                vm.n++
                await vm.$nextTick()
            }
            assert.equal(env.records.length, 1)
            assert.deepEqual(namesOf(), [])
            same(ec.$refs.$self.resizeValue, opt)
        })

        itc('theme字串或initOptions內容改變時重建, 重建後之options、group、讀取中動畫與事件皆沿用', async function() {
            let { vm, ec } = mount({ o: genOptions(), t: '', io: { locale: 'EN' }, log: [] }, (d) => ({ options: d.o, theme: d.t, initOptions: d.io, group: 'g1', loading: true }), (d) => ({ 'click': (ev) => d.log.push(ev) }))
            for (let act of [() => {
                vm.t = 'dark'
            }, () => {
                vm.io.locale = 'ZH'
            }]) {
                let n = env.records.length
                act()
                await vm.$nextTick()
                assert.equal(env.records.length, n + 1)
                assert.deepEqual(argsOf('setOption').map((v) => v[0] === vm.o), [true])
                assert.equal(argsOf('showLoading').length, 1)
                assert.equal(ec.getChart().group, 'g1')
                ec.getChart().trigger('click', n)
                assert.equal(vm.log.pop(), n)
            }
        })

        itc('同一批內同時改變theme與initOptions時只重建一次, 含新物件與原物件內變更之各種組合', async function() {
            //spec: theme「與initOptions同時變更時只重建一次」
            let ts = [(vm) => {
                vm.t = { color: ['#00ff00'] }
            }, (vm) => {
                vm.t.color = ['#0000ff']
            }]
            let ios = [(vm) => {
                vm.io = { locale: 'ZH' }
            }, (vm) => {
                vm.io.locale = 'ZH'
            }]
            for (let ft of ts) {
                for (let fio of ios) {
                    let { vm, ec } = mount({ o: genOptions(), t: { color: ['#ff0000'] }, io: { locale: 'EN' } }, (d) => ({ options: d.o, theme: d.t, initOptions: d.io }))
                    let n = env.records.length
                    let old = last()
                    ft(vm)
                    fio(vm)
                    await vm.$nextTick()
                    assert.equal(env.records.length, n + 1)
                    assert.equal(argsOf('dispose', old).length, 1)
                    same(last().theme, vm.t)
                    same(last().opts, vm.io)
                    same(ec.getChart(), last().chart)
                    assert.equal(argsOf('setOption').length, 1)
                }
            }
        })

        itc('重建所觸發之事件中又改變initOptions者, 於同一批內再重建, 不遺漏', async function() {
            let armed = false
            let { vm, ec } = mount({ o: genOptions(), t: '', io: { locale: 'EN' } }, (d) => ({ options: d.o, theme: d.t, initOptions: d.io }), (d) => ({
                'updated': () => {
                    if (armed) {
                        armed = false
                        d.io = { locale: 'ZH' }
                    }
                },
            }))
            armed = true
            vm.t = 'dark'
            await vm.$nextTick()
            assert.equal(env.records.length, 3)
            same(last().opts, vm.io)
            assert.equal(vm.io.locale, 'ZH')
            same(ec.getChart(), last().chart)
        })

    })

    describe('group與讀取中動畫', function() {

        itc('group改變時更新, 改為空值時為空字串', async function() {
            let { vm, ec } = mount({ g: 'g1' }, (d) => ({ group: d.g }))
            vm.g = 'g2'
            await vm.$nextTick()
            assert.equal(ec.getChart().group, 'g2')
            vm.g = null
            await vm.$nextTick()
            assert.equal(ec.getChart().group, '')
        })

        itc('loading切換時顯示與隱藏, loadingOptions物件內變更時以新設定重新顯示', async function() {
            let { vm } = mount({ b: false, lo: { text: 'wait' } }, (d) => ({ loading: d.b, loadingOptions: d.lo }))
            vm.b = true
            await vm.$nextTick()
            assert.deepEqual(argsOf('showLoading').map((v) => v[1].text), ['wait'])
            vm.lo.text = 'busy'
            await vm.$nextTick()
            assert.deepEqual(argsOf('showLoading').map((v) => v[1].text), ['wait', 'busy'])
            last().calls.length = 0
            vm.b = false
            await vm.$nextTick()
            assert.deepEqual(namesOf(), ['hideLoading'])
        })

        itc('傳入之loadingOptions不被寫入', function() {
            let lo = { text: 'wait' }
            mount({}, () => ({ loading: true, loadingOptions: lo }))
            assert.deepEqual(Object.keys(lo), ['text'])
        })

    })

    describe('autoresize', function() {

        itc('物件內變更throttle時更換偵測設定, 值相同時不更換', async function() {
            //spec: autoresize「僅啟用狀態或throttle改變時(含原物件內變更)才重新綁定監聽」
            let { vm, ec } = mount({ ar: { throttle: 100 } }, (d) => ({ autoresize: d.ar }))
            let value = () => ec.$refs.$self.resizeValue
            let v0 = value()
            assert.equal(v0.throttle, 100)
            vm.ar.throttle = 500
            await vm.$nextTick()
            assert.equal(value().throttle, 500)
            assert.equal(value().event, 'resize')
            assert.equal(value().sync, true)
            assert.equal(value().tolerancePixel, 0)
            let v1 = value()
            vm.ar.throttle = 500.2
            await vm.$nextTick()
            same(value(), v1)
        })

        itc('啟用與停用切換時更換偵測設定, 停用為false; 啟用狀態與throttle皆相同之不同寫法不更換', async function() {
            let { vm, ec } = mount({ ar: true }, (d) => ({ autoresize: d.ar }))
            let value = () => ec.$refs.$self.resizeValue
            let v0 = value()
            vm.ar = { throttle: 100 }
            await vm.$nextTick()
            same(value(), v0)
            vm.ar = false
            await vm.$nextTick()
            same(value(), false)
            vm.ar = true
            await vm.$nextTick()
            assert.equal(value().throttle, 100)
        })

        itc('尺寸改變時依序resize、立即繪製、通知最新之onResize', async function() {
            //spec: autoresize「onResize為圖表依新尺寸重繪後之通知函數」
            let log = []
            let { vm, ec } = mount({ ar: { onResize: null } }, (d) => ({ autoresize: d.ar }))
            ec.onDomResize()
            assert.deepEqual(namesOf().filter((v) => v !== 'zr.on'), ['resize', 'zr.flush'])
            vm.ar.onResize = () => {
                log.push(namesOf().filter((v) => v !== 'zr.on').length)
            }
            await vm.$nextTick()
            ec.onDomResize()
            assert.deepEqual(log, [4])
        })

        itc('比較基準為圖表尺寸, initOptions固定之維度為null, 為auto者不算固定', function() {
            let size = (io) => {
                let { ec } = mount({}, () => ({ initOptions: io }))
                return ec.$refs.$self.resizeValue.getBase()
            }
            assert.deepEqual(size({}), { width: 400, height: 300 })
            assert.deepEqual(size(null), { width: 400, height: 300 })
            assert.deepEqual(size({ width: 200 }), { width: null, height: 300 })
            assert.deepEqual(size({ height: 200 }), { width: 400, height: null })
            assert.deepEqual(size({ width: 'auto', height: 'auto' }), { width: 400, height: 300 })
        })

    })

    describe('事件', function() {

        itc('echarts與zrender事件皆轉發, 參數原樣傳遞', function() {
            let log = []
            let { ec } = mount({}, () => ({}), () => ({ 'click': (...a) => log.push(['click', ...a]), 'finished': (...a) => log.push(['finished', ...a]), 'zr:click': (...a) => log.push(['zr', ...a]) }))
            let ev = { name: 'a' }
            ec.getChart().trigger('click', ev)
            same(log[0][1], ev)
            ec.getChart().trigger('finished')
            ec.getChart().getZr().trigger('click', 1)
            assert.deepEqual(log.map((v) => v.length), [2, 1, 2])
            assert.deepEqual(log.map((v) => v[0]), ['click', 'finished', 'zr'])
        })

        itc('首次繪製與重建後之繪製所觸發之事件亦轉發', async function() {
            //spec: @vue-event「含首次繪製所觸發者」
            let log = []
            let { vm } = mount({ o: genOptions(), t: '' }, (d) => ({ options: d.o, theme: d.t }), (d) => ({ 'updated': () => log.push(d.$refs.ec.getChart() === last().chart) }))
            assert.deepEqual(log, [true]) //處理函數內已可取得該圖表
            vm.t = 'dark'
            await vm.$nextTick()
            assert.equal(env.records.length, 2)
            assert.deepEqual(log, [true, true])
        })

        itc('於首次繪製或更新所觸發之事件中銷毀元件時, 釋放圖表且不產生錯誤', async function() {
            for (let phase of ['mount', 'update']) {
                let armed = phase === 'mount'
                let { vm } = mount({ o: genOptions() }, (d) => ({ options: d.o, loading: true }), (d) => ({
                    'updated': () => {
                        if (armed) {
                            armed = false
                            d.$destroy()
                        }
                    },
                }), true)
                if (phase === 'update') {
                    armed = true
                    vm.o = genOptions(['line'])
                    await vm.$nextTick()
                }
                assert.equal(armed, false)
                assert.equal(last().chart.isDisposed(), true)
                assert.equal(argsOf('showLoading').length, phase === 'mount' ? 0 : 1) //銷毀後不再操作圖表
            }
        })

        itc('掛載後新增、移除、更換監聽皆生效', async function() {
            //spec: @vue-event「掛載後增減之監聽隨之生效」
            let log = []
            let f = (k) => () => log.push(k)
            let { vm, ec } = mount({ on: { 'click': f('c1'), 'zr:click': f('z1') } }, () => ({}), (d) => ({ ...d.on }))
            let fire = () => {
                log.length = 0
                let chart = ec.getChart()
                chart.trigger('click', {})
                chart.trigger('mouseover', {})
                chart.getZr().trigger('click', {})
                chart.getZr().trigger('mousemove', {})
                return log.slice()
            }
            assert.deepEqual(fire(), ['c1', 'z1'])
            vm.on = { 'mouseover': f('m1'), 'zr:mousemove': f('z2') }
            await vm.$nextTick()
            assert.deepEqual(fire(), ['m1', 'z2'])
            assert.deepEqual(argsOf('off').map((v) => v[0]), ['click'])
            assert.deepEqual(argsOf('zr.off').map((v) => v[0]), ['click'])
            vm.on = { 'mouseover': f('m2'), 'click': f('c2') }
            await vm.$nextTick()
            assert.deepEqual(fire(), ['c2', 'm2'])
            vm.on = {}
            await vm.$nextTick()
            assert.deepEqual(fire(), [])
        })

        itc('移除監聽時, 使用端自行綁於圖表實例之同名監聽仍有效', async function() {
            //spec: getChart「供外部呼叫echarts原生方法之用」, 組件只解除自己所綁者
            let log = []
            let { vm, ec } = mount({ on: { 'click': () => log.push('c'), 'zr:click': () => log.push('z') } }, () => ({}), (d) => ({ ...d.on }))
            let chart = ec.getChart()
            chart.on('click', () => log.push('own'))
            chart.getZr().on('click', () => log.push('ownzr'))
            vm.on = {}
            await vm.$nextTick()
            chart.trigger('click', {})
            chart.getZr().trigger('click', {})
            assert.deepEqual(log, ['own', 'ownzr'])
        })

        itc('父層重繪而事件名稱不變時, 不重新綁定', async function() {
            let { vm, ec } = mount({ n: 0, log: [] }, () => ({}), (d) => {
                let n = d.n
                return { 'click': () => d.log.push(n), 'zr:click': () => {} }
            })
            for (let i = 0; i < 3; i++) {
                vm.n++
                await vm.$nextTick()
            }
            assert.deepEqual(namesOf(), [])
            ec.getChart().trigger('click', {})
            assert.deepEqual([...vm.log], [3])
        })

        itc('.once只觸發一次, 父層重繪與圖表重建後亦不再觸發; .capture與.passive照常觸發', async function() {
            //spec: @vue-event「修飾字.once只觸發一次(圖表重建後亦不再觸發), .capture與.passive對組件事件無作用」
            let n = { once: 0, zronce: 0, plain: 0, cap: 0, pas: 0, mix: 0 }
            let f = (k) => () => {
                n[k]++
            }
            let { vm, ec } = mount({ t: '', x: 0 }, (d) => ({ theme: d.t, group: `g${d.x}` }), () => ({
                '~click': f('once'), 'click': f('plain'), '~zr:click': f('zronce'), '!mouseover': f('cap'), '&mouseout': f('pas'), '~!mousemove': f('mix'),
            }))
            let fire = () => {
                let chart = ec.getChart()
                for (let k of ['click', 'mouseover', 'mouseout', 'mousemove']) {
                    chart.trigger(k, {})
                }
                chart.getZr().trigger('click', {})
            }
            fire()
            fire()
            assert.deepEqual(n, { once: 1, zronce: 1, plain: 2, cap: 2, pas: 2, mix: 1 })
            vm.x++
            await vm.$nextTick()
            fire()
            vm.t = 'dark'
            await vm.$nextTick()
            assert.equal(env.records.length, 2)
            fire()
            assert.deepEqual(n, { once: 1, zronce: 1, plain: 4, cap: 4, pas: 4, mix: 1 })
        })

    })

    describe('釋放', function() {

        itc('元件銷毀時釋放圖表一次, getChart回傳null, 其後之通知不動作', function() {
            let { vm, ec } = mount({ o: genOptions() }, (d) => ({ options: d.o }))
            let r = last()
            vm.$destroy()
            assert.equal(argsOf('dispose', r).length, 1)
            assert.equal(r.chart.isDisposed(), true)
            same(ec.getChart(), null)
            assert.equal(ec.getChartSize(), null)
            ec.onDomResize()
            assert.deepEqual(namesOf(r), ['dispose'])
        })

        itc('外部自行dispose後視為無圖表, 各項變更皆不動作亦無警告, theme變更時重建', async function() {
            //spec: getChart「若自行dispose則視為無圖表而回傳null, 組件不再更新圖表, 至theme或initOptions變更時才重建」
            let { vm, ec } = mount({ o: genOptions(), g: 'g1', b: false, t: '', on: {} }, (d) => ({ options: d.o, group: d.g, loading: d.b, theme: d.t }), (d) => ({ ...d.on }))
            let r = last()
            ec.getChart().dispose()
            r.calls.length = 0
            same(ec.getChart(), null)
            assert.equal(ec.$refs.$self.resizeValue.getBase(), null)
            ec.onDomResize()
            vm.o = genOptions(['line'])
            vm.g = 'g2'
            vm.b = true
            vm.on = { 'click': () => {} }
            await vm.$nextTick()
            vm.o.series[0].data.push(1)
            await vm.$nextTick()
            assert.deepEqual(namesOf(r), [])
            assert.equal(r.chart.group, 'g1')
            vm.t = 'dark'
            await vm.$nextTick()
            assert.equal(env.records.length, 2)
            assert.deepEqual(namesOf(r), [])
            assert.deepEqual(ec.getChart().getOption().series.map((s) => s.type), ['line'])
            assert.equal(ec.getChart().group, 'g2')
        })

    })

})
