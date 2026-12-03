<template>
	<fieldset :disabled="disabled" class="settings">
		<div v-for="group in groups" :key="group.title">
			<h4>{{ group.title }}</h4>
			<div class="settings-grid">
				<el-form-item v-for="field in group.fields" :key="field.key" :label="field.label">
					<span v-if="field.key === 'dailyLimit'">由用户在小助手中设置</span>
					<el-select v-else-if="field.options" :model-value="selection(field.key)" :empty-values="[null, undefined]" :value-on-clear="null"
						:disabled="disabled" @update:model-value="update(field.key, $event)">
						<el-option v-for="choice in field.options" :key="String(choice.value)" :value="choice.value" :label="choice.label" />
					</el-select>
					<el-input-number v-else-if="field.min !== undefined" :model-value="numeric(field.key)" :min="field.min" :max="field.max" :precision="0"
						:controls="false" :placeholder="field.min === 0 ? '不限' : undefined" :disabled="disabled" @update:model-value="update(field.key, $event ?? null)" />
					<el-input v-else :model-value="text(field.key)" :maxlength="field.key === 'minContribution' ? 19 : undefined" placeholder="不限"
						:disabled="disabled" @update:model-value="update(field.key, $event)" />
				</el-form-item>
			</div>
		</div>
	</fieldset>
</template>

<script setup lang="ts">
import type { WorkSettings } from '/@/api/vvHomework/workSettings';

type Choice = { value: string | number | boolean; label: string };
type Field = { key: keyof WorkSettings; label: string; options?: Choice[]; min?: number; max?: number };
const props = defineProps<{ modelValue: WorkSettings; disabled?: boolean }>();
const emit = defineEmits<{ (event: 'update:modelValue', value: WorkSettings): void }>();
const yesNo: Choice[] = [{ value: '', label: '不限' }, { value: 'yes', label: '是' }, { value: 'no', label: '否' }];
const groups: { title: string; fields: Field[] }[] = [
	{ title: '联系对象', fields: [
		{ key: 'onlineOnly', label: '在线状态', options: [{ value: false, label: '不限' }, { value: true, label: '在线' }] },
		{ key: 'sex', label: '筛选性别', options: [{ value: 0, label: '全部' }, { value: 1, label: '男' }, { value: 2, label: '女' }] },
		{ key: 'region', label: '位置地区' }, { key: 'anchorFilter', label: '是否主播', options: yesNo },
		{ key: 'minPlatformLevel', label: '平台等级 ≥', min: 0 }, { key: 'minWealthLevel', label: '财富等级 ≥', min: 0 },
	] },
	{ title: '更多筛选', fields: [
		{ key: 'vipType', label: 'VIP 类型', options: [
			{ value: '', label: '全部' }, { value: 'active', label: '已开通 VIP' }, { value: 0, label: '未开通 VIP' },
			{ value: 30, label: '月度会员' }, { value: 90, label: '季度会员' }, { value: 180, label: '半年度会员' }, { value: 360, label: '年度会员' },
		] },
		{ key: 'newUser', label: '新用户', options: yesNo },
		{ key: 'nobleId', label: '贵族', options: [
			{ value: '', label: '全部' }, { value: 'active', label: '已开通贵族' }, { value: 0, label: '无贵族' },
			...Array.from({ length: 6 }, (_, i) => ({ value: i + 1, label: `贵族 ${i + 1} 级` })), { value: 200, label: '神贵族' },
		] },
		{ key: 'minAge', label: '年龄 ≥', min: 0 }, { key: 'minContribution', label: '今日豪客榜贡献 ≥' },
		{ key: 'minAchievementLevel', label: '成就等级 ≥', min: 0 },
	] },
	{ title: '发送设置', fields: [
		{ key: 'minDelay', label: '最小间隔（秒）', min: 1, max: 86400 }, { key: 'maxDelay', label: '最大间隔（秒）', min: 1, max: 86400 },
	] },
	{ title: '高级设置', fields: [
		{ key: 'cooldownHours', label: '未回复冷却（小时）', min: 1, max: 8760 }, { key: 'dailyLimit', label: '本机保护上限（人 / 天）', min: 1, max: 10000 },
	] },
];

function selection(key: keyof WorkSettings) {
	if (key === 'vipType' && props.modelValue.vipActiveOnly || key === 'nobleId' && props.modelValue.nobleActiveOnly) return 'active';
	if (key === 'anchorFilter' && props.modelValue.anchorFilter == null && props.modelValue.excludeSignedAnchors) return 'no';
	return props.modelValue[key] ?? '';
}

function numeric(key: keyof WorkSettings) {
	const value = props.modelValue[key];
	return typeof value === 'number' ? value : undefined;
}

function text(key: keyof WorkSettings) {
	const value = props.modelValue[key];
	return typeof value === 'string' ? value : '';
}

function update(key: keyof WorkSettings, value: Choice['value'] | null) {
	const next = { ...props.modelValue, [key]: value };
	if (key === 'vipType') {
		next.vipActiveOnly = value === 'active';
		next.vipType = typeof value === 'number' ? value : null;
	}
	if (key === 'nobleId') {
		next.nobleActiveOnly = value === 'active';
		next.nobleId = typeof value === 'number' ? value : null;
	}
	if (key === 'anchorFilter') next.excludeSignedAnchors = value === 'no';
	emit('update:modelValue', next);
}
</script>

<style scoped>
.settings{border:0;padding:0;margin:0;min-width:0}.settings h4{margin:12px 0 8px}.settings-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 16px}.settings-grid :deep(.el-select),.settings-grid :deep(.el-input-number){width:100%}
@media(max-width:650px){.settings-grid{grid-template-columns:1fr}}
</style>
