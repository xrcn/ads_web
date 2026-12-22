const fs = require('node:fs')
const assert = require('node:assert/strict')
const text = f => fs.readFileSync('src/'+f,'utf8')
for (const file of ['views/vvHomework/releases/index.vue','components/vvHomework/AndroidReleases.vue']) {
 const page = text(file)
 assert.ok(page.includes('ReleaseNotesEditor'),file)
 assert.ok(page.includes('编辑公告') && page.includes("release/publish'"))
}
const editor=text('components/vvHomework/ReleaseNotesEditor.vue')
assert.ok(editor.includes('type="textarea"') && editor.includes('white-space:pre-wrap'))
assert.ok(editor.includes('revision') && editor.includes('history'))
assert.ok(!editor.includes('v-html'))
assert.ok(text('api/vvHomework/releases.ts').includes("operation: 'notes'"))
console.log('PC and Android announcement editing present')
