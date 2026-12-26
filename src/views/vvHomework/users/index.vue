<template>
	<div>
	<el-card shadow="never">
		<template #header><strong>自动作业用户</strong><span class="intro">软件账号独立于 ADS 管理员与家族账号</span></template>
		<el-form inline :model="query" class="filters">
			<el-form-item label="VV号 / 昵称"><el-input v-model="query.keyword" clearable maxlength="128" @keyup.enter="search" /></el-form-item>
			<el-form-item label="启停"><el-select v-model="query.status" clearable style="width:110px"><el-option label="启用" value="1" /><el-option label="停用" value="0" /></el-select></el-form-item>
			<el-form-item label="软件在线"><el-select v-model="query.online" clearable style="width:110px"><el-option label="在线" value="1" /><el-option label="离线" value="0" /></el-select></el-form-item>
			<el-form-item label="授权"><el-select v-model="query.authorization" clearable style="width:140px"><el-option label="待授权" value="PENDING" /><el-option label="有效" value="VALID" /><el-option label="已到期" value="EXPIRED" /><el-option label="7天内到期" value="SOON" /></el-select></el-form-item>
			<el-form-item><el-button type="primary" @click="search">查询</el-button><el-button @click="reset">重置</el-button></el-form-item>
		</el-form>
		<el-alert v-if="listError" :title="listError" type="error" :closable="false" class="error" />
		<el-table ref="usersTable" v-loading="loading" :data="users" border stripe @sort-change="handleSortChange" empty-text="暂无软件用户，用户通过 VV 身份校验后会自动登记。">
			<el-table-column prop="vvAccount" label="用户" sortable="custom" min-width="230" fixed><template #default="{ row }"><div class="identity"><el-avatar :src="row.avatarUrl" :size="38">VV</el-avatar><div><strong>{{ row.vvAccount }}</strong><div class="muted">{{ row.nickname || '昵称未获取' }}</div></div></div></template></el-table-column>
			<el-table-column prop="sex" label="性别" sortable="custom" width="85"><template #default="{ row }">{{ row.sex === 1 ? '男' : row.sex === 2 ? '女' : '未知' }}</template></el-table-column>
			<el-table-column prop="authorization" label="授权" sortable="custom" width="95">
				<template #default="{ row }">
					<el-tooltip
						v-if="row.transferredTo"
						:content="row.transferredTo.nickname ? '转给：' + row.transferredTo.nickname : '转给：VV 号 ' + row.transferredTo.vvAccount + '（昵称不可用）'"
						:trigger="['hover', 'focus']"
						placement="top"
					>
						<el-tag type="info" tabindex="0">已转出</el-tag>
					</el-tooltip>
					<el-tag v-else :type="row.authorization.status === 'VALID' ? 'success' : 'warning'">{{ authorizationNames[row.authorization.status] }}</el-tag>
				</template>
			</el-table-column>
			<el-table-column prop="expiresAt" label="到期时间（北京）" sortable="custom" min-width="185"><template #default="{ row }">{{ beijingTime(row.expiresAt) }}</template></el-table-column>
			<el-table-column prop="confirmed" label="今日成功人数" sortable="custom" width="158">
				<template #default="{ row }">
					<span :title="todayHint(row)">{{ todayCount(row) }}</span>
				</template>
			</el-table-column>
			<el-table-column prop="softwareOnline" label="软件 / VV" sortable="custom" width="150"><template #default="{ row }"><el-tag :type="row.softwareOnline ? 'success' : 'info'">{{ row.softwareOnline ? '在线' : '离线' }}</el-tag><div class="muted">VV {{ row.vvReady ? '已连接' : '未连接' }}</div></template></el-table-column>
			<el-table-column v-if="users.some(user => user.collection)" label="采集开关" width="100">
				<template #default="{ row }">
					<span v-if="row.collection">{{ row.collection.mode === 'on' ? '已开启' : '已关闭' }}</span>
					<span v-else>暂无数据</span>
				</template>
			</el-table-column>
			<el-table-column prop="lastActiveAt" label="最近活跃（北京）" sortable="custom" min-width="185"><template #default="{ row }">{{ beijingTime(row.lastActiveAt) }}</template></el-table-column>
			<el-table-column prop="buildId" label="上报 build / 更新要求" sortable="custom" min-width="205"><template #default="{ row }"><div>{{ row.buildId || '未上报' }}</div><el-tag v-if="row.update?.required" type="warning">{{ row.softwareOnline ? '必须更新' : '上次版本低于门槛' }}</el-tag><div class="muted">{{ !row.softwareOnline ? '离线，待下次连接确认' : row.update?.minimumBuild ? `最低 ${row.update.minimumBuild}` : '无强制版本门槛' }}</div></template></el-table-column>
			<el-table-column label="操作" width="300" fixed="right"><template #default="{ row }"><el-button text @click="openDetail(row)">详情</el-button><el-button v-auth="'api/v1/system/vvHomework/user/authorization'" text type="primary" @click="openEdit(row)">授权</el-button><el-button v-auth="'api/v1/system/vvHomework/user/status'" text @click="toggle(row)">{{ row.status ? '停用' : '启用' }}</el-button><el-button v-auth="'api/v1/system/vvHomework/user/delete'" text type="danger" :disabled="row.softwareOnline" :title="row.softwareOnline ? '请先在详情中强制下线' : '彻底删除此用户'" @click="openDelete(row)">删除</el-button></template></el-table-column>
		</el-table>
		<pagination v-show="total > 0" v-model:page="query.pageNum" v-model:limit="query.pageSize" :total="total" @pagination="load" />
	</el-card>

 <el-dialog v-model="deleteOpen" title="彻底删除软件用户" destroy-on-close @closed="closeDelete" width="540px" :close-on-click-modal="false" :close-on-press-escape="!deleting" :show-close="!deleting">
  <el-alert v-if="deleteError" :title="deleteError" type="error" :closable="false" />
  <p>将彻底删除 {{ deletingUser?.vvAccount }} / {{ deletingUser?.nickname || '昵称未获取' }} 的资料、密码密文、授权、会话、额度、发送记录和用户审计。</p>
  <el-alert title="不可通过撤销恢复；已发送消息不会撤回。同号再次登录将按新用户登记，旧账本不回灌，本机模板与素材保留。" type="warning" :closable="false" />
  <el-form label-position="top" :disabled="deleting"><el-form-item label="手工输入该VV号确认删除"><el-input v-model="deleteConfirmation" autocomplete="off" :placeholder="deletingUser?.vvAccount" /></el-form-item></el-form>
  <template #footer><el-button :disabled="deleting" @click="deleteOpen = false">取消</el-button><el-button type="danger" :loading="deleting" :disabled="deleteConfirmation.trim() !== deletingUser?.vvAccount" @click="removeUser">彻底删除</el-button></template>
 </el-dialog>

	<el-dialog v-model="editOpen" title="用户授权" width="540px" :close-on-click-modal="false">
		<el-alert v-if="editError" :title="editError" type="error" :closable="false" /><el-form label-position="top" :disabled="saving">
			<el-form-item label="VV号"><el-input :model-value="editing?.vvAccount" disabled /></el-form-item>
			<el-form-item label="授权到期时间（北京时间，留空为待授权）"><el-date-picker v-model="editDate" type="datetime" value-format="YYYY-MM-DD HH:mm:ss" format="YYYY-MM-DD HH:mm:ss" clearable /></el-form-item>
			<el-form-item label="账号状态"><el-switch v-model="edit.status" :active-value="1" :inactive-value="0" active-text="启用" inactive-text="停用" /></el-form-item>
			<el-form-item label="备注"><el-input v-model="edit.remark" type="textarea" maxlength="500" :rows="3" /></el-form-item>
			<el-alert title="修改授权不会自动启动用户的作业；在途单条消息仍可完成结算。" type="info" :closable="false" />
		</el-form>
		<template #footer><el-button @click="editOpen = false">取消</el-button><el-button type="primary" :loading="saving" @click="saveEdit">保存授权</el-button></template>
	</el-dialog>

	<el-drawer v-model="detailOpen" title="软件用户详情" size="720px" @closed="closeDetail">
		<el-alert v-if="detailError" :title="detailError" type="error" :closable="false">
			<el-button v-if="detailRetry && detail" type="primary" link @click="loadDetail(detail)">重新加载</el-button>
		</el-alert>
		<el-descriptions v-if="detail" :column="2" border>
			<el-descriptions-item label="VV号">{{ detail.vvAccount }}</el-descriptions-item><el-descriptions-item label="昵称">{{ detail.nickname }}</el-descriptions-item>
			<el-descriptions-item label="性别（VV资料）">{{ detail.sex === 1 ? '男' : detail.sex === 2 ? '女' : '未知' }}</el-descriptions-item><el-descriptions-item label="资料来源">{{ detail.profileSource }}</el-descriptions-item>
			<el-descriptions-item label="密码">{{ detail.hasPassword ? '已加密保存' : '未保存' }}
				<el-button v-auth="'api/v1/system/vvHomework/user/password'" text type="primary" :disabled="!detailLoaded || !detail.hasPassword || passwordLoading" @click="showPassword">查看密码</el-button>
			</el-descriptions-item>
			<el-descriptions-item label="首次登记">{{ beijingTime(detail.createdAt) }}</el-descriptions-item><el-descriptions-item label="最近登录">{{ beijingTime(detail.lastLoginAt) }}</el-descriptions-item>
			<el-descriptions-item label="累计成功触达人次（后台入账）">{{ detail.totalSuccess }}</el-descriptions-item>
			<el-descriptions-item label="今日成功人数" :span="2">
				<strong :title="todayHint(detail)">{{ todayCount(detail) }}</strong>
			</el-descriptions-item>
			<el-descriptions-item label="最近登录公网 IP">{{ detailLoaded ? detail.ip || '当时未记录公网 IP' : detailError ? '读取失败' : '正在读取' }}</el-descriptions-item>
			<el-descriptions-item label="IP 归属地" :span="2">
				{{ detailLoaded ? detail.ipRegion || (detail.ip ? '暂未查到归属地' : '暂无公网 IP 可查询') : detailError ? '读取失败' : '正在读取' }}
			</el-descriptions-item>
			<el-descriptions-item label="客户端版本">{{ detail.clientVersion || '—' }}</el-descriptions-item><el-descriptions-item label="构建ID">{{ detail.buildId || '—' }}</el-descriptions-item>
			<el-descriptions-item label="离线时间">{{ beijingTime(detail.offlineAt) }}</el-descriptions-item><el-descriptions-item label="离线原因">{{ detail.offlineReason || '—' }}</el-descriptions-item>
			<el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
		</el-descriptions>
		<AutoRunCheck v-if="detailOpen && detailLoaded && detail" :key="detail.id + ':' + detail.registrationId + ':run'" :user="detail" />
		<LoginStages v-if="detailOpen && detailLoaded && detail" :key="detail.id + ':' + detail.registrationId" :timing="detail.loginTiming" />
		<el-button v-if="detail" v-auth="'api/v1/system/vvHomework/user/logout'" class="section" type="warning" plain @click="forceLogout">强制软件下线</el-button>
		<div v-if="detail" v-auth="'api/v1/system/vvHomework/user/reconnect'" class="section">
			<el-button :disabled="!detailLoaded || reconnectReadFailed || !detail.vvReconnect?.canRequest" :loading="reconnectBusy" plain @click="requestVVReconnect">帮用户重连 VV</el-button>
			<span class="muted" role="status">{{ reconnectReadFailed ? '当前 VV 连接状态读取失败，正在重试' : vvReconnectStatusText(detail.vvReconnect?.currentState) }}</span>
			<span v-if="!reconnectReadFailed && detail.vvReconnect?.status === 'UNSUPPORTED'" class="muted">当前客户端尚未报告重连支持</span>
			<span v-if="!reconnectReadFailed && detail.vvReconnect?.status === 'NOT_ALLOWED'" class="muted">当前授权不符合重连条件</span>
			<RemoteOperation :operation="detail.vvReconnect?.operation" :message="vvReconnectOperationText(detail.vvReconnect?.operation)" />
		</div>
		<UserUpdateRestart v-if="detailOpen && detailLoaded && detail" :key="`update-restart:${detail.registrationId}`"
			:user="{ id: detail.id, registrationId: detail.registrationId }" />
		<UserWorkOverview v-if="detailOpen && detailLoaded && detail" :key="`overview:${detail.registrationId}`"
			:user="{ id: detail.id, registrationId: detail.registrationId }" />
		<UserRemoteWorkStart v-if="detailOpen && detailLoaded && detail" :key="`work-start:${detail.registrationId}`"
			:user="{ id: detail.id, registrationId: detail.registrationId }" @changed="loadAudit" />
		<div v-if="detailOpen && detailLoaded && detail" class="detail-actions">
			<UserWorkSettings :key="detail.registrationId" v-auth="'api/v1/system/vvHomework/user/work-settings'"
				:user-id="detail.id" :registration-id="detail.registrationId" />
			<UserCollection :key="`collection:${detail.id}:${detail.registrationId}`" :user="detail"
				@updated="collectionUpdated" @refresh="refreshVVReconnect" />
		</div>
		<h3 class="section">审计记录</h3><el-alert v-if="auditError" :title="auditError" type="error" :closable="false" />
		<el-table v-loading="auditLoading" :data="audits" border :empty-text="auditError ? '操作记录加载失败' : '暂无操作记录'">
			<el-table-column label="时间（北京）" min-width="165"><template #default="{ row }">{{ beijingTime(row.at) }}</template></el-table-column>
			<el-table-column label="事件" min-width="110"><template #default="{ row }">{{ auditEvents[row.event]?.[0] || '其他操作' }}</template></el-table-column>
			<el-table-column label="操作者" min-width="135"><template #default="{ row }">{{ row.actorId === 0 ? '客户端（用户本人）' : `管理员（编号 ${row.actorId}）` }}</template></el-table-column>
			<el-table-column label="说明" min-width="240"><template #default="{ row }">{{ auditDescription(row) }}</template></el-table-column>
		</el-table>
		<pagination v-show="auditTotal > 0" v-model:page="auditPage" :limit="20" :total="auditTotal" @pagination="loadAudit" />
	</el-drawer>

	<el-dialog v-model="passwordOpen" title="查看已保存密码" width="440px" @close="clearPassword">
		<p v-if="passwordLoading" role="status">正在读取已保存密码…</p>
		<el-alert v-else-if="passwordError" :title="passwordError" type="error" :closable="false" />
		<template v-else-if="passwordOpen && password">
			<p>本次查看已记录审计。关闭窗口或 30 秒后自动清除显示。</p>
			<div class="secret">{{ password }}</div>
		</template>
	</el-dialog>
	</div>
</template>

<script setup lang="ts">
import { onMounted, onBeforeUnmount, onDeactivated, reactive, ref } from 'vue';
import RemoteOperation from '../components/RemoteOperation.vue';
import { ElMessage, type TableInstance } from 'element-plus';
import UserUpdateRestart from '../components/UserUpdateRestart.vue';
import UserWorkOverview from '../components/UserWorkOverview.vue';
import UserRemoteWorkStart from '../components/UserRemoteWorkStart.vue';
import UserCollection from '../components/UserCollection.vue';
import AutoRunCheck from '../components/AutoRunCheck.vue';
import LoginStages from '../components/LoginStages.vue';
import UserWorkSettings from '../components/UserWorkSettings.vue';
import { deleteHomeworkUser, authorizationNames, beijingTime, homeworkError, listHomeworkUsers, getHomeworkUser, getHomeworkAudit, saveHomeworkAuthorization, setHomeworkStatus, logoutHomeworkUser, requestHomeworkVVReconnect, viewHomeworkPassword, type HomeworkUser, type UserQuery, type Audit, type VVReconnectStatus, type CollectionStatus } from '/@/api/vvHomework';
defineOptions({ name: 'vvHomeworkUsers' });
const usersTable = ref<TableInstance>();
const query = reactive<UserQuery>({ keyword: '', status: '', online: '', authorization: '', pageNum: 1, pageSize: 20 });
const users = ref<HomeworkUser[]>([]), total = ref(0), loading = ref(false), listError = ref('');
const detail = ref<HomeworkUser>(), detailOpen = ref(false), detailError = ref(''), auditError = ref(''), auditLoading = ref(false);
const detailLoaded = ref(false);
const detailRetry = ref(false);
const audits = ref<Audit[]>([]), auditTotal = ref(0), auditPage = ref(1);
const auditEvents: Record<string, [string, string]> = {
	COLLECTION_POLICY: ['采集策略变更', '管理员调整了该账号的 PC 采集策略。'],
	VV_ADMIN_WORK_RESUME_REQUESTED: ['管理员请求恢复自动作业', '已向小助手请求继续原作业轮次。'],
	VV_ADMIN_WORK_RESUME_RESULT: ['远程恢复自动作业结果', '远程恢复请求已处理，可查看当前作业状态。'],
	VV_ADMIN_WORK_START_REQUESTED: ['管理员请求开启自动作业', '已向当前小助手下发开启自动作业指令。'],
	VV_ADMIN_WORK_START_RESULT: ['远程开启自动作业结果', '小助手已回报开启自动作业结果。'],
	REGISTER: ['首次登记', '该账号首次使用软件，已创建软件用户记录。'],
	LOGIN: ['登录软件', '软件账号身份验证通过。'],
	LOGOUT: ['退出软件', '软件会话已结束。'],
	AUTHORIZATION_UPDATE: ['修改授权', '管理员更新了授权设置。'],
	AUTHORIZATION_TRANSFER_OUT: ['授权转出', '已记录授权转出，详情暂不可读。'],
	AUTHORIZATION_TRANSFER_IN: ['授权转入', '已记录授权转入，详情暂不可读。'],
	FORCE_LOGOUT: ['强制下线', '管理员结束了软件会话。已发送消息仍可结算回执。'],
	PASSWORD_VIEW: ['查看密码', '管理员查看了该账号保存的密码。'],
	WORK_SETTINGS_UPDATE: ['修改执行配置', '管理员保存了该账号的执行配置。'],
	ATTEMPT_RESOLVE: ['核实发送结果', '管理员核实并更新了发送结果。'],
	CODE_REDEEM: ['兑换授权码', '用户使用授权码延长了授权。'],
	CODE_REVEAL: ['查看授权码', '用户查看了已兑换的授权码。'],
	VV_DISCONNECTED: ['VV 断线', '断线原因尚未确认。'],
	VV_DISCONNECT_DIAGNOSIS: ['VV 断线原因补充', '断线原因尚未确认。'],
	VV_RECONNECT_STARTED: ['VV 开始重连', '客户端开始核对并尝试恢复 VV 连接。'],
	VV_RECONNECT_SUCCEEDED: ['VV 重连成功', '客户端已恢复 VV 连接。'],
	VV_RECONNECT_FAILED: ['VV 重连失败', '客户端尝试恢复 VV 连接失败。'],
	VV_RECONNECT_SKIPPED: ['VV 未执行重连', '客户端未满足重连条件。'],
	VV_ADMIN_RECONNECT_REQUESTED: ['管理员请求 VV 重连', '请求已提交，等待用户的小助手处理。'],
	VV_ADMIN_RECONNECT_CLAIMED: ['小助手已接收重连请求', '小助手已接收请求，将按在线状态判断。'],
	VV_ADMIN_RECONNECT_RESULT: ['管理员重连结果', '小助手已上报处理结果。'],
	VV_ADMIN_UPDATE_RESTART_REQUESTED: ['管理员请求更新重启', '已为当前软件会话下发更新指令。'],
	VV_ADMIN_UPDATE_RESTART_PHASE: ['小助手更新进度', '详情中的更新状态已刷新。'],
};

const vvConnectionReasons: Record<string, string> = {
	GATEWAY_HEARTBEAT_FAILED: 'VV 网关心跳失败',
	IM_SESSION_INVALIDATED: 'IM 会话失效',
	IM_TRANSPORT_CLOSED: 'IM 连接中断',
	LOCAL_MESSAGE_STATE_ERROR: '本机消息记录同步或保存失败',
	UNKNOWN: '断线原因尚未确认',
	MANUAL_REQUEST: '用户在小助手点击重新连接',
	NETWORK_TRANSIENT: '确认发生短时网络故障',
	VV_CONNECTED: 'VV 连接已恢复',
	PASSWORD_REJECTED: 'VV 密码认证失败',
	VERIFICATION_REQUIRED: '需要完成 VV 验证',
	ACCOUNT_IN_USE: '账号已被占用',
	BACKEND_UNAVAILABLE: '作业后台暂不可用',
	CONNECTION_TIMEOUT: 'VV 连接超时',
	CONNECT_FAILED: 'VV 连接失败，原因未确认',
	PASSWORD_REQUIRED: '需要用户输入 VV 密码',
	PRESENCE_ONLINE: 'VV 账号已在线',
	PRESENCE_UNKNOWN: '无法确认 VV 在线状态',
	SAFE_LOGIN_UNAVAILABLE: '尚未验证安全重连方式',
	NETWORK_NOT_CONFIRMED: '未确认是短时网络故障',
	NOT_ALLOWED: '当前软件会话不符合重连条件',
};

// A heartbeat timeout or legacy invalidation is an observation, not evidence of another login.
const vvDisconnectReasons: Record<string, string> = {
	VV_KICKED_OFFLINE: 'IM 确认当前会话被踢下线（可能在其他设备登录，不能判断登录地点）',
	IM_SIGNATURE_EXPIRED: 'IM 确认登录凭证已过期',
	NETWORK_TRANSIENT: '网络连接异常（客户端检测到网络不可达或连接超时，不能确定是网线问题）',
	GATEWAY_HEARTBEAT_FAILED: 'VV 网关心跳失败，断线根因未确认',
	IM_SESSION_INVALIDATED: 'IM 会话失效，具体原因未确认',
	IM_TRANSPORT_CLOSED: 'IM 连接中断，具体原因未确认',
	LOCAL_MESSAGE_STATE_ERROR: vvConnectionReasons.LOCAL_MESSAGE_STATE_ERROR,
	UNKNOWN: vvConnectionReasons.UNKNOWN,
};

function vvConnectionAuditDescription(detail: string, event: string) {
	const payload = detail.match(/^[a-f0-9]{32} ([\s\S]+)$/)?.[1];
	if (!payload) return;
	try {
		const record: { occurredAt?: unknown; reason?: unknown } = JSON.parse(payload);
		const { occurredAt, reason } = record;
		if (typeof occurredAt !== 'string' || !Number.isFinite(Date.parse(occurredAt)) || typeof reason !== 'string' ||
			!Object.hasOwn(event === 'VV_DISCONNECTED' || event === 'VV_DISCONNECT_DIAGNOSIS' ? vvDisconnectReasons : vvConnectionReasons, reason)) return;
		if (event === 'VV_DISCONNECTED' || event === 'VV_DISCONNECT_DIAGNOSIS') {
			if (event === 'VV_DISCONNECT_DIAGNOSIS' && reason !== 'VV_KICKED_OFFLINE' && reason !== 'IM_SIGNATURE_EXPIRED') return;
			return vvDisconnectReasons[reason] + '。断线检测时间 ' + beijingTime(occurredAt) + '（北京时间）。';
		}
		return `${vvConnectionReasons[reason]}。检测或操作时间 ${beijingTime(occurredAt)}（北京时间）。`;
	} catch {
		return;
	}
}

function vvReconnectStatusText(state?: string) {
	switch (state) {
		case 'OFFLINE': return '小助手离线';
		case 'VV_READY': return 'VV 已连接';
		case 'DISCONNECTED': return 'VV 未连接';
		default: return '尚未取得当前 VV 连接状态';
	}
}

function vvReconnectOperationText(operation?: VVReconnectStatus['operation']) {
	switch (operation?.state) {
		case 'QUEUED': return '已提交，等待小助手接收';
		case 'CLAIMED': return '小助手正在核对 VV 在线状态';
		case 'EXPIRED': return '请求已超时，未取得客户端结果';
		case 'UNCONFIRMED': return '原会话已结束，重连结果未确认';
		case 'SUCCEEDED': return 'VV 重连成功';
		case 'BLOCKED':
		case 'FAILED': {
			const reason = operation.reason;
			return reason && Object.hasOwn(vvConnectionReasons, reason) ? vvConnectionReasons[reason] : '无法确认重连结果';
		}
		default: return '';
	}
}

function transferAuditDescription(detail: string) {
	const payload = detail.match(/^[a-f0-9]{32} ([\s\S]+)$/)?.[1];
	if (!payload) return;
	let receipt: Record<string, unknown> | undefined;
	try {
		receipt = JSON.parse(payload)?.receipt;
	} catch {
		return;
	}
	const { sourceAccount, targetAccount, remainingMillis, targetExpiresAt } = receipt ?? {};
	if (
		typeof sourceAccount !== 'string' || !/^\d+$/.test(sourceAccount) ||
		typeof targetAccount !== 'string' || !/^\d+$/.test(targetAccount) ||
		typeof remainingMillis !== 'number' || !Number.isSafeInteger(remainingMillis) || remainingMillis <= 0 ||
		typeof targetExpiresAt !== 'string' || !Number.isFinite(Date.parse(targetExpiresAt))
	) return;

	const seconds = Math.floor(remainingMillis / 1000);
	const units = [
		{ amount: Math.floor(seconds / 86400), label: '天' },
		{ amount: Math.floor(seconds / 3600) % 24, label: '小时' },
		{ amount: Math.floor(seconds / 60) % 60, label: '分' },
		{ amount: seconds % 60, label: '秒' },
	];
	const duration = units.filter(({ amount }) => amount > 0).map(({ amount, label }) => `${amount} ${label}`).join(' ');
	const transfer = duration ? `转移 ${duration}` : '转移不足 1 秒';
	return `转出方 VV 号 ${sourceAccount}，接收方 VV 号 ${targetAccount}。${transfer}，接收方授权到期时间为 ${beijingTime(targetExpiresAt)}（北京时间）。`;
}

function auditDescription(row: Audit) {
	const detail = row.detail?.trim() || '';
	if (row.event === 'VV_ADMIN_RECONNECT_RESULT') {
		const reason = detail.match(/^[a-f0-9]{64} [A-Za-z0-9_-]{43} ([A-Z_]+)$/)?.[1];
		return reason && Object.hasOwn(vvConnectionReasons, reason) ? vvConnectionReasons[reason] : auditEvents[row.event][1];
	}
	if (row.event.startsWith('VV_') && Object.hasOwn(auditEvents, row.event)) {
		return vvConnectionAuditDescription(detail, row.event) ?? auditEvents[row.event][1];
	}
	if (row.event === 'LOGOUT' && detail === 'EXIT') return '用户正常退出软件。';
	if (row.event === 'AUTHORIZATION_TRANSFER_OUT' || row.event === 'AUTHORIZATION_TRANSFER_IN') {
		return transferAuditDescription(detail) ?? auditEvents[row.event][1];
	}
	if (row.event === 'AUTHORIZATION_UPDATE') {
		const fields = detail.match(/^revision=\d+ dailyLimit=(\d+) expiresMs=(\d+) status=([01])$/);
		if (fields) {
			const [, limit, expiresMs, status] = fields;
			const expires = new Date(Number(expiresMs));
			if (Number.isFinite(expires.getTime())) {
				const expiration = Number(expiresMs) === 0 ? '未设置到期时间' : `到期时间为 ${beijingTime(expires.toISOString())}（北京）`;
				return `账号${status === '1' ? '启用' : '停用'}，每日上限 ${limit} 人，${expiration}。`;
			}
		}
	}
	if (row.event === 'ATTEMPT_RESOLVE') {
		const fields = detail.match(/^\S+ (CONFIRMED|NOT_SENT) ([\s\S]+)$/);
		if (fields) return `确认${fields[1] === 'CONFIRMED' ? '已发送' : '未发送'}。核实依据为「${fields[2]}」。`;
	}
	if (row.event === 'CODE_REDEEM') {
		const days = detail.match(/\bdays=(\d+)\b/)?.[1];
		if (days) return `用户兑换授权码，授权延长 ${days} 天。`;
	}
	return auditEvents[row.event]?.[1] || '暂无可读说明。';
}
const editOpen = ref(false), editing = ref<HomeworkUser>(), saving = ref(false), editDate = ref('');
const edit = reactive({ dailyLimit: 200, status: 1, remark: '' });
const passwordOpen = ref(false), passwordLoading = ref(false), password = ref('');
let listGeneration = 0, detailGeneration = 0, auditGeneration = 0, listController: AbortController | undefined, detailController: AbortController | undefined, auditController: AbortController | undefined, passwordController: AbortController | undefined, passwordTimer: ReturnType<typeof setTimeout> | undefined;
const lifetime = new AbortController();
const editError = ref(''), passwordError = ref('');
let pollTimer: ReturnType<typeof setInterval> | undefined;
let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
const reconnectBusy = ref(false);
const reconnectReadFailed = ref(false);
let reconnectReadGeneration = 0;
async function load() { const generation = ++listGeneration; listController?.abort(); listController = new AbortController(); loading.value = true; listError.value = ''; try { const res = await listHomeworkUsers({ ...query }, listController.signal); if (generation === listGeneration && !lifetime.signal.aborted) { users.value = res.data.list ?? []; total.value = res.data.total; } } catch { if (generation === listGeneration && !lifetime.signal.aborted) listError.value = '用户加载失败，请检查权限或连接后重试。'; } finally { if (generation === listGeneration) loading.value = false; } }
function search() { query.pageNum = 1; void load(); }
function reset() {
	Object.assign(query, { keyword: '', status: '', online: '', authorization: '', pageNum: 1, sortBy: '', sortOrder: '' });
	usersTable.value?.clearSort();
	void load();
}
function handleSortChange({ prop, order }: { prop?: string; order: 'ascending' | 'descending' | null }) {
	const sortBy = order ? prop || '' : '';
	const sortOrder = sortBy ? order || '' : '';
	if ((query.sortBy || '') === sortBy && (query.sortOrder || '') === sortOrder) return;
	Object.assign(query, { sortBy, sortOrder });
	search();
}
function openEdit(u: HomeworkUser) { editError.value = ''; editing.value = u; Object.assign(edit, { dailyLimit: u.dailyLimit, status: u.status, remark: u.remark }); editDate.value = u.expiresAt ? beijingTime(u.expiresAt) : ''; editOpen.value = true; }
async function saveEdit() { if (!editing.value) return; const date = editDate.value ? new Date(editDate.value.replace(' ', 'T') + '+08:00') : null; if (date && Number.isNaN(date.getTime())) { ElMessage.warning('请填写有效的北京时间'); return; } const expiresAt = date ? date.toISOString() : null; saving.value = true; editError.value = ''; try { await saveHomeworkAuthorization({ registrationId:editing.value.registrationId,id: editing.value.id, revision: editing.value.revision, expiresAt, ...edit }, lifetime.signal); if (!lifetime.signal.aborted) { editOpen.value = false; ElMessage.success('授权已保存'); await load(); } } catch (problem) { if (!lifetime.signal.aborted) editError.value = homeworkError(problem); } finally { saving.value = false; } }
async function toggle(u: HomeworkUser) { try { await setHomeworkStatus(u, lifetime.signal); if (!lifetime.signal.aborted) { ElMessage.success(u.status ? '账号已停用' : '账号已启用'); await load(); } } catch (problem) { if (!lifetime.signal.aborted) listError.value = homeworkError(problem); } }
function todayCount(user: HomeworkUser) {
	return user.localConfirmed ?? user.usage?.confirmed ?? '—';
}

function todayHint(user: HomeworkUser) {
	if (user.localConfirmed != null && user.localCheckedAt) {
		return '当前会话上报于 ' + beijingTime(new Date(user.localCheckedAt).toISOString());
	}
	if (user.usage?.confirmed == null) return '暂未取得今日成功人数';
	return (user.softwareOnline ? '暂无当日有效上报' : '当前离线') + '，显示后台入账人数，可能不含整组作业';
}

function syncDetailCount(user: HomeworkUser) {
	const row = users.value.find(item => item.id === user.id && item.registrationId === user.registrationId);
	if (!row || (user.localCheckedAt && (row.localCheckedAt ?? 0) > user.localCheckedAt)) return;
	row.localConfirmed = user.localConfirmed;
	row.localCheckedAt = user.localCheckedAt;
	row.usage = user.usage;
}

async function openDetail(u: HomeworkUser) {
	closeDetail();
	detailOpen.value = true;
	detail.value = u;
	auditPage.value = 1;
	void loadAudit();
	await loadDetail(u);
}

async function loadDetail(u: HomeworkUser) {
	detailController?.abort();
	const generation = ++detailGeneration;
	detailController = new AbortController();
	detailRetry.value = false;
	detailError.value = '';
	try {
		const res = await getHomeworkUser(u.id, detailController.signal);
		if (generation !== detailGeneration || !detailOpen.value) return;
		if (res.data.id !== u.id || res.data.registrationId !== u.registrationId) {
			detailError.value = '登记身份已变化，请刷新用户列表后再查看。';
			return;
		}
		detail.value = res.data;
		syncDetailCount(res.data);
		detailLoaded.value = true;
		scheduleVVReconnectRefresh();
	} catch {
		if (generation !== detailGeneration || !detailOpen.value) return;
		detailError.value = '详情加载失败，请重试。';
		detailRetry.value = true;
	}
}
async function loadAudit() { if (!detail.value) return; const id = detail.value.id, generation = ++auditGeneration; auditController?.abort(); auditController = new AbortController(); auditLoading.value = true; auditError.value = ''; try { const res = await getHomeworkAudit(id, auditPage.value, auditController.signal); if (generation === auditGeneration && detail.value?.id === id) { audits.value = res.data.list; auditTotal.value = res.data.total; } } catch { if (generation === auditGeneration && detailOpen.value) auditError.value = '审计加载失败，可重新打开详情重试。'; } finally { if (generation === auditGeneration) auditLoading.value = false; } }
function closeDetail() { ++detailGeneration; ++auditGeneration; detailController?.abort(); auditController?.abort(); clearTimeout(reconnectTimer); reconnectBusy.value = false; reconnectReadFailed.value = false; detailLoaded.value = false; detailError.value = ''; auditError.value = ''; audits.value = []; auditTotal.value = 0; clearPassword(); }

function collectionUpdated(id: number, registration: string, setting: CollectionStatus) {
	const selected = detail.value;
	if (!detailOpen.value || !selected || selected.id !== id || selected.registrationId !== registration) return;
	if ((selected.collection?.revision ?? 0) > setting.revision) return;
	++reconnectReadGeneration;
	detail.value = { ...selected, collection: setting };
	const row = users.value.find(user => user.id === id && user.registrationId === registration);
	if (row) row.collection = setting;
	auditPage.value = 1;
	void loadAudit();
	scheduleVVReconnectRefresh();
}

function scheduleVVReconnectRefresh() {
	clearTimeout(reconnectTimer);
	const status = detail.value?.vvReconnect;
	if (!detailOpen.value || !detailLoaded.value) return;
	const waiting = status?.status === 'QUEUED' || status?.status === 'CLAIMED';
	const untilExpiry = Date.parse(status?.expiresAt || '') - Date.now();
	const delay = waiting ? 2500 : untilExpiry > 0 ? Math.min(untilExpiry + 250, 15000) : 15000;
	reconnectTimer = setTimeout(() => void refreshVVReconnect(), delay);
}

async function refreshVVReconnect() {
	const selected = detail.value;
	const generation = detailGeneration;
	if (!selected || !detailOpen.value) return;
	const read = ++reconnectReadGeneration;
	try {
		const res = await getHomeworkUser(selected.id, detailController?.signal);
		if (generation !== detailGeneration || read !== reconnectReadGeneration || !detailOpen.value) return;
		if (selected.id !== res.data.id || selected.registrationId !== res.data.registrationId) throw new Error('登记身份已变化');
		detail.value = res.data;
		syncDetailCount(res.data);
		reconnectReadFailed.value = false;
		if (selected.vvReconnect?.status !== res.data.vvReconnect?.status) void loadAudit();
		scheduleVVReconnectRefresh();
	} catch {
		if (generation === detailGeneration && read === reconnectReadGeneration && detailOpen.value) {
			reconnectReadFailed.value = true;
			scheduleVVReconnectRefresh();
		}
	}
}

async function requestVVReconnect() {
	const selected = detail.value;
	const generation = detailGeneration;
	const status = selected?.vvReconnect;
	if (!selected || !status?.canRequest || !status.sessionKey || reconnectBusy.value || reconnectReadFailed.value) return;
	++reconnectReadGeneration;
	reconnectBusy.value = true;
	detailError.value = '';
	clearTimeout(reconnectTimer);
	try {
		const res = await requestHomeworkVVReconnect(selected, status.sessionKey, detailController?.signal);
		if (generation !== detailGeneration || !detailOpen.value) return;
		if (!detail.value || detail.value.registrationId !== selected.registrationId) return;
		detail.value = { ...detail.value, vvReconnect: res.data };
		auditPage.value = 1;
		void loadAudit();
		scheduleVVReconnectRefresh();
	} catch (problem) {
		if (generation === detailGeneration && detailOpen.value) {
			detailError.value = homeworkError(problem);
			void refreshVVReconnect();
		}
	} finally {
		if (generation === detailGeneration) reconnectBusy.value = false;
	}
}
async function forceLogout() { if (!detail.value) return; try { await logoutHomeworkUser(detail.value, lifetime.signal); if (!lifetime.signal.aborted) { ElMessage.success('已停止该软件会话的新派发'); detailOpen.value = false; await load(); } } catch (problem) { if (!lifetime.signal.aborted) detailError.value = homeworkError(problem); } }
function clearPassword() {
	passwordController?.abort();
	passwordController = undefined;
	clearTimeout(passwordTimer);
	passwordTimer = undefined;
	password.value = '';
	passwordError.value = '';
	passwordLoading.value = false;
	passwordOpen.value = false;
}
async function showPassword() {
	const selected = detail.value;
	if (!detailOpen.value || !detailLoaded.value || !selected?.hasPassword || passwordLoading.value) return;
	clearPassword();
	const controller = new AbortController();
	passwordController = controller;
	passwordOpen.value = true;
	passwordLoading.value = true;
	try {
		const res = await viewHomeworkPassword(selected.id, controller.signal, selected.registrationId);
		if (controller.signal.aborted || !passwordOpen.value) return;
		if (!detailOpen.value || detail.value?.id !== selected.id || detail.value.registrationId !== selected.registrationId) {
			clearPassword();
			return;
		}
		if (typeof res.data?.password !== 'string' || !res.data.password) {
			passwordError.value = '未能读取已保存密码，请刷新详情后重试。';
			return;
		}
		password.value = res.data.password;
		passwordTimer = setTimeout(clearPassword, 30000);
		auditPage.value = 1;
		void loadAudit();
	} catch (problem) {
		if (!controller.signal.aborted && passwordOpen.value) passwordError.value = homeworkError(problem);
	} finally {
		if (passwordController === controller) passwordLoading.value = false;
	}
}
const deleteOpen = ref(false), deleting = ref(false), deleteError = ref(''), deleteConfirmation = ref('');
const deletingUser = ref<HomeworkUser>();
function closeDelete() { deletingUser.value = undefined; deleteConfirmation.value = ''; deleteError.value = ''; }
function openDelete(row: HomeworkUser) { deletingUser.value = { ...row }; deleteConfirmation.value = ''; deleteError.value = ''; deleteOpen.value = true; }
async function removeUser() {
 const user = deletingUser.value;
 if (!user || deleting.value || deleteConfirmation.value.trim() !== user.vvAccount) return;
 deleting.value = true; deleteError.value = '';
 try {
  await deleteHomeworkUser({ registrationId:user.registrationId,id: user.id, revision: user.revision, confirmationAccount: deleteConfirmation.value.trim() }, lifetime.signal);
  if (lifetime.signal.aborted) return;
  deleteOpen.value = false;
  if (detail.value?.id === user.id) { detailOpen.value = false; closeDetail(); detail.value = undefined; }
  if (editing.value?.id === user.id) { editOpen.value = false; editing.value = undefined; }
  if (users.value.length === 1 && query.pageNum > 1) query.pageNum--;
  users.value = users.value.filter(row => row.id !== user.id); total.value = Math.max(0, total.value - 1);
  ElMessage.success('该软件用户及关联数据已删除'); await load();
 } catch (problem) { if (!lifetime.signal.aborted) deleteError.value = homeworkError(problem); }
 finally { deleting.value = false; }
}
onMounted(() => { void load(); pollTimer = setInterval(() => { if (document.visibilityState === 'visible' && !loading.value && !saving.value && !editOpen.value && !deleteOpen.value && !deleting.value && !listError.value) void load(); }, 30000); });
onDeactivated(clearPassword);
onBeforeUnmount(() => { if (pollTimer) clearInterval(pollTimer); lifetime.abort(); ++listGeneration; listController?.abort(); closeDetail(); });
</script>

<style scoped>
.detail-actions{display:flex;align-items:center;flex-wrap:wrap;gap:12px;margin:20px 0}.detail-actions :deep(.work-settings-entry){margin:0}
.intro{font-size:12px;color:var(--el-text-color-secondary);margin-left:16px}.identity{display:flex;align-items:center;gap:12px}.muted{font-size:12px;color:var(--el-text-color-secondary);line-height:1.8}.section{margin-top:24px}.error{margin-bottom:16px}.secret{padding:22px;margin-top:15px;background:var(--el-fill-color-light);font-family:monospace;font-size:20px;user-select:all;overflow-wrap:anywhere;min-height:70px}.filters{margin-bottom:10px}
</style>
