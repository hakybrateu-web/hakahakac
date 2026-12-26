// Optional conversation upgrade: any OpenAI-compatible endpoint the operator
// runs on their own machine or server (Ollama, LM Studio, llama.cpp, vLLM).
//
// It is OFF unless LLM_ENABLED=1, it never uses a paid API or key that the
// project ships, and every answer is filtered again before it can be spoken:
// a small local model is not trusted to stay in character or stay polite.
// Without it the show still answers with the curated reply library.
import { checkComment, speakable } from './moderation.js';
import { logger } from './log.js';

// A small local model can still produce an insult or a rant; Santa never does.
const OUT_OF_CHARACTER = /\b(?:stupid|idiot|moron|dumb|ugly|shut up|hate you|kill|die|sex|nude|porn|drunk)\b/i;

const PERSONA = `You are Santa Claus, host of a warm Christmas live stream.
Speak in first person, 1-2 short sentences, friendly and playful, never sarcastic.
You are talking to one viewer. Their name is {name}.
Never mention being an AI, a model, a bot or a script. Never ask for money, links,
passwords, addresses, phone numbers or anything private. Never discuss politics,
religion, health, medication or other people's personal data.
If asked something you cannot know, answer warmly and steer back to Christmas.
Write plain spoken English with no emoji, hashtags, stage directions or quotation marks.`;

export function createLlm({ config, fetchImpl = globalThis.fetch } = {}) {
  const cfg = config.llm || {};
  const enabled = !!cfg.enabled && typeof fetchImpl === 'function';
  let failures = 0;
  let lastError = null;
  let lastOk = null;

  function status() {
    return { enabled, url: cfg.url, model: cfg.model, failures, lastError, lastOk };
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

  /** Ask the local model for one in-character line. Resolves to null on any problem. */
  async function reply({ text, name = 'friend', memory = {} } = {}) {
    if (!enabled) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), cfg.timeoutMs || 6000);
    const body = {
      model: cfg.model,
      temperature: 0.85,
      max_tokens: 110,
      messages: [
        { role: 'system', content: PERSONA.replace('{name}', name) },
        {
          role: 'system',
          content: `Viewer facts: ${JSON.stringify({
            name,
            likes: memory.likes || 0,
            gifts: memory.gifts || 0,
            returning: !!memory.returning,
            lastTopic: memory.lastTopic || null,
          })}`,
        },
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

  return { enabled, reply, status, cleanAnswer };
}
