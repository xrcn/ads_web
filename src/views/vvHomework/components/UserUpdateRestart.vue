<template>
	<section v-if="canView" class="update-restart">
		<el-button v-if="canRequest" plain :loading="submitting" :disabled="!!error || !status?.canRequest || !status.sessionKey"
			@click="submit">帮用户更新并重启</el-button>
		<span role="status">{{ message }}</span>
		<span v-if="status?.currentBuild && status.currentState !== 'OFFLINE'" class="muted">运行构建 {{ status.currentBuild }}</span>
		<span v-if="status?.latestBuild" class="muted">目标构建 {{ status.latestBuild }}</span>
		<el-button v-if="error" type="primary" text @click="load">重试读取</el-button>
		<RemoteOperation :operation="status?.operation" :message="operationMessage" />
	</section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { auth } from '/@/utils/authFunction';
import RemoteOperation from './RemoteOperation.vue';
import { getUpdateRestart, requestUpdateRestart, updateRestartPath, type UpdateRestartUser, type UpdateRestartView } from '/@/api/vvHomework/updateRestart';

const props = defineProps<{ user: UpdateRestartUser }>();
const canView = computed(() => auth(updateRestartPath.slice(1)));
const canRequest = computed(() => auth((updateRestartPath + '/request').slice(1)));
const status = ref<UpdateRestartView>();
const error = ref(''), submitting = ref(false);
const states: Record<string, string> = {
	BUILD_UNKNOWN: '构建信息尚未取得', AHEAD: '运行构建高于当前正式版',
	OFFLINE: '小助手离线', UNSUPPORTED: '当前客户端还不支持远程更新', NO_UPDATE: '已是当前正式版',
	AVAILABLE: '可以更新', QUEUED: '等待小助手接收', CLAIMED: '小助手已接收',
	DOWNLOADING: '正在下载并校验', WAITING: '等待安全退出', RESTARTING: '正在重启',
	RESTORING: '正在重新登录和核对作业', RESUMED: '已更新并恢复作业',
	UPDATED: '已更新并登录', UPDATED_PAUSED: '已更新，作业暂停',
	FAILED: '更新指令未完成', EXPIRED: '更新指令已过期',
};
const reasons: Record<string, string> = {
	EDITING: '等待保存编辑', WINDOWS: '等待同一安装的其他窗口退出', DRAINING: '等待当前收件人及回执收尾',
	ROOM: '等待退厅或房间状态确认', TARGET_CHANGED: '线上目标版本已变化', UPDATE_FAILED: '下载、校验或安全退出未完成',
	LOGIN_FAILED: '自动登录未完成', WORK_PAUSED: '作业未满足续跑条件', ROLLED_BACK: '新版未能启动，已回退',
	CANCELLED: '本机操作已取消', SESSION_CHANGED: '软件会话已变化', CREDENTIALS: '本机一次性登录凭据不可用',
};
const message = computed(() => {
	if (error.value) return error.value;
	if (!status.value) return '正在读取更新状态';
	if (status.value.currentState === 'AVAILABLE' && status.value.operation?.inProgress) return '更新进行中';
	const label = states[status.value.currentState || ''] || '尚未取得当前版本状态';
	return status.value.state === 'UNSUPPORTED' ? label + ' · ' + states.UNSUPPORTED : label;
});
function windowBlockerText(blocker: UpdateRestartView['blocker']): string {
	if (!blocker) return reasons.WINDOWS;
	const { kind, pid } = blocker;
	if (kind === 'LOCK') return '安装目录的更新锁已被占用，正在等待释放';
	if (!pid || !Number.isInteger(pid) || pid < 1 || pid > 4294967295) return reasons.WINDOWS;
	switch (kind) {
		case 'SHELL': return `主窗口 VVHomework.exe（PID ${pid}）仍在运行，请核对该窗口`;
		case 'ENGINE': return `后台引擎 vv-homework-engine.exe（PID ${pid}）仍在运行，等待安全退出`;
		case 'ENGINE_EXIT': return `后台引擎（PID ${pid}）正在退出，稍后自动重试`;
		case 'SHELL_ACCESS':
		case 'ENGINE_ACCESS': return `${kind === 'SHELL_ACCESS' ? '主窗口' : '后台引擎'}（PID ${pid}）无法核实进程身份，已保留`;
		default: return reasons.WINDOWS;
	}
}

const operationMessage = computed(() => {
	const op = status.value?.operation;
	if (!op) return '';
	const detail = op.inProgress && op.state === 'WAITING' && op.reason === 'WINDOWS'
		? windowBlockerText(status.value?.blocker) : reasons[op.reason || ''];
	return (states[op.state] || '等待更新回报') + (detail ? ` · ${detail}` : '');
});
let active: AbortController | undefined;
let interval: ReturnType<typeof setInterval> | undefined;

async function load() {
	if (!canView.value || active || submitting.value) return;
	const request = new AbortController();
	active = request;
	try {
		const result = await getUpdateRestart(props.user, request.signal);
		if (!request.signal.aborted) {
			status.value = result.data;
			error.value = '';
		}
	} catch {
		if (!request.signal.aborted) {
			status.value = undefined;
			error.value = '更新状态读取失败';
		}
	} finally {
		if (active === request) active = undefined;
	}
}

async function submit() {
	const current = status.value;
	if (error.value || !canRequest.value || !current?.canRequest || !current.sessionKey || submitting.value) return;
	active?.abort();
	const request = new AbortController();
	active = request;
	submitting.value = true;
	try {
		const result = await requestUpdateRestart(props.user, current.sessionKey, request.signal);
		if (!request.signal.aborted) {
			status.value = result.data;
			error.value = '';
		}
	} catch {
		if (!request.signal.aborted) {
			status.value = undefined;
			error.value = '更新请求未完成，请刷新状态后重试';
		}
	} finally {
		if (active === request) active = undefined;
		submitting.value = false;
	}
}

onMounted(() => {
	void load();
	interval = setInterval(() => void load(), 5000);
});
onBeforeUnmount(() => {
	clearInterval(interval);
	active?.abort();
});
</script>

<style scoped>
.update-restart { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
.muted { color: var(--el-text-color-secondary); }
</style>
