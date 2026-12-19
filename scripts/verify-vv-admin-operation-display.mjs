import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from '@vue/compiler-sfc';
import { computed, ref } from 'vue';
import ts from 'typescript';

function display(component, end, value) {
	const path = new URL(`../src/views/vvHomework/components/${component}.vue`, import.meta.url);
	const { descriptor } = parse(readFileSync(path, 'utf8'));
	assert.match(descriptor.template.content, /role="status">{{ message }}/);
	assert.match(descriptor.template.content, /<RemoteOperation :operation="status\?\.operation" :message="operationMessage"/);
	const source = descriptor.scriptSetup.content;
	const fragment = source.slice(source.indexOf('const states:'), source.indexOf(end));
	const render = new Function('computed', 'status', 'error', 'currentWorkActivity',
		ts.transpile(fragment) + '\nreturn [message.value, operationMessage.value]');
	return render(computed, ref(value), ref(''), () => '');
}

const work = fields => display('UserRemoteWorkStart', 'function applyStatus', fields);
const update = fields => display('UserUpdateRestart', 'let active:', fields);
assert.deepEqual(work({ currentState: 'ALREADY_RUNNING', state: 'FAILED', operation: { action: 'RESUME', state: 'FAILED' } }),
	['自动作业开启中', '恢复失败']);
assert.deepEqual(work({ currentState: 'STALE', state: 'STARTED', operation: { action: 'START', state: 'STARTED' } }),
	['正在等待小助手上报', '小助手已开启自动作业']);
assert.deepEqual(update({ currentState: 'NO_UPDATE', state: 'FAILED', operation: { state: 'FAILED' } }),
	['已是当前正式版', '更新指令未完成']);
assert.deepEqual(update({ currentState: 'AVAILABLE', state: 'AVAILABLE', operation: { state: 'UPDATED', build: 100 } }),
	['可以更新', '已更新并登录']);
assert.deepEqual(update({ currentState: 'OFFLINE', state: 'RESTARTING', operation: { state: 'RESTARTING', inProgress: true } }),
	['小助手离线', '正在重启']);
assert.deepEqual(update({ state: 'UPDATED' }), ['尚未取得当前版本状态', '']);
const waiting = { currentState:'AVAILABLE', state:'WAITING', operation:{state:'WAITING',reason:'WINDOWS',inProgress:true} };
const blocked = (kind,pid) => update({...waiting,blocker:{kind,pid}});
assert.equal(blocked('SHELL',123)[0],'更新进行中');
assert.match(blocked('SHELL',123)[1],/VVHomework\.exe.*PID 123/);
assert.match(blocked('ENGINE',987)[1],/vv-homework-engine\.exe.*PID 987/);
assert.match(blocked('LOCK')[1],/更新锁/);
assert.match(blocked('ENGINE_ACCESS',44)[1],/PID 44.*无法核实/);
assert.match(blocked('ENGINE_EXIT',78)[1],/PID 78.*退出/);
assert.match(update(waiting)[1],/等待同一安装的其他窗口退出/);
assert.doesNotMatch(blocked('SHELL',0)[1],/PID/);
assert.doesNotMatch(blocked('BAD',89)[1],/PID/);
assert.doesNotMatch(update({...waiting,operation:{state:'EXPIRED'},blocker:{kind:'ENGINE',pid:77}})[1],/PID/);
console.log('PASS work, update and window blocker display cases');
