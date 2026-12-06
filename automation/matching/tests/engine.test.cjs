const test = require('node:test');
const assert = require('node:assert/strict');
const { load, plain } = require('./helpers.cjs');
const context = load(['Utils.gs', 'Matching.gs']);
const E = context.UirenMatching;
const now = '2026-11-22T10:00:00.000Z';
const config = { now };
const clone = value => structuredClone(value);

function child(id = 'C-1', change = {}) {
  return { id, name: `Вымышленный ребёнок ${id}`, grade: '4', parentName: 'Вымышленный родитель', parentEmail: 'fictional@example.invalid', parentPhone: '70000000000', languages: ['RU'], subjects: ['MATH'], days: 'Понедельник', difficulties: 'Синтетическая запись', needsReview: false, ...change };
}
function volunteer(id = 'V-1', change = {}) {
  return { id, name: `Вымышленный волонтёр ${id}`, email: `${id.toLowerCase()}@example.invalid`, phone: '70000000001', grade: '10', subjects: ['MATH'], languages: ['RU'], otherLanguage: false, experience: 'Для теста', hours: 1, registeredAt: new Date('2026-11-01T08:00:00.000Z'), latestRegisteredAt: new Date('2026-11-01T08:00:00.000Z'), needsReview: false, consent: 'GRANTED', ...change };
}
function data(children = [child()], volunteers = [volunteer()]) { return { children, volunteers }; }
function run(d = data(), state = {}, settings = config) { return E.run(d, state, settings); }
function active(result) { return result.assignments.filter(row => ['PENDING', 'CONFIRMED'].includes(row.status)); }
function confirmed(d = data()) {
  const a = clone(run(d).assignments[0]); a.status = 'CONFIRMED'; a.origin = 'MANUAL'; a.revision = 2; return a;
}
function valid(result, d) {
  const current = active(result);
  assert.equal(new Set(current.map(a => a.volunteerId)).size, current.length);
  assert.equal(new Set(result.assignments.map(a => a.requestId)).size, result.assignments.length);
  const occupied = new Set(current.map(a => a.volunteerId));
  assert.equal(result.reserve.filter(v => occupied.has(v.id)).length, 0);
  assert.equal(result.backups.filter(b => occupied.has(b.volunteerId)).length, 0);
  assert.equal(E.validateState(d, { assignments: result.assignments }).filter(i => i.severity === 'ERROR').length, 0);
}

test('01: один ребёнок, предмет и волонтёр дают PENDING, а не CONFIRMED', () => {
  const d = data(); const r = run(d); assert.equal(r.assignments.length, 1); assert.equal(r.assignments[0].status, 'PENDING'); assert.equal(r.assignments[0].volunteerId, 'V-1'); valid(r, d);
});
test('02: количество предметов не ограничено; каждый получает отдельного волонтёра', () => {
  const subjects = ['ENGLISH','RUSSIAN','KAZAKH','MATH','PHYSICS','BIOLOGY','GEOGRAPHY','ICT','CHEMISTRY','KAZAKH_HISTORY','WORLD_HISTORY','HISTORY','CHESS','ART','LOGIC'];
  const d = data([child('C-1', { subjects })], subjects.map((subject, i) => volunteer(`V-${i}`, { subjects: [subject] })));
  const r = run(d); assert.equal(active(r).length, subjects.length); valid(r, d);
});
test('03: два ребёнка одного родителя остаются разными запросами', () => {
  const d = data([child('C-1'), child('C-2')], [volunteer('V-1'), volunteer('V-2')]); const r = run(d);
  assert.equal(active(r).length, 2); assert.equal(new Set(r.assignments.map(a => a.childId)).size, 2); valid(r, d);
});
test('04: один волонтёр не назначается двум детям даже при большом числе часов', () => {
  const d = data([child('C-1'), child('C-2')], [volunteer('V-1', { hours: 100 })]); const r = run(d);
  assert.equal(active(r).length, 1); assert.equal(r.assignments.filter(a => a.status === 'NO_MATCH').length, 1); valid(r, d);
});
test('05: время регистрации важнее опыта, часов и пользовательских баллов', () => {
  const d = data([child()], [volunteer('EARLY', { registeredAt: new Date('2026-10-01T00:00:00Z'), experience: '', hours: 0, score: 0 }), volunteer('LATE', { registeredAt: new Date('2026-11-01T00:00:00Z'), experience: 'Много лет', hours: 100, score: 1000 })]);
  const r = run(d); assert.equal(active(r)[0].volunteerId, 'EARLY'); assert.equal(r.reserve[0].id, 'LATE');
});
test('06: несовпадение языка исключает основное назначение и обычный запасной вариант', () => {
  const r = run(data([child()], [volunteer('V-1', { languages: ['KZ'] })])); assert.equal(active(r).length, 0); assert.equal(r.assignments[0].status, 'NO_MATCH'); assert.equal(r.backups.length, 0);
});
test('07: ANY у ребёнка допускает RU и KZ, множественные языки тоже поддерживаются', () => {
  for (const language of ['RU', 'KZ']) {
    const d = data([child('C-1', { languages: ['ANY'] })], [volunteer('V-1', { languages: [language] })]); assert.equal(active(run(d)).length, 1);
  }
  assert.equal(active(run(data([child('C-1', { languages: ['RU', 'KZ'] })], [volunteer('V-1', { languages: ['KZ'] })]))).length, 1);
});
test('08: другой язык только в запасных и только с явным ручным подтверждением', () => {
  const d = data([child()], [volunteer('V-1', { languages: ['KZ'], otherLanguage: true })]); const r = run(d);
  assert.equal(active(r).length, 0); assert.equal(r.backups[0].compatibilityType, 'LANGUAGE_CONFIRMATION_REQUIRED'); assert.equal(r.reserve[0].id, 'V-1');
  assert.equal(E.compatibility(d.children[0], d.volunteers[0], 'MATH', false).ok, false);
  assert.equal(E.compatibility(d.children[0], d.volunteers[0], 'MATH', true).ok, true);
  const row = { ...clone(r.assignments[0]), status: 'PENDING', origin: 'MANUAL', volunteerId: 'V-1', languageConfirmed: true };
  const manual = run(d, { assignments: [row] }); assert.equal(active(manual).length, 1); valid(manual, d);
});
test('09: повтор канонического ID останавливает подбор, а не создаёт второго человека', () => {
  const r = run(data([child()], [volunteer(), volunteer()])); assert.equal(r.stats.blocked, true); assert.equal(active(r).length, 0); assert.ok(r.issues.some(i => i.code === 'DUPLICATE_ENTITY_ID'));
});
test('10: неподходящий предмет получает NO_MATCH', () => {
  const r = run(data([child()], [volunteer('V-1', { subjects: ['PHYSICS'] })])); assert.equal(r.assignments[0].status, 'NO_MATCH'); assert.equal(active(r).length, 0);
});
test('11: отказ сохраняется, старый кандидат исключён, запасной не становится основным сам', () => {
  const d = data([child()], [volunteer('V-1'), volunteer('V-2')]); const old = clone(run(d).assignments[0]); old.status = 'DECLINED'; old.origin = 'MANUAL';
  const r = run(d, { assignments: [old], declines: [{ requestId: old.requestId, volunteerId: old.volunteerId }] });
  assert.deepEqual(plain(r.assignments[0]), plain(old)); assert.equal(active(r).length, 0); assert.equal(r.backups.length, 1); assert.equal(r.backups[0].volunteerId, 'V-2');
});
test('12: новый волонтёр закрывает NO_MATCH при следующем запуске', () => {
  const d = data([child()], []); const first = run(d); assert.equal(first.assignments[0].status, 'NO_MATCH');
  d.volunteers.push(volunteer()); const second = run(d, { assignments: first.assignments }); assert.equal(second.assignments[0].status, 'PENDING'); assert.equal(second.assignments[0].requestId, first.assignments[0].requestId);
});
test('13: CONFIRMED сохраняется при появлении более раннего кандидата и повторном обновлении', () => {
  const d = data(); const row = confirmed(d); d.volunteers.push(volunteer('V-0', { registeredAt: new Date('2026-01-01T00:00:00Z') }));
  const r = run(d, { assignments: [row] }); assert.deepEqual(plain(r.assignments[0]), plain(row)); assert.equal(r.reserve[0].id, 'V-0'); valid(r, d);
});
test('14: увеличивающий путь исправляет случай, где жадный алгоритм даёт одну пару вместо двух', () => {
  const d = data([child('C-1', { subjects: ['MATH', 'ENGLISH'] })], [volunteer('EARLY', { subjects: ['MATH','ENGLISH'], registeredAt: new Date('2026-01-01T00:00:00Z') }), volunteer('LATE', { subjects: ['MATH'], registeredAt: new Date('2026-02-01T00:00:00Z') })]);
  const r = run(d); assert.equal(active(r).length, 2); assert.equal(r.assignments.find(a => a.subject === 'ENGLISH').volunteerId, 'EARLY'); valid(r, d);
});
test('15: порядок использует Date.getTime, не лексикографическую строку даты', () => {
  const d = data([child()], [volunteer('JAN', { registeredAt: new Date('2026-01-31T22:00:00Z') }), volunteer('FEB', { registeredAt: new Date('2026-02-01T01:00:00Z') })]); assert.equal(active(run(d))[0].volunteerId, 'JAN');
});
test('16: одинаковое время разрешается устойчивым ID, порядок входных строк не влияет', () => {
  const d = data([child()], [volunteer('V-B'), volunteer('V-A')]); const a = run(d); d.volunteers.reverse(); const b = run(d);
  assert.equal(active(a)[0].volunteerId, 'V-A'); assert.deepEqual(plain(a), plain(b));
});
test('17: класс и доступные дни не являются жёсткими ограничениями', () => {
  const d = data([child('C-1', { grade: '1', days: 'Понедельник' })], [volunteer('V-1', { grade: '7', hours: 0, days: 'Суббота' })]); assert.equal(active(run(d)).length, 1);
});
test('18: ручной PENDING не заменяется более ранним автоматическим кандидатом', () => {
  const d = data(); const row = clone(run(d).assignments[0]); row.origin = 'MANUAL'; d.volunteers.push(volunteer('V-0', { registeredAt: new Date('2026-01-01T00:00:00Z') }));
  const r = run(d, { assignments: [row] }); assert.deepEqual(plain(r.assignments[0]), plain(row)); valid(r, d);
});
test('19: две подтверждённые пары на одного волонтёра блокируют новый автоматический подбор', () => {
  const d = data([child('C-1'), child('C-2'), child('C-3')], [volunteer('V-1'), volunteer('V-2')]);
  const first = confirmed(data([d.children[0]], [d.volunteers[0]])); const second = { ...clone(first), requestId: E.requestId('C-2','MATH'), childId: 'C-2', childSnapshot: d.children[1] };
  const r = run(d, { assignments: [first, second] }); assert.equal(r.stats.blocked, true); assert.equal(r.stats.matchedByAlgorithm, 0); assert.ok(r.issues.some(i => i.code === 'VOLUNTEER_CAPACITY_CONFLICT')); assert.equal(r.assignments.filter(a => a.status === 'CONFIRMED').length, 2);
});
test('20: исчезновение ребёнка или наставника не уничтожает CONFIRMED и снимок', () => {
  const d = data(); const row = confirmed(d); const r = run(data([], []), { assignments: [row] });
  assert.equal(r.assignments.length, 1); assert.equal(r.assignments[0].status, 'CONFIRMED'); assert.equal(r.assignments[0].volunteerId, row.volunteerId); assert.equal(r.assignments[0].reviewRequired, true); assert.ok(r.assignments[0].childSnapshot);
});
test('21: изменение предмета подтверждённой пары требует проверки, без тихой замены', () => {
  const d = data(); const row = confirmed(d); d.volunteers[0].subjects = ['PHYSICS']; const r = run(d, { assignments: [row] });
  assert.equal(r.stats.blocked, true); assert.equal(r.assignments[0].volunteerId, row.volunteerId); assert.equal(r.assignments[0].status, 'CONFIRMED');
});
test('22: резерв содержит всех свободных, включая неполные заявки, но неполные не назначаются', () => {
  const d = data([child()], [volunteer('A', { consent: 'DENIED' }), volunteer('B', { consent: 'UNKNOWN' }), volunteer('C', { needsReview: true }), volunteer('D', { registeredAt: new Date(NaN) })]);
  const r = run(d); assert.equal(active(r).length, 0); assert.equal(r.reserve.length, 4); assert.equal(r.backups.length, 0); assert.ok(r.reserve.every(v => v.status !== 'FREE'));
});
test('23: нераспознанный или пустой предмет остаётся видимым NEEDS_REVIEW', () => {
  for (const subjects of [[], ['UNKNOWN:предмет без однозначного соответствия']]) {
    const r = run(data([child('C-1', { subjects })])); assert.equal(r.assignments.length, 1); assert.equal(r.assignments[0].status, 'NEEDS_REVIEW');
  }
});
test('24: запасные содержат всех свободных; один свободный может повторяться для разных детей', () => {
  const d = data([child('C-1'), child('C-2')], [volunteer('V-1'), volunteer('V-2'), volunteer('V-3'), volunteer('V-4')]); const r = run(d);
  assert.equal(active(r).length, 2); assert.equal(r.reserve.length, 2); assert.equal(r.backups.length, 4); valid(r, d);
});
test('25: точный язык в запасных выше более раннего условного кандидата', () => {
  const d = data([child()], [volunteer('MAIN', { registeredAt: new Date('2025-01-01T00:00:00Z') }), volunteer('CONDITIONAL', { languages: ['KZ'], otherLanguage: true, registeredAt: new Date('2025-02-01T00:00:00Z') }), volunteer('EXACT', { registeredAt: new Date('2026-01-01T00:00:00Z') })]);
  const r = run(d); assert.deepEqual(plain(r.backups.map(b => b.volunteerId)), ['EXACT','CONDITIONAL']); assert.deepEqual(plain(r.backups.map(b => b.rank)), [1,2]);
});
test('26: повторный запуск сохраняет ID, ревизию, время создания и выбранные пары', () => {
  const d = data([child('C-1'), child('C-2')], [volunteer('V-1'), volunteer('V-2'), volunteer('V-3')]); const first = run(d); const second = run(d, { assignments: first.assignments }, { now: '2026-11-23T10:00:00Z' });
  assert.deepEqual(plain(first.assignments), plain(second.assignments)); assert.deepEqual(plain(first.backups), plain(second.backups));
});
test('27: предыдущий отказ пары продолжает действовать после ручной замены', () => {
  const d = data([child()], [volunteer('V-1'), volunteer('V-2'), volunteer('V-3')]); const old = run(d).assignments[0];
  const replaced = { ...clone(old), volunteerId: 'V-2', origin: 'MANUAL', revision: 2 };
  const r = run(d, { assignments: [replaced], declines: [{ requestId: old.requestId, volunteerId: 'V-1' }] });
  assert.equal(active(r)[0].volunteerId, 'V-2'); assert.equal(r.backups.some(b => b.volunteerId === 'V-1'), false); assert.equal(r.reserve.some(v => v.id === 'V-1'), true);
});
test('28: исходные структуры не изменяются ядром', () => {
  const d = data(); const state = { assignments: [] }; const before = clone(d); run(d, state); assert.deepEqual(d, before); assert.deepEqual(state, { assignments: [] });
});
test('29: неподтверждённый условный manual PENDING выявляется проверкой состояния', () => {
  const d = data([child()], [volunteer('V-1', { languages: ['KZ'], otherLanguage: true })]);
  const row = { requestId: E.requestId('C-1','MATH'), childId: 'C-1', subject: 'MATH', volunteerId: 'V-1', status: 'PENDING', origin: 'MANUAL', languageConfirmed: false };
  assert.ok(E.validateState(d, { assignments: [row] }).some(i => i.code === 'FROZEN_ASSIGNMENT_REVIEW' && i.severity === 'ERROR'));
});
test('30: AUTO PENDING после изменения согласия не сохраняет занятого волонтёра', () => {
  const d = data(); const old = clone(run(d).assignments[0]); d.volunteers[0].consent = 'DENIED'; const r = run(d, { assignments: [old] });
  assert.equal(r.stats.blocked, false); assert.equal(active(r).length, 0); assert.equal(r.assignments[0].status, 'NO_MATCH'); assert.equal(r.reserve[0].status, 'CONSENT_DENIED');
});
test('31: дополнительный канонический предмет из явной конфигурации поддерживается без лимита направлений', () => {
  const d = data([child('C-1', { subjects: ['CHINESE'] })], [volunteer('V-1', { subjects: ['CHINESE'] })]);
  const r = run(d); assert.equal(active(r).length, 1); assert.equal(r.assignments[0].subject, 'CHINESE'); valid(r, d);
});
test('32: обновление резерва не заменяет AUTO PENDING более ранним кандидатом', () => {
  const d = data(); const first = run(d); d.volunteers.push(volunteer('V-0', { registeredAt: new Date('2025-01-01T00:00:00Z') }));
  const r = E.refresh(d, { assignments: first.assignments }, config);
  assert.deepEqual(plain(r.assignments), plain(first.assignments)); assert.equal(r.reserve[0].id, 'V-0'); assert.equal(r.backups[0].volunteerId, 'V-0'); assert.equal(r.stats.matchedByAlgorithm, 0); valid(r, d);
});
test('33: обновление запасных не превращает NO_MATCH в основное предложение', () => {
  const d = data([child()], []); const first = run(d); d.volunteers.push(volunteer()); const r = E.refresh(d, { assignments: first.assignments }, config);
  assert.deepEqual(plain(r.assignments), plain(first.assignments)); assert.equal(r.assignments[0].status, 'NO_MATCH'); assert.equal(r.backups.length, 1); assert.equal(r.reserve.length, 1); valid(r, d);
});
test('34: обновление запасных сохраняет занятость устаревшего PENDING до общего пересчёта', () => {
  const d = data(); const first = run(d); d.volunteers[0].consent = 'DENIED'; const r = E.refresh(d, { assignments: first.assignments }, config);
  assert.deepEqual(plain(r.assignments), plain(first.assignments)); assert.equal(r.reserve.length, 0); assert.equal(r.backups.length, 0); assert.ok(r.issues.some(i => i.code === 'STALE_AUTO_PENDING'));
});
