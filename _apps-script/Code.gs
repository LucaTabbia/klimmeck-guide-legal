/**
 * Riceve le segnalazioni della pagina /segnala e le spedisce per email.
 * Si pubblica come applicazione web: «Esegui come: me», «Chi ha accesso: chiunque».
 * Domande ed etichette le decide la pagina: qui si controlla, si impagina e si spedisce.
 */

const RECIPIENT = 'klimmeckguide@gmail.com';
const SENDER_NAME = 'Segnalazioni · Guida di Klimmeck';
const TIME_ZONE = 'Europe/Rome';

const DAILY_REPORT_CAP = 60;
const MAX_REQUEST_CHARS = 16 * 1024 * 1024;
const MAX_IMAGES = 4;
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const MAX_SECTIONS = 8;
const MAX_FIELDS_PER_SECTION = 12;
const MAX_LABEL_CHARS = 120;
const MAX_VALUE_CHARS = 5000;
const MAX_SUBJECT_CHARS = 200;
const MAX_EMAIL_CHARS = 254;

const EMAIL_PATTERN = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/;
const JPEG_SIGNATURE = [0xff, 0xd8, 0xff];
const EMPTY_VALUE = '—';
const ACCEPTED = { ok: true };

function doGet() {
  return ContentService.createTextOutput('Segnalazioni della Guida di Klimmeck: attivo.');
}

function doPost(e) {
  try {
    return respond(receive(e));
  } catch (error) {
    console.error(error);
    return respond(rejected('errore'));
  }
}

/** Da lanciare una volta dall'editor: fa comparire il consenso di Google e prova la spedizione. */
function provaInvio() {
  sendReport({
    subject: '[Prova] Le segnalazioni funzionano',
    replyTo: '',
    images: [],
    sections: [
      { title: 'Prova', fields: [{ label: 'Esito', value: 'Se leggi questa mail, lo script può spedire.' }] },
    ],
  });
}

function receive(e) {
  const body = e && e.postData && e.postData.contents;
  if (!body || body.length > MAX_REQUEST_CHARS) return rejected('richiesta');

  const payload = JSON.parse(body);
  if (!payload || typeof payload !== 'object') return rejected('richiesta');
  // Campo-trappola: un bot che lo compila deve credere di avercela fatta.
  if (payload.website) return ACCEPTED;

  const report = readReport(payload);
  if (!report.subject || !hasContent(report.sections)) return rejected('incompleta');
  if (!reserveDailySlot()) return rejected('limite');

  sendReport(report);
  return ACCEPTED;
}

function rejected(reason) {
  return { ok: false, error: reason };
}

function respond(result) {
  return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
}

function readReport(payload) {
  return {
    subject: oneLine(payload.subject, MAX_SUBJECT_CHARS),
    replyTo: readEmail(payload.replyTo),
    sections: readSections(payload.sections),
    images: readImages(payload.images),
  };
}

function readSections(sections) {
  return asList(sections, MAX_SECTIONS).map((section) => ({
    title: oneLine(section && section.title, MAX_LABEL_CHARS),
    fields: asList(section && section.fields, MAX_FIELDS_PER_SECTION).map(readField),
  }));
}

function readField(field) {
  const pair = Array.isArray(field) ? field : [];
  return { label: oneLine(pair[0], MAX_LABEL_CHARS), value: text(pair[1], MAX_VALUE_CHARS) };
}

function readEmail(value) {
  const email = oneLine(value, MAX_EMAIL_CHARS);
  return EMAIL_PATTERN.test(email) ? email : '';
}

function readImages(images) {
  return asList(images, MAX_IMAGES)
    .map(decodeJpeg)
    .filter(Boolean)
    .map((bytes, index) => Utilities.newBlob(bytes, 'image/jpeg', 'screenshot-' + (index + 1) + '.jpg'));
}

function decodeJpeg(base64) {
  const maxBase64Chars = Math.ceil(MAX_IMAGE_BYTES / 3) * 4;
  if (typeof base64 !== 'string' || base64.length > maxBase64Chars) return null;
  try {
    const bytes = Utilities.base64Decode(base64);
    return isJpeg(bytes) ? bytes : null;
  } catch (error) {
    return null;
  }
}

function isJpeg(bytes) {
  return JPEG_SIGNATURE.every((expected, index) => (bytes[index] & 0xff) === expected);
}

function hasContent(sections) {
  return sections.some((section) => section.fields.some((field) => field.value));
}

function asList(value, limit) {
  return Array.isArray(value) ? value.slice(0, limit) : [];
}

function text(value, limit) {
  return typeof value === 'string' ? value.trim().slice(0, limit) : '';
}

function oneLine(value, limit) {
  return text(value, limit).replace(/\s+/g, ' ');
}

function reserveDailySlot() {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const properties = PropertiesService.getScriptProperties();
    const today = Utilities.formatDate(new Date(), TIME_ZONE, 'yyyy-MM-dd');
    const sentToday = properties.getProperty('day') === today ? Number(properties.getProperty('count')) : 0;
    if (sentToday >= DAILY_REPORT_CAP || MailApp.getRemainingDailyQuota() < 1) return false;
    properties.setProperties({ day: today, count: String(sentToday + 1) });
    return true;
  } finally {
    lock.releaseLock();
  }
}

function sendReport(report) {
  const options = { name: SENDER_NAME, htmlBody: toHtml(report), attachments: report.images };
  if (report.replyTo) options.replyTo = report.replyTo;
  MailApp.sendEmail(RECIPIENT, report.subject, toPlainText(report), options);
}

function toPlainText(report) {
  return report.sections
    .map((section) => [section.title.toUpperCase()].concat(section.fields.map(plainTextLine)).join('\n'))
    .join('\n\n');
}

function plainTextLine(field) {
  return field.label + ': ' + (field.value || EMPTY_VALUE);
}

function toHtml(report) {
  return (
    '<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#222;max-width:680px">' +
    '<p style="font-size:17px;font-weight:bold;margin:0 0 16px">' + escapeHtml(report.subject) + '</p>' +
    report.sections.map(sectionHtml).join('') +
    attachmentsNote(report.images.length) +
    '</div>'
  );
}

function sectionHtml(section) {
  return (
    '<p style="margin:20px 0 6px;padding-bottom:4px;border-bottom:1px solid #ddd;font-size:12px;' +
    'letter-spacing:.06em;text-transform:uppercase;color:#7a2e1f;font-weight:bold">' + escapeHtml(section.title) + '</p>' +
    '<table cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%">' +
    section.fields.map(fieldHtml).join('') +
    '</table>'
  );
}

function fieldHtml(field) {
  return (
    '<tr>' +
    '<td style="padding:4px 14px 4px 0;vertical-align:top;color:#666;width:170px">' + escapeHtml(field.label) + '</td>' +
    '<td style="padding:4px 0;vertical-align:top;white-space:pre-wrap">' + escapeHtml(field.value || EMPTY_VALUE) + '</td>' +
    '</tr>'
  );
}

function attachmentsNote(count) {
  if (!count) return '';
  const label = count === 1 ? '1 screenshot allegato' : count + ' screenshot allegati';
  return '<p style="margin:20px 0 0;color:#666">' + label + '.</p>';
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
