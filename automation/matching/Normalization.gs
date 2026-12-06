/** Нормализация значений анкет. Не читает таблицы и не отправляет данные. */
var UirenNormalize = (function () {
  'use strict';
  function text(value) { return value === null || value === undefined ? '' : String(value).normalize('NFKC').trim().replace(/[\t\u00a0 ]+/g, ' '); }
  function key(value) { return text(value).toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/["'«»“”]/g, '').replace(/\s+/g, ' ').trim(); }
  function header(value) { return key(value).replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\s+/g, ' ').trim(); }
  function unique(values) { return values.filter(function (value, index) { return values.indexOf(value) === index; }); }
  var subjectsMap = {};
  function aliases(code, values) { values.forEach(function (value) { subjectsMap[key(value)] = code; }); }
  aliases('ENGLISH', ['english', 'english language', 'английский', 'английский язык', 'ағылшын', 'ағылшын тілі']);
  aliases('RUSSIAN', ['russian', 'russian language', 'русский', 'русский язык', 'орыс тілі', 'орыс']);
  aliases('KAZAKH', ['kazakh', 'kazakh language', 'казахский', 'казахский язык', 'казах тілі', 'қазақ тілі', 'қазақша']);
  aliases('MATH', ['math', 'mathematics', 'математика']);
  aliases('PHYSICS', ['physics', 'физика']);
  aliases('BIOLOGY', ['biology', 'биология']);
  aliases('GEOGRAPHY', ['geography', 'география']);
  aliases('ICT', ['ict', 'it', 'computer science', 'informatics', 'информатика', 'ақпараттық технологиялар']);
  aliases('CHEMISTRY', ['chemistry', 'химия']);
  aliases('KAZAKH_HISTORY', ['kazakh history', 'history of kazakhstan', 'история казахстана', 'қазақстан тарихы', 'казахстан тарихы']);
  aliases('WORLD_HISTORY', ['world history', 'всемирная история', 'дүниежүзі тарихы', 'дүние жүзі тарихы']);
  aliases('HISTORY', ['history', 'история', 'тарих']);
  aliases('CHESS', ['chess', 'шахматы', 'шахмат']);
  aliases('ART', ['art', 'arts', 'рисование', 'сурет салу', 'бейнелеу өнері']);
  aliases('LOGIC', ['logic', 'логика']);
  var languageMap = {};
  [['RU', ['ru', 'русский', 'русский язык', 'орыс тілі', 'орыс', 'орысша', 'russian']], ['KZ', ['kz', 'kk', 'казахский', 'казахский язык', 'казах тілі', 'қазақ тілі', 'қазақша', 'kazakh']], ['ANY', ['any', 'не имеет значения', 'маңызды емес', 'неважно', 'не важно', 'без разницы', 'любой', 'любой язык']]].forEach(function (group) {
    group[1].forEach(function (value) { languageMap[key(value)] = group[0]; });
  });
  function parts(value) {
    if (Array.isArray(value)) return value.reduce(function (all, part) { return all.concat(parts(part)); }, []);
    var raw = text(value);
    if (!raw) return [];
    if (raw.charAt(0) === '[') { try { var parsed = JSON.parse(raw); if (Array.isArray(parsed)) return parts(parsed); } catch (ignored) { /* Диагностируется как неизвестное значение. */ } }
    return raw.split(/[,;\n\r|/()]+|\s+и\s+|\s+және\s+/i).map(function (part) { return key(part).replace(/^\s*(?:[-•·]|\d+[.)])\s*/, '').trim(); }).filter(Boolean);
  }
  function convert(value, map, retainUnknown) {
    var result = [], unknown = [];
    parts(value).forEach(function (part) {
      var code = map[part] || (Object.prototype.hasOwnProperty.call(map, key(part)) ? map[key(part)] : '');
      if (code) result.push(code);
      else { unknown.push(part); if (retainUnknown) result.push('UNKNOWN:' + part); }
    });
    return { values: unique(result), unknown: unique(unknown) };
  }
  function subjects(value, customAliases) {
    var map = Object.assign({}, subjectsMap);
    Object.keys(customAliases || {}).forEach(function (alias) {
      var code = text(customAliases[alias]).toUpperCase();
      if (!/^[A-Z][A-Z0-9_]*$/.test(code)) throw new Error('INVALID_SUBJECT_ALIAS: код дополнительного предмета должен состоять из латинских букв, цифр и _.');
      map[key(alias)] = code;
    });
    return convert(value, map, true);
  }
  function languages(value) { return convert(value, languageMap, false); }
  function email(value) { var result = key(value); return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result) ? result : ''; }
  function phone(value) {
    var raw = text(value);
    if (!raw || !/^[\d\s()+.\-–—]+$/.test(raw)) return '';
    var digits = raw.replace(/\D/g, '');
    if (digits.length === 11 && digits.charAt(0) === '8') digits = '7' + digits.slice(1);
    else if (digits.length === 10 && raw.charAt(0) !== '+') digits = '7' + digits;
    return digits.length >= 10 && digits.length <= 15 ? '+' + digits : '';
  }
  function yesNo(value) {
    if (value === true || value === false) return value;
    var raw = key(value);
    if (!raw) return null;
    if (/^(нет|no|жоқ|не соглас|не келіс|келіспей)/.test(raw)) return false;
    if (/^(да(?:$|[\s,.;:])|yes\b|иә(?:$|[\s,.;:])|ия(?:$|[\s,.;:])|соглас|келісем|мен келісем|я соглас)/.test(raw)) return true;
    return null;
  }
  function consent(value) { var result = yesNo(value); return result === true ? 'GRANTED' : result === false ? 'DENIED' : 'UNKNOWN'; }
  function date(value, offsetMinutes) {
    if (Object.prototype.toString.call(value) === '[object Date]') return Number.isFinite(value.getTime()) ? new Date(value.getTime()) : null;
    if (typeof value !== 'string') return null;
    var raw = text(value), offset = offsetMinutes === undefined ? 300 : Number(offsetMinutes);
    if (!Number.isFinite(offset) || offset < -840 || offset > 840) return null;
    var match = raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?)?(Z|[+-]\d{2}:?\d{2})?$/i);
    var year, month, day, hour, minute, second, milli, zone;
    if (match) { year = +match[1]; month = +match[2]; day = +match[3]; hour = +(match[4] || 0); minute = +(match[5] || 0); second = +(match[6] || 0); milli = +(match[7] || '0').padEnd(3, '0'); zone = match[8]; }
    else {
      match = raw.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})(?:[ ,T]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
      if (!match) return null;
      year = +match[3]; month = +match[2]; day = +match[1]; hour = +(match[4] || 0); minute = +(match[5] || 0); second = +(match[6] || 0); milli = 0;
    }
    if (year < 1900 || year > 2200 || month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) return null;
    var local = Date.UTC(year, month - 1, day, hour, minute, second, milli), check = new Date(local);
    if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;
    if (zone) {
      if (zone.toUpperCase() === 'Z') offset = 0;
      else { var z = zone.match(/^([+-])(\d{2}):?(\d{2})$/); if (+z[2] > 14 || +z[3] > 59 || (+z[2] === 14 && +z[3] > 0)) return null; offset = (+z[2] * 60 + +z[3]) * (z[1] === '+' ? 1 : -1); }
    }
    return new Date(local - offset * 60000);
  }
  return { text: text, key: key, header: header, subjects: subjects, languages: languages, email: email, phone: phone, yesNo: yesNo, consent: consent, date: date, unique: unique };
}());
