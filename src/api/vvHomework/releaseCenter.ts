import request from '/@/utils/request';
import type { ReleasePlatform, UpdatePolicy } from './releases';

export interface CenterScope {
 platform: ReleasePlatform;
 channel: 'stable' | 'manual';
}
export interface CenterVersion {
 build: number;
 displayVersion: string;
 version: string;
 status: 'PUBLISHED' | 'DISABLED' | 'PENDING';
 notes: string;
 size: number;
 sha256: string;
 online: number;
 ready: number;
 jobs: number;
 downloadable: boolean;
 recoverable?: boolean;
 protocol?: number;
 scope?: string;
 publishedAt: number;
 actor: number;
 files?: { fileType: string; baseBuild: number; size: number; sha256: string }[];
}
export interface Candidate {
 id: string;
 summary: string;
 kind: string;
 scope: string;
 build: number;
 displayVersion: string;
}
interface CenterTask {
 requestId?: string;
 id: string;
 action: string;
 stage: string;
 status: string;
 build: number;
 displayVersion: string;
 startedAt: number;
 finishedAt: number;
 elapsedMs: number;
 kind: string;
 scope: string;
 reason: string;
 evidenceId?: string;
 steps?: string[];
 excluded?: string[];
}
interface CenterLog {
 taskId: string;
 build: number;
 displayVersion: string;
 action: string;
 stage: string;
 status: string;
 detail: string;
 actor: number;
 at: number;
 durationMs: number;
}
export interface CenterSnapshot extends CenterScope {
 enabled: true;
 blockedActions: CenterAction['action'][];
 mandatoryBlocked: boolean;
 revision: number;
 currentBuild: number;
 policy: UpdatePolicy;
 versions: CenterVersion[];
 candidates: Candidate[];
 task?: CenterTask;
 logs: CenterLog[];
 statsAvailable: boolean;
 online: number;
 updatedAt: number;
}
export type CenterAction =
 | { action: 'publish'; candidateId: string }
 | { action: 'download'; build: number }
 | { action: 'disable'; build: number; confirmed: true; reason: string }
 | { action: 'rollback'; build: number; confirmed: true }
 | { action: 'notes'; build: number; notes: string }
 | { action: 'policy'; policy: UpdatePolicy; confirmed: true };

const prefix = '/api/v1/system/vvHomework/release/';
const actionNames: CenterAction['action'][] = ['publish', 'rollback', 'disable', 'policy', 'notes', 'download'];
const options = { __retriedAfterTokenRefresh: true, __skipGlobalErrorMessage: true };
export async function readCenter(query: CenterScope & { taskId?: string; requestId?: string }, signal: AbortSignal) {
 const response = await request({
  ...options, url: prefix + 'list', method: 'get', params: { ...query, operation: 'center' }, signal
 });
 const data = response.data as (Omit<CenterSnapshot, 'blockedActions' | 'mandatoryBlocked'> & { allowedActions?: unknown }) | { enabled: false };
 if (data?.enabled !== true) return data;
 if (data.task) {
  const anchor = data.task.requestId ?? data.task.id;
  if ((query.requestId && anchor !== query.requestId) || (query.taskId && data.task.id !== query.taskId)) {
   throw Error('返回结果不属于原请求');
  }
 }
 // 旧服务没有操作清单，只保留原取件资格。异常清单关闭全部操作，仍可按原号核账。
 const { allowedActions, ...snapshot } = data;
 const list = Object.hasOwn(data, 'allowedActions') ? allowedActions : ['download'];
 const valid = Array.isArray(list) && list.every(action => actionNames.includes(action)) && new Set(list).size === list.length;
 // 普通策略不包含单独审批的强制更新，本批不允许从常规策略入口提交。
 return { ...snapshot, mandatoryBlocked: true, blockedActions: actionNames.filter(action => !valid || !list.includes(action)) };
}
export async function sendCenter(command: CenterScope & CenterAction & { requestId: string; revision: number }, signal: AbortSignal) {
 const response = await request({
  ...options, url: prefix + 'publish', method: 'post', params: { operation: 'center' }, data: command, signal
 });
 const data = response.data as { task?: CenterTask; url?: string };
 if (command.action === 'download') {
  const object = command.platform === 'windows'
   ? 'windows/installer/' + command.build + '/setup.exe'
   : 'android/packages/' + command.build + '/app.apk';
  const expected = 'https://download.xrc666.com/' + object + '?auth_key=';
  if (!data?.url?.startsWith(expected) || !/^[0-9]{10}-[a-f0-9]{32}-0-[a-f0-9]{32}$/.test(data.url.slice(expected.length))) {
   throw Error('下载授权与所选构建不一致');
  }
 } else if (!data?.task || (data.task.requestId ?? data.task.id) !== command.requestId || data.task.action !== command.action) {
  throw Error('返回任务与发布请求不一致');
 }
 return data;
}

export interface OSSReport {
 Candidate: string;
 Build: number;
 Revision: number;
 Receipt: string;
 Authorization: string;
 Passed: boolean;
 CheckedAt: number;
 Objects: { Key: string; SHA256: string; Size: number; Status: string }[];
}

export async function readPreparationOSS(id: string, signal: AbortSignal) {
 const response = await request({
  ...options, url: prefix + 'list', method: 'get', signal,
  params: { operation: 'center', platform: 'windows', channel: 'stable', preparation: id }
 });
 const wire = response.data?.receipt;
 if (typeof wire !== 'string' || !wire) throw Error('未取得有效的准备凭证');
 return wire;
}

export async function checkPreparationOSS(wire: string, id: string, revision: number, signal: AbortSignal) {
 const receipt = JSON.parse(wire);
 if (!/^[a-f0-9]{32}$/.test(id) || receipt?.Assets?.Candidate !== id || receipt.Revision !== revision ||
     !Number.isSafeInteger(receipt.Assets.Build) || !Number.isSafeInteger(receipt.Assets.Deltas) || receipt.Assets.Deltas < 1 ||
     JSON.stringify(receipt) !== wire) throw Error('准备凭证与候选或当前策略不符');
 const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(wire));
 const digest = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
 async function submit(prior?: string) {
  const operation = Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
  const response = await request({
   ...options, url: prefix + 'preparation-oss-v3', method: 'post', signal, timeout: 190000,
   headers: { 'Content-Type': 'application/json', 'X-Release-Operation': operation },
   data: { Receipt: receipt, PriorOperation: prior }
  });
  const report: OSSReport = response.data?.Report;
  if (response.data?.ID !== operation || report?.Candidate !== id || report.Build !== receipt.Assets.Build ||
      report.Receipt !== digest || report.Revision !== revision || !Number.isSafeInteger(report.CheckedAt) ||
      !Array.isArray(report.Objects) || report.Objects.length !== 2 * receipt.Assets.Deltas + 7 ||
      new Set(report.Objects.map(o => o.Key)).size !== report.Objects.length ||
      report.Objects.some(o => !o.Key || !/^[a-f0-9]{64}$/.test(o.SHA256) || !Number.isSafeInteger(o.Size) || o.Size <= 0 ||
       !['matched','missing','denied','mismatch','unknown'].includes(o.Status))) throw Error('预检回执与请求不一致');
  return { operation, report };
 }
 const first = await submit();
 if (first.report.Authorization !== 'awaiting-management-recheck' || first.report.Passed !== false) {
  throw Error('初查凭证未通过复核');
 }
 const { report } = await submit(first.operation);
 if (report.Authorization !== 'current' || report.CheckedAt !== first.report.CheckedAt ||
     JSON.stringify(report.Objects) !== JSON.stringify(first.report.Objects) ||
     report.Passed !== report.Objects.every(o => o.Status === 'matched')) throw Error('复核回执或授权已变化');
 return report;
}
