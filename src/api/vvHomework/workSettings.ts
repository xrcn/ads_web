export interface WorkSettings {
	excludeSignedAnchors: boolean;
	anchorFilter?: string;
	newUser?: string;
	vipType?: number | null;
	vipActiveOnly?: boolean;
	nobleId?: number | null;
	nobleActiveOnly?: boolean;
	minAchievementLevel?: number | null;
	minAge?: number | null;
	sex: number;
	region: string;
	levelKind: string;
	minLevel: number;
	minWealthLevel?: number | null;
	maxWealthLevel?: number | null;
	minPlatformLevel?: number | null;
	maxPlatformLevel?: number | null;
	minContribution?: string;
	onlineOnly: boolean;
	minDelay: number;
	maxDelay: number;
	dailyLimit: number;
	cooldownHours: number;
	repeat: boolean;
}

export interface WorkSettingsView {
	settings: WorkSettings;
	revision: number;
	appliedRevision: number;
	applyState: 'PENDING' | 'PARTIAL' | 'APPLIED';
	source: 'DEFAULT' | 'CLIENT' | 'ADMIN';
	actorId: number;
	updatedAt: string;
}
