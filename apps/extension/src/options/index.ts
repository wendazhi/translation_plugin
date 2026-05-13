import type { UserConfig } from '@translation-plugin/shared-types';

let config: UserConfig | undefined;

async function load() {
  config = await chrome.runtime.sendMessage({ type: 'GET_CONFIG' });
  if (!config) return;
  const trigger = document.querySelector(`input[name="trigger"][value="${config.triggerMode}"]`) as HTMLInputElement;
  if (trigger) trigger.checked = true;
  const llmCheckbox = document.getElementById('llm-enabled') as HTMLInputElement | null;
  if (llmCheckbox) llmCheckbox.checked = config.llmEnabled ?? true;
  const debugCheckbox = document.getElementById('debug-mode') as HTMLInputElement | null;
  if (debugCheckbox) debugCheckbox.checked = config.debugMode ?? false;

  const wordPromptEl = document.getElementById('word-prompt') as HTMLTextAreaElement | null;
  if (wordPromptEl) wordPromptEl.value = config.llmWordPromptTemplate || '';

  const sentencePromptEl = document.getElementById('sentence-prompt') as HTMLTextAreaElement | null;
  if (sentencePromptEl) sentencePromptEl.value = config.llmSentencePromptTemplate || '';

  renderProviders();
}

function renderProviders() {
  const container = document.getElementById('providers')!;
  container.innerHTML = '';
  (config?.llmProviders || []).forEach((p, i) => {
    const card = document.createElement('div');
    card.className = 'provider-card';
    card.dataset.index = String(i);

    const nameInput = document.createElement('input');
    nameInput.className = 'p-name';
    nameInput.value = p.name;
    nameInput.placeholder = '名称';
    nameInput.addEventListener('change', () => updateProvider(i, 'name', nameInput.value));

    const urlInput = document.createElement('input');
    urlInput.className = 'p-url';
    urlInput.value = p.baseURL;
    urlInput.placeholder = 'Base URL';
    urlInput.addEventListener('change', () => updateProvider(i, 'baseURL', urlInput.value));

    const keyInput = document.createElement('input');
    keyInput.className = 'p-key';
    keyInput.value = p.apiKey;
    keyInput.placeholder = 'API Key';
    keyInput.type = 'password';
    keyInput.addEventListener('change', () => updateProvider(i, 'apiKey', keyInput.value));

    const modelInput = document.createElement('input');
    modelInput.className = 'p-model';
    modelInput.value = p.model;
    modelInput.placeholder = 'Model';
    modelInput.addEventListener('change', () => updateProvider(i, 'model', modelInput.value));

    const testBtn = document.createElement('button');
    testBtn.className = 'p-test';
    testBtn.textContent = '测试';
    testBtn.addEventListener('click', () => testProvider(i));

    const removeBtn = document.createElement('button');
    removeBtn.className = 'p-remove';
    removeBtn.textContent = '删除';
    removeBtn.addEventListener('click', () => removeProvider(i));

    card.append(nameInput, urlInput, keyInput, modelInput, testBtn, removeBtn);
    container.appendChild(card);
  });
}

async function updateProvider(index: number, field: 'name' | 'baseURL' | 'apiKey' | 'model', value: string) {
  if (!config) return;
  config.llmProviders[index][field] = value;
  await chrome.runtime.sendMessage({ type: 'SET_CONFIG', config: { llmProviders: config.llmProviders } });
}

async function testProvider(index: number) {
  if (!config) return;
  const provider = config.llmProviders[index];
  const btn = document.querySelector(`.provider-card[data-index="${index}"] .p-test`) as HTMLButtonElement;
  if (!btn) return;
  const originalText = btn.textContent;
  btn.textContent = '测试中...';
  btn.disabled = true;

  const res = await chrome.runtime.sendMessage({ type: 'TEST_LLM_PROVIDER', providerId: provider.id });
  btn.disabled = false;
  btn.textContent = originalText;

  if (res?.success) {
    alert('连接成功');
  } else {
    alert('连接失败: ' + (res?.error || '未知错误'));
  }
}

async function removeProvider(index: number) {
  if (!config) return;
  config.llmProviders.splice(index, 1);
  await chrome.runtime.sendMessage({ type: 'SET_CONFIG', config: { llmProviders: config.llmProviders } });
  renderProviders();
}

document.getElementById('add-provider')?.addEventListener('click', async () => {
  config = config || {
    theme: 'auto',
    defaultTargetLang: 'zh',
    triggerMode: 'selection',
    tooltipPosition: 'cursor',
    dictionaryEnabled: true,
    llmEnabled: true,
    llmProviders: [],
    llmPromptTemplate: '请翻译单词 "{{word}}"，给出中文释义、词根、例句和搭配。',
    llmWordPromptTemplate: '',
    llmSentencePromptTemplate: '',
    syncEnabled: false,
    debugMode: false,
  };
  config.llmProviders.push({
    id: crypto.randomUUID(),
    name: '',
    baseURL: '',
    apiKey: '',
    model: '',
    isDefault: config.llmProviders.length === 0,
  });
  await chrome.runtime.sendMessage({ type: 'SET_CONFIG', config: { llmProviders: config.llmProviders } });
  renderProviders();
});

document.getElementById('llm-enabled')?.addEventListener('change', async () => {
  const el = document.getElementById('llm-enabled') as HTMLInputElement;
  await chrome.runtime.sendMessage({ type: 'SET_CONFIG', config: { llmEnabled: el.checked } });
});

document.getElementById('debug-mode')?.addEventListener('change', async () => {
  const el = document.getElementById('debug-mode') as HTMLInputElement;
  await chrome.runtime.sendMessage({ type: 'SET_CONFIG', config: { debugMode: el.checked } });
});

document.getElementById('word-prompt')?.addEventListener('change', async () => {
  const el = document.getElementById('word-prompt') as HTMLTextAreaElement;
  await chrome.runtime.sendMessage({ type: 'SET_CONFIG', config: { llmWordPromptTemplate: el.value } });
});

document.getElementById('sentence-prompt')?.addEventListener('change', async () => {
  const el = document.getElementById('sentence-prompt') as HTMLTextAreaElement;
  await chrome.runtime.sendMessage({ type: 'SET_CONFIG', config: { llmSentencePromptTemplate: el.value } });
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

document.getElementById('export-anki')?.addEventListener('click', async () => {
  const data = await chrome.runtime.sendMessage({ type: 'EXPORT', format: 'anki' });
  const bytes = new Uint8Array(data.content);
  const blob = new Blob([bytes], { type: data.mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'words.apkg';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 0);
});

function download(data: { content: string; mime: string }, filename: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data.content], { type: data.mime }));
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 0);
}

load();
