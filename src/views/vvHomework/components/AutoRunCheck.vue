<template>
 <section class="run-check">
  <h4>自动作业运行检查</h4>
  <p v-if="!user.softwareOnline">小助手离线，当前无法启动。历史状态不代表当前可用。</p>
  <p v-else-if="!user.authorization?.allowed">软件授权未生效或已到期，请先核对账号状态。</p>
  <p v-else-if="!run || !received">
   {{ protectionWait ? '联系保护尚未核实，发送已暂停。请查看下方恢复详情。' : '本次会话未上报运行检查，暂时无法判断能否启动。' }}
  </p>
  <p v-else-if="stale">上报已过期，请等待当前会话刷新。上次收到 {{ date(received) }}</p>
  <template v-else>
   <p role="status"><strong>{{ label }}</strong> {{ reason && explain(reason) }}</p>
   <dl>
    <div><dt>服务连接</dt><dd>ADS {{ online(run.ads) }} · VV {{ online(run.vv && user.vvReady) }} · IM {{ online(run.im) }}</dd></div>
    <div><dt>参与状态</dt><dd>个人共享 {{ share }} · 采集分配 {{ assigned }}</dd></div>
    <div><dt>发送保护</dt><dd>登录核验 {{ ready(run.verified) }} · 增量同步 {{ ready(run.incremental) }}</dd></div>
    <div><dt>本机今日成功 / 用户设置上限</dt><dd>{{ user.localConfirmed ?? '待上报' }} / {{ run.limit }} 人</dd></div>
    <div><dt>共享名单 / 当前筛选</dt><dd>{{ run.directoryAt ? run.total + ' / ' + run.filtered + ' 人 · ' + date(run.directoryAt) : '无同一时点快照' }}</dd></div>
    <div><dt>最近预览可领取</dt><dd>{{ run.reviewedAt ? run.eligible + ' 人 · ' + date(run.reviewedAt) : '本次未预览' }}</dd></div>
    <div v-if="run.exclusion"><dt>预览排除原因示例</dt><dd>{{ explain(run.exclusion) }}</dd></div>
    <div><dt>最近一次启动未通过</dt><dd>{{ run.failedAt ? explain(run.lastFailure) + ' · ' + date(run.failedAt) : '本次未上报失败' }}</dd></div>
    <div><dt>下次自动复核</dt><dd>{{ run.retryAt && run.retryAt > now ? date(run.retryAt) : '未上报后续时间' }}</dd></div>
    <div><dt>服务器收到时间（北京）</dt><dd>{{ date(received) }}</dd></div>
   </dl>
   <p>预览不占用名额。实际领取还会核对授权、冷却和其他客户端的占用。未分配采集不影响领取。</p>
  </template>
 </section>
</template>
<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue';
import type { HomeworkUser } from '/@/api/vvHomework';
const props = defineProps<{user: HomeworkUser}>();
const now = ref(Date.now());
const timer = setInterval(() => { now.value = Date.now(); }, 10000);
onBeforeUnmount(() => clearInterval(timer));
const run = computed(() => props.user.loginTiming?.runCheck);
const received = computed(() => props.user.loginTiming?.checkedAt || 0);
const stale = computed(() => now.value - received.value > 90000 || received.value > now.value + 30000);
const protectionWait = computed(() => ['blocked','waiting'].includes(props.user.loginTiming?.recovery?.status || ''));
const labels: Record<string,string> = {ready:'可预览确认',running:'运行中',waiting:'等待中',paused:'已暂停',blocked:'启动受阻',finished:'本轮已结束',confirm:'等待本人确认',stopped:'已停止'};
const reasons: Record<string,string> = {
 history:'等待历史保护核验，请查看下方进度',held:'原库异常，保留原库并核对旧回执',empty_im:'IM 暂无可验证历史，请保留原电脑数据',no_marker:'未找到可核实的作业标记，请核对原机历史',no_receipt:'缺少匹配的逐人回执，请保留原机数据并联系管理员',incomplete:'证据不足，保留保护并等待自动复核',
 permit:'正在核对许可，只补报回执',manual:'存在人工联系保护',registration:'请核对登记身份',contact:'联系保护增量同步中',sync:'正在核对服务器历史回执',migration:'等待旧库迁移核对',identity:'请检查当前账号和会话',storage:'本机落账未完成，请检查磁盘并保留原库',peer:'异常记录已按人隔离',server:'服务器核对暂不可用',group:'整组回执待核对，不会重发',
 expired:'授权已到期',auth:'请检查授权',disabled:'账号已停用',vv:'等待 VV 连接',im:'等待 IM 连接或核验',ads:'正在重连 ADS',update:'请完成强制更新',handoff:'等待更新交接完成',shared:'请检查个人共享开关',directory:'等待名单服务及正式版本准入',busy:'请等待当前任务结束',sending:'人工消息正在收尾',template:'请检查并启用文案',media:'请检查图片和语音文件',config:'请检查并保存设置',network:'网络异常，请等待恢复',lease:'执行权正在交接',limit:'达到用户设置的每日上限',confirm:'需本人重新预览并确认',scope:'配置或授权范围已改变，请本人重新确认',empty:'等待新增候选用户',complete:'本轮已处理完成',filtered:'筛选或联系保护排除',stale:'资料已过期，等待补采',cooldown:'仍在冷却期',today:'今天已联系',reply:'对方已回复',denied:'拒绝联系',failed:'上次结果异常，等待核对',blocked:'已屏蔽',taken:'已被其他客户端占用',stopping:'正在收尾',retry:'原轮次等待复核',isolated:'收件人已隔离'
};
const reason = computed(() => !props.user.vvReady ? 'vv' : protectionWait.value ? props.user.loginTiming?.recovery?.reason || 'history' : run.value?.reason);
const label = computed(() => !props.user.vvReady || protectionWait.value ? '暂不可发送' : labels[run.value?.phase || ''] || '未上报');
const share = computed(() => ({allowed:'已开启',withdrawn:'已关闭',default:'默认开启',pending:'未确认'} as Record<string,string>)[run.value?.sharing || ''] || '未上报');
const assigned = computed(() => run.value?.collection === 'on' ? '已分配' : run.value?.collection === 'off' ? '未分配' : '未上报');
function explain(key?: string) { return reasons[key || ''] || '原因未上报'; }
function online(value: boolean) { return value ? '已连接' : '未连接'; }
function ready(value: boolean) { return value ? '已完成' : '未完成'; }
function date(value:number) { return new Date(value).toLocaleString('sv-SE',{timeZone:'Asia/Shanghai',hour12:false}); }
</script>
<style scoped>
.run-check {padding:14px 16px;margin:14px 0;border:1px solid var(--el-border-color-light);border-radius:6px;}
h4{margin:0 0 8px;font-size:15px}p{margin:6px 0;color:var(--el-text-color-secondary);line-height:1.6}strong{color:var(--el-text-color-primary)}
dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px;margin:15px 0}
dt{font-size:12px;color:var(--el-text-color-secondary)}dd{margin:4px 0 0;overflow-wrap:anywhere;line-height:1.55}
</style>
