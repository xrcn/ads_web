<template>
 <el-card class="distribution" shadow="never">
  <div class="heading">
   <strong>下载分发状态</strong>
   <span class="read-at">上次读取（北京）{{ beijingTime(readAt) }}</span>
   <el-button :loading="loading" :disabled="disabled" @click="emit('refresh')">刷新分发状态</el-button>
  </div>
  <p v-if="stale" role="alert" class="warning">刷新失败，以下为上次读取的结果，请重试。</p>
  <div class="table-wrap">
   <table aria-label="各平台下载分发状态">
    <thead>
     <tr><th>平台</th><th>当前版本</th><th>OSS 完整性</th><th>最近 CDN 验收（北京）</th><th>灰度比例</th></tr>
    </thead>
    <tbody>
     <tr v-for="{ label, item } in platforms" :key="label">
      <th scope="row">{{ label }}</th>
      <td>{{ item?.build > 0 ? item.build : '—' }}</td>
      <td>
       <el-tag v-if="item?.verified === true" type="success" size="small">已验证</el-tag>
       <el-tag v-else-if="item?.verified === false" type="info" size="small">未验证</el-tag>
       <span v-else>—</span>
       <span v-if="Number.isInteger(item?.files)">（{{ item.files }} 个文件）</span>
      </td>
      <td>{{ Number.isFinite(Date.parse(item?.verifiedAt)) ? beijingTime(item.verifiedAt) : '—' }}</td>
      <td>{{ Number.isFinite(item?.percent) ? item.percent + '%' : '—' }}</td>
     </tr>
    </tbody>
   </table>
  </div>
  <div v-if="pageUrl" class="download">
   <span>固定下载页</span>
   <a :href="pageUrl" target="_blank" rel="noopener noreferrer">{{ pageUrl }}</a>
   <el-button link type="primary" @click="copyPageUrl">复制链接</el-button>
  </div>
  <p v-else class="warning">固定下载页地址不可用</p>
 </el-card>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { ElMessage } from 'element-plus';
import { beijingTime } from '/@/api/vvHomework';
import type { ReleaseDistribution } from '/@/api/vvHomework/releases';

const props = defineProps<{
 status: ReleaseDistribution;
 readAt: string;
 loading: boolean;
 disabled: boolean;
 stale: boolean;
}>();
const emit = defineEmits<{ refresh: [] }>();
const platforms = computed(() => [
 { label: 'Windows', item: props.status.windows },
 { label: 'Android', item: props.status.android },
]);
const pageUrl = computed(() => props.status.pageUrl === 'https://api.xrc666.com/vv/download' ? props.status.pageUrl : '');

async function copyPageUrl() {
 if (!pageUrl.value) return;
 try {
  await navigator.clipboard.writeText(pageUrl.value);
  ElMessage.success('已复制下载页链接');
 } catch {
  ElMessage.warning('复制失败，请选中下载页链接手动复制');
 }
}
</script>

<style scoped>
.distribution { margin-bottom: 16px; }
.heading, .download { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 16px; }
.read-at { margin-right: auto; font-size: 13px; color: var(--el-text-color-secondary); }
.table-wrap { overflow-x: auto; margin: 12px 0; }
table { width: 100%; border-collapse: collapse; white-space: nowrap; text-align: left; font-size: 14px; }
th, td { padding: 8px 12px; border-bottom: 1px solid var(--el-border-color-lighter); }
thead { color: var(--el-text-color-regular); background: var(--el-fill-color-light); }
.download a { overflow-wrap: anywhere; color: var(--el-color-primary); }
.warning { color: var(--el-color-warning-dark-2); margin-top: 8px; }
</style>
