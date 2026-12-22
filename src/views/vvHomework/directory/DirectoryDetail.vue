<template>
	<el-drawer :model-value="!!id" title="采集用户详情" size="min(600px, 100%)" destroy-on-close @update:model-value="close">
		<div v-loading="loading" class="detail-body">
			<el-result v-if="error" icon="warning" :title="error">
				<template #extra><el-button @click="read">重试</el-button></template>
			</el-result>
			<template v-else-if="user">
				<header class="identity">
					<el-avatar :size="56" :src="user.avatar || undefined">{{ user.nickname?.slice(0, 1) || 'VV' }}</el-avatar>
					<div><h3>{{ user.nickname || '未提供昵称' }}</h3><p>VV {{ user.id }}</p></div>
				</header>
				<el-descriptions :column="2" border>
					<el-descriptions-item label="性别">{{ sexText(user.sex) }}</el-descriptions-item>
					<el-descriptions-item label="地区">{{ user.region || '—' }}</el-descriptions-item>
					<el-descriptions-item label="年龄">{{ user.age || '—' }}</el-descriptions-item>
					<el-descriptions-item label="是否签约主播">{{ anchorText(user.guild, user.guildExpired) }}</el-descriptions-item>
					<el-descriptions-item label="是否新人">{{ evidenceText(user.isNew, user.newExpired) }}</el-descriptions-item>
					<el-descriptions-item label="补采状态">{{ refreshState(user.refreshState) }}</el-descriptions-item>
					<el-descriptions-item label="财富等级">{{ user.wealth ?? '—' }}</el-descriptions-item>
					<el-descriptions-item label="平台等级">{{ user.level ?? '—' }}</el-descriptions-item>
					<el-descriptions-item label="成就等级">{{ user.achievement ?? '—' }}</el-descriptions-item>
					<el-descriptions-item label="魅力等级">{{ user.charm ?? '—' }}</el-descriptions-item>
					<el-descriptions-item label="VIP 类型">{{ memberName(vipItems, user.vip) }}</el-descriptions-item>
					<el-descriptions-item label="贵族等级">{{ memberName(nobleItems, user.noble) }}</el-descriptions-item>
					<el-descriptions-item label="签约主播最近核验" :span="2">{{ timeText(user.guildAt) }}</el-descriptions-item>
					<el-descriptions-item label="新人最近核验" :span="2">{{ timeText(user.newAt) }}</el-descriptions-item>
					<el-descriptions-item v-if="user.refreshReason" label="最近补采说明" :span="2">{{ refreshReason(user.refreshReason) }}</el-descriptions-item>
					<el-descriptions-item v-if="user.dueAt" label="下次核验或回收" :span="2">{{ timeText(user.dueAt) }}</el-descriptions-item>
					<el-descriptions-item label="签名" :span="2">{{ user.signature || '—' }}</el-descriptions-item>
					<el-descriptions-item label="今日豪客贡献" :span="2">{{ numberText(user.score) }}</el-descriptions-item>
					<el-descriptions-item label="最近送礼" :span="2">{{ timeText(user.giftAt) }} <span v-if="user.giftValue"> · 价值 {{ numberText(user.giftValue) }}</span></el-descriptions-item>
					<el-descriptions-item label="最近在线" :span="2">{{ timeText(user.onlineAt) }} <span v-if="user.room"> · 厅 {{ user.room }}</span></el-descriptions-item>
					<el-descriptions-item label="首次采集" :span="2">{{ timeText(user.firstAt) }}</el-descriptions-item>
					<el-descriptions-item label="最近采集" :span="2">{{ timeText(user.seenAt) }}</el-descriptions-item>
				</el-descriptions>
				<h4>来源记录 <small>最近 50 项 · 北京时间</small></h4>
				<el-table :data="detail?.sources || []" empty-text="暂无来源记录" size="small">
					<el-table-column label="来源 / 厅号" min-width="100">
						<template #default="{ row }">{{ sourceName(row.kind) }}<p>{{ row.room || '—' }}</p></template>
					</el-table-column>
					<el-table-column label="周期 / 分值" min-width="126">
						<template #default="{ row }">{{ periodName(row.period) }} {{ row.start }}<p>{{ numberText(row.score) }}</p></template>
					</el-table-column>
					<el-table-column prop="rank" label="名次" width="60" />
					<el-table-column label="观察时间" min-width="100">
						<template #default="{ row }">{{ timeText(row.at) }}</template>
					</el-table-column>
				</el-table>
			</template>
		</div>
	</el-drawer>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { directoryDetail, type DirectoryDetail } from '/@/api/vvHomework/directory';
import { anchorText, evidenceText, memberName, nobleItems, numberText, refreshReason, refreshState, requestError, sexText, sources, timeText, vipItems } from './useDirectory';

const props = defineProps<{ id: string }>();
const emit = defineEmits<{ close: [] }>();
const detail = shallowRef<DirectoryDetail>();
const user = computed(() => detail.value?.user);
const error = ref('');
const loading = ref(false);
let request: AbortController | undefined;
const sourceName = (kind: string) => sources.find(s => s.key === kind)?.label || '其他';
const periodName = (key: string) => ({ day: '日榜', week: '周榜', month: '月榜' } as Record<string, string>)[key] || '';

function close() { request?.abort(); emit('close'); }
async function read() {
	request?.abort();
	detail.value = undefined;
	error.value = '';
	if (!props.id) return;
	const req = request = new AbortController();
	loading.value = true;
	try {
		const { data } = await directoryDetail(props.id, req.signal);
		if (!req.signal.aborted) detail.value = data;
	} catch (e) {
		if (!req.signal.aborted) error.value = requestError(e);
	} finally {
		if (!req.signal.aborted) loading.value = false;
	}
}
watch(() => props.id, read, { immediate: true });
onBeforeUnmount(() => request?.abort());
</script>

<style scoped>
.detail-body { min-height: 150px; overflow-wrap: anywhere; }
.identity { display: flex; gap: 14px; align-items: center; margin-bottom: 18px; }
h3 { font-size: 18px; font-weight: 600; }
p, small { color: var(--el-text-color-secondary); font-weight: normal; }
h4 { display: flex; justify-content: space-between; margin: 24px 0 10px; }
</style>
