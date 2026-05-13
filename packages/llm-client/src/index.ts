import type { WordEntry } from '@translation-plugin/shared-types';

export interface LLMProviderConfig {
  baseURL: string;
  apiKey: string;
  model: string;
}

export async function callLLM(
  messages: Array<{ role: string; content: string }>,
  config: LLMProviderConfig,
  debug?: boolean
): Promise<string> {
  const url = `${config.baseURL.replace(/\/$/, '')}/v1/chat/completions`;
  const body = {
    model: config.model,
    messages,
    stream: true,
  };
  if (debug) {
    console.log('[LLM Debug] Request URL:', url);
    console.log('[LLM Debug] Request Body:', JSON.stringify(body, null, 2));
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errorBody = await res.text();
    if (debug) {
      console.error('[LLM Debug] Response Error:', res.status, errorBody);
    }
    throw new Error(`LLM API error ${res.status}: ${errorBody}`);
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

  if (debug) {
    console.log('[LLM Debug] Parsed Content:', content);
  }
  return content;
}

export function extractJsonFromLLMResponse(text: string): { data: unknown | null; rawText: string } {
  const trimmed = text.trim();

  // Try to extract from markdown code blocks (case-insensitive language tag)
  const codeBlockMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (codeBlockMatch) {
    const inner = codeBlockMatch[1].trim();
    try {
      return { data: JSON.parse(inner), rawText: trimmed };
    } catch {
      // fall through
    }
  }

  // Try to extract between first { and last }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    const candidate = trimmed.slice(firstBrace, lastBrace + 1);
    try {
      return { data: JSON.parse(candidate), rawText: trimmed };
    } catch {
      // fall through
    }
  }

  // Try to extract between first [ and last ]
  const firstBracket = trimmed.indexOf('[');
  const lastBracket = trimmed.lastIndexOf(']');
  if (firstBracket !== -1 && lastBracket !== -1 && lastBracket > firstBracket) {
    const candidate = trimmed.slice(firstBracket, lastBracket + 1);
    try {
      return { data: JSON.parse(candidate), rawText: trimmed };
    } catch {
      // fall through
    }
  }

  return { data: null, rawText: trimmed };
}

export async function streamLLMTranslation(
  word: string,
  config: LLMProviderConfig,
  promptTemplate: string,
  onChunk: (chunk: string) => void,
  debug?: boolean
): Promise<WordEntry['llmAnalysis']> {
  const systemPrompt = promptTemplate.replace(/\{\{word\}\}/g, word);
  const content = await callLLM(
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: word },
    ],
    config,
    debug
  );
  return {
    provider: config.baseURL,
    model: config.model,
    translatedText: content,
    nuancedExplanation: content,
    exampleSentences: [],
    collocations: [],
    rawResponse: content,
  };
}
