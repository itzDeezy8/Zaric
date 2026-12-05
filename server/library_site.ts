import { bookSeries } from './book_series.ts';
import { db } from './db.ts';

export interface LiveLibraryPublication {
  id: string;
  title: string;
  subtitle: string;
  category: 'book_series' | 'creative_book' | 'creative_poetry';
  author: string;
  updatedAt: string;
  wordCount: number;
  chapters: Array<{
    id: string;
    number: number;
    title: string;
    partLabel?: string;
    povCharacter?: string;
    wordCount: number;
    content: string;
    illustrations: Array<{
      title: string;
      caption: string;
      imageUrl?: string;
    }>;
  }>;
}

export function getLiveLibraryCatalog(): {
  siteTitle: string;
  tagline: string;
  updatedAt: string;
  books: LiveLibraryPublication[];
  totalWords: number;
} {
  const series = bookSeries.getState();
  const creativeBooks = db.getCreativeDrafts('book');
  const creativePoems = db.getCreativeDrafts('poetry');

  const sortedChapters = [...series.chapters].sort(
    (a, b) => a.bookNumber - b.bookNumber || a.chapterNumber - b.chapterNumber
  );

  const primaryBookWords = sortedChapters.reduce((sum, c) => sum + (c.wordCount || 0), 0);

  const books: LiveLibraryPublication[] = [
    {
      id: 'zaric-book-one',
      title: series.currentBookTitle || 'Book One: Where Lightning Learns to Stay',
      subtitle: series.seriesTitle || 'Where Lightning Learns to Stay Saga',
      category: 'book_series',
      author: 'Zaric Archive',
      updatedAt: series.updatedAt,
      wordCount: primaryBookWords,
      chapters: sortedChapters.map(ch => ({
        id: ch.id,
        number: ch.chapterNumber,
        title: ch.title,
        partLabel: ch.partLabel,
        povCharacter: ch.povCharacter,
        wordCount: ch.wordCount || 0,
        content: ch.content,
        illustrations: (ch.illustrations || []).map(il => ({
          title: il.title,
          caption: il.caption,
          imageUrl: il.imageUrl,
        })),
      })),
    },
  ];

  for (const draft of creativeBooks) {
    const wc = (draft.content || '').split(/\s+/).filter(Boolean).length;
    books.push({
      id: `creative-${draft.id}`,
      title: draft.title || 'Untitled Volume',
      subtitle: draft.formatOption || 'Novel & Prose Draft',
      category: 'creative_book',
      author: 'Zaric Creative Studio',
      updatedAt: draft.updatedAt,
      wordCount: wc,
      chapters: [
        {
          id: draft.id,
          number: 1,
          title: draft.title || 'Draft Edition',
          wordCount: wc,
          content: draft.content,
          illustrations: [],
        },
      ],
    });
  }

  if (creativePoems.length > 0) {
    const poemWords = creativePoems.reduce(
      (sum, p) => sum + (p.content || '').split(/\s+/).filter(Boolean).length,
      0
    );
    books.push({
      id: 'creative-poetry-anthology',
      title: 'Collected Stormlight Verse & Poetry',
      subtitle: 'Auto-Synced Poetry Anthology',
      category: 'creative_poetry',
      author: 'Zaric Verse Engine',
      updatedAt: creativePoems[0]?.updatedAt || new Date().toISOString(),
      wordCount: poemWords,
      chapters: creativePoems.map((p, idx) => ({
        id: p.id,
        number: idx + 1,
        title: p.title || `Poem ${idx + 1}`,
        wordCount: (p.content || '').split(/\s+/).filter(Boolean).length,
        content: p.content,
        illustrations: [],
      })),
    });
  }

  const totalWords = books.reduce((sum, b) => sum + b.wordCount, 0);

  return {
    siteTitle: 'The Zaric Living Library',
    tagline: 'Live Auto-Synced Editions — Updated Instantly as Chapters Are Written',
    updatedAt: new Date().toISOString(),
    books,
    totalWords,
  };
}

export function renderStandaloneLibraryHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>The Zaric Living Library — Live Published Editions</title>
  <style>
    :root {
      --bg: #0c0d14;
      --surface: #141622;
      --border: #25283d;
      --text: #ece7dc;
      --muted: #989cb0;
      --accent: #f59e0b;
    }
    body[data-theme="parchment"] {
      --bg: #f6efe0;
      --surface: #efe4ce;
      --border: #d7c7a9;
      --text: #271f16;
      --muted: #6c5d49;
      --accent: #b45309;
    }
    body[data-theme="sepia"] {
      --bg: #1e1914;
      --surface: #28211a;
      --border: #403428;
      --text: #e9dcc7;
      --muted: #a6957e;
      --accent: #d97706;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: var(--bg);
      color: var(--text);
      font-family: Georgia, "Times New Roman", serif;
      line-height: 1.75;
    }
    .shell {
      display: grid;
      grid-template-columns: 310px 1fr;
      min-height: 100vh;
    }
    aside {
      background: var(--surface);
      border-right: 1px solid var(--border);
      padding: 20px;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    main {
      padding: 40px clamp(20px, 6vw, 84px);
      max-width: 900px;
    }
    .brand {
      font-family: system-ui, -apple-system, sans-serif;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      font-size: 13px;
      color: var(--accent);
    }
    .title-main {
      font-size: 22px;
      margin: 4px 0 0;
      line-height: 1.25;
    }
    .meta {
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 12px;
      color: var(--muted);
    }
    .controls {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
      font-family: system-ui, -apple-system, sans-serif;
    }
    button, select, input {
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 12px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--bg);
      color: var(--text);
      padding: 7px 10px;
      cursor: pointer;
    }
    button.active {
      background: var(--accent);
      color: #0b0b0f;
      border-color: var(--accent);
      font-weight: 600;
    }
    .chapter-list {
      display: flex;
      flex-direction: column;
      gap: 4px;
      overflow-y: auto;
      max-height: 55vh;
    }
    .chapter-btn {
      text-align: left;
      width: 100%;
      padding: 9px 10px;
      border-radius: 8px;
      border: 1px solid transparent;
      background: transparent;
      color: var(--text);
    }
    .chapter-btn:hover {
      background: rgba(245, 158, 11, 0.08);
    }
    .chapter-btn.selected {
      background: rgba(245, 158, 11, 0.16);
      border-color: var(--accent);
    }
    .chapter-header {
      border-bottom: 1px solid var(--border);
      padding-bottom: 18px;
      margin-bottom: 26px;
    }
    .chapter-header h1 {
      margin: 6px 0;
      font-size: clamp(26px, 4vw, 38px);
      line-height: 1.2;
    }
    .prose p {
      margin: 0 0 1.2em;
      font-size: 18px;
    }
    .illu-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
      gap: 16px;
      margin: 28px 0;
    }
    .illu-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      overflow: hidden;
    }
    .illu-card img {
      width: 100%;
      display: block;
      max-height: 280px;
      object-fit: cover;
    }
    .illu-card figcaption {
      padding: 10px 12px;
      font-family: system-ui, sans-serif;
      font-size: 12px;
      color: var(--muted);
    }
    @media (max-width: 860px) {
      .shell { grid-template-columns: 1fr; }
      aside { border-right: none; border-bottom: 1px solid var(--border); }
    }
  </style>
</head>
<body data-theme="midnight">
  <div class="shell">
    <aside>
      <div>
        <div class="brand">Live Public Library</div>
        <h2 class="title-main" id="site-title">The Zaric Living Library</h2>
        <div class="meta" id="site-stats">Syncing live catalog...</div>
      </div>

      <div class="controls">
        <button data-theme-btn="midnight" class="active">Midnight</button>
        <button data-theme-btn="sepia">Sepia</button>
        <button data-theme-btn="parchment">Parchment</button>
      </div>

      <div>
        <div class="meta" style="margin-bottom:4px;">Select Volume</div>
        <select id="book-select" style="width:100%;"></select>
      </div>

      <input id="search-input" type="search" placeholder="Search chapters..." style="width:100%;cursor:text;" />

      <div class="chapter-list" id="chapter-list"></div>

      <div class="controls" style="margin-top:auto;">
        <button id="download-btn">Download Chapter (.txt)</button>
        <button id="refresh-btn">Sync Latest</button>
      </div>
    </aside>

    <main>
      <div class="chapter-header">
        <div class="brand" id="book-subtitle">Loading...</div>
        <h1 id="chapter-title">Preparing Manuscript...</h1>
        <div class="meta" id="chapter-meta"></div>
      </div>
      <div id="illustrations"></div>
      <article class="prose" id="chapter-body"></article>
    </main>
  </div>

  <script>
    let catalog = null;
    let currentBookId = null;
    let currentChapterId = null;

    function esc(str) {
      return String(str || '').replace(/[&<>"']/g, s => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]));
    }

    async function loadCatalog() {
      const res = await fetch('/library-site/api/books?t=' + Date.now());
      catalog = await res.json();
      document.getElementById('site-title').textContent = catalog.siteTitle;
      document.getElementById('site-stats').textContent =
        catalog.books.length + ' books · ' + catalog.totalWords.toLocaleString() + ' words live';

      const sel = document.getElementById('book-select');
      sel.innerHTML = catalog.books.map(b =>
        '<option value="' + esc(b.id) + '">' + esc(b.title) + ' (' + b.chapters.length + ')</option>'
      ).join('');

      if (!currentBookId || !catalog.books.some(b => b.id === currentBookId)) {
        currentBookId = catalog.books[0]?.id || null;
      }
      sel.value = currentBookId;
      renderChapterList();
    }

    function getActiveBook() {
      return catalog?.books?.find(b => b.id === currentBookId) || catalog?.books?.[0] || null;
    }

    function renderChapterList() {
      const book = getActiveBook();
      if (!book) return;
      const q = document.getElementById('search-input').value.trim().toLowerCase();
      const filtered = book.chapters.filter(c =>
        !q || c.title.toLowerCase().includes(q) || (c.content || '').toLowerCase().includes(q)
      );
      if (!currentChapterId || !filtered.some(c => c.id === currentChapterId)) {
        currentChapterId = filtered[0]?.id || book.chapters[0]?.id || null;
      }
      const list = document.getElementById('chapter-list');
      list.innerHTML = filtered.map(c => {
        const cls = c.id === currentChapterId ? 'chapter-btn selected' : 'chapter-btn';
        return '<button class="' + cls + '" data-ch="' + esc(c.id) + '">' +
          '<div style="font-weight:600;font-size:12px;">Ch. ' + c.number + ' — ' + esc(c.title) + '</div>' +
          '<div class="meta">' + c.wordCount.toLocaleString() + ' words' + (c.povCharacter ? ' · ' + esc(c.povCharacter) : '') + '</div>' +
          '</button>';
      }).join('');
      list.querySelectorAll('[data-ch]').forEach(btn => {
        btn.addEventListener('click', () => {
          currentChapterId = btn.getAttribute('data-ch');
          renderChapterList();
        });
      });
      renderActiveChapter();
    }

    function renderActiveChapter() {
      const book = getActiveBook();
      const ch = book?.chapters?.find(c => c.id === currentChapterId) || book?.chapters?.[0];
      if (!book || !ch) return;
      document.getElementById('book-subtitle').textContent = book.title + ' · ' + (ch.partLabel || book.subtitle);
      document.getElementById('chapter-title').textContent = 'Chapter ' + ch.number + ': ' + ch.title;
      document.getElementById('chapter-meta').textContent =
        ch.wordCount.toLocaleString() + ' words' + (ch.povCharacter ? ' · POV: ' + ch.povCharacter : '');

      const illuWrap = document.getElementById('illustrations');
      const withImg = (ch.illustrations || []).filter(i => i.imageUrl);
      illuWrap.innerHTML = withImg.length ? '<div class="illu-grid">' + withImg.map(i =>
        '<figure class="illu-card"><img src="' + esc(i.imageUrl) + '" alt="' + esc(i.title) + '" />' +
        '<figcaption><strong>' + esc(i.title) + '</strong><br/>' + esc(i.caption) + '</figcaption></figure>'
      ).join('') + '</div>' : '';

      const paras = String(ch.content || '').split(/\\n{2,}/).filter(Boolean);
      document.getElementById('chapter-body').innerHTML = paras
        .map(p => '<p>' + esc(p).replace(/\\n/g, '<br/>') + '</p>')
        .join('');
    }

    document.querySelectorAll('[data-theme-btn]').forEach(btn => {
      btn.addEventListener('click', () => {
        document.body.setAttribute('data-theme', btn.getAttribute('data-theme-btn'));
        document.querySelectorAll('[data-theme-btn]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    document.getElementById('book-select').addEventListener('change', e => {
      currentBookId = e.target.value;
      currentChapterId = null;
      renderChapterList();
    });
    document.getElementById('search-input').addEventListener('input', renderChapterList);
    document.getElementById('refresh-btn').addEventListener('click', loadCatalog);
    document.getElementById('download-btn').addEventListener('click', () => {
      const book = getActiveBook();
      const ch = book?.chapters?.find(c => c.id === currentChapterId);
      if (!ch) return;
      const blob = new Blob([ch.title + '\\n\\n' + ch.content], { type: 'text/plain;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = (ch.title || 'chapter').toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.txt';
      a.click();
    });

    loadCatalog();
  </script>
</body>
</html>`;
}
