// Builds the AI add-ons from ai/claude/<name>/SKILL.md (the one source):
//   ai/chatgpt/instructions.md   the same instructions, for a ChatGPT custom GPT (no frontmatter)
//   dist/<name>-claude-skill.zip the skill folder, ready to upload in Claude (Settings > Capabilities > Skills)
// Run: npm run build-ai (the tests check the instructions are in sync).
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const claudeDir = path.join(root, 'ai', 'claude');
const name = fs.readdirSync(claudeDir).find((d) => fs.existsSync(path.join(claudeDir, d, 'SKILL.md')));

function gptInstructions() {
  const skill = fs.readFileSync(path.join(claudeDir, name, 'SKILL.md'), 'utf8');
  return skill.replace(/^---\n[\s\S]*?\n---\n+/, '');
}

if (require.main === module) {
  fs.mkdirSync(path.join(root, 'ai', 'chatgpt'), { recursive: true });
  fs.writeFileSync(path.join(root, 'ai', 'chatgpt', 'instructions.md'), gptInstructions());
  fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
  const zip = path.join(root, 'dist', name + '-claude-skill.zip');
  fs.rmSync(zip, { force: true });
  execFileSync('zip', ['-qr', '-X', zip, name], { cwd: claudeDir });
  console.log('wrote ai/chatgpt/instructions.md and dist/' + name + '-claude-skill.zip');
}
module.exports = { gptInstructions, name };
