---
title: "Project Overview"
module: "translation-plugin"
depends_on: []
created_at: "2026-05-13"
---

# Project Overview

## 概述
A browser extension for English-Chinese word lookup, sentence translation, note-taking, and Anki export, backed by a Fastify sync server. Monorepo structure under `apps/` and `packages/`.

## 整体架构图
```plantuml
@startuml
!theme plain
title Architecture

package "Browser Extension" {
  [Content Script] as Content
  [Background SW] as Background
  [Popup] as Popup
  [Sidepanel] as Sidepanel
  [Options Page] as Options
  [IndexedDB] as IDB
}

package "Sync Server" {
  [Fastify App] as Fastify
  [SQLite DB] as SQLite
}

package "External APIs" {
  [Free Dictionary API] as DictAPI
  [WordsAPI] as WordsAPI
  [LLM Provider] as LLM
}

package "Shared Packages" {
  [shared-types] as Types
  [dictionary-client] as DictClient
  [llm-client] as LLMClient
  [anki-export] as AnkiExport
}

Content --> Background : chrome.runtime.sendMessage
Background --> IDB : read/write
Background --> DictClient : lookup
Background --> LLMClient : translate
Background --> AnkiExport : export
Popup --> Background : message
Sidepanel --> Background : message
Options --> Background : message

Background ..> Fastify : HTTP sync/auth
Fastify --> SQLite : Drizzle ORM

DictClient --> DictAPI : HTTP
DictClient --> WordsAPI : HTTP
LLMClient --> LLM : SSE streaming
@enduml
```

## 关键节点
| Node | Location | Description |
|------|----------|-------------|
| Content script entry | `./apps/extension/src/content/index.ts:18` | Mouseup listener, triggers word or sentence query |
| Background message handler | `./apps/extension/src/background/index.ts:341` | Main runtime.onMessage listener |
| Router — content messages | `./apps/extension/src/background/router.ts:4` | Handles QUERY_WORD, OPEN_SIDEPANEL |
| Router — UI messages | `./apps/extension/src/background/router.ts:30` | Handles SAVE_WORD, EXPORT, CONFIG, TEST_LLM_PROVIDER |
| Dictionary proxy | `./apps/extension/src/background/proxy/dictionary.ts:4` | Wraps dictionary-client APIs |
| LLM proxy | `./apps/extension/src/background/proxy/llm.ts:4` | Wraps llm-client with config |
| IndexedDB layer | `./apps/extension/src/storage/db.ts:6` | openDB, getWord, saveWord, searchWords, syncQueue |
| Tooltip renderer | `./apps/extension/src/content/tooltip/index.ts:7` | Shadow DOM tooltip, trigger icon, sentence tooltip |
| Sidepanel renderer | `./apps/extension/src/sidepanel/index.ts:46` | Tab-based word detail UI |
| Export helpers | `./apps/extension/src/shared/export.ts:3` | JSON, CSV, Anki .apkg, filter logic |
| Server entry | `./apps/server/src/index.ts:7` | Fastify bootstrap, CORS, JWT |
| Auth routes | `./apps/server/src/routes/auth.ts:15` | /register, /login, /refresh |
| Sync routes | `./apps/server/src/routes/sync.ts:24` | /push, /pull, /status |
| Sync service | `./apps/server/src/services/sync.ts:12` | Conflict resolution, push/pull logic |
| Auth service | `./apps/server/src/services/auth.ts:7` | bcrypt, device tracking |
| DB schema | `./apps/server/src/db/schema.ts:3` | users, userDevices, words, syncLogs |

## 实体与关系

### 实体清单
| Entity | Responsibility | Key File |
|--------|----------------|----------|
| WordEntry | Central domain model: word metadata, dictionary, etymology, LLM analysis, sentence translation, user notes | `./packages/shared-types/src/index.ts:1` |
| UserConfig | Extension settings: theme, triggers, LLM providers, prompt templates, sync toggle, debug mode | `./packages/shared-types/src/index.ts:73` |
| ContentScript | Captures text selection, shows trigger icon/tooltip, opens sidepanel | `./apps/extension/src/content/index.ts` |
| BackgroundSW | Orchestrates lookups (word + sentence), persists data, handles exports and sync | `./apps/extension/src/background/index.ts` |
| IndexedDBStore | Local persistence for words, config, and sync queue | `./apps/extension/src/storage/db.ts` |
| PopupUI | Quick search and recent history | `./apps/extension/src/popup/index.ts` |
| SidepanelUI | Full word detail with dictionary/etymology/LLM/note tabs | `./apps/extension/src/sidepanel/index.ts` |
| OptionsUI | Provider management, trigger settings, export buttons | `./apps/extension/src/options/index.ts` |
| DictionaryClient | Fetches phonetics and meanings from Free Dictionary API | `./packages/dictionary-client/src/free-dictionary.ts` |
| WordsAPIClient | Fetches etymology (root, origin, cognates) | `./packages/dictionary-client/src/words-api.ts` |
| LLMClient | Streams OpenAI-compatible chat completions | `./packages/llm-client/src/index.ts` |
| AnkiExporter | Generates .apkg ZIP with collection.json and media | `./packages/anki-export/src/index.ts` |
| SyncServer | Fastify HTTP API for auth and word synchronization | `./apps/server/src/index.ts` |
| AuthService | bcrypt password hashing, JWT issuance, device registration | `./apps/server/src/services/auth.ts` |
| SyncService | Server-side conflict resolution and bidirectional sync | `./apps/server/src/services/sync.ts` |

### 关系图（UML）
```plantuml
@startuml
!theme plain

class WordEntry {
  +id: string
  +word: string
  +sourceLang: "en" | "auto"
  +timestamp: number
  +dictionary?: DictionaryData
  +etymology?: EtymologyData
  +llmAnalysis?: LLMData
  +llmWordAnalysis?: LLMWordData
  +sentenceTranslation?: SentenceTranslation
  +userNote?: string
  +tags: string[]
  +proficiency: number
  +isFavorite: boolean
  +deviceId: string
  +localUpdatedAt: number
  +serverSyncedAt?: number
  +isDeleted: boolean
  +queryCount?: number
}

class UserConfig {
  +theme: "light" | "dark" | "auto"
  +defaultTargetLang: string
  +triggerMode: "double-click" | "selection" | "hover"
  +tooltipPosition: "cursor" | "fixed"
  +dictionaryEnabled: boolean
  +llmEnabled: boolean
  +llmProviders: LLMProvider[]
  +llmPromptTemplate: string
  +llmWordPromptTemplate: string
  +llmSentencePromptTemplate: string
  +syncEnabled: boolean
  +debugMode: boolean
  +authToken?: string
  +lastSyncAt?: number
}

class ContentScript {
  +getSelectedText()
  +sendMessage()
}

class BackgroundSW {
  +handleContentMessage()
  +handleUIMessage()
  +lookupDictionary()
  +translateWithLLM()
  +saveWord()
}

class IndexedDBStore {
  +openDB()
  +getWord()
  +saveWord()
  +searchWords()
  +getConfig()
  +setConfig()
  +enqueueSync()
}

class DictionaryClient {
  +fetchFreeDictionary()
}

class WordsAPIClient {
  +fetchWordsAPI()
}

class LLMClient {
  +streamLLMTranslation()
}

class AnkiExporter {
  +exportToAnki()
}

class SyncServer {
  +register()
  +login()
  +push()
  +pull()
}

class AuthService {
  +registerUser()
  +loginUser()
}

class SyncService {
  +pushWords()
  +pullWords()
  +getSyncStatus()
}

ContentScript --> BackgroundSW : message
BackgroundSW --> IndexedDBStore
BackgroundSW --> DictionaryClient
BackgroundSW --> WordsAPIClient
BackgroundSW --> LLMClient
BackgroundSW --> AnkiExporter
BackgroundSW --> SyncServer : HTTP
SyncServer --> AuthService
SyncServer --> SyncService
@enduml
```

## 业务交互图
```plantuml
@startuml
!theme plain
title Word Lookup Flow

actor User
participant "Web Page" as Page
participant "ContentScript" as CS
participant "BackgroundSW" as BG
participant "IndexedDB" as IDB
participant "DictionaryClient" as DC
participant "LLMClient" as LLM
participant "Sidepanel" as SP

User -> Page : select word
Page -> CS : mouseup event
CS -> CS : getSelectedText()
CS -> CS : createTriggerIcon()
User -> CS : click trigger icon
CS -> CS : createLoadingTooltip()
CS -> BG : QUERY_WORD
BG -> IDB : searchWords(word)
alt word exists
  IDB --> BG : WordEntry
  BG --> CS : QUICK_RESULT
  CS -> CS : createTooltip(preview)
else word not found
  BG -> LLM : streamLLMTranslation(word)
  LLM --> BG : llmWordAnalysis
  BG -> IDB : saveWord(newEntry)
  BG --> CS : QUICK_RESULT
  CS -> CS : createTooltip(preview)
end
User -> CS : click "展开" (expand)
CS -> BG : OPEN_SIDEPANEL
BG -> IDB : getWord(id)
IDB --> BG : WordEntry
BG --> SP : SIDE_PANEL_READY
SP -> SP : renderDictionary()
SP -> SP : renderLLM()
SP -> SP : renderNote()
@enduml
```

```plantuml
@startuml
!theme plain
title Sentence Translation Flow

actor User
participant "Web Page" as Page
participant "ContentScript" as CS
participant "BackgroundSW" as BG
participant "IndexedDB" as IDB
participant "LLMClient" as LLM

User -> Page : select sentence
Page -> CS : mouseup event
CS -> CS : createTriggerIcon()
User -> CS : click trigger icon
CS -> CS : createLoadingTooltip()
CS -> BG : TRANSLATE_SENTENCE
BG -> IDB : search existing
alt existing found
  IDB --> BG : WordEntry
  BG --> CS : QUICK_RESULT
  CS -> CS : createSentenceTooltip()
else not found
  BG -> LLM : stream sentence translation
  LLM --> BG : sentenceTranslation
  BG -> IDB : saveWord(newEntry)
  BG --> CS : QUICK_RESULT
  CS -> CS : createSentenceTooltip()
end
User -> CS : click difficult word
CS -> CS : removeTooltip()
CS -> CS : createLoadingTooltip()
CS -> BG : QUERY_WORD
BG --> CS : QUICK_RESULT
CS -> CS : createTooltip()
@enduml
```

## 关键概念

### 💡 Shadow DOM Tooltip Isolation
The content script injects a tooltip using a ShadowRoot to prevent CSS leakage between the host page and the extension UI. The tooltip host is an absolutely-positioned div at `z-index: 2147483647` with inline CSS imported via `?inline` Vite handling. Three tooltip modes exist: `createTriggerIcon` (small expand button), `createLoadingTooltip` (spinner), and `createTooltip`/`createSentenceTooltip` (full result display).

### 💡 Background Service Worker as Message Broker
All extension pages (content script, popup, sidepanel, options) communicate through `chrome.runtime.sendMessage`. The background service worker acts as the central broker: it routes content messages (`QUERY_WORD`, `TRANSLATE_SENTENCE`, `OPEN_SIDEPANEL`) and UI messages (`SAVE_WORD`, `EXPORT`, `SET_CONFIG`, `TEST_LLM_PROVIDER`, `DELETE_WORD`). Context menu clicks also route through the background. This design keeps the content script lightweight and avoids exposing IndexedDB directly to content contexts.

### 💡 Soft-Delete + Sync-Queue Local Strategy
Words are never hard-deleted locally. Instead, `isDeleted` is set to `true` and `localUpdatedAt` is bumped. A `syncQueue` object store queues pending changes for the server. The server resolves conflicts using `serverUpdatedAt` timestamps: if the server copy is newer than the client's `localUpdatedAt`, the server wins and the entry is returned as a conflict.

### 💡 OpenAI-Compatible LLM Streaming
`llm-client` streams chat completions via `fetch` with `stream: true`. It manually reads the response body with a `ReadableStreamDefaultReader`, accumulates SSE chunks, and parses `data:` lines into JSON deltas. The background script uses `extractJsonFromLLMResponse` to parse structured JSON from the LLM output for both word analysis (`llmWordAnalysis`) and sentence translation (`sentenceTranslation`). This design allows the extension to work with any OpenAI-compatible endpoint (e.g., OpenAI, Groq, local vLLM) by configuring `baseURL`, `apiKey`, and `model`.

### 💡 Dual Mode Query: Word vs Sentence
The content script detects selection type using regex: `/^[a-zA-Z]+$/` for single words, `/[一-鿿]/` for Chinese detection. Single words route to `QUERY_WORD` (produces `llmWordAnalysis` or `dictionary` fallback), while multi-word selections route to `TRANSLATE_SENTENCE` (produces `sentenceTranslation` with `difficultWords`). Sentence tooltips render clickable difficult word tags that re-trigger `QUERY_WORD` when clicked.
