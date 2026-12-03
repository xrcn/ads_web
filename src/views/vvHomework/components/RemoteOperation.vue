<template>
	<div v-if="operation" class="remote-operation">
		<span>{{ operation.inProgress ? '本次操作进度' : '上次操作结果' }} · {{ message }}</span>
		<span v-if="operation.build"> · 操作目标 {{ operation.build }}</span>
		<span v-if="operation.updatedAt"> · {{ beijingTime(operation.updatedAt) }}（北京）</span>
		<span v-else-if="operation.requestedAt"> · 请求于 {{ beijingTime(operation.requestedAt) }}（北京）</span>
	</div>
</template>

<script setup lang="ts">
import { beijingTime, type AdminOperation } from '/@/api/vvHomework';
defineProps<{ operation?: AdminOperation; message: string }>();
</script>

<style scoped>
.remote-operation { flex-basis: 100%; color: var(--el-text-color-secondary); font-size: 12px; }
</style>
