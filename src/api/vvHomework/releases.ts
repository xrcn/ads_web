import request from '/@/utils/request';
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
interface Response<T> { code: number; message: string; data: T }
const prefix = '/api/v1/system/vvHomework/release';
export const releaseCleanupPermission = 'api/v1/system/vvHomework/release/cleanup';
export const getReleases = (signal: AbortSignal) => request({ url: prefix + '/list', signal, __skipGlobalErrorMessage: true } as any) as unknown as Promise<Response<{ catalog: ReleaseCatalog; publicKey: string; publicBase: string; maxUploadBytes: number; cleanupRecords?: Record<number, ReleaseCleanupRecord> | null; cleanupRecordsUnavailable?: boolean; distribution?: ReleaseDistribution }>>;
export const previewReleaseCleanup = (signal: AbortSignal) => request({ url: prefix + '/cleanup', signal, __skipGlobalErrorMessage: true } as any) as unknown as Promise<Response<ReleaseCleanupPreview>>;
export const cleanupReleasePackages = (sequences: number[], signal: AbortSignal) => request({ url: prefix + '/cleanup', method: 'post', data: { sequences }, signal, __skipGlobalErrorMessage: true } as any) as unknown as Promise<Response<ReleaseCleanupResult>>;
export const uploadRelease = (file: File, notes: string, signal: AbortSignal, progress: (loaded: number, total: number) => void) => request({ url: prefix + '/upload', method: 'post', params: { notes }, data: file, headers: { 'Content-Type': 'application/zip' }, signal, timeout: 180000, onUploadProgress: (e) => progress(e.loaded, e.total || file.size), __skipGlobalErrorMessage: true } as any) as unknown as Promise<Response<ReleaseEntry>>;
export const changeRelease = (action: 'publish' | 'withdraw', sequence: number, signal: AbortSignal) => request({ url: prefix + '/' + action, method: 'post', data: { sequence }, signal, __skipGlobalErrorMessage: true } as any) as unknown as Promise<Response<{ ok: boolean }>>;
export const saveReleasePolicy = (data: UpdatePolicy & { revision: number; confirmRelaxation: boolean }, signal: AbortSignal) => request({ url: prefix + '/policy', method: 'post', data, signal, __skipGlobalErrorMessage: true } as any) as unknown as Promise<Response<{ ok: boolean }>>;

export interface AndroidRelease {
 packageName:string; versionCode:number; versionName:string; source:string; notes:string;
 size:number; indexSize:number; sha256:string; hsyniSHA256:string; signer:string; legacy:string;
 status:'READY'|'PUBLISHED'|'WITHDRAWN'; uploadedAt:string; uploadedBy:number;
 publishedAt?:string; publishedBy?:number; withdrawnAt?:string; withdrawnBy?:number;
}
export interface AndroidCatalog { active:number; highest:number; entries:AndroidRelease[] }
export const androidReleases = (signal:AbortSignal) => request({
 url: prefix + '/list', params:{ platform: 'android' }, signal, __skipGlobalErrorMessage:true
} as any) as unknown as Promise<Response<{catalog:AndroidCatalog;origin:string}>>;
export const changeAndroidRelease = (action:'upload'|'publish'|'withdraw', sequence:number, signal:AbortSignal) => request({
 url: prefix + '/' + action, method:'post', params:{platform: 'android'}, data:{sequence},
 signal, __skipGlobalErrorMessage:true
} as any) as unknown as Promise<Response<{ok:boolean}>>;

export type ReleasePlatform = 'windows' | 'android';
export interface Announcement {
 platform: ReleasePlatform; build: number; active: boolean; status: ReleaseEntry['status'];
 notes: string; sha256: string; revision: string;
 history: Array<{ actor:number; at:string; before:string; notes:string }>;
}
export const getAnnouncement = (platform:ReleasePlatform,build:number,signal:AbortSignal) => request({
 url: prefix + '/list', params:{ platform, operation: 'notes', build }, signal, __skipGlobalErrorMessage:true
} as any) as unknown as Promise<Response<Announcement>>;
export const editAnnouncement = (platform:ReleasePlatform,build:number,revision:string,notes:string,signal:AbortSignal) => request({
 url: prefix + '/publish', method:'post', params:{ platform, operation: 'notes' },
 data:{build,revision,notes}, signal, __skipGlobalErrorMessage:true
} as any) as unknown as Promise<Response<Announcement>>;
