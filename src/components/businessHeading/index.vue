<template>
	<header class="business-heading">
		<div class="section-code" aria-hidden="true">{{ caption }}</div>
		<h2>
			<slot>{{ $t(String($route.meta.title)) }}</slot>
			<span v-if="total" class="match-count" title="符合当前查询条件的记录数">{{ total }}</span>
		</h2>
	</header>
</template>

<script setup lang="ts">
defineProps<{ caption: string; total?: number }>();
</script>

<style scoped lang="scss">
.business-heading {
	position: relative;
	isolation: isolate;
	overflow: hidden;
	padding: 21px 26px;
	background:
		radial-gradient(ellipse 55% 220% at 72% 15%, #1945af88, transparent),
		linear-gradient(110deg, #0a1934, #102c61 55%, #082448);
	color: #fff;

	&::before {
		content: '';
		position: absolute;
		inset: 0 0 0 auto;
		z-index: -1;
		width: min(78%, 730px);
		background: url('/@/assets/business-core.svg') right 32% / auto 100% no-repeat;
		mask-image: linear-gradient(90deg, transparent, black 40%);
	}
	.section-code {
		display: flex;
		align-items: center;
		gap: 9px;
		font: 600 11px/16px Consolas, monospace;
		color: #7de9ff;
		text-transform: uppercase;
		letter-spacing: .14em;
		&::before {
			content: '';
			width: 15px;
			height: 9px;
			margin-left: 2px;
			transform: skew(-25deg);
			background: linear-gradient(90deg, currentColor 22%, transparent 22% 39%, #378bff 39% 61%, transparent 61% 78%, #4167d2 78%);
		}
	}
	h2 {
		display: flex;
		align-items: center;
		gap: 12px;
		margin-top: 6px;
		letter-spacing: .04em;
		font-size: 23px;
		line-height: 32px;
	}
	.match-count {
		padding: 0 9px;
		border-radius: 6px;
		background: #4a94ff2e;
		border: 1px solid #8bbfff42;
		color: #b8e2ff;
		font: 600 14px/22px Consolas, monospace;
	}
}
@media (max-width: 650px) {
	.business-heading {
		padding: 14px 16px;
		h2 { font-size: 19px; line-height: 26px; }
		&::before { width: 47%; background-position: right -56px center; }
	}
}
</style>
