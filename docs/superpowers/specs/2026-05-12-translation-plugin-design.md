# Chrome 翻译插件设计文档

**日期**: 2026-05-12
**状态**: 已评审

---

## 1. 项目概述

一款 Chrome 浏览器翻译插件，支持划词翻译、牛津词典与 LLM 双引擎解析、本地与云端混合存储、以及多格式导出。

### 1.1 核心功能

- **划词翻译**: 选中文本后弹出悬浮窗预览，可展开侧边栏查看完整解析
- **双引擎翻译**:
  - 词典引擎: Free Dictionary API（释义、音标、例句、同反义词）
  - 词源引擎: WordsAPI（词根、词源语言、同源词组）
  - LLM 引擎: 用户自选任意 OpenAI-compatible Provider（深度翻译、搭配、记忆技巧）
- **保存与同步**: 本地 IndexedDB 优先，可选登录后云端同步
- **导出**: JSON、CSV、Anki（.apkg）三种格式

### 1.2 技术栈

| 层级 | 技术 |
|---|---|
| Chrome Extension | Manifest V3、Vanilla TypeScript、Vite |
| 后端 | Node.js + Fastify + SQLite |
| 包管理 | pnpm workspace (Monorepo) |
| 构建 | Vite + web-ext |

---

## 2. 系统架构

### 2.1 架构图

```
┌─────────────────────────────────────────────────────────────────────┐
│                          Chrome Extension                            │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────────┐   │
│  │ Content Script│  │ Popup / Options│  │ Side Panel (Detailed)   │   │
│  │ (划词监听、   │  │ (快速设置、    │  │ (词根、同源词、例句、     │   │
│  │  悬浮窗注入)  │  │  API Key 配置) │  │  LLM 深度解析)           │   │
│  └──────┬───────┘  └──────┬───────┘  └────────────┬─────────────┘   │
│         │                 │                       │                  │
│         └─────────────────┴───────────────────────┘                  │
│                             │                                        │
│                    ┌────────▼────────┐                              │
│                    │  Service Worker  │                              │
│                    │ (background.js)  │                              │
│                    │ • LLM API 代理   │◄──────────────────────────┐  │
│                    │ • 词典 API 代理  │                           │  │
│                    │ • 本地 IndexedDB │                           │  │
│                    │ • 后端同步通信   │                           │  │
│                    └────────┬────────┘                           │  │
│                             │                                    │  │
└─────────────────────────────┼────────────────────────────────────┼──┘
                              │                                    │
                   ┌──────────▼──────────┐                        │
                   │   Node.js Backend    │                        │
                   │  ┌────────────────┐  │                        │
                   │  │ REST API (Fastify)│ │   ┌─────────────────┘  │
                   │  │ • 注册/登录 (JWT) │  │   │                    │
                   │  │ • 云同步端点      │  │   │  LLM Providers     │
                   │  │ • 词典代理(可选)  │  │   │ (OpenAI/Claude/    │
                   │  └────────────────┘  │   │  DeepSeek/etc)      │
                   │  ┌────────────────┐  │   │                    │
                   │  │ SQLite (用户数据) │   │   └─────────────────┘
                   │  │ • users, words    │  │
                   │  │   sync_logs       │  │
                   │  └────────────────┘  │
                   └─────────────────────┘
                              │
         ┌────────────────────┼────────────────────┐
         │                    │
┌────────▼─────────┐ ┌────────▼─────────┐
│ Free Dictionary  │ │  WordsAPI        │
│ API (释义/音标)   │ │ (词根/词源/同源词)│
└──────────────────┘ └──────────────────┘
```

### 2.2 设计决策

- **LLM 不走后端**: 由 Service Worker 直接代理请求，后端仅负责用户认证与云同步
- **Service Worker 统一代理**: 解决 Content Script 的 CORS 限制，所有外部 API（LLM、词典、词源）均通过 background 层转发
- **本地优先**: 所有查询结果先写入 IndexedDB，同步是可选的增强功能

---

## 3. 项目结构

```
translation-plugin/
├── apps/
│   ├── extension/              # Chrome Extension (Manifest V3)
│   │   ├── src/
│   │   │   ├── background/     # Service Worker
│   │   │   │   ├── index.ts
│   │   │   │   ├── proxy/      # API 代理层
│   │   │   │   └── sync/       # 本地同步逻辑
│   │   │   ├── content/        # Content Script
│   │   │   │   ├── index.ts
│   │   │   │   ├── selection.ts # 划词监听
│   │   │   │   └── tooltip/    # 悬浮窗组件
│   │   │   ├── sidepanel/      # 侧边栏详细面板
│   │   │   ├── popup/          # 点击图标弹窗
│   │   │   ├── options/        # 选项配置页
│   │   │   ├── shared/         # 共享类型、工具函数
│   │   │   └── storage/        # IndexedDB 封装
│   │   ├── manifest.json
│   │   └── vite.config.ts
│   │
│   └── server/                 # Node.js 后端
│       ├── src/
│       │   ├── routes/
│       │   ├── services/
│       │   ├── models/
│       │   ├── middleware/
│       │   └── plugins/
│       └── package.json
│
├── packages/
│   ├── shared-types/           # 前后端共享的 TypeScript 类型
│   ├── dictionary-client/      # 词典 API 客户端封装
│   └── llm-client/             # LLM Provider 统一客户端
│
└── package.json (workspace root)
```

---

## 4. 数据模型

### 4.1 WordEntry

```typescript
interface WordEntry {
  id: string;              // UUID
  word: string;            // 原词（统一小写）
  sourceLang: 'en' | 'auto';
  timestamp: number;

  // 词典引擎结果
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

  // 词源引擎结果
  etymology?: {
    root: string;
    rootMeaning: string;
    originLanguage: string;
    cognates: string[];
    etymologyText: string;
  };

  // LLM 深度解析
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

  // 用户自定义
  userNote?: string;
  tags: string[];
  proficiency: number;     // 0-5
  isFavorite: boolean;

  // 同步元数据
  deviceId: string;
  localUpdatedAt: number;
  serverSyncedAt?: number;
  isDeleted: boolean;
}
```

### 4.2 UserConfig

```typescript
interface UserConfig {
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
```

### 4.3 IndexedDB Schema

```
Database: TranslationPluginDB
├── store: words
│   ├── keyPath: id
│   ├── indexes: word, timestamp, tags (multiEntry), isDeleted
├── store: config
│   └── keyPath: key ('userConfig')
└── store: syncQueue
    └── 存储待同步的变更操作
```

### 4.4 SQLite Schema（后端）

```sql
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE user_devices (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id),
  device_name TEXT,
  last_sync_at INTEGER,
  created_at INTEGER
);

CREATE TABLE words (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  payload JSON NOT NULL,
  local_updated_at INTEGER NOT NULL,
  server_updated_at INTEGER DEFAULT (unixepoch()),
  is_deleted INTEGER DEFAULT 0
);

CREATE TABLE sync_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT,
  device_id TEXT,
  pushed_count INTEGER,
  pulled_count INTEGER,
  conflicts_count INTEGER,
  created_at INTEGER DEFAULT (unixepoch())
);
```

### 4.5 增量同步策略

采用 **客户端为主，last-write-wins，冲突可手动解决** 的策略：

1. 本地修改 `WordEntry` 时，更新 `localUpdatedAt` 并写入 `syncQueue`
2. 同步时，客户端发送 `localUpdatedAt > lastSyncAt` 的所有记录
3. 服务端对比 `server_updated_at`：
   - 服务端更新 → 返回服务端版本，客户端标记为冲突
   - 客户端更新 → 写入服务端，返回确认
4. 服务端同时返回其他设备的更新

---

## 5. Chrome Extension 组件设计

### 5.1 组件职责

| 组件 | 职责 |
|---|---|
| **Content Script** | 监听划词/双击事件，注入 Tooltip 悬浮窗，向 Service Worker 发送查询消息 |
| **Service Worker** | 代理所有外部 API，管理 IndexedDB，处理同步，作为消息总线 |
| **Tooltip** | 悬浮窗：展示音标 + 前 2 条释义 + "展开"按钮，嵌入 Shadow DOM |
| **Side Panel** | 侧边栏：分 Tab 展示释义 / 词源 / LLM / 笔记 |
| **Popup** | 快速查询输入框 + 最近 5 条历史 + 设置入口 |
| **Options Page** | Provider 配置、触发方式、账号登录、导出、手动同步 |

### 5.2 消息协议

```typescript
// Content Script -> Service Worker
type ContentMessage =
  | { type: 'QUERY_WORD'; word: string; context?: string }
  | { type: 'OPEN_SIDEPANEL'; wordId: string };

// Service Worker -> Content Script
type BackgroundMessage =
  | { type: 'QUICK_RESULT'; wordId: string; preview: QuickPreview }
  | { type: 'SIDE_PANEL_READY'; wordId: string; data: WordEntry };

// UI -> Service Worker
type UIMessage =
  | { type: 'GET_WORD'; id: string }
  | { type: 'SAVE_WORD'; entry: WordEntry }
  | { type: 'DELETE_WORD'; id: string }
  | { type: 'SEARCH_WORDS'; query: string; tags?: string[] }
  | { type: 'EXPORT'; format: 'json' | 'csv' | 'anki'; filter?: ExportFilter }
  | { type: 'SYNC_NOW' }
  | { type: 'GET_CONFIG' }
  | { type: 'SET_CONFIG'; config: Partial<UserConfig> }
  | { type: 'TEST_LLM_PROVIDER'; providerId: string };
```

---

## 6. API 设计

### 6.1 后端 REST API

| 端点 | 方法 | 说明 |
|---|---|---|
| `/auth/register` | POST | 注册，返回 JWT |
| `/auth/login` | POST | 登录，返回 token + deviceId |
| `/auth/refresh` | POST | 刷新 Access Token |
| `/sync/push` | POST | 推送本地变更，返回 accepted / conflicts |
| `/sync/pull` | POST | 拉取服务端变更 |
| `/sync/status` | GET | 查询同步状态 |

### 6.2 外部 API 调用

#### Free Dictionary API
```
GET https://api.dictionaryapi.dev/api/v2/entries/en/<word>
```
- 直接由 Service Worker 调用，无需认证

#### WordsAPI
```
GET https://wordsapiv1.p.rapidapi.com/words/<word>/etymology
Headers: X-RapidAPI-Key: <api_key>
```
- 需在 WordsAPI 官网申请 RapidAPI Key

#### LLM Provider（通用）
```
POST ${baseURL}/v1/chat/completions
Headers: Authorization: Bearer ${apiKey}
Body: { model, messages, stream: true }
```
- 由 Service Worker 代理，绕过 CORS

---

## 7. 导出功能

| 格式 | 实现方式 | 说明 |
|---|---|---|
| JSON | `JSON.stringify` + Blob 下载 | 保留完整 WordEntry 结构 |
| CSV | 扁平化字段 + BOM 头 | Excel 兼容，含音标、词根、LLM 翻译等字段 |
| Anki | 前端生成 `.apkg` | 牌组名 `TranslationPlugin::Imported_<date>`，Front=单词+音标，Back=释义+词根+笔记 |

导出支持按时间范围、标签、熟练度筛选。

---

## 8. 安全与隐私

| 风险 | 防护 |
|---|---|
| LLM API Key 存储 | `chrome.storage.local` + 对称加密 |
| JWT Token | `chrome.storage.local` |
| 通信安全 | HTTPS 强制，拒绝 `http://` |
| 样式隔离 | Shadow DOM + CSS Reset |
| 服务端数据 | `payload` JSON 字段不解析，仅做同步中转 |

---

## 9. 错误处理

| 场景 | 策略 |
|---|---|
| LLM API 失败 | 返回 `RATE_LIMIT` / `INVALID_KEY` / `TIMEOUT` 错误码，UI 友好提示 |
| 词典 API 失败 | 降级为仅展示 LLM 结果；LLM 也失败则提示网络错误 |
| 词源 API 失败 | 非致命，隐藏词源 Tab 或显示暂不可用 |
| 同步失败 | 写入 `syncQueue`，指数退避重试，最终暂停等待用户手动触发 |
| IndexedDB 满 | 80% 预警提示导出，超限后 LRU 淘汰最旧记录 |

---

## 10. 开发 & 部署

| 环节 | 方案 |
|---|---|
| 本地开发 | `pnpm dev` + `web-ext run`；后端 `tsx watch` |
| 扩展打包 | `vite build` → Chrome Web Store 上传 |
| 后端部署 | Docker (Alpine + Node.js)，SQLite 卷挂载 |
| 数据库迁移 | `drizzle-orm` 管理，启动自动执行 |

---

## 11. 待办 / 后续迭代

- [ ] Phase 2: 自建词根库（从公开 Etymology 数据集构建），减少 WordsAPI 依赖
- [ ] Phase 2: OCR 截图翻译（调用浏览器 Vision API 或后端接入 OCR 服务）
- [ ] Phase 2: 基于熟练度的复习提醒（类 Anki 间隔重复算法）
