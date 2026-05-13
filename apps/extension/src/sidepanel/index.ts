import type { WordEntry } from '@translation-plugin/shared-types';

let currentEntry: WordEntry | null = null;
let activeTab: 'dictionary' | 'etymology' | 'llm' | 'note' = 'dictionary';

const contentEl = document.getElementById('content') as HTMLDivElement;
const tabButtons = document.querySelectorAll<HTMLButtonElement>('#tabs button');
const saveBtn = document.getElementById('save') as HTMLButtonElement;
const favoriteBtn = document.getElementById('favorite') as HTMLButtonElement;

tabButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    activeTab = btn.dataset.tab as typeof activeTab;
    tabButtons.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    render();
  });
});

saveBtn.addEventListener('click', () => {
  if (!currentEntry) return;
  const noteTextarea = document.getElementById('note-input') as HTMLTextAreaElement | null;
  if (noteTextarea) {
    currentEntry.userNote = noteTextarea.value;
  }
  currentEntry.localUpdatedAt = Date.now();
  chrome.runtime.sendMessage({ type: 'SAVE_WORD', entry: currentEntry });
});

favoriteBtn.addEventListener('click', () => {
  if (!currentEntry) return;
  currentEntry.isFavorite = !currentEntry.isFavorite;
  currentEntry.localUpdatedAt = Date.now();
  updateFavoriteButton();
  chrome.runtime.sendMessage({ type: 'SAVE_WORD', entry: currentEntry });
});

function updateFavoriteButton() {
  if (!currentEntry) {
    favoriteBtn.textContent = '收藏';
    return;
  }
  favoriteBtn.textContent = currentEntry.isFavorite ? '取消收藏' : '收藏';
}

function render() {
  contentEl.innerHTML = '';
  if (!currentEntry) {
    const placeholder = document.createElement('p');
    placeholder.className = 'placeholder';
    placeholder.textContent = '请选择一个单词';
    contentEl.appendChild(placeholder);
    updateFavoriteButton();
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
  updateFavoriteButton();
}

function renderDictionary(entry: WordEntry) {
  if (!entry.dictionary) {
    const noData = document.createElement('p');
    noData.className = 'placeholder';
    noData.textContent = '暂无词典数据';
    contentEl.appendChild(noData);
    return;
  }

  const header = document.createElement('div');
  header.className = 'dict-header';

  const wordEl = document.createElement('h2');
  wordEl.textContent = entry.word;
  header.appendChild(wordEl);

  if (entry.dictionary.phonetic) {
    const phoneticEl = document.createElement('span');
    phoneticEl.className = 'phonetic';
    phoneticEl.textContent = entry.dictionary.phonetic;
    header.appendChild(phoneticEl);
  }

  contentEl.appendChild(header);

  entry.dictionary.meanings.forEach((meaning) => {
    const meaningBlock = document.createElement('div');
    meaningBlock.className = 'meaning';

    const posEl = document.createElement('div');
    posEl.className = 'pos';
    posEl.textContent = meaning.partOfSpeech;
    meaningBlock.appendChild(posEl);

    const ul = document.createElement('ul');
    const defs = meaning.definitions.slice(0, 3);
    defs.forEach((def) => {
      const li = document.createElement('li');

      const defText = document.createElement('div');
      defText.textContent = def.definition;
      li.appendChild(defText);

      if (def.example) {
        const ex = document.createElement('div');
        ex.className = 'example';
        ex.textContent = def.example;
        li.appendChild(ex);
      }

      ul.appendChild(li);
    });
    meaningBlock.appendChild(ul);
    contentEl.appendChild(meaningBlock);
  });
}

function renderEtymology(entry: WordEntry) {
  if (!entry.etymology) {
    const noData = document.createElement('p');
    noData.className = 'placeholder';
    noData.textContent = '暂无词源数据';
    contentEl.appendChild(noData);
    return;
  }

  const et = entry.etymology;

  const rootEl = document.createElement('p');
  rootEl.textContent = `词根：${et.root}（${et.rootMeaning}）`;
  contentEl.appendChild(rootEl);

  const originEl = document.createElement('p');
  originEl.textContent = `源语言：${et.originLanguage}`;
  contentEl.appendChild(originEl);

  if (et.cognates && et.cognates.length > 0) {
    const cogEl = document.createElement('p');
    cogEl.textContent = `同源词：${et.cognates.join('、')}`;
    contentEl.appendChild(cogEl);
  }

  const textEl = document.createElement('p');
  textEl.className = 'etymology-text';
  textEl.textContent = et.etymologyText;
  contentEl.appendChild(textEl);
}

function renderLLM(entry: WordEntry) {
  if (!entry.llmAnalysis) {
    const noData = document.createElement('p');
    noData.className = 'placeholder';
    noData.textContent = '暂无 LLM 分析数据';
    contentEl.appendChild(noData);
    return;
  }

  const llm = entry.llmAnalysis;

  if (llm.translatedText) {
    const trans = document.createElement('p');
    trans.textContent = `翻译：${llm.translatedText}`;
    contentEl.appendChild(trans);
  }

  if (llm.nuancedExplanation) {
    const nuanced = document.createElement('p');
    nuanced.textContent = `细微差别：${llm.nuancedExplanation}`;
    contentEl.appendChild(nuanced);
  }

  if (llm.collocations && llm.collocations.length > 0) {
    const coll = document.createElement('p');
    coll.textContent = `搭配：${llm.collocations.join('、')}`;
    contentEl.appendChild(coll);
  }

  if (llm.memoryTip) {
    const tip = document.createElement('p');
    tip.textContent = `记忆技巧：${llm.memoryTip}`;
    contentEl.appendChild(tip);
  }

  if (llm.exampleSentences && llm.exampleSentences.length > 0) {
    const exHeader = document.createElement('p');
    exHeader.textContent = '例句：';
    contentEl.appendChild(exHeader);

    const exUl = document.createElement('ul');
    llm.exampleSentences.forEach((s) => {
      const li = document.createElement('li');
      li.textContent = `${s.en} — ${s.zh}`;
      exUl.appendChild(li);
    });
    contentEl.appendChild(exUl);
  }
}

function renderNote(entry: WordEntry) {
  const textarea = document.createElement('textarea');
  textarea.id = 'note-input';
  textarea.rows = 10;
  textarea.value = entry.userNote || '';
  contentEl.appendChild(textarea);
}

chrome.runtime.onMessage.addListener((message) => {
  if (message && message.type === 'SIDE_PANEL_READY') {
    currentEntry = message.data as WordEntry;
    render();
  }
});

render();
