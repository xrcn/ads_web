import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from '@vue/compiler-sfc';
import { ref } from 'vue';
import ts from 'typescript';

const { descriptor, errors } = parse(readFileSync(new URL('../src/views/vvHomework/users/index.vue', import.meta.url), 'utf8'));
assert.deepEqual(errors, []);
assert.match(descriptor.template.content, /@click="loadDetail\(detail\)">重新加载/);
const src = descriptor.scriptSetup.content;
const handlers = src.slice(src.indexOf('async function openDetail('), src.indexOf('async function loadAudit('));
let audits = 0, polls = 0;
const pending = [];
const state = {
	detail: ref(), detailLoaded: ref(false), detailOpen: ref(false), detailError: ref(''), detailRetry: ref(false), auditPage: ref(4),
	loadAudit: () => audits++,
	scheduleVVReconnectRefresh: () => polls++,
	getHomeworkUser: (id, signal) => new Promise((resolve, reject) => pending.push({ id, signal, resolve, reject })),
};
const { openDetail, loadDetail } = new Function(...Object.keys(state), ts.transpile(
	'let detailGeneration = 0, detailController; function closeDetail() { detailController?.abort(); detailLoaded.value = false; }\n' +
	handlers + '\nreturn {openDetail, loadDetail};',
))(...Object.values(state));
const user = { id: 1, registrationId: 'first' };
const failed = openDetail(user);
pending[0].reject(new Error('fixture timeout'));
await failed;
assert.ok(state.detailRetry.value && state.detailError.value && !state.detailLoaded.value);
state.auditPage.value = 3;
const retry = loadDetail(user);
assert.ok(!state.detailRetry.value && !state.detailError.value);
pending[1].resolve({ data: { ...user, ip: '8.8.8.8' } });
await retry;
assert.ok(state.detailLoaded.value && state.detail.value.ip === '8.8.8.8');
assert.equal(audits, 1);
assert.equal(state.auditPage.value, 3);
const stale = openDetail(user);
const current = openDetail({ id: 2, registrationId: 'second' });
assert.ok(pending[2].signal.aborted);
pending[2].reject(new Error('late failure'));
pending[3].resolve({ data: { id: 2, registrationId: 'other' } });
await Promise.all([stale, current]);
assert.match(state.detailError.value, /登记身份已变化/);
assert.ok(!state.detailLoaded.value && !state.detailRetry.value);
const closed = openDetail(user);
state.detailOpen.value = false;
pending[4].resolve({ data: user });
await closed;
assert.ok(!state.detailLoaded.value);
assert.equal(polls, 1);
console.log('PASS detail retry keeps audit pagination and ignores stale or mismatched responses');
