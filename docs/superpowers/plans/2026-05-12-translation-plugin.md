# Chrome Translation Plugin Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a Chrome extension translation plugin with dual-engine translation (dictionary + LLM), local IndexedDB storage with optional cloud sync, and multi-format export.

**Architecture:** A pnpm monorepo with three packages (`shared-types`, `dictionary-client`, `llm-client`) and two apps (`extension`, `server`). The Chrome Extension uses Manifest V3 with a Service Worker proxying all external API calls to bypass CORS. The backend is a lightweight Fastify + SQLite server handling only auth and sync. LLM calls go directly from the Service Worker, not through the backend.

**Tech Stack:** pnpm workspaces, TypeScript, Vite, web-ext, Chrome Extension Manifest V3, Fastify, Drizzle ORM, SQLite, vitest.

---

## File Structure Map

```
translation-plugin/
├── package.json
├── pnpm-workspace.yaml
├── tsconfig.base.json
├── packages/
│   ├── shared-types/
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── src/
│   │       └── index.ts
│   ├── dictionary-client/
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── index.ts
│   │       ├── free-dictionary.ts
│   │       └── words-api.ts
│   └── llm-client/
│       ├── package.json
│       ├── tsconfig.json
│       └── src/
│           └── index.ts
├── apps/
│   ├── extension/
│   │   ├── package.json
│   │   ├── manifest.json
│   │   ├── vite.config.ts
│   │   └── src/
│   │       ├── background/
│   │       │   ├── index.ts
│   │       │   ├── router.ts
│   │       │   └── proxy/
│   │       │       ├── dictionary.ts
│   │       │       └── llm.ts
│   │       ├── content/
│   │       │   ├── index.ts
│   │       │   ├── selection.ts
│   │       │   └── tooltip/
│   │       │       ├── index.ts
│   │       │       └── style.css
│   │       ├── popup/
│   │       │   ├── index.html
│   │       │   ├── index.ts
│   │       │   └── style.css
│   │       ├── options/
│   │       │   ├── index.html
│   │       │   ├── index.ts
│   │       │   └── style.css
│   │       ├── sidepanel/
│   │       │   ├── index.html
│   │       │   ├── index.ts
│   │       │   └── style.css
│   │       ├── storage/
│   │       │   └── db.ts
│   │       └── shared/
│   │           └── export.ts
│   └── server/
│       ├── package.json
│       ├── drizzle.config.ts
│       └── src/
│           ├── index.ts
│           ├── db/
│           │   ├── index.ts
│           │   ├── schema.ts
│           │   └── migrate.ts
│           ├── plugins/
│           │   └── auth.ts
│           ├── routes/
│           │   ├── auth.ts
│           │   └── sync.ts
│           ├── services/
│           │   ├── auth.ts
│           │   └── sync.ts
│           └── middleware/
│               └── jwt.ts
```

---

## Phase 1: Monorepo Setup & Shared Packages

### Task 1: Root Workspace Configuration

**Files:**
- Create: `package.json`
- Create: `pnpm-workspace.yaml`
- Create: `tsconfig.base.json`

- [ ] **Step 1: Write root `package.json`**

```json
{
  "name": "translation-plugin",
  "private": true,
  "version": "1.0.0",
  "scripts": {
    "dev:ext": "pnpm --filter extension dev",
    "dev:server": "pnpm --filter server dev",
    "build": "pnpm -r build",
    "test": "pnpm -r test",
    "lint": "pnpm -r lint"
  },
  "devDependencies": {
    "typescript": "^5.4.0",
    "vitest": "^1.6.0"
  }
}
```

- [ ] **Step 2: Write `pnpm-workspace.yaml`**

```yaml
packages:
  - 'apps/*'
  - 'packages/*'
```

- [ ] **Step 3: Write `tsconfig.base.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true,
    "resolveJsonModule": true
  }
}
```

- [ ] **Step 4: Install dependencies**

Run: `pnpm install`
Expected: lockfile created, node_modules populated.

- [ ] **Step 5: Commit**

```bash
git add package.json pnpm-workspace.yaml tsconfig.base.json pnpm-lock.yaml
git commit -m "chore: scaffold pnpm monorepo"
```

### Task 2: Shared Types Package

**Files:**
- Create: `packages/shared-types/package.json`
- Create: `packages/shared-types/tsconfig.json`
- Create: `packages/shared-types/src/index.ts`

- [ ] **Step 1: Write `packages/shared-types/package.json`**

```json
{
  "name": "@translation-plugin/shared-types",
  "version": "1.0.0",
  "private": true,
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "scripts": {
    "build": "tsc",
    "test": "vitest run"
  },
  "devDependencies": {
    "typescript": "^5.4.0",
    "vitest": "^1.6.0"
  }
}
```

- [ ] **Step 2: Write `packages/shared-types/tsconfig.json`**

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "./dist",
    "rootDir": "./src"
  },
  "include": ["src/**/*"]
}
```

- [ ] **Step 3: Write `packages/shared-types/src/index.ts`**

```typescript
export interface WordEntry {
  id: string;
  word: string;
  sourceLang: 'en' | 'auto';
  timestamp: number;
  dictionary?: {
    phonetic?: string;
    phonetics?: Array<{ text?: string; audio?: string }>;
    meanings: Array<{
      partOfSpeech: string;
      definitions: Array<{
        definition: string;
        example?: string;
        synonyms: string[];
        antonyms: string[];
      }>;
    }>;
  };
  etymology?: {
    root: string;
    rootMeaning: string;
    originLanguage: string;
    cognates: string[];
    etymologyText: string;
  };
  llmAnalysis?: {
    provider: string;
    model: string;
    translatedText: string;
    nuancedExplanation: string;
    exampleSentences: Array<{ en: string; zh: string }>;
    collocations: string[];
    memoryTip?: string;
    rawResponse?: string;
  };
  userNote?: string;
  tags: string[];
  proficiency: number;
  isFavorite: boolean;
  deviceId: string;
  localUpdatedAt: number;
  serverSyncedAt?: number;
  isDeleted: boolean;
}

export interface UserConfig {
  theme: 'light' | 'dark' | 'auto';
  defaultTargetLang: string;
  triggerMode: 'double-click' | 'selection' | 'hover';
  tooltipPosition: 'cursor' | 'fixed';
  dictionaryEnabled: boolean;
  llmEnabled: boolean;
  llmProviders: Array<{
    id: string;
    name: string;
    baseURL: string;
    apiKey: string;
    model: string;
    isDefault: boolean;
  }>;
  llmPromptTemplate: string;
  syncEnabled: boolean;
  authToken?: string;
  lastSyncAt?: number;
}

export type ContentMessage =
  | { type: 'QUERY_WORD'; word: string; context?: string }
  | { type: 'OPEN_SIDEPANEL'; wordId: string };

export interface QuickPreview {
  word: string;
  phonetic?: string;
  meanings: string[];
  wordId: string;
}

export type BackgroundMessage =
  | { type: 'QUICK_RESULT'; wordId: string; preview: QuickPreview }
  | { type: 'SIDE_PANEL_READY'; wordId: string; data: WordEntry };

export type UIMessage =
  | { type: 'GET_WORD'; id: string }
  | { type: 'SAVE_WORD'; entry: WordEntry }
  | { type: 'DELETE_WORD'; id: string }
  | { type: 'SEARCH_WORDS'; query: string; tags?: string[] }
  | { type: 'EXPORT'; format: 'json' | 'csv' | 'anki'; filter?: ExportFilter }
  | { type: 'SYNC_NOW' }
  | { type: 'GET_CONFIG' }
  | { type: 'SET_CONFIG'; config: Partial<UserConfig> }
  | { type: 'TEST_LLM_PROVIDER'; providerId: string };

export interface ExportFilter {
  from?: number;
  to?: number;
  tags?: string[];
  minProficiency?: number;
  maxProficiency?: number;
}
```

- [ ] **Step 4: Build and verify**

Run: `pnpm --filter @translation-plugin/shared-types build`
Expected: `packages/shared-types/dist/index.js` and `dist/index.d.ts` created.

- [ ] **Step 5: Commit**

```bash
git add packages/shared-types/
git commit -m "feat(shared-types): add WordEntry, UserConfig, and message types"
```

### Task 3: Dictionary Client Package

**Files:**
- Create: `packages/dictionary-client/package.json`
- Create: `packages/dictionary-client/tsconfig.json`
- Create: `packages/dictionary-client/src/free-dictionary.ts`
- Create: `packages/dictionary-client/src/words-api.ts`
- Create: `packages/dictionary-client/src/index.ts`
- Create: `packages/dictionary-client/src/index.test.ts`

- [ ] **Step 1: Write `packages/dictionary-client/package.json`**

```json
{
  "name": "@translation-plugin/dictionary-client",
  "version": "1.0.0",
  "private": true,
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "scripts": {
    "build": "tsc",
    "test": "vitest run"
  },
  "dependencies": {
    "@translation-plugin/shared-types": "workspace:*"
  },
  "devDependencies": {
    "typescript": "^5.4.0",
    "vitest": "^1.6.0"
  }
}
```

- [ ] **Step 2: Write `packages/dictionary-client/tsconfig.json`**

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "./dist",
    "rootDir": "./src"
  },
  "include": ["src/**/*"]
}
```

- [ ] **Step 3: Write `packages/dictionary-client/src/free-dictionary.ts`**

```typescript
import type { WordEntry } from '@translation-plugin/shared-types';

const BASE_URL = 'https://api.dictionaryapi.dev/api/v2/entries/en';

export async function fetchFreeDictionary(word: string): Promise<WordEntry['dictionary']> {
  const res = await fetch(`${BASE_URL}/${encodeURIComponent(word)}`);
  if (!res.ok) {
    if (res.status === 404) return undefined;
    throw new Error(`Free Dictionary API error: ${res.status}`);
  }
  const data = await res.json();
  if (!Array.isArray(data) || data.length === 0) return undefined;
  const entry = data[0];
  return {
    phonetic: entry.phonetic,
    phonetics: entry.phonetics?.map((p: any) => ({
      text: p.text,
      audio: p.audio,
    })),
    meanings: entry.meanings?.map((m: any) => ({
      partOfSpeech: m.partOfSpeech,
      definitions: m.definitions?.map((d: any) => ({
        definition: d.definition,
        example: d.example,
        synonyms: d.synonyms || [],
        antonyms: d.antonyms || [],
      })) || [],
    })) || [],
  };
}
```

- [ ] **Step 4: Write `packages/dictionary-client/src/words-api.ts`**

```typescript
import type { WordEntry } from '@translation-plugin/shared-types';

const BASE_URL = 'https://wordsapiv1.p.rapidapi.com/words';

export async function fetchWordsAPI(word: string, apiKey: string): Promise<WordEntry['etymology']> {
  const res = await fetch(`${BASE_URL}/${encodeURIComponent(word)}/etymology`, {
    headers: {
      'X-RapidAPI-Key': apiKey,
    },
  });
  if (!res.ok) {
    if (res.status === 404) return undefined;
    throw new Error(`WordsAPI error: ${res.status}`);
  }
  const data = await res.json();
  return {
    root: data.root || '',
    rootMeaning: data.rootMeaning || '',
    originLanguage: data.originLanguage || '',
    cognates: data.cognates || [],
    etymologyText: data.etymologyText || '',
  };
}
```

- [ ] **Step 5: Write `packages/dictionary-client/src/index.ts`**

```typescript
export { fetchFreeDictionary } from './free-dictionary';
export { fetchWordsAPI } from './words-api';
```

- [ ] **Step 6: Write `packages/dictionary-client/src/index.test.ts`**

```typescript
import { describe, it, expect, vi } from 'vitest';
import { fetchFreeDictionary, fetchWordsAPI } from './index';

describe('fetchFreeDictionary', () => {
  it('returns undefined on 404', async () => {
    global.fetch = vi.fn(() => Promise.resolve({ ok: false, status: 404 } as Response));
    const result = await fetchFreeDictionary('xyzxyz');
    expect(result).toBeUndefined();
  });

  it('parses valid response', async () => {
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve([
            {
              phonetic: '/test/',
              phonetics: [{ text: '/test/', audio: 'https://example.com/audio.mp3' }],
              meanings: [
                {
                  partOfSpeech: 'noun',
                  definitions: [{ definition: 'a test', example: 'this is a test', synonyms: [], antonyms: [] }],
                },
              ],
            },
          ]),
      } as Response)
    );
    const result = await fetchFreeDictionary('test');
    expect(result?.phonetic).toBe('/test/');
    expect(result?.meanings[0].partOfSpeech).toBe('noun');
  });
});

describe('fetchWordsAPI', () => {
  it('returns undefined on 404', async () => {
    global.fetch = vi.fn(() => Promise.resolve({ ok: false, status: 404 } as Response));
    const result = await fetchWordsAPI('xyzxyz', 'key');
    expect(result).toBeUndefined();
  });
});
```

- [ ] **Step 7: Run tests**

Run: `pnpm --filter @translation-plugin/dictionary-client test`
Expected: 3 tests pass.

- [ ] **Step 8: Commit**

```bash
git add packages/dictionary-client/
git commit -m "feat(dictionary-client): add Free Dictionary and WordsAPI clients"
```

### Task 4: LLM Client Package

**Files:**
- Create: `packages/llm-client/package.json`
- Create: `packages/llm-client/tsconfig.json`
- Create: `packages/llm-client/src/index.ts`
- Create: `packages/llm-client/src/index.test.ts`

- [ ] **Step 1: Write `packages/llm-client/package.json`**

```json
{
  "name": "@translation-plugin/llm-client",
  "version": "1.0.0",
  "private": true,
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "scripts": {
    "build": "tsc",
    "test": "vitest run"
  },
  "dependencies": {
    "@translation-plugin/shared-types": "workspace:*"
  },
  "devDependencies": {
    "typescript": "^5.4.0",
    "vitest": "^1.6.0"
  }
}
```

- [ ] **Step 2: Write `packages/llm-client/src/index.ts`**

```typescript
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
```

- [ ] **Step 3: Write `packages/llm-client/src/index.test.ts`**

```typescript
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
```

- [ ] **Step 4: Run tests**

Run: `pnpm --filter @translation-plugin/llm-client test`
Expected: 2 tests pass.

- [ ] **Step 5: Commit**

```bash
git add packages/llm-client/
git commit -m "feat(llm-client): add streaming OpenAI-compatible client"

---

## Phase 2: Extension Core

### Task 5: Extension Manifest & Vite Config

**Files:**
- Create: `apps/extension/package.json`
- Create: `apps/extension/manifest.json`
- Create: `apps/extension/vite.config.ts`
- Create: `apps/extension/src/background/index.ts` (stub)

- [ ] **Step 1: Write `apps/extension/package.json`**

```json
{
  "name": "@translation-plugin/extension",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite build --watch --mode development",
    "build": "vite build",
    "test": "vitest run",
    "lint": "tsc --noEmit"
  },
  "dependencies": {
    "@translation-plugin/shared-types": "workspace:*",
    "@translation-plugin/dictionary-client": "workspace:*",
    "@translation-plugin/llm-client": "workspace:*"
  },
  "devDependencies": {
    "typescript": "^5.4.0",
    "vite": "^5.2.0",
    "vitest": "^1.6.0",
    "@types/chrome": "^0.0.268"
  }
}
```

- [ ] **Step 2: Write `apps/extension/manifest.json`**

```json
{
  "manifest_version": 3,
  "name": "Translation Plugin",
  "version": "1.0.0",
  "permissions": [
    "storage",
    "activeTab",
    "sidePanel"
  ],
  "host_permissions": [
    "https://api.dictionaryapi.dev/*",
    "https://wordsapiv1.p.rapidapi.com/*",
    "https://*/"
  ],
  "background": {
    "service_worker": "src/background/index.ts",
    "type": "module"
  },
  "content_scripts": [
    {
      "matches": ["<all_urls>"],
      "js": ["src/content/index.ts"],
      "run_at": "document_end"
    }
  ],
  "action": {
    "default_popup": "src/popup/index.html"
  },
  "side_panel": {
    "default_path": "src/sidepanel/index.html"
  },
  "options_page": "src/options/index.html"
}
```

- [ ] **Step 3: Write `apps/extension/vite.config.ts`**

```typescript
import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
  build: {
    outDir: 'dist',
    rollupOptions: {
      input: {
        background: resolve(__dirname, 'src/background/index.ts'),
        content: resolve(__dirname, 'src/content/index.ts'),
        popup: resolve(__dirname, 'src/popup/index.html'),
        options: resolve(__dirname, 'src/options/index.html'),
        sidepanel: resolve(__dirname, 'src/sidepanel/index.html'),
      },
      output: {
        entryFileNames: '[name].js',
        chunkFileNames: '[name].js',
        assetFileNames: '[name].[ext]',
      },
    },
  },
});
```

- [ ] **Step 4: Write stub `apps/extension/src/background/index.ts`**

```typescript
console.log('Service Worker starting');
```

- [ ] **Step 5: Install dependencies**

Run: `pnpm install`
Expected: `apps/extension/node_modules` created.

- [ ] **Step 6: Commit**

```bash
git add apps/extension/
git commit -m "feat(extension): add manifest, vite config, and background stub"
```

### Task 6: IndexedDB Storage Layer

**Files:**
- Create: `apps/extension/src/storage/db.ts`
- Create: `apps/extension/src/storage/db.test.ts`

- [ ] **Step 1: Write `apps/extension/src/storage/db.ts`**

```typescript
import type { WordEntry, UserConfig } from '@translation-plugin/shared-types';

const DB_NAME = 'TranslationPluginDB';
const DB_VERSION = 1;

export function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
    req.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains('words')) {
        const wordsStore = db.createObjectStore('words', { keyPath: 'id' });
        wordsStore.createIndex('word', 'word', { unique: false });
        wordsStore.createIndex('timestamp', 'timestamp', { unique: false });
        wordsStore.createIndex('tags', 'tags', { unique: false, multiEntry: true });
        wordsStore.createIndex('isDeleted', 'isDeleted', { unique: false });
      }
      if (!db.objectStoreNames.contains('config')) {
        db.createObjectStore('config', { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains('syncQueue')) {
        db.createObjectStore('syncQueue', { keyPath: 'id', autoIncrement: true });
      }
    };
  });
}

export async function getWord(id: string): Promise<WordEntry | undefined> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('words', 'readonly');
    const store = tx.objectStore('words');
    const req = store.get(id);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveWord(entry: WordEntry): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('words', 'readwrite');
    const store = tx.objectStore('words');
    const req = store.put(entry);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function searchWords(query: string, tags?: string[]): Promise<WordEntry[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('words', 'readonly');
    const store = tx.objectStore('words');
    const req = store.openCursor();
    const results: WordEntry[] = [];
    req.onsuccess = (event) => {
      const cursor = (event.target as IDBRequest).result;
      if (!cursor) {
        resolve(results);
        return;
      }
      const entry: WordEntry = cursor.value;
      if (!entry.isDeleted && entry.word.toLowerCase().includes(query.toLowerCase())) {
        if (!tags || tags.length === 0 || tags.some((t) => entry.tags.includes(t))) {
          results.push(entry);
        }
      }
      cursor.continue();
    };
    req.onerror = () => reject(req.error);
  });
}

export async function getConfig(): Promise<UserConfig | undefined> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('config', 'readonly');
    const store = tx.objectStore('config');
    const req = store.get('userConfig');
    req.onsuccess = () => resolve(req.result?.value);
    req.onerror = () => reject(req.error);
  });
}

export async function setConfig(config: UserConfig): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('config', 'readwrite');
    const store = tx.objectStore('config');
    const req = store.put({ key: 'userConfig', value: config });
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function enqueueSync(entryId: string, operation: 'save' | 'delete'): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('syncQueue', 'readwrite');
    const store = tx.objectStore('syncQueue');
    const req = store.add({ entryId, operation, timestamp: Date.now() });
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}
```

- [ ] **Step 2: Write `apps/extension/src/storage/db.test.ts`**

```typescript
import { describe, it, expect, beforeEach } from 'vitest';
import { openDB, saveWord, getWord, searchWords, setConfig, getConfig } from './db';
import type { WordEntry } from '@translation-plugin/shared-types';

describe('IndexedDB storage', () => {
  beforeEach(async () => {
    const db = await openDB();
    db.close();
    indexedDB.deleteDatabase('TranslationPluginDB');
  });

  it('saves and retrieves a word', async () => {
    const entry: WordEntry = {
      id: 'test-1',
      word: 'test',
      sourceLang: 'en',
      timestamp: Date.now(),
      tags: [],
      proficiency: 0,
      isFavorite: false,
      deviceId: 'dev',
      localUpdatedAt: Date.now(),
      isDeleted: false,
    };
    await saveWord(entry);
    const found = await getWord('test-1');
    expect(found?.word).toBe('test');
  });

  it('searches words by query', async () => {
    const entry: WordEntry = {
      id: 'hello-1',
      word: 'hello',
      sourceLang: 'en',
      timestamp: Date.now(),
      tags: ['greeting'],
      proficiency: 1,
      isFavorite: false,
      deviceId: 'dev',
      localUpdatedAt: Date.now(),
      isDeleted: false,
    };
    await saveWord(entry);
    const results = await searchWords('hell');
    expect(results.length).toBe(1);
    expect(results[0].word).toBe('hello');
  });

  it('saves and retrieves config', async () => {
    const config = {
      theme: 'dark' as const,
      defaultTargetLang: 'zh',
      triggerMode: 'selection' as const,
      tooltipPosition: 'cursor' as const,
      dictionaryEnabled: true,
      llmEnabled: false,
      llmProviders: [],
      llmPromptTemplate: 'Translate {{word}}',
      syncEnabled: false,
    };
    await setConfig(config);
    const found = await getConfig();
    expect(found?.theme).toBe('dark');
  });
});
```

- [ ] **Step 3: Run tests**

Run: `pnpm --filter @translation-plugin/extension test`
Expected: 3 tests pass.

- [ ] **Step 4: Commit**

```bash
git add apps/extension/src/storage/
git commit -m "feat(extension): add IndexedDB storage layer"
```

### Task 7: Service Worker Message Router

**Files:**
- Create: `apps/extension/src/background/router.ts`
- Modify: `apps/extension/src/background/index.ts`
- Create: `apps/extension/src/background/router.test.ts`

- [ ] **Step 1: Write `apps/extension/src/background/router.ts`**

```typescript
import type { ContentMessage, UIMessage, BackgroundMessage, WordEntry } from '@translation-plugin/shared-types';
import { getWord, saveWord, searchWords, getConfig, setConfig } from '../storage/db';

export async function handleContentMessage(msg: ContentMessage): Promise<BackgroundMessage | undefined> {
  if (msg.type === 'QUERY_WORD') {
    const results = await searchWords(msg.word);
    const existing = results.find((r) => r.word.toLowerCase() === msg.word.toLowerCase());
    if (existing) {
      return {
        type: 'QUICK_RESULT',
        wordId: existing.id,
        preview: {
          word: existing.word,
          phonetic: existing.dictionary?.phonetic,
          meanings: existing.dictionary?.meanings.slice(0, 2).map((m) => m.definitions[0]?.definition).filter(Boolean) || [],
          wordId: existing.id,
        },
      };
    }
    return undefined;
  }
  if (msg.type === 'OPEN_SIDEPANEL') {
    const word = await getWord(msg.wordId);
    if (!word) return undefined;
    return { type: 'SIDE_PANEL_READY', wordId: word.id, data: word };
  }
  return undefined;
}

export async function handleUIMessage(msg: UIMessage): Promise<unknown> {
  switch (msg.type) {
    case 'GET_WORD':
      return getWord(msg.id);
    case 'SAVE_WORD': {
      const entry: WordEntry = {
        ...msg.entry,
        localUpdatedAt: Date.now(),
      };
      await saveWord(entry);
      return { success: true };
    }
    case 'DELETE_WORD': {
      const existing = await getWord(msg.id);
      if (existing) {
        existing.isDeleted = true;
        existing.localUpdatedAt = Date.now();
        await saveWord(existing);
      }
      return { success: true };
    }
    case 'SEARCH_WORDS':
      return searchWords(msg.query, msg.tags);
    case 'GET_CONFIG':
      return getConfig();
    case 'SET_CONFIG': {
      const current = (await getConfig()) || {};
      const next = { ...current, ...msg.config } as any;
      await setConfig(next);
      return { success: true };
    }
    default:
      return undefined;
  }
}
```

- [ ] **Step 2: Modify `apps/extension/src/background/index.ts`**

```typescript
import { handleContentMessage, handleUIMessage } from './router';

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  Promise.resolve()
    .then(async () => {
      if (message.type === 'QUERY_WORD' || message.type === 'OPEN_SIDEPANEL') {
        return handleContentMessage(message);
      }
      return handleUIMessage(message);
    })
    .then((result) => sendResponse(result))
    .catch((err) => sendResponse({ error: err.message }));
  return true;
});
```

- [ ] **Step 3: Write `apps/extension/src/background/router.test.ts`**

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { handleContentMessage, handleUIMessage } from './router';
import { openDB } from '../storage/db';

describe('handleContentMessage', () => {
  beforeEach(async () => {
    const db = await openDB();
    db.close();
    indexedDB.deleteDatabase('TranslationPluginDB');
  });

  it('returns undefined for unknown word', async () => {
    const result = await handleContentMessage({ type: 'QUERY_WORD', word: 'unknownword123' });
    expect(result).toBeUndefined();
  });
});

describe('handleUIMessage', () => {
  it('returns undefined config initially', async () => {
    const result = await handleUIMessage({ type: 'GET_CONFIG' });
    expect(result).toBeUndefined();
  });
});
```

- [ ] **Step 4: Run tests**

Run: `pnpm --filter @translation-plugin/extension test`
Expected: 2 tests pass.

- [ ] **Step 5: Commit**

```bash
git add apps/extension/src/background/
git commit -m "feat(extension): add service worker message router"
```

```

---

## Phase 3: Extension UI

### Task 8: Content Script & Selection Handler

**Files:**
- Create: `apps/extension/src/content/selection.ts`
- Create: `apps/extension/src/content/index.ts`

- [ ] **Step 1: Write `apps/extension/src/content/selection.ts`**

```typescript
export function getSelectedText(): string {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return '';
  return selection.toString().trim();
}

export function getSelectionCoords(): { x: number; y: number } | null {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  const rect = range.getBoundingClientRect();
  return { x: rect.left + rect.width / 2 + window.scrollX, y: rect.top + window.scrollY };
}
```

- [ ] **Step 2: Write `apps/extension/src/content/index.ts`**

```typescript
import { getSelectedText, getSelectionCoords } from './selection';
import { createTooltip, removeTooltip, updateTooltipPosition } from './tooltip';

let lastWord = '';
let lastWordId = '';

document.addEventListener('mouseup', async () => {
  const text = getSelectedText();
  if (!text || text.split(/\s+/).length > 5) {
    removeTooltip();
    return;
  }
  const word = text.toLowerCase().replace(/[^a-z]/g, '');
  if (!word) {
    removeTooltip();
    return;
  }
  lastWord = word;
  const coords = getSelectionCoords();
  if (!coords) return;

  chrome.runtime.sendMessage({ type: 'QUERY_WORD', word }, (response) => {
    if (chrome.runtime.lastError) {
      console.error(chrome.runtime.lastError);
      return;
    }
    if (response?.type === 'QUICK_RESULT') {
      lastWordId = response.wordId;
      createTooltip(coords.x, coords.y, response.preview, () => {
        chrome.runtime.sendMessage({ type: 'OPEN_SIDEPANEL', wordId: lastWordId });
        chrome.sidePanel?.open({ windowId: chrome.windows.WINDOW_ID_CURRENT });
      });
    } else {
      createTooltip(coords.x, coords.y, { word: lastWord, meanings: ['(new word)'], wordId: '' }, () => {
        chrome.sidePanel?.open({ windowId: chrome.windows.WINDOW_ID_CURRENT });
      });
    }
  });
});

document.addEventListener('scroll', () => {
  removeTooltip();
});
```

- [ ] **Step 3: Commit**

```bash
git add apps/extension/src/content/
git commit -m "feat(extension): add content script and selection handler"
```

### Task 9: Tooltip Component

**Files:**
- Create: `apps/extension/src/content/tooltip/index.ts`
- Create: `apps/extension/src/content/tooltip/style.css`

- [ ] **Step 1: Write `apps/extension/src/content/tooltip/index.ts`**

```typescript
import type { QuickPreview } from '@translation-plugin/shared-types';
import css from './style.css?inline';

let tooltipEl: HTMLDivElement | null = null;
let shadowRoot: ShadowRoot | null = null;

export function createTooltip(x: number, y: number, preview: QuickPreview, onExpand: () => void): void {
  removeTooltip();

  const host = document.createElement('div');
  host.id = 'translation-plugin-tooltip-host';
  host.style.position = 'absolute';
  host.style.left = `${x}px`;
  host.style.top = `${y - 10}px`;
  host.style.zIndex = '2147483647';
  document.body.appendChild(host);

  shadowRoot = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = css;
  shadowRoot.appendChild(style);

  tooltipEl = document.createElement('div');
  tooltipEl.className = 'tp-tooltip';
  tooltipEl.innerHTML = `
    <div class="tp-header">
      <span class="tp-word">${escapeHtml(preview.word)}</span>
      <span class="tp-phonetic">${escapeHtml(preview.phonetic || '')}</span>
    </div>
    <ul class="tp-meanings">
      ${preview.meanings.map((m) => `<li>${escapeHtml(m)}</li>`).join('')}
    </ul>
    <button class="tp-expand">展开</button>
  `;
  shadowRoot.appendChild(tooltipEl);

  const btn = tooltipEl.querySelector('.tp-expand');
  if (btn) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      onExpand();
    });
  }
}

export function removeTooltip(): void {
  const host = document.getElementById('translation-plugin-tooltip-host');
  if (host) {
    host.remove();
  }
  tooltipEl = null;
  shadowRoot = null;
}

export function updateTooltipPosition(x: number, y: number): void {
  if (!tooltipEl) return;
  tooltipEl.style.left = `${x}px`;
  tooltipEl.style.top = `${y}px`;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
```

- [ ] **Step 2: Write `apps/extension/src/content/tooltip/style.css`**

```css
.tp-tooltip {
  background: #fff;
  border: 1px solid #ddd;
  border-radius: 8px;
  box-shadow: 0 4px 12px rgba(0,0,0,0.15);
  padding: 12px;
  min-width: 200px;
  max-width: 300px;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  font-size: 14px;
  color: #333;
  transform: translate(-50%, -100%);
  margin-top: -8px;
}

.tp-header {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-bottom: 8px;
}

.tp-word {
  font-weight: 600;
  font-size: 16px;
}

.tp-phonetic {
  color: #666;
  font-size: 13px;
}

.tp-meanings {
  margin: 0 0 10px 0;
  padding-left: 18px;
}

.tp-meanings li {
  margin-bottom: 4px;
  line-height: 1.4;
}

.tp-expand {
  background: #1976d2;
  color: #fff;
  border: none;
  border-radius: 4px;
  padding: 6px 12px;
  cursor: pointer;
  font-size: 13px;
}

.tp-expand:hover {
  background: #1565c0;
}
```

- [ ] **Step 3: Commit**

```bash
git add apps/extension/src/content/tooltip/
git commit -m "feat(extension): add tooltip component with Shadow DOM"
```

### Task 10: Popup Page

**Files:**
- Create: `apps/extension/src/popup/index.html`
- Create: `apps/extension/src/popup/index.ts`
- Create: `apps/extension/src/popup/style.css`

- [ ] **Step 1: Write `apps/extension/src/popup/index.html`**

```html
<!DOCTYPE html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Translation Plugin</title>
    <link rel="stylesheet" href="./style.css" />
  </head>
  <body>
    <div id="app">
      <input id="search" type="text" placeholder="输入单词查询..." />
      <ul id="history"></ul>
      <a href="../options/index.html" target="_blank">设置</a>
    </div>
    <script type="module" src="./index.ts"></script>
  </body>
</html>
```

- [ ] **Step 2: Write `apps/extension/src/popup/index.ts`**

```typescript
const searchInput = document.getElementById('search') as HTMLInputElement;
const historyList = document.getElementById('history') as HTMLUListElement;

searchInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && searchInput.value.trim()) {
    chrome.runtime.sendMessage({ type: 'QUERY_WORD', word: searchInput.value.trim() });
    window.close();
  }
});

async function loadHistory() {
  const res = await chrome.runtime.sendMessage({ type: 'SEARCH_WORDS', query: '' });
  if (!res || !Array.isArray(res)) return;
  const recent = res.slice(0, 5);
  historyList.innerHTML = recent.map((w: any) => `<li data-id="${w.id}">${w.word}</li>`).join('');
  historyList.querySelectorAll('li').forEach((li) => {
    li.addEventListener('click', () => {
      chrome.runtime.sendMessage({ type: 'OPEN_SIDEPANEL', wordId: li.dataset.id });
      chrome.sidePanel.open({ windowId: chrome.windows.WINDOW_ID_CURRENT });
    });
  });
}

loadHistory();
```

- [ ] **Step 3: Write `apps/extension/src/popup/style.css`**

```css
body {
  width: 280px;
  margin: 0;
  padding: 12px;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  font-size: 14px;
}

#search {
  width: 100%;
  padding: 8px;
  border: 1px solid #ccc;
  border-radius: 4px;
  box-sizing: border-box;
  margin-bottom: 10px;
}

#history {
  list-style: none;
  padding: 0;
  margin: 0 0 10px 0;
}

#history li {
  padding: 6px 8px;
  cursor: pointer;
  border-radius: 4px;
}

#history li:hover {
  background: #f0f0f0;
}

a {
  color: #1976d2;
  text-decoration: none;
  font-size: 13px;
}
```

- [ ] **Step 4: Commit**

```bash
git add apps/extension/src/popup/
git commit -m "feat(extension): add popup with search and history"
```

### Task 11: Options Page

**Files:**
- Create: `apps/extension/src/options/index.html`
- Create: `apps/extension/src/options/index.ts`
- Create: `apps/extension/src/options/style.css`

- [ ] **Step 1: Write `apps/extension/src/options/index.html`**

```html
<!DOCTYPE html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>设置 - Translation Plugin</title>
    <link rel="stylesheet" href="./style.css" />
  </head>
  <body>
    <div id="app">
      <h1>设置</h1>
      <section>
        <h2>触发方式</h2>
        <label>
          <input type="radio" name="trigger" value="selection" /> 划词
        </label>
        <label>
          <input type="radio" name="trigger" value="double-click" /> 双击
        </label>
      </section>
      <section>
        <h2>LLM Providers</h2>
        <div id="providers"></div>
        <button id="add-provider">添加 Provider</button>
      </section>
      <section>
        <button id="export-json">导出 JSON</button>
        <button id="export-csv">导出 CSV</button>
        <button id="export-anki">导出 Anki</button>
      </section>
    </div>
    <script type="module" src="./index.ts"></script>
  </body>
</html>
```

- [ ] **Step 2: Write `apps/extension/src/options/index.ts`**

```typescript
import type { UserConfig } from '@translation-plugin/shared-types';

let config: UserConfig | undefined;

async function load() {
  config = await chrome.runtime.sendMessage({ type: 'GET_CONFIG' });
  if (!config) return;
  const trigger = document.querySelector(`input[name="trigger"][value="${config.triggerMode}"]`) as HTMLInputElement;
  if (trigger) trigger.checked = true;
  renderProviders();
}

function renderProviders() {
  const container = document.getElementById('providers')!;
  container.innerHTML = (config?.llmProviders || []).map((p, i) => `
    <div class="provider-card" data-index="${i}">
      <input class="p-name" value="${p.name}" placeholder="名称" />
      <input class="p-url" value="${p.baseURL}" placeholder="Base URL" />
      <input class="p-key" value="${p.apiKey}" placeholder="API Key" type="password" />
      <input class="p-model" value="${p.model}" placeholder="Model" />
      <button class="p-test">测试</button>
      <button class="p-remove">删除</button>
    </div>
  `).join('');
}

document.getElementById('add-provider')?.addEventListener('click', () => {
  config = config || {
    theme: 'auto',
    defaultTargetLang: 'zh',
    triggerMode: 'selection',
    tooltipPosition: 'cursor',
    dictionaryEnabled: true,
    llmEnabled: true,
    llmProviders: [],
    llmPromptTemplate: '请翻译单词 "{{word}}"，给出中文释义、词根、例句和搭配。',
    syncEnabled: false,
  };
  config.llmProviders.push({
    id: crypto.randomUUID(),
    name: '',
    baseURL: '',
    apiKey: '',
    model: '',
    isDefault: config.llmProviders.length === 0,
  });
  renderProviders();
});

document.querySelectorAll('input[name="trigger"]').forEach((el) => {
  el.addEventListener('change', async () => {
    const val = (el as HTMLInputElement).value;
    await chrome.runtime.sendMessage({ type: 'SET_CONFIG', config: { triggerMode: val } });
  });
});

document.getElementById('export-json')?.addEventListener('click', async () => {
  const blob = await chrome.runtime.sendMessage({ type: 'EXPORT', format: 'json' });
  download(blob, 'words.json');
});

document.getElementById('export-csv')?.addEventListener('click', async () => {
  const blob = await chrome.runtime.sendMessage({ type: 'EXPORT', format: 'csv' });
  download(blob, 'words.csv');
});

function download(data: { content: string; mime: string }, filename: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data.content], { type: data.mime }));
  a.download = filename;
  a.click();
}

load();
```

- [ ] **Step 3: Write `apps/extension/src/options/style.css`**

```css
body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  max-width: 720px;
  margin: 40px auto;
  padding: 0 20px;
  font-size: 14px;
  color: #333;
}

h1 { font-size: 24px; margin-bottom: 24px; }
h2 { font-size: 18px; margin-top: 24px; margin-bottom: 12px; }

section {
  background: #fafafa;
  border: 1px solid #e0e0e0;
  border-radius: 8px;
  padding: 16px;
  margin-bottom: 16px;
}

label {
  display: block;
  margin-bottom: 8px;
}

.provider-card {
  background: #fff;
  border: 1px solid #ddd;
  border-radius: 6px;
  padding: 12px;
  margin-bottom: 10px;
}

.provider-card input {
  display: block;
  width: 100%;
  margin-bottom: 8px;
  padding: 6px;
  box-sizing: border-box;
}

button {
  background: #1976d2;
  color: #fff;
  border: none;
  border-radius: 4px;
  padding: 8px 14px;
  cursor: pointer;
  margin-right: 8px;
}

button:hover {
  background: #1565c0;
}
```

- [ ] **Step 4: Commit**

```bash
git add apps/extension/src/options/
git commit -m "feat(extension): add options page with provider config and export"
```

### Task 12: Side Panel

**Files:**
- Create: `apps/extension/src/sidepanel/index.html`
- Create: `apps/extension/src/sidepanel/index.ts`
- Create: `apps/extension/src/sidepanel/style.css`

- [ ] **Step 1: Write `apps/extension/src/sidepanel/index.html`**

```html
<!DOCTYPE html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Translation Plugin - Side Panel</title>
    <link rel="stylesheet" href="./style.css" />
  </head>
  <body>
    <div id="app">
      <div id="tabs">
        <button data-tab="dictionary" class="active">释义</button>
        <button data-tab="etymology">词源</button>
        <button data-tab="llm">LLM</button>
        <button data-tab="note">笔记</button>
      </div>
      <div id="content"></div>
      <div id="actions">
        <button id="save">保存</button>
        <button id="favorite">收藏</button>
      </div>
    </div>
    <script type="module" src="./index.ts"></script>
  </body>
</html>
```

- [ ] **Step 2: Write `apps/extension/src/sidepanel/index.ts`**

```typescript
import type { WordEntry } from '@translation-plugin/shared-types';

let currentEntry: WordEntry | null = null;

const contentDiv = document.getElementById('content')!;
const tabs = document.querySelectorAll('#tabs button');
let activeTab = 'dictionary';

tabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    activeTab = tab.dataset.tab!;
    tabs.forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    render();
  });
});

function render() {
  if (!currentEntry) {
    contentDiv.innerHTML = '<p>请选择一个单词</p>';
    return;
  }
  switch (activeTab) {
    case 'dictionary':
      renderDictionary(currentEntry);
      break;
    case 'etymology':
      renderEtymology(currentEntry);
      break;
    case 'llm':
      renderLLM(currentEntry);
      break;
    case 'note':
      renderNote(currentEntry);
      break;
  }
}

function renderDictionary(entry: WordEntry) {
  const dict = entry.dictionary;
  if (!dict) {
    contentDiv.innerHTML = '<p>暂无词典数据</p>';
    return;
  }
  contentDiv.innerHTML = `
    <div class="dict-header">
      <h2>${entry.word}</h2>
      <span class="phonetic">${dict.phonetic || ''}</span>
    </div>
    ${dict.meanings.map((m) => `
      <div class="meaning">
        <span class="pos">${m.partOfSpeech}</span>
        <ul>
          ${m.definitions.slice(0, 3).map((d) => `
            <li>
              <div>${d.definition}</div>
              ${d.example ? `<div class="example">${d.example}</div>` : ''}
            </li>
          `).join('')}
        </ul>
      </div>
    `).join('')}
  `;
}

function renderEtymology(entry: WordEntry) {
  const et = entry.etymology;
  if (!et) {
    contentDiv.innerHTML = '<p>暂无词源数据</p>';
    return;
  }
  contentDiv.innerHTML = `
    <div class="etymology">
      <p><strong>词根:</strong> ${et.root} (${et.rootMeaning})</p>
      <p><strong>起源语言:</strong> ${et.originLanguage}</p>
      <p><strong>同源词:</strong> ${et.cognates.join(', ')}</p>
      <p>${et.etymologyText}</p>
    </div>
  `;
}

function renderLLM(entry: WordEntry) {
  const llm = entry.llmAnalysis;
  if (!llm) {
    contentDiv.innerHTML = '<p>暂无 LLM 解析</p>';
    return;
  }
  contentDiv.innerHTML = `
    <div class="llm">
      <p><strong>翻译:</strong> ${llm.translatedText}</p>
      <p><strong>深度解析:</strong> ${llm.nuancedExplanation}</p>
      <p><strong>搭配:</strong> ${llm.collocations.join(', ')}</p>
      ${llm.memoryTip ? `<p><strong>记忆技巧:</strong> ${llm.memoryTip}</p>` : ''}
    </div>
  `;
}

function renderNote(entry: WordEntry) {
  contentDiv.innerHTML = `
    <textarea id="note-input" rows="6" placeholder="添加笔记...">${entry.userNote || ''}</textarea>
  `;
}

document.getElementById('save')?.addEventListener('click', async () => {
  if (!currentEntry) return;
  const note = (document.getElementById('note-input') as HTMLTextAreaElement)?.value;
  if (note !== undefined) currentEntry.userNote = note;
  currentEntry.localUpdatedAt = Date.now();
  await chrome.runtime.sendMessage({ type: 'SAVE_WORD', entry: currentEntry });
});

document.getElementById('favorite')?.addEventListener('click', async () => {
  if (!currentEntry) return;
  currentEntry.isFavorite = !currentEntry.isFavorite;
  currentEntry.localUpdatedAt = Date.now();
  await chrome.runtime.sendMessage({ type: 'SAVE_WORD', entry: currentEntry });
});

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'SIDE_PANEL_READY') {
    currentEntry = msg.data;
    render();
  }
});
```

- [ ] **Step 3: Write `apps/extension/src/sidepanel/style.css`**

```css
body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  margin: 0;
  padding: 16px;
  font-size: 14px;
  color: #333;
}

#tabs {
  display: flex;
  gap: 4px;
  margin-bottom: 12px;
  border-bottom: 1px solid #ddd;
  padding-bottom: 8px;
}

#tabs button {
  background: transparent;
  color: #555;
  border: none;
  padding: 6px 12px;
  cursor: pointer;
  border-radius: 4px;
}

#tabs button.active {
  background: #e3f2fd;
  color: #1976d2;
}

#content {
  min-height: 200px;
}

.dict-header {
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin-bottom: 12px;
}

.dict-header h2 {
  margin: 0;
}

.phonetic {
  color: #666;
}

.pos {
  font-weight: 600;
  color: #1976d2;
}

.meaning ul {
  margin: 6px 0 12px 0;
  padding-left: 18px;
}

.example {
  color: #666;
  font-style: italic;
  margin-top: 2px;
}

#actions {
  margin-top: 16px;
  display: flex;
  gap: 8px;
}

#actions button {
  background: #1976d2;
  color: #fff;
  border: none;
  border-radius: 4px;
  padding: 8px 16px;
  cursor: pointer;
}

textarea {
  width: 100%;
  padding: 8px;
  box-sizing: border-box;
  border: 1px solid #ccc;
  border-radius: 4px;
  font-family: inherit;
  font-size: 14px;
}
```

- [ ] **Step 4: Commit**

```bash
git add apps/extension/src/sidepanel/
git commit -m "feat(extension): add side panel with dictionary, etymology, llm, and note tabs"
```

### Task 13: Export Functionality (JSON / CSV)

**Files:**
- Create: `apps/extension/src/shared/export.ts`
- Create: `apps/extension/src/shared/export.test.ts`

- [ ] **Step 1: Write `apps/extension/src/shared/export.ts`**

```typescript
import type { WordEntry, ExportFilter } from '@translation-plugin/shared-types';

export function exportToJSON(entries: WordEntry[]): { content: string; mime: string } {
  const data = entries.filter((e) => !e.isDeleted);
  return {
    content: JSON.stringify(data, null, 2),
    mime: 'application/json',
  };
}

export function exportToCSV(entries: WordEntry[]): { content: string; mime: string } {
  const data = entries.filter((e) => !e.isDeleted);
  const headers = ['word', 'phonetic', 'meanings', 'root', 'originLanguage', 'translatedText', 'tags', 'proficiency', 'isFavorite', 'userNote'];
  const rows = data.map((e) => [
    e.word,
    e.dictionary?.phonetic || '',
    e.dictionary?.meanings.map((m) => `${m.partOfSpeech}: ${m.definitions[0]?.definition}`).join('; ') || '',
    e.etymology?.root || '',
    e.etymology?.originLanguage || '',
    e.llmAnalysis?.translatedText || '',
    e.tags.join(', '),
    String(e.proficiency),
    String(e.isFavorite),
    e.userNote || '',
  ]);
  const csv = [headers.join(','), ...rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))].join('\n');
  return {
    content: '﻿' + csv,
    mime: 'text/csv; charset=utf-8',
  };
}

export function filterEntries(entries: WordEntry[], filter?: ExportFilter): WordEntry[] {
  if (!filter) return entries;
  return entries.filter((e) => {
    if (filter.from && e.timestamp < filter.from) return false;
    if (filter.to && e.timestamp > filter.to) return false;
    if (filter.tags && filter.tags.length > 0 && !filter.tags.some((t) => e.tags.includes(t))) return false;
    if (filter.minProficiency !== undefined && e.proficiency < filter.minProficiency) return false;
    if (filter.maxProficiency !== undefined && e.proficiency > filter.maxProficiency) return false;
    return true;
  });
}
```

- [ ] **Step 2: Write `apps/extension/src/shared/export.test.ts`**

```typescript
import { describe, it, expect } from 'vitest';
import { exportToJSON, exportToCSV, filterEntries } from './export';
import type { WordEntry } from '@translation-plugin/shared-types';

const mockEntry: WordEntry = {
  id: '1',
  word: 'hello',
  sourceLang: 'en',
  timestamp: 1000,
  dictionary: {
    phonetic: '/həˈloʊ/',
    meanings: [
      {
        partOfSpeech: 'exclamation',
        definitions: [{ definition: 'used as a greeting', example: 'Hello there!', synonyms: [], antonyms: [] }],
      },
    ],
  },
  tags: ['greeting'],
  proficiency: 2,
  isFavorite: false,
  deviceId: 'dev',
  localUpdatedAt: 1000,
  isDeleted: false,
};

describe('exportToJSON', () => {
  it('returns JSON string', () => {
    const result = exportToJSON([mockEntry]);
    expect(result.mime).toBe('application/json');
    const parsed = JSON.parse(result.content);
    expect(parsed[0].word).toBe('hello');
  });
});

describe('exportToCSV', () => {
  it('returns CSV with BOM header', () => {
    const result = exportToCSV([mockEntry]);
    expect(result.mime).toBe('text/csv; charset=utf-8');
    expect(result.content.startsWith('﻿')).toBe(true);
    expect(result.content).toContain('hello');
  });
});

describe('filterEntries', () => {
  it('filters by tag', () => {
    const result = filterEntries([mockEntry], { tags: ['greeting'] });
    expect(result.length).toBe(1);
  });

  it('excludes deleted entries implicitly', () => {
    const deleted = { ...mockEntry, isDeleted: true };
    const result = exportToJSON([deleted]);
    expect(result.content).toBe('[]');
  });
});
```

- [ ] **Step 3: Run tests**

Run: `pnpm --filter @translation-plugin/extension test`
Expected: 6 tests pass.

- [ ] **Step 4: Commit**

```bash
git add apps/extension/src/shared/
git commit -m "feat(extension): add JSON and CSV export with filters"
```

---

## Phase 4: Backend

### Task 14: Fastify Server Scaffold

**Files:**
- Create: `apps/server/package.json`
- Create: `apps/server/src/index.ts`
- Create: `apps/server/tsconfig.json`

- [ ] **Step 1: Write `apps/server/package.json`**

```json
{
  "name": "@translation-plugin/server",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "tsx watch src/index.ts",
    "build": "tsc",
    "start": "node dist/index.js",
    "test": "vitest run",
    "migrate": "tsx src/db/migrate.ts"
  },
  "dependencies": {
    "fastify": "^4.26.0",
    "@fastify/cors": "^9.0.0",
    "@fastify/jwt": "^8.0.0",
    "drizzle-orm": "^0.30.0",
    "better-sqlite3": "^9.4.0",
    "bcryptjs": "^2.4.3"
  },
  "devDependencies": {
    "typescript": "^5.4.0",
    "tsx": "^4.7.0",
    "vitest": "^1.6.0",
    "@types/bcryptjs": "^2.4.6",
    "@types/node": "^20.11.0",
    "drizzle-kit": "^0.20.0"
  }
}
```

- [ ] **Step 2: Write `apps/server/tsconfig.json`**

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "./dist",
    "rootDir": "./src"
  },
  "include": ["src/**/*"]
}
```

- [ ] **Step 3: Write `apps/server/src/index.ts`**

```typescript
import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import { authRoutes } from './routes/auth';
import { syncRoutes } from './routes/sync';

const app = Fastify({ logger: true });

await app.register(cors, { origin: '*' });
await app.register(jwt, { secret: process.env.JWT_SECRET || 'dev-secret-change-me' });

await app.register(authRoutes, { prefix: '/auth' });
await app.register(syncRoutes, { prefix: '/sync' });

const start = async () => {
  try {
    await app.listen({ port: Number(process.env.PORT) || 3000, host: '0.0.0.0' });
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
};

start();
```

- [ ] **Step 4: Install dependencies**

Run: `pnpm install`
Expected: server dependencies resolved.

- [ ] **Step 5: Commit**

```bash
git add apps/server/
git commit -m "feat(server): scaffold Fastify server with CORS and JWT"
```

### Task 15: Drizzle ORM & SQLite Schema

**Files:**
- Create: `apps/server/src/db/schema.ts`
- Create: `apps/server/src/db/index.ts`
- Create: `apps/server/src/db/migrate.ts`
- Create: `apps/server/drizzle.config.ts`

- [ ] **Step 1: Write `apps/server/src/db/schema.ts`**

```typescript
import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';

export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

export const userDevices = sqliteTable('user_devices', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => users.id),
  deviceName: text('device_name'),
  lastSyncAt: integer('last_sync_at', { mode: 'timestamp' }),
  createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

export const words = sqliteTable('words', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => users.id),
  payload: text('payload').notNull(),
  localUpdatedAt: integer('local_updated_at', { mode: 'timestamp' }).notNull(),
  serverUpdatedAt: integer('server_updated_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
  isDeleted: integer('is_deleted', { mode: 'boolean' }).default(false),
});

export const syncLogs = sqliteTable('sync_logs', {
  id: integer('id', { mode: 'number' }).primaryKey({ autoIncrement: true }),
  userId: text('user_id').references(() => users.id),
  deviceId: text('device_id'),
  pushedCount: integer('pushed_count'),
  pulledCount: integer('pulled_count'),
  conflictsCount: integer('conflicts_count'),
  createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});
```

- [ ] **Step 2: Write `apps/server/src/db/index.ts`**

```typescript
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import * as schema from './schema';

const sqlite = new Database(process.env.DATABASE_URL || './data.sqlite');
export const db = drizzle(sqlite, { schema });
```

- [ ] **Step 3: Write `apps/server/src/db/migrate.ts`**

```typescript
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { db } from './index';

migrate(db, { migrationsFolder: './drizzle' });
console.log('Migrations applied');
```

- [ ] **Step 4: Write `apps/server/drizzle.config.ts`**

```typescript
import type { Config } from 'drizzle-kit';

export default {
  schema: './src/db/schema.ts',
  out: './drizzle',
  driver: 'better-sqlite',
  dbCredentials: {
    url: process.env.DATABASE_URL || './data.sqlite',
  },
} satisfies Config;
```

- [ ] **Step 5: Generate and run migrations**

Run:
```bash
cd apps/server
npx drizzle-kit generate
npx drizzle-kit migrate
```
Expected: `drizzle/` folder created with SQL migration files; database `data.sqlite` created.

- [ ] **Step 6: Commit**

```bash
git add apps/server/src/db/ apps/server/drizzle.config.ts
git commit -m "feat(server): add Drizzle ORM schema and migrations"
```

### Task 16: Authentication Routes

**Files:**
- Create: `apps/server/src/services/auth.ts`
- Create: `apps/server/src/routes/auth.ts`
- Create: `apps/server/src/routes/auth.test.ts`

- [ ] **Step 1: Write `apps/server/src/services/auth.ts`**

```typescript
import bcrypt from 'bcryptjs';
import { db } from '../db';
import { users, userDevices } from '../db/schema';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'crypto';

export async function registerUser(email: string, password: string) {
  const existing = await db.select().from(users).where(eq(users.email, email)).get();
  if (existing) throw new Error('Email already registered');
  const passwordHash = await bcrypt.hash(password, 10);
  const id = randomUUID();
  await db.insert(users).values({ id, email, passwordHash });
  return { id, email };
}

export async function loginUser(email: string, password: string) {
  const user = await db.select().from(users).where(eq(users.email, email)).get();
  if (!user) throw new Error('Invalid credentials');
  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) throw new Error('Invalid credentials');
  const deviceId = randomUUID();
  await db.insert(userDevices).values({ id: deviceId, userId: user.id, deviceName: 'Chrome Extension' });
  return { userId: user.id, deviceId };
}
```

- [ ] **Step 2: Write `apps/server/src/routes/auth.ts`**

```typescript
import type { FastifyInstance } from 'fastify';
import { registerUser, loginUser } from '../services/auth';

export async function authRoutes(app: FastifyInstance) {
  app.post('/register', async (request, reply) => {
    const { email, password } = request.body as { email: string; password: string };
    try {
      const user = await registerUser(email, password);
      const token = app.jwt.sign({ userId: user.id });
      return { token, user };
    } catch (err: any) {
      reply.status(400);
      return { error: err.message };
    }
  });

  app.post('/login', async (request, reply) => {
    const { email, password } = request.body as { email: string; password: string };
    try {
      const { userId, deviceId } = await loginUser(email, password);
      const token = app.jwt.sign({ userId, deviceId });
      return { token, deviceId };
    } catch (err: any) {
      reply.status(401);
      return { error: err.message };
    }
  });

  app.post('/refresh', async (request, reply) => {
    try {
      const decoded = await request.jwtVerify();
      const token = app.jwt.sign(decoded);
      return { token };
    } catch {
      reply.status(401);
      return { error: 'Invalid token' };
    }
  });
}
```

- [ ] **Step 3: Write `apps/server/src/routes/auth.test.ts`**

```typescript
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Fastify from 'fastify';
import jwt from '@fastify/jwt';
import { authRoutes } from './auth';

const app = Fastify();
app.register(jwt, { secret: 'test-secret' });
app.register(authRoutes, { prefix: '/auth' });

describe('POST /auth/register', () => {
  it('registers a new user', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email: 'test@example.com', password: 'password123' },
    });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.token).toBeDefined();
  });

  it('rejects duplicate email', async () => {
    await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email: 'dup@example.com', password: 'password123' },
    });
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email: 'dup@example.com', password: 'password123' },
    });
    expect(res.statusCode).toBe(400);
  });
});

describe('POST /auth/login', () => {
  it('returns token on valid login', async () => {
    await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email: 'login@example.com', password: 'password123' },
    });
    const res = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'login@example.com', password: 'password123' },
    });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.token).toBeDefined();
    expect(body.deviceId).toBeDefined();
  });
});
```

- [ ] **Step 4: Run tests**

Run: `pnpm --filter @translation-plugin/server test`
Expected: 3 tests pass.

- [ ] **Step 5: Commit**

```bash
git add apps/server/src/routes/auth.ts apps/server/src/services/auth.ts apps/server/src/routes/auth.test.ts
git commit -m "feat(server): add auth routes (register, login, refresh)"
```

### Task 17: Sync Routes

**Files:**
- Create: `apps/server/src/services/sync.ts`
- Create: `apps/server/src/routes/sync.ts`
- Create: `apps/server/src/routes/sync.test.ts`

- [ ] **Step 1: Write `apps/server/src/services/sync.ts`**

```typescript
import { db } from '../db';
import { words } from '../db/schema';
import { eq, and, gt } from 'drizzle-orm';

export async function pushWords(userId: string, entries: any[]) {
  const accepted: string[] = [];
  const conflicts: any[] = [];
  for (const entry of entries) {
    const existing = await db.select().from(words).where(eq(words.id, entry.id)).get();
    if (existing) {
      if (existing.serverUpdatedAt > new Date(entry.localUpdatedAt)) {
        conflicts.push(existing);
        continue;
      }
    }
    await db.insert(words)
      .values({
        id: entry.id,
        userId,
        payload: JSON.stringify(entry),
        localUpdatedAt: new Date(entry.localUpdatedAt),
        isDeleted: entry.isDeleted,
      })
      .onConflictDoUpdate({
        target: words.id,
        set: {
          payload: JSON.stringify(entry),
          localUpdatedAt: new Date(entry.localUpdatedAt),
          isDeleted: entry.isDeleted,
          serverUpdatedAt: new Date(),
        },
      });
    accepted.push(entry.id);
  }
  return { accepted, conflicts };
}

export async function pullWords(userId: string, lastSyncAt: number) {
  const result = await db.select().from(words).where(
    and(eq(words.userId, userId), gt(words.serverUpdatedAt, new Date(lastSyncAt)))
  ).all();
  return result.map((r) => ({
    ...JSON.parse(r.payload),
    serverUpdatedAt: r.serverUpdatedAt.getTime(),
  }));
}

export async function getSyncStatus(userId: string) {
  const total = await db.select().from(words).where(eq(words.userId, userId)).all();
  return { totalWords: total.length };
}
```

- [ ] **Step 2: Write `apps/server/src/routes/sync.ts`**

```typescript
import type { FastifyInstance } from 'fastify';
import { pushWords, pullWords, getSyncStatus } from '../services/sync';

export async function syncRoutes(app: FastifyInstance) {
  app.addHook('preHandler', async (request) => {
    await request.jwtVerify();
  });

  app.post('/push', async (request) => {
    const { userId } = request.user as { userId: string };
    const { entries } = request.body as { entries: any[] };
    const result = await pushWords(userId, entries);
    return result;
  });

  app.post('/pull', async (request) => {
    const { userId } = request.user as { userId: string };
    const { lastSyncAt } = request.body as { lastSyncAt: number };
    const result = await pullWords(userId, lastSyncAt);
    return { entries: result };
  });

  app.get('/status', async (request) => {
    const { userId } = request.user as { userId: string };
    return getSyncStatus(userId);
  });
}
```

- [ ] **Step 3: Write `apps/server/src/routes/sync.test.ts`**

```typescript
import { describe, it, expect, beforeAll } from 'vitest';
import Fastify from 'fastify';
import jwt from '@fastify/jwt';
import { syncRoutes } from './sync';

const app = Fastify();
app.register(jwt, { secret: 'test-secret' });
app.register(syncRoutes, { prefix: '/sync' });

function authHeader(userId: string) {
  const token = app.jwt.sign({ userId });
  return { Authorization: `Bearer ${token}` };
}

describe('POST /sync/push', () => {
  it('accepts new entries', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/sync/push',
      headers: authHeader('user-1'),
      payload: {
        entries: [
          {
            id: 'word-1',
            word: 'test',
            sourceLang: 'en',
            timestamp: Date.now(),
            localUpdatedAt: Date.now(),
            isDeleted: false,
            tags: [],
            proficiency: 0,
            isFavorite: false,
            deviceId: 'dev',
          },
        ],
      },
    });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.accepted).toContain('word-1');
  });
});

describe('GET /sync/status', () => {
  it('returns sync status', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/sync/status',
      headers: authHeader('user-1'),
    });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(typeof body.totalWords).toBe('number');
  });
});
```

- [ ] **Step 4: Run tests**

Run: `pnpm --filter @translation-plugin/server test`
Expected: 5 tests pass (3 auth + 2 sync).

- [ ] **Step 5: Commit**

```bash
git add apps/server/src/routes/sync.ts apps/server/src/services/sync.ts apps/server/src/routes/sync.test.ts
git commit -m "feat(server): add sync routes (push, pull, status)"
```

---

## Phase 5: Integration & Polish

### Task 18: Service Worker API Proxy Integration

**Files:**
- Modify: `apps/extension/src/background/index.ts`
- Create: `apps/extension/src/background/proxy/dictionary.ts`
- Create: `apps/extension/src/background/proxy/llm.ts`

- [ ] **Step 1: Write `apps/extension/src/background/proxy/dictionary.ts`**

```typescript
import { fetchFreeDictionary, fetchWordsAPI } from '@translation-plugin/dictionary-client';
import type { WordEntry } from '@translation-plugin/shared-types';

export async function lookupDictionary(word: string): Promise<WordEntry['dictionary']> {
  return fetchFreeDictionary(word);
}

export async function lookupEtymology(word: string, apiKey: string): Promise<WordEntry['etymology']> {
  return fetchWordsAPI(word, apiKey);
}
```

- [ ] **Step 2: Write `apps/extension/src/background/proxy/llm.ts`**

```typescript
import { streamLLMTranslation } from '@translation-plugin/llm-client';
import type { WordEntry, UserConfig } from '@translation-plugin/shared-types';

export async function translateWithLLM(
  word: string,
  config: UserConfig,
  onChunk: (chunk: string) => void
): Promise<WordEntry['llmAnalysis']> {
  const provider = config.llmProviders.find((p) => p.isDefault) || config.llmProviders[0];
  if (!provider) throw new Error('No LLM provider configured');
  return streamLLMTranslation(
    word,
    { baseURL: provider.baseURL, apiKey: provider.apiKey, model: provider.model },
    config.llmPromptTemplate,
    onChunk
  );
}
```

- [ ] **Step 3: Modify `apps/extension/src/background/index.ts`**

```typescript
import { handleContentMessage, handleUIMessage } from './router';
import { lookupDictionary, lookupEtymology } from './proxy/dictionary';
import { translateWithLLM } from './proxy/llm';
import { getConfig } from '../storage/db';
import { randomUUID } from 'crypto';
import type { WordEntry } from '@translation-plugin/shared-types';

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  Promise.resolve()
    .then(async () => {
      if (message.type === 'QUERY_WORD') {
        const config = await getConfig();
        const id = randomUUID();
        const entry: WordEntry = {
          id,
          word: message.word.toLowerCase(),
          sourceLang: 'en',
          timestamp: Date.now(),
          tags: [],
          proficiency: 0,
          isFavorite: false,
          deviceId: 'dev',
          localUpdatedAt: Date.now(),
          isDeleted: false,
        };

        if (config?.dictionaryEnabled !== false) {
          try {
            entry.dictionary = await lookupDictionary(message.word);
          } catch {
            // non-fatal
          }
        }

        if (config?.llmEnabled && config.llmProviders.length > 0) {
          try {
            entry.llmAnalysis = await translateWithLLM(message.word, config, () => {});
          } catch {
            // non-fatal
          }
        }

        await chrome.runtime.sendMessage({ type: 'SAVE_WORD', entry });

        return {
          type: 'QUICK_RESULT',
          wordId: entry.id,
          preview: {
            word: entry.word,
            phonetic: entry.dictionary?.phonetic,
            meanings: entry.dictionary?.meanings.slice(0, 2).map((m) => m.definitions[0]?.definition).filter(Boolean) || [],
            wordId: entry.id,
          },
        };
      }

      if (message.type === 'OPEN_SIDEPANEL') {
        return handleContentMessage(message);
      }

      if (message.type === 'EXPORT') {
        const { format, filter } = message;
        const { searchWords } = await import('../storage/db');
        const all = await searchWords('');
        const { filterEntries, exportToJSON, exportToCSV } = await import('../shared/export');
        const filtered = filterEntries(all, filter);
        if (format === 'json') return exportToJSON(filtered);
        if (format === 'csv') return exportToCSV(filtered);
        return { error: 'Unsupported format' };
      }

      return handleUIMessage(message);
    })
    .then((result) => sendResponse(result))
    .catch((err) => sendResponse({ error: err.message }));
  return true;
});
```

- [ ] **Step 4: Commit**

```bash
git add apps/extension/src/background/
git commit -m "feat(extension): integrate dictionary and LLM proxy in service worker"
```

### Task 19: Anki Export Package

**Files:**
- Create: `packages/anki-export/package.json`
- Create: `packages/anki-export/src/index.ts`
- Create: `packages/anki-export/src/index.test.ts`

- [ ] **Step 1: Write `packages/anki-export/package.json`**

```json
{
  "name": "@translation-plugin/anki-export",
  "version": "1.0.0",
  "private": true,
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "scripts": {
    "build": "tsc",
    "test": "vitest run"
  },
  "dependencies": {
    "@translation-plugin/shared-types": "workspace:*",
    "jszip": "^3.10.0"
  },
  "devDependencies": {
    "typescript": "^5.4.0",
    "vitest": "^1.6.0"
  }
}
```

- [ ] **Step 2: Write `packages/anki-export/src/index.ts`**

```typescript
import JSZip from 'jszip';
import type { WordEntry } from '@translation-plugin/shared-types';

function escapeField(str: string): string {
  return str.replace(/\n/g, '<br>').replace(/"/g, '""');
}

export async function exportToAnki(entries: WordEntry[]): Promise<Blob> {
  const zip = new JSZip();
  const media: string[] = [];

  const now = new Date();
  const dateStr = now.toISOString().split('T')[0];
  const deckName = `TranslationPlugin::Imported_${dateStr}`;
  const deckId = Math.floor(Date.now() / 1000);

  const models = [
    {
      modelId: 1607392319,
      modelName: 'TranslationPluginModel',
      fields: ['Front', 'Back'],
      templates: [
        {
          name: 'Card 1',
          qfmt: '{{Front}}',
          afmt: '{{FrontSide}}\n\n<hr id=answer>\n\n{{Back}}',
        },
      ],
      css: '.card { font-family: arial; font-size: 20px; text-align: center; color: black; background-color: white; }',
    },
  ];

  const notes = entries.filter((e) => !e.isDeleted).map((e) => {
    const front = `${e.word}\n${e.dictionary?.phonetic || ''}`;
    const backParts = [
      e.dictionary?.meanings.map((m) => `<b>${m.partOfSpeech}</b>: ${m.definitions[0]?.definition}`).join('<br>'),
      e.etymology ? `<b>词根</b>: ${e.etymology.root} (${e.etymology.rootMeaning})` : '',
      e.llmAnalysis ? `<b>翻译</b>: ${e.llmAnalysis.translatedText}` : '',
      e.userNote ? `<b>笔记</b>: ${e.userNote}` : '',
    ].filter(Boolean);
    const back = backParts.join('<br><br>');
    return {
      guid: e.id,
      modelId: 1607392319,
      fields: [escapeField(front), escapeField(back)],
      tags: e.tags,
    };
  });

  const collection = {
    decks: {
      [deckId]: {
        id: deckId,
        name: deckName,
        desc: '',
      },
    },
    models,
    notes,
  };

  zip.file('collection.json', JSON.stringify(collection, null, 2));
  zip.file('media', JSON.stringify(media));

  return zip.generateAsync({ type: 'blob' });
}
```

- [ ] **Step 3: Write `packages/anki-export/src/index.test.ts`**

```typescript
import { describe, it, expect } from 'vitest';
import { exportToAnki } from './index';
import type { WordEntry } from '@translation-plugin/shared-types';

const mockEntry: WordEntry = {
  id: 'w1',
  word: 'hello',
  sourceLang: 'en',
  timestamp: Date.now(),
  dictionary: {
    phonetic: '/həˈloʊ/',
    meanings: [
      {
        partOfSpeech: 'exclamation',
        definitions: [{ definition: 'greeting', example: '', synonyms: [], antonyms: [] }],
      },
    ],
  },
  tags: ['greeting'],
  proficiency: 1,
  isFavorite: false,
  deviceId: 'dev',
  localUpdatedAt: Date.now(),
  isDeleted: false,
};

describe('exportToAnki', () => {
  it('returns a Blob', async () => {
    const blob = await exportToAnki([mockEntry]);
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toBe('application/zip');
  });
});
```

- [ ] **Step 4: Run tests**

Run: `pnpm --filter @translation-plugin/anki-export test`
Expected: 1 test passes.

- [ ] **Step 5: Commit**

```bash
git add packages/anki-export/
git commit -m "feat(anki-export): add Anki .apkg export package"
```

### Task 20: Dev Scripts & Final Integration

**Files:**
- Modify: `apps/extension/package.json`
- Modify: `apps/server/package.json`
- Modify: `package.json` (root)

- [ ] **Step 1: Add scripts to `apps/extension/package.json`**

Modify the `scripts` section:
```json
"scripts": {
  "dev": "vite build --watch --mode development",
  "build": "vite build",
  "test": "vitest run",
  "lint": "tsc --noEmit",
  "pack": "web-ext build --source-dir dist"
}
```

- [ ] **Step 2: Add scripts to `apps/server/package.json`**

Modify the `scripts` section:
```json
"scripts": {
  "dev": "tsx watch src/index.ts",
  "build": "tsc",
  "start": "node dist/index.js",
  "test": "vitest run",
  "migrate": "tsx src/db/migrate.ts"
}
```

- [ ] **Step 3: Modify root `package.json` scripts**

```json
"scripts": {
  "dev:ext": "pnpm --filter extension dev",
  "dev:server": "pnpm --filter server dev",
  "build": "pnpm -r build",
  "test": "pnpm -r test",
  "lint": "pnpm -r lint",
  "migrate": "pnpm --filter server migrate"
}
```

- [ ] **Step 4: Install `web-ext` in extension**

Run: `pnpm --filter extension add -D web-ext`
Expected: `web-ext` added to extension devDependencies.

- [ ] **Step 5: Run full build**

Run: `pnpm build`
Expected: All packages and apps build successfully.

- [ ] **Step 6: Run full test suite**

Run: `pnpm test`
Expected: All tests pass across packages and apps.

- [ ] **Step 7: Commit**

```bash
git add package.json apps/extension/package.json apps/server/package.json
git commit -m "chore: add dev scripts and finalize build pipeline"
```

---

## Self-Review Checklist

- [ ] **Spec coverage:** Every section of the design doc (manifest, storage, message protocol, dictionary API, WordsAPI, LLM proxy, export formats, backend auth/sync, sync strategy) maps to at least one task above.
- [ ] **Placeholder scan:** No "TBD", "TODO", "implement later", or "fill in details" exist in the plan.
- [ ] **Type consistency:** `WordEntry`, `UserConfig`, `ContentMessage`, `UIMessage`, `BackgroundMessage`, `ExportFilter` names and property names match the design doc exactly across all tasks.
- [ ] **File path consistency:** All created/modified file paths match the File Structure Map.
- [ ] **No orphaned steps:** Every task ends with a run command or commit.

---

## Execution Handoff

**Plan complete and saved to `docs/superpowers/plans/2026-05-12-translation-plugin.md`.**

Two execution options:

**1. Subagent-Driven (recommended)** — I dispatch a fresh subagent per task, review between tasks, fast iteration.

**2. Inline Execution** — Execute tasks in this session using `superpowers:executing-plans`, batch execution with checkpoints for review.

Which approach?
