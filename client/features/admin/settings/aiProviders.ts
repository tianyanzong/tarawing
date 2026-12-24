import type { AiAdapter } from '@/lib/types';

export const ADAPTER_LABEL: Record<AiAdapter, string> = {
  anthropic: 'Anthropic',
  openai: 'OpenAI',
  deepseek: 'DeepSeek',
  openai_compatible: 'OpenAI-compatible',
};
export const DEFAULT_BASE_URL: Record<AiAdapter, string> = {
  anthropic: 'https://api.anthropic.com',
  openai: 'https://api.openai.com/v1',
  deepseek: 'https://api.deepseek.com/v1',
  openai_compatible: '',
};
// Ready-made rows for well-known services. The model is left to the admin: model
// names change far more often than these addresses.
export const PROVIDER_PRESETS: { name: string; adapter: AiAdapter; baseUrl: string }[] = [
  { name: 'Anthropic Claude', adapter: 'anthropic', baseUrl: DEFAULT_BASE_URL.anthropic },
  { name: 'OpenAI', adapter: 'openai', baseUrl: DEFAULT_BASE_URL.openai },
  { name: 'DeepSeek', adapter: 'deepseek', baseUrl: DEFAULT_BASE_URL.deepseek },
  { name: 'Google Gemini', adapter: 'openai_compatible', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai' },
  { name: 'xAI Grok', adapter: 'openai_compatible', baseUrl: 'https://api.x.ai/v1' },
  { name: 'Mistral', adapter: 'openai_compatible', baseUrl: 'https://api.mistral.ai/v1' },
  { name: 'Alibaba Qwen', adapter: 'openai_compatible', baseUrl: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1' },
  { name: 'Moonshot Kimi', adapter: 'openai_compatible', baseUrl: 'https://api.moonshot.ai/v1' },
  { name: 'Z.ai GLM', adapter: 'openai_compatible', baseUrl: 'https://api.z.ai/api/paas/v4' },
  { name: 'OpenRouter', adapter: 'openai_compatible', baseUrl: 'https://openrouter.ai/api/v1' },
  { name: 'Other (OpenAI-compatible)', adapter: 'openai_compatible', baseUrl: '' },
];
