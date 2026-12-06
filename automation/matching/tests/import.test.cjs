const test = require('node:test');
const assert = require('node:assert/strict');
const { load, plain } = require('./helpers.cjs');
const ctx = load(['Utils.gs', 'Normalization.gs', 'Import.gs']);
const N = ctx.UirenNormalize;
const I = ctx.UirenImport;
const childHeaders = ['Родитель', 'Почта родителя', 'Номер родителя', 'Ребёнок', 'Класс', 'Предмет', 'Конкретные сложности по предмету', 'Язык преподавания', 'Удобные дни'];
const volunteerHeaders = ['Отметка времени', 'Адрес электронной почты', 'Баллы', 'Ваше ФИО / Сіздің аты-жөніңіз', 'Ваш класс / Сіздің сыныбыңыз', 'Выбранные предметы преподавания / Таңдалған пәндер', 'Предпочитаемый язык преподавания / Оқыту тілі', 'Возможность преподавать на другом языке при нехватке волонтёров / Басқа тілде оқыту', 'Опыт преподавания / Оқыту тәжірибесі', 'Количество доступных часов в неделю', 'Номер телефона WhatsApp', 'Согласие на обработку данных'];
function child(name = 'Вымышленный ребёнок А', subjects = 'Математика', overrides = {}) {
  const values = { 'Родитель': 'Вымышленный родитель', 'Почта родителя': 'parent@example.invalid', 'Номер родителя': '+70000000001', 'Ребёнок': name, 'Класс': '4', 'Предмет': subjects, 'Конкретные сложности по предмету': 'Вымышленная учебная задача', 'Язык преподавания': 'Русский', 'Удобные дни': 'Понедельник', ...overrides };
  return childHeaders.map(header => values[header] ?? '');
}
function volunteer(overrides = {}) {
  const defaults = [new Date('2026-11-19T08:00:00Z'), 'volunteer@example.invalid', 999, 'Вымышленный волонтёр А', '11', 'Математика', 'Русский', 'Да', 'Учебный опыт', '4', '+70000000002', 'Да'];
  const values = Object.fromEntries(volunteerHeaders.map((header, index) => [header, defaults[index]]));
  Object.assign(values, overrides);
  return volunteerHeaders.map(header => values[header] ?? '');
}
function source(headers, rows, name) { return { headers, rows, spreadsheetId: `FICTIONAL-${name}`, sheetName: 'Синтетические ответы' }; }
function build(children = [child()], volunteers = [volunteer()], registry = {}, config = {}) {
  return I.build(source(childHeaders, children, 'children'), source(volunteerHeaders, volunteers, 'volunteers'), registry, { timezoneOffsetMinutes: 300, ...config });
}
function vol(overrides) { return volunteer(overrides); }
const H = {
  time: volunteerHeaders[0], email: volunteerHeaders[1], score: volunteerHeaders[2], name: volunteerHeaders[3], grade: volunteerHeaders[4], subjects: volunteerHeaders[5], languages: volunteerHeaders[6], other: volunteerHeaders[7], experience: volunteerHeaders[8], hours: volunteerHeaders[9], phone: volunteerHeaders[10], consent: volunteerHeaders[11]
};

test('предметы: русское и казахское название одного предмета не дублируются', () => {
  assert.deepEqual(plain(N.subjects(' Английский язык / Ағылшын тілі ; английский ')), { values: ['ENGLISH'], unknown: [] });
  assert.deepEqual(plain(N.subjects('Қазақстан тарихы / История Казахстана, Всемирная история')), { values: ['KAZAKH_HISTORY', 'WORLD_HISTORY'], unknown: [] });
});
test('предметы: восемь и более предметов сохраняются без произвольного лимита', () => {
  const value = 'Английский язык; Математика; Физика; Биология; География; Информатика; Химия; Қазақстан тарихы; Всемирная история';
  assert.equal(N.subjects(value).values.length, 9);
  assert.equal(build([child('Тестовый ребёнок', value)]).children[0].subjects.length, 9);
});
test('предметы: неизвестное значение сохраняется для ручной проверки и не угадывается', () => {
  const result = build([child('Тестовый ребёнок', 'Математика, неясный предмет')]);
  assert.ok(result.children[0].subjects.includes('UNKNOWN:неясный предмет'));
  assert.equal(result.children[0].needsReview, true);
  assert.ok(result.issues.some(issue => issue.code === 'UNKNOWN_SUBJECT'));
});
test('предметы: явные дополнительные алиасы расширяют справочник', () => {
  const result = build([child('Тестовый ребёнок', 'Китайский язык')], [vol({ [H.subjects]: 'Қытай тілі' })], {}, { subjectAliases: { 'китайский язык': 'CHINESE', 'қытай тілі': 'CHINESE' } });
  assert.deepEqual(plain(result.children[0].subjects), ['CHINESE']);
  assert.deepEqual(plain(result.volunteers[0].subjects), ['CHINESE']);
  assert.equal(result.children[0].needsReview, false);
});
test('языки: RU/KZ/ANY и множественные значения, английский предмет не становится языком', () => {
  assert.deepEqual(plain(N.languages('Русский / Орыс тілі; Қазақ тілі')), { values: ['RU', 'KZ'], unknown: [] });
  assert.deepEqual(plain(N.languages('Не имеет значения / Маңызды емес')), { values: ['ANY'], unknown: [] });
  assert.deepEqual(plain(N.languages('Английский')), { values: [], unknown: ['английский'] });
});
test('согласие и другой язык: обычные Да/Иә/Нет/Жоқ и полные ответы', () => {
  for (const value of ['Да', 'Иә', 'Ия', 'Я согласен на обработку персональных данных', 'Келісемін', 'Да, при необходимости']) assert.equal(N.yesNo(value), true, value);
  for (const value of ['Нет', 'Жоқ', 'Не согласен', 'Келіспеймін']) assert.equal(N.yesNo(value), false, value);
  assert.equal(N.yesNo('не знаю'), null);
  assert.equal(N.consent(''), 'UNKNOWN');
});
test('даты: реальный Date, локальный dd.MM.yyyy и ISO с зоной', () => {
  assert.equal(N.date(new Date('2026-11-19T08:00:00Z')).getTime(), Date.parse('2026-11-19T08:00:00Z'));
  assert.equal(N.date('19.11.2026 13:25:30').toISOString(), '2026-11-19T08:25:30.000Z');
  assert.equal(N.date('2026-11-19T13:25:30+05:00').toISOString(), '2026-11-19T08:25:30.000Z');
  assert.equal(N.date('19/11/2026 13:25').toISOString(), '2026-11-19T08:25:00.000Z');
});
test('даты: переполнение календаря, неоднозначный текст и серийное число не угадываются', () => {
  for (const value of ['31.02.2026 13:00', '2026-02-30T13:00Z', '19.11.2026 25:00', 'yesterday', 46345, new Date(NaN)]) assert.equal(N.date(value), null, String(value));
});
test('контакты нормализуются без использования ФИО в качестве единственного ключа', () => {
  assert.equal(N.email(' VOLUNTEER@EXAMPLE.INVALID '), 'volunteer@example.invalid');
  assert.equal(N.phone('8 (000) 000-00-02'), '+70000000002');
  assert.equal(N.phone('+7 000 000 00 02'), '+70000000002');
  assert.equal(N.phone('позвоните позже'), '');
});
test('длинные двуязычные заголовки распознаны, Баллы не участвуют в данных', () => {
  const result = build();
  assert.equal(result.volunteers[0].name, 'Вымышленный волонтёр А');
  assert.equal(result.volunteers[0].needsReview, false);
  assert.deepEqual(plain(result.volunteers[0].subjects), ['MATH']);
  assert.equal(result.diagnostics.volunteers.map.languages, 6);
  assert.equal(result.diagnostics.volunteers.map.otherLanguage, 7);
  assert.equal('score' in result.volunteers[0], false);
  assert.equal(JSON.stringify(result).includes('999'), false);
});
test('одинаково подходящие заголовки останавливают импорт; override разрешает неоднозначность', () => {
  const headers = [...volunteerHeaders, 'Предпочитаемый язык преподавания / Оқыту тілі'];
  const rows = [volunteer().concat('Казахский')];
  assert.throws(() => I.build(source(childHeaders, [child()], 'children'), source(headers, rows, 'volunteers'), {}, {}), /HEADER_MAPPING/);
  const result = I.build(source(childHeaders, [child()], 'children'), source(headers, rows, 'volunteers'), {}, { volunteers: { headerOverrides: { languages: 7 } } });
  assert.deepEqual(plain(result.volunteers[0].languages), ['RU']);
});
test('точный явный заголовок и отсутствие обязательного заголовка диагностируются', () => {
  const headers = volunteerHeaders.map(header => header === H.subjects ? 'Особый заголовок' : header);
  assert.throws(() => I.build(source(childHeaders, [child()], 'children'), source(headers, [volunteer()], 'volunteers'), {}, {}), /HEADER_MAPPING/);
  const result = I.build(source(childHeaders, [child()], 'children'), source(headers, [volunteer()], 'volunteers'), {}, { volunteers: { headerOverrides: { subjects: 'Особый заголовок' } } });
  assert.deepEqual(plain(result.volunteers[0].subjects), ['MATH']);
});
test('повторный волонтёр: поля последней анкеты, первоначальная дата сохраняется', () => {
  const first = vol({ [H.time]: new Date('2026-11-01T08:00:00Z'), [H.subjects]: 'Математика', [H.experience]: 'Старый опыт' });
  const latest = vol({ [H.time]: new Date('2026-11-19T08:00:00Z'), [H.subjects]: 'Физика', [H.experience]: 'Новый опыт' });
  const result = build([child()], [latest, first]);
  assert.equal(result.volunteers.length, 1);
  assert.equal(result.volunteers[0].registeredAt.toISOString(), '2026-11-01T08:00:00.000Z');
  assert.equal(result.volunteers[0].latestRegisteredAt.toISOString(), '2026-11-19T08:00:00.000Z');
  assert.deepEqual(plain(result.volunteers[0].subjects), ['PHYSICS']);
  assert.equal(result.volunteers[0].experience, 'Новый опыт');
});
test('первоначальное время и ID сохраняются, даже если ранняя строка удалена из источника', () => {
  const first = vol({ [H.time]: '01.11.2026 13:00:00' });
  const latest = vol({ [H.time]: '19.11.2026 13:00:00', [H.subjects]: 'Физика' });
  const initial = build([child()], [first, latest]);
  const refreshed = build([child()], [latest], initial.registry);
  assert.equal(refreshed.volunteers[0].id, initial.volunteers[0].id);
  assert.equal(refreshed.volunteers[0].registeredAt.toISOString(), '2026-11-01T08:00:00.000Z');
  assert.equal(refreshed.volunteers[0].needsReview, false);
});
test('сохранённая более новая анкета не забывается при регрессии источника', () => {
  const first = vol({ [H.time]: '01.11.2026 13:00:00' });
  const latest = vol({ [H.time]: '19.11.2026 13:00:00' });
  const initial = build([child()], [first, latest]);
  const stale = build([child()], [first], initial.registry);
  const again = build([child()], [first], stale.registry);
  assert.equal(stale.volunteers[0].needsReview, true);
  assert.equal(again.volunteers[0].needsReview, true);
  assert.ok(again.issues.some(issue => issue.code === 'SOURCE_REGISTRATION_REGRESSION'));
});
test('изменившийся телефон при прежнем email сохраняет волонтёра', () => {
  const initial = build();
  const result = build([child()], [vol({ [H.phone]: '+70000000003' })], initial.registry);
  assert.equal(result.volunteers[0].id, initial.volunteers[0].id);
  assert.equal(result.volunteers[0].phone, '+70000000003');
});
test('совпадение ФИО без совпадения контактов не объединяет разных волонтёров', () => {
  const result = build([child()], [vol(), vol({ [H.email]: 'different@example.invalid', [H.phone]: '+70000000003' })]);
  assert.equal(result.volunteers.length, 2);
  assert.notEqual(result.volunteers[0].id, result.volunteers[1].id);
});
test('разные email с общим телефоном направляются на ручную проверку', () => {
  const result = build([child()], [vol(), vol({ [H.email]: 'different@example.invalid', [H.name]: 'Другой вымышленный волонтёр' })]);
  assert.equal(result.volunteers[0].needsReview, true);
  assert.ok(result.issues.some(issue => issue.code === 'SHARED_CONTACT_CONFLICT'));
});
test('изменение ФИО у сохранённого контакта не меняет ID, но требует проверки', () => {
  const initial = build();
  const result = build([child()], [vol({ [H.name]: 'Иной человек' })], initial.registry);
  assert.equal(result.volunteers[0].id, initial.volunteers[0].id);
  assert.equal(result.volunteers[0].needsReview, true);
  assert.ok(result.issues.some(issue => issue.code === 'PERSISTED_NAME_CONFLICT'));
});
test('разные дети одного родителя остаются отдельными записями', () => {
  const result = build([child('Вымышленный ребёнок А'), child('Вымышленный ребёнок Б')]);
  assert.equal(result.children.length, 2);
  assert.notEqual(result.children[0].id, result.children[1].id);
});
test('повторные строки ребёнка объединяют предметы и сложности без дублей', () => {
  const result = build([child('Тестовый ребёнок', 'Математика', { 'Конкретные сложности по предмету': 'Вымышленная задача А' }), child('Тестовый ребёнок', 'Физика', { 'Конкретные сложности по предмету': 'Вымышленная задача Б' })]);
  assert.equal(result.children.length, 1);
  assert.deepEqual(plain(result.children[0].subjects), ['MATH', 'PHYSICS']);
  assert.equal(result.children[0].difficulties.PHYSICS, 'Вымышленная задача Б');
  assert.equal(result.children[0].needsReview, false);
});
test('полные тёзки одного родителя с разными явными ID не объединяются', () => {
  const headers = ['ID ребёнка', ...childHeaders], rows = [['A', ...child('Тестовый ребёнок')], ['B', ...child('Тестовый ребёнок')]];
  const result = I.build(source(headers, rows, 'children'), source(volunteerHeaders, [volunteer()], 'volunteers'), {}, {});
  assert.equal(result.children.length, 2);
  assert.notEqual(result.children[0].id, result.children[1].id);
});
test('противоречащие классы и языки повторных строк требуют проверки, а не угадывания', () => {
  const result = build([child('Тестовый ребёнок'), child('Тестовый ребёнок', 'Физика', { 'Класс': '5', 'Язык преподавания': 'Казахский' })]);
  assert.equal(result.children[0].needsReview, true);
  assert.ok(result.issues.some(issue => issue.code === 'CHILD_LANGUAGE_CONFLICT'));
});
test('пустые и некорректные поля видимы в данных с needsReview', () => {
  const result = build([child('Тестовый ребёнок', 'Математика', { 'Почта родителя': '', 'Номер родителя': '' })], [vol({ [H.time]: 'не дата', [H.email]: '', [H.phone]: '' })]);
  assert.equal(result.children[0].needsReview, true);
  assert.equal(result.volunteers[0].needsReview, true);
  assert.equal(result.volunteers[0].registeredAt, null);
});
test('число вместо ФИО не считается корректным именем', () => {
  const result = build([child('123')], [vol({ [H.name]: 0 })]);
  assert.equal(result.children[0].needsReview, true);
  assert.equal(result.volunteers[0].needsReview, true);
  assert.equal(result.issues.filter(issue => issue.code === 'INVALID_NAME').length, 2);
});
test('последний ответ согласия имеет приоритет и не подменяется старым', () => {
  const earlier = vol({ [H.time]: '01.11.2026 13:00:00', [H.consent]: 'Да' });
  const later = vol({ [H.time]: '19.11.2026 13:00:00', [H.consent]: 'Нет' });
  const denied = build([child()], [earlier, later]);
  assert.equal(denied.volunteers[0].consent, 'DENIED');
  assert.equal(denied.volunteers[0].needsReview, true);
  const granted = build([child()], [vol({ [H.time]: '01.11.2026 13:00:00', [H.consent]: 'Нет' }), vol({ [H.time]: '19.11.2026 13:00:00', [H.consent]: 'Да' })]);
  assert.equal(granted.volunteers[0].consent, 'GRANTED');
  assert.equal(granted.volunteers[0].needsReview, false);
});
test('одинаковое время разных обновлений не выбирает актуальную анкету догадкой', () => {
  const result = build([child()], [vol(), vol({ [H.subjects]: 'Физика' })]);
  assert.equal(result.volunteers[0].needsReview, true);
  assert.ok(result.issues.some(issue => issue.code === 'CONCURRENT_REGISTRATION_CONFLICT'));
});
test('различия регистра ФИО и порядка предметов не создают ложный конфликт дублей', () => {
  const result = build([child()], [vol({ [H.name]: '  ВЫМЫШЛЕННЫЙ ВОЛОНТЁР А ', [H.subjects]: 'Математика; Английский язык' }), vol({ [H.name]: 'Вымышленный волонтёр А', [H.subjects]: 'Ағылшын тілі; Математика' })]);
  assert.equal(result.volunteers.length, 1);
  assert.equal(result.volunteers[0].needsReview, false);
  assert.equal(result.issues.some(issue => issue.code === 'CONCURRENT_REGISTRATION_CONFLICT'), false);
});
test('перестановка строк сохраняет стабильные ID и результирующие данные', () => {
  const children = [child('Ребёнок А'), child('Ребёнок Б')];
  const volunteers = [vol(), vol({ [H.email]: 'second@example.invalid', [H.phone]: '+70000000003', [H.name]: 'Вымышленный волонтёр Б' })];
  const first = build(children, volunteers);
  const second = build([...children].reverse(), [...volunteers].reverse());
  assert.deepEqual(plain(first.children), plain(second.children));
  assert.deepEqual(plain(first.volunteers), plain(second.volunteers));
});
test('отсутствующие исходные строки не удаляют записи Identity_Registry', () => {
  const initial = build();
  const result = build([], [], initial.registry);
  assert.equal(result.registry.children.length, 1);
  assert.equal(result.registry.volunteers.length, 1);
  assert.equal(result.children.length, 0);
  assert.equal(result.volunteers.length, 0);
});
test('ошибки и диагностика не содержат персональные значения строк', () => {
  const result = build([child('Секретное тестовое имя', 'неясный предмет')], [vol({ [H.languages]: 'неясный язык' })]);
  const logs = JSON.stringify({ issues: result.issues, diagnostics: result.diagnostics });
  for (const forbidden of ['Секретное тестовое имя', 'parent@example.invalid', '+70000000001', 'volunteer@example.invalid']) assert.equal(logs.includes(forbidden), false, forbidden);
});
