import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from '@vue/compiler-sfc';
import ts from 'typescript';

const page = readFileSync(new URL('../src/views/vvHomework/users/index.vue', import.meta.url), 'utf8');
const { descriptor, errors } = parse(page);
assert.deepEqual(errors, []);
const script = descriptor.scriptSetup.content;
const auditCode = script.slice(script.indexOf('const auditEvents:'), script.indexOf('const editOpen'));
const { auditEvents, auditDescription } = new Function(ts.transpile(
	`function beijingTime(v: string) { return v; }\n${auditCode}\nreturn { auditEvents, auditDescription };`,
))();

const event = 'VV_DISCONNECTED';
const occurredAt = '2026-11-27T03:25:41Z';
const detail = 'a'.repeat(32) + ' ' + JSON.stringify({ occurredAt, reason: 'IM_SESSION_INVALIDATED' });
assert.equal(auditEvents[event][0], 'VV 断线');
assert.match(auditDescription({ event, detail }), /IM 会话失效/);
assert.ok(auditDescription({ event, detail }).includes(occurredAt));
assert.equal(auditEvents.VV_RECONNECT_SUCCEEDED[0], 'VV 重连成功');
assert.match(auditDescription({ event: 'VV_RECONNECT_SKIPPED', detail: 'b'.repeat(32) + ' ' +
	JSON.stringify({ occurredAt, reason: 'PRESENCE_ONLINE' }) }), /在线/);
assert.doesNotMatch(auditDescription({ event, detail: 'invalid-private-text' }), /invalid-private-text/);
const line = (reason) => 'b'.repeat(32) + ' ' + JSON.stringify({ occurredAt, reason });
for (const [reason, evidence] of [
  ['VV_KICKED_OFFLINE', /被踢下线/], ['NETWORK_TRANSIENT', /网络连接异常/],
  ['IM_SIGNATURE_EXPIRED', /登录凭证已过期/], ['GATEWAY_HEARTBEAT_FAILED', /心跳失败.*未确认/],
  ['IM_SESSION_INVALIDATED', /会话失效.*未确认/], ['UNKNOWN', /未确认/],
]) {
  const description = auditDescription({ event, detail: line(reason) });
  assert.match(description, evidence);
  assert.ok(description.includes(occurredAt));
}
assert.match(auditDescription({event, detail: line('INVALID_RAW')}), /未确认/);
assert.match(auditDescription({event, detail: 'private-text'}), /未确认/);
assert.match(auditDescription({event, detail: line('PRESENCE_ONLINE')}), /未确认/);
assert.match(auditEvents.VV_DISCONNECT_DIAGNOSIS[0], /原因补充/);
assert.match(auditDescription({event: 'VV_DISCONNECT_DIAGNOSIS', detail: line('VV_KICKED_OFFLINE')}), /被踢下线/);
const countSrc = script.slice(script.indexOf('function todayCount('), script.indexOf('function todayHint('));
const count = new Function(ts.transpile(countSrc) + ';return todayCount;')();
for (const [local, backend, expected] of [[0,8,0],[7,3,7],[null,0,0],[undefined,12,12],[undefined,undefined,'—']]) {
  assert.equal(count({localConfirmed:local, usage:backend===undefined?undefined:{confirmed:backend}}),expected);
}
for (const match of ['todayCount(row)', 'todayCount(detail)']) {
  assert.ok(descriptor.template.content.includes(match));
}
assert.doesNotMatch(descriptor.template.content, /本机上报| · \{\{ todayHint\(detail\)/);
assert.doesNotMatch(descriptor.template.content, /label="说明"[^>]*show-overflow-tooltip/);
assert.doesNotMatch(script, /本机按收件人去重/);
console.log('PASS VV connection event labels, reason and detection time');
