const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const Vue = require('vue')
const { parse, compileScript, compileTemplate } = require('vue/compiler-sfc')
const axios = require('axios')
const qs = require('qs')

const read = file => fs.readFileSync(path.resolve(__dirname, '../src', file), 'utf8')
const base = '/api/v1/system/vvHomework/'
const win = { platform: 'windows', channel: 'stable' }
const android = { platform: 'android', channel: 'manual' }
const build = 1798607849795
const id = 'a'.repeat(32)
const candidate = { id: 'pc-batch', kind: 'PC_UI', summary: '列表样式', scope: 'abc..def', build: 0, displayVersion: '' }
const task = { ...candidate, id, action: 'publish', status: 'ACCEPTED', stage: 'QUEUE', elapsedMs: 913 }
function snapshot() {
 const item = { displayVersion: '', version: '0.2.0', status: 'PUBLISHED', online: 3, ready: 2, jobs: 1, downloadable: true }
 return {
  enabled: true, ...win, currentBuild: build, revision: 346, online: 4, updatedAt: 1000, statsAvailable: true,
  policy: { mode: 'auto_download', minimumBuild: 0, effectiveAt: 0, reason: '' },
  versions: [{ ...item, build }, { ...item, build: build - 1, online: 1, recoverable: true, notes: '原公告' }],
  candidates: [candidate], logs: [{ taskId: id, action: 'publish', stage: 'CHECK', actor: 8, at: 100, build, status: 'FAILED', detail: '校验未通过' }]
 }
}

function evaluate(text, imports, globals = {}) {
 const code = ts.transpileModule(text.replaceAll('import.meta.env.VITE_API_URL', '"https://fixture.invalid"')
  .replaceAll('import.meta.env.BASE_URL', '"/"'), {
  reportDiagnostics: true, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
 })
 assert.deepEqual(code.diagnostics, [])
 const result = {}
 new Function('require', 'exports', ...Object.keys(globals), code.outputText)(name => imports[name] || {}, result, ...Object.values(globals))
 return result
}

function transport() {
 const ads = [], direct = []
 const ok = (config, data) => ({ config, headers: {}, status: 200, statusText: 'OK', data: { code: 0, data } })
 const imports = {
  '/@/utils/storage': { Session: { get: key => key === 'token' ? 'login-fixture' : { id: 7 } } },
  '/@/api/vvHomework/direct': { vvManagementPrefix: base, directVVRequest: async config => {
   direct.push(config)
   return ok(config, {})
  } },
  axios: { default: { create: options => axios.create({ ...options, adapter: async config => {
   ads.push(config)
   return ok(config, config.method === 'post' ? { task } : snapshot())
  } }) } }, qs: { default: qs }
 }
 const request = imports['/@/utils/request'] = evaluate(read('utils/request.ts'), imports)
 return { ads, direct, request: request.default, api: () => evaluate(read('api/vvHomework/releaseCenter.ts'), imports) }
}

test('仅中心查询和提交走 ADS 会话，旧管理操作及相邻路径仍用原传输', async () => {
 const f = transport()
 for (const [path, method, operation] of [
  ['release/list', 'get', 'center'], ['release/publish', 'post', 'center'],
  ['release/list', 'get', 'notes'], ['release/publish', 'post', 'notes'],
  ['release/list', 'post', 'center'], ['release/publish', 'get', 'center'], ['user/list', 'get', 'center']
 ]) await f.request({ url: base + path, method, params: { operation } })
 assert.deepEqual(f.ads.map(c => c.url), [base + 'release/list', base + 'release/publish'])
 assert.equal(f.direct.length, 5)
 for (const c of f.ads) assert.equal(c.headers.get('Authorization'), 'Bearer login-fixture')
 for (const c of f.direct) assert.equal(c.headers.has('Authorization'), false)
})

test('中心 API 按平台、渠道与原任务号读取，提交候选不附带路径、旧票据或自动重发', async () => {
 const f = transport(), api = f.api(), signal = new AbortController().signal
 const cmd = { ...win, requestId: id, action: 'publish', revision: 346, candidateId: candidate.id }
 await api.readCenter({ ...win, taskId: id }, signal)
 await api.readCenter({ ...win, requestId: id }, signal)
 await api.sendCenter(cmd, signal)
 assert.deepEqual(f.ads[0].params, { operation: 'center', ...win, taskId: id })
 assert.deepEqual(f.ads[1].params, { operation: 'center', ...win, requestId: id })
 assert.deepEqual(f.ads[2].params, { operation: 'center' })
 assert.deepEqual(JSON.parse(f.ads[2].data), cmd)
 assert.equal(f.ads[2].__retriedAfterTokenRefresh, true)
 assert.equal(f.direct.length, 0)
})

function compile(file, imports, globals = {}) {
 const { descriptor, errors } = parse(read(file), { filename: file })
 assert.deepEqual(errors, [])
 const script = compileScript(descriptor, { id: 'center' })
 const template = compileTemplate({ id: 'center', filename: file, source: descriptor.template.content,
  compilerOptions: { bindingMetadata: script.bindings } })
 assert.deepEqual(template.errors, [])
 return evaluate(script.content, imports, globals).default
}

function fixture() {
 const f = { actor: 7, manage: true, data: snapshot(), gets: [], posts: [], clicks: [], events: [], prompts: [], memory: new Map() }
 f.read = () => f.data
 f.send = () => ({ task })
 const api = {
  async readCenter(query, signal) { f.gets.push({ query, signal }); return f.read(query) },
  async sendCenter(cmd) { f.posts.push(cmd); return f.send(cmd) }
 }
 const imports = {
  vue: { ...Vue, onMounted(fn) { f.mount = fn }, onActivated() {}, onBeforeUnmount(fn) { f.close = fn }, onDeactivated() {} },
  '/@/api/vvHomework/releases': { async getReleases() { f.legacyReads++ } },
  'element-plus': { ElMessage: { success() {}, error() {} }, ElMessageBox: { async confirm(message) {
   f.prompts.push(message)
   if (f.cancel) throw Error('取消')
  } } },
  '/@/api/vvHomework/releaseCenter': api,
  '/@/utils/authFunction': { auth: permission => permission === base.slice(1) + 'release/publish' && f.manage },
  '/@/utils/storage': { Session: { get: key => key === 'token' ? 'fixture' : { id: f.actor } } },
  '/@/api/vvHomework': { beijingTime: value => value, homeworkError: e => e.message }
 }
 const localStorage = { setItem: (k, v) => f.memory.set(k, v), getItem: k => f.memory.get(k) ?? null, removeItem: k => f.memory.delete(k) }
 const document = { createElement() { return { click() { f.clicks.push(this.href) } } } }
 f.legacyReads = 0
 const component = compile('views/vvHomework/releaseCenter/index.vue', imports, { document, localStorage, setTimeout: () => 1, clearTimeout() {} })
 f.open = () => component.setup({}, { expose() {}, emit: name => f.events.push(name) })
 f.page = f.open()
 return f
}

test('停用、查询失败或越界数据不放行，不回退到旧页面', async () => {
 const f = fixture()
 f.read = () => { throw Error('断开') }
 await f.page.refresh()
 assert.ok(f.page.error.value)
 for (const invalid of [{}, { ...snapshot(), ...android }]) {
  f.read = () => invalid
  await f.page.refresh()
  assert.ok(f.page.error.value)
  await f.page.publish(candidate)
 }
 assert.deepEqual(f.events, [])
 assert.equal(f.posts.length, 0)
 f.read = () => ({ enabled: false })
 await f.page.refresh()
 assert.deepEqual(f.events, [])
 assert.equal(f.page.disabled.value, true)
 assert.equal(f.legacyReads, 0)
})

test('相同版本展示全部历史构建，日志按编号、时间、人员和结果过滤，统计区分零与不可用', async () => {
 const f = fixture(), p = f.page
 await p.refresh()
 assert.equal(p.coverage.value, '75.00%')
 for (const keyword of ['V0.2.0', '0.2.0']) {
  p.filter.keyword = keyword
  assert.deepEqual(p.versions.value.map(v => v.build), [build, build - 1])
 }
 p.filter.keyword = String(build)
 assert.deepEqual(p.versions.value.map(v => v.build), [build])
 Object.assign(p.filter, { actor: '8', range: [95, 105], status: 'FAILED' })
 assert.equal(p.logs.value.length, 1)
 for (const [key, wrong] of [['actor', '7'], ['status', 'RUNNING'], ['range', [101, 200]], ['keyword', '0.2.1']]) {
  const before = p.filter[key]
  p.filter[key] = wrong
  assert.equal(p.logs.value.length, 0)
  p.filter[key] = before
 }
 f.data = { ...snapshot(), online: 0 }
 await p.refresh()
 assert.equal(p.coverage.value, '暂无在线用户')
 f.data = { ...snapshot(), statsAvailable: false }
 await p.refresh()
 assert.equal(p.coverage.value, '统计暂不可用')
})

test('未编号候选一次受理，不重复确认或提交，按服务端任务恢复，正式指针与验收分离', async () => {
 const f = fixture(), p = f.page
 await p.refresh()
 f.data = { ...snapshot(), task }
 await Promise.all([p.publish(candidate), p.publish(candidate)])
 assert.equal(f.prompts.length, 0)
 assert.equal(f.posts.length, 1)
 assert.match(f.posts[0].requestId, /^[a-f0-9]{32}$/)
 assert.deepEqual(f.posts[0], { ...win, requestId: f.posts[0].requestId, candidateId: candidate.id, action: 'publish', revision: 346 })
 assert.equal(p.current.value.build, build)
 assert.match(p.taskLabel.value, /受理/)
 f.close()
 const reopened = f.open()
 await reopened.refresh()
 assert.equal(f.gets.at(-1).query.taskId, id)
 const next = { ...snapshot().versions[0], build: build + 1, displayVersion: '0.2.1' }
 f.data = { ...snapshot(), currentBuild: next.build, versions: [next, ...snapshot().versions], task: { ...task, build: next.build, status: 'SWITCHED' } }
 await reopened.refresh()
 assert.equal(reopened.current.value.build, next.build)
 assert.equal(reopened.taskLabel.value, '已切换，待核验')
 await reopened.publish(candidate)
 assert.equal(f.posts.length, 1)
 f.data = { ...f.data, task: { ...f.data.task, status: 'COMPLETED' } }
 await reopened.refresh()
 assert.equal(reopened.taskLabel.value, '发布完成')
 assert.equal(f.memory.size, 0)
})

test('写入断线后只按原请求核账，不能用另一账号或平台覆盖原凭据', async () => {
 const f = fixture()
 await f.page.refresh()
 f.send = () => { throw Error('断开') }
 await f.page.publish(candidate)
 await f.page.publish(candidate)
 assert.equal(f.posts.length, 1)
 const p = f.open()
 await p.refresh()
 assert.equal(f.gets.at(-1).query.requestId, f.posts[0].requestId)
 await p.publish(candidate)
 assert.equal(f.posts.length, 1)
 f.actor = 8
 await f.open().refresh()
 assert.equal(f.gets.at(-1).query.requestId, undefined)
 assert.equal(f.memory.size, 1)
})

test('只读与 Android 不提交 PC 发布，旧读晚到不得覆盖新渠道', async () => {
 const f = fixture(), p = f.page
 f.manage = false
 await p.refresh()
 await p.publish(candidate)
 await p.download(f.data.versions[0])
 assert.equal(f.posts.length, 0)
 const wait = Promise.withResolvers()
 f.read = query => query.platform === 'windows' ? wait.promise : { ...snapshot(), ...android, currentBuild: 0, versions: [] }
 const previous = p.refresh()
 f.manage = true
 await p.switchScope('android:manual')
 assert.equal(f.gets.at(-2).signal.aborted, true)
 wait.resolve(snapshot())
 await previous
 assert.equal(p.current.value, undefined)
 await p.publish(candidate)
 assert.equal(f.posts.length, 0)
})

test('历史回退要求可恢复，禁用不能针对现役，独立确认可取消', async () => {
 const f = fixture(), p = f.page
 f.data.versions.push({ ...f.data.versions[1], build: build - 2, recoverable: false })
 await p.refresh()
 await p.rollback(f.data.versions[2])
 p.edit('disable', f.data.versions[0])
 await p.save()
 assert.equal(f.posts.length, 0)
 f.cancel = true
 await p.rollback(f.data.versions[1])
 assert.equal(f.posts.length, 0)
 f.cancel = false
 await p.rollback(f.data.versions[1])
 assert.equal(f.posts.length, 1)
 assert.equal(f.posts[0].action, 'rollback')
 assert.equal(f.posts[0].build, build - 1)
 assert.equal(f.posts[0].confirmed, true)
 assert.equal(f.prompts.length, 2)
})

test('禁用须有原因，强制更新绑定最低构建及策略修订，修订说明不触发发布', async () => {
 for (const action of ['disable', 'policy', 'notes']) {
  const f = fixture(), p = f.page
  await p.refresh()
  p.edit(action, f.data.versions[action === 'policy' ? 0 : 1])
  if (action === 'disable') {
   await p.save()
   assert.equal(f.posts.length, 0)
   p.form.reason = '该版异常'
  }
  if (action === 'policy') Object.assign(p.form.policy, { mode: 'mandatory', minimumBuild: build, reason: '兼容修复' })
  if (action === 'notes') p.form.notes = '更新详情'
  await p.save()
  assert.equal(f.posts.length, 1)
  const command = f.posts[0]
  assert.equal(command.action, action)
  assert.equal(command.revision, 346)
  if (action === 'notes') assert.equal(command.notes, '更新详情')
  else assert.equal(command.confirmed, true)
  if (action === 'policy') assert.equal(command.policy.minimumBuild, build)
  else assert.equal(command.build, build - 1)
 }
})

test('下载限定本行与指定 HTTPS CDN，错误域名、凭据、其他协议均拒绝，授权链接不进入页面提示', async () => {
 const f = fixture(), p = f.page
 await p.refresh()
 for (const origin of ['http://download.xrc666.com', 'https://download.xrc666.com.invalid', 'https://actor@download.xrc666.com', 'javascript:bad']) {
  f.send = () => ({ url: origin + '/app.exe?key=never-log' })
  await p.download(f.data.versions[1])
  assert.equal(f.clicks.length, 0)
  assert.doesNotMatch(p.error.value, /never-log/)
 }
 f.send = () => ({ url: 'https://download.xrc666.com/app.exe?signature=temporary' })
 await p.download(f.data.versions[1])
 assert.equal(f.clicks.length, 1)
 assert.equal(f.posts.at(-1).build, build - 1)
 assert.equal(f.posts.at(-1).action, 'download')
 assert.equal(f.memory.size, 0)
})

test('独立页面挂载只读取中心，停用后清空旧数据，不触发旧版请求或切换', async () => {
 const f = fixture()
 await f.mount()
 assert.deepEqual(f.gets.map(item => item.query), [win])
 assert.equal(f.page.current.value.build, build)
 f.data = { enabled: false }
 await f.page.refresh()
 assert.equal(f.page.current.value, undefined)
 assert.equal(f.page.disabled.value, true)
 await f.page.publish(candidate)
 assert.equal(f.posts.length, 0)
 assert.equal(f.legacyReads, 0)
 assert.deepEqual(f.events, [])
})

test('回退复验仍占用原任务，结案显示已回退且不计发布完成', async () => {
 const f = fixture(), p = f.page
 f.data.task = { ...task, stage: 'VERIFY', status: 'RECOVERING' }
 await p.refresh()
 assert.equal(p.taskLabel.value, '回退复验中')
 assert.equal(p.blocked.value, true)
 await p.publish(candidate)
 assert.equal(f.posts.length, 0)
 f.data.task = { ...task, stage: 'DONE', status: 'ROLLED_BACK' }
 await p.refresh()
 assert.equal(p.taskLabel.value, '已回退')
 assert.equal(p.blocked.value, false)
})

test('发布库不可用时保留上次成功读取时间和版本，切换渠道清空，暂停新操作', async () => {
 const f = fixture(), p = f.page
 const start = Date.now()
 await p.refresh()
 f.read = () => { throw { response: { status: 503 } } }
 await p.refresh()
 assert.match(p.error.value, /发布库暂不可用/)
 assert.ok(p.lastRead.value >= start && p.lastRead.value <= Date.now())
 assert.equal(p.current.value.build, build)
 await p.publish(candidate)
 assert.equal(f.posts.length, 0)
 await p.switchScope('android:manual')
 assert.equal(p.lastRead.value, 0)
 assert.equal(p.current.value, undefined)
})

test('日志区分发布完成、管理操作完成和仅签发下载链接', async () => {
 const p = fixture().page
 assert.equal(p.resultLabel({ action: 'publish', status: 'COMPLETED' }), '发布完成')
 assert.equal(p.resultLabel({ action: 'notes', status: 'COMPLETED' }), '编辑说明已完成')
 assert.equal(p.resultLabel({ action: 'download', status: 'ISSUED' }), '链接已签发，下载待确认')
})

test('查询、下载和提交失权后均关闭详情并清除快照和编辑内容', async () => {
 for (const op of ['refresh', 'download', 'publish']) {
  const f = fixture(), p = f.page
  await p.refresh()
  p.details.value = build
  p.edit('notes', f.data.versions[1])
  const denied = () => { throw op === 'refresh' ? Error('版本中心权限已失效') : { response: { status: op === 'publish' ? 403 : 401 } } }
  f.read = f.send = denied
  await p[op](op === 'publish' ? candidate : f.data.versions[1])
  assert.equal(p.snapshot.value, undefined)
  assert.equal(p.details.value, 0)
  assert.equal(p.form.action, '')
  assert.equal(p.form.notes, '')
  assert.equal(p.lastRead.value, 0)
  assert.equal(p.blocked.value, true)
 }
})

test('中间件业务拒绝或登录失效导致响应缺失时隐藏旧审计数据', async () => {
 for (const failure of [Error('没有权限'), new TypeError('Cannot read properties of undefined')]) {
  const f = fixture()
  await f.page.refresh()
  f.read = () => { throw failure }
  await f.page.refresh()
  assert.equal(f.page.current.value, undefined)
  assert.equal(f.page.logs.value.length, 0)
 }
})

function actionFixture() {
 const f = fixture()
 const api = evaluate(read('api/vvHomework/releaseCenter.ts'), {
  '/@/utils/request': { default: async () => ({ data: f.data }) }
 })
 f.read = query => api.readCenter(query, new AbortController().signal)
 f.send = cmd => cmd.action === 'download' ? { url: 'https://download.xrc666.com/app.exe' } : {
  task: f.data.task = { ...task, action: cmd.action, requestId: cmd.requestId, status: 'COMPLETED' }
 }
 return f
}

test('中心快照逐项授权，未开放操作不可直接提交或发起确认，旧服务仅保留取件', async () => {
 const actions = ['publish', 'rollback', 'disable', 'policy', 'notes', 'download']
 for (const allowed of [undefined, ...actions]) {
  const f = actionFixture(), p = f.page
  if (allowed) f.data.allowedActions = [allowed]
  await p.refresh()
  const [current, previous] = f.data.versions
  const expected = allowed ?? 'download'
  for (const action of actions) {
   assert.equal(p.can(action), action === expected, String(allowed) + ' / ' + action)
   if (action === expected) continue
   if (action === 'publish') await p.publish(candidate)
   else if (action === 'rollback' || action === 'download') await p[action](previous)
   else {
    p.edit(action, action === 'policy' ? current : previous)
    assert.equal(p.form.action, '')
   }
  }
  assert.deepEqual(f.posts, [])
  assert.deepEqual(f.prompts, [])
  if (expected === 'publish') await p.publish(candidate)
  else if (expected === 'rollback' || expected === 'download') await p[expected](previous)
  else {
   p.edit(expected, expected === 'policy' ? current : previous)
   p.form.reason = '已核实'
   await p.save()
  }
  assert.deepEqual(f.posts.map(cmd => cmd.action), [expected])
 }
})

test('未授予或异常功能清单全部拒绝，保留版本、审计与原请求核账', async () => {
 const f = actionFixture(), p = f.page
 f.data.allowedActions = ['publish']
 f.send = () => { throw Error('断开') }
 await p.refresh()
 await p.publish(candidate)
 const requestId = f.posts[0].requestId
 assert.equal(f.memory.size, 1)
 f.data.task = { ...task, requestId, status: 'COMPLETED' }
 for (const list of [null, [], 'publish', {}, ['publish', 1], ['download', 'unknown'], ['publish', 'publish']]) {
  f.data.allowedActions = list
  await p.refresh()
  assert.equal(p.current.value.build, build)
  assert.equal(p.logs.value.length, 1)
  assert.equal(p.taskLabel.value, '发布完成')
  assert.equal(f.memory.size, 0)
  await p.publish(candidate)
  await p.download(f.data.versions[0])
  assert.equal(f.posts.length, 1)
 }
 assert.equal(f.gets[1].query.requestId, requestId)
})

test('修订未变时收回编辑权限也须关闭并清空旧表单，Android 保持仅允许下载', async () => {
 const f = actionFixture(), p = f.page
 f.data.allowedActions = ['notes', 'policy']
 await p.refresh()
 p.edit('notes', f.data.versions[1])
 assert.equal(p.form.action, 'notes')
 p.form.notes = '未提交草稿'
 f.data.allowedActions = ['policy']
 await p.refresh()
 assert.equal(p.form.action, '')
 assert.equal(p.form.notes, '')
 await p.save()
 f.data = { ...snapshot(), ...android, allowedActions: ['publish', 'notes', 'download'] }
 await p.switchScope('android:manual')
 await p.publish(candidate)
 p.edit('notes', f.data.versions[1])
 assert.equal(p.form.action, '')
 await p.download(f.data.versions[0])
 assert.deepEqual(f.posts.map(cmd => cmd.action), ['download'])
})

test('撤权拒绝只清除已明确拒绝的原号，身份错误和断线保留核账', async () => {
 for (const rejection of ['same', 'other', 'missing']) {
  const f = fixture()
  await f.page.refresh()
  f.send = cmd => {
   const rejectedRequestId = rejection === 'same' ? cmd.requestId : rejection === 'other' ? id : undefined
   throw { response: { status: 403, data: { data: { rejectedRequestId } } } }
  }
  await f.page.publish(candidate)
  assert.equal(f.page.snapshot.value, undefined)
  assert.equal(f.memory.size, rejection === 'same' ? 0 : 1)
  await f.page.refresh()
  assert.equal(f.gets.at(-1).query.requestId, rejection === 'same' ? undefined : f.posts[0].requestId)
  assert.equal(f.posts.length, 1)
 }
})

test('开放普通策略不能提交强制更新', async () => {
 const f = actionFixture()
 f.data.allowedActions = ['policy']
 await f.page.refresh()
 f.page.edit('policy', f.data.versions[0])
 Object.assign(f.page.form.policy, { mode: 'mandatory', minimumBuild: build, reason: '单独审批' })
 await f.page.save()
 assert.equal(f.posts.length, 0)
 assert.equal(f.prompts.length, 0)
})

test('统计失效导致明确拒绝时清理原号，提交结果未知则保留原号', async () => {
 for (const status of [409, 503]) {
  const f = actionFixture()
  f.data.allowedActions = ['policy']
  await f.page.refresh()
  f.page.edit('policy', f.data.versions[0])
  f.send = cmd => { throw { response: { status, data: { data: status === 409 ? { rejectedRequestId: cmd.requestId } : {} } } } }
  await f.page.save()
  assert.equal(f.posts.length, 1)
  assert.equal(f.memory.size, status === 409 ? 0 : 1)
 }
})

test('任务核账按任务号隔离同一构建的多次操作，保留未知结果与回退状态', async () => {
 const f = fixture(), p = f.page
 f.data.task = { ...task, build, status: 'UNKNOWN' }
 f.data.logs = [
  { ...snapshot().logs[0], taskId: 'b'.repeat(32), detail: '另一个任务' },
  { ...snapshot().logs[0], at: 301, stage: 'READY', status: 'SWITCHED', durationMs: 25 },
  { ...snapshot().logs[0], at: 100, stage: 'REQUEST', status: 'ACCEPTED', durationMs: 0 }
 ]
 await p.refresh()
 p.filter.status = 'FAILED'
 assert.deepEqual(Array.from(p.taskEvents.value, v => v.stage), ['REQUEST', 'READY'])
 assert.equal(p.taskLabel.value, '待核账')
 assert.equal(p.blocked.value, true)
 assert.equal(f.posts.length, 0)
 f.data = { ...f.data, task: { ...task, id: 'b'.repeat(32), build, status: 'ROLLED_BACK' } }
 await p.refresh()
 assert.equal(p.taskEvents.value.length, 1)
 assert.equal(p.taskEvents.value[0].detail, '另一个任务')
 assert.equal(p.taskLabel.value, '已回退')
 f.data = snapshot()
 await p.refresh()
 assert.equal(p.taskEvents.value.length, 0)
})

test('升级兼容只列当前正式目标已登记增量，区分旧构建、交付证据和回退资格', async () => {
 const f = fixture(), p = f.page
 const next = 20261231190745
 const file = { sha256: 'b'.repeat(64), size: 42000, baseBuild: 0 }
 const current = { ...f.data.versions[0], build: next, files: [
  { ...file, fileType: 'package' }, { ...file, fileType: 'installer' },
  { ...file, fileType: 'delta', baseBuild: build },
  { ...file, fileType: 'delta', baseBuild: next - 20 }
 ] }
 f.data.currentBuild = next
 f.data.versions = [current, { ...snapshot().versions[0], recoverable: false, files: [{ ...file, fileType: 'delta', baseBuild: build - 1 }] }]
 await p.refresh()
 assert.deepEqual(Array.from(p.upgradePaths.value, v => v.baseBuild), [next - 20, build])
 assert.equal(p.upgradePaths.value[0].source, undefined)
 assert.equal(p.upgradePaths.value[1].source.recoverable, false)
 assert.equal(p.upgradePaths.value[1].source.build, build)
 assert.equal(p.upgradePaths.value[1].target, next)
 assert.equal(p.deliveryFiles.value.length, 4)
 assert.equal(f.posts.length, 0)
 f.data = { ...f.data, currentBuild: 0 }
 await p.refresh()
 assert.equal(p.upgradePaths.value.length, 0)
 assert.equal(p.deliveryFiles.value.length, 0)
 f.data = { ...f.data, ...android, currentBuild: next }
 await p.switchScope('android:manual')
 assert.equal(p.upgradePaths.value.length, 0)
 assert.equal(p.deliveryFiles.value.length, 4)
 assert.equal(f.posts.length, 0)
})

test('权限失效清除任务核账和版本文件，不能沿用旧渠道的审计数据', async () => {
 const f = fixture(), p = f.page
 f.data.task = task
 f.data.versions[0].files = [{ fileType: 'delta', baseBuild: build - 1, size: 13, sha256: 'a'.repeat(64) }]
 await p.refresh()
 assert.equal(p.taskEvents.value.length, 1)
 assert.equal(p.upgradePaths.value.length, 1)
 f.read = () => { throw { response: { status: 403 } } }
 await p.refresh()
 assert.equal(p.taskEvents.value.length, 0)
 assert.equal(p.upgradePaths.value.length, 0)
 assert.equal(p.deliveryFiles.value.length, 0)
})

function adminHeartbeat() {
 const timers = new Map(), sockets = [], notices = []
 let seq = 1
 class MockSocket {
  static CONNECTING = 0
  static OPEN = 1
  constructor() { this.readyState = 0; this.sent = []; sockets.push(this) }
  open() { this.readyState = 1; this.onopen({}) }
  close() { this.readyState = 3 }
  send(body) { this.sent.push(JSON.parse(body).event) }
 }
 const ws = evaluate(read('utils/websocket.ts').replaceAll('import.meta.env.VITE_WEBSOCKET_URL', '"wss://fixture.invalid/"'), {
  '/@/utils/gfast': { createWebSocketUrl: x => x, getToken: () => 'fixture' },
  '/@/stores/noticeStore': { noticeStore: () => ({ setMessages: msg => notices.push(msg) }) }
 }, {
  WebSocket: MockSocket, console: { log() {} },
  setTimeout(fn, ms) { const id = seq++; timers.set(id, { fn, ms }); return id },
  clearTimeout(id) { timers.delete(id) }
 })
 function run(ms) {
  const selected = [...timers].filter(([, entry]) => entry.ms === ms)
  assert.equal(selected.length, 1)
  const [id, entry] = selected[0]
  timers.delete(id)
  entry.fn()
 }
 return { ws, sockets, timers, notices, run }
}

test('退出管理连接后旧连接迟到的关闭与错误不会重新安排连接', () => {
 const { ws, sockets, timers } = adminHeartbeat()
 ws.default()
 const old = sockets[0]
 old.open()
 ws.cleanupWebSocket()
 old.onclose({})
 old.onerror({})
 assert.equal(ws.getSocket(), null)
 assert.equal(timers.size, 0)
})

test('维护断线重连后旧事件不能打断新心跳或混入新连接的通知', () => {
 const { ws, sockets, timers, notices, run } = adminHeartbeat()
 ws.default()
 const old = sockets[0]
 old.open()
 old.close()
 old.onclose({})
 run(5000)
 const current = sockets[1]
 current.open()
 old.onclose({})
 old.onmessage({ data: JSON.stringify({ event: 'notice', data: 'old' }) })
 current.onmessage({ data: JSON.stringify({ event: 'notice', data: 'new' }) })
 assert.deepEqual(notices, ['new'])
 assert.equal(ws.getSocket(), current)
 assert.equal(ws.getActive(), true)
 assert.equal(timers.size, 1)
 run(10000)
 assert.deepEqual(current.sent, ['ping'])
 current.onmessage({ data: JSON.stringify({ event: 'pong' }) })
 assert.equal(timers.size, 1)
 ws.cleanupWebSocket()
})

test('一次发布和原号核账不清理后台心跳，心跳超时重连不重复提交', async () => {
 const { ws, sockets, run } = adminHeartbeat()
 ws.default()
 sockets[0].open()
 const f = fixture()
 await f.page.refresh()
 f.send = () => { throw Error('已受理但响应丢失') }
 await f.page.publish(candidate)
 assert.equal(f.posts.length, 1)
 run(10000)
 assert.deepEqual(sockets[0].sent, ['ping'])
 run(5000)
 sockets[0].onclose({})
 run(5000)
 sockets[1].open()
 f.data.task = { ...task, requestId: f.posts[0].requestId }
 await f.page.refresh()
 assert.equal(f.gets.at(-1).query.requestId, f.posts[0].requestId)
 assert.equal(f.posts.length, 1)
 assert.equal(ws.getActive(), true)
 f.close()
 assert.equal(ws.getSocket(), sockets[1])
 ws.cleanupWebSocket()
})

test('后台令牌刷新迟到不能覆盖换号或退出后的身份，同一身份重连仍可完成刷新', async () => {
 for (const mode of ['switched', 'signed-out', 'reconnected', 'disposed']) {
  let token = 'fixture-before', finish, socket
  const writes = [], timers = new Map()
  class Socket {
   static CONNECTING = 0
   static OPEN = 1
   constructor() { socket = this; this.readyState = 0 }
   close() { this.readyState = 3 }
  }
  const ws = evaluate(read('utils/websocket.ts').replaceAll('import.meta.env.VITE_WEBSOCKET_URL', '"wss://fixture.invalid/"'), {
   '/@/utils/gfast': { createWebSocketUrl: x => x, getToken: () => token, getUpFileUrl: x => x },
   '/@/stores/noticeStore': { noticeStore: () => ({}) },
   '/@/api/system/personal': { refreshToken: () => new Promise(resolve => { finish = resolve }) },
   '/@/utils/storage': { Session: { set(key) { writes.push(key) } } },
   '/@/stores/userInfo': { useUserInfo: () => ({ setUserInfos() { writes.push('refresh') } }) }
  }, {
   WebSocket: Socket, console: { log() {} },
   setTimeout(fn, ms) { timers.set(ms, fn); return ms },
   clearTimeout(ms) { timers.delete(ms) }
  })
  ws.default()
  socket.readyState = 1
  socket.onopen({})
  socket.onmessage({ data: JSON.stringify({ event: 'tokenUpdated' }) })
  if (mode === 'switched') token = 'fixture-other'
  if (mode === 'signed-out') token = undefined
  if (mode === 'disposed') ws.cleanupWebSocket()
  if (mode === 'reconnected' || mode === 'switched') {
   socket.close()
   socket.onclose({})
   timers.get(5000)()
   socket.readyState = 1
   socket.onopen({})
  }
  finish({ data: { token: 'fixture-next', userInfo: { avatar: 'fixture' } } })
  await Promise.resolve()
  assert.deepEqual(writes, mode === 'reconnected' ? ['token', 'userInfo', 'refresh'] : [], mode)
  ws.cleanupWebSocket()
 }
})
