/** Доступ к закрытой базе. Исходные таблицы всегда читаются, но не изменяются. */
var UirenStore = (function () {
  'use strict';
  var MARKER = 'UIREN_MATCHING_V2';
  var SCHEMA = {
    Assignment_State: ['request_id', 'child_id', 'subject', 'volunteer_id', 'status', 'origin', 'language_confirmed', 'created_at', 'updated_at', 'revision', 'volunteer_snapshot_json', 'child_snapshot_json'],
    Assignment_History: ['event_id', 'operation', 'request_id', 'revision', 'created_at', 'actor_hash', 'assignment_json', 'previous_assignment_json', 'decline_delta_json'],
    Identity_Registry: ['entity', 'id', 'entry_json'],
    System_Errors: ['created_at', 'severity', 'code', 'entity_type', 'entity_id', 'field', 'message'],
    System_Meta: ['key', 'value'],
    Overrides: ['intent_id', 'request_id', 'volunteer_id', 'requested_status', 'expected_revision', 'created_at', 'status']
  };
  var MAIN = ['Назначения', 'Резерв', 'Запасные кандидаты'];

  function fail(code, message) {
    var error = new Error(code + ': ' + message);
    error.uirenSafeMessage = error.message;
    error.uirenCode = code;
    return error;
  }
  function safeError(error) {
    if (error && error.uirenSafeMessage) return error.uirenSafeMessage;
    if (error && /^(CONFIG|HEADERS|HEADER|MAPPING|IMPORT|SOURCE|STATE)[A-Z_]*:/.test(error.message || '')) return String(error.message).slice(0, 600);
    return 'SYSTEM_ERROR: операция остановлена. Проверьте конфигурацию, права доступа и структуру листов; исходные данные не изменены.';
  }
  function book(config) {
    config = config || UirenConfig.get();
    UirenConfig.validate(config, { sourcesRequired: false });
    try { return SpreadsheetApp.openById(config.targetSpreadsheetId); }
    catch (ignored) { throw fail('TARGET_UNAVAILABLE', 'Нет доступа к таблице назначения. Проверьте её ID и разрешения аккаунта.'); }
  }
  function assertBound(config) {
    var active = SpreadsheetApp.getActiveSpreadsheet();
    if (!active || active.getId() !== config.targetSpreadsheetId) throw fail('WRONG_BOUND_PROJECT', 'Откройте Apps Script через таблицу назначения. Этот проект должен быть привязан именно к ней.');
    return active;
  }
  function sheet(target, name) {
    var result = target.getSheetByName(name);
    if (!result || result.getRange('A1').getNote() !== MARKER + ':' + name) throw fail('SETUP_REQUIRED', 'Лист системы отсутствует или не распознан. Запустите setupSystem в отдельной таблице назначения.');
    return result;
  }
  function read(name, target) {
    target = target || book();
    var tab = sheet(target, name), schema = SCHEMA[name];
    if (!schema) throw fail('UNKNOWN_TECHNICAL_SHEET', 'Неизвестный служебный лист.');
    var headers = tab.getRange(1, 1, 1, schema.length).getValues()[0];
    if (schema.some(function (key, i) { return headers[i] !== key; })) throw fail('STATE_SCHEMA_CHANGED', 'Заголовки служебного листа изменены. Восстановите их из резервной копии; не запускайте сброс базы.');
    if (tab.getLastRow() < 2) return [];
    return tab.getRange(2, 1, tab.getLastRow() - 1, schema.length).getValues().filter(function (row) {
      return row.some(function (value) { return value !== ''; });
    }).map(function (row) {
      var value = {};
      schema.forEach(function (key, i) { value[key] = row[i]; });
      return value;
    });
  }
  function write(name, records, target) {
    target = target || book();
    var tab = sheet(target, name), schema = SCHEMA[name], last = tab.getLastRow();
    if (!schema) throw fail('UNKNOWN_TECHNICAL_SHEET', 'Неизвестный служебный лист.');
    if (records.length) {
      ensureSize(tab, records.length + 1, schema.length);
      tab.getRange(2, 1, records.length, schema.length).setValues(records.map(function (record) {
        return schema.map(function (key) { return UirenUtil.safeCell(record[key]); });
      }));
    }
    if (last > records.length + 1) tab.getRange(records.length + 2, 1, last - records.length - 1, schema.length).clearContent();
  }
  function append(name, records, target) {
    if (!records.length) return;
    target = target || book();
    var tab = sheet(target, name), schema = SCHEMA[name], first = tab.getLastRow() + 1;
    ensureSize(tab, first + records.length - 1, schema.length);
    tab.getRange(first, 1, records.length, schema.length).setValues(records.map(function (record) {
      return schema.map(function (key) { return UirenUtil.safeCell(record[key]); });
    }));
  }
  function ensureSize(tab, rows, columns) {
    if (tab.getMaxRows() < rows) tab.insertRowsAfter(tab.getMaxRows(), rows - tab.getMaxRows());
    if (tab.getMaxColumns() < columns) tab.insertColumnsAfter(tab.getMaxColumns(), columns - tab.getMaxColumns());
  }
  function decode(value) {
    if (!value) return null;
    try { return JSON.parse(String(value)); }
    catch (ignored) { throw fail('STATE_DAMAGED', 'Повреждён JSON служебного состояния. Восстановите историю версий закрытой таблицы.'); }
  }
  function fromStateRow(row) {
    return {
      requestId: UirenUtil.text(row.request_id), childId: UirenUtil.text(row.child_id), subject: UirenUtil.text(row.subject),
      volunteerId: UirenUtil.text(row.volunteer_id), status: UirenUtil.text(row.status), origin: UirenUtil.text(row.origin),
      languageConfirmed: row.language_confirmed === true || row.language_confirmed === 'true',
      createdAt: UirenUtil.iso(row.created_at) || UirenUtil.text(row.created_at), updatedAt: UirenUtil.iso(row.updated_at) || UirenUtil.text(row.updated_at), revision: Number(row.revision) || 0,
      volunteerSnapshot: decode(row.volunteer_snapshot_json), childSnapshot: decode(row.child_snapshot_json)
    };
  }
  function toStateRow(row) {
    return {
      request_id: row.requestId, child_id: row.childId, subject: row.subject, volunteer_id: row.volunteerId || '',
      status: row.status, origin: row.origin || 'AUTO', language_confirmed: row.languageConfirmed === true,
      created_at: row.createdAt || '', updated_at: row.updatedAt || '', revision: Number(row.revision) || 0,
      volunteer_snapshot_json: row.volunteerSnapshot ? JSON.stringify(row.volunteerSnapshot) : '',
      child_snapshot_json: row.childSnapshot ? JSON.stringify(row.childSnapshot) : ''
    };
  }
  function materialize(stateRows, historyRows) {
    var assignments = {}, latest = {}, declines = {};
    stateRows.forEach(function (row) {
      var assignment = fromStateRow(row);
      if (!assignment.requestId || assignments[assignment.requestId]) throw fail('DUPLICATE_STATE_ID', 'Пустой или повторяющийся ID запроса в служебном состоянии.');
      assignments[assignment.requestId] = assignment;
    });
    historyRows.forEach(function (event) {
      if (event.assignment_json && ['CONFIRM', 'DECLINE', 'REPLACE', 'RESET_DECLINE'].indexOf(event.operation) >= 0) {
        var snapshot = decode(event.assignment_json);
        if (!snapshot || snapshot.requestId !== event.request_id) throw fail('STATE_HISTORY_DAMAGED', 'Снимок решения не соответствует идентификатору события.');
        latest[event.request_id] = { operation: event.operation, assignment: snapshot };
      }
      var delta = decode(event.decline_delta_json) || {};
      (delta.add || []).forEach(function (entry) { declines[UirenUtil.key([entry.requestId, entry.volunteerId])] = entry; });
      (delta.remove || []).forEach(function (entry) { delete declines[UirenUtil.key([entry.requestId, entry.volunteerId])]; });
    });
    Object.keys(latest).forEach(function (id) {
      var event = latest[id], raw = assignments[id];
      if (event.operation !== 'RESET_DECLINE' || !raw || raw.origin === 'MANUAL' || ['CONFIRMED', 'DECLINED'].indexOf(raw.status) >= 0) assignments[id] = UirenUtil.clone(event.assignment);
    });
    Object.keys(assignments).forEach(function (id) {
      var assignment = assignments[id];
      if ((assignment.origin === 'MANUAL' || ['CONFIRMED', 'DECLINED'].indexOf(assignment.status) >= 0) && !latest[id]) throw fail('UNRECORDED_DECISION', 'В служебном состоянии найдено ручное решение без события истории. Не редактируйте Assignment_State напрямую; восстановите корректные строки из истории версий.');
    });
    return {
      assignments: Object.keys(assignments).sort(UirenUtil.compareText).map(function (id) { return assignments[id]; }),
      declines: Object.keys(declines).sort(UirenUtil.compareText).map(function (key) { return declines[key]; })
    };
  }
  function readState(target) { return materialize(read('Assignment_State', target), read('Assignment_History', target)); }
  function readRegistry(target) {
    var registry = { children: [], volunteers: [] }, seen = {};
    read('Identity_Registry', target).forEach(function (row) {
      if (!registry[row.entity]) throw fail('REGISTRY_DAMAGED', 'Неизвестный тип записи реестра идентификаторов.');
      var entry = decode(row.entry_json), key = UirenUtil.key([row.entity, row.id]);
      if (!entry || entry.id !== row.id || seen[key]) throw fail('REGISTRY_DAMAGED', 'Реестр идентификаторов повреждён или содержит повтор.');
      seen[key] = true;
      registry[row.entity].push(entry);
    });
    return registry;
  }
  function registryRows(registry) {
    var result = [];
    ['children', 'volunteers'].forEach(function (entity) {
      (registry[entity] || []).forEach(function (entry) { result.push({ entity: entity, id: entry.id, entry_json: JSON.stringify(entry) }); });
    });
    return result;
  }
  function saveResult(result, registry, target) {
    var oldState = read('Assignment_State', target), oldRegistry = read('Identity_Registry', target), previous = readState(target).assignments;
    try {
      write('Assignment_State', result.assignments.map(toStateRow), target);
      write('Identity_Registry', registryRows(registry), target);
      SpreadsheetApp.flush();
      var changes = autoChanges(previous, result.assignments, new Date().toISOString(), actorHash());
      append('Assignment_History', changes, target);
    } catch (ignored) {
      try { write('Assignment_State', oldState, target); write('Identity_Registry', oldRegistry, target); } catch (rollbackError) { /* Журнал решений остаётся авторитетным. */ }
      throw fail('SAVE_FAILED', 'Не удалось сохранить все строки. Ручные решения сохранены в истории и будут восстановлены; проверьте права, лимиты и историю версий таблицы.');
    }
  }
  function saveRegistry(registry, target) {
    var previous = read('Identity_Registry', target);
    try { write('Identity_Registry', registryRows(registry), target); SpreadsheetApp.flush(); }
    catch (ignored) {
      try { write('Identity_Registry', previous, target); } catch (rollbackError) { /* История версий Drive остаётся резервной копией. */ }
      throw fail('REGISTRY_SAVE_FAILED', 'Не удалось сохранить реестр идентификаторов. Повторите проверку после устранения ошибки; основные назначения не изменены.');
    }
  }
  function autoChanges(previous, next, now, actor) {
    var before = {}, after = {}, ids = {};
    previous.forEach(function (row) { before[row.requestId] = row; ids[row.requestId] = true; });
    next.forEach(function (row) { after[row.requestId] = row; ids[row.requestId] = true; });
    return Object.keys(ids).sort(UirenUtil.compareText).filter(function (id) {
      return ((!after[id] && before[id] && before[id].origin !== 'MANUAL') || after[id] && after[id].origin !== 'MANUAL') && JSON.stringify(before[id] || null) !== JSON.stringify(after[id] || null);
    }).map(function (id) {
      return { event_id: Utilities.getUuid(), operation: 'AUTO_CHANGE', request_id: id, revision: after[id] ? after[id].revision : before[id].revision, created_at: now, actor_hash: actor, assignment_json: after[id] ? JSON.stringify(after[id]) : '', previous_assignment_json: before[id] ? JSON.stringify(before[id]) : '', decline_delta_json: '' };
    });
  }
  function actorHash() {
    var email = Session.getActiveUser().getEmail() || Session.getEffectiveUser().getEmail() || 'unknown';
    return 'A-' + UirenUtil.hash(String(email).toLowerCase());
  }
  function recordDecision(operation, previous, assignment, delta, target) {
    append('Assignment_History', [{
      event_id: Utilities.getUuid(), operation: operation, request_id: assignment.requestId, revision: assignment.revision,
      created_at: assignment.updatedAt, actor_hash: actorHash(), assignment_json: JSON.stringify(assignment),
      previous_assignment_json: previous ? JSON.stringify(previous) : '', decline_delta_json: JSON.stringify(delta || {})
    }], target);
    SpreadsheetApp.flush();
  }
  function log(operation, count, target) {
    append('Assignment_History', [{ event_id: Utilities.getUuid(), operation: operation, request_id: '', revision: '', created_at: new Date().toISOString(), actor_hash: actorHash(), assignment_json: '', previous_assignment_json: '', decline_delta_json: JSON.stringify({ counts: count || {} }) }], target);
  }
  function redact(message) {
    return UirenUtil.text(message).replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[контакт скрыт]').replace(/(?:\+?\d[\d ()-]{8,}\d)/g, '[номер скрыт]').slice(0, 900);
  }
  function replaceErrors(issues, target) {
    var now = new Date().toISOString();
    write('System_Errors', (issues || []).map(function (issue) {
      return { created_at: now, severity: issue.severity || 'ERROR', code: issue.code || 'SYSTEM_ERROR', entity_type: issue.entityType || '', entity_id: issue.entityId || '', field: issue.field || '', message: redact(issue.message) };
    }), target);
  }
  function readSource(config, entity) {
    var id = entity === 'children' ? config.childrenSpreadsheetId : config.volunteersSpreadsheetId, settings = config[entity], source;
    try { source = SpreadsheetApp.openById(id); }
    catch (ignored) { throw fail('SOURCE_READ_FAILED', 'Не удалось открыть источник ' + entity + '. Проверьте ID, формат Google Sheets и доступ выполняющего аккаунта. Старые данные не используются для нового подбора.'); }
    var tab;
    if (settings.sheetName) tab = source.getSheetByName(settings.sheetName);
    else {
      var candidates = source.getSheets().filter(function (item) { return item.getLastRow() >= settings.headerRow && item.getLastColumn() > 0; });
      if (candidates.length === 1) tab = candidates[0];
      else throw fail('SOURCE_TAB_REQUIRED', 'В источнике ' + entity + ' несколько непустых вкладок или нет заголовка. Укажите точное имя вкладки в настройках.');
    }
    if (!tab) throw fail('SOURCE_TAB_MISSING', 'Не найдена настроенная вкладка источника ' + entity + '. Проверьте её имя.');
    var values;
    try {
      if (tab.getLastRow() < settings.headerRow || tab.getLastColumn() < 1) throw new Error();
      values = tab.getRange(settings.headerRow, 1, tab.getLastRow() - settings.headerRow + 1, tab.getLastColumn()).getValues();
    } catch (ignoredRead) { throw fail('SOURCE_READ_FAILED', 'Не удалось пакетно прочитать источник ' + entity + '. Проверьте вкладку и строку заголовка; назначения не обновлены.'); }
    return { headers: values.shift(), rows: values, spreadsheetId: id, sheetName: tab.getName() };
  }
  function loadFresh(config, target) {
    UirenConfig.validate(config);
    var children = readSource(config, 'children'), volunteers = readSource(config, 'volunteers');
    return UirenImport.build(children, volunteers, readRegistry(target), config);
  }
  function setup(config) {
    UirenConfig.validate(config, { sourcesRequired: false });
    var target = assertBound(config);
    MAIN.concat(Object.keys(SCHEMA)).forEach(function (name) {
      var tab = target.getSheetByName(name), headers = SCHEMA[name] || UirenViews.initialHeaders(name);
      if (tab && tab.getLastRow() > 0 && tab.getRange('A1').getNote() !== MARKER + ':' + name) throw fail('EXISTING_SHEET_CONFLICT', 'Лист с системным именем уже содержит посторонние данные. Переименуйте его или используйте отдельную пустую таблицу.');
      tab = tab || target.insertSheet(name);
      ensureSize(tab, 2, headers.length);
      if (!tab.getLastRow()) tab.getRange(1, 1, 1, headers.length).setValues([headers]);
      tab.getRange('A1').setNote(MARKER + ':' + name);
      tab.setFrozenRows(1);
      tab.getRange(1, 1, 1, Math.max(headers.length, tab.getLastColumn())).setBackground('#07112C').setFontColor('#FFFFFF').setFontWeight('bold').setWrap(true);
      if (SCHEMA[name]) {
        read(name, target);
        if (typeof tab.hideSheet === 'function') tab.hideSheet();
      }
    });
    protectTechnical(target, config);
    return target;
  }
  function protectTechnical(target, config) {
    if (!SpreadsheetApp.ProtectionType) return;
    var effective = Session.getEffectiveUser().getEmail(), allowed = (config.adminEmails || []).slice();
    if (effective && allowed.indexOf(effective) < 0) allowed.push(effective);
    Object.keys(SCHEMA).forEach(function (name) {
      var tab = sheet(target, name), label = MARKER + ':' + name;
      var protection = tab.getProtections(SpreadsheetApp.ProtectionType.SHEET).filter(function (item) { return item.getDescription() === label; })[0] || tab.protect();
      protection.setDescription(label).setWarningOnly(false);
      if (allowed.length) protection.addEditors(allowed);
      protection.getEditors().forEach(function (user) { if (allowed.indexOf(user.getEmail()) < 0) protection.removeEditor(user); });
      if (protection.canDomainEdit()) protection.setDomainEdit(false);
    });
  }
  return { marker: MARKER, schema: SCHEMA, mainSheets: MAIN, fail: fail, safeError: safeError, book: book, assertBound: assertBound, sheet: sheet, read: read, write: write, append: append, ensureSize: ensureSize, materialize: materialize, fromStateRow: fromStateRow, toStateRow: toStateRow, readState: readState, readRegistry: readRegistry, saveRegistry: saveRegistry, autoChanges: autoChanges, saveResult: saveResult, recordDecision: recordDecision, log: log, replaceErrors: replaceErrors, readSource: readSource, loadFresh: loadFresh, setup: setup, redact: redact };
}());
