// 非 DSHL 启动器（官方桌面端/裸 dsh 命令行）没有服务托管：由宿主插件按需拉起引擎，随插件卸载结束。
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
// 三种布局，按序探测：
//  · 标准插件安装态（本文件被并进 <pkg>/dist/plugin/index.js）：vendor 目录随插件包走
//  · host-bridge 独立安装态 node_modules/@djian/host-bridge/lib → node_modules/@djian/webui
//  · 开发态 packages/host-bridge/lib → packages/webui（与上一条同相对路径）
export const ENGINE_ENTRY_CANDIDATES = [
  path.resolve(HERE, 'vendor/node_modules/@djian/webui/server/index.mjs'),
  path.resolve(HERE, '../../webui/server/index.mjs'),
];
export const ENGINE_ENTRY = ENGINE_ENTRY_CANDIDATES.find((p) => fs.existsSync(p))
  ?? ENGINE_ENTRY_CANDIDATES[ENGINE_ENTRY_CANDIDATES.length - 1];

export async function spawnEngine(client, { port = 5180, log = () => {} } = {}) {
  if (!fs.existsSync(ENGINE_ENTRY)) throw new Error('找不到引擎入口 ' + ENGINE_ENTRY);
  const child = spawn(process.execPath, [ENGINE_ENTRY], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  child.stdout.on('data', (c) => log(String(c).trimEnd()));
  child.stderr.on('data', (c) => log(String(c).trimEnd()));
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error('引擎进程提前退出（退出码 ' + child.exitCode + '）');
    try { await client.discover(true); return child; } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  child.kill();
  throw new Error('引擎 60 秒内没有就绪');
}
