export interface WordEntry {
    id: string;
    word: string;
    sourceLang: 'en' | 'auto';
    timestamp: number;
    dictionary?: {
        phonetic?: string;
        phonetics?: Array<{
            text?: string;
            audio?: string;
        }>;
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
        exampleSentences: Array<{
            en: string;
            zh: string;
        }>;
        collocations: string[];
        memoryTip?: string;
        rawResponse?: string;
    };
    llmWordAnalysis?: {
        word: string;
        phonetic: string;
        pronunciation: string;
        meanings: Array<{
            partOfSpeech: string;
            definitions: Array<{
                definition: string;
                example: string;
                exampleTranslation: string;
            }>;
        }>;
        etymology: {
            root: string;
            rootMeaning: string;
            originLanguage: string;
            cognates: string[];
        };
        collocations: string[];
        memoryTip: string;
    };
    sentenceTranslation?: {
        originalText: string;
        translatedText: string;
        difficultWords: Array<{
            word: string;
            phonetic: string;
            meaning: string;
        }>;
    };
    userNote?: string;
    tags: string[];
    proficiency: number;
    isFavorite: boolean;
    deviceId: string;
    localUpdatedAt: number;
    serverSyncedAt?: number;
    isDeleted: boolean;
    queryCount?: number;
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
    llmWordPromptTemplate: string;
    llmSentencePromptTemplate: string;
    syncEnabled: boolean;
    debugMode: boolean;
    authToken?: string;
    lastSyncAt?: number;
}
export type ContentMessage = {
    type: 'QUERY_WORD';
    word: string;
    context?: string;
} | {
    type: 'TRANSLATE_SENTENCE';
    text: string;
    sourceLang: 'zh' | 'en';
} | {
    type: 'OPEN_SIDEPANEL';
    wordId: string;
};
export interface QuickPreview {
    word: string;
    phonetic?: string;
    meanings: string[];
    wordId: string;
    mode: 'word' | 'sentence';
    translatedText?: string;
    difficultWords?: Array<{
        word: string;
        phonetic: string;
        meaning: string;
    }>;
}
export type BackgroundMessage = {
    type: 'QUICK_RESULT';
    wordId: string;
    preview: QuickPreview;
    entry: WordEntry;
} | {
    type: 'SIDE_PANEL_READY';
    wordId: string;
    data: WordEntry;
};
export type UIMessage = {
    type: 'GET_WORD';
    id: string;
} | {
    type: 'SAVE_WORD';
    entry: WordEntry;
} | {
    type: 'DELETE_WORD';
    id: string;
} | {
    type: 'SEARCH_WORDS';
    query: string;
    tags?: string[];
} | {
    type: 'EXPORT';
    format: 'json' | 'csv' | 'anki';
    filter?: ExportFilter;
} | {
    type: 'SYNC_NOW';
} | {
    type: 'GET_CONFIG';
} | {
    type: 'SET_CONFIG';
    config: Partial<UserConfig>;
} | {
    type: 'TEST_LLM_PROVIDER';
    providerId: string;
};
export interface ExportFilter {
    from?: number;
    to?: number;
    tags?: string[];
    minProficiency?: number;
    maxProficiency?: number;
}
//# sourceMappingURL=index.d.ts.map