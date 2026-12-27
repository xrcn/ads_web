import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { createPinia } from 'pinia';
import ts from 'typescript';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const html = read('index.html');
const { outputText } = ts.transpileModule(read('src/stores/themeConfig.ts'), {
	compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
});
const memory = new Map();

function boot() {
	const root = { dataset: { theme: html.match(/<html[^>]*data-theme="([^"]+)"/)?.[1] } };
	const ctx = {
		exports: {},
		document: { documentElement: root },
		localStorage: {
			getItem: (key) => memory.get(key) ?? null,
			setItem: (key, value) => memory.set(key, value),
		},
		require: createRequire(import.meta.url),
	};
	for (const script of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) runInNewContext(script[1], ctx);
	runInNewContext(outputText, ctx);
	return { store: ctx.exports.useThemeConfig(createPinia()), root };
}

const initial = boot();
assert.equal(initial.store.themeConfig.isIsDark, true, 'default store');
assert.equal(initial.root.dataset.theme, 'dark', 'first paint');

memory.set('themeConfig', JSON.stringify({ isIsDark: false, primary: '#123456' }));
const legacy = boot();
assert.equal(legacy.root.dataset.theme, 'dark', 'legacy automatic light cache');
legacy.store.setColorMode(false);
assert.equal(legacy.store.themeConfig.isIsDark, false);
assert.equal(legacy.root.dataset.theme, 'light');

const restored = boot();
assert.equal(restored.root.dataset.theme, 'light', 'reload light');
restored.store.setColorMode(true);
assert.equal(restored.store.themeConfig.isIsDark, true);
assert.equal(restored.root.dataset.theme, 'dark');
assert.equal(boot().root.dataset.theme, 'dark', 'reload dark');
assert.equal(JSON.parse(memory.get('themeConfig')).primary, '#123456');
console.log('Color mode startup and persistence passed (10 assertions)');
