import request from '/@/utils/request';
import type { RejectionLookup } from './direct';
export interface ReleaseEntry { policyProtocol?: number; sequence: number; version: string; notes: string; size: number; sha256: string; status: 'READY' | 'PUBLISHED' | 'WITHDRAWN'; uploadedAt: string; uploadedBy: number; publishedAt?: string; publishedBy?: number; withdrawnAt?: string; withdrawnBy?: number }
export interface UpdatePolicy { mode: 'manual' | 'auto_download' | 'automatic' | 'mandatory'; minimumBuild: number; effectiveAt: number; reason: string }
export interface ReleaseCatalog { active: number; highest: number; entries: ReleaseEntry[]; policy?: UpdatePolicy; policyRevision?: number; policyHistory?: { revision: number; actor: number; at: string; policy: UpdatePolicy }[] }
export interface ReleaseCleanupRecord { requestedAt: string; requestedBy: number; removedAt?: string; removedBy?: number; size: number }
export interface ReleaseCleanupCandidate { sequence: number; version: string; size: number; inactiveSince: string; pending: boolean }
export interface ReleaseCleanupPreview { managedBytes: number; reclaimableBytes: number; maxSelection: number; candidates: ReleaseCleanupCandidate[] }
export interface ReleaseCleanupResult { removedBytes: number; files: { sequence: number; status: 'REMOVED' | 'ALREADY_REMOVED' | 'FAILED' }[] }
interface PlatformDistribution {
 build: number;
 verified: boolean;
 files: number;
 verifiedAt: string;
 percent: number;
}
export interface ReleaseDistribution {
 enabled: boolean;
 pageUrl: string;
 windows: PlatformDistribution;
 android: PlatformDistribution;
}
export type ManagementMode = 'read-only' | 'full-v1';
export type ReleaseStage = 'AWAITING_SIGNATURE' | 'AWAITING_APPROVAL' | 'RUNNING' | 'UNKNOWN' | 'VERIFIED' | 'REJECTED' | 'PARTIAL' | 'APPLIED';
export interface ReleaseOperation {
 id: string; class: 'pc' | 'android'; action: string; release: string; stage: ReleaseStage;
 createdMS: number; elapsedMS: number; artifactSHA256?: string; task?: string; batchElapsedMS?: number;
 phase?: string; phaseNs?: Record<string, number>; bottleneck?: string; observedMS?: number;
}
export type TrackRelease = <T>(submit: (id?: string) => Promise<T>, source?: string, expected?: Omit<RejectionLookup, 'id'>) => Promise<T>;
function operationHeaders(id?: string, source?: string) {
 return {
  ...(id ? { 'X-Release-Operation': id } : {}),
  ...(source ? { 'X-Release-Source': source } : {})
 };
}
interface Response<T> { code: number; message: string; data: T }
async function managementList<T extends { managementMode?: ManagementMode; publicBase?: string; origin?: string }>(pending: Promise<Response<T>>) {
 const response = await pending;
 const payload = response.data;
 // 第一阶段的杭州列表没有能力标志，只有两端明确协商后才能开放写操作。
 if (payload && !payload.managementMode && (payload.publicBase === 'https://ads-api.xrc666.com/api/v1/homework/updates' ||
     payload.origin === 'https://ads-api.xrc666.com/api/v1/homework/updates/android/')) payload.managementMode = 'read-only';
 return response;
}
const prefix = '/api/v1/system/vvHomework/release';
export const getReleaseOperation = (id: string, signal: AbortSignal) => request({
 url: prefix + '/list', params: { operation: 'status', id }, signal, __skipGlobalErrorMessage: true
} as any) as unknown as Promise<Response<ReleaseOperation>>;
export const releaseCleanupPermission = 'api/v1/system/vvHomework/release/cleanup';
export const getReleases = (signal: AbortSignal) => managementList(request({ url: prefix + '/list', signal, __skipGlobalErrorMessage: true } as any) as unknown as Promise<Response<{ managementMode?: ManagementMode; catalog: ReleaseCatalog; publicKey: string; publicBase: string; maxUploadBytes: number; cleanupRecords?: Record<number, ReleaseCleanupRecord> | null; cleanupRecordsUnavailable?: boolean; distribution?: ReleaseDistribution }>>);
export const previewReleaseCleanup = (signal: AbortSignal) => request({ url: prefix + '/cleanup', signal, __skipGlobalErrorMessage: true } as any) as unknown as Promise<Response<ReleaseCleanupPreview>>;
export const cleanupReleasePackages = (sequences: number[], signal: AbortSignal, id?: string) => request({ url: prefix + '/cleanup', method: 'post', __retriedAfterTokenRefresh: true, headers: operationHeaders(id), data: { sequences }, signal, __skipGlobalErrorMessage: true } as any) as unknown as Promise<Response<ReleaseCleanupResult>>;
export const uploadRelease = async (file: File, notes: string, signal: AbortSignal, progress: (loaded: number, total: number) => void, id?: string) => {
 const bytes = new TextEncoder().encode(notes);
 if (!notes.trim() || bytes.byteLength > 16000) throw Error('更新说明不能为空且不能超过 16000 字节');
 if (file.size < 1 || file.size > 48 * 1024 * 1024) throw Error('请上传不超过 48 MiB 的完整 ZIP 包');
 const framed = /[\r\n]/.test(notes) || (Boolean(id) && encodeURIComponent(notes).length > 2048);
 const data = framed ? new Blob([bytes, file], { type: 'application/octet-stream' }) : file;
 return request({
  url: prefix + '/upload', method: 'post', __retriedAfterTokenRefresh: true,
  headers: { ...operationHeaders(id), 'Content-Type': framed ? 'application/octet-stream' : 'application/zip' },
  params: framed ? { notesBytes: bytes.byteLength } : { notes }, data, signal, timeout: 180000,
  onUploadProgress: (e: { loaded: number; total?: number }) => progress(e.loaded, e.total || data.size), __skipGlobalErrorMessage: true
 } as any) as unknown as Promise<Response<ReleaseEntry | ReleaseOperation>>;
};
export const changeRelease = (action: 'publish' | 'withdraw', sequence: number, signal: AbortSignal, id?: string, source?: string) => request({ url: prefix + '/' + action, method: 'post', __retriedAfterTokenRefresh: true, headers: operationHeaders(id, source), data: { sequence }, signal, __skipGlobalErrorMessage: true } as any) as unknown as Promise<Response<{ ok: boolean } | ReleaseOperation>>;
export const saveReleasePolicy = (data: UpdatePolicy & { revision: number; confirmRelaxation: boolean }, signal: AbortSignal, id?: string) => request({ url: prefix + '/policy', method: 'post', __retriedAfterTokenRefresh: true, headers: operationHeaders(id), data, signal, __skipGlobalErrorMessage: true } as any) as unknown as Promise<Response<{ ok: boolean }>>;

export interface AndroidRelease {
 packageName:string; versionCode:number; versionName:string; source:string; notes:string;
 size:number; indexSize:number; sha256:string; hsyniSHA256:string; signer:string; legacy:string;
 status:'READY'|'PUBLISHED'|'WITHDRAWN'; uploadedAt:string; uploadedBy:number;
 publishedAt?:string; publishedBy?:number; withdrawnAt?:string; withdrawnBy?:number;
}
export interface AndroidCatalog { active:number; highest:number; entries:AndroidRelease[] }
export const androidReleases = (signal:AbortSignal) => managementList(request({
 url: prefix + '/list', params:{ platform: 'android' }, signal, __skipGlobalErrorMessage:true
} as any) as unknown as Promise<Response<{managementMode?:ManagementMode;catalog:AndroidCatalog;origin:string}>>);
export const changeAndroidRelease = (action:'upload'|'publish'|'withdraw', sequence:number, signal:AbortSignal, id?:string) => request({
 url: prefix + '/' + action, method:'post', __retriedAfterTokenRefresh:true, headers:operationHeaders(id), params:{platform: 'android'}, data:{sequence},
 signal, __skipGlobalErrorMessage:true
} as any) as unknown as Promise<Response<{ok:boolean} | ReleaseOperation>>;

export type ReleasePlatform = 'windows' | 'android';
export interface Announcement {
 platform: ReleasePlatform; build: number; active: boolean; status: ReleaseEntry['status'];
 notes: string; sha256: string; revision: string;
 history: Array<{ actor:number; at:string; before:string; notes:string }>;
}
export const getAnnouncement = (platform:ReleasePlatform,build:number,signal:AbortSignal) => request({
 url: prefix + '/list', params:{ platform, operation: 'notes', build }, signal, __skipGlobalErrorMessage:true
} as any) as unknown as Promise<Response<Announcement>>;
export const editAnnouncement = (platform:ReleasePlatform,build:number,revision:string,notes:string,signal:AbortSignal,id?:string) => request({
 url: prefix + '/publish', method:'post', __retriedAfterTokenRefresh:true, headers:operationHeaders(id), params:{ platform, operation: 'notes' },
 data:{build,revision,notes}, signal, __skipGlobalErrorMessage:true
} as any) as unknown as Promise<Response<Announcement>>;
