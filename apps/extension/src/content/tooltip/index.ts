import type { WordEntry } from '@translation-plugin/shared-types';
import css from './style.css?inline';

let tooltipEl: HTMLDivElement | null = null;
let shadowRoot: ShadowRoot | null = null;

function createHost(): HTMLDivElement {
  removeTooltip();
  const host = document.createElement('div');
  host.id = 'translation-plugin-tooltip-host';
  host.style.position = 'absolute';
  host.style.zIndex = '2147483647';
  host.style.visibility = 'hidden';
  document.body.appendChild(host);

  shadowRoot = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = css;
  shadowRoot.appendChild(style);

  host.addEventListener('mousedown', (e) => e.stopPropagation());
  host.addEventListener('mouseup', (e) => e.stopPropagation());
  host.addEventListener('click', (e) => e.stopPropagation());

  return host;
}

function adjustPosition(anchorX: number, anchorY: number): void {
  if (!tooltipEl || !shadowRoot) return;
  const host = shadowRoot.host as HTMLDivElement;

  const rect = tooltipEl.getBoundingClientRect();
  const margin = 10;
  const viewportW = window.innerWidth;
  const viewportH = window.innerHeight;
  const scrollX = window.scrollX;
  const scrollY = window.scrollY;

  let left = anchorX - rect.width / 2;
  if (left < scrollX + 8) left = scrollX + 8;
  if (left + rect.width > scrollX + viewportW - 8) left = scrollX + viewportW - rect.width - 8;

  let top: number;
  const spaceAbove = anchorY - scrollY;
  const spaceBelow = viewportH - spaceAbove;

  if (spaceAbove < rect.height + margin && spaceBelow >= rect.height + margin) {
    top = anchorY + margin;
  } else if (spaceBelow < rect.height + margin && spaceAbove >= rect.height + margin) {
    top = anchorY - margin - rect.height;
  } else if (spaceBelow >= spaceAbove) {
    top = anchorY + margin;
    if (top + rect.height > scrollY + viewportH) {
      top = scrollY + viewportH - rect.height - 8;
    }
  } else {
    top = anchorY - margin - rect.height;
    if (top < scrollY + 8) {
      top = scrollY + 8;
    }
  }

  host.style.left = `${left}px`;
  host.style.top = `${top}px`;
  host.style.visibility = 'visible';
}

export function createLoadingTooltip(x: number, y: number): void {
  createHost();
  tooltipEl = document.createElement('div');
  tooltipEl.className = 'tp-tooltip';
  tooltipEl.innerHTML = `
    <div class="tp-loading">
      <div class="tp-spinner"></div>
      <div>正在翻译...</div>
    </div>
  `;
  shadowRoot!.appendChild(tooltipEl);
  adjustPosition(x, y);
}

function closeButtonHtml(): string {
  return `<button class="tp-close-btn" aria-label="关闭">×</button>`;
}

function bindCloseButton(root: ShadowRoot | HTMLElement): void {
  const btn = root.querySelector('.tp-close-btn');
  if (btn) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      removeTooltip();
    });
  }
}

export function createTooltip(x: number, y: number, entry: WordEntry): void {
  createHost();
  tooltipEl = document.createElement('div');
  tooltipEl.className = 'tp-tooltip';

  const wa = entry.llmWordAnalysis;
  const dict = entry.dictionary;

  if (wa) {
    let html = closeButtonHtml();
    html += `
      <div class="tp-header">
        <span class="tp-word">${escapeHtml(wa.word)}</span>
        <span class="tp-phonetic">${escapeHtml(wa.phonetic || '')}</span>
      </div>
    `;

    if (wa.pronunciation) {
      html += `<div class="tp-pronunciation">发音：${escapeHtml(wa.pronunciation)}</div>`;
    }

    html += '<div class="tp-meanings">';
    for (const meaning of wa.meanings) {
      html += `<div class="tp-pos">${escapeHtml(meaning.partOfSpeech)}</div><ul>`;
      for (const def of meaning.definitions) {
        html += `<li><div class="tp-def">${escapeHtml(def.definition)}</div>`;
        if (def.example) {
          html += `<div class="tp-example">${escapeHtml(def.example)}</div>`;
        }
        if (def.exampleTranslation) {
          html += `<div class="tp-example-trans">${escapeHtml(def.exampleTranslation)}</div>`;
        }
        html += '</li>';
      }
      html += '</ul>';
    }
    html += '</div>';

    if (wa.etymology?.root) {
      html += `<div class="tp-etymology">
        <div class="tp-section-title">词源</div>
        <div>词根：${escapeHtml(wa.etymology.root)}（${escapeHtml(wa.etymology.rootMeaning)}）</div>
        <div>来源：${escapeHtml(wa.etymology.originLanguage)}</div>
        ${wa.etymology.cognates?.length ? `<div>同源词：${wa.etymology.cognates.map((c) => escapeHtml(c)).join('、')}</div>` : ''}
      </div>`;
    }

    if (wa.collocations?.length) {
      html += `<div class="tp-collocations"><span class="tp-section-title">搭配</span>：${wa.collocations.map((c) => escapeHtml(c)).join('、')}</div>`;
    }

    if (wa.memoryTip) {
      html += `<div class="tp-memory-tip">💡 ${escapeHtml(wa.memoryTip)}</div>`;
    }

    tooltipEl.innerHTML = html;
    bindCloseButton(shadowRoot!);
  } else if (dict) {
    let html = closeButtonHtml() + `
      <div class="tp-header">
        <span class="tp-word">${escapeHtml(entry.word)}</span>
        <span class="tp-phonetic">${escapeHtml(dict.phonetic || '')}</span>
      </div>
      <div class="tp-meanings">
    `;
    for (const meaning of dict.meanings) {
      html += `<div class="tp-pos">${escapeHtml(meaning.partOfSpeech)}</div><ul>`;
      for (const def of meaning.definitions.slice(0, 3)) {
        html += `<li><div class="tp-def">${escapeHtml(def.definition)}</div>`;
        if (def.example) {
          html += `<div class="tp-example">${escapeHtml(def.example)}</div>`;
        }
        html += '</li>';
      }
      html += '</ul>';
    }
    html += '</div>';
    tooltipEl.innerHTML = html;
    bindCloseButton(shadowRoot!);
  } else {
    tooltipEl.innerHTML = closeButtonHtml() + `<div class="tp-header"><span class="tp-word">${escapeHtml(entry.word)}</span></div><div class="tp-no-data">暂无数据</div>`;
    bindCloseButton(shadowRoot!);
  }

  shadowRoot!.appendChild(tooltipEl);
  adjustPosition(x, y);
}

export function createSentenceTooltip(
  x: number,
  y: number,
  entry: WordEntry,
  handlers: { onWordClick: (word: string) => void }
): void {
  createHost();
  tooltipEl = document.createElement('div');
  tooltipEl.className = 'tp-tooltip';

  const st = entry.sentenceTranslation;

  let html = closeButtonHtml() + `
    <div class="tp-header">
      <span class="tp-word">翻译结果</span>
    </div>
    <div class="tp-translated">${escapeHtml(st?.translatedText || '(翻译失败)')}</div>
  `;

  if (st?.difficultWords?.length) {
    html += `
      <div class="tp-difficult-words">
        <div class="tp-difficult-label">难点词汇</div>
        <div class="tp-difficult-list">
          ${st.difficultWords.map((w) => `<button class="tp-word-tag" data-word="${escapeHtml(w.word)}">${escapeHtml(w.word)}</button>
          `).join('')}
        </div>
      </div>
    `;
  }

  tooltipEl.innerHTML = html;
  shadowRoot!.appendChild(tooltipEl);
  bindCloseButton(shadowRoot!);
  adjustPosition(x, y);

  const wordTags = tooltipEl.querySelectorAll('.tp-word-tag');
  wordTags.forEach((tag) => {
    tag.addEventListener('click', (e) => {
      e.stopPropagation();
      const word = (tag as HTMLButtonElement).dataset.word;
      if (word) handlers.onWordClick(word);
    });
  });
}

export function createTriggerIcon(x: number, y: number, onClick: () => void): void {
  removeTooltip();

  const host = document.createElement('div');
  host.id = 'translation-plugin-tooltip-host';
  host.style.position = 'absolute';
  host.style.left = `${x}px`;
  host.style.top = `${y + 10}px`;
  host.style.zIndex = '2147483647';
  document.body.appendChild(host);

  shadowRoot = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = css;
  shadowRoot.appendChild(style);

  tooltipEl = document.createElement('div');
  tooltipEl.className = 'tp-trigger-icon';
  tooltipEl.innerHTML = `<button class="tp-expand">译</button>`;
  shadowRoot.appendChild(tooltipEl);

  const btn = tooltipEl.querySelector('.tp-expand');
  if (btn) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      onClick();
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
