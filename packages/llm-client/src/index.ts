import type { WordEntry } from '@translation-plugin/shared-types';

export interface LLMProviderConfig {
  baseURL: string;
  apiKey: string;
  model: string;
}

export async function streamLLMTranslation(
  word: string,
  config: LLMProviderConfig,
  promptTemplate: string,
  onChunk: (chunk: string) => void
): Promise<WordEntry['llmAnalysis']> {
  const systemPrompt = promptTemplate.replace(/\{\{word\}\}/g, word);
  const res = await fetch(`${config.baseURL.replace(/\/$/, '')}/v1/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: word },
      ],
      stream: true,
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`LLM API error ${res.status}: ${body}`);
  }

  if (!res.body) {
    throw new Error('LLM API returned empty body');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let raw = '';
  let done = false;

  while (!done) {
    const { value, done: d } = await reader.read();
    done = d;
    if (!value) continue;
    const chunk = decoder.decode(value, { stream: true });
    raw += chunk;
    onChunk(chunk);
  }

  const lines = raw.split('\n').filter((l) => l.trim().startsWith('data: '));
  let content = '';
  for (const line of lines) {
    const jsonStr = line.replace('data: ', '').trim();
    if (jsonStr === '[DONE]') break;
    try {
      const parsed = JSON.parse(jsonStr);
      const delta = parsed.choices?.[0]?.delta?.content;
      if (delta) content += delta;
    } catch {
      // ignore malformed lines
    }
  }

  return {
    provider: config.baseURL,
    model: config.model,
    translatedText: content,
    nuancedExplanation: content,
    exampleSentences: [],
    collocations: [],
    rawResponse: raw,
  };
}
