const test = require('node:test');
const assert = require('node:assert/strict');
const { load, plain } = require('./helpers.cjs');

test('utility audit: safe writes, stable keys and true chronological dates', () => {
  const { UirenUtil: u } = load(['Utils.gs']);
  assert.notEqual(u.hash(u.key(['ab|c', 'd'])), u.hash(u.key(['ab', 'c|d'])));
  assert.equal(u.hash('fixed'), u.hash('fixed'));
  for (const formula of ['=1+1', ' +SUM(A1)', '\t@cmd', '-2+3']) assert.equal(u.safeCell(formula), "'" + formula);
  assert.equal(u.safeCell(12), 12);
  const a = { id: 'V-A', registeredAt: new Date('2026-01-31T10:00:00Z') };
  const b = { id: 'V-B', registeredAt: new Date('2026-02-01T09:00:00Z') };
  assert.ok(u.compareVolunteers(a, b) < 0);
  assert.equal(u.clone(a).registeredAt.getTime(), a.registeredAt.getTime());
});

test('configuration audit: setup before conversion, prohibit XLSX/source writes, no hidden defaults', () => {
  const c = load(['Utils.gs', 'Config.example.gs']);
  const cfg = c.UirenConfig.get();
  assert.throws(() => c.UirenConfig.validate(cfg), /CONFIG/);
  cfg.targetSpreadsheetId = 'TARGET_12345678901234567890';
  assert.doesNotThrow(() => c.UirenConfig.validate(cfg, { sourcesRequired: false }));
  cfg.childrenSpreadsheetId = 'CHILDREN_12345678901234567890';
  cfg.volunteersSpreadsheetId = 'VOLUNTEERS_12345678901234567890';
  assert.doesNotThrow(() => c.UirenConfig.validate(cfg));
  cfg.originalXlsxId = cfg.childrenSpreadsheetId;
  assert.throws(() => c.UirenConfig.validate(cfg), /XLSX/);
  cfg.originalXlsxId = '';
  cfg.targetSpreadsheetId = cfg.childrenSpreadsheetId;
  assert.throws(() => c.UirenConfig.validate(cfg), /разными/);
});

test('120 independent small datasets: exact cardinality and lexicographically earliest volunteer set', () => {
  const c = load(['Utils.gs', 'Matching.gs']);
  const engine = c.UirenMatching;
  let randomState = 39379;
  const random = n => { randomState ^= randomState << 13; randomState ^= randomState >>> 17; randomState ^= randomState << 5; return (randomState >>> 0) % n; };
  const subjects = ['MATH', 'PHYSICS', 'ENGLISH', 'BIOLOGY'];
  const lex = (a, b) => { for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i]; return a.length - b.length; };
  for (let trial = 0; trial < 120; trial++) {
    const children = Array.from({ length: 4 }, (_, i) => ({ id: `C${i}`, name: `Fictional child ${i}`, grade: 4, parentName: 'Fictional parent', languages: [random(3) === 0 ? 'ANY' : random(2) ? 'RU' : 'KZ'], subjects: [subjects[i]], needsReview: false }));
    const volunteers = Array.from({ length: 5 }, (_, i) => ({ id: `V${i}`, name: `Fictional volunteer ${i}`, subjects: subjects.filter(() => random(3) !== 0), languages: random(3) === 0 ? ['RU', 'KZ'] : [random(2) ? 'RU' : 'KZ'], otherLanguage: random(2) === 1, registeredAt: new Date(Date.UTC(2026, 10, 17, i)), consent: 'GRANTED', needsReview: false }));
    let bestCount = -1, bestSet = [];
    function exhaustive(i, chosen) {
      if (i === children.length) {
        const set = [...chosen].sort((a, b) => a - b);
        if (chosen.length > bestCount || chosen.length === bestCount && lex(set, bestSet) < 0) { bestCount = chosen.length; bestSet = set; }
        return;
      }
      volunteers.forEach((v, j) => {
        if (chosen.includes(j) || !v.subjects.includes(children[i].subjects[0])) return;
        if (!children[i].languages.includes('ANY') && !v.languages.some(l => children[i].languages.includes(l))) return;
        chosen.push(j); exhaustive(i + 1, chosen); chosen.pop();
      });
      exhaustive(i + 1, chosen);
    }
    exhaustive(0, []);
    const cfg = { now: '2026-11-22T12:00:00Z', compactBackupCount: 3 };
    const state = { assignments: [], declines: [] };
    const result = engine.run({ children, volunteers }, state, cfg);
    const active = result.assignments.filter(a => ['PENDING', 'CONFIRMED'].includes(a.status));
    assert.equal(active.length, bestCount, `trial ${trial}: maximum matching`);
    assert.deepEqual(plain(active.map(a => Number(a.volunteerId.slice(1))).sort((a, b) => a - b)), bestSet, `trial ${trial}: earliest volunteer basis`);
    assert.equal(new Set(active.map(a => a.volunteerId)).size, active.length, 'capacity one');
    const assigned = new Set(active.map(a => a.volunteerId));
    assert.ok(result.reserve.every(v => !assigned.has(v.id)), 'no assigned volunteer in reserve');
    assert.ok(result.backups.every(b => !assigned.has(b.volunteerId)), 'no assigned volunteer in backups');
    const reversed = engine.run({ children: [...children].reverse(), volunteers: [...volunteers].reverse() }, state, cfg);
    assert.deepEqual(plain(reversed.assignments), plain(result.assignments), `trial ${trial}: deterministic under row permutation`);
  }
});

test('integration: real source schemas → normalization → sibling requests → conditional reserve → preserved confirmation', () => {
  const c = load(['Utils.gs', 'Normalization.gs', 'Import.gs', 'Matching.gs']);
  const fixture = require('../test-data/import-fixtures.json');
  const sources = plain(fixture);
  const cfg = { timezoneOffsetMinutes: 300, compactBackupCount: 3, now: '2026-11-22T12:00:00.000Z', children: { headerOverrides: {} }, volunteers: { headerOverrides: {} } };
  const imported = c.UirenImport.build(sources.children, sources.volunteers, {}, cfg);
  assert.equal(imported.children.length, 2);
  assert.notEqual(imported.children[0].id, imported.children[1].id);
  assert.equal(imported.volunteers.length, 3);
  assert.ok(imported.volunteers.every(v => v.registeredAt instanceof Date));
  const first = c.UirenMatching.run(imported, { assignments: [], declines: [] }, cfg);
  assert.equal(first.assignments.filter(a => a.status === 'PENDING').length, 2);
  assert.equal(first.assignments.filter(a => a.status === 'NO_MATCH').length, 1);
  assert.equal(first.reserve.length, 1);
  assert.equal(first.backups.length, 1);
  assert.equal(first.backups[0].compatibilityType, 'LANGUAGE_CONFIRMATION_REQUIRED');
  const math = first.assignments.find(a => a.subject === 'MATH');
  math.status = 'CONFIRMED'; math.origin = 'MANUAL'; math.revision++;
  sources.volunteers.rows.push(['19.11.2026 09:00:00', 'new-english@example.invalid', 0, 'Вымышленный новый наставник', '9', 'Английский', 'Русский', 'Нет', 'Нет', '100', '+70000000005', 'Да']);
  const secondImport = c.UirenImport.build({ ...sources.children, rows: [...sources.children.rows].reverse() }, sources.volunteers, imported.registry, cfg);
  const second = c.UirenMatching.run(secondImport, { assignments: first.assignments, declines: [] }, cfg);
  assert.equal(second.assignments.filter(a => ['PENDING', 'CONFIRMED'].includes(a.status)).length, 3);
  const kept = second.assignments.find(a => a.requestId === math.requestId);
  assert.equal(kept.status, 'CONFIRMED');
  assert.equal(kept.volunteerId, math.volunteerId);
  assert.equal(kept.revision, math.revision);
});

test('Apps Script self-test runs with no SpreadsheetApp or real configuration', () => {
  const c = load(['Utils.gs', 'Normalization.gs', 'Import.gs', 'Matching.gs', 'Demo.gs'], { console: { log() {} } });
  const result = c.runSyntheticSelfTest();
  assert.equal(result.passed, true);
  assert.equal(result.realSourcesRead, false);
  assert.equal(result.spreadsheetWrites, false);
});
