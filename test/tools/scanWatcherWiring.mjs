import { createRequire } from 'module'
import eslint from 'eslint'


//以vue之compiler-sfc取出SFC之script區塊, 以eslint之Linter(devDependency, 公開API)取得script之AST, 不以正規式掃描原始碼
//盲點: Vue 2之parse遇多個<script>不報錯而擇一, 故另以標籤數檢查; 不解析動態組出之屬性名(computed key視為找不到)
//eslint升至9(flat config)後無Linter.defineRule, 屆時改以Linter({ configType: 'flat' })之plugins內定義規則
let require = createRequire(import.meta.url)
let { parse } = require('vue/compiler-sfc')
let { Linter } = eslint


//共用模組之匯入路徑(本套件不自帶isPropUnchanged, 一律自此深層匯入)
export let SHARED_SPECIFIER = 'w-component-vue/src/js/isPropUnchanged.mjs'


//watcher名稱與其處理函數須以isPropUnchanged(nv, ov)為真即略過
export let GUARDED_WATCHERS = ['theme', 'initOptions', 'loadingOptions']


let skipKeys = new Set(['parent', 'loc', 'range', 'start', 'end', 'tokens', 'comments'])

//走訪AST所有節點(不走parent等循環或位置欄位)
let walk = (node, fn) => {
    if (!node || typeof node !== 'object') {
        return
    }
    if (Array.isArray(node)) {
        node.forEach((v) => walk(v, fn))
        return
    }
    if (typeof node.type === 'string') {
        fn(node)
    }
    for (let k of Object.keys(node)) {
        if (!skipKeys.has(k)) {
            walk(node[k], fn)
        }
    }
}

let isFn = (n) => !!n && (n.type === 'FunctionExpression' || n.type === 'ArrowFunctionExpression')

//屬性名(僅靜態鍵; computed鍵視為無名)
let keyName = (p) => {
    if (!p || p.type !== 'Property' || p.computed) {
        return null
    }
    if (p.key.type === 'Identifier') {
        return p.key.name
    }
    if (p.key.type === 'Literal') {
        return String(p.key.value)
    }
    return null
}

let findProp = (obj, name) => {
    if (!obj || obj.type !== 'ObjectExpression') {
        return null
    }
    return obj.properties.find((p) => keyName(p) === name) || null
}

//watch項目之處理函數: 函數本身(含方法簡寫)或物件形式之handler
let handlerOf = (prop) => {
    if (!prop) {
        return null
    }
    if (isFn(prop.value)) {
        return prop.value
    }
    if (prop.value.type === 'ObjectExpression') {
        let h = findProp(prop.value, 'handler')
        return h && isFn(h.value) ? h.value : null
    }
    return null
}

//判斷處理函數首句為: if (<local>(<第1參數>, <第2參數>)) { return }, 回傳不符之原因, 符合回空字串
let checkGuard = (fn, local) => {
    let ps = fn.params
    if (ps.length < 2 || ps[0].type !== 'Identifier' || ps[1].type !== 'Identifier') {
        return '處理函數須以兩個具名參數接收(新值, 舊值)'
    }
    if (fn.body.type !== 'BlockStatement' || fn.body.body.length < 2) {
        return '處理函數須為區塊, 且判斷之後仍有被略過之動作'
    }
    let st = fn.body.body[0]
    if (st.type !== 'IfStatement' || st.alternate) {
        return '判斷須為處理函數之首句if(不含else)'
    }
    let t = st.test
    if (t.type !== 'CallExpression' || t.callee.type !== 'Identifier' || t.callee.name !== local) {
        return `if之條件須為直接呼叫${local}(...)(不得取反或包裝)`
    }
    let a = t.arguments
    if (a.length !== 2 || a[0].type !== 'Identifier' || a[1].type !== 'Identifier' || a[0].name !== ps[0].name || a[1].name !== ps[1].name) {
        return `呼叫須為${local}(${ps[0].name}, ${ps[1].name}), 即依序傳入處理函數之新值與舊值`
    }
    let c = st.consequent
    let ss = c.type === 'BlockStatement' ? c.body : [c]
    if (ss.length !== 1 || ss[0].type !== 'ReturnStatement' || ss[0].argument !== null) {
        return '條件成立時須僅以無值return略過'
    }
    return ''
}

/**
 * 掃描WEchartsVue類SFC原始碼之isPropUnchanged接線
 *
 * @param {String} source 輸入SFC原始碼
 * @returns {{violations:Array<String>, stats:Object}} 回傳違規清單(空陣列為符合)與掃描統計(供測試確認掃描器確實看到標的)
 */
export function scanWatcherWiring(source) {
    let violations = []
    let stats = { scriptBlocks: 0, importsOfName: 0, local: null, guarded: [], refCount: 0, watchKeys: [] }

    //script區塊, Vue 2僅一個<script>, 且不用<script setup>
    let sfc = parse({ source, filename: 'scan.vue' })
    stats.scriptBlocks = (source.match(/<script[\s>]/g) || []).length
    if (sfc.errors.length > 0 || stats.scriptBlocks !== 1 || !sfc.script || sfc.scriptSetup) {
        violations.push('SCRIPT_BLOCK: 須恰有一個<script>區塊且不用<script setup>')
        return { violations, stats }
    }

    //AST
    let ast = null
    let linter = new Linter()
    let capture = (n) => {
        ast = n
    }
    linter.defineRule('scan/capture', { create: () => ({ Program: capture }) })
    let msgs = linter.verify(sfc.script.content, { parserOptions: { ecmaVersion: 2022, sourceType: 'module' }, rules: { 'scan/capture': 'error' } })
    if (!ast || msgs.some((m) => m.fatal)) {
        violations.push(`PARSE: script無法解析: ${msgs.map((m) => m.message).join('; ')}`)
        return { violations, stats }
    }

    //匯入: 凡來源路徑含isPropUnchanged者, 恰一個且須為共用模組之預設匯入
    let imps = ast.body.filter((n) => n.type === 'ImportDeclaration' && /ispropunchanged/i.test(String(n.source.value)))
    stats.importsOfName = imps.length
    if (imps.length !== 1) {
        violations.push(`IMPORT_COUNT: 來源含isPropUnchanged之匯入須恰1個, 實際${imps.length}個`)
    }
    for (let imp of imps) {
        if (imp.source.value !== SHARED_SPECIFIER) {
            violations.push(`IMPORT_SOURCE: 須自${SHARED_SPECIFIER}匯入, 實際為${imp.source.value}`)
        }
    }
    let imp = imps.find((n) => n.source.value === SHARED_SPECIFIER)
    let def = imp && imp.specifiers.length === 1 && imp.specifiers[0].type === 'ImportDefaultSpecifier' ? imp.specifiers[0] : null
    if (imp && !def) {
        violations.push('IMPORT_SPEC: 須為單一預設匯入(import x from ...)')
    }
    if (!def) {
        if (!imp) {
            violations.push(`IMPORT_MISSING: 找不到自${SHARED_SPECIFIER}之匯入`)
        }
        return { violations, stats }
    }
    let local = def.local.name
    stats.local = local

    //元件選項物件之watch
    let exp = ast.body.find((n) => n.type === 'ExportDefaultDeclaration')
    let watch = exp && exp.declaration.type === 'ObjectExpression' ? findProp(exp.declaration, 'watch') : null
    if (!watch || watch.value.type !== 'ObjectExpression') {
        violations.push('WATCH_MISSING: export default之選項物件須含watch物件')
        return { violations, stats }
    }
    stats.watchKeys = watch.value.properties.map(keyName)

    //三個watcher之處理函數
    for (let name of GUARDED_WATCHERS) {
        let fn = handlerOf(findProp(watch.value, name))
        if (!fn) {
            violations.push(`HANDLER_MISSING:${name}: 找不到watch.${name}之處理函數`)
            continue
        }
        let why = checkGuard(fn, local)
        if (why) {
            violations.push(`GUARD:${name}: ${why}`)
        }
        else {
            stats.guarded.push(name)
        }
    }

    //識別字之引用: 匯入1處 + 每個受守watcher之判斷1處, 其餘皆為多餘(他處呼叫, 別名再指派, 取反等)
    walk(ast, (n) => {
        if (n.type === 'Identifier' && n.name === local) {
            stats.refCount++
        }
    })
    let expectRef = 1 + stats.guarded.length
    if (stats.refCount !== expectRef) {
        violations.push(`EXTRA_REF: ${local}之識別字應僅有匯入1處與三個watcher之判斷, 預期${expectRef}處, 實際${stats.refCount}處`)
    }

    return { violations, stats }
}
