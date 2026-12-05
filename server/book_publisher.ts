import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import PDFDocument from 'pdfkit';
import { buildZipBuffer } from './iosKit.ts';
import type {
  BookIllustrationSlot,
  BookPublicationMetadata,
  BookSeriesChapter,
  BookSeriesState,
} from './types.ts';

export interface BookPublishOptions extends Partial<BookPublicationMetadata> {
  bookNumber?: number;
  title?: string;
  includeUnillustratedChapters?: boolean;
}

interface ResolvedArtwork {
  buffer: Buffer;
  mimeType: string;
  ext: 'jpg' | 'png' | 'webp' | 'svg';
  filename: string;
}

function escapeXml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sanitizeFilename(raw: string, fallback = 'book'): string {
  const cleaned = String(raw || fallback)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return cleaned || fallback;
}

function paginateForPublish(content: string, wordsPerPage = 280): Array<{ pageNumber: number; text: string }> {
  const clean = (content || '').trim();
  if (!clean) return [];
  const explicitChunks = clean
    .split(/\n\s*---PAGE---\s*\n/i)
    .map(c => c.trim())
    .filter(Boolean);
  if (explicitChunks.length > 1) {
    return explicitChunks.map((text, idx) => ({ pageNumber: idx + 1, text }));
  }

  const paragraphs = clean.split(/\n{2,}/).map(p => p.trim()).filter(Boolean);
  const pages: Array<{ pageNumber: number; text: string }> = [];
  let buffer: string[] = [];
  let bufferWords = 0;

  for (const para of paragraphs) {
    const wCount = para.split(/\s+/).filter(Boolean).length;
    if (buffer.length > 0 && bufferWords + wCount > wordsPerPage) {
      pages.push({ pageNumber: pages.length + 1, text: buffer.join('\n\n') });
      buffer = [para];
      bufferWords = wCount;
    } else {
      buffer.push(para);
      bufferWords += wCount;
    }
  }
  if (buffer.length > 0) {
    pages.push({ pageNumber: pages.length + 1, text: buffer.join('\n\n') });
  }
  return pages;
}

function resolveArtworkFromUrl(imageUrl: string | undefined, bookArtDir: string): ResolvedArtwork | null {
  if (!imageUrl || typeof imageUrl !== 'string') return null;
  if (!imageUrl.startsWith('/api/book-series/art/')) return null;
  const safeName = path.basename(imageUrl.split('?')[0]);
  if (!safeName) return null;
  const fullPath = path.join(bookArtDir, safeName);
  if (!fs.existsSync(fullPath)) return null;
  try {
    const buffer = fs.readFileSync(fullPath);
    const lower = safeName.toLowerCase();
    const ext: 'jpg' | 'png' | 'webp' | 'svg' =
      lower.endsWith('.jpg') || lower.endsWith('.jpeg')
        ? 'jpg'
        : lower.endsWith('.webp')
          ? 'webp'
          : lower.endsWith('.svg')
            ? 'svg'
            : 'png';
    const mimeType =
      ext === 'jpg'
        ? 'image/jpeg'
        : ext === 'webp'
          ? 'image/webp'
          : ext === 'svg'
            ? 'image/svg+xml'
            : 'image/png';
    return { buffer, mimeType, ext, filename: safeName };
  } catch {
    return null;
  }
}

function selectChaptersForBook(state: BookSeriesState, bookNumber: number): BookSeriesChapter[] {
  return [...(state.chapters || [])]
    .filter(c => (c.bookNumber || 1) === bookNumber && (c.content || '').trim().length > 0)
    .sort((a, b) => a.chapterNumber - b.chapterNumber);
}

function resolveCoverArt(
  state: BookSeriesState,
  chapters: BookSeriesChapter[],
  options: BookPublishOptions,
  bookArtDir: string
): ResolvedArtwork | null {
  const candidates: Array<string | undefined> = [
    options.coverImageUrl,
    state.publishMeta?.coverImageUrl,
    ...chapters.flatMap(ch => (ch.illustrations || []).map(sl => sl.imageUrl)),
    ...(state.characterAnchors || [])
      .filter(a => a.id === 'zaric')
      .map(a => a.canonicalImageUrl || '/api/book-series/art/anchor_zaric.jpg'),
    ...(state.characterAnchors || []).map(a => a.canonicalImageUrl),
  ];

  for (const url of candidates) {
    const art = resolveArtworkFromUrl(url, bookArtDir);
    if (art) return art;
  }
  return null;
}

function renderParagraphToXhtml(block: string): string {
  const trimmed = block.trim();
  if (!trimmed) return '';
  const lines = trimmed.split('\n').map(l => l.trim()).filter(Boolean);
  // Treat multi-line short poetic stanzas with explicit line breaks
  const avgLen = lines.reduce((sum, l) => sum + l.length, 0) / Math.max(1, lines.length);
  if (lines.length >= 2 && avgLen < 68) {
    return `<p class="verse">${lines.map(escapeXml).join('<br/>')}</p>`;
  }
  return `<p class="prose">${escapeXml(lines.join(' '))}</p>`;
}

export function buildEpubBook(
  state: BookSeriesState,
  options: BookPublishOptions = {},
  bookArtDir: string = path.resolve(process.cwd(), 'data', 'book_art')
): {
  buffer: Buffer;
  filename: string;
  chapterCount: number;
  imageCount: number;
  title: string;
} {
  const bookNumber = Math.max(1, Math.round(options.bookNumber || 1));
  const chapters = selectChaptersForBook(state, bookNumber);
  if (chapters.length === 0) {
    throw new Error('No chapters with content found for this book.');
  }

  const meta = state.publishMeta || { authorName: 'Zaric Author' };
  const bookTitle = (options.title || state.currentBookTitle || `Book ${bookNumber}`).trim();
  const subtitle = (options.subtitle ?? meta.subtitle ?? state.seriesTitle ?? '').trim();
  const authorName = (options.authorName || meta.authorName || 'Author').trim();
  const publisherName = (options.publisherName ?? meta.publisherName ?? 'Independent Press').trim();
  const description = (options.description ?? meta.description ?? state.seriesPremise ?? '').trim();
  const isbn = (options.isbn ?? meta.isbn ?? '').trim();
  const language = (options.language || meta.language || 'en').trim() || 'en';
  const copyrightYear = (options.copyrightYear || meta.copyrightYear || String(new Date().getFullYear())).trim();
  const dedication = (options.dedication ?? meta.dedication ?? '').trim();
  const bookUuid = isbn ? `urn:isbn:${isbn.replace(/[^0-9Xx-]/g, '')}` : `urn:uuid:${crypto.randomUUID()}`;
  const modifiedIso = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');

  const entries: Array<{ name: string; content: string | Buffer }> = [];
  const manifestItems: string[] = [];
  const spineItems: string[] = [];
  let embeddedImageCount = 0;

  // 1. EPUB Spec requirement: mimetype must be the first entry, stored uncompressed (method 0)
  entries.push({ name: 'mimetype', content: 'application/epub+zip' });

  // 2. META-INF/container.xml
  entries.push({
    name: 'META-INF/container.xml',
    content: `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>
`,
  });

  // 3. CSS stylesheet
  entries.push({
    name: 'OEBPS/styles/book.css',
    content: `body {
  font-family: Georgia, "Times New Roman", serif;
  line-height: 1.6;
  margin: 5%;
  color: #18181b;
}
h1, h2, h3 {
  font-family: Georgia, "Times New Roman", serif;
  font-weight: 700;
  line-height: 1.25;
  page-break-after: avoid;
}
.eyebrow {
  font-size: 0.78em;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: #92400e;
  margin-bottom: 0.5em;
}
.chapter-header {
  text-align: center;
  margin: 1.8em 0 1.6em 0;
  padding-bottom: 0.8em;
  border-bottom: 1px solid #d4d4d8;
}
.chapter-title {
  font-size: 1.55em;
  margin: 0.2em 0;
}
.pov-note {
  font-size: 0.82em;
  font-style: italic;
  color: #52525b;
  margin-top: 0.3em;
}
p.prose {
  margin: 0 0 0.85em 0;
  text-indent: 1.25em;
  text-align: justify;
}
p.verse {
  margin: 0.85em 0 1.15em 0.6em;
  text-indent: 0;
  font-style: normal;
}
figure.illustration {
  margin: 1.5em auto;
  text-align: center;
  page-break-inside: avoid;
}
figure.illustration img {
  max-width: 100%;
  height: auto;
  border-radius: 4px;
}
figure.illustration figcaption {
  font-size: 0.82em;
  font-style: italic;
  color: #52525b;
  margin-top: 0.45em;
}
.title-page {
  text-align: center;
  margin-top: 18%;
}
.title-page h1 {
  font-size: 2.1em;
  margin-bottom: 0.35em;
}
.title-page .subtitle {
  font-size: 1.1em;
  font-style: italic;
  color: #52525b;
  margin-bottom: 1.6em;
}
.title-page .author {
  font-size: 1.15em;
  font-weight: 600;
  margin-top: 2em;
}
.title-page .publisher {
  font-size: 0.9em;
  color: #52525b;
  margin-top: 3em;
}
.copyright-page {
  font-size: 0.85em;
  color: #3f3f46;
  margin-top: 25%;
}
.dedication {
  font-style: italic;
  text-align: center;
  margin: 2.5em auto;
  max-width: 80%;
}
.cover-wrap {
  text-align: center;
  margin: 0;
  padding: 0;
}
.cover-wrap img {
  max-width: 100%;
  max-height: 98vh;
  height: auto;
}
nav#toc ol {
  list-style-type: none;
  padding-left: 0;
}
nav#toc li {
  margin: 0.5em 0;
}
nav#toc a {
  text-decoration: none;
  color: #18181b;
}
`,
  });
  manifestItems.push('<item id="book-css" href="styles/book.css" media-type="text/css"/>');

  // 4. Optional Cover Image + Cover XHTML
  const coverArt = resolveCoverArt(state, chapters, options, bookArtDir);
  let hasCoverMeta = false;
  if (coverArt) {
    const coverHref = `images/cover.${coverArt.ext}`;
    entries.push({ name: `OEBPS/${coverHref}`, content: coverArt.buffer });
    manifestItems.push(
      `<item id="cover-image" href="${coverHref}" media-type="${coverArt.mimeType}" properties="cover-image"/>`
    );
    entries.push({
      name: 'OEBPS/cover.xhtml',
      content: `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${escapeXml(language)}">
<head>
  <meta charset="utf-8"/>
  <title>Cover</title>
  <link rel="stylesheet" type="text/css" href="styles/book.css"/>
</head>
<body>
  <div class="cover-wrap">
    <img src="${coverHref}" alt="${escapeXml(bookTitle)} Cover"/>
  </div>
</body>
</html>
`,
    });
    manifestItems.push('<item id="cover-page" href="cover.xhtml" media-type="application/xhtml+xml"/>');
    spineItems.push('<itemref idref="cover-page"/>');
    embeddedImageCount += 1;
    hasCoverMeta = true;
  }

  // 5. Title & Copyright Page
  entries.push({
    name: 'OEBPS/title.xhtml',
    content: `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${escapeXml(language)}">
<head>
  <meta charset="utf-8"/>
  <title>${escapeXml(bookTitle)}</title>
  <link rel="stylesheet" type="text/css" href="styles/book.css"/>
</head>
<body>
  <section class="title-page" epub:type="titlepage">
    <div class="eyebrow">${escapeXml(state.seriesTitle || 'Book Series')}</div>
    <h1>${escapeXml(bookTitle)}</h1>
    ${subtitle ? `<p class="subtitle">${escapeXml(subtitle)}</p>` : ''}
    <p class="author">By ${escapeXml(authorName)}</p>
    <p class="publisher">${escapeXml(publisherName)}</p>
  </section>
  ${dedication ? `<section class="dedication" epub:type="dedication"><p>${escapeXml(dedication)}</p></section>` : ''}
  <section class="copyright-page" epub:type="copyright-page">
    <p>Copyright © ${escapeXml(copyrightYear)} ${escapeXml(authorName)}. All rights reserved.</p>
    <p>Published by ${escapeXml(publisherName)}.</p>
    ${isbn ? `<p>ISBN: ${escapeXml(isbn)}</p>` : ''}
    ${description ? `<p>${escapeXml(description)}</p>` : ''}
  </section>
</body>
</html>
`,
  });
  manifestItems.push('<item id="title-page" href="title.xhtml" media-type="application/xhtml+xml"/>');
  spineItems.push('<itemref idref="title-page"/>');

  // 6. Chapter XHTML files + embedded chapter illustrations
  const navEntries: Array<{ id: string; href: string; label: string }> = [];
  const usedImageNames = new Set<string>();

  for (let idx = 0; idx < chapters.length; idx++) {
    const ch = chapters[idx];
    const chFile = `chapter_${String(idx + 1).padStart(3, '0')}.xhtml`;
    const chId = `ch-${idx + 1}`;
    const pages = paginateForPublish(ch.content);

    const slotsByPage = new Map<number, BookIllustrationSlot[]>();
    const renderedSlots = (ch.illustrations || []).filter(sl => Boolean(sl.imageUrl));
    for (const slot of renderedSlots) {
      const targetPage = Math.max(1, Math.min(Math.max(1, pages.length), slot.afterPage || 1));
      const list = slotsByPage.get(targetPage) || [];
      list.push(slot);
      slotsByPage.set(targetPage, list);
    }

    const bodyParts: string[] = [];
    for (const pg of pages) {
      const blocks = pg.text.split(/\n{2,}/).filter(b => b.trim());
      for (const blk of blocks) {
        bodyParts.push(renderParagraphToXhtml(blk));
      }
      const pageSlots = slotsByPage.get(pg.pageNumber) || [];
      for (let sIdx = 0; sIdx < pageSlots.length; sIdx++) {
        const slot = pageSlots[sIdx];
        const art = resolveArtworkFromUrl(slot.imageUrl, bookArtDir);
        if (!art) continue;
        let imgName = `ch${ch.chapterNumber}_p${pg.pageNumber}_${sIdx + 1}.${art.ext}`;
        while (usedImageNames.has(imgName)) {
          imgName = `ch${ch.chapterNumber}_p${pg.pageNumber}_${usedImageNames.size + 1}.${art.ext}`;
        }
        usedImageNames.add(imgName);
        const imgHref = `images/${imgName}`;
        entries.push({ name: `OEBPS/${imgHref}`, content: art.buffer });
        manifestItems.push(
          `<item id="img-${sanitizeFilename(imgName)}" href="${imgHref}" media-type="${art.mimeType}"/>`
        );
        embeddedImageCount += 1;

        bodyParts.push(`<figure class="illustration">
  <img src="${imgHref}" alt="${escapeXml(slot.title || ch.title)}"/>
  ${slot.caption || slot.title ? `<figcaption>${escapeXml(slot.caption || slot.title)}</figcaption>` : ''}
</figure>`);
      }
    }

    const chapterXhtml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${escapeXml(language)}">
<head>
  <meta charset="utf-8"/>
  <title>Chapter ${ch.chapterNumber}: ${escapeXml(ch.title)}</title>
  <link rel="stylesheet" type="text/css" href="styles/book.css"/>
</head>
<body>
  <section epub:type="chapter">
    <header class="chapter-header">
      <div class="eyebrow">Chapter ${ch.chapterNumber}${ch.partLabel ? ` · ${escapeXml(ch.partLabel)}` : ''}</div>
      <h2 class="chapter-title">${escapeXml(ch.title)}</h2>
      ${ch.povCharacter ? `<div class="pov-note">POV: ${escapeXml(ch.povCharacter)}</div>` : ''}
    </header>
    ${bodyParts.join('\n    ')}
  </section>
</body>
</html>
`;

    entries.push({ name: `OEBPS/${chFile}`, content: chapterXhtml });
    manifestItems.push(`<item id="${chId}" href="${chFile}" media-type="application/xhtml+xml"/>`);
    spineItems.push(`<itemref idref="${chId}"/>`);
    navEntries.push({
      id: chId,
      href: chFile,
      label: `Chapter ${ch.chapterNumber}: ${ch.title}`,
    });
  }

  // 7. EPUB 3 Navigation Document (nav.xhtml)
  const navLi = navEntries
    .map(n => `      <li><a href="${escapeXml(n.href)}">${escapeXml(n.label)}</a></li>`)
    .join('\n');
  entries.push({
    name: 'OEBPS/nav.xhtml',
    content: `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${escapeXml(language)}">
<head>
  <meta charset="utf-8"/>
  <title>Table of Contents</title>
  <link rel="stylesheet" type="text/css" href="styles/book.css"/>
</head>
<body>
  <nav epub:type="toc" id="toc">
    <h1>Table of Contents</h1>
    <ol>
      <li><a href="title.xhtml">Title &amp; Copyright</a></li>
${navLi}
    </ol>
  </nav>
</body>
</html>
`,
  });
  manifestItems.push('<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>');
  // Insert TOC after title page in spine
  spineItems.splice(hasCoverMeta ? 2 : 1, 0, '<itemref idref="nav"/>');

  // 8. Legacy EPUB 2 NCX for broad store/reader compatibility
  const ncxNavPoints = [
    { id: 'title-page', href: 'title.xhtml', label: 'Title & Copyright', order: 1 },
    ...navEntries.map((n, idx) => ({ id: n.id, href: n.href, label: n.label, order: idx + 2 })),
  ]
    .map(
      pt => `    <navPoint id="navPoint-${pt.order}" playOrder="${pt.order}">
      <navLabel><text>${escapeXml(pt.label)}</text></navLabel>
      <content src="${escapeXml(pt.href)}"/>
    </navPoint>`
    )
    .join('\n');

  entries.push({
    name: 'OEBPS/toc.ncx',
    content: `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head>
    <meta name="dtb:uid" content="${escapeXml(bookUuid)}"/>
    <meta name="dtb:depth" content="1"/>
    <meta name="dtb:totalPageCount" content="0"/>
    <meta name="dtb:maxPageNumber" content="0"/>
  </head>
  <docTitle><text>${escapeXml(bookTitle)}</text></docTitle>
  <navMap>
${ncxNavPoints}
  </navMap>
</ncx>
`,
  });
  manifestItems.push('<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>');

  // 9. OPF Package Document (content.opf)
  entries.push({
    name: 'OEBPS/content.opf',
    content: `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="BookId" xml:lang="${escapeXml(language)}">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf">
    <dc:identifier id="BookId">${escapeXml(bookUuid)}</dc:identifier>
    <dc:title>${escapeXml(bookTitle)}</dc:title>
    <dc:creator>${escapeXml(authorName)}</dc:creator>
    <dc:language>${escapeXml(language)}</dc:language>
    <dc:publisher>${escapeXml(publisherName)}</dc:publisher>
    ${description ? `<dc:description>${escapeXml(description)}</dc:description>` : ''}
    <meta property="dcterms:modified">${modifiedIso}</meta>
    ${hasCoverMeta ? '<meta name="cover" content="cover-image"/>' : ''}
  </metadata>
  <manifest>
    ${manifestItems.join('\n    ')}
  </manifest>
  <spine toc="ncx">
    ${spineItems.join('\n    ')}
  </spine>
</package>
`,
  });

  const buffer = buildZipBuffer(entries);
  return {
    buffer,
    filename: `${sanitizeFilename(bookTitle, 'book')}.epub`,
    chapterCount: chapters.length,
    imageCount: embeddedImageCount,
    title: bookTitle,
  };
}

export async function buildPdfBook(
  state: BookSeriesState,
  options: BookPublishOptions = {},
  bookArtDir: string = path.resolve(process.cwd(), 'data', 'book_art')
): Promise<{
  buffer: Buffer;
  filename: string;
  chapterCount: number;
  imageCount: number;
  pageCount: number;
  title: string;
}> {
  const bookNumber = Math.max(1, Math.round(options.bookNumber || 1));
  const chapters = selectChaptersForBook(state, bookNumber);
  if (chapters.length === 0) {
    throw new Error('No chapters with content found for this book.');
  }

  const meta = state.publishMeta || { authorName: 'Zaric Author' };
  const bookTitle = (options.title || state.currentBookTitle || `Book ${bookNumber}`).trim();
  const subtitle = (options.subtitle ?? meta.subtitle ?? state.seriesTitle ?? '').trim();
  const authorName = (options.authorName || meta.authorName || 'Author').trim();
  const publisherName = (options.publisherName ?? meta.publisherName ?? 'Independent Press').trim();
  const description = (options.description ?? meta.description ?? state.seriesPremise ?? '').trim();
  const isbn = (options.isbn ?? meta.isbn ?? '').trim();
  const copyrightYear = (options.copyrightYear || meta.copyrightYear || String(new Date().getFullYear())).trim();
  const dedication = (options.dedication ?? meta.dedication ?? '').trim();
  const trimSize = options.trimSize || meta.trimSize || '6x9';

  const sizeMap: Record<'6x9' | '5.5x8.5' | 'letter', [number, number]> = {
    '6x9': [432, 648],
    '5.5x8.5': [396, 612],
    letter: [612, 792],
  };
  const [pageWidth, pageHeight] = sizeMap[trimSize] || sizeMap['6x9'];
  const marginX = trimSize === 'letter' ? 60 : 48;
  const marginTop = 52;
  const marginBottom = 52;
  const contentWidth = pageWidth - marginX * 2;

  const doc = new PDFDocument({
    size: [pageWidth, pageHeight],
    margins: { top: marginTop, bottom: marginBottom, left: marginX, right: marginX },
    bufferPages: true,
    info: {
      Title: bookTitle,
      Author: authorName,
      Subject: subtitle || state.seriesTitle || 'Illustrated Book',
      Creator: 'Zaric Saga Studio',
    },
  });

  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));

  const coverArt = resolveCoverArt(state, chapters, options, bookArtDir);
  let embeddedImageCount = 0;

  // Helper to embed image safely (PDFKit natively supports JPEG & PNG)
  const embedImageCentered = (
    art: ResolvedArtwork | null,
    x: number,
    y: number,
    maxW: number,
    maxH: number
  ): number => {
    if (!art || art.ext === 'webp' || art.ext === 'svg') return 0;
    try {
      const opened = (doc as any).openImage(art.buffer);
      if (!opened || !opened.width || !opened.height) return 0;
      const scale = Math.min(maxW / opened.width, maxH / opened.height, 1);
      const drawW = opened.width * scale;
      const drawH = opened.height * scale;
      const drawX = x + (maxW - drawW) / 2;
      doc.image(art.buffer, drawX, y, { width: drawW, height: drawH });
      embeddedImageCount += 1;
      return drawH;
    } catch {
      return 0;
    }
  };

  // Page 0: Cover Page
  doc.rect(0, 0, pageWidth, pageHeight).fill('#0b0a14');
  doc
    .lineWidth(1.5)
    .strokeColor('#d97706')
    .rect(20, 20, pageWidth - 40, pageHeight - 40)
    .stroke();

  if (subtitle) {
    doc
      .fillColor('#fbbf24')
      .font('Helvetica-Bold')
      .fontSize(9)
      .text(subtitle.toUpperCase(), marginX, 42, {
        width: contentWidth,
        align: 'center',
        characterSpacing: 1.5,
      });
  }

  doc
    .fillColor('#f8fafc')
    .font('Times-Bold')
    .fontSize(trimSize === '5.5x8.5' ? 22 : 26)
    .text(bookTitle, marginX, 64, {
      width: contentWidth,
      align: 'center',
    });

  const coverArtTop = Math.max(doc.y + 18, 138);
  const maxCoverArtHeight = pageHeight - coverArtTop - 92;
  if (coverArt && maxCoverArtHeight > 120) {
    embedImageCentered(coverArt, marginX, coverArtTop, contentWidth, maxCoverArtHeight);
  }

  doc
    .fillColor('#fde68a')
    .font('Times-Roman')
    .fontSize(13)
    .text(`By ${authorName}`, marginX, pageHeight - 68, {
      width: contentWidth,
      align: 'center',
      lineBreak: false,
    });

  // Page 1: Interior Title Page
  doc.addPage();
  doc.fillColor('#78350f').font('Helvetica-Bold').fontSize(9).text(
    (state.seriesTitle || 'ILLUSTRATED EDITION').toUpperCase(),
    marginX,
    pageHeight * 0.22,
    { width: contentWidth, align: 'center', characterSpacing: 1.4 }
  );
  doc
    .fillColor('#111827')
    .font('Times-Bold')
    .fontSize(trimSize === '5.5x8.5' ? 21 : 25)
    .text(bookTitle, marginX, pageHeight * 0.28, { width: contentWidth, align: 'center' });
  if (subtitle) {
    doc
      .fillColor('#4b5563')
      .font('Times-Italic')
      .fontSize(12)
      .text(subtitle, marginX, doc.y + 10, { width: contentWidth, align: 'center' });
  }
  doc
    .fillColor('#1f2937')
    .font('Times-Roman')
    .fontSize(13)
    .text(`By ${authorName}`, marginX, pageHeight * 0.56, { width: contentWidth, align: 'center' });
  doc
    .fillColor('#6b7280')
    .font('Times-Roman')
    .fontSize(10)
    .text(publisherName, marginX, pageHeight - 90, {
      width: contentWidth,
      align: 'center',
      lineBreak: false,
    });

  // Page 2: Copyright & Dedication Page
  doc.addPage();
  let cy = pageHeight * 0.25;
  if (dedication) {
    doc
      .fillColor('#374151')
      .font('Times-Italic')
      .fontSize(11)
      .text(dedication, marginX + 20, cy, { width: contentWidth - 40, align: 'center' });
    cy = doc.y + 42;
  }
  const copyrightTop = Math.max(cy, pageHeight * 0.58);
  doc.fillColor('#374151').font('Times-Roman').fontSize(9.5).text(bookTitle, marginX, copyrightTop);
  doc.moveDown(0.35);
  doc.text(`Copyright © ${copyrightYear} ${authorName}. All rights reserved.`);
  doc.moveDown(0.35);
  doc.text(`Published by ${publisherName}.`);
  if (isbn) {
    doc.moveDown(0.35);
    doc.text(`ISBN: ${isbn}`);
  }
  if (description) {
    doc.moveDown(0.8);
    doc.fillColor('#4b5563').fontSize(9).text(description, { width: contentWidth });
  }

  // Page 3+: Reserve Table of Contents page(s)
  const tocStartPageIndex = doc.bufferedPageRange().count;
  const rowsPerTocPage = Math.max(12, Math.floor((pageHeight - marginTop - marginBottom - 64) / 20));
  const tocPageCount = Math.max(1, Math.ceil(chapters.length / rowsPerTocPage));
  for (let t = 0; t < tocPageCount; t++) {
    doc.addPage();
    if (t === 0) {
      doc
        .fillColor('#111827')
        .font('Times-Bold')
        .fontSize(16)
        .text('Table of Contents', marginX, marginTop, { width: contentWidth, align: 'center' });
      doc
        .strokeColor('#d97706')
        .lineWidth(0.75)
        .moveTo(pageWidth / 2 - 40, doc.y + 8)
        .lineTo(pageWidth / 2 + 40, doc.y + 8)
        .stroke();
    }
  }

  const tocRecords: Array<{
    chapterNumber: number;
    title: string;
    startPageNumber: number;
  }> = [];

  const bodyFontSize = trimSize === '5.5x8.5' ? 10 : 10.75;
  const bodyLineGap = 3.5;

  // Render Chapters & Embedded Illustrations
  for (const ch of chapters) {
    doc.addPage();
    const startPageNumber = doc.bufferedPageRange().count;
    tocRecords.push({
      chapterNumber: ch.chapterNumber,
      title: ch.title,
      startPageNumber,
    });

    doc
      .fillColor('#92400e')
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .text(
        `CHAPTER ${ch.chapterNumber}${ch.partLabel ? `  ·  ${ch.partLabel.toUpperCase()}` : ''}`,
        marginX,
        marginTop + 6,
        { width: contentWidth, align: 'center', characterSpacing: 1.2 }
      );

    doc
      .fillColor('#111827')
      .font('Times-Bold')
      .fontSize(trimSize === '5.5x8.5' ? 16 : 18)
      .text(ch.title, marginX, doc.y + 4, { width: contentWidth, align: 'center' });

    if (ch.povCharacter) {
      doc
        .fillColor('#6b7280')
        .font('Times-Italic')
        .fontSize(9.5)
        .text(`POV: ${ch.povCharacter}`, marginX, doc.y + 3, { width: contentWidth, align: 'center' });
    }

    const ruleY = doc.y + 10;
    doc
      .strokeColor('#d4d4d8')
      .lineWidth(0.6)
      .moveTo(marginX + contentWidth * 0.25, ruleY)
      .lineTo(marginX + contentWidth * 0.75, ruleY)
      .stroke();
    doc.y = ruleY + 18;

    const pages = paginateForPublish(ch.content);
    const slotsByPage = new Map<number, BookIllustrationSlot[]>();
    for (const slot of ch.illustrations || []) {
      if (!slot.imageUrl) continue;
      const targetPage = Math.max(1, Math.min(Math.max(1, pages.length), slot.afterPage || 1));
      const list = slotsByPage.get(targetPage) || [];
      list.push(slot);
      slotsByPage.set(targetPage, list);
    }

    for (const pg of pages) {
      const blocks = pg.text.split(/\n{2,}/).map(b => b.trim()).filter(Boolean);
      for (const blk of blocks) {
        if (doc.y > pageHeight - marginBottom - 40) {
          doc.addPage();
          doc.y = marginTop + 14;
        }
        const lines = blk.split('\n').map(l => l.trim()).filter(Boolean);
        const avgLen = lines.reduce((sum, l) => sum + l.length, 0) / Math.max(1, lines.length);
        const isVerse = lines.length >= 2 && avgLen < 68;

        doc.fillColor('#1f2937').font('Times-Roman').fontSize(bodyFontSize);
        if (isVerse) {
          doc.text(lines.join('\n'), marginX + 16, doc.y, {
            width: contentWidth - 32,
            align: 'left',
            lineGap: bodyLineGap,
          });
          doc.moveDown(0.6);
        } else {
          doc.text(lines.join(' '), marginX, doc.y, {
            width: contentWidth,
            align: 'justify',
            indent: 16,
            lineGap: bodyLineGap,
          });
          doc.moveDown(0.45);
        }
      }

      const pageSlots = slotsByPage.get(pg.pageNumber) || [];
      for (const slot of pageSlots) {
        const art = resolveArtworkFromUrl(slot.imageUrl, bookArtDir);
        if (!art || art.ext === 'webp') continue;
        const maxArtH = Math.min(250, pageHeight - marginTop - marginBottom - 60);
        if (doc.y + 180 > pageHeight - marginBottom) {
          doc.addPage();
          doc.y = marginTop + 14;
        } else {
          doc.y += 8;
        }
        const drawnH = embedImageCentered(art, marginX, doc.y, contentWidth, maxArtH);
        if (drawnH > 0) {
          doc.y += drawnH + 6;
          if (slot.caption || slot.title) {
            doc
              .fillColor('#52525b')
              .font('Times-Italic')
              .fontSize(8.5)
              .text(slot.caption || slot.title, marginX, doc.y, {
                width: contentWidth,
                align: 'center',
              });
          }
          doc.moveDown(0.9);
        }
      }
    }
  }

  // Fill in Table of Contents with exact chapter start page numbers
  for (let i = 0; i < tocRecords.length; i++) {
    const rec = tocRecords[i];
    const tocPageOffset = Math.floor(i / rowsPerTocPage);
    const rowOnPage = i % rowsPerTocPage;
    doc.switchToPage(tocStartPageIndex + tocPageOffset);
    const rowY = (tocPageOffset === 0 ? marginTop + 44 : marginTop + 12) + rowOnPage * 20;

    const label = `Ch. ${rec.chapterNumber} · ${rec.title}`.slice(0, 58);
    doc
      .fillColor('#1f2937')
      .font('Times-Roman')
      .fontSize(10.5)
      .text(label, marginX, rowY, {
        width: contentWidth - 42,
        lineBreak: false,
      });
    doc
      .fillColor('#6b7280')
      .font('Times-Roman')
      .fontSize(10.5)
      .text(String(rec.startPageNumber), marginX, rowY, {
        width: contentWidth,
        align: 'right',
        lineBreak: false,
      });
  }

  // Add subtle running headers & page numbers across interior content pages
  const range = doc.bufferedPageRange();
  const firstChapterPageIdx = tocStartPageIndex + tocPageCount;
  for (let p = 1; p < range.count; p++) {
    if (p < firstChapterPageIdx) continue;
    doc.switchToPage(p);
    doc
      .fillColor('#9ca3af')
      .font('Times-Italic')
      .fontSize(8)
      .text(bookTitle, marginX, 28, {
        width: contentWidth,
        align: 'center',
        lineBreak: false,
      });
    doc
      .fillColor('#6b7280')
      .font('Times-Roman')
      .fontSize(9)
      .text(String(p + 1), marginX, pageHeight - 34, {
        width: contentWidth,
        align: 'center',
        lineBreak: false,
      });
  }

  const buffer = await new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.end();
  });

  return {
    buffer,
    filename: `${sanitizeFilename(bookTitle, 'book')}.pdf`,
    chapterCount: chapters.length,
    imageCount: embeddedImageCount,
    pageCount: range.count,
    title: bookTitle,
  };
}
