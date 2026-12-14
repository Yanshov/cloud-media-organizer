// Bundle the same pure rules the userscript runs. Discard the desktop UI, storage and transport.
const { readFileSync, mkdirSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const { transformSync } = require('esbuild');
const read = (file) => readFileSync(path.join(__dirname, '..', file), 'utf8');
const modules = ['core', 'media', 'works', 'subtitle-matching', 'search-engine'];
const source = [...modules.map((name) => read('src/' + name + '.js')), read('android/engine.js')].join('\n');
const { code } = transformSync(source, {
    format: 'iife',
    treeShaking: true,
    charset: 'utf8',
    target: 'chrome94',
    // Manual subtitle assignments live in desktop storage only.
    define: { GM_getValue: 'readDesktopDefault' },
});
if (/\b(?:GM_\w+|unsafeWindow|nativeFetch|mediaRecords|requestGuangya)\b/.test(code))
    throw Error('Desktop API in Android bundle');
module.exports = code;
if (require.main === module) {
    const out = path.join(__dirname, '../android/build/generated/search');
    mkdirSync(out, { recursive: true });
    writeFileSync(path.join(out, 'engine.js'), code);
}
