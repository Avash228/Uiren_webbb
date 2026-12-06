/** Самопроверка в Apps Script без чтения реальных источников и без записи в таблицы. */
function runSyntheticSelfTest() {
  var childSource = {
    spreadsheetId: 'FICTIONAL_CHILDREN', sheetName: 'Тест',
    headers: ['Родитель', 'Почта родителя', 'Номер родителя', 'Ребёнок', 'Класс', 'Предмет', 'Конкретные сложности по предмету', 'Язык преподавания', 'Удобные дни'],
    rows: [
      ['Вымышленный родитель', 'parent@example.invalid', '+70000000001', 'Вымышленный ребёнок А', '4', 'Математика; Английский язык / Ағылшын тілі', 'Тестовая задача', 'Русский', 'Понедельник'],
      ['Вымышленный родитель', 'parent@example.invalid', '+70000000001', 'Вымышленный ребёнок Б', '6', 'Физика', 'Тестовая задача', 'Не имеет значения / Маңызды емес', 'Вторник']
    ]
  };
  var volunteerSource = {
    spreadsheetId: 'FICTIONAL_VOLUNTEERS', sheetName: 'Тест',
    headers: ['Отметка времени', 'Адрес электронной почты', 'Ваше ФИО / Сіздің аты-жөніңіз', 'Ваш класс / Сіздің сыныбыңыз', 'Выбранные предметы преподавания', 'Предпочитаемый язык преподавания', 'Возможность преподавать на другом языке при нехватке волонтёров', 'Опыт преподавания', 'Количество доступных часов в неделю', 'Номер телефона WhatsApp', 'Согласие на обработку данных'],
    rows: [
      [new Date('2026-11-18T05:00:00Z'), 'math@example.invalid', 'Вымышленный наставник А', '11', 'Математика', 'Русский', 'Нет', 'Тест', '100', '+70000000002', 'Да'],
      [new Date('2026-11-18T06:00:00Z'), 'english@example.invalid', 'Вымышленный наставник Б', '10', 'Ағылшын тілі / Английский язык', 'Қазақ тілі', 'Да', 'Тест', '3', '+70000000003', 'Иә'],
      [new Date('2026-11-18T07:00:00Z'), 'physics@example.invalid', 'Вымышленный наставник В', '1 курс', 'Физика', 'Қазақ тілі', 'Нет', 'Тест', '1', '+70000000004', 'Да']
    ]
  };
  var config = { timezoneOffsetMinutes: 300, compactBackupCount: 3, now: '2026-11-22T12:00:00.000Z', children: { headerOverrides: {} }, volunteers: { headerOverrides: {} } };
  var imported = UirenImport.build(childSource, volunteerSource, {}, config);
  var result = UirenMatching.run(imported, { assignments: [], declines: [] }, config);
  var pending = result.assignments.filter(function (a) { return a.status === 'PENDING'; });
  var unmatched = result.assignments.filter(function (a) { return a.status === 'NO_MATCH'; });
  if (imported.children.length !== 2 || imported.volunteers.length !== 3 || pending.length !== 2 || unmatched.length !== 1 || result.reserve.length !== 1 || result.backups.length !== 1 || result.backups[0].compatibilityType !== 'LANGUAGE_CONFIRMATION_REQUIRED') {
    throw new Error('SYNTHETIC_TEST_FAILED: самопроверка не прошла. Проверьте полноту и версию скопированных файлов.');
  }
  var summary = { passed: true, children: 2, volunteers: 3, subjectRequests: 3, pending: 2, noMatch: 1, reserve: 1, conditionalBackups: 1, realSourcesRead: false, spreadsheetWrites: false };
  console.log(JSON.stringify(summary));
  return summary;
}
