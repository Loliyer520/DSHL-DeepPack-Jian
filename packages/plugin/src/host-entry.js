// 标准 DSH 插件宿主入口：直接复用 host-bridge 插件（工具注册、编辑事件注入、引擎拉起）。
// 构建时由 build-plugin.mjs 用 esbuild 把本文件与 host-bridge 打成 dist/plugin/index.js，
// 运行时不依赖 @djian/* 包名解析——所有引用都在构建期解析进产物。
export { name, inject, apply, activityMessage, styleMessage } from '../../host-bridge/index.js';
