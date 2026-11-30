import request from '/@/utils/request';

export const workStartPath = '/api/v1/system/vvHomework/user/work-start';

export interface WorkStartUser {
	id: number;
	registrationId: string;
}

export interface WorkStartView {
	state: string;
	canRequest: boolean;
	sessionKey?: string;
	requestId?: string;
	reason?: string;
}

export const getWorkStart = (user: WorkStartUser, signal: AbortSignal) =>
	request({ url: workStartPath, method: 'get', params: user, signal, __skipGlobalErrorMessage: true } as any) as unknown as Promise<{ data: WorkStartView }>;

export const requestWorkStart = (user: WorkStartUser, sessionKey: string, signal: AbortSignal) =>
	request({ url: workStartPath + '/request', method: 'post', signal, __skipGlobalErrorMessage: true,
		data: { userId: user.id, registrationId: user.registrationId, sessionKey } } as any) as unknown as Promise<{ data: WorkStartView }>;
