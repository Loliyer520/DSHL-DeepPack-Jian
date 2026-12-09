// D剪 技能提供者：把包内 skills/ 目录的 SKILL.md 以「插件原生」方式注册进 DSH 的 ctx.skills
// 注册表（不落盘到 profile），dsh-tool-skill 会把它们编进模型可见的 skill catalog。
// 仅在标准插件安装态使用（cordis.patch.yml 的 registerSkills: true）；整合包走 profile 内 .dsh/skills。
// 契约（与 @deepseek-ai/dsh-skill 对齐，参照 dsh-pack-plugin 实测）：
//   - SkillRegistry.registerProvider(create: (control) => SkillProvider): () => void
//   - SkillProvider = { name, list(options), get(candidate, options) }
//   - list 返回 SkillCandidate[]（name/description/whenToUse/invocation/source/provider/rank/locator）
//   - get 返回 SkillDefinition（= SkillCandidate 去 rank/locator + content=正文）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const PROVIDER_NAME = 'djian';
// = @deepseek-ai/dsh-skill 的 BUNDLED_SKILL_RANK（packaged 提供者优先级档位）
const RANK = 600;

// 技能目录：标准插件安装态（本文件并进 <pkg>/dist/plugin/index.js）→ dist/plugin/skills；
// 开发态 packages/host-bridge/lib → packages/pack/src/home/skills
const SKILL_DIR_CANDIDATES = [
  path.resolve(HERE, 'skills'),
  path.resolve(HERE, '../../../packages/pack/src/home/skills'),
];
export const SKILL_DIR = SKILL_DIR_CANDIDATES.find((p) => fs.existsSync(p)) ?? null;

const FRONTMATTER_RE = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*\r?\n/;

function parseSkill(raw, fallbackName) {
  const m = FRONTMATTER_RE.exec(raw);
  if (!m) return undefined;
  const data = {};
  for (const line of m[1].split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx <= 0) continue;
    data[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
  }
  if (!data.name) data.name = fallbackName;
  return { data, content: raw.slice(m[0].length).trim() };
}

function loadSkills(dir) {
  if (!dir) return [];
  const out = [];
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return []; }
  for (const e of entries) {
    const file = e.isDirectory() ? path.join(dir, e.name, 'SKILL.md') : (e.name === 'SKILL.md' ? path.join(dir, e.name) : null);
    if (!file) continue;
    try {
      const parsed = parseSkill(fs.readFileSync(file, 'utf8'), e.name);
      if (parsed?.data?.name) out.push({ ...parsed.data, content: parsed.content });
    } catch { /* 单个技能损坏只跳过，不阻塞插件激活 */ }
  }
  return out;
}

export const DJIAN_SKILLS = loadSkills(SKILL_DIR);

export function createSkillProvider() {
  return {
    name: PROVIDER_NAME,
    async list({ signal } = {}) {
      if (signal?.aborted) return [];
      return DJIAN_SKILLS.map((s) => ({
        name: s.name,
        description: s.description,
        whenToUse: s.whenToUse,
        invocation: { modelInvocable: true, userInvocable: true },
        source: 'runtime',
        provider: PROVIDER_NAME,
        rank: RANK,
        locator: s.name,
      }));
    },
    async get(candidate) {
      const s = DJIAN_SKILLS.find((x) => x.name === candidate.name);
      if (!s) return undefined;
      // 支撑文件（如 djian-style 的 styles/）不在 content 里：把技能目录绝对路径附在正文后，
      // 模型用文件工具按路径读取（等价于整合包 .dsh/skills 的文件系统披露方式）。
      const note = SKILL_DIR ? `\n\n---\n技能目录（支撑文件用文件工具按绝对路径读取，如 styles/STYLES-INDEX.md）：\`${SKILL_DIR}\`` : '';
      return {
        name: s.name,
        description: s.description,
        whenToUse: s.whenToUse,
        invocation: candidate.invocation,
        source: candidate.source,
        provider: candidate.provider,
        content: s.content + note,
      };
    },
  };
}
