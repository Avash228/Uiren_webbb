/** Точки входа Apps Script и ручные операции координатора. Web App не нужен. */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Uiren')
    .addItem('Подготовить систему', 'setupSystem')
    .addItem('Обновить подбор', 'runMatching')
    .addItem('Проверить данные', 'validateData')
    .addItem('Просмотреть ошибки', 'showErrors')
    .addItem('Обновить резерв и запасные варианты', 'refreshReserveAndBackups')
    .addSeparator()
    .addItem('Подтвердить выбранное назначение', 'confirmSelectedAssignment')
    .addItem('Зафиксировать отказ', 'declineSelectedAssignment')
    .addItem('Заменить волонтёра / выбрать запасного', 'replaceSelectedVolunteer')
    .addItem('Применить запрос из списка', 'applyQueuedStatusChange')
    .addItem('Сбросить выбранный отказ', 'resetSelectedDecline')
    .addSeparator()
    .addItem('Установить автоматические триггеры', 'installTriggers')
    .addItem('Остановить автоматические триггеры', 'removeTriggers')
    .addToUi();
}

/** Чистые проверки ручных решений — используются UI и синтетическими тестами. */
var UirenActions = (function () {
  'use strict';
  function find(rows, key, value) { return rows.filter(function (row) { return row[key] === value; })[0]; }
  function active(assignment) { return assignment.status === 'PENDING' || assignment.status === 'CONFIRMED'; }
  function fingerprint(data, assignment, volunteerId) {
    return UirenUtil.hash(UirenUtil.key([
      assignment,
      find(data.children, 'id', assignment.childId) || null,
      find(data.volunteers, 'id', volunteerId || assignment.volunteerId) || null
    ]));
  }
  function apply(data, state, requestId, action, options) {
    options = options || {};
    var current = find(state.assignments, 'requestId', requestId);
    if (!current) throw UirenStore.fail('REQUEST_NOT_FOUND', 'Запрос отсутствует в служебном состоянии. Обновите подбор.');
    if (options.expectedRevision !== undefined && Number(current.revision) !== Number(options.expectedRevision)) throw UirenStore.fail('STALE_DECISION', 'Назначение изменилось после выбора. Обновите лист и повторите решение.');
    var result = { assignments: UirenUtil.clone(state.assignments), declines: UirenUtil.clone(state.declines || []) };
    var next = UirenUtil.clone(current), now = options.now || new Date().toISOString(), delta = { add: [], remove: [] };
    function addDecline(volunteerId) {
      if (!volunteerId) return;
      if (!result.declines.some(function (entry) { return entry.requestId === requestId && entry.volunteerId === volunteerId; })) {
        var entry = { requestId: requestId, volunteerId: volunteerId, at: now };
        result.declines.push(entry); delta.add.push(entry);
      }
    }
    if (action === 'DECLINE') {
      if (!active(current) || !current.volunteerId) throw UirenStore.fail('INVALID_DECISION', 'Отказ доступен для PENDING или CONFIRMED с выбранным волонтёром.');
      addDecline(current.volunteerId);
      next.status = 'DECLINED'; next.origin = 'MANUAL';
    } else if (action === 'RESET_DECLINE') {
      if (current.status !== 'DECLINED' || !current.volunteerId) throw UirenStore.fail('INVALID_DECISION', 'Выберите ранее отклонённое назначение.');
      var oldId = current.volunteerId;
      result.declines = result.declines.filter(function (entry) { return entry.requestId !== requestId || entry.volunteerId !== oldId; });
      delta.remove.push({ requestId: requestId, volunteerId: oldId });
      next.volunteerId = ''; next.status = 'NO_MATCH'; next.origin = 'AUTO'; next.languageConfirmed = false; next.volunteerSnapshot = null;
    } else if (action === 'CONFIRM' || action === 'REPLACE') {
      if (action === 'CONFIRM' && current.status !== 'PENDING') throw UirenStore.fail('INVALID_DECISION', 'Подтверждать можно только PENDING. Для смены действующего наставника выберите замену.');
      var volunteerId = action === 'REPLACE' ? UirenUtil.text(options.volunteerId) : current.volunteerId;
      var child = find(data.children, 'id', current.childId), volunteer = find(data.volunteers, 'id', volunteerId);
      if (!child || !volunteer) throw UirenStore.fail('SOURCE_RECORD_MISSING', 'Ученик или волонтёр отсутствует в актуальном источнике. Решение не принято.');
      if (state.assignments.some(function (assignment) { return assignment.requestId !== requestId && assignment.volunteerId === volunteerId && active(assignment); })) throw UirenStore.fail('VOLUNTEER_BUSY', 'Этот волонтёр уже занят в другом основном назначении. Выберите свободного кандидата.');
      if ((state.declines || []).some(function (entry) { return entry.requestId === requestId && entry.volunteerId === volunteerId; })) throw UirenStore.fail('PAIR_DECLINED', 'Для этой пары зафиксирован отказ. Сначала используйте отдельный сброс отказа.');
      var languageConfirmed = options.languageConfirmed === true || (action === 'CONFIRM' && current.languageConfirmed === true);
      var compatibility = UirenMatching.compatibility(child, volunteer, current.subject, languageConfirmed);
      if (!compatibility.ok) throw UirenStore.fail(compatibility.type === 'LANGUAGE_CONFIRMATION_REQUIRED' ? 'LANGUAGE_CONFIRMATION_REQUIRED' : 'INCOMPATIBLE_PAIR', compatibility.type === 'LANGUAGE_CONFIRMATION_REQUIRED' ? 'Нужно отдельное подтверждение языка координатором.' : 'Пара не прошла повторную проверку предмета, языка, согласия и корректности данных.');
      if (action === 'REPLACE' && current.volunteerId && current.volunteerId !== volunteerId) addDecline(current.volunteerId);
      next.volunteerId = volunteerId; next.origin = 'MANUAL';
      next.status = action === 'CONFIRM' ? 'CONFIRMED' : 'PENDING';
      next.languageConfirmed = compatibility.type === 'LANGUAGE_CONFIRMATION_REQUIRED' && languageConfirmed;
      next.childSnapshot = UirenUtil.clone(child); next.volunteerSnapshot = UirenUtil.clone(volunteer);
    } else throw UirenStore.fail('INVALID_DECISION', 'Неизвестное действие координатора.');
    next.updatedAt = now; next.createdAt = next.createdAt || now; next.revision = (Number(current.revision) || 0) + 1;
    result.assignments = result.assignments.map(function (assignment) { return assignment.requestId === requestId ? next : assignment; });
    if (action === 'CONFIRM' || action === 'REPLACE') {
      var errors = UirenMatching.validateState(data, result).filter(function (issue) { return issue.severity === 'ERROR'; });
      if (errors.length) throw UirenStore.fail('STATE_CONFLICT', 'После решения возникает конфликт состояния. Проверьте ошибки; решение не сохранено.');
    }
    return { state: result, previous: UirenUtil.clone(current), assignment: next, delta: delta };
  }
  function intent(state, selection, requestedStatus, previousStatus, now) {
    if (['CONFIRMED', 'DECLINED'].indexOf(requestedStatus) < 0) throw UirenStore.fail('UNSUPPORTED_DROPDOWN_STATUS', 'PENDING, NO_MATCH и NEEDS_REVIEW вычисляются системой. Для ручного решения выбирайте CONFIRMED или DECLINED.');
    var assignment = find(state.assignments, 'requestId', selection.requestId);
    if (!assignment || assignment.childId !== selection.childId || previousStatus !== assignment.status) throw UirenStore.fail('STALE_DROPDOWN_EDIT', 'Статус или строка изменились до обработки. Используйте актуальный лист и меню координатора.');
    if (!active(assignment) || !assignment.volunteerId) throw UirenStore.fail('INVALID_DECISION', 'В выбранном запросе нет действующего предложения. Сначала выберите свободного волонтёра.');
    return {
      intent_id: 'O-' + UirenUtil.hash(UirenUtil.key([assignment.requestId, assignment.volunteerId, requestedStatus, assignment.revision])),
      request_id: assignment.requestId, volunteer_id: assignment.volunteerId, requested_status: requestedStatus,
      expected_revision: Number(assignment.revision) || 0, created_at: now, status: 'PENDING_REVIEW'
    };
  }
  return { find: find, active: active, fingerprint: fingerprint, apply: apply, intent: intent };
}());

function uirenAuthorize_(config) {
  var email = (Session.getActiveUser().getEmail() || Session.getEffectiveUser().getEmail() || '').toLowerCase();
  if (config.adminEmails.length && config.adminEmails.map(function (value) { return value.toLowerCase(); }).indexOf(email) < 0) throw UirenStore.fail('COORDINATOR_REQUIRED', 'Эта операция доступна только координаторам из UIREN_ADMIN_EMAILS.');
}
function uirenWithLock_(operation, work) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(3000)) throw UirenStore.fail('SYSTEM_BUSY', 'Другая операция ещё выполняется. Повторите через минуту.');
  try { return work(); }
  catch (error) {
    try {
      var target = UirenStore.book();
      UirenStore.replaceErrors(error.issues || [UirenUtil.issue(error.uirenCode || 'OPERATION_STOPPED', 'System', '', '', UirenStore.safeError(error))], target);
    } catch (ignored) { /* До setupSystem журнал ещё недоступен. */ }
    throw error;
  } finally { lock.releaseLock(); }
}
function uirenUi_(work) {
  try { var message = work(); if (message) SpreadsheetApp.getUi().alert(String(message)); return message; }
  catch (error) { SpreadsheetApp.getUi().alert(UirenStore.safeError(error)); return null; }
}
function uirenPrepare_(config, target) {
  var data = UirenStore.loadFresh(config, target), state = UirenStore.readState(target);
  return { data: data, state: state };
}
function uirenSaveViews_(prepared, result, config, target, operation) {
  UirenStore.saveResult(result, prepared.data.registry, target);
  UirenStore.replaceErrors((prepared.data.issues || []).concat(result.issues || []), target);
  UirenStore.log(operation, { children: prepared.data.children.length, volunteers: prepared.data.volunteers.length, requests: result.assignments.length, main: result.assignments.filter(UirenActions.active).length }, target);
  UirenViews.render(prepared.data, result, config, target);
  return result;
}
function setupSystem() {
  return uirenUi_(function () {
    return uirenWithLock_('SETUP', function () {
      var config = UirenConfig.get(); uirenAuthorize_(config);
      var target = UirenStore.setup(config);
      UirenStore.log('SETUP', { schema: 2 }, target);
      return 'Система подготовлена. Рабочие листы: Назначения, Резерв, Запасные кандидаты. Источники не изменялись. Настройте новый Google Sheets ID родительской базы, затем выполните «Проверить данные» и «Обновить подбор». Триггеры пока не установлены.';
    });
  });
}
function uirenRun_(silent) {
  var config = UirenConfig.get();
  uirenAuthorize_(config);
  var target = UirenStore.book(config), prepared = uirenPrepare_(config, target);
  var result = UirenMatching.run(prepared.data, prepared.state, config);
  uirenSaveViews_(prepared, result, config, target, silent ? 'SCHEDULED_REFRESH' : 'RUN_MATCHING');
  return 'Подбор обновлён. Основных предложений/подтверждений: ' + result.assignments.filter(UirenActions.active).length + '. Без совпадения: ' + result.assignments.filter(function (row) { return row.status === 'NO_MATCH'; }).length + '. Замечаний: ' + ((prepared.data.issues || []).length + (result.issues || []).length) + '. Автоматического подтверждения нет.';
}
function runMatching() { return uirenUi_(function () { return uirenWithLock_('RUN_MATCHING', function () { return uirenRun_(false); }); }); }
function scheduledMatching() {
  try { return uirenWithLock_('SCHEDULED_REFRESH', function () { return uirenRun_(true); }); }
  catch (error) { throw new Error(UirenStore.safeError(error)); }
}
function validateData() {
  return uirenUi_(function () {
    return uirenWithLock_('VALIDATE', function () {
      var config = UirenConfig.get(); uirenAuthorize_(config);
      var target = UirenStore.book(config), prepared = uirenPrepare_(config, target);
      var issues = (prepared.data.issues || []).concat(UirenMatching.validateState(prepared.data, prepared.state));
      UirenStore.saveRegistry(prepared.data.registry, target);
      UirenStore.replaceErrors(issues, target);
      UirenStore.log('VALIDATE', { issues: issues.length }, target);
      return 'Проверка завершена. Замечаний: ' + issues.length + '. Основные назначения не изменены. Откройте Uiren → Просмотреть ошибки.';
    });
  });
}
function showErrors() {
  return uirenUi_(function () {
    var target = UirenStore.book(), tab = UirenStore.sheet(target, 'System_Errors');
    tab.showSheet(); target.setActiveSheet(tab);
    tab.setFrozenRows(1); tab.setColumnWidths(1, 6, 170); tab.setColumnWidth(7, 600);
    if (tab.getLastRow() > 1) tab.getRange(2, 1, tab.getLastRow() - 1, 7).setWrap(true);
    return 'В журнале только коды, ID и диагностические сообщения. После исправления источников снова проверьте данные.';
  });
}
function refreshReserveAndBackups() {
  return uirenUi_(function () {
    return uirenWithLock_('REFRESH_ALTERNATIVES', function () {
      var config = UirenConfig.get(); uirenAuthorize_(config);
      var target = UirenStore.book(config), prepared = uirenPrepare_(config, target);
      var result = UirenMatching.refresh(prepared.data, prepared.state, config);
      UirenStore.saveRegistry(prepared.data.registry, target);
      UirenStore.replaceErrors((prepared.data.issues || []).concat(result.issues || []), target);
      UirenViews.render(prepared.data, result, config, target);
      UirenStore.log('REFRESH_ALTERNATIVES', { reserve: result.reserve.length, backups: result.backups.length }, target);
      return 'Резерв и запасные варианты обновлены по актуальным источникам. Текущие основные назначения сохранены; новые предложения не распределялись.';
    });
  });
}

function uirenManual_(action, queued) {
  return uirenUi_(function () {
    var config = UirenConfig.get(); uirenAuthorize_(config);
    var target = UirenStore.book(config); UirenStore.assertBound(config);
    var initial = uirenPrepare_(config, target), selection = UirenViews.selectRequest(target, initial.state), assignment = selection.assignment, chosen = assignment.volunteerId, ui = SpreadsheetApp.getUi(), intent;
    if (queued) {
      var pending = UirenStore.read('Overrides', target).filter(function (row) { return row.request_id === selection.requestId && row.status === 'PENDING_REVIEW'; });
      intent = pending[pending.length - 1];
      if (!intent) throw UirenStore.fail('NO_PENDING_INTENT', 'Для выбранного запроса нет изменения из выпадающего списка. Можно использовать прямую команду подтверждения или отказа.');
      if (Number(intent.expected_revision) !== Number(assignment.revision) || intent.volunteer_id !== assignment.volunteerId) throw UirenStore.fail('STALE_DROPDOWN_EDIT', 'Запрос из выпадающего списка устарел. Повторите выбор на актуальной строке.');
      action = intent.requested_status === 'CONFIRMED' ? 'CONFIRM' : 'DECLINE';
    }
    if (action === 'REPLACE') {
      chosen = selection.volunteerId;
      if (!chosen) {
        var response = ui.prompt('Выбор свободного волонтёра', 'Вставьте ID волонтёра из листа «Резерв» или выберите строку на листе «Запасные кандидаты» перед вызовом этой команды.', ui.ButtonSet.OK_CANCEL);
        if (response.getSelectedButton() !== ui.Button.OK) return '';
        chosen = UirenUtil.text(response.getResponseText());
      }
    }
    var child = UirenActions.find(initial.data.children, 'id', assignment.childId) || assignment.childSnapshot || {}, volunteer = UirenActions.find(initial.data.volunteers, 'id', chosen) || assignment.volunteerSnapshot || {}, languageConfirmed = action === 'CONFIRM' && assignment.languageConfirmed === true;
    if (action === 'REPLACE' || action === 'CONFIRM') {
      var compatibility = UirenMatching.compatibility(child, volunteer, assignment.subject, false);
      if (compatibility.type === 'LANGUAGE_CONFIRMATION_REQUIRED' && !(action === 'CONFIRM' && languageConfirmed)) {
        if (ui.alert('Отдельное подтверждение языка', 'Языки ученика и волонтёра не совпадают. Волонтёр указал возможность другого языка. Координатор действительно согласовал язык занятий с участниками?', ui.ButtonSet.YES_NO) !== ui.Button.YES) return '';
        languageConfirmed = true;
      }
    }
    var previewHash = UirenActions.fingerprint(initial.data, assignment, chosen);
    var title = { CONFIRM: 'Подтвердить назначение', DECLINE: 'Зафиксировать отказ', REPLACE: 'Сохранить ручную замену', RESET_DECLINE: 'Сбросить отказ' }[action];
    var description = 'Запрос ' + assignment.requestId + '\nРебёнок: ' + (child.name || assignment.childId) + '\nПредмет: ' + UirenUtil.subjectLabel(assignment.subject) + '\nВолонтёр: ' + (volunteer.name || chosen || '—') + '\n';
    description += action === 'REPLACE' ? 'Новая пара получит PENDING и будет закреплена за выбранным волонтёром. Для окончательного подтверждения нужна отдельная команда.' : action === 'RESET_DECLINE' ? 'Отказ останется в истории, а эта пара снова станет допустимой при новом подборе.' : 'Применить решение координатора?';
    // Диалоги Apps Script освобождают lock: поэтому их всегда показываем до его получения.
    if (ui.alert(title, description, ui.ButtonSet.YES_NO) !== ui.Button.YES) return '';
    return uirenWithLock_(action, function () {
      var freshConfig = UirenConfig.get(); uirenAuthorize_(freshConfig);
      if (freshConfig.targetSpreadsheetId !== config.targetSpreadsheetId) throw UirenStore.fail('CONFIG_CHANGED', 'Таблица назначения изменилась во время подтверждения. Повторите действие в актуальной базе.');
      var fresh = uirenPrepare_(freshConfig, target), current = UirenActions.find(fresh.state.assignments, 'requestId', assignment.requestId);
      if (!current || UirenActions.fingerprint(fresh.data, current, chosen) !== previewHash) throw UirenStore.fail('STALE_DECISION', 'Данные пары изменились во время подтверждения. Решение не принято; проверьте актуальные сведения и повторите действие.');
      var decision = UirenActions.apply(fresh.data, fresh.state, assignment.requestId, action, { volunteerId: chosen, languageConfirmed: languageConfirmed, expectedRevision: assignment.revision, now: freshConfig.now });
      var result = UirenMatching.run(fresh.data, decision.state, freshConfig);
      UirenStore.recordDecision(action, decision.previous, decision.assignment, decision.delta, target);
      if (intent) {
        var intents = UirenStore.read('Overrides', target);
        intents.forEach(function (row) { if (row.intent_id === intent.intent_id) row.status = 'APPLIED'; });
        UirenStore.write('Overrides', intents, target);
      }
      uirenSaveViews_({ data: fresh.data, state: decision.state }, result, freshConfig, target, 'MANUAL_' + action);
      return 'Решение сохранено. История и резерв обновлены. Участникам сообщения не отправлялись.';
    });
  });
}
function confirmSelectedAssignment() { return uirenManual_('CONFIRM', false); }
function declineSelectedAssignment() { return uirenManual_('DECLINE', false); }
function replaceSelectedVolunteer() { return uirenManual_('REPLACE', false); }
function resetSelectedDecline() { return uirenManual_('RESET_DECLINE', false); }
function applyQueuedStatusChange() { return uirenManual_('', true); }

/** Простой trigger не читает внешние источники и не принимает решения. */
function onEdit(event) {
  try { UirenViews.guardEdit(event); }
  catch (ignored) { /* При ограниченных правах используйте команды меню. */ }
}
/** Installable trigger фиксирует намерение из списка; применение требует меню и повторной проверки. */
function queueStatusEdit(event) {
  if (!event || !event.range || !event.source || event.range.getNumRows() !== 1 || event.range.getNumColumns() !== 1) return;
  if (event.range.getSheet().getName() !== 'Назначения' || event.range.getRow() < 2 || (event.range.getColumn() - 14) % 6 !== 0 || event.range.getColumn() < 14) return;
  var config = UirenConfig.get();
  if (event.source.getId() !== config.targetSpreadsheetId) return;
  try {
    uirenWithLock_('QUEUE_STATUS', function () {
      var state = UirenStore.readState(event.source), selection = UirenViews.selectRequest(event.source, state, event.range);
      var intent = UirenActions.intent(state, selection, UirenUtil.text(event.value), UirenUtil.text(event.oldValue), config.now);
      var rows = UirenStore.read('Overrides', event.source);
      if (!rows.some(function (row) { return row.intent_id === intent.intent_id; })) UirenStore.append('Overrides', [intent], event.source);
      UirenViews.guardEdit(event);
      event.range.setNote('Запрос на ' + intent.requested_status + ' сохранён. Для применения выберите эту ячейку → Uiren → Применить запрос из списка. До подтверждения координатором действует прежний статус.');
    });
  } catch (error) {
    try { UirenViews.guardEdit(event); event.range.setNote(UirenStore.safeError(error)); } catch (ignored) { /* Ошибка будет видна при следующем обновлении. */ }
  }
}
function installTriggers() {
  return uirenUi_(function () {
    var config = UirenConfig.get(); UirenConfig.validate(config); uirenAuthorize_(config); UirenStore.assertBound(config);
    var ui = SpreadsheetApp.getUi();
    if (ui.alert('Автоматическое обновление', 'Установить обновление предложений каждые ' + config.syncIntervalHours + ' ч. и обработку выбора статусов? Окончательные решения останутся ручными. Триггеры работают от вашего аккаунта.', ui.ButtonSet.YES_NO) !== ui.Button.YES) return '';
    return uirenWithLock_('INSTALL_TRIGGERS', function () {
      var current = UirenConfig.get(); UirenConfig.validate(current); uirenAuthorize_(current);
      if (current.targetSpreadsheetId !== config.targetSpreadsheetId || current.syncIntervalHours !== config.syncIntervalHours) throw UirenStore.fail('CONFIG_CHANGED', 'Настройки изменились во время подтверждения. Повторите установку.');
      var owned = ScriptApp.getProjectTriggers();
      owned.filter(function (trigger) { return ['scheduledMatching', 'queueStatusEdit'].indexOf(trigger.getHandlerFunction()) >= 0; }).forEach(function (trigger) { ScriptApp.deleteTrigger(trigger); });
      ScriptApp.newTrigger('scheduledMatching').timeBased().everyHours(config.syncIntervalHours).create();
      ScriptApp.newTrigger('queueStatusEdit').forSpreadsheet(config.targetSpreadsheetId).onEdit().create();
      UirenStore.log('TRIGGERS_INSTALLED', { hours: config.syncIntervalHours, handlers: 2 }, UirenStore.book(config));
      return 'Установлены один таймер и один обработчик списка для текущего аккаунта. Повторная установка заменяет эти обработчики, не создавая дубликаты. Подтверждения и замены выполняются через меню.';
    });
  });
}
function removeTriggers() {
  return uirenUi_(function () {
    return uirenWithLock_('REMOVE_TRIGGERS', function () {
      var config = UirenConfig.get(); uirenAuthorize_(config);
      var removed = 0;
      ScriptApp.getProjectTriggers().filter(function (trigger) { return ['scheduledMatching', 'queueStatusEdit'].indexOf(trigger.getHandlerFunction()) >= 0; }).forEach(function (trigger) { ScriptApp.deleteTrigger(trigger); removed++; });
      return 'Автоматические обработчики текущего аккаунта удалены: ' + removed + '. Ручное меню продолжает работать.';
    });
  });
}
