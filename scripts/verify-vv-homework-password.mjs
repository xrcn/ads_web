import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from '@vue/compiler-sfc';
import { ref } from 'vue';
import ts from 'typescript';

const file = readFileSync(new URL('../src/views/vvHomework/users/index.vue', import.meta.url), 'utf8');
const { descriptor, errors } = parse(file);
assert.deepEqual(errors, []);
const dialog = descriptor.template.content.match(/<el-dialog v-model="passwordOpen"[\s\S]*?<\/el-dialog>/)?.[0];
assert.match(dialog, /@close="clearPassword"/);
assert.match(dialog, /v-else-if="passwordOpen && password">\s*<p>[^<]*已记录审计/);
const src = descriptor.scriptSetup.content;
assert.match(src, /onDeactivated\(clearPassword\)/);
const handlers = src.slice(src.indexOf('function clearPassword()'), src.indexOf('const deleteOpen'));
const state = {
	detailOpen: ref(true), detailLoaded: ref(true), detail: ref({ id: 1, registrationId: 'first', hasPassword: true }),
	password: ref(''), passwordLoading: ref(false), passwordError: ref(''), passwordOpen: ref(false), auditPage: ref(3),
};
let calls = 0, refreshes = 0, timer, complete;
const bindings = {
	...state,
	viewHomeworkPassword: () => new Promise(resolve => { calls++; complete = resolve; }),
	homeworkError: () => '读取失败',
	loadAudit: () => { refreshes++; },
	setTimeout: (callback, ms) => { assert.equal(ms, 30000); timer = callback; return callback; },
	clearTimeout: () => { timer = undefined; },
};
const { showPassword, clearPassword } = new Function(...Object.keys(bindings), ts.transpile(
	'let passwordController, passwordTimer;\n' + handlers + '\nreturn {showPassword,clearPassword};',
))(...Object.values(bindings));

state.detailLoaded.value = false;
await showPassword();
state.detailLoaded.value = true;
state.detail.value.hasPassword = false;
await showPassword();
assert.equal(calls, 0);
state.detail.value.hasPassword = true;

const original = showPassword();
const late = complete;
clearPassword();
const next = showPassword();
late({ data: { password: 'stale' } });
await original;
assert.ok(state.passwordLoading.value);
assert.ok(!state.password.value && !timer);
complete({ data: {} });
await next;
assert.ok(state.passwordError.value && !state.password.value && !timer);
clearPassword();

const switched = showPassword();
state.detail.value = { id: 1, registrationId: 'second', hasPassword: true };
complete({ data: { password: 'stale' } });
await switched;
assert.ok(!state.passwordOpen.value && !state.password.value && !timer);
assert.equal(refreshes, 0);

const successful = showPassword();
complete({ data: { password: 'synthetic' } });
await successful;
assert.ok(state.password.value === 'synthetic' && !state.passwordError.value);
assert.equal(refreshes, 1);
assert.equal(state.auditPage.value, 1);
timer();
assert.ok(!state.passwordOpen.value && !state.password.value && !timer);
console.log('PASS password dialog registration, cancellation, audit refresh and expiry');
