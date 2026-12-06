/** Адаптер двух исходных баз. Все строки остаются внутри Apps Script/закрытой базы. */
var UirenImport = (function () {
  'use strict';
  var N;
  function norm() { return UirenNormalize; }
  function issue(code, type, id, field, message, severity) { return UirenUtil.issue(code, type, id, field, message, severity || 'ERROR'); }
  var definitions = {
    children: {
      id: { aliases: ['id ребенка', 'id ребёнка', 'id заявки', 'child id', 'student id', 'идентификатор ребенка'], any: [/\b(?:id|идентификатор)\b.*(?:ребен|заяв|child|student)/] },
      name: { aliases: ['ребенок', 'фио ребенка', 'фамилия имя ребенка', 'child', 'child name', 'баланың аты жөні'], any: [/^(?:фио|имя).*ребен/, /баланың.*аты.*жөн/] },
      parentName: { aliases: ['родитель', 'фио родителя', 'имя родителя', 'parent', 'parent name', 'ата ананың аты жөні'], any: [/^(?:фио|имя).*родител/, /ата ананың.*аты.*жөн/] },
      parentEmail: { aliases: ['почта родителя', 'email родителя', 'электронная почта родителя', 'parent email'], any: [/(?:почт|email).*родител/, /родител.*(?:почт|email)/] },
      parentPhone: { aliases: ['номер родителя', 'телефон родителя', 'parent phone'], any: [/(?:номер|телефон).*родител/, /родител.*(?:номер|телефон)/] },
      grade: { aliases: ['класс', 'класс ребенка', 'сынып', 'grade'], any: [/класс.*ребен/, /баланың.*сыны/] },
      subjects: { aliases: ['предмет', 'предметы', 'выбранные предметы', 'пән', 'пәндер', 'subjects'], any: [/^(?:выбранные|нужные|запрашиваемые).*предмет/, /таңдалған.*пән/] },
      difficulties: { aliases: ['конкретные сложности по предмету', 'сложности по предмету', 'трудности по предмету', 'difficulties'], any: [/(?:сложност|трудност).*предмет/, /пән.*қиын/] },
      languages: { aliases: ['язык преподавания', 'язык обучения', 'предпочитаемый язык', 'оқыту тілі', 'language'], any: [/язык.*(?:преподав|обучен)/, /оқыту.*тіл/], exclude: /друг|нехват|возможност|басқа|келіс/ },
      days: { aliases: ['удобные дни', 'дни занятий', 'қолайлы күндер', 'days'], any: [/удобн.*дн/, /қолайлы.*күн/] }
    },
    volunteers: {
      id: { aliases: ['id ответа', 'id волонтера', 'response id', 'volunteer id'], any: [/\b(?:id|идентификатор)\b.*(?:ответ|волонтер|response|volunteer)/] },
      timestamp: { aliases: ['отметка времени', 'время регистрации', 'дата регистрации', 'timestamp', 'уақыт белгісі'], any: [/(?:дата|время).*регистрац/, /тіркелу.*уақыт/] },
      email: { aliases: ['адрес электронной почты', 'электронная почта', 'email', 'email address', 'электрондық пошта мекенжайы'], any: [/электрон.*почт/, /электрон.*пошта/, /\bemail\b/], exclude: /родител|ата ана/ },
      name: { aliases: ['ваше фио', 'фио', 'сіздің аты жөніңіз', 'full name'], any: [/ваш.*фио/, /сіздің.*аты.*жөн/], exclude: /школ|мектеп|родител/ },
      grade: { aliases: ['ваш класс', 'сіздің сыныбыңыз', 'класс курс', 'grade'], any: [/ваш.*класс/, /сіздің.*сыны/, /класс.*курс/], exclude: /поддерж|supported/ },
      subjects: { aliases: ['выбранные предметы преподавания', 'предметы преподавания', 'выбранные предметы', 'таңдалған пәндер', 'subjects'], any: [/(?:выбранн|выберите|какие|каким).*предмет/, /предмет.*преподав/, /(?:таңдалған|таңдаған|оқытатын).*пән/], exclude: /описан|знан|опыт|мотивац|балл|себеп|білім.*сипат/ },
      languages: { aliases: ['предпочитаемый язык преподавания', 'язык преподавания', 'оқыту тілі', 'language'], any: [/язык.*преподав/, /оқыту.*тіл/], exclude: /друг|нехват|возможност|басқа|келіс/ },
      otherLanguage: { aliases: ['возможность преподавать на другом языке при нехватке волонтеров', 'готовность преподавать на другом языке', 'басқа тілде оқыту мүмкіндігі'], any: [/(?:друг|ином).*язык/, /басқа.*тіл/] },
      experience: { aliases: ['опыт преподавания', 'тәжірибе', 'оқыту тәжірибесі', 'teaching experience'], any: [/опыт.*преподав/, /оқыту.*тәжірибе/] },
      hours: { aliases: ['количество доступных часов в неделю', 'доступные часы в неделю', 'hours per week', 'аптасына қолжетімді сағат саны'], any: [/час.*недел/, /недел.*час/, /апта.*сағат/] },
      phone: { aliases: ['номер телефона whatsapp', 'номер whatsapp', 'телефон whatsapp', 'номер телефона', 'whatsapp phone'], any: [/(?:номер|телефон).*whatsapp/, /whatsapp.*(?:номер|телефон)/, /байланыс.*нөмір/] },
      consent: { aliases: ['согласие на обработку данных', 'согласие на обработку персональных данных', 'дербес деректерді өңдеуге келісім', 'consent'], any: [/соглас.*обработ.*данн/, /дерек.*өңдеу.*келіс/] }
    }
  };
  function diagnose(source, entity, config) {
    N = norm();
    var defs = definitions[entity];
    if (!defs) throw new Error('Неизвестный тип источника.');
    var headers = source.headers || [], normalized = headers.map(N.header), override = config && config[entity] && config[entity].headerOverrides || {}, map = {}, issues = [], used = {};
    Object.keys(override).forEach(function (field) { if (!defs[field]) issues.push(issue('UNKNOWN_HEADER_OVERRIDE', 'Sources', entity, field, 'Неизвестное внутреннее поле в настройках сопоставления.')); });
    Object.keys(defs).forEach(function (field) {
      var specified = override[field], candidates = [], def = defs[field];
      if (specified !== undefined && specified !== '') {
        if (typeof specified === 'number' && Number.isInteger(specified) && specified >= 1 && specified <= headers.length) candidates = [{ index: specified - 1, score: 10000 }];
        else if (typeof specified === 'string') headers.forEach(function (title, index) { if (title === specified) candidates.push({ index: index, score: 10000 }); });
        if (candidates.length !== 1) { issues.push(issue('INVALID_HEADER_OVERRIDE', 'Sources', entity, field, 'Явное сопоставление не указывает на один существующий столбец.')); return; }
      } else {
        normalized.forEach(function (title, index) {
          if (!title || def.exclude && def.exclude.test(title)) return;
          var score = 0;
          def.aliases.forEach(function (alias) {
            var a = N.header(alias);
            if (title === a) score = Math.max(score, 1000 + a.length);
            else if (title.indexOf(a) >= 0 && a.split(' ').length >= 2) score = Math.max(score, 700 + a.length);
          });
          (def.any || []).forEach(function (pattern) { if (pattern.test(title)) score = Math.max(score, 500); });
          if (score) candidates.push({ index: index, score: score });
        });
      }
      candidates.sort(function (a, b) { return b.score - a.score || a.index - b.index; });
      if (!candidates.length) return;
      if (candidates.length > 1 && candidates[0].score === candidates[1].score) { issues.push(issue('AMBIGUOUS_HEADER', 'Sources', entity, field, 'Несколько столбцов одинаково подходят; задайте точный заголовок или номер в headerOverrides.')); return; }
      map[field] = candidates[0].index;
      if (used[map[field]]) issues.push(issue('HEADER_REUSED', 'Sources', entity, field, 'Один столбец сопоставлен нескольким полям; задайте разные headerOverrides.'));
      used[map[field]] = field;
    });
    var required = entity === 'children' ? ['name', 'subjects', 'languages'] : ['timestamp', 'name', 'subjects', 'languages', 'consent'];
    required.forEach(function (field) { if (map[field] === undefined) issues.push(issue('MISSING_HEADER', 'Sources', entity, field, 'Не найден обязательный столбец; уточните headerOverrides.')); });
    if (entity === 'children' && map.parentEmail === undefined && map.parentPhone === undefined || entity === 'volunteers' && map.email === undefined && map.phone === undefined) issues.push(issue('MISSING_CONTACT_HEADER', 'Sources', entity, '', 'Нужен столбец email или телефона для проверки идентичности.'));
    return { entity: entity, map: map, issues: issues, columns: headers.map(function (title, index) { return { index: index + 1, title: N.text(title) }; }) };
  }
  function sourceRef(source) { return UirenUtil.key([source.spreadsheetId || 'unconfigured-source', source.sheetName || 'source']); }
  function rowObject(row, map) { var out = {}; Object.keys(map).forEach(function (field) { out[field] = row[map[field]]; }); return out; }
  function dateIso(value) { var d = N.date(value, 0); return d ? d.toISOString() : ''; }
  function persistent(registry, entity) { return (registry && registry[entity] || []).map(function (entry) { var copy = Object.assign({}, entry); copy.aliases = Array.isArray(copy.aliases) ? copy.aliases.slice() : []; return copy; }); }
  function stableRecord(record) {
    var copy = Object.assign({}, record); delete copy.sourceKeys; delete copy._issues; delete copy.aliases; delete copy._hasIdentity;
    if (copy.name !== undefined) copy.name = N.key(copy.name);
    if (copy.parentName !== undefined) copy.parentName = N.key(copy.parentName);
    if (copy.subjects) copy.subjects = copy.subjects.slice().sort();
    if (copy.languages) copy.languages = copy.languages.slice().sort();
    return UirenUtil.key(Object.keys(copy).sort().map(function (field) { return [field, Object.prototype.toString.call(copy[field]) === '[object Date]' ? copy[field].toISOString() : copy[field]]; }));
  }
  function parseRows(source, map, entity, config) {
    var ref = sourceRef(source), rows = [], offset = config.timezoneOffsetMinutes === undefined ? 300 : config.timezoneOffsetMinutes;
    (source.rows || []).forEach(function (cells) {
      if (!cells.some(function (cell) { return N.text(cell) !== ''; })) return;
      var r = rowObject(cells, map), subjects = N.subjects(r.subjects, config.subjectAliases), languages = N.languages(r.languages), errors = [], record;
      function add(code, field, message, severity) { errors.push({ code: code, field: field, message: message, severity: severity || 'ERROR' }); }
      if (!N.text(r.name)) add('MISSING_NAME', 'name', 'Не заполнено ФИО записи.');
      else if (!/\p{L}/u.test(N.text(r.name))) add('INVALID_NAME', 'name', 'ФИО не содержит букв; требуется ручная проверка.');
      if (!subjects.values.length) add('MISSING_SUBJECTS', 'subjects', 'Не указан ни один предмет.');
      if (subjects.unknown.length) add('UNKNOWN_SUBJECT', 'subjects', 'Есть нераспознанный предмет; сохранён для ручной проверки.');
      if (!languages.values.length || languages.unknown.length) add('UNKNOWN_LANGUAGE', 'languages', 'Язык обучения отсутствует или не распознан; требуется проверка.');
      var explicit = N.text(r.id), aliases = [];
      if (explicit) aliases.push('source:' + UirenUtil.key([ref, explicit]));
      if (entity === 'volunteers') {
        var email = N.email(r.email), phone = N.phone(r.phone), registered = N.date(r.timestamp, offset), consent = N.consent(r.consent), alternative = N.yesNo(r.otherLanguage);
        if (N.text(r.email) && !email) add('INVALID_EMAIL', 'email', 'Email не прошёл проверку формата.');
        if (N.text(r.phone) && !phone) add('INVALID_PHONE', 'phone', 'Телефон не прошёл проверку формата.');
        if (!email && !phone) add('MISSING_IDENTITY_CONTACT', 'identity', 'Нет корректного email или телефона для идентификации волонтёра.');
        if (email) aliases.push('email:' + email); if (phone) aliases.push('phone:' + phone);
        if (!registered) add('INVALID_REGISTRATION_DATE', 'registeredAt', 'Время регистрации отсутствует или не является корректной датой.');
        if (consent !== 'GRANTED') add('CONSENT_REVIEW', 'consent', 'Согласие не подтверждено или отозвано; автоматическое назначение запрещено.');
        if (N.text(r.otherLanguage) && alternative === null) add('UNKNOWN_OTHER_LANGUAGE', 'otherLanguage', 'Ответ о другом языке не распознан; условные кандидаты не разрешены.', 'WARNING');
        record = { name: N.text(r.name), phone: phone, email: email, subjects: subjects.values, languages: languages.values, otherLanguage: alternative === true, grade: N.text(r.grade), experience: N.text(r.experience), hours: N.text(r.hours), registeredAt: registered, latestRegisteredAt: registered, consent: consent, sourceRef: ref, sourceKeys: [], aliases: aliases, _hasIdentity: !!(email || phone), _issues: errors };
      } else {
        var parentEmail = N.email(r.parentEmail), parentPhone = N.phone(r.parentPhone), childName = N.key(r.name);
        if (N.text(r.parentEmail) && !parentEmail) add('INVALID_PARENT_EMAIL', 'parentEmail', 'Email родителя не прошёл проверку формата.');
        if (N.text(r.parentPhone) && !parentPhone) add('INVALID_PARENT_PHONE', 'parentPhone', 'Телефон родителя не прошёл проверку формата.');
        if (!parentEmail && !parentPhone) add('MISSING_PARENT_CONTACT', 'identity', 'Нет корректного контакта родителя для связи и идентификации.');
        // Явные ID детей различают даже полных тёзок одного родителя.
        // При наличии ID контактные подписи не используются для объединения.
        if (!explicit && childName && parentEmail) aliases.push('child-email:' + UirenUtil.key([parentEmail, childName]));
        if (!explicit && childName && parentPhone) aliases.push('child-phone:' + UirenUtil.key([parentPhone, childName]));
        record = { name: N.text(r.name), grade: N.text(r.grade), parentName: N.text(r.parentName), parentPhone: parentPhone, parentEmail: parentEmail, languages: languages.values, days: N.text(r.days), difficulties: N.text(r.difficulties), subjects: subjects.values, sourceRef: ref, sourceKeys: [], aliases: aliases, _hasIdentity: !!(explicit || childName && (parentEmail || parentPhone)), _issues: errors };
      }
      var fingerprint = UirenUtil.hash(stableRecord(record));
      record.sourceKeys = [explicit ? 'id:' + explicit : 'record:' + fingerprint];
      if (!record.aliases.length) record.aliases.push('review:' + ref + ':' + fingerprint);
      rows.push(record);
    });
    return rows;
  }
  function groupRows(rows, prior) {
    var parent = rows.map(function (_, i) { return i; }), aliasRows = {}, priorAlias = {};
    function find(i) { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; }
    function join(a, b) { a = find(a); b = find(b); if (a !== b) parent[Math.max(a, b)] = Math.min(a, b); }
    prior.forEach(function (entry) { entry.aliases.forEach(function (alias) { if (!priorAlias[alias]) priorAlias[alias] = []; priorAlias[alias].push(entry.id); }); });
    var idRows = {};
    rows.forEach(function (row, i) {
      row.aliases.forEach(function (alias) {
        if (aliasRows[alias] !== undefined) join(i, aliasRows[alias]); else aliasRows[alias] = i;
        (priorAlias[alias] || []).forEach(function (id) { if (idRows[id] !== undefined) join(i, idRows[id]); else idRows[id] = i; });
      });
    });
    var groups = {};
    rows.forEach(function (row, i) { var key = find(i); if (!groups[key]) groups[key] = []; groups[key].push(row); });
    return Object.keys(groups).map(function (id) {
      var records = groups[id], aliases = N.unique(records.reduce(function (all, row) { return all.concat(row.aliases); }, [])).sort(), ids = [];
      aliases.forEach(function (alias) { ids = ids.concat(priorAlias[alias] || []); });
      return { rows: records, aliases: aliases, priorIds: N.unique(ids).sort() };
    });
  }
  function consolidate(rows, prior, entity, issues) {
    var registry = prior.slice(), byId = {};
    registry.forEach(function (entry) { byId[entry.id] = entry; });
    var records = groupRows(rows, prior).map(function (group) {
      var list = group.rows, codes = [], ambiguous = group.priorIds.length > 1;
      function flag(code, field, message, severity) { codes.push({ code: code, field: field, message: message, severity: severity || 'ERROR' }); }
      list.sort(function (a, b) {
        var at = a.latestRegisteredAt ? a.latestRegisteredAt.getTime() : -Infinity, bt = b.latestRegisteredAt ? b.latestRegisteredAt.getTime() : -Infinity;
        return bt - at || UirenUtil.compareText(stableRecord(a), stableRecord(b));
      });
      var current = Object.assign({}, list[0]), matchedPrior = group.priorIds.length === 1 ? byId[group.priorIds[0]] : null;
      if (ambiguous) flag('REGISTRY_IDENTITY_CONFLICT', 'identity', 'Контакты связаны с несколькими сохранёнными ID. Нужна ручная проверка.');
      var names = N.unique(list.map(function (row) { return N.key(row.name); }).filter(Boolean));
      if (names.length > 1) { ambiguous = true; flag('CONTACT_NAME_CONFLICT', 'identity', 'Одинаковые контакты или ID указаны у разных ФИО. Автоматическое объединение запрещено.'); }
      if (matchedPrior && matchedPrior.canonicalName && N.key(matchedPrior.canonicalName) !== N.key(current.name)) flag('PERSISTED_NAME_CONFLICT', 'identity', 'ФИО изменилось у сохранённого идентификатора. ID сохранён, но личность требует ручной проверки.');
      if (matchedPrior && matchedPrior.identityReview) flag('PERSISTED_IDENTITY_REVIEW', 'identity', 'Сохранённая неоднозначность идентичности ещё не разрешена координатором.');
      if (entity === 'volunteers') {
        var emails = N.unique(list.map(function (row) { return row.email; }).filter(Boolean));
        if (emails.length > 1) { ambiguous = true; flag('SHARED_CONTACT_CONFLICT', 'identity', 'Контакт соединяет несколько разных email. Требуется проверка идентичности.'); }
        var invalidDateRows = list.filter(function (row) { return !row.registeredAt; });
        if (invalidDateRows.length) flag('INVALID_REGISTRATION_DATE', 'registeredAt', 'Одна из повторных заявок не имеет корректного времени; порядок обновления требует проверки.');
        if (list.length > 1 && list[0].registeredAt && list[1].registeredAt && list[0].registeredAt.getTime() === list[1].registeredAt.getTime() && stableRecord(list[0]) !== stableRecord(list[1])) { ambiguous = true; flag('CONCURRENT_REGISTRATION_CONFLICT', 'identity', 'Разные повторные анкеты имеют одинаковое время. Актуальная версия не выбирается догадкой.'); }
      } else {
        ['grade', 'parentName', 'parentPhone', 'parentEmail'].forEach(function (field) {
          if (N.unique(list.map(function (row) { return N.key(row[field]); }).filter(Boolean)).length > 1) flag('CHILD_RECORD_CONFLICT', field, 'Повторные строки ребёнка противоречат друг другу; нужна ручная проверка.');
        });
        if (N.unique(list.map(function (row) { return row.languages.slice().sort().join('|'); })).length > 1) flag('CHILD_LANGUAGE_CONFLICT', 'languages', 'Для одного ребёнка указаны разные наборы языков в разных строках.');
        current.subjects = N.unique(list.reduce(function (all, row) { return all.concat(row.subjects); }, [])).sort();
        current.days = N.unique(list.map(function (row) { return row.days; }).filter(Boolean)).sort().join('; ');
        current.difficulties = {};
        list.forEach(function (row) { row.subjects.forEach(function (subject) { if (!current.difficulties[subject]) current.difficulties[subject] = []; if (row.difficulties && current.difficulties[subject].indexOf(row.difficulties) < 0) current.difficulties[subject].push(row.difficulties); }); });
        Object.keys(current.difficulties).forEach(function (subject) { current.difficulties[subject] = current.difficulties[subject].sort().join('\n'); });
      }
      var id = !ambiguous && group.priorIds.length === 1 ? group.priorIds[0] : (entity === 'children' ? 'C-' : 'V-') + (ambiguous ? 'REVIEW-' : '') + UirenUtil.hash(UirenUtil.key(group.aliases));
      var known = byId[id], allAliases = N.unique(group.aliases.concat(known ? known.aliases : [])).sort();
      current.id = id;
      current.sourceKeys = N.unique(list.reduce(function (all, row) { return all.concat(row.sourceKeys); }, [])).sort();
      if (entity === 'volunteers') {
        var times = list.map(function (row) { return row.registeredAt; }).filter(Boolean), original = known && N.date(known.firstRegisteredAt, 0), latest = known && N.date(known.latestRegisteredAt, 0);
        if (original) times.push(original);
        current.registeredAt = times.length ? new Date(Math.min.apply(null, times.map(function (d) { return d.getTime(); }))) : null;
        current.latestRegisteredAt = list[0].latestRegisteredAt || null;
        if (latest && current.latestRegisteredAt && latest.getTime() > current.latestRegisteredAt.getTime()) flag('SOURCE_REGISTRATION_REGRESSION', 'registeredAt', 'В источнике исчезла более новая известная анкета; актуальность требует проверки.');
      }
      // Для волонтёров текущие поля берутся из последней анкеты; старый отзыв согласия
      // не может перекрыть более новое согласие и наоборот. Ошибки идентичности/дат — общие.
      var effectiveIssues = entity === 'children' ? list.reduce(function (all, row) { return all.concat(row._issues); }, []) : current._issues.slice();
      effectiveIssues = effectiveIssues.concat(codes);
      current.needsReview = ambiguous || effectiveIssues.some(function (e) { return e.severity === 'ERROR'; });
      if (list.length > 1) effectiveIssues.push({ code: 'DUPLICATE_REGISTRATION', field: 'identity', message: entity === 'volunteers' ? 'Повторные анкеты сведены к одному волонтёру; поля последней анкеты, первоначальное время сохранено.' : 'Строки одного ребёнка сведены; предметы сохранены без ограничения числа.', severity: 'INFO' });
      effectiveIssues.forEach(function (error) { issues.push(issue(error.code, entity === 'children' ? 'Children' : 'Volunteers', id, error.field, error.message, error.severity)); });
      var entry = { id: id, aliases: allAliases, canonicalName: known && known.canonicalName || N.key(current.name), identityReview: ambiguous || !!(known && known.identityReview), firstRegisteredAt: entity === 'volunteers' && current.registeredAt ? current.registeredAt.toISOString() : known && known.firstRegisteredAt || '', latestRegisteredAt: entity === 'volunteers' && current.latestRegisteredAt ? current.latestRegisteredAt.toISOString() : known && known.latestRegisteredAt || '' };
      if (known && known.latestRegisteredAt && N.date(known.latestRegisteredAt, 0) && (!N.date(entry.latestRegisteredAt, 0) || N.date(known.latestRegisteredAt, 0).getTime() > N.date(entry.latestRegisteredAt, 0).getTime())) entry.latestRegisteredAt = known.latestRegisteredAt;
      if (known) registry[registry.indexOf(known)] = entry; else registry.push(entry);
      byId[id] = entry;
      delete current.aliases; delete current._issues; delete current._hasIdentity;
      return current;
    });
    records.sort(function (a, b) { return UirenUtil.compareText(a.id, b.id); });
    registry.sort(function (a, b) { return UirenUtil.compareText(a.id, b.id); });
    return { records: records, registry: registry };
  }
  function build(childSource, volunteerSource, registry, config) {
    N = norm(); config = config || {}; registry = registry || {};
    var childDiag = diagnose(childSource, 'children', config), volDiag = diagnose(volunteerSource, 'volunteers', config), headerIssues = childDiag.issues.concat(volDiag.issues);
    if (headerIssues.some(function (error) { return error.severity === 'ERROR'; })) {
      var error = new Error('HEADER_MAPPING: отсутствуют или неоднозначны обязательные сопоставления. Проверьте диагностику и headerOverrides.');
      error.code = 'HEADER_MAPPING'; error.issues = headerIssues; error.diagnostics = { children: childDiag, volunteers: volDiag }; throw error;
    }
    var issues = headerIssues.slice(), children = consolidate(parseRows(childSource, childDiag.map, 'children', config), persistent(registry, 'children'), 'children', issues), volunteers = consolidate(parseRows(volunteerSource, volDiag.map, 'volunteers', config), persistent(registry, 'volunteers'), 'volunteers', issues);
    return { children: children.records, volunteers: volunteers.records, registry: { children: children.registry, volunteers: volunteers.registry }, issues: issues, diagnostics: { children: childDiag, volunteers: volDiag } };
  }
  return { build: build, diagnose: diagnose };
}());
