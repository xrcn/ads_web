<template>
	<ol class="template-items">
		<li v-for="(item, index) in items" :key="index">
			<div v-if="item.kind === 'TEXT'" class="template-text">{{ item.text }}</div>
			<TemplateMedia v-else-if="item.media && canReadMedia" :user="user" :version="version" :item="item" />
			<span v-else class="muted">{{ item.kind === 'IMAGE' ? '图片' : '语音' }} {{ item.name }}
				<span v-if="item.missing">· 原素材缺失或不可读取</span><span v-else>· 无素材查看权限</span>
			</span>
		</li>
	</ol>
</template>

<script setup lang="ts">
import TemplateMedia from './UserTemplateMedia.vue';
import type { WorkOverviewUser, WorkTemplateItem } from '/@/api/vvHomework/workOverview';

defineProps<{ items: WorkTemplateItem[]; user: WorkOverviewUser; version: string; canReadMedia: boolean }>();
</script>

<style scoped>
.template-items { margin: 8px 0 0; padding-inline-start: 26px; }
.template-items li + li { margin-top: 12px; }
.template-text { white-space: pre-wrap; overflow-wrap: anywhere; color: var(--el-text-color-primary); }
.muted { color: var(--el-text-color-secondary); overflow-wrap: anywhere; }
</style>
