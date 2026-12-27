// One place for the OpenAI-compatible hosts the show can talk to. A local Ollama
// needs no key; the hosted ones all have a free tier, and the operator supplies
// their own key from the environment or the operator panel. Nothing here ships a
// key or a paid subscription.
export const LLM_PROVIDERS = {
  ollama: {
    label: 'Ollama on this machine',
    url: 'http://127.0.0.1:11434/v1/chat/completions',
    model: 'llama3.2:3b',
    fallbacks: ['qwen2.5:3b', 'phi3:mini'],
    needsKey: false,
    signup: 'https://ollama.com/download',
  },
  groq: {
    label: 'Groq (free tier)',
    url: 'https://api.groq.com/openai/v1/chat/completions',
    // Groq retired llama-3.3-70b-versatile on 2026-08-16 (404 model_not_found).
    model: 'openai/gpt-oss-120b',
    fallbacks: ['openai/gpt-oss-20b', 'qwen/qwen3.6-27b', 'llama-3.1-8b-instant'],
    needsKey: true,
    signup: 'https://console.groq.com/keys',
  },
  openrouter: {
    label: 'OpenRouter (free models)',
    url: 'https://openrouter.ai/api/v1/chat/completions',
    model: 'meta-llama/llama-3.3-70b-instruct:free',
    fallbacks: ['openai/gpt-oss-20b:free', 'deepseek/deepseek-chat-v3:free', 'qwen/qwen-2.5-72b-instruct:free'],
    needsKey: true,
    signup: 'https://openrouter.ai/keys',
  },
  google: {
    label: 'Google AI Studio (free tier)',
    url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    model: 'gemini-2.5-flash',
    fallbacks: ['gemini-2.0-flash'],
    needsKey: true,
    signup: 'https://aistudio.google.com/apikey',
  },
  custom: {
    label: 'Other OpenAI-compatible endpoint',
    url: '',
    model: '',
    needsKey: true,
    signup: '',
  },
};

export function providerNames() {
  return Object.keys(LLM_PROVIDERS);
}

export function presetFor(name) {
  return LLM_PROVIDERS[String(name || '').toLowerCase()] || null;
}
