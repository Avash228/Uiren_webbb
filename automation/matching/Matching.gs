/**
 * Детерминированное максимальное двудольное сопоставление Uiren.
 * Чистое ядро: не читает таблицы, не записывает решения, не отправляет данные.
 * Один волонтёр занимает ровно один запрос «ребёнок + предмет».
 */
var UirenMatching = (function () {
  'use strict';

  var STATUSES = ['PENDING', 'CONFIRMED', 'DECLINED', 'NO_MATCH', 'NEEDS_REVIEW'];
  var ACTIVE = ['PENDING', 'CONFIRMED'];

  function text(value) { return UirenUtil.text(value); }
  function array(value) { return Array.isArray(value) ? value : []; }
  function strings(value) {
    var seen = Object.create(null);
    return array(value).map(text).filter(function (item) {
      if (!item || seen[item]) return false;
      seen[item] = true;
      return true;
    });
  }
  function copy(value) { return UirenUtil.clone(value); }
  function compare(a, b) { return UirenUtil.compareText(text(a), text(b)); }
  function issue(code, type, id, field, message, severity) {
    return UirenUtil.issue(code, type, id, field, message, severity || 'ERROR');
  }
  function key(parts) { return UirenUtil.key(parts.map(text)); }
  function requestId(childId, subject) { return 'R-' + UirenUtil.hash(key([childId, subject])); }
  function active(assignment) { return ACTIVE.indexOf(assignment.status) >= 0; }
  function frozen(assignment) {
    return assignment.status === 'CONFIRMED' || assignment.status === 'DECLINED' || (assignment.status === 'PENDING' && assignment.origin === 'MANUAL');
  }
  function canonicalSubject(subject) {
    // Импорт выдаёт UNKNOWN:<текст> для нераспознанного исходного значения.
    // Новые коды допустимы только после явного сопоставления импортным адаптером,
    // поэтому число направлений не ограничено встроенным списком ядра.
    return /^[A-Z][A-Z0-9_]{0,63}$/.test(text(subject)) && text(subject).indexOf('UNKNOWN') !== 0;
  }
  function dateMillis(value) {
    if (value && typeof value.getTime === 'function') {
      var stamp = value.getTime();
      return Number.isFinite(stamp) ? stamp : Infinity;
    }
    // ISO допускается для повторного чтения сохранённого снимка; локальные
    // текстовые даты должны быть разобраны импортным адаптером заранее.
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) {
      var parsed = Date.parse(value);
      return Number.isFinite(parsed) ? parsed : Infinity;
    }
    return Infinity;
  }
  function compareVolunteers(a, b) {
    var first = dateMillis(a.registeredAt), second = dateMillis(b.registeredAt);
    return (first === second ? 0 : first < second ? -1 : 1) || compare(a.id, b.id);
  }
  function languages(value) {
    var found = strings(value);
    if (!found.length || found.some(function (item) { return ['RU', 'KZ', 'ANY'].indexOf(item) < 0; })) return [];
    return found.indexOf('ANY') >= 0 ? ['RU', 'KZ'] : found;
  }
  function volunteerReviewReason(volunteer) {
    if (!volunteer || !text(volunteer.id)) return 'Волонтёр не найден или не имеет устойчивого ID.';
    if (volunteer.needsReview) return 'Запись волонтёра требует ручной проверки.';
    if (volunteer.consent !== 'GRANTED') return 'Не подтверждено согласие волонтёра на обработку данных.';
    if (!Number.isFinite(dateMillis(volunteer.registeredAt))) return 'Не определено первоначальное время регистрации волонтёра.';
    if (!languages(volunteer.languages).length) return 'Не определён допустимый язык преподавания.';
    if (!strings(volunteer.subjects).length || strings(volunteer.subjects).some(function (subject) { return !canonicalSubject(subject); })) return 'Нужна проверка выбранных волонтёром предметов.';
    return '';
  }
  function childReviewReason(child, subject) {
    if (!child || !text(child.id)) return 'Ребёнок не найден или не имеет устойчивого ID.';
    if (child.needsReview) return 'Запись ребёнка требует ручной проверки.';
    if (!languages(child.languages).length) return 'Не определён допустимый язык обучения.';
    if (!canonicalSubject(subject)) return 'Предмет не распознан однозначно; нужна ручная проверка.';
    if (strings(child.subjects).indexOf(subject) < 0) return 'Предмет отсутствует среди текущих запросов ребёнка.';
    return '';
  }

  /** Условное владение другим языком не становится автоматическим совпадением. */
  function compatibility(child, volunteer, subject, languageConfirmed) {
    var reason = childReviewReason(child, subject) || volunteerReviewReason(volunteer);
    if (reason) return { ok: false, type: 'INCOMPATIBLE', reason: reason };
    if (strings(volunteer.subjects).indexOf(subject) < 0) return { ok: false, type: 'INCOMPATIBLE', reason: 'Волонтёр не выбирал этот предмет.' };
    var studentLanguages = languages(child.languages), tutorLanguages = languages(volunteer.languages);
    if (studentLanguages.some(function (language) { return tutorLanguages.indexOf(language) >= 0; })) return { ok: true, type: 'EXACT_LANGUAGE', reason: 'Совпадают выбранный предмет и язык обучения.' };
    if (volunteer.otherLanguage === true) return {
      ok: languageConfirmed === true,
      type: 'LANGUAGE_CONFIRMATION_REQUIRED',
      reason: languageConfirmed === true ? 'Координатор отдельно подтвердил язык для этой пары.' : 'Нужно отдельное подтверждение языка координатором; автоматическое назначение запрещено.'
    };
    return { ok: false, type: 'INCOMPATIBLE', reason: 'Нет общего подтверждённого языка обучения.' };
  }

  function indexes(data, issues) {
    var result = { children: Object.create(null), volunteers: Object.create(null) };
    ['children', 'volunteers'].forEach(function (entity) {
      array(data[entity]).forEach(function (record) {
        var id = text(record && record.id);
        if (!id) { issues.push(issue('MISSING_ENTITY_ID', entity, '', 'id', 'Отсутствует устойчивый идентификатор исходной записи.')); return; }
        if (result[entity][id]) issues.push(issue('DUPLICATE_ENTITY_ID', entity, id, 'id', 'Повторяется канонический ID; нужно исправить импорт или реестр идентичностей.'));
        else result[entity][id] = record;
      });
    });
    return result;
  }

  /** Проверка авторитетного состояния перед сохранением ручного решения. */
  function validateState(data, state) {
    data = data || {}; state = state || {};
    var issues = [], lookup = indexes(data, issues), requests = Object.create(null), occupied = Object.create(null);
    array(state.assignments).forEach(function (assignment) {
      var rid = text(assignment.requestId), cid = text(assignment.childId), subject = text(assignment.subject), vid = text(assignment.volunteerId);
      if (!rid || !cid || !subject) issues.push(issue('INVALID_STATE_ID', 'assignment', rid, 'requestId', 'В состоянии назначения отсутствует ID запроса, ребёнка или предмета.'));
      else if (rid !== requestId(cid, subject)) issues.push(issue('REQUEST_ID_MISMATCH', 'assignment', rid, 'requestId', 'ID запроса не соответствует ребёнку и предмету; не редактируйте технический лист вручную.'));
      if (requests[rid]) issues.push(issue('DUPLICATE_REQUEST', 'assignment', rid, 'requestId', 'У запроса несколько текущих состояний. История должна храниться отдельно.'));
      requests[rid] = true;
      if (STATUSES.indexOf(assignment.status) < 0) issues.push(issue('INVALID_ASSIGNMENT_STATUS', 'assignment', rid, 'status', 'Неизвестный статус назначения.'));
      if (!active(assignment)) return;
      if (!vid) issues.push(issue('ACTIVE_WITHOUT_VOLUNTEER', 'assignment', rid, 'volunteerId', 'Активное назначение должно содержать ID волонтёра.'));
      else if (occupied[vid]) issues.push(issue('VOLUNTEER_CAPACITY_CONFLICT', 'assignment', rid, 'volunteerId', 'Один волонтёр указан в нескольких активных назначениях.'));
      occupied[vid] = rid;
      var child = lookup.children[cid], volunteer = lookup.volunteers[vid];
      if (!child || !volunteer) {
        issues.push(issue('SOURCE_RECORD_MISSING', 'assignment', rid, !child ? 'childId' : 'volunteerId', 'Исходная запись активной пары исчезла. Решение сохранено; нужна проверка источника и снимка.', frozen(assignment) ? 'WARNING' : 'INFO'));
        return;
      }
      var result = compatibility(child, volunteer, subject, assignment.languageConfirmed === true);
      if (!result.ok) issues.push(issue(frozen(assignment) ? 'FROZEN_ASSIGNMENT_REVIEW' : 'STALE_AUTO_PENDING', 'assignment', rid, 'volunteerId', result.reason, frozen(assignment) ? 'ERROR' : 'WARNING'));
    });
    return issues;
  }

  function timestamp(config) {
    var value = config && config.now;
    if (value && typeof value.getTime === 'function') return value.toISOString();
    if (typeof value === 'string' && Number.isFinite(Date.parse(value))) return new Date(value).toISOString();
    return new Date().toISOString();
  }

  function assignmentFor(request, volunteer, status, previous, now) {
    var same = previous && previous.status === status && text(previous.volunteerId) === text(volunteer && volunteer.id) && previous.origin === 'AUTO';
    if (same) return copy(previous);
    return {
      requestId: request.id,
      childId: request.childId,
      subject: request.subject,
      volunteerId: volunteer ? volunteer.id : '',
      status: status,
      origin: 'AUTO',
      languageConfirmed: false,
      createdAt: previous && previous.createdAt ? previous.createdAt : now,
      updatedAt: now,
      revision: Math.max(0, Number(previous && previous.revision) || 0) + 1,
      childSnapshot: copy(request.child),
      volunteerSnapshot: volunteer ? copy(volunteer) : null
    };
  }

  function alternatives(lookup, requests, assignments, declinedPairs) {
    var occupied = Object.create(null);
    assignments.forEach(function (assignment) { if (active(assignment) && assignment.volunteerId) occupied[assignment.volunteerId] = true; });
    var reserve = Object.keys(lookup.volunteers).map(function (id) { return lookup.volunteers[id]; }).filter(function (volunteer) { return !occupied[volunteer.id]; }).sort(compareVolunteers).map(function (volunteer) {
      var result = copy(volunteer), reason = volunteerReviewReason(volunteer);
      result.status = reason ? (volunteer.consent === 'DENIED' ? 'CONSENT_DENIED' : 'NEEDS_REVIEW') : 'FREE';
      result.reviewReason = reason;
      return result;
    });
    var backups = [];
    requests.forEach(function (request) {
      if (request.removed) return;
      var options = reserve.map(function (volunteer) {
        return { volunteer: volunteer, result: compatibility(request.child, volunteer, request.subject, false) };
      }).filter(function (option) {
        return option.result.type !== 'INCOMPATIBLE' && !declinedPairs[key([request.id, option.volunteer.id])];
      }).sort(function (a, b) {
        var aType = a.result.type === 'EXACT_LANGUAGE' ? 0 : 1, bType = b.result.type === 'EXACT_LANGUAGE' ? 0 : 1;
        return aType - bType || compareVolunteers(a.volunteer, b.volunteer);
      });
      options.forEach(function (option, index) {
        backups.push({ requestId: request.id, childId: request.childId, volunteerId: option.volunteer.id, rank: index + 1, compatibilityType: option.result.type, availability: 'FREE' });
      });
    });
    return { reserve: reserve, backups: backups };
  }

  /** Перечитывает свободный резерв, не меняя ни одной основной пары. */
  function refresh(data, state, config) {
    data = data || {}; state = state || {};
    var issues = validateState(data, state), lookup = indexes(data, []);
    var assignments = array(state.assignments).map(copy), declinedPairs = Object.create(null);
    array(state.declines).forEach(function (decline) {
      if (text(decline.requestId) && text(decline.volunteerId)) declinedPairs[key([decline.requestId, decline.volunteerId])] = true;
    });
    assignments.forEach(function (assignment) {
      if (assignment.status === 'DECLINED' && assignment.volunteerId) declinedPairs[key([assignment.requestId, assignment.volunteerId])] = true;
    });
    var requests = assignments.map(function (assignment) {
      var child = lookup.children[assignment.childId];
      var removed = !child || strings(child.subjects).indexOf(assignment.subject) < 0;
      if (removed) issues.push(issue('REQUEST_REMOVED_FROM_SOURCE', 'assignment', assignment.requestId, 'subject', 'Сохранённый запрос больше не найден в источнике. Основное назначение не изменено; нужна проверка.', 'WARNING'));
      return { id: assignment.requestId, childId: assignment.childId, subject: assignment.subject, child: child, removed: removed };
    });
    var result = alternatives(lookup, requests, assignments, declinedPairs), counts = Object.create(null);
    STATUSES.forEach(function (status) { counts[status] = 0; });
    assignments.forEach(function (assignment) { if (counts[assignment.status] !== undefined) counts[assignment.status]++; });
    return {
      assignments: assignments,
      reserve: result.reserve,
      backups: result.backups,
      issues: issues,
      stats: { requests: assignments.length, volunteers: Object.keys(lookup.volunteers).length, matched: counts.PENDING + counts.CONFIRMED, pending: counts.PENDING, confirmed: counts.CONFIRMED, declined: counts.DECLINED, noMatch: counts.NO_MATCH, needsReview: counts.NEEDS_REVIEW, freeVolunteers: result.reserve.length, matchedByAlgorithm: 0, edges: 0, blocked: issues.some(function (item) { return item.severity === 'ERROR'; }), refreshOnly: true, algorithm: 'ALTERNATIVES_REFRESH' }
    };
  }

  function run(data, state, config) {
    data = data || {}; state = state || {}; config = config || {};
    var now = timestamp(config), issues = validateState(data, state), lookup = indexes(data, []);
    var blocked = issues.some(function (item) { return item.severity === 'ERROR'; });
    var previous = Object.create(null), requests = [], requestById = Object.create(null), declinedPairs = Object.create(null);
    array(state.declines).forEach(function (decline) {
      if (text(decline.requestId) && text(decline.volunteerId)) declinedPairs[key([decline.requestId, decline.volunteerId])] = true;
    });
    array(state.assignments).forEach(function (assignment) {
      if (!previous[assignment.requestId]) previous[assignment.requestId] = assignment;
      if (assignment.status === 'DECLINED' && assignment.volunteerId) declinedPairs[key([assignment.requestId, assignment.volunteerId])] = true;
    });

    Object.keys(lookup.children).sort(compare).forEach(function (childId) {
      var child = lookup.children[childId], subjects = strings(child.subjects);
      if (!subjects.length) subjects = ['UNKNOWN:MISSING_SUBJECT'];
      subjects.sort(compare).forEach(function (subject) {
        var rid = requestId(childId, subject);
        if (requestById[rid]) { issues.push(issue('REQUEST_HASH_COLLISION', 'assignment', rid, 'requestId', 'Обнаружена коллизия идентификатора запроса; подбор остановлен.')); blocked = true; return; }
        var request = { id: rid, childId: childId, subject: subject, child: child };
        requests.push(request); requestById[rid] = request;
      });
    });
    // Удаление строки источника не удаляет сохранённые решения и предупреждения.
    Object.keys(previous).sort(compare).forEach(function (rid) {
      if (requestById[rid]) return;
      var old = previous[rid], child = lookup.children[old.childId] || old.childSnapshot || { id: old.childId, subjects: [old.subject], needsReview: true };
      var request = { id: rid, childId: old.childId, subject: old.subject, child: child, removed: true };
      requests.push(request); requestById[rid] = request;
      issues.push(issue('REQUEST_REMOVED_FROM_SOURCE', 'assignment', rid, 'subject', 'Сохранённый запрос больше не найден в источнике. История и ручное решение сохранены.', 'WARNING'));
    });
    requests.sort(function (a, b) { return compare(a.id, b.id); });

    var outputByRequest = Object.create(null), occupied = Object.create(null), flexible = [];
    requests.forEach(function (request) {
      var old = previous[request.id];
      if (old && (frozen(old) || blocked)) {
        var saved = copy(old);
        if (request.removed || !lookup.children[saved.childId] || (active(saved) && !lookup.volunteers[saved.volunteerId])) saved.reviewRequired = true;
        outputByRequest[request.id] = saved;
        if (active(saved) && saved.volunteerId) occupied[saved.volunteerId] = true;
      } else if (request.removed || childReviewReason(request.child, request.subject) || blocked) {
        outputByRequest[request.id] = assignmentFor(request, null, 'NEEDS_REVIEW', old, now);
      } else flexible.push(request);
    });

    var free = Object.keys(lookup.volunteers).map(function (id) { return lookup.volunteers[id]; }).filter(function (volunteer) { return !occupied[volunteer.id]; }).sort(compareVolunteers);
    var eligible = free.filter(function (volunteer) { return !volunteerReviewReason(volunteer); });
    var edges = Object.create(null), ownerByRequest = Object.create(null), edgeCount = 0;
    if (!blocked) eligible.forEach(function (volunteer) {
      edges[volunteer.id] = flexible.filter(function (request) {
        return !declinedPairs[key([request.id, volunteer.id])] && compatibility(request.child, volunteer, request.subject, false).type === 'EXACT_LANGUAGE';
      }).map(function (request) { return request.id; });
      edgeCount += edges[volunteer.id].length;
    });

    function augment(volunteerId, seenRequests) {
      var possible = edges[volunteerId] || [];
      for (var index = 0; index < possible.length; index++) {
        var rid = possible[index];
        if (seenRequests[rid]) continue;
        seenRequests[rid] = true;
        var owner = ownerByRequest[rid];
        if (!owner || augment(owner, seenRequests)) { ownerByRequest[rid] = volunteerId; return true; }
      }
      return false;
    }

    // Ранние волонтёры добавляются первыми и никогда не вытесняются из множества
    // выбранных: увеличивающий путь может лишь перенести их на другой запрос.
    // Независимые множества волонтёров образуют трансверсальный матроид. Поэтому
    // такой порядок даёт максимальную мощность и лексикографически самый ранний
    // набор заявок среди всех максимальных сопоставлений (O(V * E)).
    if (!blocked) eligible.forEach(function (volunteer) { augment(volunteer.id, Object.create(null)); });

    flexible.forEach(function (request) {
      var volunteer = lookup.volunteers[ownerByRequest[request.id]];
      outputByRequest[request.id] = assignmentFor(request, volunteer, volunteer ? 'PENDING' : 'NO_MATCH', previous[request.id], now);
      if (volunteer) occupied[volunteer.id] = true;
    });
    var assignments = requests.map(function (request) { return outputByRequest[request.id]; });
    var derived = alternatives(lookup, requests, assignments, declinedPairs), reserve = derived.reserve, backups = derived.backups;
    if (blocked) issues.push(issue('AUTOMATIC_MATCHING_BLOCKED', 'system', '', '', 'Новые автоматические назначения остановлены из-за ошибок состояния. Подтверждённые решения сохранены.'));

    var counts = Object.create(null);
    STATUSES.forEach(function (status) { counts[status] = 0; });
    assignments.forEach(function (assignment) { if (counts[assignment.status] !== undefined) counts[assignment.status]++; });
    return {
      assignments: assignments,
      reserve: reserve,
      backups: backups,
      issues: issues,
      stats: {
        requests: requests.length,
        volunteers: Object.keys(lookup.volunteers).length,
        matched: counts.PENDING + counts.CONFIRMED,
        pending: counts.PENDING,
        confirmed: counts.CONFIRMED,
        declined: counts.DECLINED,
        noMatch: counts.NO_MATCH,
        needsReview: counts.NEEDS_REVIEW,
        freeVolunteers: reserve.length,
        matchedByAlgorithm: Object.keys(ownerByRequest).length,
        edges: edgeCount,
        blocked: blocked,
        algorithm: 'EARLIEST_MAXIMUM_BIPARTITE'
      }
    };
  }

  return { run: run, refresh: refresh, compatibility: compatibility, validateState: validateState, requestId: requestId };
}());
