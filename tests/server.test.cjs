const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const fixture = require('./source-fixture.json');
const manifest = require('../apps-script/appsscript.json');
const clone = value => JSON.parse(JSON.stringify(value));
const spreadsheetMimeType = 'application/vnd.google-apps.spreadsheet';
const testSpreadsheetId = 'synthetic-ensemble-spreadsheet';

function harness(options = {}) {
  const raw = clone(fixture);
  const calls = { file: 0, get: 0, batch: [], locks: 0, releases: 0, tokens: 0 };
  const pickerProperties = {
    ENSEMBLE_SPREADSHEET_ID: testSpreadsheetId,
    ENSEMBLE_PICKER_PROJECT_NUMBER: '1234567890',
    ENSEMBLE_PICKER_BROWSER_KEY: 'fixture-browser-key',
    ...options.pickerProperties
  };
  const sandbox = {
    PropertiesService: {
      getScriptProperties() { return { getProperty: name => pickerProperties[name] }; }
    },
    ScriptApp: {
      getService() {
        return { getUrl: () => options.appUrl ?? 'https://script.google.com/macros/s/example_Deployment-ID/exec' };
      },
      getOAuthToken() {
        calls.tokens++;
        return 'fixture-oauth-token';
      }
    },
    Drive: { Files: {
      get(id, params) {
        assert.equal(id, testSpreadsheetId);
        assert.equal(params.fields, 'id,mimeType,isAppAuthorized,capabilities(canEdit)');
        assert.equal(params.supportsAllDrives, true);
        calls.file++;
        if (options.fileError) throw options.fileError;
        return {
          id: testSpreadsheetId,
          mimeType: spreadsheetMimeType,
          isAppAuthorized: options.authorized ?? true,
          capabilities: { canEdit: options.canEdit ?? true }
        };
      }
    } },
    LockService: {
      getScriptLock() {
        return {
          tryLock(ms) {
            assert.equal(ms, 15000);
            calls.locks++;
            return !options.busy;
          },
          releaseLock() { calls.releases++; }
        };
      }
    },
    Sheets: { Spreadsheets: {
      get(id, params) {
        assert.equal(id, testSpreadsheetId);
        assert.deepEqual(clone(params.ranges), ["'향상회 전체 연습 시간표'!A1:Y63"]);
        assert(params.fields.includes('userEnteredValue'));
        assert(params.fields.includes('requestingUserCanEdit'));
        calls.get++;
        options.beforeRead?.(raw, calls.get);
        return {
          spreadsheetId: testSpreadsheetId,
          properties: { title: fixture.sheet.title, timeZone: 'Asia/Seoul' },
          namedRanges: options.namedRanges || [],
          sheets: [{
            properties: {
              sheetId: 0,
              title: '향상회 전체 연습 시간표',
              gridProperties: { rowCount: 1002, columnCount: 30 }
            },
            protectedRanges: options.protections || [],
            merges: raw.merges.map(m => ({
              startRowIndex: m.row - 1,
              endRowIndex: m.row - 1 + m.numRows,
              startColumnIndex: m.col - 1,
              endColumnIndex: m.col - 1 + m.numCols
            })),
            data: [{
              startRow: 0,
              startColumn: 0,
              rowData: raw.values.map((row, r) => ({ values: row.map((value, c) => ({
                formattedValue: value,
                userEnteredValue: raw.formulas[r][c] ? { formulaValue: raw.formulas[r][c] } : { stringValue: value }
              })) }))
            }]
          }]
        };
      },
      batchUpdate(body, id) {
        assert.equal(id, testSpreadsheetId);
        if (options.failBatch) throw new Error('Simulated upstream failure');
        const reqs = clone(body.requests);
        reqs.forEach(request => {
          assert.deepEqual(Object.keys(request), ['updateCells']);
          const update = request.updateCells;
          assert.equal(update.fields, 'userEnteredValue');
          assert.equal(update.range.sheetId, 0);
          assert.equal(update.range.endRowIndex - update.range.startRowIndex, 1);
          assert.equal(update.range.endColumnIndex - update.range.startColumnIndex, 1);
        });
        calls.batch.push(reqs);
        reqs.forEach(({ updateCells: u }) => {
          const value = u.rows[0].values[0].userEnteredValue;
          raw.values[u.range.startRowIndex][u.range.startColumnIndex] = value ? value.stringValue : '';
        });
        return {};
      }
    } }
  };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/core.js'), 'utf8') + '\n' +
    fs.readFileSync(path.join(__dirname, '../apps-script/Code.gs'), 'utf8'), sandbox);
  return {
    raw,
    calls,
    getInstallLaunchUrl: sandbox.getInstallLaunchUrl,
    getSnapshot: sandbox.getSnapshot,
    savePractice: sandbox.savePractice,
    getPickerConfig: sandbox.getPickerConfig
  };
}

function booking(version, overrides = {}) {
  return { type: 'book', songId: '5', dayId: 'w0d0', start: 1200, end: 1320, room: 'L101', expectedVersion: version, ...overrides };
}

function movement(version) {
  return booking(version, { type: 'move', eventId: 'w0d1:E7:E8' });
}

test('manifest requests only drive.file and executes as the visiting user', () => {
  assert.deepEqual(manifest.oauthScopes, ['https://www.googleapis.com/auth/drive.file']);
  assert.equal(manifest.webapp.executeAs, 'USER_ACCESSING');
  assert.equal(manifest.webapp.access, 'MYSELF');
  assert.deepEqual(manifest.dependencies.enabledAdvancedServices.map(service => service.serviceId), ['drive', 'sheets']);
});

test('installer links include only the configured HTTPS origin and active Apps Script deployment ID', () => {
  const h = harness({ pickerProperties: { ENSEMBLE_INSTALL_ORIGIN: ' https://ensemble.example/ ' } });
  assert.equal(h.getInstallLaunchUrl(), 'https://ensemble.example/install/#app=example_Deployment-ID');
  assert.equal(h.calls.file, 0);
  assert.equal(h.calls.tokens, 0);
});

test('installer link falls back for invalid origins and non-production app URLs', () => {
  for (const origin of ['', 'http://ensemble.example', 'https://ensemble.example/install/',
    'https://me@ensemble.example', 'https://ensemble.example/?query=1', 'https://ensemble.example:99999',
    'https://-ensemble.example']) {
    assert.equal(harness({ pickerProperties: { ENSEMBLE_INSTALL_ORIGIN: origin } }).getInstallLaunchUrl(), '');
  }
  for (const appUrl of ['', 'https://script.google.com/macros/s/example/dev',
    'https://example.com/macros/s/example/exec', 'https://script.google.com/macros/s/example/exec?x=1']) {
    const h = harness({ appUrl, pickerProperties: { ENSEMBLE_INSTALL_ORIGIN: 'https://ensemble.example' } });
    assert.equal(h.getInstallLaunchUrl(), '');
  }
});

test('picker supplies a visiting-user token and only the fixed file', () => {
  const h = harness();
  assert.deepEqual(clone(h.getPickerConfig()), {
    fileId: testSpreadsheetId,
    appId: '1234567890',
    developerKey: 'fixture-browser-key',
    oauthToken: 'fixture-oauth-token'
  });
  assert.equal(h.calls.tokens, 1);
  assert.equal(h.calls.file, 0);
  assert.equal(h.calls.get, 0);
});

test('picker refuses an unconfigured browser key before reading a token', () => {
  const h = harness({ pickerProperties: { ENSEMBLE_PICKER_BROWSER_KEY: '' } });
  assert.throws(() => h.getPickerConfig(), /SOURCE:/);
  assert.equal(h.calls.tokens, 0);
});

test('missing or invalid spreadsheet configuration fails before accessing Google APIs', () => {
  for (const value of ['', 'https://example.com/']) {
    const h = harness({ pickerProperties: { ENSEMBLE_SPREADSHEET_ID: value } });
    assert.throws(() => h.getPickerConfig(), /SOURCE:/);
    assert.throws(() => h.getSnapshot(), /SOURCE:/);
    assert.throws(() => h.savePractice(booking('any')), /SOURCE:/);
    assert.equal(h.calls.file, 0);
    assert.equal(h.calls.get, 0);
    assert.equal(h.calls.tokens, 0);
    assert.equal(h.calls.batch.length, 0);
  }
});

test('a missing per-file grant never reads or writes Sheets', () => {
  for (const options of [
    { authorized: false },
    { fileError: new Error('API call to drive.files.get failed with error: File not found') },
    { fileError: { details: { errors: [{ reason: 'appNotAuthorizedToFile' }] } } }
  ]) {
    const h = harness(options);
    assert.throws(() => h.getSnapshot(), /CONNECT_REQUIRED:/);
    assert.throws(() => h.savePractice(booking('any')), /CONNECT_REQUIRED:/);
    assert.equal(h.calls.get, 0);
    assert.equal(h.calls.batch.length, 0);
    assert.equal(h.calls.tokens, 0);
    assert.equal(h.calls.releases, 1);
  }
});

test('Drive API configuration errors do not prompt the user to grant the same file again', () => {
  const h = harness({ fileError: new Error('Google Drive API has not been used in project or it is disabled.') });
  assert.throws(() => h.getSnapshot(), /SOURCE:/);
  assert.equal(h.calls.get, 0);
});

test('server reads the exact source grid and returns serialized source-aware model', () => {
  const h = harness();
  const snapshot = h.getSnapshot();
  assert.equal(h.calls.file, 1);
  assert.equal(h.calls.get, 1);
  assert.equal(h.calls.tokens, 0);
  assert.equal(snapshot.days.length, 20);
  assert.equal(snapshot.people.length, 7);
  assert.equal(snapshot.sheet.id, testSpreadsheetId);
  assert.equal(typeof snapshot.syncedAt, 'string');
  assert.equal(snapshot.canEdit, true);
});

test('a granted viewer can read, while saves stop before reading Sheets', () => {
  const h = harness({ canEdit: false });
  const snapshot = h.getSnapshot();
  assert.equal(snapshot.canEdit, false);
  assert.throws(() => h.savePractice(booking(snapshot.version)), /READ_ONLY:/);
  assert.equal(h.calls.get, 1);
  assert.equal(h.calls.batch.length, 0);
});

test('booking is one atomic batch, literal strings only, followed by a fresh API read', () => {
  const h = harness();
  const before = h.getSnapshot();
  const after = h.savePractice(booking(before.version));
  assert.equal(h.calls.batch.length, 1);
  assert.equal(h.calls.batch[0].length, 2);
  assert.deepEqual(h.calls.batch[0].map(r => r.updateCells.rows[0].values[0].userEnteredValue), [{ stringValue: '5' }, { stringValue: '5' }]);
  assert.equal(h.calls.get, 4); // initial, validation, conflict check, confirmed snapshot
  assert.equal(h.calls.releases, 1);
  assert.notEqual(after.version, before.version);
  const event = after.events.find(e => e.id === 'w0d0:C16');
  assert.equal(event.songId, '5');
  assert.equal(event.end - event.start, 120);
  assert.deepEqual(clone(event.slotIds), ['w0d0:C16', 'w0d0:C17']);
  assert.deepEqual(h.raw.merges, fixture.merges);
});

test('move clears old merged anchor and populates destination in the same batch', () => {
  const h = harness();
  const snapshot = h.getSnapshot();
  h.savePractice(movement(snapshot.version));
  assert.equal(h.calls.batch.length, 1);
  assert.equal(h.calls.batch[0].length, 3);
  assert.deepEqual(h.calls.batch[0][0].updateCells.rows[0].values, [{}]);
  assert.equal(h.raw.values[6][4], '');
  assert.equal(h.raw.values[15][2], '5');
});

test('stale client request is rejected with zero sheet writes', () => {
  const h = harness();
  const snapshot = h.getSnapshot();
  h.raw.values[15][2] = '4';
  assert.throws(() => h.savePractice(booking(snapshot.version)), /CONFLICT:/);
  assert.equal(h.calls.batch.length, 0);
  assert.equal(h.calls.releases, 1);
});

test('all target permissions checked before batch; denied destination cannot clear the old booking', () => {
  const protectedDestination = { sheetId: 0, startRowIndex: 15, endRowIndex: 16, startColumnIndex: 2, endColumnIndex: 3 };
  for (const options of [
    { protections: [{ range: protectedDestination, requestingUserCanEdit: false }] },
    { protections: [{ namedRangeId: 'room', requestingUserCanEdit: false }], namedRanges: [{ namedRangeId: 'room', range: protectedDestination }] }
  ]) {
    const h = harness(options);
    const snapshot = h.getSnapshot();
    assert.throws(() => h.savePractice(movement(snapshot.version)), /PERMISSION:/);
    assert.equal(h.calls.batch.length, 0);
    assert.equal(h.raw.values[6][4], fixture.values[6][4]);
    assert.equal(h.calls.releases, 1);
  }
});

test('changed anchor or added formula detected after the fresh snapshot aborts without updating cells', () => {
  for (const field of ['values', 'formulas']) {
    const h = harness({ beforeRead(raw, call) { if (call === 3) raw[field][15][2] = '4'; } });
    const snapshot = h.getSnapshot();
    assert.throws(() => h.savePractice(booking(snapshot.version)), /CONFLICT:/);
    assert.equal(h.calls.batch.length, 0);
    assert.equal(h.raw[field][15][2], '4');
  }
});

test('API failure never returns success and the script lock is released', () => {
  const h = harness({ failBatch: true });
  const snapshot = h.getSnapshot();
  assert.throws(() => h.savePractice(booking(snapshot.version)), /SAVE_FAILED:/);
  assert.equal(h.calls.releases, 1);
  assert.equal(h.raw.values[15][2], '');
});

test('concurrent script busy state aborts before reading or writing the sheet', () => {
  const h = harness({ busy: true });
  assert.throws(() => h.savePractice(booking('anything')), /BUSY:/);
  assert.equal(h.calls.file, 0);
  assert.equal(h.calls.get, 0);
  assert.equal(h.calls.batch.length, 0);
});
