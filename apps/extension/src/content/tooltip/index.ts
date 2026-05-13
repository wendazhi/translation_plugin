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
