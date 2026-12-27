<template>
  <div class="login-container mobile-login-shell" :class="{ 'is-light': !getThemeConfig.isIsDark }" :style="loginContainerStyle">
    <header class="login-icon-group-title">
      <img :src="maple" alt="" />
      <span>{{ getThemeConfig.globalTitle }}</span>
      <ColorModeToggle class="login-mode" />
    </header>
    <main class="login-content-out">
      <div class="login-art" aria-hidden="true">
        <svg viewBox="0 0 520 520" fill="none" stroke="currentColor">
          <circle cx="260" cy="260" r="223" stroke-dasharray="1 7" stroke-width="5" />
          <circle cx="260" cy="260" r="212" stroke-opacity=".3" />
          <circle cx="260" cy="260" r="180" stroke-dasharray="56 16 3 24" />
          <circle cx="260" cy="260" r="156" stroke-opacity=".38" />
          <path d="M28 260H104M416 260H492M260 28V104M260 416V492M82 82L108 108M412 412L438 438M82 438L108 412M412 108L438 82" />
          <path stroke-width="3" stroke="#55e9ff" d="M48 260A212 212 0 0 1 114 106M472 260A212 212 0 0 1 406 414" />
          <g stroke="none" fill="#92f8ff">
            <circle cx="114" cy="106" r="4"/><circle cx="406" cy="414" r="4"/>
            <circle cx="440" cy="260" r="3"/><circle cx="80" cy="260" r="3"/>
          </g>
        </svg>
        <img :src="maple" alt="" />
      </div>
      <section class="login-content">
        <div class="login-kicker" aria-hidden="true">ADS CONSOLE</div>
        <h1>登录管理后台</h1>
        <Account />
      </section>
    </main>
    <footer class="login-footer">
      <div>Copyright © 2026 倚栏听枫 All Rights Reserved.</div>
      <div>龙岩市新罗区倚栏听枫文化传媒有限公司</div>
    </footer>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { storeToRefs } from 'pinia';
import { useThemeConfig } from '/@/stores/themeConfig';
import maple from '/@/assets/maple-prism.svg';
import ColorModeToggle from '/@/components/colorModeToggle/index.vue';
import { NextLoading } from '/@/utils/loading';
import Account from '/@/views/login/component/account.vue';

defineOptions({ name: 'loginIndex' });
const storesThemeConfig = useThemeConfig();
const { themeConfig } = storeToRefs(storesThemeConfig);
const getThemeConfig = computed(() => themeConfig.value);
const loginContainerStyle = computed(() => ({ '--login-accent': getThemeConfig.value.primary }));

onMounted(() => {
  NextLoading.done();
});
</script>

<style scoped lang="scss">
.login-container {
  display: flex;
  flex-direction: column;
  position: relative;
  isolation: isolate;
  width: 100%;
  height: 100%;
  overflow-y: auto;
  color: #f4f9ff;
  background:
    radial-gradient(ellipse at 15% 65%, #103570, transparent 54%),
    radial-gradient(ellipse at 94% 2%, #11345d, transparent 54%), #060f20;
  &::before {
    content: '';
    position: absolute;
    z-index: -1;
    inset: 0;
    background:
      linear-gradient(90deg, #74cbff13 1px, transparent 1px) center / 44px 44px,
      linear-gradient(#74cbff13 1px, transparent 1px) center / 44px 44px;
    mask-image: linear-gradient(120deg, transparent, #000 45%, transparent);
  }
}
.login-icon-group-title {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: clamp(22px, 4vh, 50px) 6vw;
  font-size: 21px;
  font-weight: 650;
  letter-spacing: .12em;
  .login-mode {
    position: absolute;
    right: 6vw;
    border-radius: 50%;
    border: 1px solid #92bcf340;
    background: #639ee51c;
    color: inherit;
    &:hover { background: #639ee541; }
  }
  img { width: 40px; }
}
.login-content-out {
  flex: 1 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: min(88%, 1120px);
  margin-inline: auto;
  padding: 24px 0 48px;
}
.login-art {
  display: grid;
  place-items: center;
  width: 51%;
  color: #54bdff7d;
  background: radial-gradient(closest-side, #096ccb88, transparent);
  svg, img { grid-area: 1 / 1; width: 100%; }
  img { width: 47%; filter: drop-shadow(0 0 24px #1687ff77); }
}
.login-content {
  width: min(100%, 416px);
  padding: 42px 38px;
  border-radius: 22px;
  border: 1px solid #99caff38;
  background: linear-gradient(135deg, #162f52f2, #0c1c36ee);
  box-shadow: inset 0 1px #b0eaff26, 0 30px 90px #000a1f66;
  .login-kicker {
    display: flex;
    align-items: center;
    gap: 10px;
    color: #67e0ff;
    font: 600 12px/1.5 Consolas, monospace;
    letter-spacing: .16em;
    &::before { content: ''; width: 24px; height: 2px; background: currentColor; }
  }
  h1 { margin: 10px 0 32px; font-size: 27px; font-weight: 600; letter-spacing: .04em; }
  :deep(.el-form-item) {
    margin-bottom: 24px;
    &:last-child { margin-bottom: 0; }
  }
  :deep(.el-input) {
    --el-input-bg-color: #081832b3;
    --el-input-border-color: #385577;
    --el-input-hover-border-color: #5885af;
    --el-input-focus-border-color: #46cfff;
    --el-input-text-color: #f0f7ff;
    --el-input-icon-color: #93b6dd;
    --el-input-placeholder-color: #9ab1ce;
    .el-input__wrapper { min-height: 48px; }
    input { caret-color: #57dcff; }
  }
  :deep(.el-form-item__error) { color: #ff96a7; }
  :deep(.login-content-submit.el-button) {
    margin-top: 6px;
    height: 48px;
    font-size: 16px;
    font-weight: 600;
    border-radius: 9px;
    border-color: transparent;
    background: linear-gradient(110deg, var(--login-accent), #087cc9);
    box-shadow: 0 6px 20px #047dff33;
    &:hover { filter: brightness(1.1); }
  }
}
.login-footer {
  padding: 0 14px 24px;
  text-align: center;
  font-size: 12px;
  line-height: 1.9;
  color: #94acc9;
}
.login-container.is-light {
  color: #112950;
  background:
    radial-gradient(ellipse at 15% 65%, #c7e3ff, transparent 54%),
    radial-gradient(ellipse at 94% 2%, #dceaff, transparent 54%), #f2f7ff;
  &::before {
    background:
      linear-gradient(90deg, #2a79de14 1px, transparent 1px) center / 44px 44px,
      linear-gradient(#2a79de14 1px, transparent 1px) center / 44px 44px;
  }
  .login-art {
    color: #1373d9a6;
    background: radial-gradient(closest-side, #81bfff80, transparent);
    svg path[stroke] { stroke: #007faf; }
    svg g { fill: #006cd4; }
  }
  .login-content {
    background: #ffffffed;
    border-color: #cfdef5;
    box-shadow: 0 20px 60px #18468a1c;
  }
  .login-kicker { color: #145fc3; }
  .login-footer { color: #526582; }
  :deep(.el-input) {
    --el-input-bg-color: #f8fbff;
    --el-input-border-color: #bbcde3;
    --el-input-hover-border-color: #6499d6;
    --el-input-focus-border-color: #2366ce;
    --el-input-text-color: #14243e;
    --el-input-icon-color: #537092;
    --el-input-placeholder-color: #617693;
    input { caret-color: #165fc1; }
  }
  :deep(.el-form-item__error) { color: var(--el-color-danger); }
}
@media (max-width: 880px) {
  .login-art { display: none; }
  .login-content-out, .login-icon-group-title { justify-content: center; }
}
</style>
