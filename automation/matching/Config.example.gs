/** Публичный пример без приватных ID. Настройки читаются из Script Properties. */
var UirenConfig = (function () {
  'use strict';
  function integer(value, fallback, min, max, label) {
    var result = value === null || value === undefined || value === '' ? fallback : Number(value);
    if (!Number.isInteger(result) || result < min || result > max) throw new Error('CONFIG: проверьте ' + label + '.');
    return result;
  }
  function mapping(value, name) {
    if (!value) return {};
    try { var parsed = JSON.parse(value); if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object') throw new Error(); return parsed; }
    catch (error) { throw new Error('CONFIG: ' + name + ' должен быть JSON-объектом сопоставлений.'); }
  }
  function get() {
    var p = PropertiesService.getScriptProperties().getProperties();
    return {
      childrenSpreadsheetId: UirenUtil.text(p.UIREN_CHILDREN_SPREADSHEET_ID),
      volunteersSpreadsheetId: UirenUtil.text(p.UIREN_VOLUNTEERS_SPREADSHEET_ID),
      targetSpreadsheetId: UirenUtil.text(p.UIREN_TARGET_SPREADSHEET_ID),
      originalXlsxId: UirenUtil.text(p.UIREN_ORIGINAL_PARENTS_XLSX_ID),
      timezone: 'Asia/Qyzylorda', timezoneOffsetMinutes: 300,
      children: { sheetName: UirenUtil.text(p.UIREN_CHILDREN_SHEET_NAME), headerRow: integer(p.UIREN_CHILDREN_HEADER_ROW, 1, 1, 100, 'строку заголовков родительской базы'), headerOverrides: mapping(p.UIREN_CHILDREN_HEADER_OVERRIDES, 'UIREN_CHILDREN_HEADER_OVERRIDES') },
      volunteers: { sheetName: UirenUtil.text(p.UIREN_VOLUNTEERS_SHEET_NAME), headerRow: integer(p.UIREN_VOLUNTEERS_HEADER_ROW, 1, 1, 100, 'строку заголовков волонтёров'), headerOverrides: mapping(p.UIREN_VOLUNTEERS_HEADER_OVERRIDES, 'UIREN_VOLUNTEERS_HEADER_OVERRIDES') },
      compactBackupCount: integer(p.UIREN_COMPACT_BACKUP_COUNT, 3, 1, 20, 'число кратких запасных вариантов'),
      syncIntervalHours: integer(p.UIREN_SYNC_INTERVAL_HOURS, 6, 1, 12, 'интервал обновления'),
      adminEmails: UirenUtil.text(p.UIREN_ADMIN_EMAILS).split(/[;,\s]+/).filter(Boolean),
      subjectAliases: mapping(p.UIREN_SUBJECT_ALIASES, 'UIREN_SUBJECT_ALIASES'),
      now: new Date().toISOString()
    };
  }
  function validate(config, options) {
    options = options || {};
    var names = options.sourcesRequired === false ? ['targetSpreadsheetId'] : ['childrenSpreadsheetId', 'volunteersSpreadsheetId', 'targetSpreadsheetId'];
    names.forEach(function (field) { if (!/^[a-zA-Z0-9_-]{20,}$/.test(config[field] || '')) throw new Error('CONFIG: заполните ' + field + ' в свойствах скрипта. Используйте только ID, не URL.'); });
    if (config.childrenSpreadsheetId && config.originalXlsxId && config.childrenSpreadsheetId === config.originalXlsxId) throw new Error('CONFIG: родительская база ещё указывает на исходный XLSX. Преобразуйте файл в Google Sheets и укажите новый ID.');
    var values = ['childrenSpreadsheetId', 'volunteersSpreadsheetId', 'targetSpreadsheetId'].map(function (f) { return config[f]; }).filter(Boolean);
    if (values.some(function (v, i) { return values.indexOf(v) !== i; })) throw new Error('CONFIG: таблицы источников и назначения должны быть разными файлами.');
    if ([1, 2, 4, 6, 8, 12].indexOf(config.syncIntervalHours) < 0) throw new Error('CONFIG: интервал таймера — 1, 2, 4, 6, 8 или 12 часов.');
    return config;
  }
  return { get: get, validate: validate };
}());

/** Отредактируйте placeholders или используйте приватный Config.local.gs. */
function configureUirenExample() {
  var values = {
    UIREN_CHILDREN_SPREADSHEET_ID: 'REPLACE_WITH_CONVERTED_GOOGLE_SHEETS_ID',
    UIREN_VOLUNTEERS_SPREADSHEET_ID: 'REPLACE_WITH_VOLUNTEER_SPREADSHEET_ID',
    UIREN_TARGET_SPREADSHEET_ID: 'REPLACE_WITH_TARGET_SPREADSHEET_ID'
  };
  if (Object.keys(values).some(function (key) { return values[key].indexOf('REPLACE_') === 0; })) throw new Error('Сначала заполните три ID или запустите configureUirenLocal из приватного файла.');
  PropertiesService.getScriptProperties().setProperties(values, false);
}
