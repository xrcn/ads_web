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
const options = { __retriedAfterTokenRefresh: true, __skipGlobalErrorMessage: true };
export async function readCenter(query: CenterScope & { taskId?: string; requestId?: string }, signal: AbortSignal) {
 const response = await request({
  ...options, url: prefix + 'list', method: 'get', params: { ...query, operation: 'center' }, signal
 });
 const data = response.data as CenterSnapshot | { enabled: false };
 if (data?.enabled && data.task) {
  const anchor = data.task.requestId ?? data.task.id;
  if ((query.requestId && anchor !== query.requestId) || (query.taskId && data.task.id !== query.taskId)) {
   throw Error('返回结果不属于原请求');
  }
 }
 return data;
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
