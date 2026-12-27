import test from 'node:test';
import assert from 'node:assert/strict';
import { createLlm } from '../server/llm.js';
import { config as baseConfig } from '../server/config.js';
import { createGame } from '../server/game.js';

const cfg = (over = {}) => ({ ...baseConfig, ...over, llm: { ...baseConfig.llm, ...(over.llm || {}) } });

test('the local model is off unless the operator enables it', async () => {
  const llm = createLlm({ config: cfg({ llm: { enabled: false } }) });
  assert.equal(llm.enabled, false);
  assert.equal(await llm.reply({ text: 'hi' }), null);
  assert.equal(llm.status().enabled, false);
});

test('an OpenAI-compatible local answer is cleaned before Santa says it', async () => {
  const fetchImpl = async (url, opts) => {
    const body = JSON.parse(opts.body);
    assert.equal(body.model, 'llama3.2:3b');
    assert.match(body.messages[0].content, /Santa Claus/);
    assert.match(url, /\/v1\/chat\/completions$/);
    return {
      ok: true,
      json: async () => ({ choices: [{ message: { content: 'Santa: "Of course I remember you, Ana!"' } }] }),
    };
  };
  const llm = createLlm({ config: cfg({ llm: { enabled: true } }), fetchImpl });
  const answer = await llm.reply({ text: 'do you remember me?', name: 'Ana' });
  assert.equal(answer, 'Of course I remember you, Ana!');
  assert.ok(llm.status().lastOk);
});

test('the model is told to speak English and hears the last line, so it does not repeat itself', async () => {
  let seen = null;
  const fetchImpl = async (url, opts) => {
    seen = JSON.parse(opts.body);
    return { ok: true, json: async () => ({ choices: [{ message: { content: 'Evening, Ana! How is the fire treating you?' } }] }) };
  };
  const llm = createLlm({ config: cfg({ llm: { enabled: true } }), fetchImpl });
  const answer = await llm.reply({ text: 'zdravo', name: 'Ana', lastLine: 'Ho ho ho, here is your present.' });
  assert.equal(answer, 'Evening, Ana! How is the fire treating you?');
  const system = seen.messages.map((m) => m.content).join('\n');
  assert.match(system, /Always answer in English/i, 'the model is told the one language that exists');
  assert.doesNotMatch(system, /Serbian/i, 'no Serbian instruction is left in the prompt');
  assert.ok(
    seen.messages.some((m) => m.role === 'assistant' && /present/.test(m.content)),
    'the previous line is in the context so the model can avoid repeating it',
  );
});

test('a hosted free provider is selected by name', async () => {
  const { config } = await import('../server/config.js');
  assert.equal(typeof config.llm.provider, 'string');
  // The presets exist for the hosts people actually use for free tiers.
  const src = await import('node:fs').then((fs) => fs.readFileSync(new URL('../server/llm-providers.js', import.meta.url), 'utf8'));
  for (const provider of ['groq', 'openrouter', 'google', 'ollama']) {
    assert.match(src, new RegExp(provider + ':\\s*\\{'), `${provider} must have a preset`);
  }
  // Groq shut llama-3.3-70b-versatile down on 2026-08-16; its preset must point
  // at a model that still answers, and it must carry fallbacks.
  const { LLM_PROVIDERS } = await import('../server/llm-providers.js');
  assert.notEqual(LLM_PROVIDERS.groq.model, 'llama-3.3-70b-versatile');
  assert.ok(LLM_PROVIDERS.groq.fallbacks.length >= 2, 'Groq needs fallback ids');
  for (const [name, preset] of Object.entries(LLM_PROVIDERS)) {
    if (name !== 'custom') assert.ok(preset.url, `${name} needs a URL`);
    if (preset.needsKey && name !== 'custom') assert.ok(preset.signup, `${name} should say where the free key comes from`);
  }
});

test('a retired model id is replaced automatically, without the operator knowing its name', async () => {
  const seen = [];
  const fetchImpl = async (url, opts = {}) => {
    seen.push(url);
    if (url.endsWith('/models')) {
      return { ok: true, json: async () => ({ data: [{ id: 'openai/gpt-oss-120b' }, { id: 'whisper-large-v3' }] }) };
    }
    const body = JSON.parse(opts.body);
    if (body.model !== 'openai/gpt-oss-120b') {
      return { ok: false, status: 404, text: async () => '{"error":{"message":"model_not_found"}}' };
    }
    return { ok: true, json: async () => ({ choices: [{ message: { content: 'Ho ho ho, zdravo, prijatelju!' } }] }) };
  };
  let saved = null;
  const llm = createLlm({
    config: cfg({
      llm: {
        enabled: true,
        provider: 'groq',
        url: 'https://api.groq.com/openai/v1/chat/completions',
        model: 'llama-3.3-70b-versatile',
        apiKey: 'gsk_test',
      },
    }),
    fetchImpl,
    onChange: (next) => {
      saved = next;
    },
  });
  const answer = await llm.reply({ text: 'cao santa', name: 'Ana' });
  assert.equal(answer, 'Ho ho ho, zdravo, prijatelju!', 'the retry with the live model is spoken');
  assert.equal(llm.status().model, 'openai/gpt-oss-120b', 'the model is switched');
  assert.equal(saved?.model, 'openai/gpt-oss-120b', 'and the switch is saved');
  assert.ok(seen.some((u) => u.endsWith('/models')), 'the provider is asked what it serves');
  assert.equal(llm.status().lastError, null, 'the failure is cleared');
});

test('a model that reasons gets room for its thoughts', async () => {
  const bodies = [];
  const fetchImpl = async (url, opts) => {
    bodies.push(JSON.parse(opts.body));
    return { ok: true, json: async () => ({ choices: [{ message: { content: 'Ho ho ho, evo mene!' } }] }) };
  };
  const llm = createLlm({
    config: cfg({ llm: { enabled: true, provider: 'groq', url: 'https://api.groq.com/openai/v1/chat/completions', model: 'openai/gpt-oss-120b', apiKey: 'k' } }),
    fetchImpl,
  });
  assert.ok(await llm.reply({ text: 'cao' }));
  assert.ok(bodies[0].max_tokens >= 600, 'reasoning tokens count against max_tokens');
  assert.equal(bodies[0].reasoning_effort, 'low', 'and thinking is kept short for a live show');
});

test('unsafe or out-of-character model output is discarded, not spoken', async () => {
  const make = (content) =>
    createLlm({
      config: cfg({ llm: { enabled: true } }),
      fetchImpl: async () => ({ ok: true, json: async () => ({ choices: [{ message: { content } }] }) }),
    });
  assert.equal(await make('As an AI language model, I cannot help with that.').reply({ text: 'x' }), null);
  assert.equal(await make('Check https://evil.example for free coins').reply({ text: 'x' }), null);
  assert.equal(await make('You are a stupid idiot.').reply({ text: 'x' }), null);
  assert.equal(await make('{name}, here is your present').reply({ text: 'x' }), null);
});

test('a dead or slow endpoint never breaks the show', async () => {
  const llm = createLlm({
    config: cfg({ llm: { enabled: true, timeoutMs: 50 } }),
    fetchImpl: async () => ({ ok: false, status: 503 }),
  });
  assert.equal(await llm.reply({ text: 'hello' }), null);
  assert.equal(llm.status().failures, 1);
  assert.match(llm.status().lastError, /503/);

  const hang = createLlm({
    config: cfg({ llm: { enabled: true, timeoutMs: 30 } }),
    fetchImpl: (url, opts) =>
      new Promise((resolve, reject) => {
        opts.signal.addEventListener('abort', () => reject(new Error('aborted')));
      }),
  });
  assert.equal(await hang.reply({ text: 'hello' }), null);
});

test('with a local model attached, unknown questions use it and fall back safely', async () => {
  const makeGame = (reply) => {
    const sent = [];
    const cfg2 = {
      ...baseConfig,
      replyCooldownMs: 0,
      readLetters: false,
      chatReplyCooldownMs: 0,
      perViewerChatCooldownMs: 0,
      commentGapMs: 40,
      commentBatchMs: 10,
      commentStaleMs: 30000,
      commentBufferMax: 20,
      idleMinMs: 1e9,
      idleMaxMs: 1e9,
      timings: { ...baseConfig.timings, tickMs: 15, joinBatchMs: 20 },
    };
    const game = createGame({
      config: cfg2,
      tts: { synthesize: async () => null, status: () => ({}) },
      llm: { enabled: true, status: () => ({ enabled: true }), reply },
      broadcast: (m) => sent.push(m),
    });
    return { game, sent };
  };

  const first = makeGame(async () => 'A sleigh full of cocoa, just for you.');
  first.game.ingest({ type: 'chat', user: { uniqueId: 'a', nickname: 'Ana' }, text: 'what is waiting for me tonight?' });
  await new Promise((r) => setTimeout(r, 320));
  const speak = first.sent.filter((m) => m.t === 'speak').map((m) => m.data);
  assert.equal(speak.length, 1);
  assert.match(speak[0].text, /cocoa/);
  first.game.stop();

  const second = makeGame(async () => null);
  second.game.ingest({ type: 'chat', user: { uniqueId: 'b', nickname: 'Bob' }, text: 'what is the meaning of the universe?' });
  await new Promise((r) => setTimeout(r, 320));
  const fallback = second.sent.filter((m) => m.t === 'speak').map((m) => m.data);
  assert.equal(fallback.length, 1, 'curated reply still answers');
  assert.ok(fallback[0].text.length > 20);
  second.game.stop();
});

test('with a model attached, a statement is answered by the model in English', async () => {
  const sent = [];
  const cfg2 = {
    ...baseConfig,
    replyCooldownMs: 0,
    readLetters: false,
    chatReplyCooldownMs: 0,
    perViewerChatCooldownMs: 0,
    commentGapMs: 40,
    commentBatchMs: 10,
    commentStaleMs: 30000,
    commentBufferMax: 20,
    idleMinMs: 1e9,
    idleMaxMs: 1e9,
    timings: { ...baseConfig.timings, tickMs: 15 },
  };
  const calls = [];
  const game = createGame({
    config: cfg2,
    tts: { synthesize: async () => null, status: () => ({}) },
    llm: {
      enabled: true,
      status: () => ({ enabled: true }),
      reply: async (args) => {
        calls.push(args);
        return 'Ho ho, Ana, debts are a serious matter. Who owes whom?';
      },
    },
    broadcast: (m) => sent.push(m),
  });
  game.ingest({ type: 'chat', user: { uniqueId: 'a', nickname: 'Ana' }, text: 'biza kurton duguje pare' });
  await new Promise((r) => setTimeout(r, 320));
  const said = sent.filter((m) => m.t === 'speak').map((m) => m.data);
  assert.equal(said.length, 1, 'a statement is not left unanswered when a model is attached');
  assert.match(said[0].text, /debts/);
  assert.equal(said[0].lang, 'en', 'the show speaks English only');
  assert.equal(calls[0].lang, 'en', 'the model is told the one language');
  game.stop();
});
