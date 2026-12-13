import assert from 'assert'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { scanWatcherWiring, SHARED_SPECIFIER, GUARDED_WATCHERS } from './tools/scanWatcherWiring.mjs'


//本檔為原始碼掃描型之接線守門: 元件之watcher未被任何單元測試涵蓋(node下無DOM, 元件亦無法在node載入:
//.vue須編譯, 且其匯入之iniEcharts於node載入即拋self is not defined(echarts-gl需瀏覽器全域), 載入元件選項物件須替換匯入而非直接載入),
//故以AST掃描WEchartsVue.vue確認isPropUnchanged之接線.
//isPropUnchanged本身之行為由其擁有者w-component-vue之單元測試負責, 本套件不重測
let root = fileURLToPath(new URL('..', import.meta.url))
let fpVue = path.join(root, 'src', 'components', 'WEchartsVue.vue')

//違規代碼(冒號前), 供斷言
let codes = (r) => r.violations.map((v) => v.split(': ')[0])


describe('WEchartsVue接線守門: isPropUnchanged', function() {

    describe('原始碼', function() {

        let src = fs.readFileSync(fpVue, 'utf8')
        let r = scanWatcherWiring(src)

        it('自w-component-vue/src/js/isPropUnchanged.mjs匯入, 且theme、initOptions、loadingOptions三個watcher之處理函數皆以isPropUnchanged(nv, ov)為真即略過', function() {
            //spec: 任務書範圍1與3「元件自共用模組匯入, 三個watcher皆以isPropUnchanged(nv, ov)為真即略過」
            assert.deepStrictEqual(r.violations, [])
        })

        it('掃描器確實看到標的(防掃描回空即當作通過)', function() {
            assert.ok(src.length > 1000, '原始碼過短, 檔案路徑可能錯誤')
            assert.strictEqual(r.stats.scriptBlocks, 1)
            assert.strictEqual(r.stats.importsOfName, 1)
            assert.ok(r.stats.local && r.stats.local.length > 0, '應取得匯入之區域名稱(別名亦可)')
            assert.deepStrictEqual(r.stats.guarded, GUARDED_WATCHERS)
            assert.strictEqual(r.stats.refCount, 1 + GUARDED_WATCHERS.length)
            assert.ok(r.stats.watchKeys.includes('options') && r.stats.watchKeys.includes('autoresize'), 'watch鍵清單應含其餘watcher')
        })

        it('src下無isPropUnchanged之本地檔, 且僅WEchartsVue.vue引用該識別字(各檔站點數釘住)', function() {
            //spec: 任務書範圍2「刪除src/js/isPropUnchanged.mjs」與完成條件2「本套件已無本地檔與相對匯入」
            let dir = path.join(root, 'src')
            let files = fs.readdirSync(dir, { recursive: true })
                .map((s) => String(s))
                .filter((s) => fs.statSync(path.join(dir, s)).isFile())
            assert.ok(files.length >= 3, 'src檔案數過少, 掃描範圍可能壞掉')
            assert.deepStrictEqual(files.filter((s) => /isPropUnchanged/i.test(path.basename(s))), [])
            let users = files.filter((s) => /\.(vue|mjs|js)$/.test(s)).filter((s) => fs.readFileSync(path.join(dir, s), 'utf8').includes('isPropUnchanged'))
            assert.deepStrictEqual(users.map((s) => s.split(path.sep).join('/')), ['components/WEchartsVue.vue'])
        })

        it('w-component-vue已列為dependencies, 且匯入目標存在於已安裝版本(深層路徑可解析, 預設匯出為函數)', async function() {
            //spec: 任務書範圍5「package.json之w-component-vue相依下限」; 匯入目標不存在即元件無法建置
            let pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
            assert.strictEqual(typeof pkg.dependencies['w-component-vue'], 'string')
            let m = await import(SHARED_SPECIFIER)
            assert.strictEqual(typeof m.default, 'function')
            //僅確認解析到之是判斷未變更之函數(同內容新物件為true, 同一參照為false), 其餘行為由w-component-vue測試負責
            assert.strictEqual(m.default({ a: [1] }, { a: [1] }), true)
            let o = { a: [1] }
            assert.strictEqual(m.default(o, o), false)
        })

    })

    describe('掃描器自測(夾具: 正例與各種變異, 掃描器不能漏抓)', function() {

        let IMP = `import isPropUnchanged from '${SHARED_SPECIFIER}'`
        let defaults = {
            imp: IMP,
            theme: `theme: function(nv, ov) {
            if (isPropUnchanged(nv, ov)) {
                return
            }
            this.reinit()
        },`,
            initOptions: `initOptions: {
            deep: true,
            handler: function(nv, ov) {
                if (isPropUnchanged(nv, ov)) {
                    return
                }
                this.reinit()
            },
        },`,
            loadingOptions: `loadingOptions: {
            deep: true,
            handler: function(nv, ov) {
                if (isPropUnchanged(nv, ov)) {
                    return
                }
                this.updateLoading()
            },
        },`,
            group: `group: function(nv) {
            this.chart.group = nv
        },`,
            extraScript: '',
        }
        let build = (o = {}) => {
            let d = { ...defaults, ...o }
            return `<template>
    <div class="w-echarts-vue"></div>
</template>

<script>
${d.imp}

export default {
    name: 'WEchartsVue',
    watch: {

        ${d.group}

        ${d.theme}

        ${d.initOptions}

        ${d.loadingOptions}

    },
    methods: {
        reinit() {},
        updateLoading() {},
    },
}
</script>
${d.extraScript}
`
        }
        let body = (call, tail) => `function(nv, ov) {
            ${call}
            ${tail}
        },`

        it('正例: 標準寫法無違規', function() {
            let r = scanWatcherWiring(build())
            assert.deepStrictEqual(r.violations, [])
            assert.deepStrictEqual(r.stats.guarded, GUARDED_WATCHERS)
        })

        it('正例: 別名匯入、方法簡寫、箭頭函數、單行if無區塊、註解與字串內含相同字樣皆不影響判定', function() {
            let r = scanWatcherWiring(build({
                imp: `// import isPropUnchanged from '../js/isPropUnchanged.mjs'\nimport isSame from '${SHARED_SPECIFIER}'`,
                theme: `theme(nv, ov) {
            // if (isPropUnchanged(nv, ov)) { return }
            if (isSame(nv, ov)) return
            this.reinit()
        },`,
                initOptions: `initOptions: {
            deep: true,
            handler: (a, b) => {
                if (isSame(a, b)) {
                    return
                }
                this.reinit()
            },
        },`,
                loadingOptions: `'loadingOptions': {
            deep: true,
            handler: function(nv, ov) {
                if (isSame(nv, ov)) {
                    return
                }
                let s = 'if (isPropUnchanged(nv, ov)) { return }'
                this.updateLoading(s)
            },
        },`,
            }))
            assert.deepStrictEqual(r.violations, [])
            assert.strictEqual(r.stats.local, 'isSame')
        })

        it('變異: 拿掉任一watcher之判斷, 恰該watcher違規', function() {
            let tail = { theme: 'this.reinit()', initOptions: 'this.reinit()', loadingOptions: 'this.updateLoading()' }
            let wrap = { theme: (fn) => `theme: ${fn}`, initOptions: (fn) => `initOptions: {\n deep: true,\n handler: ${fn}\n},`, loadingOptions: (fn) => `loadingOptions: {\n deep: true,\n handler: ${fn}\n},` }
            for (let name of GUARDED_WATCHERS) {
                let r = scanWatcherWiring(build({ [name]: wrap[name](body('', tail[name])) }))
                assert.deepStrictEqual(codes(r), [`GUARD:${name}`], name)
            }
        })

        it('變異: 拿掉任一watcher之整個項目, 該watcher找不到處理函數', function() {
            for (let name of GUARDED_WATCHERS) {
                let r = scanWatcherWiring(build({ [name]: '' }))
                assert.ok(codes(r).includes(`HANDLER_MISSING:${name}`), name)
            }
        })

        it('變異: 改回相對匯入(本地複本路徑)', function() {
            let r = scanWatcherWiring(build({ imp: `import isPropUnchanged from '../js/isPropUnchanged.mjs'` }))
            assert.ok(codes(r).includes('IMPORT_SOURCE'))
            assert.ok(codes(r).includes('IMPORT_MISSING'))
        })

        it('變異: 匯入他檔(同名他套件之檔、同目錄他檔、副檔名不同)', function() {
            for (let imp of [
                `import isPropUnchanged from 'w-highcharts-vue/src/js/isPropUnchanged.mjs'`,
                `import isPropUnchanged from 'w-component-vue/src/js/isPropUnchangedX.mjs'`,
                `import isPropUnchanged from 'w-component-vue/src/js/isPropUnchanged.js'`,
                `import isPropUnchanged from 'w-component-vue/src/js/domResize.mjs'`,
            ]) {
                let r = scanWatcherWiring(build({ imp }))
                assert.ok(r.violations.length > 0, imp)
                assert.ok(codes(r).some((c) => c.startsWith('IMPORT_')), imp)
            }
        })

        it('變異: 不匯入而於元件內自寫同名函數', function() {
            let r = scanWatcherWiring(build({ imp: 'function isPropUnchanged() { return false }' }))
            assert.ok(codes(r).includes('IMPORT_COUNT'))
            assert.ok(codes(r).includes('IMPORT_MISSING'))
        })

        it('變異: 匯入為具名匯入或帶多個specifier', function() {
            for (let imp of [
                `import { isPropUnchanged } from '${SHARED_SPECIFIER}'`,
                `import isPropUnchanged, { x } from '${SHARED_SPECIFIER}'`,
            ]) {
                let r = scanWatcherWiring(build({ imp }))
                assert.ok(codes(r).includes('IMPORT_SPEC'), imp)
            }
        })

        it('變異: 判斷寫法被改動(取反、換參數、對調參數、非首句、成立時不略過、帶else、與他條件並用、包在巢狀函數)', function() {
            let tail = 'this.reinit()'
            let cases = {
                '取反': body('if (!isPropUnchanged(nv, ov)) { return }', tail),
                '換參數': body('if (isPropUnchanged(nv, nv)) { return }', tail),
                '對調參數': body('if (isPropUnchanged(ov, nv)) { return }', tail),
                '非首句': body('this.x = 1\n            if (isPropUnchanged(nv, ov)) { return }', tail),
                '成立時不略過': body('if (isPropUnchanged(nv, ov)) { this.x = 1 }', tail),
                'return帶值': body('if (isPropUnchanged(nv, ov)) { return 1 }', tail),
                '帶else': body('if (isPropUnchanged(nv, ov)) { return } else { this.x = 1 }', tail),
                '與他條件並用': body('if (isPropUnchanged(nv, ov) && this.flag) { return }', tail),
                '包在巢狀函數': body('setTimeout(() => { if (isPropUnchanged(nv, ov)) { return } })', tail),
                '僅註解與字串': body('// if (isPropUnchanged(nv, ov)) { return }\n            let s = \'if (isPropUnchanged(nv, ov)) { return }\'', tail),
                '處理函數無具名參數': `function() {\n            if (isPropUnchanged()) { return }\n            ${tail}\n        },`,
            }
            for (let k of Object.keys(cases)) {
                let r = scanWatcherWiring(build({ theme: `theme: ${cases[k]}` }))
                assert.ok(codes(r).includes('GUARD:theme'), k)
                assert.strictEqual(codes(r).filter((c) => c.startsWith('GUARD')).length, 1, k)
            }
        })

        it('變異: 於其他watcher多出引用(多餘呼叫)', function() {
            let r = scanWatcherWiring(build({ group: `group: function(nv, ov) {\n            if (isPropUnchanged(nv, ov)) { return }\n            this.chart.group = nv\n        },` }))
            assert.ok(codes(r).includes('EXTRA_REF'))
        })

        it('變異: 缺watch物件、script區塊數不為1、script無法解析', function() {
            let a = scanWatcherWiring(`<template><div/></template>\n<script>\n${IMP}\nexport default { name: 'x' }\n</script>\n`)
            assert.ok(codes(a).includes('WATCH_MISSING'))
            let b = scanWatcherWiring(build({ extraScript: '<script>\nexport let a = 1\n</script>' }))
            assert.ok(codes(b).includes('SCRIPT_BLOCK'))
            let c = scanWatcherWiring(build({ imp: 'import isPropUnchanged from' }))
            assert.ok(codes(c).includes('PARSE'))
            let d = scanWatcherWiring('<template><div/></template>')
            assert.ok(codes(d).includes('SCRIPT_BLOCK'))
        })

    })

})
