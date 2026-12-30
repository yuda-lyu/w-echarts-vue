import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'


//示範頁(src/AppZoneWEchartsVue.vue)為使用端抄寫之範例, 其設定須前後一致且有作用; 以原始碼掃描驗, 畫面不在此驗
let root = fileURLToPath(new URL('..', import.meta.url))


describe('AppZoneWEchartsVue(示範頁)', function() {

    let src = fs.readFileSync(path.join(root, 'src', 'AppZoneWEchartsVue.vue'), 'utf8').replace(/\r\n/g, '\n')

    it('同一圖表有多個縮放器者, 各縮放器之範圍相同且為全部(作用於同一軸, 範圍不同時後者之值不生效)', function() {
        let blocks = [...src.matchAll(/\n( *)dataZoom: \[\{\n([\s\S]*?)\n\1\}\]/g)].map((m) => m[2])
        assert.equal(blocks.length, 2) //折線、面積
        for (let block of blocks) {
            let vs = [...block.matchAll(/\bstart: (\S+),\n\s*end: (\S+?),?\n/g)].map((m) => [m[1], m[2]])
            assert.deepEqual(vs, [['0', '100'], ['0', '100']])
        }
    })

    it('三維座標之光源強度只給於系列之著色會受光源影響者', function() {
        let blocks = [...src.matchAll(/\n( *)grid3D: \{([\s\S]*?)\n\1\}[\s\S]*?\bseries: \[\{([\s\S]*?)\n\1\}\]/g)]
        assert.equal(blocks.length, 3)
        let colors = blocks.filter((m) => /shading: 'color'/.test(m[3]))
        assert.equal(colors.length, 1) //前提: 掃得到不受光源影響者
        assert.deepEqual(colors[0][2].split('\n').map((v) => v.trim()).filter((v) => v), ['boxWidth: 200,', 'boxDepth: 80']) //只留尺寸
    })

})
