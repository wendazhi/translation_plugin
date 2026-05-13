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
