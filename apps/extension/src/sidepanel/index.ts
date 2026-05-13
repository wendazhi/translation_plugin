import type { WordEntry } from '@translation-plugin/shared-types';

let currentEntry: WordEntry | null = null;
let historyEntries: WordEntry[] = [];
let viewMode: 'list' | 'detail' = 'list';

const headerEl = document.getElementById('header') as HTMLDivElement;
const backBtn = document.getElementById('back-btn') as HTMLButtonElement;
const headerTitle = document.getElementById('header-title') as HTMLSpanElement;
const contentEl = document.getElementById('content') as HTMLDivElement;

backBtn.addEventListener('click', () => {
  showList();
});

async function loadHistory() {
  const results = await chrome.runtime.sendMessage({ type: 'SEARCH_WORDS', query: '' });
  historyEntries = (results || []).sort((a: WordEntry, b: WordEntry) => b.timestamp - a.timestamp);
  if (viewMode === 'list') {
    renderList();
  }
}

function formatTime(ts: number): string {
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function getEntryLabel(entry: WordEntry): string {
  if (entry.sentenceTranslation) return '句子';
  return '单词';
}

function getEntryTitle(entry: WordEntry): string {
  if (entry.sentenceTranslation) {
    return entry.sentenceTranslation.originalText.slice(0, 40) || entry.word;
  }
  if (entry.llmWordAnalysis) return entry.llmWordAnalysis.word;
  return entry.word;
}

function getEntrySubtitle(entry: WordEntry): string {
  if (entry.sentenceTranslation) {
    return entry.sentenceTranslation.translatedText.slice(0, 60);
  }
  if (entry.llmWordAnalysis?.meanings?.[0]?.definitions?.[0]?.definition) {
    return entry.llmWordAnalysis.meanings[0].definitions[0].definition.slice(0, 60);
  }
  if (entry.dictionary?.meanings?.[0]?.definitions?.[0]?.definition) {
    return entry.dictionary.meanings[0].definitions[0].definition.slice(0, 60);
  }
  return '';
}

function renderList() {
  viewMode = 'list';
  backBtn.style.display = 'none';
  headerTitle.textContent = '历史记录';
  contentEl.innerHTML = '';

  if (historyEntries.length === 0) {
    const placeholder = document.createElement('p');
    placeholder.className = 'placeholder';
    placeholder.textContent = '暂无记录，选中网页内容进行翻译吧';
    contentEl.appendChild(placeholder);
    return;
  }

  const listEl = document.createElement('div');
  listEl.className = 'history-list';

  historyEntries.forEach((entry) => {
    const item = document.createElement('div');
    item.className = 'history-item';

    const info = document.createElement('div');
    info.className = 'history-info';

    const topRow = document.createElement('div');
    topRow.className = 'history-top';

    const titleEl = document.createElement('span');
    titleEl.className = 'history-title';
    titleEl.textContent = getEntryTitle(entry);
    topRow.appendChild(titleEl);

    const badge = document.createElement('span');
    badge.className = 'history-badge';
    badge.textContent = getEntryLabel(entry);
    topRow.appendChild(badge);

    info.appendChild(topRow);

    const subtitle = getEntrySubtitle(entry);
    if (subtitle) {
      const subEl = document.createElement('div');
      subEl.className = 'history-subtitle';
      subEl.textContent = subtitle;
      info.appendChild(subEl);
    }

    const metaEl = document.createElement('div');
    metaEl.className = 'history-meta';
    metaEl.textContent = formatTime(entry.timestamp) + (entry.queryCount > 1 ? ` · 查询 ${entry.queryCount} 次` : '');
    info.appendChild(metaEl);

    const actions = document.createElement('div');
    actions.className = 'history-actions';

    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'history-delete';
    deleteBtn.textContent = '删除';
    deleteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      deleteEntry(entry.id);
    });
    actions.appendChild(deleteBtn);

    item.appendChild(info);
    item.appendChild(actions);

    item.addEventListener('click', () => {
      currentEntry = entry;
      showDetail();
    });

    listEl.appendChild(item);
  });

  contentEl.appendChild(listEl);
}

async function deleteEntry(id: string) {
  await chrome.runtime.sendMessage({ type: 'DELETE_WORD', id });
  historyEntries = historyEntries.filter((e) => e.id !== id);
  if (currentEntry?.id === id) {
    currentEntry = null;
  }
  renderList();
}

function showList() {
  viewMode = 'list';
  currentEntry = null;
  renderList();
}

function showDetail() {
  viewMode = 'detail';
  backBtn.style.display = 'inline-block';
  headerTitle.textContent = getEntryTitle(currentEntry!);
  contentEl.innerHTML = '';

  if (!currentEntry) {
    showList();
    return;
  }

  // Actions row for detail view
  const actionsEl = document.createElement('div');
  actionsEl.className = 'detail-actions';

  const saveBtn = document.createElement('button');
  saveBtn.textContent = '保存笔记';
  saveBtn.addEventListener('click', () => {
    const noteTextarea = document.getElementById('note-input') as HTMLTextAreaElement | null;
    if (noteTextarea && currentEntry) {
      currentEntry.userNote = noteTextarea.value;
      currentEntry.localUpdatedAt = Date.now();
      chrome.runtime.sendMessage({ type: 'SAVE_WORD', entry: currentEntry });
      saveBtn.textContent = '已保存';
      setTimeout(() => (saveBtn.textContent = '保存笔记'), 1500);
    }
  });

  const favoriteBtn = document.createElement('button');
  favoriteBtn.textContent = currentEntry.isFavorite ? '取消收藏' : '收藏';
  favoriteBtn.addEventListener('click', () => {
    if (!currentEntry) return;
    currentEntry.isFavorite = !currentEntry.isFavorite;
    currentEntry.localUpdatedAt = Date.now();
    favoriteBtn.textContent = currentEntry.isFavorite ? '取消收藏' : '收藏';
    chrome.runtime.sendMessage({ type: 'SAVE_WORD', entry: currentEntry });
  });

  actionsEl.appendChild(favoriteBtn);
  actionsEl.appendChild(saveBtn);

  if (currentEntry.sentenceTranslation) {
    renderSentenceDetail(currentEntry);
  } else {
    renderWordDetail(currentEntry);
  }

  // Note textarea
  const noteWrap = document.createElement('div');
  noteWrap.className = 'note-section';
  const noteLabel = document.createElement('div');
  noteLabel.className = 'section-title';
  noteLabel.textContent = '笔记';
  noteWrap.appendChild(noteLabel);
  const textarea = document.createElement('textarea');
  textarea.id = 'note-input';
  textarea.rows = 6;
  textarea.value = currentEntry.userNote || '';
  noteWrap.appendChild(textarea);
  contentEl.appendChild(noteWrap);

  contentEl.appendChild(actionsEl);
}

function renderSentenceDetail(entry: WordEntry) {
  const st = entry.sentenceTranslation!;

  const header = document.createElement('div');
  header.className = 'dict-header';
  const titleEl = document.createElement('h2');
  titleEl.textContent = '翻译';
  header.appendChild(titleEl);
  contentEl.appendChild(header);

  const originalEl = document.createElement('div');
  originalEl.className = 'sentence-original';
  originalEl.textContent = `原文：${st.originalText}`;
  contentEl.appendChild(originalEl);

  const translatedEl = document.createElement('div');
  translatedEl.className = 'sentence-translated';
  translatedEl.textContent = st.translatedText;
  contentEl.appendChild(translatedEl);

  if (st.difficultWords && st.difficultWords.length > 0) {
    const diffHeader = document.createElement('div');
    diffHeader.className = 'difficult-header';
    diffHeader.textContent = '难点词汇';
    contentEl.appendChild(diffHeader);

    st.difficultWords.forEach((w) => {
      const card = document.createElement('div');
      card.className = 'difficult-card';

      const wordEl = document.createElement('div');
      wordEl.className = 'difficult-word';
      wordEl.textContent = w.word;
      card.appendChild(wordEl);

      if (w.phonetic) {
        const phoneticEl = document.createElement('div');
        phoneticEl.className = 'difficult-phonetic';
        phoneticEl.textContent = w.phonetic;
        card.appendChild(phoneticEl);
      }

      const meaningEl = document.createElement('div');
      meaningEl.className = 'difficult-meaning';
      meaningEl.textContent = w.meaning;
      card.appendChild(meaningEl);

      contentEl.appendChild(card);
    });
  }
}

function renderWordDetail(entry: WordEntry) {
  if (entry.llmWordAnalysis) {
    const wa = entry.llmWordAnalysis;

    const header = document.createElement('div');
    header.className = 'dict-header';
    const wordEl = document.createElement('h2');
    wordEl.textContent = wa.word;
    header.appendChild(wordEl);

    if (wa.phonetic) {
      const phoneticEl = document.createElement('span');
      phoneticEl.className = 'phonetic';
      phoneticEl.textContent = wa.phonetic;
      header.appendChild(phoneticEl);
    }
    contentEl.appendChild(header);

    if (wa.pronunciation) {
      const pronEl = document.createElement('div');
      pronEl.className = 'pronunciation';
      pronEl.textContent = `发音：${wa.pronunciation}`;
      contentEl.appendChild(pronEl);
    }

    wa.meanings.forEach((meaning) => {
      const meaningBlock = document.createElement('div');
      meaningBlock.className = 'meaning';

      const posEl = document.createElement('div');
      posEl.className = 'pos';
      posEl.textContent = meaning.partOfSpeech;
      meaningBlock.appendChild(posEl);

      const ul = document.createElement('ul');
      meaning.definitions.forEach((def) => {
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

        if (def.exampleTranslation) {
          const exTrans = document.createElement('div');
          exTrans.className = 'example-translation';
          exTrans.textContent = def.exampleTranslation;
          li.appendChild(exTrans);
        }

        ul.appendChild(li);
      });
      meaningBlock.appendChild(ul);
      contentEl.appendChild(meaningBlock);
    });

    if (wa.etymology?.root) {
      const etymologyEl = document.createElement('div');
      etymologyEl.className = 'etymology-block';

      const etTitle = document.createElement('div');
      etTitle.className = 'section-title';
      etTitle.textContent = '词源';
      etymologyEl.appendChild(etTitle);

      const rootEl = document.createElement('div');
      rootEl.textContent = `词根：${wa.etymology.root}（${wa.etymology.rootMeaning}）`;
      etymologyEl.appendChild(rootEl);

      const originEl = document.createElement('div');
      originEl.textContent = `来源语言：${wa.etymology.originLanguage}`;
      etymologyEl.appendChild(originEl);

      if (wa.etymology.cognates && wa.etymology.cognates.length > 0) {
        const cogEl = document.createElement('div');
        cogEl.textContent = `同源词：${wa.etymology.cognates.join('、')}`;
        etymologyEl.appendChild(cogEl);
      }

      contentEl.appendChild(etymologyEl);
    }

    if (wa.collocations && wa.collocations.length > 0) {
      const collEl = document.createElement('div');
      collEl.className = 'collocations';
      collEl.textContent = `搭配：${wa.collocations.join('、')}`;
      contentEl.appendChild(collEl);
    }

    if (wa.memoryTip) {
      const tipEl = document.createElement('div');
      tipEl.className = 'memory-tip';
      tipEl.textContent = `记忆技巧：${wa.memoryTip}`;
      contentEl.appendChild(tipEl);
    }
    return;
  }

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

chrome.runtime.onMessage.addListener((message) => {
  if (message && message.type === 'SIDE_PANEL_READY') {
    currentEntry = message.data as WordEntry;
    loadHistory();
    showDetail();
  }
  if (message && message.type === 'ENTRY_SAVED') {
    loadHistory();
  }
});

loadHistory();
