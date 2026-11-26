/**
 * Build output prepends src/core.js. Deploy as the user accessing the app.
 * The explicit drive.file scope gives each visitor access only to files they open with this app.
 */
const PRACTICE_CONFIG = Object.freeze({
  SHEET_ID: 0,
  SHEET_NAME: '향상회 전체 연습 시간표',
  RANGE: 'A1:Y63',
  ROWS: 63,
  COLUMNS: 25,
  ALLOW_INFERRED_ROOMS: false
});

const PRACTICE_SNAPSHOT_FIELDS = [
  'spreadsheetId',
  'properties(title,timeZone)',
  'namedRanges(namedRangeId,range)',
  'sheets(properties(sheetId,title,gridProperties(rowCount,columnCount)),merges,' +
  'protectedRanges(range,namedRangeId,warningOnly,requestingUserCanEdit,unprotectedRanges),' +
  'data(startRow,startColumn,rowData(values(formattedValue,userEnteredValue))))'
].join(',');

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('ENSEMBLE · 공연 연습')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover');
}

function getInstallLaunchUrl() {
  const value = String(PropertiesService.getScriptProperties().getProperty('ENSEMBLE_INSTALL_ORIGIN') || '').trim();
  const origin = /^https:\/\/([a-z0-9.-]+)(?::([1-9]\d{0,4}))?\/?$/i.exec(value);
  if (!origin || (origin[2] && Number(origin[2]) > 65535)) return '';
  const labels = origin[1].split('.');
  if (labels.length < 2 || labels.some(label => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label))) return '';

  const deployment = /^https:\/\/script\.google\.com\/macros\/s\/([A-Za-z0-9_-]+)\/exec$/.exec(ScriptApp.getService().getUrl() || '');
  if (!deployment) return '';
  return value.replace(/\/$/, '') + '/install/#app=' + deployment[1];
}

/** Return only the visiting user's short-lived, file-scoped token for Google Picker. */
function getPickerConfig() {
  const properties = PropertiesService.getScriptProperties();
  const appId = String(properties.getProperty('ENSEMBLE_PICKER_PROJECT_NUMBER') || '').trim();
  const developerKey = String(properties.getProperty('ENSEMBLE_PICKER_BROWSER_KEY') || '').trim();
  if (!/^\d+$/.test(appId) || !developerKey) {
    throw new Error('SOURCE: Google 파일 선택기 설정이 아직 완료되지 않았어요.');
  }
  return {
    fileId: configuredSpreadsheetId_(properties),
    appId,
    developerKey,
    oauthToken: ScriptApp.getOAuthToken()
  };
}

function getSnapshot() {
  const file = requirePracticeFile_();
  return normalizedSnapshot_(readGrid_(file.id), file);
}

function savePractice(request) {
  if (!request || typeof request !== 'object' || Array.isArray(request)) {
    throw new Error('INVALID: 저장 요청이 올바르지 않습니다.');
  }
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    throw new Error('BUSY: 다른 저장을 처리하고 있습니다. 잠시 후 다시 시도해 주세요.');
  }
  try {
    const file = requirePracticeFile_();
    if (file.capabilities?.canEdit !== true) {
      throw new Error('READ_ONLY: 원본 연습 시간표의 편집 권한이 필요해요.');
    }

    const original = normalizedSnapshot_(readGrid_(file.id), file);
    const plan = PracticeCore.planMutation(original, request);
    if (!plan.writes.length) return original;

    // Re-read immediately before the atomic batch to catch edits made outside this app.
    const latest = readGrid_(file.id);
    if (normalizedSnapshot_(latest, file).version !== original.version) {
      throw new Error('CONFLICT: 다른 사람이 시간표를 수정했어요. 새로고침 후 다시 시도해 주세요.');
    }
    validateWrites_(latest, plan.writes);
    Sheets.Spreadsheets.batchUpdate({ requests: plan.writes.map(updateCellRequest_) }, file.id);
    return normalizedSnapshot_(readGrid_(file.id), file);
  } catch (error) {
    if (/^(INVALID|CONFLICT|BUSY|PERMISSION|READ_ONLY|SOURCE|CONNECT_REQUIRED):/.test(error?.message || '')) throw error;
    if (isFilePermissionError_(error)) {
      throw new Error('PERMISSION: 원본 시간표나 선택한 칸의 편집 권한을 확인해 주세요.');
    }
    throw new Error('SAVE_FAILED: 저장을 확인하지 못했습니다. 새로고침해 반영 여부를 확인한 뒤 다시 시도해 주세요.');
  } finally {
    lock.releaseLock();
  }
}

function configuredSpreadsheetId_(properties = PropertiesService.getScriptProperties()) {
  const fileId = String(properties.getProperty('ENSEMBLE_SPREADSHEET_ID') || '').trim();
  if (!/^[A-Za-z0-9_-]+$/.test(fileId)) {
    throw new Error('SOURCE: 연결할 연습 시간표 파일이 설정되지 않았어요.');
  }
  return fileId;
}

function requirePracticeFile_() {
  const fileId = configuredSpreadsheetId_();
  let file;
  try {
    file = Drive.Files.get(fileId, {
      fields: 'id,mimeType,isAppAuthorized,capabilities(canEdit)',
      supportsAllDrives: true
    });
  } catch (error) {
    if (needsFileGrant_(error)) throw connectRequired_();
    if (isFilePermissionError_(error)) {
      throw new Error('PERMISSION: 이 Google 계정이 원본 시간표를 볼 수 있는지 확인해 주세요.');
    }
    throw new Error('SOURCE: Google Drive에서 연습 시간표 권한을 확인하지 못했어요. 앱 설정을 확인해 주세요.');
  }

  if (file?.id !== fileId ||
      file.mimeType !== 'application/vnd.google-apps.spreadsheet') {
    throw new Error('SOURCE: 지정된 Google 스프레드시트를 확인할 수 없어요.');
  }
  if (file.isAppAuthorized !== true) throw connectRequired_();
  return file;
}

function connectRequired_() {
  return new Error('CONNECT_REQUIRED: Google 파일 선택기에서 ‘겨울 정기 공연 연습 시간표’를 선택해 주세요. 파일이 보이지 않으면 이 Google 계정의 원본 조회 권한을 확인해 주세요.');
}

function errorText_(error) {
  const details = error?.details ?? error?.error ?? {};
  return [error?.message, ...((Array.isArray(details.errors) ? details.errors : []).map(item => item.reason))].join(' ');
}

function needsFileGrant_(error) {
  const status = error?.details?.code ?? error?.error?.code ?? error?.code;
  return Number(status) === 404 ||
    /file not found|requested entity was not found|appNotAuthorizedToFile|has not granted the app access/i.test(errorText_(error));
}

function isFilePermissionError_(error) {
  return /insufficientFilePermissions|does not have permission|do not have permission|not have access to (the|this) (file|document)|cannot edit|protected cell/i.test(errorText_(error));
}

function readGrid_(fileId) {
  const config = PRACTICE_CONFIG;
  const tab = config.SHEET_NAME.replace(/'/g, "''");
  let response;
  try {
    response = Sheets.Spreadsheets.get(fileId, {
      ranges: ["'" + tab + "'!" + config.RANGE],
      fields: PRACTICE_SNAPSHOT_FIELDS
    });
  } catch (error) {
    if (needsFileGrant_(error)) throw connectRequired_();
    if (isFilePermissionError_(error)) {
      throw new Error('PERMISSION: 이 Google 계정이 원본 시간표를 볼 수 있는지 확인해 주세요.');
    }
    throw new Error('SOURCE: Google Sheets에서 연습 시간표를 읽지 못했어요. 원본 탭과 앱 설정을 확인해 주세요.');
  }

  const sheet = response?.sheets?.find(item =>
    item.properties?.sheetId === config.SHEET_ID && item.properties.title === config.SHEET_NAME
  );
  const { rowCount, columnCount } = sheet?.properties?.gridProperties || {};
  if (!sheet || response.spreadsheetId !== fileId ||
      !(rowCount >= config.ROWS && columnCount >= config.COLUMNS)) {
    throw new Error('SOURCE: 연습 시간표 탭 또는 범위 구성이 바뀌었어요.');
  }

  const values = Array.from({ length: config.ROWS }, () => Array(config.COLUMNS).fill(''));
  const formulas = Array.from({ length: config.ROWS }, () => Array(config.COLUMNS).fill(''));
  for (const grid of sheet.data || []) {
    for (const [r, row] of (grid.rowData || []).entries()) {
      for (const [c, cell] of (row.values || []).entries()) {
        const rowIndex = (grid.startRow ?? 0) + r;
        const colIndex = (grid.startColumn ?? 0) + c;
        if (rowIndex >= config.ROWS || colIndex >= config.COLUMNS) continue;
        const entered = cell.userEnteredValue || {};
        values[rowIndex][colIndex] = cell.formattedValue ?? entered.stringValue ??
          (entered.numberValue == null ? '' : String(entered.numberValue));
        formulas[rowIndex][colIndex] = entered.formulaValue || '';
      }
    }
  }

  return {
    raw: {
      sheet: {
        id: fileId,
        title: response.properties?.title,
        tabId: config.SHEET_ID,
        tabName: config.SHEET_NAME,
        timezone: response.properties?.timeZone ?? 'Asia/Seoul',
        url: 'https://docs.google.com/spreadsheets/d/' + fileId + '/edit#gid=' + config.SHEET_ID
      },
      values,
      formulas,
      merges: (sheet.merges || []).map(range => ({
        row: (range.startRowIndex ?? 0) + 1,
        col: (range.startColumnIndex ?? 0) + 1,
        numRows: range.endRowIndex - (range.startRowIndex ?? 0),
        numCols: range.endColumnIndex - (range.startColumnIndex ?? 0)
      })),
      options: { allowInferredRooms: config.ALLOW_INFERRED_ROOMS },
      syncedAt: new Date().toISOString()
    },
    protections: sheet.protectedRanges || [],
    namedRanges: new Map((response.namedRanges || []).map(item => [item.namedRangeId, item.range]))
  };
}

function normalizedSnapshot_(grid, file) {
  const model = PracticeCore.normalize(grid.raw);
  model.canEdit = file.capabilities?.canEdit === true;
  return model;
}

function gridRangeContains_(range, row, col) {
  return (range.sheetId ?? PRACTICE_CONFIG.SHEET_ID) === PRACTICE_CONFIG.SHEET_ID &&
    row >= (range.startRowIndex ?? 0) && row < (range.endRowIndex ?? Infinity) &&
    col >= (range.startColumnIndex ?? 0) && col < (range.endColumnIndex ?? Infinity);
}

function validateWrites_(grid, writes) {
  for (const write of writes) {
    const startRow = write.row - 1;
    const startColumn = write.col - 1;
    const endRow = startRow + write.numRows;
    const endColumn = startColumn + write.numCols;
    if (startRow < 0 || startColumn < 0 || write.numRows < 1 || write.numCols < 1 ||
        endRow > PRACTICE_CONFIG.ROWS || endColumn > PRACTICE_CONFIG.COLUMNS) {
      throw new Error('SOURCE: 시간표 범위를 벗어나는 수정이에요.');
    }
    if (grid.raw.values[startRow][startColumn] !== write.expectedValue) {
      throw new Error('CONFLICT: 저장할 칸이 바뀌었어요. 새로고침 후 다시 시도해 주세요.');
    }

    for (let row = startRow; row < endRow; row++) {
      for (let col = startColumn; col < endColumn; col++) {
        if (grid.raw.formulas[row][col]) {
          throw new Error('CONFLICT: 저장할 칸에 수식이 있어요. 원본을 확인해 주세요.');
        }
        const denied = grid.protections.some(protection => {
          if (protection.warningOnly || protection.requestingUserCanEdit === true) return false;
          const range = protection.range || grid.namedRanges.get(protection.namedRangeId);
          return (!range || gridRangeContains_(range, row, col)) &&
            !(protection.unprotectedRanges || []).some(exception => gridRangeContains_(exception, row, col));
        });
        if (denied) {
          throw new Error('PERMISSION: 원본 시트에서 보호된 칸은 이 계정으로 수정할 수 없어요.');
        }
      }
    }
  }
}

function updateCellRequest_(write) {
  return {
    updateCells: {
      range: {
        sheetId: PRACTICE_CONFIG.SHEET_ID,
        startRowIndex: write.row - 1,
        endRowIndex: write.row,
        startColumnIndex: write.col - 1,
        endColumnIndex: write.col
      },
      rows: [{ values: [write.value === '' ? {} : { userEnteredValue: { stringValue: write.value } }] }],
      fields: 'userEnteredValue'
    }
  };
}
