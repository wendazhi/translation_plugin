import { describe, it, expect, vi } from 'vitest';
import { streamLLMTranslation } from './index';

function createStream(chunks: string[]) {
  const encoder = new TextEncoder();
  let i = 0;
  return new ReadableStream({
    pull(controller) {
      if (i < chunks.length) {
        controller.enqueue(encoder.encode(chunks[i++]));
      } else {
        controller.close();
      }
    },
  });
}

describe('streamLLMTranslation', () => {
  it('aggregates streamed chunks', async () => {
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        body: createStream([
          'data: {"choices":[{"delta":{"content":"Hello"}}]}\n\n',
          'data: {"choices":[{"delta":{"content":" world"}}]}\n\n',
          'data: [DONE]\n\n',
        ]),
      } as unknown as Response)
    );

    const chunks: string[] = [];
    const result = await streamLLMTranslation(
      'hello',
      { baseURL: 'https://api.openai.com', apiKey: 'sk-test', model: 'gpt-4' },
      'Translate {{word}}',
      (c) => chunks.push(c)
    );

    expect(result?.translatedText).toBe('Hello world');
  });

  it('throws on non-ok response', async () => {
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: false,
        status: 401,
        text: () => Promise.resolve('Invalid key'),
      } as Response)
    );

    await expect(
      streamLLMTranslation(
        'hello',
        { baseURL: 'https://api.openai.com', apiKey: 'bad', model: 'gpt-4' },
        'Translate {{word}}',
        () => {}
      )
    ).rejects.toThrow('LLM API error 401');
  });
});
