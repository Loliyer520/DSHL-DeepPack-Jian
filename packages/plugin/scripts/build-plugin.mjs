// 构建标准 DSH 插件产物 dist/plugin/（自包含：host bundle + 合并 client bundle + vendor 引擎 + 技能 + bundle 补丁）。
// 产物由仓库根 package.json 的 dsh.bundle / exports 声明，plugin-manager 直接以 git 规格安装整个仓库。
// 前置：npm run build:engine（engine dist + MathJax 包）、npm run build:client（两个面板的 lib/client.js）。
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const PKG = path.join(ROOT, 'packages/plugin');
const OUT = path.join(ROOT, 'dist/plugin');
const NAME = require(path.join(ROOT, 'package.json')).name;

const fail = (msg) => { console.error('[build-plugin] ' + msg); process.exit(1); };
const log = (msg) => console.log('[build-plugin] ' + msg);
const cp = (src, dest, filter) => fs.cpSync(src, dest, { recursive: true, ...(filter ? { filter } : {}) });
const rm = (p) => fs.rmSync(p, { recursive: true, force: true });

// ---------- 1. host bundle ----------
log('bundling host entry…');
await build({
  entryPoints: [path.join(PKG, 'src/host-entry.js')],
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node22',
  outfile: path.join(OUT, 'index.js'),
  sourcemap: false,
  legalComments: 'none',
  logLevel: 'warning',
});

// ---------- 2. client bundle：合并两个已构建面板 ----------
log('merging client bundles…');
const LOAD_RE = /^window\.__ModuleLoader__\.load\(\{\s*id:\s*(`[^`]*`|"[^"]*"|'[^']*')\s*,\s*factory:\s*([A-Za-z_$][\w$]*)\s*=>\s*\{([\s\S]*)\}\s*\)\s*;?\s*$/;
const parseId = (raw) => raw.replace(/^`/, '"').replace(/`$/, '"') === raw
  ? raw.replace(/^["']|["']$/g, '')
  : JSON.parse(raw.replace(/^`/, '"').replace(/`$/, '"'));
const loadSub = (file, label) => {
  const text = fs.readFileSync(file, 'utf8').trim();
  const m = LOAD_RE.exec(text);
  if (!m) fail(`${label} 的 client 产物不符合 ModuleLoader 契约：${file}`);
  // 贪婪匹配会把工厂函数自己的收尾 `}` 一起捕进来（文件尾部形如 ...t.exports}});），剥掉一层
  const body = m[3].replace(/\}\s*$/, '');
  return { id: parseId(m[1]), body };
};

const timeline = loadSub(path.join(ROOT, 'packages/client-timeline/lib/client.js'), 'client-timeline');
const library = loadSub(path.join(ROOT, 'packages/client-library/lib/client.js'), 'client-library');
const ids = [timeline.id, library.id];
if (new Set(ids).size !== 2) fail('两个面板的 client 模块 id 冲突：' + ids.join(', '));

const client = `// 由 packages/plugin/scripts/build-plugin.mjs 生成：合并剪辑面板与资源库面板为单个 DSH client 模块。
// 两个子面板各自以原模块 id 注册（便于调试与 require），宿主 shell 只挂载本包单行；apply 顺序执行双方注册。
window.__ModuleLoader__.load({
  id: ${JSON.stringify(NAME)},
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
    const __mods = [];
    __mods.push(((e) => {
${timeline.body}
    })(require));
    __mods.push(((e) => {
${library.body}
    })(require));
    module.exports.apply = function (ctx) {
      for (const m of __mods) m.apply?.(ctx);
    };
    module.exports.inject = [...new Set(__mods.flatMap((m) => m.inject ?? []))];
    return module.exports;
  },
});
`;
fs.writeFileSync(path.join(OUT, 'client.js'), client);

// ---------- 3. vendor：engine + webui 以 node_modules 布局进包（ESM 解析靠目录上溯） ----------
log('vendoring engine & webui…');
const VENDOR = path.join(OUT, 'vendor/node_modules/@djian');
rm(path.join(OUT, 'vendor'));
for (const f of ['package.json', 'dist', 'bin', 'fonts', 'licenses', 'src']) {
  if (!fs.existsSync(path.join(ROOT, 'packages/engine', f))) fail(`engine 缺少 ${f}（先跑 npm run build:engine）`);
}
// engine 按其 package.json files 白名单拷贝；mathjax/ 是构建输入，产物已打进 dist/mathjax.cjs，不进包
const inEngineFiles = (p) => {
  const rel = path.relative(path.join(ROOT, 'packages/engine'), p);
  if (!rel || rel.startsWith('..')) return true;
  const top = rel.split(path.sep)[0];
  return ['package.json', 'dist', 'bin', 'fonts', 'licenses', 'src'].includes(top);
};
cp(path.join(ROOT, 'packages/engine'), path.join(VENDOR, 'engine'), inEngineFiles);
cp(path.join(ROOT, 'packages/webui'), path.join(VENDOR, 'webui'));
rm(path.join(VENDOR, 'engine', 'tsconfig.build.json'));
if (!fs.existsSync(path.join(VENDOR, 'webui/server/index.mjs'))) fail('webui/server/index.mjs 缺失');
if (!fs.existsSync(path.join(VENDOR, 'engine/dist/render.js'))) fail('engine/dist/render.js 缺失（先跑 npm run build:engine）');

// ---------- 4. 技能文档 ----------
log('copying skills…');
const skillsSrc = path.join(ROOT, 'packages/pack/src/home/skills');
if (fs.existsSync(skillsSrc)) cp(skillsSrc, path.join(OUT, 'skills'));

// ---------- 5. bundle 补丁 ----------
log('writing patch…');
fs.copyFileSync(path.join(ROOT, 'cordis.patch.yml'), path.join(OUT, 'cordis.patch.yml'));

// ---------- 自检 ----------
log('self-check…');
const host = await import('file://' + path.join(OUT, 'index.js').replace(/\\/g, '/'));
if (typeof host.apply !== 'function' || !Array.isArray(host.inject)) fail('host 产物缺少 apply/inject 导出');
log('host exports ok: name=' + host.name + ' inject=' + host.inject.join(','));

verifyClient(path.join(OUT, 'client.js'), NAME, ids);
log('done → dist/plugin/');

// 用桩 ModuleLoader 在 Node 里执行 client 产物，验证合并模块可加载、双方 tab 都注册
function verifyClient(file, name, subIds) {
  const requireFromRoot = createRequire(path.join(ROOT, 'package.json'));
  const stubRequire = (spec) => {
    // react 系直接用仓库安装的真包（init 期就用到 createContext 等完整 API，手写桩必然缺漏）
    if (spec === 'react' || spec === 'react/jsx-runtime' || spec === 'react-dom') {
      return requireFromRoot(path.join(ROOT, 'node_modules', ...spec.split('/')));
    }
    throw new Error('client 产物引用了未桩化的模块：' + spec);
  };
  const src = `
    const captured = [];
    const window = { __ModuleLoader__: { load: (d) => captured.push(d) } };
    ${fs.readFileSync(file, 'utf8')}
    return captured;
  `;
  const loaded = new Function(src)();
  if (loaded.length !== 1) fail('client 产物应只 load 一个模块，实际 ' + loaded.length);
  const exports = loaded[0].factory(stubRequire);
  if (typeof exports.apply !== 'function' || !Array.isArray(exports.inject)) fail('client 合并模块缺少 apply/inject');
  // 最小 DOM 桩：面板注册只在浏览器有意义，但 styles effect 会在 apply 期触碰 document
  const prevDocument = globalThis.document;
  const prevWindow = globalThis.window;
  const prevLocalStorage = globalThis.localStorage;
  const styleEl = { id: '', textContent: '', remove() {} };
  globalThis.document = { createElement: () => ({ ...styleEl }), head: { appendChild() {} }, getElementById: () => null, createTextNode: () => ({}) };
  globalThis.window = { location: { hostname: '127.0.0.1', hash: '' }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, __ModuleLoader__: loaded && prevWindow?.__ModuleLoader__ };
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  try {
    const tabs = [];
    const ctxStub = {
      effect: (fn) => fn(),
      sidebarRightTabs: { register: (t) => tabs.push(t.id) },
      slots: { inject: (_n, fn) => fn(), register: () => ({}) },
      sidebarRight: {},
    };
    exports.apply(ctxStub);
    for (const id of subIds) if (!tabs.includes(id)) fail('client 合并模块未注册面板 tab：' + id);
    log('client ok: id=' + name + ' inject=' + exports.inject.join(',') + ' tabs=' + tabs.join(','));
  } finally {
    globalThis.document = prevDocument;
    globalThis.window = prevWindow;
    globalThis.localStorage = prevLocalStorage;
  }
}
