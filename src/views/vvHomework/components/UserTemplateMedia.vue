<template>
	<div ref="container" class="template-media">
		<span class="file-name">{{ item.name || (item.kind === 'IMAGE' ? '图片' : '语音') }}{{ item.duration ? ` · ${item.duration} 秒` : '' }}</span>
		<template v-if="url">
			<template v-if="item.kind === 'IMAGE'">
				<button v-if="!unplayable" type="button" class="image-preview" aria-label="放大文案图片" @click="showImage = true">
					<img :src="url" :alt="item.name || '文案图片'" @error="unplayable = true" />
				</button>
				<el-image-viewer v-if="showImage" :url-list="[url]" teleported @close="showImage = false" />
			</template>
			<audio v-else-if="!unplayable" :src="url" controls preload="metadata" aria-label="试听文案语音" @error="unplayable = true" />
			<span v-if="unplayable" class="muted">{{ item.kind === 'VOICE' ? '浏览器无法试听此格式' : '浏览器无法预览此图片' }}</span>
			<a v-if="item.kind === 'VOICE' || unplayable" :href="url" :download="item.name || `文案素材.${item.media?.format || ''}`">
				{{ item.kind === 'VOICE' ? '下载原音' : '下载原图' }}
			</a>
		</template>
		<div v-else-if="error" role="alert" class="muted">{{ error }} <el-button text type="primary" @click="load">重试</el-button></div>
		<span v-else class="muted">{{ loading ? '正在加载素材…' : '等待加载素材' }}</span>
	</div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { getWorkTemplateMedia, type WorkOverviewUser, type WorkTemplateItem } from '/@/api/vvHomework/workOverview';

const props = defineProps<{ user: WorkOverviewUser; version: string; item: WorkTemplateItem }>();
const container = ref<HTMLElement>(), url = ref(''), error = ref(''), loading = ref(false);
const showImage = ref(false), unplayable = ref(false);
let observer: IntersectionObserver | undefined;
let request: AbortController | undefined;

async function load() {
	if (loading.value || url.value || !props.item.media) return;
	observer?.disconnect();
	const current = new AbortController();
	request = current;
	loading.value = true;
	error.value = '';
	try {
		const blob = await getWorkTemplateMedia(props.user, props.version, props.item.media, current.signal);
		if (current.signal.aborted) return;
		if (props.item.kind === 'VOICE') unplayable.value = !new Audio().canPlayType(blob.type);
		url.value = URL.createObjectURL(blob);
	} catch {
		if (!current.signal.aborted) error.value = '素材加载失败。';
	} finally {
		if (!current.signal.aborted) loading.value = false;
	}
}

onMounted(() => {
	if (!container.value || !('IntersectionObserver' in window)) {
		void load();
		return;
	}
	observer = new IntersectionObserver((entries) => {
		if (entries.some((entry) => entry.isIntersecting)) void load();
	}, { rootMargin: '160px' });
	observer.observe(container.value);
});

onBeforeUnmount(() => {
	observer?.disconnect();
	request?.abort();
	if (url.value) URL.revokeObjectURL(url.value);
});
</script>

<style scoped>
.template-media { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; }
.file-name { overflow-wrap: anywhere; }
.image-preview { display: block; padding: 0; cursor: zoom-in; background: transparent; border: 1px solid var(--el-border-color); border-radius: 4px; }
.image-preview img { display: block; max-width: min(100%, 240px); max-height: 160px; object-fit: contain; }
audio { width: min(100%, 340px); }
.muted { color: var(--el-text-color-secondary); }
a { color: var(--el-color-primary); }
</style>
