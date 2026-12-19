import request from '/@/utils/request';
import type { AdminOperation } from './index';

export interface UpdateRestartUser {
	id: number;
	registrationId: string;
}

export interface UpdateRestartView {
	blocker?: {
		kind: 'LOCK' | 'ENGINE' | 'SHELL' | 'ENGINE_ACCESS' | 'SHELL_ACCESS' | 'ENGINE_EXIT';
		pid?: number;
	};
	currentState?: string;
	latestBuild?: number;
	operation?: AdminOperation;
	state: string;
	reason?: string;
	canRequest: boolean;
	sessionKey?: string;
	requestId?: string;
	currentBuild?: number;
	targetBuild?: number;
	expiresAt?: string;
	updatedAt?: string;
}

export const updateRestartPath = '/api/v1/system/vvHomework/user/update-restart';

export const getUpdateRestart = (user: UpdateRestartUser, signal: AbortSignal) =>
	request({ url: updateRestartPath, method: 'get', params: user, signal, __skipGlobalErrorMessage: true } as any) as unknown as Promise<{ data: UpdateRestartView }>;

export const requestUpdateRestart = (user: UpdateRestartUser, sessionKey: string, signal: AbortSignal) =>
	request({ url: updateRestartPath + '/request', method: 'post', signal, __skipGlobalErrorMessage: true,
		data: { userId: user.id, registrationId: user.registrationId, sessionKey } } as any) as unknown as Promise<{ data: UpdateRestartView }>;
