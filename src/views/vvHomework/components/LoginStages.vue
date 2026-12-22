<template>
	<section class="login-stages">
		<h4>本次登录耗时</h4>
		<p v-if="!timing">未上报</p>
		<template v-else>
			<p>服务器收到时间（北京） {{ beijingTime(timing.receivedAt) }}</p>
			<dl>
				<div v-for="(name, i) in names" :key="name">
					<dt>{{ name }}</dt>
					<dd :class="{ delayed: delayed(timing.steps[i]) }">{{ describe(timing.steps[i]) }}</dd>
				</div>
			</dl>
			<p>耗时由客户端计时。工作台可用时间从授权开始计算，后台阶段可能重叠。</p>

			<h4>本次登录的资料补采</h4>
			<p v-if="!timing.profile">未上报，无法判断是否在补采</p>
			<template v-else>
				<p>{{ profilePhases[timing.profile.phase] || '状态未上报' }} · 服务器收到 {{ stamp(timing.profileAt) }}</p>
				<dl>
					<div><dt>领取 / 回传确认（人次）</dt><dd>{{ timing.profile.claimed }} / {{ timing.profile.accepted }}</dd></div>
					<div><dt>有效回传 / 分钟均速</dt><dd>{{ timing.profile.verified }} / {{ timing.profile.elapsed >= 60 ? (60 * timing.profile.verified / timing.profile.elapsed).toFixed(1) : '不足一分钟' }}</dd></div>
					<div><dt>查询超时 / 忙碌（人次）</dt><dd>{{ timing.profile.timeouts }} / {{ timing.profile.busy }}</dd></div>
					<div><dt>领取 / 回传异常（次）</dt><dd>{{ timing.profile.claimErrors }} / {{ timing.profile.uploadErrors }}</dd></div>
				</dl>
				<p>最近有效回传（客户端时间） {{ stamp(timing.profile.lastOK) }}。本次会话累计，重试按请求计，人数可重复。</p>
			</template>
			<h4>联系保护与回执恢复</h4>
			<p v-if="!timing.recovery">恢复详情未上报</p>
			<template v-else>
				<p class="recovery-status" :class="{ delayed: timing.recovery.status !== 'ready' }">{{ states[timing.recovery.status] }} · {{ reasons[timing.recovery.reason] || '原因未上报' }}</p>
				<p v-if="timing.recovery.source">原始异常 · {{ reasons[timing.recovery.source] || '未上报' }}</p>
				<dl>
					<div><dt>本机发送中或待核</dt><dd>{{ timing.recovery.localPending }} 条</dd></div>
					<div><dt>受保护收件人（去重）</dt><dd>{{ timing.recovery.isolated }} 人</dd></div>
					<template v-if="timing.recovery.detailed">
						<div><dt>同步等待</dt><dd>{{ timing.recovery.syncPending ?? 0 }} 人</dd></div>
						<div><dt>IM 证据待核</dt><dd>{{ timing.recovery.imPending ?? 0 }} 人</dd></div>
						<div><dt>本机隔离</dt><dd>{{ timing.recovery.isolated - (timing.recovery.syncPending ?? 0) - (timing.recovery.imPending ?? 0) }} 人</dd></div>
					</template>
					<div><dt>逐人复核</dt><dd>已查 {{ timing.recovery.scanned }} 人，核实 {{ timing.recovery.verified }} 人</dd></div>
					<div><dt>整组待核</dt><dd>{{ timing.recovery.groupPending }} 组</dd></div>
					<div><dt>其中已隔离</dt><dd>{{ timing.recovery.groupIsolated }} 组</dd></div>
					<div><dt>已核实整组成功</dt><dd>{{ timing.recovery.groupConfirmed }} 组</dd></div>
                    <div><dt>已核实未发送</dt><dd>{{ timing.recovery.groupNotSent }} 组</dd></div>
                    <div><dt>本次已对账</dt><dd>{{ timing.recovery.groupResolved }} 组</dd></div>
				</dl>
				<p v-if="timing.recovery.isolated && !timing.recovery.detailed">当前上报未区分同步等待、IM 证据待核和本机隔离，升级后可查看明细。</p>
				<p v-if="timing.recovery.groupReason">最近一次整组核对 · {{ groupReasons[timing.recovery.groupReason] || '状态未上报' }}</p>
				<p>条数、人数和组数可能重叠。待核对象继续受保护，不会因结果未知而自动重发。已对账不代表发送成功。</p>
			</template>
		</template>
	</section>
</template>
<script setup lang="ts">
import { beijingTime, type LoginTiming } from '/@/api/vvHomework';
type ProfileProgress = {
	phase: string; claimed: number; accepted: number; verified: number; busy: number; timeouts: number;
	uploadErrors: number; claimErrors: number; elapsed: number; lastOK: number;
};
defineProps<{ timing?: LoginTiming & { profile?: ProfileProgress; profileAt?: number } }>();
const profilePhases: Record<string, string> = {
	claim_error: '领取失败，等待重试', limited: '服务限流中', yield: '已让出资源', idle: '暂时无到期资料', invalid: '领取响应异常',
	query: '正在查询', paused: '暂缓查询', report_error: '回传未确认', slow: '查询忙碌或超时，已降速', updated: '回传已确认',
};
function stamp(ms?: number) {
	return ms ? beijingTime(new Date(ms).toISOString()) : '暂无';
}
const states: Record<string,string> = { waiting:'正在自动核对',blocked:'全局保护中',isolated:'部分收件人受保护',limited:'仅放行已核实对象',ready:'联系保护已就绪' };
const reasons: Record<string,string> = {
 none:'已完成',history:'正在读取本机联系保护',storage:'本机账本不可安全写入',manual:'人工回执水位存在缺口',peer:'仅暂停相关收件人的派发',
 identity:'会话或授权待恢复',im:'IM 历史读取未完成',server:'服务器保护记录暂不可用',permit:'原许可核对未完成',
 empty_im:'腾讯 IM 暂无可核实历史',no_marker:'未找到可核实的作业标记',no_receipt:'旧逐人回执与 IM 无可核实交集',incomplete:'可核实的联系证据不足',sync:'历史回执同步未完成',contact:'等待 IM 联系保护和服务器确认',migration:'旧库迁移保护不完整',
 held:'原库异常，已进入受保护工作区',group:'正在核对整组回执',registration:'人工回执与当前登记身份或原记录不一致'
};
const groupReasons: Record<string,string> = { unproven:'查无派发，但缺少未提交 IM 的完整证明，继续隔离',confirmed:'已核实整组成功',waiting:'等待原运行和会话校验',unknown:'结果未确认，保留检查点并自动复核',offline:'暂时无法连接，稍后自动复核',conflict:'本次核对未通过，保留原记录并等待复核',not_sent:'已确认未进入 IM',resolved:'已按原派发完成核对',storage:'保留检查点失败，暂停相关操作' };
const names = ['ADS 授权', '本地账本', 'VV 登录', 'IM 连接', '工作台可用', '联系保护', '历史保护恢复'];
const labels = ['未上报', '进行中', '已完成', '重试中', '未完成', '超时'];
function delayed(row?: [number, number]) {
	return !!row && (row[0] >= 3 || (row[0] === 1 && row[1] >= 30000));
}
function describe(row?: [number, number]) {
	if (!row || !row[0] || !labels[row[0]]) return '未上报';
	const elapsed = row[1] < 1000 ? row[1] + ' 毫秒' : (row[1] / 1000).toFixed(1) + ' 秒';
	return labels[row[0]] + ' · ' + elapsed + (row[0] === 1 && delayed(row) ? '，等待较久' : '');
}
</script>
<style scoped>
.login-stages { margin: 16px 0; color: var(--el-text-color-primary); }
.login-stages p { margin: 6px 0; color: var(--el-text-color-secondary); font-size: 12px; }
.login-stages dl { margin: 10px 0; display: grid; grid-template-columns: repeat(auto-fit,minmax(235px,1fr)); gap: 6px 18px; }
.login-stages dl div { display:flex; justify-content:space-between; gap:8px; }
.login-stages .recovery-status { color: var(--el-text-color-primary); }
.login-stages dd { margin: 0; font-variant-numeric: tabular-nums; }
.login-stages .delayed { color: var(--el-color-warning-dark-2); }
</style>
