<template>
	<button type="button" class="color-mode-toggle" :aria-label="label" :title="label" @click="settings.setColorMode(!dark)">
		<el-icon aria-hidden="true"><Sunny v-if="dark" /><Moon v-else /></el-icon>
	</button>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { Moon, Sunny } from '@element-plus/icons-vue';
import { useThemeConfig } from '/@/stores/themeConfig';

const settings = useThemeConfig();
const { t } = useI18n();
const dark = computed(() => settings.themeConfig.isIsDark);
const label = computed(() => t(dark.value ? 'message.layout.switchToLight' : 'message.layout.switchToDark'));
</script>

<style scoped>
.color-mode-toggle {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	flex-shrink: 0;
	width: 34px;
	height: 34px;
	font-size: 18px;
	color: var(--next-bg-topBarColor, var(--el-text-color-regular));
	border-radius: 8px;
	border: 0;
	background: transparent;
	cursor: pointer;
}
.color-mode-toggle:hover {
	background: var(--ads-tint);
	color: var(--ads-ink);
}
.color-mode-toggle:focus-visible {
	outline: 2px solid var(--ads-ink);
	outline-offset: 1px;
}
</style>
