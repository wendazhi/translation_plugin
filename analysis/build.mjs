import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

// ---------------------------------------------------------------------------
// 1. PlantUML encoding
// ---------------------------------------------------------------------------
function encodePlantUML(source) {
  const compressed = zlib.deflateRawSync(Buffer.from(source, 'utf8'));
  return encode64(compressed);
}

function encode64(data) {
  let r = '';
  for (let i = 0; i < data.length; i += 3) {
    if (i + 2 === data.length) {
      r += append3bytes(data[i], data[i + 1], 0);
    } else if (i + 1 === data.length) {
      r += append3bytes(data[i], 0, 0);
    } else {
      r += append3bytes(data[i], data[i + 1], data[i + 2]);
    }
  }
  return r;
}

function append3bytes(b1, b2, b3) {
  const c1 = b1 >> 2;
  const c2 = ((b1 & 0x3) << 4) | (b2 >> 4);
  const c3 = ((b2 & 0xF) << 2) | (b3 >> 6);
  const c4 = b3 & 0x3F;
  return encode6bit(c1 & 0x3F) +
         encode6bit(c2 & 0x3F) +
         encode6bit(c3 & 0x3F) +
         encode6bit(c4 & 0x3F);
}

function encode6bit(b) {
  if (b < 10) return String.fromCharCode(48 + b);
  b -= 10;
  if (b < 26) return String.fromCharCode(65 + b);
  b -= 26;
  if (b < 26) return String.fromCharCode(97 + b);
  b -= 26;
  if (b === 0) return '-';
  if (b === 1) return '_';
  return '?';
}

// ---------------------------------------------------------------------------
// 2. Helpers
// ---------------------------------------------------------------------------
function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function escapeHtml(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// ---------------------------------------------------------------------------
// 3. Markdown → HTML
// ---------------------------------------------------------------------------
function mdToHtml(md) {
  // Strip YAML frontmatter
  md = md.replace(/^---\s*\n[\s\S]*?\n---\s*\n/, '');

  // --- Process code blocks FIRST (preserve them) ---
  const codeBlocks = [];

  // PlantUML code blocks
  md = md.replace(/```plantuml\n([\s\S]*?)```/g, (match, code) => {
    const placeholder = `<!--CODEBLOCK_${codeBlocks.length}-->`;
    codeBlocks.push(`<pre><code class="language-plantuml">${escapeHtml(code.trimEnd())}</code></pre>`);
    return placeholder;
  });

  // Generic code blocks
  md = md.replace(/```\n([\s\S]*?)```/g, (match, code) => {
    const placeholder = `<!--CODEBLOCK_${codeBlocks.length}-->`;
    codeBlocks.push(`<pre><code>${escapeHtml(code.trimEnd())}</code></pre>`);
    return placeholder;
  });

  // Inline code
  md = md.replace(/`([^`]+)`/g, '<code>$1</code>');

  // Bold
  md = md.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

  // Italic
  md = md.replace(/\*([^*]+)\*/g, '<em>$1</em>');

  // Horizontal rules
  md = md.replace(/^---+\s*$/gm, '<hr>');

  // Blockquotes
  md = md.replace(/^>\s?(.*)$/gm, '<blockquote>$1</blockquote>');
  // Merge consecutive blockquotes
  md = md.replace(/<\/blockquote>\n<blockquote>/g, '\n');

  // Headers
  md = md.replace(/^###\s+(.*)$/gm, (match, title) => {
    return `<h3 id="${slugify(title)}">${title}</h3>`;
  });
  md = md.replace(/^##\s+(.*)$/gm, (match, title) => {
    return `<h2 id="${slugify(title)}">${title}</h2>`;
  });
  md = md.replace(/^#\s+(.*)$/gm, (match, title) => {
    return `<h1 id="${slugify(title)}">${title}</h1>`;
  });

  // Tables (GitHub-flavored)
  md = md.replace(
    /((?:^\|.*\|$\n?)+)/gm,
    (match, tableBlock) => {
      const lines = tableBlock.trim().split('\n').filter(l => l.trim());
      if (lines.length < 2) return match;

      // Check if second line is a separator
      const sepLine = lines[1].trim();
      const isSep = /^\|?[\s\-:|]+\|?$/.test(sepLine);
      if (!isSep) return match;

      const headerCells = parseTableRow(lines[0]);
      const bodyLines = lines.slice(2);

      let html = '<table><thead><tr>';
      for (const cell of headerCells) {
        html += `<th>${cell.trim()}</th>`;
      }
      html += '</tr></thead><tbody>';

      for (const row of bodyLines) {
        const cells = parseTableRow(row);
        html += '<tr>';
        for (let i = 0; i < headerCells.length; i++) {
          html += `<td>${cells[i] !== undefined ? cells[i].trim() : ''}</td>`;
        }
        html += '</tr>';
      }
      html += '</tbody></table>';
      return html;
    }
  );

  // Lists
  md = processLists(md);

  // Paragraphs: wrap remaining text blocks
  md = md
    .split('\n\n')
    .map(block => {
      block = block.trim();
      if (!block) return '';
      if (
        block.startsWith('<') &&
        !block.startsWith('<code>') &&
        !block.startsWith('<blockquote>')
      ) {
        // Already HTML
        return block;
      }
      // Don't wrap lone placeholders
      if (/^<!--CODEBLOCK_\d+-->$/m.test(block)) return block;
      return `<p>${block}</p>`;
    })
    .join('\n\n');

  // Restore code blocks
  codeBlocks.forEach((html, i) => {
    md = md.replace(`<!--CODEBLOCK_${i}-->`, html);
  });

  return md.trim();
}

function parseTableRow(line) {
  line = line.trim();
  if (line.startsWith('|')) line = line.slice(1);
  if (line.endsWith('|')) line = line.slice(0, -1);
  return line.split('|');
}

function processLists(md) {
  const lines = md.split('\n');
  const out = [];
  let inUl = false;
  let inOl = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const ulMatch = line.match(/^(\s*)-\s+(.*)$/);
    const olMatch = line.match(/^(\s*)\d+\.\s+(.*)$/);

    if (ulMatch) {
      if (!inUl) {
        out.push('<ul>');
        inUl = true;
      }
      out.push(`<li>${ulMatch[2]}</li>`);
    } else if (olMatch) {
      if (!inOl) {
        out.push('<ol>');
        inOl = true;
      }
      out.push(`<li>${olMatch[2]}</li>`);
    } else {
      if (inUl) {
        out.push('</ul>');
        inUl = false;
      }
      if (inOl) {
        out.push('</ol>');
        inOl = false;
      }
      out.push(line);
    }
  }

  if (inUl) out.push('</ul>');
  if (inOl) out.push('</ol>');

  return out.join('\n');
}

// ---------------------------------------------------------------------------
// 4. PlantUML rendering
// ---------------------------------------------------------------------------
function renderPlantUML(html) {
  return html.replace(
    /<pre><code class="language-plantuml">([\s\S]*?)<\/code><\/pre>/g,
    (match, source) => {
      // Unescape HTML entities back to raw PlantUML source before encoding
      const rawSource = source
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&');
      const encoded = encodePlantUML(rawSource);
      return `<div class="diagram-container">\n  <img src="https://www.plantuml.com/plantuml/png/${encoded}" alt="Diagram" loading="lazy">\n</div>`;
    }
  );
}

// ---------------------------------------------------------------------------
// 5. File reference rendering
// ---------------------------------------------------------------------------
function renderFileRefs(html) {
  // Avoid replacing inside existing HTML tags by splitting on tags
  return html.replace(
    /(?:<code>)?\.\/([\w\-\.\/]+):(\d+)(?:<\/code>)?/g,
    (match, filePath, line) => {
      return `<span class="file-ref" data-file="${filePath}" data-line="${line}">./${filePath}:${line}</span>`;
    }
  );
}

// ---------------------------------------------------------------------------
// 6. Concept box rendering
// ---------------------------------------------------------------------------
function renderConceptBoxes(html) {
  // Find <h3>💡 ...</h3> followed by content until next <h2>, <h3>, or end
  return html.replace(
    /(<h3[^>]*>💡\s*.*?<\/h3>)([\s\S]*?)(?=(<h[23][^>]*>)|$)/g,
    (match, h3, content) => {
      return `<div class="concept-box">\n${h3}${content}</div>`;
    }
  );
}

// ---------------------------------------------------------------------------
// 7. Main flow
// ---------------------------------------------------------------------------
const ANALYSIS_DIR = path.resolve(process.cwd(), 'analysis');
const MANIFEST_PATH = path.join(ANALYSIS_DIR, 'manifest.json');
const TEMPLATE_PATH = path.join(ANALYSIS_DIR, 'template.html');
const OUTPUT_PATH = path.join(ANALYSIS_DIR, 'index.html');

// 1. Read manifest
if (!fs.existsSync(MANIFEST_PATH)) {
  throw new Error(`Manifest not found at ${MANIFEST_PATH}`);
}
const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));

// 2. Process chapters
let navHtml = '';
let contentHtml = '';

for (const chapter of manifest.chapters || []) {
  const chapterPath = path.join(ANALYSIS_DIR, chapter.file);
  if (!fs.existsSync(chapterPath)) {
    console.warn(`Warning: Chapter file not found: ${chapterPath}`);
    continue;
  }

  const md = fs.readFileSync(chapterPath, 'utf8');
  let chapterHtml = mdToHtml(md);
  chapterHtml = renderPlantUML(chapterHtml);
  chapterHtml = renderFileRefs(chapterHtml);
  chapterHtml = renderConceptBoxes(chapterHtml);

  const chapterId = chapter.id;
  const chapterTitle = chapter.title;

  // Extract h3 headings for sub-navigation
  const h3Matches = [...chapterHtml.matchAll(/<h3 id="([^"]+)">(.*?)<\/h3>/g)];
  let subNav = '';
  if (h3Matches.length > 0) {
    subNav = '<ul class="nav-sublist collapsed">';
    for (const [, h3Id, h3Text] of h3Matches) {
      // Prefix h3 ID with chapter ID to avoid collisions
      const prefixedId = `${chapterId}-${h3Id}`;
      // Update the HTML to use the prefixed ID
      chapterHtml = chapterHtml.replace(
        `<h3 id="${h3Id}">`,
        `<h3 id="${prefixedId}">`
      );
      subNav += `<li class="nav-subitem"><a class="nav-link" href="#${prefixedId}">${h3Text.replace(/<[^>]+>/g, '')}</a></li>`;
    }
    subNav += '</ul>';
  }

  navHtml += `<li class="nav-item"><div class="nav-chapter"><a class="nav-link" href="#${chapterId}">${chapterTitle}</a>${subNav ? '<button class="nav-toggle collapsed">▼</button>' : ''}</div>${subNav}</li>`;

  contentHtml += `<section id="${chapterId}">\n${chapterHtml}\n</section>\n`;
}

// 3. Read template
if (!fs.existsSync(TEMPLATE_PATH)) {
  throw new Error(`Template not found at ${TEMPLATE_PATH}`);
}
let template = fs.readFileSync(TEMPLATE_PATH, 'utf8');

// 4-6. Replace placeholders
template = template.replace(/\{\{TITLE\}\}/g, manifest.title || 'Analysis');
template = template.replace(/\{\{CHAPTERS_NAV\}\}/g, navHtml);
template = template.replace(/\{\{CHAPTERS_CONTENT\}\}/g, contentHtml);

// 7. Write output
fs.writeFileSync(OUTPUT_PATH, template, 'utf8');
console.log(`Built ${OUTPUT_PATH}`);
