<template>
	<section v-if="canView" class="work-start">
		<el-button v-if="canRequest" plain :loading="submitting" :disabled="loading || !!error || !status?.canRequest || !status.sessionKey"
			@click="submit">帮用户开启自动作业</el-button>
		<span role="status">{{ message }}</span>
		<el-button v-if="error" text type="primary" @click="load">重试读取</el-button>
	</section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { ElMessageBox } from 'element-plus';
import { getWorkStart, requestWorkStart, workStartPath, type WorkStartUser, type WorkStartView } from '/@/api/vvHomework/workStart';
import { auth } from '/@/utils/authFunction';

const props = defineProps<{ user: WorkStartUser }>();
const emit = defineEmits<{ changed: [] }>();
const canView = computed(() => auth(workStartPath.slice(1)));
const canRequest = computed(() => auth((workStartPath + '/request').slice(1)));
const status = ref<WorkStartView>();
const error = ref('');
const loading = ref(false), submitting = ref(false);
const lifetime = new AbortController();
let interval: ReturnType<typeof setInterval>;

const states: Record<string, string> = {
	AVAILABLE: '可以开启自动作业', OFFLINE: '小助手离线', UNSUPPORTED: '当前客户端未报告远程开启能力',
	NOT_READY: '小助手尚未满足作业启动条件', PAUSED: '作业已暂停，请在小助手中核对',
	BUSY: '其他作业正在运行', STALE: '正在等待小助手上报',
	QUEUED: '等待小助手接收，通常在 30 秒内', CLAIMED: '小助手已接收，正在检查启动条件',
	STARTED: '小助手已开启自动作业', ALREADY_RUNNING: '自动作业开启中',
	FAILED: '开启失败', CANCELLED: '启动指令已取消', EXPIRED: '启动指令已过期',
	UNCONFIRMED: '尚未收到启动结果，请核对作业状态',
};
const reasons: Record<string, string> = {
	SESSION_CHANGED: '小助手会话已变化', NOT_READY: '请检查 VV 连接、授权或更新状态',
	BUSY: '已有作业或回执正在处理', NO_TEMPLATE: '未启用自动作业文案', QUOTA: '今日剩余额度为零',
	START_REJECTED: '小助手启动检查未通过，可在客户端核对',
};
const message = computed(() => {
	if (error.value) return error.value;
	if (!status.value) return '正在读取远程开启状态';
	const detail = reasons[status.value.reason || ''];
	return (states[status.value.state] || '等待小助手上报') + (detail ? ` · ${detail}` : '');
});

function applyStatus(next: WorkStartView) {
	const before = status.value;
	status.value = next;
	if (before && next.requestId && (before.requestId !== next.requestId || before.state !== next.state)) emit('changed');
}

async function load() {
	if (!canView.value || lifetime.signal.aborted || loading.value || submitting.value) return;
	loading.value = true;
	try {
		const view = await getWorkStart(props.user, lifetime.signal);
		if (!lifetime.signal.aborted) {
			applyStatus(view.data);
			error.value = '';
		}
	} catch {
		if (!lifetime.signal.aborted) error.value = '远程开启状态读取失败，请重试';
	} finally {
		loading.value = false;
	}
}

async function submit() {
	const current = status.value;
	if (!canRequest.value || !current?.canRequest || !current.sessionKey || loading.value || submitting.value) return;
	submitting.value = true;
	try {
		await ElMessageBox.confirm('确认后，小助手会用本机生效的设置和文案开启自动作业，并可能开始发送消息。', '帮用户开启自动作业', {
			type: 'warning',
			confirmButtonText: '确认开启',
			cancelButtonText: '取消',
		});
		if (lifetime.signal.aborted) return;
		try {
			const response = await requestWorkStart(props.user, current.sessionKey, lifetime.signal);
			if (!lifetime.signal.aborted) {
				applyStatus(response.data);
				error.value = '';
			}
		} catch {
			if (!lifetime.signal.aborted) error.value = '开启请求未确认，请刷新状态后查看结果';
		}
	} catch {
		// The administrator dismissed the confirmation.
	} finally {
		submitting.value = false;
	}
}

onMounted(() => {
	void load();
	interval = setInterval(() => void load(), 5000);
});
onBeforeUnmount(() => {
	clearInterval(interval);
	lifetime.abort();
});
</script>

<style scoped>
.work-start { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
</style>
