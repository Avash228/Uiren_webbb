/** Три рабочих представления. Один ребёнок — одна строка Назначений. */
var UirenViews = (function () {
  'use strict';
  var BASE = ['ID ребёнка/заявки', 'ФИО ребёнка', 'Класс', 'ФИО родителя', 'Телефон родителя', 'Email родителя', 'Язык обучения', 'Удобные дни', 'Конкретные сложности по предмету'];
  var GROUP = ['Предмет', 'Волонтёр', 'Телефон волонтёра', 'Email волонтёра', 'Статус назначения', 'Запасные варианты'];
  var RESERVE = ['ID волонтёра', 'ФИО', 'Телефон', 'Email', 'Предметы', 'Язык', 'Возможность преподавать на другом языке', 'Класс/курс', 'Опыт преподавания', 'Доступные часы в неделю', 'Время регистрации', 'Статус'];
  var BACKUPS = ['ID ребёнка', 'ФИО ребёнка', 'Класс', 'ФИО родителя', 'Предмет', 'Язык обучения', 'Основной волонтёр', 'Место в рейтинге', 'ФИО запасного волонтёра', 'Телефон', 'Email', 'Язык преподавания', 'Опыт', 'Время регистрации', 'Тип совместимости', 'Статус доступности', 'ID запроса', 'ID волонтёра', 'К назначению'];
  var STATUSES = ['PENDING', 'CONFIRMED', 'DECLINED', 'NO_MATCH', 'NEEDS_REVIEW'];
  var COLORS = { PENDING: '#FFF1CC', CONFIRMED: '#DCEBFF', DECLINED: '#FFE0E0', NO_MATCH: '#FFE0E0', NEEDS_REVIEW: '#F2E7FF' };

  function mainHeaders(count) {
    var result = BASE.slice();
    for (var i = 1; i <= Math.max(1, count); i++) GROUP.forEach(function (name) { result.push(name + ' ' + i); });
    return result;
  }
  function initialHeaders(name) { return name === 'Назначения' ? mainHeaders(1) : name === 'Резерв' ? RESERVE.slice() : BACKUPS.slice(); }
  function index(rows) {
    var result = {};
    (rows || []).forEach(function (row) { result[row.id] = row; });
    return result;
  }
  function languages(values) { return (values || []).map(function (value) { return value === 'ANY' ? 'Не имеет значения' : value; }).join(', '); }
  function difficulties(value) {
    if (!value || typeof value !== 'object') return UirenUtil.text(value);
    return Object.keys(value).sort(UirenUtil.compareText).map(function (subject) { return UirenUtil.subjectLabel(subject) + ': ' + UirenUtil.text(value[subject]); }).join('\n');
  }
  function registration(value) {
    var n = UirenUtil.dateTime(value);
    return isFinite(n) ? new Date(n) : '';
  }
  function build(data, result, config) {
    var children = index(data.children), volunteers = index(data.volunteers), byRequest = {}, byChild = {}, backupsByRequest = {};
    (result.assignments || []).forEach(function (assignment) {
      byRequest[assignment.requestId] = assignment;
      if (!byChild[assignment.childId]) byChild[assignment.childId] = [];
      byChild[assignment.childId].push(assignment);
      if (!children[assignment.childId]) children[assignment.childId] = assignment.childSnapshot || { id: assignment.childId, name: 'Запись отсутствует в источнике', subjects: [], needsReview: true };
      if (assignment.volunteerId && !volunteers[assignment.volunteerId] && assignment.volunteerSnapshot) volunteers[assignment.volunteerId] = assignment.volunteerSnapshot;
    });
    (result.backups || []).forEach(function (entry) {
      if (!backupsByRequest[entry.requestId]) backupsByRequest[entry.requestId] = [];
      backupsByRequest[entry.requestId].push(entry);
    });
    Object.keys(backupsByRequest).forEach(function (id) { backupsByRequest[id].sort(function (a, b) { return a.rank - b.rank || UirenUtil.compareText(a.volunteerId, b.volunteerId); }); });
    var childIds = Object.keys(children).sort(UirenUtil.compareText), groups = {}, maximum = 1;
    childIds.forEach(function (id) {
      var child = children[id], records = byChild[id] || [], subjects = (child.subjects || []).slice(), seen = {};
      records.forEach(function (assignment) { if (subjects.indexOf(assignment.subject) < 0) subjects.push(assignment.subject); });
      groups[id] = subjects.filter(function (subject) { if (seen[subject]) return false; seen[subject] = true; return true; }).map(function (subject) {
        return records.filter(function (assignment) { return assignment.subject === subject; })[0] || { requestId: '', childId: id, subject: subject, volunteerId: '', status: 'NEEDS_REVIEW', revision: 0 };
      });
      maximum = Math.max(maximum, groups[id].length);
    });
    var main = { headers: mainHeaders(maximum), rows: [], notes: [], childRowById: {}, requestCell: {}, groups: maximum, compactLinks: [] };
    childIds.forEach(function (id) {
      var child = children[id], row = [id, child.name || '', child.grade || '', child.parentName || '', child.parentPhone || '', child.parentEmail || '', languages(child.languages), child.days || '', difficulties(child.difficulties)], notes = new Array(main.headers.length).fill('');
      groups[id].forEach(function (assignment, group) {
        var volunteer = volunteers[assignment.volunteerId] || assignment.volunteerSnapshot || {}, entries = backupsByRequest[assignment.requestId] || [];
        var compact = entries.slice(0, config.compactBackupCount || 3).map(function (entry) {
          var candidate = volunteers[entry.volunteerId] || {};
          return (candidate.name || entry.volunteerId) + (entry.compatibilityType === 'LANGUAGE_CONFIRMATION_REQUIRED' ? ' [язык подтвердить]' : '');
        }).join('; ');
        var column = BASE.length + group * GROUP.length;
        row.push(UirenUtil.subjectLabel(assignment.subject), volunteer.name || '', volunteer.phone || '', volunteer.email || '', assignment.status, compact);
        if (assignment.requestId) {
          notes[column] = 'UIREN_REQUEST:' + assignment.requestId;
          notes[column + 4] = 'UIREN_STATUS:' + assignment.requestId + ':' + (Number(assignment.revision) || 0) + '\nРешение подтверждается через меню Uiren. Выпадающий список сам не изменяет авторитетное состояние.';
          main.requestCell[assignment.requestId] = { row: main.rows.length + 2, column: column + 1 };
          main.compactLinks.push({ row: main.rows.length + 2, column: column + 6, requestId: assignment.requestId, text: compact || 'Открыть список запасных' });
        }
      });
      if (!groups[id].length && child.needsReview) { row = row.concat(['Проверить заявку', '', '', '', 'NEEDS_REVIEW', '']); }
      while (row.length < main.headers.length) row.push('');
      while (notes.length < main.headers.length) notes.push('');
      main.childRowById[id] = main.rows.length + 2;
      main.rows.push(row); main.notes.push(notes.map(function (note) { return note || ''; }));
    });
    var reserve = { headers: RESERVE.slice(), rows: [], dateColumn: 11 };
    (result.reserve || []).slice().sort(UirenUtil.compareVolunteers).forEach(function (volunteer) {
      reserve.rows.push([volunteer.id, volunteer.name || '', volunteer.phone || '', volunteer.email || '', (volunteer.subjects || []).map(UirenUtil.subjectLabel).join(', '), languages(volunteer.languages), volunteer.otherLanguage ? 'Да — требуется подтверждение языка' : 'Нет', volunteer.grade || '', volunteer.experience || '', volunteer.hours === undefined ? '' : volunteer.hours, registration(volunteer.registeredAt), volunteer.status || (volunteer.needsReview || volunteer.consent !== 'GRANTED' ? 'NEEDS_REVIEW' : 'FREE')]);
    });
    var backups = { headers: BACKUPS.slice(), rows: [], dateColumn: 14, firstRowByRequest: {}, links: [] };
    (result.backups || []).slice().sort(function (a, b) { return UirenUtil.compareText(a.requestId, b.requestId) || a.rank - b.rank; }).forEach(function (entry) {
      var assignment = byRequest[entry.requestId], child = children[entry.childId] || {}, volunteer = volunteers[entry.volunteerId] || {}, primary = assignment ? volunteers[assignment.volunteerId] || assignment.volunteerSnapshot || {} : {};
      if (!assignment) return;
      if (!backups.firstRowByRequest[entry.requestId]) backups.firstRowByRequest[entry.requestId] = backups.rows.length + 2;
      backups.rows.push([child.id || entry.childId, child.name || '', child.grade || '', child.parentName || '', UirenUtil.subjectLabel(assignment.subject), languages(child.languages), primary.name || '', entry.rank, volunteer.name || '', volunteer.phone || '', volunteer.email || '', languages(volunteer.languages), volunteer.experience || '', registration(volunteer.registeredAt), entry.compatibilityType, entry.availability || 'FREE', entry.requestId, entry.volunteerId, 'Открыть назначение']);
      backups.links.push({ row: backups.rows.length + 1, column: 19, childId: entry.childId, text: 'Открыть назначение' });
    });
    return { main: main, reserve: reserve, backups: backups };
  }
  function format(tab, spec, isMain) {
    var columns = spec.headers.length, rows = Math.max(2, spec.rows.length + 1);
    tab.setFrozenRows(1);
    if (typeof tab.setFrozenColumns === 'function') tab.setFrozenColumns(isMain ? 2 : 1);
    if (typeof tab.setHiddenGridlines === 'function') tab.setHiddenGridlines(true);
    tab.getRange(1, 1, rows, columns).setFontFamily('Arial').setFontSize(10).setWrap(true).setVerticalAlignment('top');
    tab.getRange(1, 1, 1, columns).setBackground('#07112C').setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(11);
    tab.setRowHeight(1, 52);
    tab.autoResizeColumns(1, columns);
    for (var column = 1; column <= columns; column++) {
      var label = spec.headers[column - 1], width = /сложности|Опыт/.test(label) ? 300 : /Email/.test(label) ? 220 : /ID/.test(label) ? 190 : /Запасные|Волонтёр|ФИО/.test(label) ? 210 : /Время регистрации/.test(label) ? 175 : 150;
      tab.setColumnWidth(column, width);
    }
    if (tab.getFilter()) tab.getFilter().remove();
    tab.getRange(1, 1, rows, columns).createFilter();
    var rules = [];
    if (isMain) {
      var validation = SpreadsheetApp.newDataValidation().requireValueInList(STATUSES, true).setAllowInvalid(false).build();
      for (var group = 0; group < spec.groups; group++) {
        var statusRange = tab.getRange(2, BASE.length + group * GROUP.length + 5, Math.max(1, spec.rows.length), 1);
        statusRange.setDataValidation(validation);
        Object.keys(COLORS).forEach(function (status) { rules.push(SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(status).setBackground(COLORS[status]).setRanges([statusRange]).build()); });
      }
    } else if (spec.headers === RESERVE || spec.headers.length === RESERVE.length) {
      rules.push(SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('NEEDS_REVIEW').setBackground(COLORS.NEEDS_REVIEW).setRanges([tab.getRange(2, 12, Math.max(1, spec.rows.length), 1)]).build());
    } else {
      rules.push(SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('LANGUAGE_CONFIRMATION_REQUIRED').setBackground('#FFF1CC').setRanges([tab.getRange(2, 15, Math.max(1, spec.rows.length), 1)]).build());
    }
    tab.setConditionalFormatRules(rules);
    if (spec.dateColumn) tab.getRange(2, spec.dateColumn, Math.max(1, spec.rows.length), 1).setNumberFormat('dd.MM.yyyy HH:mm:ss');
  }
  function writeView(target, name, spec, isMain) {
    var tab = UirenStore.sheet(target, name), rows = [spec.headers].concat(spec.rows), previousRows = tab.getLastRow(), previousColumns = tab.getLastColumn();
    UirenStore.ensureSize(tab, Math.max(2, rows.length), spec.headers.length);
    tab.clearContents();
    // A1 содержит постоянный признак управляемого листа. Сохраняем его даже при сбое записи.
    if (previousRows > 1 && previousColumns) tab.getRange(2, 1, previousRows - 1, previousColumns).clearNote();
    tab.getRange(1, 1, rows.length, spec.headers.length).setValues(rows.map(function (row) { return row.map(UirenUtil.safeCell); }));
    if (spec.notes && spec.rows.length) tab.getRange(2, 1, spec.rows.length, spec.headers.length).setNotes(spec.notes);
    tab.getRange('A1').setNote(UirenStore.marker + ':' + name);
    format(tab, spec, isMain);
    return tab;
  }
  function linkColumn(tab, column, rows, labels, urls) {
    if (!rows || typeof SpreadsheetApp.newRichTextValue !== 'function') return;
    var values = [];
    for (var i = 0; i < rows; i++) {
      var builder = SpreadsheetApp.newRichTextValue().setText(labels[i] || '');
      if (urls[i]) builder.setLinkUrl(urls[i]);
      values.push([builder.build()]);
    }
    tab.getRange(2, column, rows, 1).setRichTextValues(values);
  }
  function render(data, result, config, target) {
    var specs = build(data, result, config);
    try {
      var main = writeView(target, 'Назначения', specs.main, true);
      writeView(target, 'Резерв', specs.reserve, false);
      var backups = writeView(target, 'Запасные кандидаты', specs.backups, false);
      var baseUrl = 'https://docs.google.com/spreadsheets/d/' + target.getId() + '/edit#gid=';
      for (var group = 0; group < specs.main.groups; group++) {
        var column = BASE.length + group * GROUP.length + 6, labels = [], urls = [];
        specs.main.rows.forEach(function (row, index) {
          var item = specs.main.compactLinks.filter(function (link) { return link.row === index + 2 && link.column === column; })[0];
          labels.push(item ? item.text : row[column - 1] || '');
          urls.push(item ? baseUrl + backups.getSheetId() + '&range=A' + (specs.backups.firstRowByRequest[item.requestId] || 1) : '');
        });
        linkColumn(main, column, specs.main.rows.length, labels, urls);
      }
      linkColumn(backups, 19, specs.backups.rows.length, specs.backups.links.map(function (link) { return link.text; }), specs.backups.links.map(function (link) { return baseUrl + main.getSheetId() + '&range=A' + (specs.main.childRowById[link.childId] || 1); }));
      SpreadsheetApp.flush();
    } catch (ignored) { throw UirenStore.fail('VIEW_WRITE_FAILED', 'Решения сохранены в служебном состоянии, но обновить все рабочие листы не удалось. Проверьте права/лимиты и повторите обновление; не очищайте историю.'); }
    return specs;
  }
  function selectRequest(target, state, selectedRange) {
    var range = selectedRange || target.getActiveRange();
    if (!range || range.getRow() < 2 || range.getNumRows() !== 1) throw UirenStore.fail('SELECT_ONE_REQUEST', 'Выберите одну ячейку предметного блока в Назначениях или одну строку запасного кандидата.');
    var tab = range.getSheet(), requestId = '', volunteerId = '', childId = '';
    if (tab.getName() === 'Назначения') {
      var group = Math.floor((range.getColumn() - BASE.length - 1) / GROUP.length);
      if (group < 0) throw UirenStore.fail('SELECT_SUBJECT_BLOCK', 'Выберите ячейку в блоке «Предмет / Волонтёр / Статус» нужного предмета.');
      var column = BASE.length + group * GROUP.length + 1, note = tab.getRange(range.getRow(), column).getNote();
      childId = UirenUtil.text(tab.getRange(range.getRow(), 1).getValue());
      if (note.indexOf('UIREN_REQUEST:') === 0) requestId = note.slice('UIREN_REQUEST:'.length).split('\n')[0];
    } else if (tab.getName() === 'Запасные кандидаты') {
      var row = tab.getRange(range.getRow(), 1, 1, BACKUPS.length).getValues()[0];
      childId = UirenUtil.text(row[0]); requestId = UirenUtil.text(row[16]); volunteerId = UirenUtil.text(row[17]);
    } else throw UirenStore.fail('SELECT_ONE_REQUEST', 'Операция доступна в Назначениях или Запасных кандидатах.');
    var matches = state.assignments.filter(function (assignment) { return assignment.requestId === requestId && assignment.childId === childId; });
    if (matches.length !== 1) throw UirenStore.fail('STALE_VIEW', 'Строка не соответствует служебному ID запроса. Обновите подбор и выберите её заново.');
    return { requestId: requestId, volunteerId: volunteerId, childId: childId, assignment: UirenUtil.clone(matches[0]) };
  }
  function guardEdit(event) {
    if (!event || !event.range || !event.source) return;
    var tab = event.range.getSheet();
    if (tab.getName() !== 'Назначения' || event.range.getRow() < 2) return;
    var config = UirenConfig.get();
    if (event.source.getId() !== config.targetSpreadsheetId) return;
    var first = event.range.getColumn(), last = first + event.range.getNumColumns() - 1, columns = [];
    for (var column = Math.max(BASE.length + 5, first); column <= last; column++) if ((column - BASE.length - 5) % GROUP.length === 0) columns.push(column);
    if (!columns.length) return;
    var state = UirenStore.readState(event.source), byId = {};
    state.assignments.forEach(function (assignment) { byId[assignment.requestId] = assignment; });
    var start = event.range.getRow(), count = event.range.getNumRows();
    var ids = tab.getRange(start, 1, count, 1).getValues();
    columns.forEach(function (statusColumn) {
      var subjectColumn = statusColumn - 4, notes = tab.getRange(start, subjectColumn, count, 1).getNotes(), values = [], feedback = [];
      for (var i = 0; i < count; i++) {
        var note = notes[i][0], request = note.indexOf('UIREN_REQUEST:') === 0 ? note.slice('UIREN_REQUEST:'.length).split('\n')[0] : '';
        var assignment = byId[request];
        values.push([assignment && assignment.childId === UirenUtil.text(ids[i][0]) ? assignment.status : '']);
        feedback.push(['Статус восстановлен из служебного состояния. При установленных триггерах выбор CONFIRMED/DECLINED создаёт запрос в очереди. Выберите эту ячейку → Uiren → Применить запрос из списка. Также доступны прямые команды подтверждения, отказа и замены.']);
      }
      tab.getRange(start, statusColumn, count, 1).setValues(values).setNotes(feedback);
    });
  }
  return { baseHeaders: BASE, groupHeaders: GROUP, statuses: STATUSES, initialHeaders: initialHeaders, build: build, render: render, selectRequest: selectRequest, guardEdit: guardEdit };
}());
