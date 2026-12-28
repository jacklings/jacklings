// The entry `@jacklings/player/brands`: names and logos of the makers of AIs, without the player. Only branding lives here: which models there are is asked
// of each AI tool as it runs. A mark names a file of Lobe Icons (MIT); the build copies the named ones into marks.json.

import marks from './marks.json' with { type: 'json' };

export { MARKS_NOTICE } from './marks.ts';

const MARKS: Record<string, string> = marks;

export interface Brand {
  title: string;
  mark?: string;
}

export const BRANDS: [RegExp, Brand][] = [
  [/^(anthropic|claude)/, { title: 'Claude', mark: 'claude-color' }],
  [/^(openai|codex|chatgpt|azure-openai)/, { title: 'OpenAI', mark: 'openai' }],
  [/^(google-vertex|vertex)/, { title: 'Google Vertex AI', mark: 'vertexai-color' }],
  [/^(google|gemini)/, { title: 'Google Gemini', mark: 'gemini-color' }],
  [/^(zai|zhipu|glm)/, { title: 'Z.ai', mark: 'zai' }],
  [/^mistral/, { title: 'Mistral', mark: 'mistral-color' }],
  [/^deepseek/, { title: 'DeepSeek', mark: 'deepseek-color' }],
  [/^openrouter/, { title: 'OpenRouter', mark: 'openrouter-color' }],
  [/^(huggingface|hf)/, { title: 'Hugging Face', mark: 'huggingface-color' }],
  [/^(xai|grok)/, { title: 'xAI', mark: 'xai' }],
  [/^groq/, { title: 'Groq', mark: 'groq' }],
  [/^(github-copilot|copilot)/, { title: 'GitHub Copilot', mark: 'githubcopilot' }],
  [/^nvidia/, { title: 'NVIDIA', mark: 'nvidia-color' }],
  [/^cerebras/, { title: 'Cerebras', mark: 'cerebras-color' }],
  [/^(kimi|moonshot)/, { title: 'Kimi', mark: 'kimi-color' }],
  [/^minimax/, { title: 'MiniMax', mark: 'minimax-color' }],
  [/^qwen/, { title: 'Qwen', mark: 'qwen-color' }],
  [/^xiaomi/, { title: 'Xiaomi MiMo', mark: 'xiaomimimo' }],
  [/^meta/, { title: 'Meta', mark: 'meta-color' }],
  [/^cloudflare/, { title: 'Cloudflare', mark: 'cloudflare-color' }],
  [/^vercel/, { title: 'Vercel AI Gateway', mark: 'vercel' }],
  [/^opencode/, { title: 'OpenCode', mark: 'opencode' }],
  [/^perplexity/, { title: 'Perplexity', mark: 'perplexity-color' }],
  [/^(amazon|bedrock)/, { title: 'Amazon Bedrock', mark: 'bedrock-color' }],
  [/^fireworks/, { title: 'Fireworks', mark: 'fireworks-color' }],
  [/^together/, { title: 'Together AI', mark: 'together-color' }],
  [/^ollama/, { title: 'Ollama', mark: 'ollama' }],
  [/^lmstudio/, { title: 'LM Studio', mark: 'lmstudio' }],
  [/^vllm/, { title: 'vLLM', mark: 'vllm-color' }],
  [/^llamacpp/, { title: 'llama.cpp' }],
];

export const MIND_BRANDS: Record<string, string> = { claude: 'claude', codex: 'openai', gemini: 'google' };

export function makerOf(model: string): string {
  const at = model.indexOf('/'), kind = at < 0 ? model : model.slice(0, at), own = at < 0 ? '' : model.slice(at + 1);
  return BRANDS.some(([pattern]) => pattern.test(own)) ? own : MIND_BRANDS[kind] ?? kind;
}

export function brand(id: string, title: string): Brand {
  const known = BRANDS.find(([pattern]) => pattern.test(id))?.[1];
  return { title: title && title !== id ? title : known?.title ?? id, mark: known?.mark };
}

let drawn = 0;

export function logo(id: string, title: string, size = 40): HTMLElement {
  const box = document.createElement('span');
  box.className = 'logo';
  box.style.setProperty('--size', `${size}px`);
  const { mark, title: named } = brand(id, title);
  const drawing = mark && MARKS[mark];
  if (drawing) {
    box.innerHTML = drawing.replaceAll('lobe-icons-', `mark${++drawn}-`);
    box.firstElementChild!.setAttribute('aria-hidden', 'true');
  } else {
    let hue = 0;
    for (const letter of id) hue = (hue * 31 + letter.charCodeAt(0)) % 360;
    box.classList.add('letter');
    box.style.setProperty('--hue', String(hue));
    box.textContent = named.replace(/[^A-Za-z0-9]/g, '').slice(0, 1).toUpperCase() || '?';
  }
  return box;
}
