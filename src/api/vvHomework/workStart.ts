import request from '/@/utils/request';
import type { AdminOperation } from './index';

export const workStartPath = '/api/v1/system/vvHomework/user/work-start';

export interface WorkStartUser {
	id: number;
	registrationId: string;
}

export interface WorkStartView {
	currentState?: string;
	operation?: AdminOperation;
	automaticEnabled?: boolean;
	supportsStop?: boolean;
	canStop?: boolean;
	action?: "START" | "STOP" | "RESUME";
	canResume?: boolean;
	resumeState?: string;
	activity?: string;
	cursor?: string;
	state: string;
	canRequest: boolean;
	sessionKey?: string;
	requestId?: string;
	reason?: string;
}

export const getWorkStart = (user: WorkStartUser, signal: AbortSignal, after = '') =>
	request({ url: workStartPath, method: 'get', params: { ...user, after }, signal, __skipGlobalErrorMessage: true } as any) as unknown as Promise<{ data: WorkStartView }>;

export const requestWorkStart = (user: WorkStartUser, sessionKey: string, signal: AbortSignal, stop = false, resume = false) =>
	request({ url: stop ? '/api/v1/system/vvHomework/user/work-stop/request' : workStartPath + '/request', method: 'post', signal, __skipGlobalErrorMessage: true,
		data: { userId: user.id, registrationId: user.registrationId, sessionKey, ...(resume ? { resume: true } : {}) } } as any) as unknown as Promise<{ data: WorkStartView }>;

export const workActivityLabels: Record<string, string> = {
	FAILED_TEMPLATE: '请检查并启用自动作业文案', FAILED_QUOTA: '当前作业额度不足',
	FAILED_ACCESS: '请核对登录、授权或更新状态', FAILED_BUSY: '当前作业或回执正在处理',
	RESTORING: '正在恢复自动作业', STARTING: '正在开启自动作业', STOPPING: '正在停止自动作业', DRAINING: '已停止新派发，等待当前回执',
	RESTART_PENDING: '已申请重新开启，等待上一条回执', START_FAILED: '开启失败，请查看小助手提示', STOP_FAILED: '停止失败，请核对作业状态',
};

export function currentWorkActivity(activity?: string): string {
	return activity && ['RESTORING', 'STARTING', 'STOPPING', 'DRAINING', 'RESTART_PENDING'].includes(activity)
		? workActivityLabels[activity] : '';
}
