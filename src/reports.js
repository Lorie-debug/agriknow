'use strict';
// Builds the activity report from the database and exports it as Excel (.xlsx) or PDF.
const path = require('path');
const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');
const db = require('./db');

const day = d => new Date(d).toISOString().slice(0, 10);
const TYPE = { question: 'Question', tip: 'Tip', experience: 'Experience' };
const clip = (s, n) => { s = String(s ?? '').replace(/[\u0000-\u001f]/g, ' '); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

async function getReport() {
  const farmers = await db.query('SELECT * FROM v_farmer_stats ORDER BY joined_at DESC, id DESC');
  const posts = await db.query('SELECT * FROM v_post_stats ORDER BY created_at DESC, id DESC');
  const unanswered = await db.query('SELECT * FROM v_unanswered_questions ORDER BY created_at DESC');
  const [{ n: articles }] = await db.query('SELECT COUNT(*) AS n FROM info_articles');
  const [{ n: custom }] = await db.query('SELECT COUNT(*) AS n FROM info_articles WHERE admin_id IS NOT NULL');
  const top = [...posts].sort((a, b) => b.helpful_count - a.helpful_count)[0];
  const summary = {
    farmers: farmers.length,
    suspended: farmers.filter(f => f.status !== 'active').length,
    posts: posts.length,
    questions: posts.filter(p => p.type === 'question').length,
    tips: posts.filter(p => p.type === 'tip').length + custom,
    experiences: posts.filter(p => p.type === 'experience').length,
    comments: posts.reduce((n, p) => n + p.comment_count, 0),
    helpful: posts.reduce((n, p) => n + p.helpful_count, 0),
    unanswered: unanswered.length,
    articles,
    topPost: top && top.helpful_count > 0 ? { title: top.title, votes: top.helpful_count } : null,
  };
  return { generatedAt: new Date(), summary, farmers, posts, unanswered };
}

const summaryRows = s => [
  ['Total farmers', s.farmers], ['Suspended farmers', s.suspended],
  ['Total posts', s.posts], ['Questions', s.questions], ['Farming tips', s.tips], ['Experiences', s.experiences],
  ['Comments', s.comments], ['Helpful votes', s.helpful],
  ['Questions with no answers yet', s.unanswered], ['Farming information articles', s.articles],
  ['Most helpful post', s.topPost ? `${s.topPost.title} (${s.topPost.votes} votes)` : 'None yet'],
];

/* ---------------- Excel ---------------- */
async function toXlsx(r) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'AgriKnow'; wb.created = r.generatedAt;
  const GREEN = 'FF1E4A2A';

  const ws = wb.addWorksheet('Summary');
  ws.columns = [{ width: 36 }, { width: 46 }];
  ws.mergeCells('A1:B1'); ws.getCell('A1').value = 'AgriKnow Activity Report';
  ws.getCell('A1').font = { bold: true, size: 18, color: { argb: GREEN } };
  ws.getCell('A2').value = 'Generated'; ws.getCell('B2').value = r.generatedAt.toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
  ws.addRow([]);
  const h = ws.addRow(['Measure', 'Value']);
  h.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  h.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GREEN } }; });
  summaryRows(r.summary).forEach(row => ws.addRow(row).getCell(2).alignment = { horizontal: 'left' });

  const add = (name, cols, rows) => {
    const s = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
    s.columns = cols.map(c => ({ header: c[0], key: c[1], width: c[2] }));
    rows.forEach(x => s.addRow(x));
    s.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    s.getRow(1).eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GREEN } }; });
    s.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
  };
  add('Farmers', [['Name', 'name', 26], ['Email', 'email', 32], ['Location', 'location', 28], ['Date joined', 'joined', 14],
    ['Status', 'status', 12], ['Posts', 'posts', 8], ['Comments', 'comments', 10], ['Helpful votes received', 'helpful', 22]],
    r.farmers.map(f => ({ name: f.name, email: f.email, location: f.location, joined: day(f.joined_at), status: f.status,
      posts: f.post_count, comments: f.comment_count, helpful: f.helpful_received })));
  add('Posts', [['ID', 'id', 6], ['Date', 'date', 13], ['Type', 'type', 13], ['Title', 'title', 46], ['Author', 'author', 24], ['Helpful', 'helpful', 10], ['Comments', 'comments', 11]],
    r.posts.map(p => ({ id: p.id, date: day(p.created_at), type: TYPE[p.type], title: p.title, author: p.author, helpful: p.helpful_count, comments: p.comment_count })));
  add('Unanswered questions', [['ID', 'id', 6], ['Date', 'date', 13], ['Title', 'title', 50], ['Author', 'author', 24]],
    r.unanswered.map(p => ({ id: p.id, date: day(p.created_at), title: p.title, author: p.author })));
  return wb.xlsx.writeBuffer();
}

/* ---------------- PDF ---------------- */
function toPdf(r, out) {
  const doc = new PDFDocument({ size: 'A4', margin: 40, bufferPages: true, info: { Title: 'AgriKnow Activity Report', Author: 'AgriKnow' } });
  doc.pipe(out);
  const GREEN = '#1e4a2a', LEAF = '#3b7d3a', INK = '#23261d', MUTED = '#5d6354', TINT = '#e4eed3';
  const left = doc.page.margins.left, W = doc.page.width - left - doc.page.margins.right;

  try { doc.image(path.join(__dirname, '..', 'public', 'logo.png'), left, 34, { width: 56 }); } catch { /* logo optional */ }
  doc.fillColor(GREEN).font('Helvetica-Bold').fontSize(22).text('AgriKnow Activity Report', left + 66, 44, { lineBreak: false });
  doc.fillColor(MUTED).font('Helvetica').fontSize(10).text('Generated ' + r.generatedAt.toISOString().replace('T', ' ').slice(0, 16) + ' UTC', left + 66, 72, { lineBreak: false });
  doc.y = 108;

  const heading = t => {
    if (doc.y > doc.page.height - 120) doc.addPage();
    doc.moveDown(0.8).fillColor(GREEN).font('Helvetica-Bold').fontSize(13).text(t, left, doc.y, { width: W });
    doc.moveDown(0.4);
  };

  const table = (cols, rows) => {
    const total = cols.reduce((n, c) => n + c.w, 0), H = 20;
    const head = () => {
      const y = doc.y; let x = left;
      doc.rect(left, y, total, H).fill(GREEN);
      doc.fillColor('#fff').font('Helvetica-Bold').fontSize(9);
      cols.forEach(c => { doc.text(c.h, x + 5, y + 6, { width: c.w - 10, lineBreak: false }); x += c.w; });
      doc.y = y + H;
    };
    head();
    if (!rows.length) { doc.fillColor(MUTED).font('Helvetica-Oblique').fontSize(9).text('None.', left + 5, doc.y + 6, { lineBreak: false }); doc.y += H; return; }
    rows.forEach((row, i) => {
      if (doc.y + H > doc.page.height - 60) { doc.addPage(); head(); }
      const y = doc.y; let x = left;
      if (i % 2) doc.rect(left, y, total, H).fill('#f6f5ec');
      doc.fillColor(INK).font('Helvetica').fontSize(9);
      cols.forEach((c, j) => {
        doc.text(clip(row[j], c.max || 40), x + 5, y + 6, { width: c.w - 10, height: 12, ellipsis: true, lineBreak: false, align: c.right ? 'right' : 'left' });
        x += c.w;
      });
      doc.y = y + H;
    });
  };

  heading('Summary');
  const sum = summaryRows(r.summary);
  const cw = W / 2;
  sum.forEach((row, i) => {
    const y = doc.y;
    if (i % 2 === 0) doc.rect(left, y, W, 22).fill(TINT);
    doc.fillColor(INK).font('Helvetica').fontSize(10).text(row[0], left + 8, y + 6, { width: cw - 10, lineBreak: false });
    doc.font('Helvetica-Bold').text(clip(row[1], 60), left + cw, y + 6, { width: cw - 8, lineBreak: false });
    doc.y = y + 22;
  });

  heading(`Farmers (${r.farmers.length})`);
  table([{ h: 'Name', w: 120, max: 28 }, { h: 'Location', w: 130, max: 30 }, { h: 'Joined', w: 62 }, { h: 'Status', w: 58 },
    { h: 'Posts', w: 42, right: true }, { h: 'Comments', w: 52, right: true }, { h: 'Helpful', w: 51, right: true }],
  r.farmers.map(f => [f.name, f.location || '-', day(f.joined_at), f.status, f.post_count, f.comment_count, f.helpful_received]));

  heading(`Posts (${r.posts.length})`);
  table([{ h: 'Date', w: 62 }, { h: 'Type', w: 66 }, { h: 'Title', w: 195, max: 46 }, { h: 'Author', w: 100, max: 22 },
    { h: 'Helpful', w: 46, right: true }, { h: 'Comm.', w: 46, right: true }],
  r.posts.map(p => [day(p.created_at), TYPE[p.type], p.title, p.author, p.helpful_count, p.comment_count]));

  heading(`Questions with no answers yet (${r.unanswered.length})`);
  table([{ h: 'Date', w: 62 }, { h: 'Title', w: 300, max: 70 }, { h: 'Author', w: 153, max: 30 }],
    r.unanswered.map(p => [day(p.created_at), p.title, p.author]));

  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(i);
    const b = doc.page.margins.bottom; doc.page.margins.bottom = 0;   // allow writing in the bottom margin without adding a page
    doc.fillColor(MUTED).font('Helvetica').fontSize(8)
      .text(`AgriKnow  |  Confidential - administrators only  |  Page ${i + 1} of ${range.count}`, left, doc.page.height - 30, { width: W, align: 'center', lineBreak: false });
    doc.page.margins.bottom = b;
  }
  doc.end();
}

module.exports = { getReport, toXlsx, toPdf };
