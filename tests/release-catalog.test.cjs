const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { parse, compileScript } = require('vue/compiler-sfc')
const ts = require('typescript')

const filename = path.resolve(__dirname, '../src/views/vvHomework/releases/index.vue')
const script = compileScript(parse(fs.readFileSync(filename, 'utf8'), { filename }).descriptor, { id: 'releases' })
const { outputText } = ts.transpileModule(script.content, {
 compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
})

test('主目录失效后即使清理预览有效也不得继续删除', async () => {
 const file = path.join(path.dirname(filename), 'cleanupDialog.vue')
 const source = compileScript(parse(fs.readFileSync(file, 'utf8'), { filename: file }).descriptor, { id: 'cleanup' })
 const js = ts.transpileModule(source.content, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
 const component = {}
 let calls = 0
 const imports = {
  vue: { ...require('vue'), onMounted() {}, onBeforeUnmount() {} },
  'element-plus': { ElMessageBox: { confirm: async () => {} } },
  '/@/api/vvHomework': { homeworkError: e => e.message },
  '/@/api/vvHomework/releases': {
   previewReleaseCleanup: async () => ({ data: { candidates: [{ sequence: 1, size: 1 }], maxSelection: 1 } }),
   cleanupReleasePackages: async () => { calls++; throw Error('不应删除') }
  }
 }
 new Function('require', 'exports', js)(name => imports[name] || {}, component)
 const props = { writeBlocked: false }
 const dialog = component.default.setup(props, { expose() {}, emit() {} })
 await dialog.refresh()
 dialog.selected.value = [1]
 const pending = dialog.removeSelected()
 props.writeBlocked = true
 await pending
 await dialog.removeSelected()
 assert.equal(calls, 0)
})

async function setup() {
 const catalog = { active: 2, highest: 2, policyRevision: 7, entries: [
  { sequence: 1, status: 'PUBLISHED' }, { sequence: 2, status: 'PUBLISHED', policyProtocol: 2 },
  { sequence: 3, status: 'READY' }
 ] }
 const calls = []
 const api = {
  getReleases: async () => ({ data: { catalog, publicBase: 'https://ads-api.xrc666.com/api/v1/homework/updates' } }),
  changeRelease: async (action, sequence) => { calls.push([action, sequence]); throw Error('响应中断') },
  saveReleasePolicy: async input => { calls.push([input.mode, input.revision]); throw Error('响应中断') },
  homeworkError: e => e.message
 }
 const imports = {
  vue: { ...require('vue'), onMounted() {}, onBeforeUnmount() {} },
  'element-plus': { ElMessageBox: { confirm: async () => {} }, ElMessage: { success() {} } },
  '/@/api/vvHomework/releases': api, '/@/api/vvHomework': api
 }
 const component = {}
 new Function('require', 'exports', outputText)(name => imports[name] || {}, component)
 const page = component.default.setup({}, { expose() {} })
 assert.equal(await page.load(), true)
 return { page, api, calls, rows: page.catalog.value.entries }
}

test('刷新失败保留旧目录，标示过期，禁止写入；成功刷新后允许撤回历史版本', async () => {
 const { page, api, calls, rows } = await setup()
 const read = api.getReleases
 api.getReleases = async () => { throw Error('读取失败') }
 assert.equal(await page.load(), false)
 assert.equal(page.catalog.value.active, 2)
 assert.match(page.error.value, /旧|过期|上次/)
 await page.change('publish', rows[2])
 assert.deepEqual(calls, [])
 api.getReleases = read
 await page.load()
 await page.change('withdraw', rows[0])
 assert.deepEqual(calls, [['withdraw', 1]])
})

test('杭州现役版本不可撤回', async () => {
 const { page, calls, rows } = await setup()
 await page.change('withdraw', rows[1])
 assert.deepEqual(calls, [])
})

test('并发确认和发布响应中断后再次点击均不会重复发布', async () => {
 const { page, calls, rows } = await setup()
 const publish = () => page.change('publish', rows[2])
 await Promise.all([publish(), publish()])
 await publish()
 assert.deepEqual(calls, [['publish', 3]])
})

test('策略保存失败必须重新读取策略和修订号', async () => {
 const { page, api, calls } = await setup()
 page.openPolicy()
 page.policy.mode = 'automatic'
 await page.savePolicy()
 await page.savePolicy()
 assert.deepEqual(calls, [['automatic', 7]])
 const read = api.getReleases
 api.getReleases = async () => {
  const result = await read()
  result.data.catalog.policyRevision = 8
  return result
 }
 await page.reloadPolicy()
 await page.savePolicy()
 assert.deepEqual(calls, [['automatic', 7], ['manual', 8]])
})
