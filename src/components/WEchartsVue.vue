<template>
    <!-- ref=$self為供外部存取繪圖容器之用; 寬高由外部以style給予 -->
    <div ref="$self" class="w-echarts-vue" v-domresize="resizeOpt" @domresize="onDomResize"></div>
</template>

<script>
import domResize from 'w-component-vue/src/js/domResize.mjs'
import iniEcharts from '../js/iniEcharts.mjs'
import parseAutoresize from '../js/parseAutoresize.mjs'
import isPropUnchanged from 'w-component-vue/src/js/isPropUnchanged.mjs'
import getContainerSize from '../js/getContainerSize.mjs'


//echarts, 直接引用echarts與echarts-gl不使用cdn
//注意: 本組件直接以echarts原生API實作生命週期(init, setOption, resize, dispose)與事件轉發,
//不使用vue-echarts, 因其runtime依賴vue-demi, 而vue-demi出廠為Vue3模式須靠postinstall切換,
//npm>=12/pnpm>=10/bun預設封鎖依賴套件install scripts, 下游以src方式引用本套件時會靜默停在Vue3模式而壞掉;
//直接實作後全依賴樹零install script, 下游任意套件管理器與打包器皆零設定可用
let echarts = iniEcharts()


/**
 * echarts繪圖組件, 已內含echarts全量圖表與組件, 以及echarts-gl之3D圖表(bar3D, line3D, scatter3D, surface等), 不須自cdn額外引用
 *
 * 注意: 組件本身不帶預設高度, 須由外部給予寬高(例如style="width:620px; height:300px;"), 否則因高度為0而看不見圖形
 *
 * 組件所用之echarts可由靜態屬性WEchartsVue.echarts取得, 註冊主題(registerTheme)、註冊地圖(registerMap)與跨圖表連動(connect)須以其呼叫; 以npm之dist或瀏覽器載入本組件者, 另行載入之echarts與其為不同份, 對其註冊者組件讀不到
 *
 * @vue-prop {Object} [options={}] 輸入echarts設定物件，即echarts之option，預設{}。變更時自動重繪：給予新物件(參照改變)採整體置換(notMerge)，原物件內變更(mutation)採合併更新，與vue-echarts語意一致；合併更新時echarts不移除既有之series等元件，故於原物件內刪減series者舊系列仍會顯示，須改給新物件，或以updateOptions給{replaceMerge:['series']}；內容使echarts拋錯者(例如長條圖未給座標軸)，其後變更options時以新內容重建圖表而恢復
 * @vue-prop {String|Object} [theme=''] 輸入echarts主題字串或主題設定物件，字串為已使用WEchartsVue.echarts.registerTheme註冊之主題名稱，變更時會自動銷毀重建圖表，主題設定物件內之變更(mutation)亦同，內容相同之新物件(例如模板物件字面值於每次重繪產生者)不視為變更，與initOptions同時變更時只重建一次，預設''
 * @vue-prop {Object} [initOptions={}] 輸入echarts初始化設定物件，即echarts.init之opts，可設定renderer('canvas'或'svg')、locale、devicePixelRatio等，變更時會自動銷毀重建圖表，內容相同之新物件不視為變更，預設{}
 * @vue-prop {Object} [updateOptions={}] 輸入echarts更新設定物件，即echarts之setOption之opts，可設定notMerge、replaceMerge、lazyUpdate等，notMerge為undefined或null者視為未給，lazyUpdate為true者於下一幀才套用(含首次繪製，其事件晚於父層之mounted)，預設{}
 * @vue-prop {String} [group=''] 輸入圖表群組名稱字串，供WEchartsVue.echarts.connect跨圖表連動使用，預設''
 * @vue-prop {Boolean} [manualUpdate=false] 輸入是否關閉options之深度監聽布林值，若為true則不走訪options內容且變更options不會自動重繪，須自行取得實例呼叫setOption更新，適用於資料量龐大時，由true改為false之當下不重繪(同時於原物件內所做之變更亦不計)，其後變更options才自動重繪，預設false
 * @vue-prop {Boolean} [loading=false] 輸入是否顯示讀取中動畫布林值，預設false
 * @vue-prop {Object} [loadingOptions={}] 輸入讀取中動畫設定物件，即echarts之showLoading之opts，可設定text、color、maskColor等，內容相同之新物件不視為變更，預設{}
 * @vue-prop {Boolean|Object} [autoresize=true] 輸入是否於容器尺寸改變時自動重繪布林值，亦可給物件設定{throttle,onResize}，throttle為節流毫秒數(取整，0為不節流，超過計時器上限2147483647視為未給)預設100，onResize為圖表依新尺寸重繪後之通知函數(呼叫時已完成繪製，可直接讀取新版面)，容器尺寸與圖表一致或容器隱藏(寬或高為0)時不重繪亦不通知，僅啟用狀態或throttle改變時(含原物件內變更)才重新綁定監聽，預設true
 * @vue-event {Object} * 對外轉發echarts之全部事件，例如click、mouseover、legendselectchanged、datazoom、finished等，含首次繪製所觸發者(例如updated、finished)，回傳事件參數物件(finished沒有參數)；zrender事件以zr:前綴綁定，例如@zr:click；掛載後增減之監聽隨之生效，修飾字.once只觸發一次(圖表重建後亦不再觸發)，.capture與.passive對組件事件無作用
 */
export default {
    echarts, //靜態屬性, 供使用端以WEchartsVue.echarts呼叫registerTheme、connect等; 須為組件所用之同一份, 使用端另行載入之echarts不與其共用註冊內容
    directives: {
        domresize: domResize(),
    },
    props: {
        options: {
            type: Object,
            default: () => ({}),
        },
        theme: {
            type: [String, Object],
            default: () => '',
        },
        initOptions: {
            type: Object,
            default: () => ({}),
        },
        updateOptions: {
            type: Object,
            default: () => ({}),
        },
        group: {
            type: String,
            default: () => '',
        },
        manualUpdate: {
            type: Boolean,
            default: () => false,
        },
        loading: {
            type: Boolean,
            default: () => false,
        },
        loadingOptions: {
            type: Object,
            default: () => ({}),
        },
        autoresize: {
            type: [Boolean, Object],
            default: () => true,
        },
    },
    data: function() {
        //chart為echarts實例, 不可放入data, 否則Vue會對其深層響應化(遞迴defineProperty), 造成效能問題, 故於init時直接掛this成非響應式屬性
        //resizeOpt為v-domresize之設定, 僅於autoresize之啟用狀態或throttle改變時更換
        //nRebuild為要求重建圖表之累計次數, 改變時由其watcher重建
        return {
            resizeOpt: this.genResizeOpt(this.autoresize),
            nRebuild: 0,
        }
    },
    mounted: function() {
        //console.log('mounted')

        let vo = this

        //init
        vo.init()

    },
    beforeDestroy: function() {
        //console.log('beforeDestroy')

        let vo = this

        //clear
        vo.clear()

    },
    watch: {

        options: function(nv, ov) {
            let vo = this

            //參照未變, 為原物件內變更(例如$set新增鍵), 由optionsAuto處理
            if (nv === ov) {
                return
            }

            //manualUpdate, 關閉自動重繪
            if (vo.manualUpdate) {
                return
            }

            //updateChart, 參照改變(給予新物件)採整體置換
            vo.updateChart(true)

        },

        optionsAuto: {
            deep: true,
            handler: function(nv, ov) {

                //參照改變由options處理, 切換manualUpdate(與null互換)不重繪
                if (nv !== ov || !nv) {
                    return
                }

                //updateChart, 原物件內變更採合併更新
                this.updateChart(false)

            },
        },

        theme: {
            deep: true,
            handler: function(nv, ov) {
                //模板物件字面值每次重繪皆為新物件, 內容相同時不重建
                if (isPropUnchanged(nv, ov)) {
                    return
                }
                this.nRebuild++
            },
        },

        initOptions: {
            deep: true,
            handler: function(nv, ov) {
                //模板物件字面值每次重繪皆為新物件, 內容相同時不重建
                if (isPropUnchanged(nv, ov)) {
                    return
                }
                this.nRebuild++
            },
        },

        //須列於會改變nRebuild之各watcher之後: Vue依建立順序執行, 故同一批內之各項變更只重建一次, 且仍於該批內完成
        nRebuild: function() {
            this.reinit()
        },

        group: function(nv) {
            let chart = this.getChart()
            if (chart) {
                chart.group = nv || ''
            }
        },

        loading: function() {
            this.updateLoading()
        },

        loadingOptions: {
            deep: true,
            handler: function(nv, ov) {
                //模板物件字面值每次重繪皆為新物件, 內容相同時不重新顯示
                if (isPropUnchanged(nv, ov)) {
                    return
                }
                this.updateLoading()
            },
        },

        autoresize: {
            deep: true,
            handler: function(nv) {
                let vo = this

                //僅於啟用狀態或節流毫秒數改變時更換設定(v-domresize隨之重建偵測器); onResize於觸發時才讀取, 故模板物件字面值(每次重繪皆為新物件)或更換onResize皆不需更換
                //與使用中之設定比較而不與舊值比較, 因原物件內變更時新舊值為同一參照; 停用時設定為false, 其throttle為undefined, 故比較throttle即含啟用狀態
                let opt = vo.genResizeOpt(nv)
                if (opt.throttle === vo.resizeOpt.throttle) {
                    return
                }

                vo.resizeOpt = opt
            },
        },

        //父組件每次重繪皆可能產生新的$listeners, 由syncEvents比對事件名稱後增減
        $listeners: function() {
            this.syncEvents()
        },

    },
    computed: {

        /**
         * 供深度監聽之options, manualUpdate為true時為null, 使監聽不走訪options內容(內部使用)
         */
        optionsAuto: function() {
            return this.manualUpdate ? null : this.options
        },

    },
    methods: {

        /**
         * 初始化圖表, 建立echarts實例並綁定事件與讀取中動畫(內部使用)
         */
        init: function() {
            let vo = this

            //el
            let el = vo.$refs['$self']
            if (!el) {
                return
            }

            //init
            let chart = echarts.init(el, vo.theme || null, vo.initOptions || {})

            //chart, 掛this成非響應式屬性
            vo.chart = chart

            //group
            if (vo.group) {
                chart.group = vo.group
            }

            //syncEvents, 新圖表尚未綁定任何事件; 先於setOption, 使其拋錯時事件亦已綁定
            vo.events = new Map()
            vo.syncEvents()

            //lazy, 新圖表尚無延後套用之設定
            vo.lazy = false

            //setOption
            vo.applyOptions(chart, vo.updateOptions || {})

            //updateLoading
            vo.updateLoading()

        },

        /**
         * 以目前options呼叫圖表之setOption, 並記錄是否完成(內部使用)
         *
         * 拋錯時(例如長條圖未給座標軸)echarts可能停在處理中之狀態而略過其後之setOption, 故先記為未完成, 由updateChart於下次更新時重建圖表
         *
         * 給lazyUpdate者於下一幀才套用, 其拋錯不經此處, 由checkLazy於該幀後判定; 該判定之前即再更新者(例如使用端於拋錯時隨即改options), echarts略過setOption時不讀取其設定, 故前次為延後套用者另以本次之lazyUpdate有無被讀取判定是否被略過, 被略過即要求重建
         */
        applyOptions: function(chart, opt) {
            let vo = this

            //o, 前次為延後套用者另記lazyUpdate有無被讀取, 其餘原樣傳入
            let read = false
            let o = opt
            if (vo.lazy) {
                o = {
                    ...opt,
                    get lazyUpdate() {
                        read = true
                        return opt.lazyUpdate
                    },
                }
            }

            //setOption
            vo.failed = true //同chart, 掛this成非響應式屬性
            chart.setOption(vo.options || {}, o)
            vo.failed = false

            //被略過, 以目前options重建
            if (vo.lazy && !read) {
                vo.nRebuild++
            }

            //lazy, 本次為延後套用者
            vo.lazy = !!opt.lazyUpdate
            if (vo.lazy && !opt.silent) {
                vo.checkLazy(chart)
            }

        },

        /**
         * 延後套用者於下一幀仍未完成時記為失敗, 使下次更新時重建圖表(內部使用)
         *
         * echarts於該幀套用完成即送出updated事件, 拋錯者不送; 其幀迴圈先登記, 故本處登記之函數於其後執行. 給silent者恆不送出updated而無從判定, 不呼叫本函數
         */
        checkLazy: function(chart) {
            let vo = this
            let done = false
            let onUpdated = () => {
                done = true
            }
            let check = () => {
                if (chart.isDisposed()) {
                    return
                }
                chart.off('updated', onUpdated)
                if (!done) {
                    vo.failed = true
                }
            }
            chart.on('updated', onUpdated)
            if (typeof window.requestAnimationFrame === 'function') {
                window.requestAnimationFrame(check)
            }
            else {
                setTimeout(check, 16) //無此函數之環境(例如預設之jsdom), echarts以16毫秒之計時器代替幀且已先登記; 同時長者依登記順序執行, 不可更短
            }
        },

        /**
         * 使圖表綁定之事件與$listeners一致(內部使用)
         *
         * 圖表上每個事件名稱只綁一個轉發函數, 觸發時以$emit交由Vue分派至各監聽函數, 故更換監聽函數與修飾字.once之語意皆同Vue之組件事件
         */
        syncEvents: function() {
            let vo = this

            //chart
            let chart = vo.getChart()
            if (!chart) {
                return
            }

            //names, 剝除Vue事件修飾前綴(~為once, &為passive, !為capture)
            let names = new Set(Object.keys(vo.$listeners).map((key) => key.replace(/^[~!&]+/, '')))

            //call, zr:前綴為zrender事件, 其餘為echarts事件
            let call = (method, name, fn) => {
                if (name.indexOf('zr:') === 0) {
                    chart.getZr()[method](name.slice(3), fn)
                }
                else {
                    chart[method](name, fn)
                }
            }

            //off
            vo.events.forEach((fn, name) => {
                if (!names.has(name)) {
                    call('off', name, fn)
                    vo.events.delete(name)
                }
            })

            //on
            names.forEach((name) => {
                if (!vo.events.has(name)) {
                    let fn = (...args) => {
                        vo.$emit(name, ...args)
                    }
                    call('on', name, fn)
                    vo.events.set(name, fn)
                }
            })

        },

        /**
         * 以目前options更新圖表, notMerge為是否整體置換布林值, updateOptions有給notMerge(非undefined、null)者以其為準(內部使用)
         */
        updateChart: function(notMerge) {
            let vo = this

            //chart
            let chart = vo.getChart()
            if (!chart) {
                return
            }

            //failed, 前次setOption拋錯者以目前options重建
            if (vo.failed) {
                vo.nRebuild++
                return
            }

            //setOption, 新物件採整體置換而原物件內變更採合併更新, 與vue-echarts語意一致
            let opt = { ...vo.updateOptions }
            if (opt.notMerge == null) {
                opt.notMerge = notMerge
            }
            vo.applyOptions(chart, opt)

        },

        /**
         * 銷毀並重建圖表, 由nRebuild改變時呼叫(內部使用)
         */
        reinit: function() {
            let vo = this

            //clear
            vo.clear()

            //init
            vo.init()

        },

        /**
         * 更新讀取中動畫(內部使用)
         */
        updateLoading: function() {
            let vo = this

            //chart
            let chart = vo.getChart()
            if (!chart) {
                return
            }

            //showLoading, hideLoading, echarts會將預設值寫入傳入之設定物件, 故給予複本, 避免改到使用端物件而使watcher誤判內容已變更
            if (vo.loading) {
                chart.showLoading('default', { ...vo.loadingOptions })
            }
            else {
                chart.hideLoading()
            }

        },

        /**
         * 產生v-domresize之設定, autoresize停用時為false(不建立偵測器)(內部使用)
         *
         * 以w-component-vue之v-domresize(wsemi domDetect: ResizeObserver, 並處理元素消失與重建, 不支援時退回輪詢)監聽容器尺寸:
         * event為'resize'只聽容器尺寸, 視窗改變而容器不變時不重繪; sync於ResizeObserver回呼內(繪製前)發出使圖表於同一幀重繪; tolerancePixel為0使1px之變化亦發出;
         * getSize以與echarts相同之方式量測容器(clientWidth扣除padding), 故只改padding而外框不變者亦重繪; getBase為圖表目前尺寸,
         * 故尺寸一致時(含掛載時與由隱藏轉顯示時)不重繪而不中斷進場動畫, 且與回報次序無關, 同一幀內之尺寸變化(圖剛建立、父組件重繪、捲軸出現)不會遺漏
         */
        genResizeOpt: function(autoresize) {
            let vo = this
            let ar = parseAutoresize(autoresize)
            if (!ar.enabled) {
                return false
            }
            return {
                event: 'resize',
                sync: true,
                tolerancePixel: 0,
                throttle: ar.throttle,
                getSize: getContainerSize,
                getBase: vo.getChartSize,
            }
        },

        /**
         * 取得圖表目前尺寸, 供v-domresize比較, initOptions指定寬高(非'auto')之維度不隨容器變化故回傳null(不比較), 尚無圖表時回傳null(內部使用)
         */
        getChartSize: function() {
            let vo = this

            //chart
            let chart = vo.getChart()
            if (!chart) {
                return null
            }

            //fixedWidth, fixedHeight
            let io = vo.initOptions || {}
            let fixedWidth = io.width != null && io.width !== 'auto'
            let fixedHeight = io.height != null && io.height !== 'auto'

            return {
                width: fixedWidth ? null : chart.getWidth(),
                height: fixedHeight ? null : chart.getHeight(),
            }
        },

        /**
         * 容器尺寸與圖表不一致時(由v-domresize判定)重繪(內部使用)
         */
        onDomResize: function() {
            let vo = this

            //chart
            let chart = vo.getChart()
            if (!chart) {
                return
            }

            //resize
            chart.resize()

            //flush, echarts之resize不會同步繪製重排後之畫面(待下一幀), 於此立即繪製,
            //使onResize內可直接讀取新尺寸之畫面元素(例如getZr().storage.getDisplayList()), 並避免ResizeObserver回呼後之該幀顯示舊版面
            chart.getZr().flush()

            //onResize, 於觸發時才讀取, 故更換onResize不需重綁
            let { onResize } = parseAutoresize(vo.autoresize)
            if (onResize) {
                onResize()
            }

        },

        /**
         * 銷毀圖表(內部使用), 容器尺寸監聽由v-domresize隨組件解除
         */
        clear: function() {
            let vo = this

            //dispose
            let chart = vo.getChart()
            if (chart) {
                chart.dispose()
            }
            vo.chart = null

        },

        /**
         * 取得內部echarts實例, 供外部呼叫echarts原生方法(setOption, resize, getDataURL, dispatchAction等)之用
         * 因echarts實例於組件掛載後才建立, 故初始化前呼叫會回傳null
         * 實例由組件於卸載時dispose, 不須自行呼叫; 若自行dispose則視為無圖表而回傳null, 組件不再更新圖表, 至theme或initOptions變更時才重建
         *
         * @returns {Object|null} 回傳echarts實例物件, 若尚未初始化或已dispose則回傳null
         */
        getChart: function() {
            let chart = this.chart
            return chart && !chart.isDisposed() ? chart : null
        },

    },
}
</script>

<style scoped>
.w-echarts-vue {
    display: block;
}
</style>
