const test = require('node:test');
const assert = require('node:assert/strict');
const { load, plain } = require('./helpers.cjs');
const fs = require('node:fs');
const path = require('node:path');

const NOW = '2026-11-22T10:00:00.000Z';
const IDS = { target: 'target_spreadsheet_000000000001', children: 'children_spreadsheet_0000000001', volunteers: 'volunteers_spreadsheet_00000001' };
function child(id = 'C1', subjects = ['MATH'], extra = {}) {
  return { id, name: `Вымышленный ребёнок ${id}`, grade: '4', parentName: 'Вымышленный родитель', parentPhone: '+70000000000', parentEmail: 'parent@example.invalid', subjects, languages: ['RU'], days: 'Понедельник', difficulties: 'Повторить темы', needsReview: false, ...extra };
}
function volunteer(id = 'V1', subjects = ['MATH'], extra = {}) {
  return { id, name: `Вымышленный наставник ${id}`, phone: '+70000000001', email: `${id.toLowerCase()}@example.invalid`, subjects, languages: ['RU'], otherLanguage: false, grade: '10', experience: 'Пример опыта', hours: '2', registeredAt: new Date('2026-11-20T10:00:00Z'), latestRegisteredAt: new Date('2026-11-20T10:00:00Z'), consent: 'GRANTED', needsReview: false, ...extra };
}
function data(children = [child()], volunteers = [volunteer()]) { return { children, volunteers, registry: { children: [], volunteers: [] }, issues: [], diagnostics: {} }; }
function settings() { return { now: NOW, compactBackupCount: 3 }; }

class Range {
  constructor(sheet, row, column, rows = 1, columns = 1) { Object.assign(this, { sheet, row, column, rows, columns }); }
  getSheet() { return this.sheet; }
  getRow() { return this.row; }
  getColumn() { return this.column; }
  getNumRows() { return this.rows; }
  getNumColumns() { return this.columns; }
  getValues() { return Array.from({ length: this.rows }, (_, r) => Array.from({ length: this.columns }, (_, c) => this.sheet.values[this.row + r - 1]?.[this.column + c - 1] ?? '')); }
  getValue() { return this.getValues()[0][0]; }
  getNotes() { return Array.from({ length: this.rows }, (_, r) => Array.from({ length: this.columns }, (_, c) => this.sheet.notes[this.row + r - 1]?.[this.column + c - 1] ?? '')); }
  getNote() { return this.getNotes()[0][0]; }
  setValues(values) {
    if (this.sheet.readOnly) throw new Error('Source writes prohibited');
    if (this.sheet.failNextWrite) { this.sheet.failNextWrite = false; throw new Error('Transient quota'); }
    assert.equal(values.length, this.rows);
    values.forEach((row, r) => {
      assert.equal(row.length, this.columns);
      this.sheet.values[this.row + r - 1] ||= [];
      row.forEach((value, c) => { this.sheet.values[this.row + r - 1][this.column + c - 1] = value; });
    });
    this.sheet.writes++; return this;
  }
  setNotes(values) {
    assert.equal(values.length, this.rows);
    values.forEach((row, r) => {
      assert.equal(row.length, this.columns);
      for (let c = 0; c < row.length; c++) assert.equal(typeof row[c], 'string', 'notes must be dense strings');
      this.sheet.notes[this.row + r - 1] ||= [];
      row.forEach((value, c) => { this.sheet.notes[this.row + r - 1][this.column + c - 1] = value; });
    }); return this;
  }
  setNote(value) { return this.setNotes([[value]]); }
  clearContent() { return this.setValues(Array.from({ length: this.rows }, () => Array(this.columns).fill(''))); }
  clearNote() { return this.setNotes(Array.from({ length: this.rows }, () => Array(this.columns).fill(''))); }
  setRichTextValues(values) { return this.setValues(values.map(row => row.map(value => value.text))); }
  setNumberFormat(value) { this.sheet.numberFormats.push({ column: this.column, value }); return this; }
  setDataValidation(value) { this.sheet.validations.push({ column: this.column, value }); return this; }
  setFontFamily() { return this; } setFontSize() { return this; } setWrap() { return this; } setVerticalAlignment() { return this; }
  setBackground() { return this; } setFontColor() { return this; } setFontWeight() { return this; }
  createFilter() { this.sheet.filter = { remove: () => { this.sheet.filter = null; } }; return this; }
}
class Sheet {
  constructor(name, values = []) { Object.assign(this, { name, values: values.map(row => row.slice()), notes: [], maxRows: 1000, maxColumns: 26, writes: 0, numberFormats: [], validations: [] }); }
  getName() { return this.name; }
  getSheetId() { return this.name.split('').reduce((sum, char) => sum + char.charCodeAt(0), 100); }
  getRange(row, column, rows, columns) { return row === 'A1' ? new Range(this, 1, 1) : new Range(this, row, column, rows, columns); }
  getLastRow() { let n = this.values.length; while (n && !(this.values[n - 1] || []).some(value => value !== '')) n--; return n; }
  getLastColumn() { return Math.max(0, ...this.values.map(row => row.length)); }
  getMaxRows() { return this.maxRows; } getMaxColumns() { return this.maxColumns; }
  insertRowsAfter(_, n) { this.maxRows += n; return this; } insertColumnsAfter(_, n) { this.maxColumns += n; return this; }
  clearContents() { this.values = []; return this; } clearNotes() { this.notes = []; return this; }
  setFrozenRows(n) { this.frozenRows = n; return this; } setFrozenColumns(n) { this.frozenColumns = n; return this; }
  setHiddenGridlines() { return this; } setRowHeight() { return this; } autoResizeColumns() { return this; }
  setColumnWidth() { return this; } setColumnWidths() { return this; } setConditionalFormatRules() { return this; }
  getFilter() { return this.filter; } hideSheet() { this.hidden = true; return this; } showSheet() { this.hidden = false; return this; }
}
class Book {
  constructor(id) { this.id = id; this.tabs = [new Sheet('Лист1')]; }
  getId() { return this.id; } getSheets() { return this.tabs; } getSheetByName(name) { return this.tabs.find(tab => tab.name === name); }
  insertSheet(name) { const tab = new Sheet(name); this.tabs.push(tab); return tab; }
  getActiveRange() { return this.activeRange; } setActiveSheet(tab) { this.activeSheet = tab; }
}
function chain(initial = {}) { return new Proxy(initial, { get(target, key) { if (key in target) return target[key]; if (key === 'build') return () => target; return (...args) => { target[key] = args; return chain(target); }; } }); }
function environment() {
  const target = new Book(IDS.target), sources = {}, alerts = [], triggers = [], calls = [], lock = { busy: false, held: false, tryLock() { calls.push('lock'); if (this.busy) return false; this.held = true; return true; }, releaseLock() { this.held = false; calls.push('unlock'); } };
  const ui = { ButtonSet: { YES_NO: 'YES_NO', OK_CANCEL: 'OK_CANCEL' }, Button: { YES: 'YES', OK: 'OK' }, alert(...args) { alerts.push(args); if (args.length > 1) { assert.equal(lock.held, false, 'confirmation dialog must precede lock'); if (ui.onConfirm) ui.onConfirm(); return 'YES'; } }, prompt() { return { getSelectedButton: () => 'OK', getResponseText: () => ui.promptValue || '' }; } };
  const app = {
    getUi: () => ui, getActiveSpreadsheet: () => target,
    openById: id => { calls.push(`open:${id}`); if (id === IDS.target) return target; if (!sources[id]) throw new Error('private@example.invalid sensitive source failure'); return sources[id]; },
    flush: () => {}, newDataValidation: () => chain(), newConditionalFormatRule: () => chain(),
    newRichTextValue: () => { const value = { text: '', url: '' }; return { setText(text) { value.text = text; return this; }, setLinkUrl(url) { value.url = url; return this; }, build: () => value }; }
  };
  const session = { getActiveUser: () => ({ getEmail: () => session.email }), getEffectiveUser: () => ({ getEmail: () => session.email }), email: 'coordinator@example.invalid' };
  const scriptApp = {
    getProjectTriggers: () => triggers.slice(), deleteTrigger: trigger => { triggers.splice(triggers.indexOf(trigger), 1); },
    newTrigger(handler) { const trigger = { handler, getHandlerFunction: () => handler }; return { timeBased() { trigger.type = 'time'; return this; }, everyHours(n) { trigger.hours = n; return this; }, forSpreadsheet(id) { trigger.target = id; return this; }, onEdit() { trigger.type = 'edit'; return this; }, create() { triggers.push(trigger); return trigger; } }; }
  };
  const context = load(undefined, { SpreadsheetApp: app, Session: session, LockService: { getScriptLock: () => lock }, ScriptApp: scriptApp });
  Object.assign(context.__properties, { UIREN_TARGET_SPREADSHEET_ID: IDS.target, UIREN_CHILDREN_SPREADSHEET_ID: IDS.children, UIREN_VOLUNTEERS_SPREADSHEET_ID: IDS.volunteers });
  context.UirenStore.setup(context.UirenConfig.get());
  function prepare(input = data()) {
    const result = context.UirenMatching.run(input, { assignments: [], declines: [] }, settings());
    context.UirenStore.saveResult(result, input.registry, target);
    context.UirenViews.render(input, result, settings(), target);
    context.UirenStore.loadFresh = () => input;
    target.activeRange = target.getSheetByName('Назначения').getRange(2, 14);
    return { input, result };
  }
  return { context, target, sources, alerts, ui, lock, calls, triggers, session, prepare };
}

test('Назначения dynamically render eight subjects in one child row with dense notes', () => {
  const c = load();
  const subjects = ['MATH', 'PHYSICS', 'BIOLOGY', 'CHEMISTRY', 'GEOGRAPHY', 'ENGLISH', 'KAZAKH', 'ICT'];
  const input = data([child('C1', subjects)], subjects.map((subject, i) => volunteer(`V${i}`, [subject])));
  const result = c.UirenMatching.run(input, { assignments: [], declines: [] }, settings());
  const specs = c.UirenViews.build(input, result, settings());
  assert.equal(specs.main.rows.length, 1); assert.equal(specs.main.groups, 8); assert.equal(specs.main.headers.length, 9 + 8 * 6);
  assert.equal(specs.main.rows[0].length, 57);
  for (let i = 0; i < 57; i++) assert.equal(typeof specs.main.notes[0][i], 'string');
});
test('two siblings keep separate rows and source contacts', () => {
  const c = load(), input = data([child('C1'), child('C2')], [volunteer('V1'), volunteer('V2')]);
  const result = c.UirenMatching.run(input, { assignments: [], declines: [] }, settings());
  const specs = c.UirenViews.build(input, result, settings());
  assert.equal(specs.main.rows.length, 2); assert.equal(specs.main.rows[0][4], specs.main.rows[1][4]);
  assert.notEqual(specs.main.rows[0][0], specs.main.rows[1][0]);
});
test('transient view failure preserves ownership marker and a second render recovers', () => {
  const e = environment(), prepared = e.prepare(), main = e.target.getSheetByName('Назначения');
  main.failNextWrite = true;
  assert.throws(() => e.context.UirenViews.render(prepared.input, prepared.result, settings(), e.target), /VIEW_WRITE_FAILED/);
  assert.equal(main.getRange('A1').getNote(), e.context.UirenStore.marker + ':Назначения');
  e.context.UirenViews.render(prepared.input, prepared.result, settings(), e.target);
  assert.equal(main.values[1][0], 'C1');
});
test('reserve reflects engine NEEDS_REVIEW and registration stays Date', () => {
  const c = load(), input = data([], [volunteer('BAD', ['MATH'], { registeredAt: new Date('invalid') }), volunteer('GOOD')]);
  const result = c.UirenMatching.run(input, { assignments: [], declines: [] }, settings());
  const specs = c.UirenViews.build(input, result, settings());
  assert.equal(specs.reserve.rows.find(row => row[0] === 'BAD')[11], 'NEEDS_REVIEW');
  assert.equal(Object.prototype.toString.call(specs.reserve.rows.find(row => row[0] === 'GOOD')[10]), '[object Date]');
});
test('real view writer supports dynamic filters, native dates, statuses and escaped formulas', () => {
  const e = environment(), input = data([child('C1', ['MATH'], { name: '=malicious()' })], [volunteer('V1'), volunteer('V2')]);
  e.prepare(input);
  const main = e.target.getSheetByName('Назначения'), reserve = e.target.getSheetByName('Резерв');
  assert.equal(main.values[1][1], "'=malicious()"); assert.equal(main.frozenRows, 1); assert.equal(main.frozenColumns, 2);
  assert.ok(main.validations.some(rule => rule.column === 14));
  assert.ok(reserve.numberFormats.some(format => format.column === 11));
});
test('physical blank rows do not shift selected request identity', () => {
  const e = environment(); const { result } = e.prepare();
  const main = e.target.getSheetByName('Назначения');
  main.values.splice(1, 0, []); main.notes.splice(1, 0, []);
  const state = e.context.UirenStore.readState(e.target);
  const selection = e.context.UirenViews.selectRequest(e.target, state, main.getRange(3, 14));
  assert.equal(selection.requestId, result.assignments[0].requestId);
  assert.throws(() => e.context.UirenViews.selectRequest(e.target, state, main.getRange(2, 14)), /STALE_VIEW/);
});
test('manual confirm cannot occupy volunteer in another request', () => {
  const c = load(), input = data([child('C1'), child('C2')], [volunteer('V1'), volunteer('V2')]);
  const result = c.UirenMatching.run(input, { assignments: [], declines: [] }, settings()), state = { assignments: result.assignments, declines: [] };
  assert.throws(() => c.UirenActions.apply(input, state, result.assignments[0].requestId, 'REPLACE', { volunteerId: result.assignments[1].volunteerId, now: NOW }), /VOLUNTEER_BUSY/);
});
test('conditional replacement requires explicit language agreement and stays manual PENDING', () => {
  const c = load(), input = data([child()], [volunteer('KZ', ['MATH'], { languages: ['KZ'], otherLanguage: true })]);
  const result = c.UirenMatching.run(input, { assignments: [], declines: [] }, settings()), state = { assignments: result.assignments, declines: [] }, id = result.assignments[0].requestId;
  assert.throws(() => c.UirenActions.apply(input, state, id, 'REPLACE', { volunteerId: 'KZ', now: NOW }), /LANGUAGE_CONFIRMATION_REQUIRED/);
  const decision = c.UirenActions.apply(input, state, id, 'REPLACE', { volunteerId: 'KZ', languageConfirmed: true, now: NOW });
  assert.equal(decision.assignment.status, 'PENDING'); assert.equal(decision.assignment.origin, 'MANUAL'); assert.equal(decision.assignment.languageConfirmed, true);
});
test('replacement to exact language clears prior conditional acknowledgment', () => {
  const c = load(), input = data([child()], [volunteer('KZ', ['MATH'], { languages: ['KZ'], otherLanguage: true }), volunteer('RU')]);
  const id = c.UirenMatching.requestId('C1', 'MATH');
  const state = { assignments: [{ requestId: id, childId: 'C1', subject: 'MATH', volunteerId: 'KZ', status: 'PENDING', origin: 'MANUAL', languageConfirmed: true, revision: 3 }], declines: [] };
  const result = c.UirenActions.apply(input, state, id, 'REPLACE', { volunteerId: 'RU', languageConfirmed: true, now: NOW });
  assert.equal(result.assignment.languageConfirmed, false);
});
test('decline persists and reset is an explicit separate action', () => {
  const c = load(), input = data(), result = c.UirenMatching.run(input, { assignments: [], declines: [] }, settings()), id = result.assignments[0].requestId;
  const declined = c.UirenActions.apply(input, { assignments: result.assignments, declines: [] }, id, 'DECLINE', { now: NOW });
  assert.equal(declined.assignment.status, 'DECLINED'); assert.equal(declined.state.declines.length, 1);
  assert.throws(() => c.UirenActions.apply(input, declined.state, id, 'REPLACE', { volunteerId: 'V1', now: NOW }), /PAIR_DECLINED/);
  const reset = c.UirenActions.apply(input, declined.state, id, 'RESET_DECLINE', { now: NOW });
  assert.equal(reset.assignment.status, 'NO_MATCH'); assert.equal(reset.state.declines.length, 0);
});
test('authoritative history restores tampered and missing manual decisions', () => {
  const c = load(), assignment = { requestId: 'R1', childId: 'C1', subject: 'MATH', volunteerId: 'V1', status: 'CONFIRMED', origin: 'MANUAL', revision: 3 };
  const history = [{ operation: 'CONFIRM', request_id: 'R1', assignment_json: JSON.stringify(assignment), decline_delta_json: '' }];
  const altered = { ...assignment, volunteerId: 'V2', status: 'NO_MATCH' };
  assert.equal(c.UirenStore.materialize([c.UirenStore.toStateRow(altered)], history).assignments[0].volunteerId, 'V1');
  assert.equal(c.UirenStore.materialize([], history).assignments[0].status, 'CONFIRMED');
});
test('unlogged CONFIRMED or manual state is rejected', () => {
  const c = load();
  for (const assignment of [{ status: 'CONFIRMED', origin: 'AUTO' }, { status: 'PENDING', origin: 'MANUAL' }, { status: 'DECLINED', origin: 'MANUAL' }]) {
    assert.throws(() => c.UirenStore.materialize([c.UirenStore.toStateRow({ requestId: 'R1', childId: 'C1', subject: 'MATH', volunteerId: 'V1', ...assignment })], []), /UNRECORDED_DECISION/);
  }
});
test('automatic reallocation audit stores both snapshots without restoring obsolete automatic state', () => {
  const c = load(), before = { requestId: 'R1', childId: 'C1', subject: 'MATH', volunteerId: 'V1', status: 'PENDING', origin: 'AUTO', revision: 1 }, after = { ...before, volunteerId: 'V2', revision: 2 };
  const changes = c.UirenStore.autoChanges([before], [after], NOW, 'A-test');
  assert.equal(changes.length, 1); assert.equal(JSON.parse(changes[0].previous_assignment_json).volunteerId, 'V1');
  assert.equal(JSON.parse(changes[0].assignment_json).volunteerId, 'V2');
  const later = { ...after, volunteerId: 'V3', revision: 3 };
  assert.equal(c.UirenStore.materialize([c.UirenStore.toStateRow(later)], changes).assignments[0].volunteerId, 'V3');
});
test('source reader keeps actual Date values and never writes to sources', () => {
  const e = environment(), source = new Book(IDS.volunteers), rawDate = new Date('2026-11-20T10:00:00Z');
  source.tabs = [new Sheet('Ответы', [['Отметка времени'], [rawDate]])]; source.tabs[0].readOnly = true; e.sources[IDS.volunteers] = source;
  const result = e.context.UirenStore.readSource(e.context.UirenConfig.get(), 'volunteers');
  assert.equal(result.rows[0][0], rawDate); assert.equal(source.tabs[0].writes, 0);
});
test('full three-workbook mock: setup → real import → matching → all three rendered views', () => {
  const e = environment(), fixture = JSON.parse(fs.readFileSync(path.join(__dirname, '../test-data/import-fixtures.json'), 'utf8'));
  for (const entity of ['children', 'volunteers']) {
    const source = new Book(IDS[entity]), values = [fixture[entity].headers].concat(fixture[entity].rows.map(row => row.slice()));
    if (entity === 'volunteers') values.slice(1).forEach((row, index) => { row[0] = new Date(`2026-11-18T0${5 + index}:00:00.000Z`); });
    source.tabs = [new Sheet(fixture[entity].sheetName, values)]; source.tabs[0].readOnly = true; e.sources[IDS[entity]] = source;
  }
  e.context.runMatching();
  const firstState = plain(e.context.UirenStore.readState(e.target));
  assert.equal(firstState.assignments.length, 3);
  assert.equal(firstState.assignments.filter(row => row.status === 'PENDING').length, 2);
  assert.equal(firstState.assignments.filter(row => row.status === 'NO_MATCH').length, 1);
  assert.equal(e.target.getSheetByName('Назначения').getLastRow(), 3);
  assert.equal(e.target.getSheetByName('Резерв').getLastRow(), 2);
  assert.ok(e.target.getSheetByName('Запасные кандидаты').values.some(row => row.includes('LANGUAGE_CONFIRMATION_REQUIRED')));
  assert.equal(e.sources[IDS.children].tabs[0].writes, 0); assert.equal(e.sources[IDS.volunteers].tabs[0].writes, 0);
  e.context.runMatching();
  assert.deepEqual(plain(e.context.UirenStore.readState(e.target)), firstState);
});
test('an unavailable source after successful full run cannot reuse stale data or overwrite assignments', () => {
  const e = environment(), fixture = JSON.parse(fs.readFileSync(path.join(__dirname, '../test-data/import-fixtures.json'), 'utf8'));
  for (const entity of ['children', 'volunteers']) {
    const source = new Book(IDS[entity]); source.tabs = [new Sheet(fixture[entity].sheetName, [fixture[entity].headers].concat(fixture[entity].rows))]; source.tabs[0].readOnly = true; e.sources[IDS[entity]] = source;
  }
  e.context.runMatching(); const before = plain(e.context.UirenStore.readState(e.target)), registryBefore = plain(e.context.UirenStore.readRegistry(e.target));
  delete e.sources[IDS.children]; e.context.runMatching();
  assert.deepEqual(plain(e.context.UirenStore.readState(e.target)), before);
  assert.deepEqual(plain(e.context.UirenStore.readRegistry(e.target)), registryBefore);
  assert.ok(e.context.UirenStore.read('System_Errors', e.target).some(row => row.code === 'SOURCE_READ_FAILED'));
});
test('reserve-only refresh persists original registration and stable ID before earliest source row disappears', () => {
  const e = environment(), fixture = JSON.parse(fs.readFileSync(path.join(__dirname, '../test-data/import-fixtures.json'), 'utf8'));
  for (const entity of ['children', 'volunteers']) {
    const source = new Book(IDS[entity]); source.tabs = [new Sheet(fixture[entity].sheetName, [fixture[entity].headers].concat(fixture[entity].rows.map(row => row.slice())))]; source.tabs[0].readOnly = true; e.sources[IDS[entity]] = source;
  }
  const volunteerSheet = e.sources[IDS.volunteers].tabs[0], duplicate = volunteerSheet.values[1].slice();
  duplicate[0] = '21.11.2026 10:00:00'; volunteerSheet.values.push(duplicate);
  e.context.refreshReserveAndBackups();
  const initial = e.context.UirenStore.loadFresh(e.context.UirenConfig.get(), e.target).volunteers.find(row => row.email === 'volunteer-a@example.invalid');
  assert.ok(e.context.UirenStore.readRegistry(e.target).volunteers.some(entry => entry.id === initial.id));
  volunteerSheet.values.splice(1, 1); e.context.refreshReserveAndBackups();
  const after = e.context.UirenStore.loadFresh(e.context.UirenConfig.get(), e.target).volunteers.find(row => row.email === 'volunteer-a@example.invalid');
  assert.equal(after.id, initial.id); assert.equal(after.registeredAt.getTime(), initial.registeredAt.getTime());
  assert.equal(e.context.UirenStore.readState(e.target).assignments.length, 0);
});
test('source failure is sanitized and does not fall back to stored records', () => {
  const e = environment();
  assert.throws(() => e.context.UirenStore.readSource(e.context.UirenConfig.get(), 'children'), error => /SOURCE_READ_FAILED/.test(error.message) && !error.message.includes('private@example.invalid'));
});
test('setup is idempotent and refuses existing unrelated sheet', () => {
  const e = environment(); const n = e.target.tabs.length;
  e.context.UirenStore.setup(e.context.UirenConfig.get()); assert.equal(e.target.tabs.length, n);
  const original = e.target.getSheetByName('Назначения'); original.getRange('A1').setNote('other');
  assert.throws(() => e.context.UirenStore.setup(e.context.UirenConfig.get()), /EXISTING_SHEET_CONFLICT/);
});
test('menu confirmation happens before lock and manual history survives view failures', () => {
  const e = environment(); const { result } = e.prepare();
  e.context.UirenViews.render = () => { throw new Error('view quota'); };
  e.context.confirmSelectedAssignment();
  assert.equal(e.context.UirenStore.readState(e.target).assignments[0].status, 'CONFIRMED');
  const events = e.context.UirenStore.read('Assignment_History', e.target);
  assert.ok(events.some(event => event.operation === 'CONFIRM' && event.request_id === result.assignments[0].requestId));
});
test('consent withdrawal during confirmation prevents any manual commit', () => {
  const e = environment(); const { input } = e.prepare();
  e.ui.onConfirm = () => { input.volunteers[0].consent = 'DENIED'; };
  e.context.confirmSelectedAssignment();
  assert.equal(e.context.UirenStore.readState(e.target).assignments[0].status, 'PENDING');
  assert.equal(e.context.UirenStore.read('Assignment_History', e.target).filter(event => event.operation === 'CONFIRM').length, 0);
  assert.ok(e.alerts.some(args => String(args[0]).includes('STALE_DECISION')));
});
test('occupied lock prevents any decision', () => {
  const e = environment(); e.prepare(); e.lock.busy = true;
  e.context.confirmSelectedAssignment();
  assert.equal(e.context.UirenStore.readState(e.target).assignments[0].status, 'PENDING');
});
test('dropdown edit queues explicit intent and leaves authoritative status until menu application', () => {
  const e = environment(); e.prepare();
  const main = e.target.getSheetByName('Назначения'), range = main.getRange(2, 14);
  range.setValues([['CONFIRMED']]);
  e.context.queueStatusEdit({ source: e.target, range, value: 'CONFIRMED', oldValue: 'PENDING' });
  assert.equal(e.context.UirenStore.readState(e.target).assignments[0].status, 'PENDING'); assert.equal(range.getValue(), 'PENDING');
  const intents = e.context.UirenStore.read('Overrides', e.target); assert.equal(intents.length, 1); assert.equal(intents[0].status, 'PENDING_REVIEW');
  e.context.applyQueuedStatusChange();
  assert.equal(e.context.UirenStore.readState(e.target).assignments[0].status, 'CONFIRMED'); assert.equal(e.context.UirenStore.read('Overrides', e.target)[0].status, 'APPLIED');
});
test('duplicate installed edit events create one queued intent', () => {
  const e = environment(); e.prepare(); const range = e.target.getSheetByName('Назначения').getRange(2, 14), event = { source: e.target, range, value: 'CONFIRMED', oldValue: 'PENDING' };
  e.context.queueStatusEdit(event); e.context.queueStatusEdit(event);
  assert.equal(e.context.UirenStore.read('Overrides', e.target).length, 1);
});
test('stale dropdown revision cannot confirm a newer volunteer', () => {
  const c = load(), input = data(), result = c.UirenMatching.run(input, { assignments: [], declines: [] }, settings()), assignment = result.assignments[0];
  assert.throws(() => c.UirenActions.apply(input, { assignments: result.assignments, declines: [] }, assignment.requestId, 'CONFIRM', { expectedRevision: assignment.revision + 1, now: NOW }), /STALE_DECISION/);
});
test('trigger installation replaces only owned matching handlers and creates no duplicates', () => {
  const e = environment(); e.triggers.push({ getHandlerFunction: () => 'unrelatedHandler' });
  e.context.installTriggers(); e.context.installTriggers();
  assert.equal(e.triggers.filter(trigger => trigger.getHandlerFunction() === 'scheduledMatching').length, 1);
  assert.equal(e.triggers.filter(trigger => trigger.getHandlerFunction() === 'queueStatusEdit').length, 1);
  assert.equal(e.triggers.filter(trigger => trigger.getHandlerFunction() === 'unrelatedHandler').length, 1);
});
test('timer respects current administrator authorization', () => {
  const e = environment(); e.prepare(); e.context.__properties.UIREN_ADMIN_EMAILS = 'different@example.invalid';
  assert.throws(() => e.context.scheduledMatching(), /COORDINATOR_REQUIRED/);
});
test('refresh-only leaves current main assignments intact even if earlier volunteer appears', () => {
  const e = environment(); const { input } = e.prepare();
  const before = plain(e.context.UirenStore.readState(e.target));
  input.volunteers.push(volunteer('EARLY', ['MATH'], { registeredAt: new Date('2026-11-01T00:00:00Z') }));
  e.context.refreshReserveAndBackups();
  assert.deepEqual(plain(e.context.UirenStore.readState(e.target)), before);
  assert.ok(e.target.getSheetByName('Резерв').values.some(row => row[0] === 'EARLY'));
});
