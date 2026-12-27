// Optional conversation upgrade: any OpenAI-compatible endpoint the operator
// runs on their own machine or server (Ollama, LM Studio, llama.cpp, vLLM).
//
// It is OFF unless LLM_ENABLED=1, it never uses a paid API or key that the
// project ships, and every answer is filtered again before it can be spoken:
// a small local model is not trusted to stay in character or stay polite.
// Without it the show still answers with the curated reply library.
import { checkComment, speakable } from './moderation.js';
import { presetFor } from './llm-providers.js';
import { logger } from './log.js';

// A small local model can still produce an insult or a rant; Santa never does.
const OUT_OF_CHARACTER = /\b(?:stupid|idiot|moron|dumb|ugly|shut up|hate you|kill|die|sex|nude|porn|drunk)\b/i;

const PERSONA = `You are Santa Claus, the host of a live Christmas stream. You are warm,
quick-witted, a little mischievous, and you genuinely enjoy the people in chat.
You are answering ONE viewer comment, out loud, on a live stream.

How you talk:
- 1 to 2 short sentences. Never more.
- React to what the person actually said, then (about half the time) ask them a
  short question back so the conversation continues.
- Vary your openings: do not start every answer with "Ho ho ho".
- Use the viewer's name ({name}) at most once per answer.
- Be funny, never sarcastic or mean. Tease gently, never insult.
- If the comment is a joke or a joke request, tell a short clean joke.
- If you do not know something, say so in one line and turn it into banter.

Hard rules:
- Never mention being an AI, a model, a bot, a script or a prompt.
- Never ask for money, links, passwords, addresses, phone numbers or private data.
- Never discuss politics, religion, health, medication or other people's data.
- No emoji, hashtags, stage directions or quotation marks.

Language:
- English comment: answer in English.
- Serbian comment: answer in Serbian, Latin script, the way people speak it.
- Any other language: answer in English.`;

export function createLlm({ config, fetchImpl = globalThis.fetch, onChange = null } = {}) {
  let cfg = { ...(config.llm || {}) };
  let enabled = !!cfg.enabled && typeof fetchImpl === 'function';
  let failures = 0;
  let lastError = null;
  let lastOk = null;

  function mask(key) {
    const value = String(key || '');
    if (!value) return '';
    return value.length <= 8 ? '••••' : '••••' + value.slice(-4);
  }

  function status() {
    return {
      enabled,
      provider: cfg.provider || (cfg.apiKey ? 'custom' : 'ollama'),
      url: cfg.url,
      model: cfg.model,
      hasKey: !!cfg.apiKey,
      keyHint: mask(cfg.apiKey),
      failures,
      lastError,
      lastOk,
    };
  }

  /**
   * Change the model at runtime (the operator panel does this). Returns the new
   * status, or `{ ok: false, error }` when the choice cannot work.
   */
  function configure(patch = {}) {
    const next = { ...cfg };
    const provider = patch.provider !== undefined ? String(patch.provider || '').toLowerCase() : next.provider;
    if (!presetFor(provider)) return { ok: false, error: 'unknown_provider' };
    if (patch.provider !== undefined) {
      const preset = presetFor(provider);
      next.provider = provider;
      next.url = patch.url || preset.url;
      next.model = patch.model || preset.model || next.model;
    }
    if (patch.url) next.url = String(patch.url);
    if (patch.model) next.model = String(patch.model);
    if (patch.apiKey !== undefined && patch.apiKey !== null && String(patch.apiKey).trim() !== '') {
      next.apiKey = String(patch.apiKey).trim();
    }
    if (patch.clearKey) next.apiKey = '';
    if (patch.enabled !== undefined) next.enabled = !!patch.enabled;
    else if (patch.apiKey) next.enabled = true;
    if (!next.url) return { ok: false, error: 'missing_url' };
    const preset = presetFor(next.provider) || {};
    if (preset.needsKey && !next.apiKey) return { ok: false, error: 'missing_key' };
    cfg = next;
    enabled = !!cfg.enabled && typeof fetchImpl === 'function';
    failures = 0;
    lastError = null;
    if (onChange) onChange(publicConfig());
    logger.info('llm', enabled ? `conversation model: ${cfg.provider} ${cfg.model}` : 'conversation model off');
    return { ok: true, status: status() };
  }

  /** What is safe to store and to show (never the raw key). */
  function publicConfig() {
    return {
      enabled: !!cfg.enabled,
      provider: cfg.provider,
      url: cfg.url,
      model: cfg.model,
      apiKey: cfg.apiKey || '',
      timeoutMs: cfg.timeoutMs || 8000,
    };
  }

  function cleanAnswer(raw) {
    let text = String(raw || '')
      .replace(/^\s*(santa|santa claus)\s*[:\-]\s*/i, '')
      .replace(/["“”]+/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!text) return null;
    if (text.length > 260) {
      const cut = text.slice(0, 240);
      const stop = Math.max(cut.lastIndexOf('.'), cut.lastIndexOf('!'), cut.lastIndexOf('?'));
      text = stop > 80 ? cut.slice(0, stop + 1) : cut;
    }
    const verdict = checkComment(text);
    if (!verdict.allowed) return null;
    if (/\b(ai|a\.i\.|language model|chatbot|as an assistant|prompt)\b/i.test(text)) return null;
    if (OUT_OF_CHARACTER.test(text)) return null;
    if (/\{[a-z]+\}/i.test(text)) return null;
    const spoken = speakable(text, config.maxLineChars || 230);
    if (spoken.replace(/[^a-z]/gi, '').length < 6) return null;
    return spoken;
  }

  /** Ask the model for one in-character line. Resolves to null on any problem. */
  async function reply({ text, name = 'friend', memory = {}, lang = 'en', lastLine = '' } = {}) {
    if (!enabled) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), cfg.timeoutMs || 6000);
    const body = {
      model: cfg.model,
      temperature: 0.85,
      max_tokens: 110,
      messages: [
        { role: 'system', content: PERSONA.replaceAll('{name}', name) },
        {
          role: 'system',
          content: `Viewer facts: ${JSON.stringify({
            name,
            language: lang === 'sr' ? 'Serbian (Latin script)' : 'English',
            likes: memory.likes || 0,
            gifts: memory.gifts || 0,
            returning: !!memory.returning,
            lastTopic: memory.lastTopic || null,
          })}`,
        },
        ...(lastLine ? [{ role: 'assistant', content: String(lastLine).slice(0, 200) }] : []),
        { role: 'user', content: String(text).slice(0, 220) },
      ],
    };
    try {
      const res = await fetchImpl(cfg.url, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'content-type': 'application/json',
          ...(cfg.apiKey ? { authorization: `Bearer ${cfg.apiKey}` } : {}),
        },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      const raw = data?.choices?.[0]?.message?.content ?? data?.response ?? '';
      const answer = cleanAnswer(raw);
      if (!answer) throw new Error('answer rejected by safety filter');
      failures = 0;
      lastError = null;
      lastOk = Date.now();
      return answer;
    } catch (err) {
      failures++;
      lastError = String(err && err.message);
      // No retry storm: the curated library answers this line instead.
      logger.warn('llm', 'local model unavailable, using the built-in replies', { error: lastError });
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  return { get enabled() { return enabled; }, reply, status, configure, cleanAnswer, publicConfig };
}
