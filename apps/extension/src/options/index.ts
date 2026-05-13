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
  container.innerHTML = '';
  (config?.llmProviders || []).forEach((p, i) => {
    const card = document.createElement('div');
    card.className = 'provider-card';
    card.dataset.index = String(i);

    const nameInput = document.createElement('input');
    nameInput.className = 'p-name';
    nameInput.value = p.name;
    nameInput.placeholder = '名称';

    const urlInput = document.createElement('input');
    urlInput.className = 'p-url';
    urlInput.value = p.baseURL;
    urlInput.placeholder = 'Base URL';

    const keyInput = document.createElement('input');
    keyInput.className = 'p-key';
    keyInput.value = p.apiKey;
    keyInput.placeholder = 'API Key';
    keyInput.type = 'password';

    const modelInput = document.createElement('input');
    modelInput.className = 'p-model';
    modelInput.value = p.model;
    modelInput.placeholder = 'Model';

    const testBtn = document.createElement('button');
    testBtn.className = 'p-test';
    testBtn.textContent = '测试';

    const removeBtn = document.createElement('button');
    removeBtn.className = 'p-remove';
    removeBtn.textContent = '删除';

    card.append(nameInput, urlInput, keyInput, modelInput, testBtn, removeBtn);
    container.appendChild(card);
  });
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
  await chrome.runtime.sendMessage({ type: 'SET_CONFIG', config: { llmProviders: config.llmProviders } });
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

document.getElementById('providers')?.addEventListener('click', async (e) => {
  const target = e.target as HTMLElement;
  const card = target.closest('.provider-card') as HTMLElement | null;
  if (!card) return;
  const index = Number(card.dataset.index);
  if (Number.isNaN(index)) return;

  if (target.classList.contains('p-test')) {
    console.log('test provider', index);
  } else if (target.classList.contains('p-remove')) {
    if (!config) return;
    config.llmProviders.splice(index, 1);
    await chrome.runtime.sendMessage({ type: 'SET_CONFIG', config: { llmProviders: config.llmProviders } });
    renderProviders();
  }
});

load();
