<template>
	<div v-if="status" class="collection">
		<div class="presentation">
			<el-select v-if="canEdit" :model-value="status.mode" size="small"
				:aria-label="'设置 ' + user.vvAccount + ' 的 PC 采集策略'" :disabled="saving" @change="save">
				<el-option v-for="option in choices" :key="option.value" :value="option.value" :label="option.label" />
			</el-select>
			<span v-else>{{ choices.find(option => option.value === status?.mode)?.label }}</span>
			<el-tag :type="status.running ? 'success' : 'info'" size="small">{{ actual }}</el-tag>
		</div>
		<small v-if="message" role="alert">{{ message }}</small>
	</div>
</template>
<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue';
import { auth } from '/@/utils/authFunction';
import { changeCollection, homeworkError, type CollectionMode, type HomeworkUser } from '/@/api/vvHomework';

const props = defineProps<{ user: HomeworkUser }>();
const emit = defineEmits<{ (event: 'updated'): void }>();
const choices = [
	{ label: '自动分配', value: 'auto' },
	{ label: '强制开启', value: 'on' },
	{ label: '强制关闭', value: 'off' },
];
const canEdit = computed(() => auth('api/v1/system/vvHomework/user/collection'));
const status = computed(() => props.user.collection);
const actual = computed(() => {
	const value = status.value;
	if (!value?.online) return '无在线 PC';
	if (!value.eligible) return '无采集授权';
	if (value.mode === 'off') return '已关闭';
	if (value.running) return '采集中';
	if (value.assigned) return '待客户端确认';
	return value.mode === 'on' ? '等待名额' : '未分配';
});
const message = ref('');
const saving = ref(false);
const lifetime = new AbortController();
onBeforeUnmount(() => lifetime.abort());
async function save(mode: CollectionMode) {
	if (!canEdit.value || saving.value || !status.value || mode === status.value.mode) return;
	const identity = props.user.registrationId;
	message.value = '';
	saving.value = true;
	try {
		await changeCollection(props.user, mode, lifetime.signal);
		if (!lifetime.signal.aborted && identity === props.user.registrationId) emit('updated');
	} catch (error) {
		if (!lifetime.signal.aborted) message.value = homeworkError(error);
	} finally {
		saving.value = false;
	}
}
</script>
<style scoped>
.presentation { display: flex; gap: 8px; align-items: center; }
.presentation .el-select { width: 100px; }
.collection small { color: var(--el-color-danger); }
</style>
