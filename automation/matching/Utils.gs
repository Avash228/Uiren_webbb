/** Общие функции. Персональные данные не отправляются за пределы Apps Script. */
var UirenUtil = (function () {
  'use strict';
  var labels = { ENGLISH: 'Английский язык', RUSSIAN: 'Русский язык', KAZAKH: 'Казахский язык', MATH: 'Математика', PHYSICS: 'Физика', BIOLOGY: 'Биология', GEOGRAPHY: 'География', ICT: 'Информатика', CHEMISTRY: 'Химия', KAZAKH_HISTORY: 'История Казахстана', WORLD_HISTORY: 'Всемирная история', HISTORY: 'История', CHESS: 'Шахматы', ART: 'Рисование', LOGIC: 'Логика' };
  function text(value) { return value === undefined || value === null ? '' : String(value).trim(); }
  function key(values) { return JSON.stringify(values); }
  function hash(value) {
    return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(value), Utilities.Charset.UTF_8)
      .map(function (byte) { return ('0' + ((byte + 256) % 256).toString(16)).slice(-2); }).join('').slice(0, 24);
  }
  function compareText(a, b) { a = text(a); b = text(b); return a < b ? -1 : a > b ? 1 : 0; }
  function dateTime(value) {
    if (Object.prototype.toString.call(value) === '[object Date]') return isFinite(value.getTime()) ? value.getTime() : Infinity;
    if (typeof value === 'number') return isFinite(value) ? value : Infinity;
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)) { var n = Date.parse(value); return isFinite(n) ? n : Infinity; }
    return Infinity;
  }
  function compareVolunteers(a, b) {
    var at = dateTime(a.registeredAt), bt = dateTime(b.registeredAt);
    return at < bt ? -1 : at > bt ? 1 : compareText(a.id, b.id);
  }
  function issue(code, entityType, entityId, field, message, severity) {
    return { severity: severity || 'ERROR', code: text(code), entityType: text(entityType), entityId: text(entityId), field: text(field), message: text(message) };
  }
  function iso(value) { var n = dateTime(value); return isFinite(n) ? new Date(n).toISOString() : ''; }
  function clone(value) {
    if (Object.prototype.toString.call(value) === '[object Date]') return new Date(value.getTime());
    if (Array.isArray(value)) return value.map(clone);
    if (value && typeof value === 'object') { var result = {}; Object.keys(value).forEach(function (k) { result[k] = clone(value[k]); }); return result; }
    return value;
  }
  function safeCell(value) {
    if (value === undefined || value === null) return '';
    if (Object.prototype.toString.call(value) === '[object Date]') return isFinite(value.getTime()) ? value : '';
    if (Array.isArray(value) || typeof value === 'object') value = JSON.stringify(value);
    if (typeof value === 'string' && /^[\s\u0000-\u001f]*[=+@-]/.test(value)) return "'" + value;
    return value;
  }
  function subjectLabel(subject) { return labels[subject] || (text(subject).indexOf('UNKNOWN:') === 0 ? 'Проверить: ' + text(subject).slice(8) : text(subject)); }
  return { text: text, key: key, hash: hash, compareText: compareText, dateTime: dateTime, compareVolunteers: compareVolunteers, issue: issue, iso: iso, clone: clone, safeCell: safeCell, subjectLabel: subjectLabel };
}());
