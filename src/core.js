/* Practice Glass · shared, dependency-free schedule model.
 * Coordinates are one-based. Times are minutes from each labelled day's midnight.
 * Do not infer a calendar year/month: the source does not specify one.
 */
var PracticeCore = (function () {
  'use strict';

  var SOURCE_TAB = '향상회 전체 연습 시간표';
  var ROOMS = ['L101', 'L201'];
  var BLOCKS = [
    { week: 0, header: 3, first: 5, last: 19, count: 7, roomHeader: 4 },
    { week: 1, header: 21, first: 23, last: 37, count: 7, roomHeader: 22 },
    { week: 2, header: 41, first: 42, last: 58, count: 6, roomHeader: 42 }
  ];
  var WEEKDAYS = { '월': 1, '화': 2, '수': 3, '목': 4, '금': 5, '토': 6, '일': 0 };

  function fail(code, message) { throw new Error(code + ': ' + message); }
  function text(value) { return value == null ? '' : String(value); }
  function clean(value) { return text(value).trim(); }
  function cell(raw, row, col) { return text((raw.values[row - 1] || [])[col - 1]); }
  function formula(raw, row, col) { return text(((raw.formulas || [])[row - 1] || [])[col - 1]); }
  function unique(items) { return Array.from(new Set(items)); }
  function colName(col) {
    var name = '';
    while (col > 0) { var n = (col - 1) % 26; name = String.fromCharCode(65 + n) + name; col = Math.floor((col - 1) / 26); }
    return name;
  }
  function a1(row, col, rows, cols) {
    var first = colName(col) + row;
    return (rows || 1) === 1 && (cols || 1) === 1 ? first : first + ':' + colName(col + (cols || 1) - 1) + (row + (rows || 1) - 1);
  }
  function hash(raw) {
    var source = JSON.stringify([raw.values, raw.formulas || [], (raw.merges || []).slice().sort(function (a, b) { return a.row - b.row || a.col - b.col; }), raw.options || {}]);
    var h = 2166136261;
    for (var i = 0; i < source.length; i++) { h ^= source.charCodeAt(i); h = Math.imul(h, 16777619); }
    return 'v1-' + (h >>> 0).toString(16).padStart(8, '0');
  }
  function getSongs(raw) {
    var songs = [];
    var category = '조별곡';
    var headers = ['조별곡', '대수곡', '28대 곡', '자율곡', '통기타 곡'];
    for (var row = 4; row <= 34; row++) {
      var id = clean(cell(raw, row, 18));
      if (headers.indexOf(id) >= 0) { category = id; continue; }
      var title = clean(cell(raw, row, 25));
      if (!id || !title) continue;
      var members = [];
      for (var col = 19; col <= 24; col++) {
        var role = clean(cell(raw, 4, col));
        clean(cell(raw, row, col)).split(/\s*(?:&|＆|,|，|\/|\n)\s*/).filter(Boolean).forEach(function (name) {
          if (!members.some(function (member) { return member.name === name && member.role === role; })) members.push({ name: name, role: role });
        });
      }
      songs.push({ id: id, title: title, category: category, members: members, sourceRow: row, missingMembers: members.length === 0 });
    }
    return songs;
  }
  function normalize(raw) {
    if (!raw || !Array.isArray(raw.values)) fail('SOURCE', '시간표 데이터를 읽을 수 없습니다.');
    var songs = getSongs(raw);
    var songMap = {};
    songs.forEach(function (song) { songMap[song.id] = song; });
    var people = unique(songs.reduce(function (a, song) { return a.concat(song.members.map(function (m) { return m.name; })); }, [])).sort(function (a, b) { return a.localeCompare(b, 'ko'); });
    var warnings = [];
    var days = [], slots = [], events = [];
    var merges = raw.merges || [];
    var mergedAt = {};
    merges.forEach(function (merge) {
      for (var row = Math.max(1, merge.row); row <= Math.min(63, merge.row + merge.numRows - 1); row++) {
        for (var col = Math.max(1, merge.col); col <= Math.min(25, merge.col + merge.numCols - 1); col++) mergedAt[row + ':' + col] = merge;
      }
    });
    BLOCKS.forEach(function (block) {
      for (var d = 0; d < block.count; d++) {
        var firstCol = 3 + d * 2;
        var headerRow = block.week === 2 && d === 2 ? 40 : block.header;
        var label = clean(cell(raw, headerRow, firstCol));
        var match = label.match(/^(\d{1,2})\s*일\s*([월화수목금토일])/);
        if (!match || +match[1] < 1 || +match[1] > 31 || WEEKDAYS[match[2]] !== (d + 1) % 7) {
          warnings.push((block.week + 1) + '주차 ' + colName(firstCol) + headerRow + '의 날짜 표기를 확인해 주세요. 이 구간은 검색에서 제외했습니다.');
          continue;
        }
        var roomRow = block.week === 0 && d === 6 ? 9 : block.week === 2 && d === 2 ? 41 : block.roomHeader;
        var roomHeaders = [clean(cell(raw, roomRow, firstCol)), clean(cell(raw, roomRow, firstCol + 1))];
        var roomKnown = roomHeaders.every(function (room) { return ROOMS.indexOf(room) >= 0; }) && roomHeaders[0] !== roomHeaders[1];
        var inferred = !roomKnown && block.week === 1 && d === 4 && !roomHeaders[0] && !roomHeaders[1];
        var roomNames = roomKnown ? roomHeaders : ROOMS.slice();
        var day = { id: 'w' + block.week + 'd' + d, week: block.week, index: d, ordinal: block.week * 7 + d, label: label, weekday: WEEKDAYS[match[2]], dayOfMonth: +match[1], rooms: roomNames, roomInferred: inferred, start: 1440, end: 0 };
        days.push(day);
        if (inferred) warnings.push('2주차 금요일 K/L열에는 연습실 이름이 없습니다. L101/L201 순서로 표시하지만, 원본 K22/L22를 채우기 전까지 이 구간의 예약·수정을 제한합니다.');
        var seen = {};
        for (var row = block.first; row <= block.last; row++) {
          var hourMatch = clean(cell(raw, row, 2)).match(/^(\d{1,2})\s*~/);
          if (!hourMatch || +hourMatch[1] > 24) continue;
          for (var offset = 0; offset < 2; offset++) {
            var col = firstCol + offset;
            var merge = mergedAt[row + ':' + col] || { row: row, col: col, numRows: 1, numCols: 1 };
            var range = a1(merge.row, merge.col, merge.numRows, merge.numCols);
            if (seen[range]) continue;
            seen[range] = true;
            var original = cell(raw, merge.row, merge.col);
            var value = clean(original);
            if (ROOMS.indexOf(value) >= 0) continue;
            var overlappingRows = [];
            for (var rr = Math.max(block.first, merge.row); rr <= Math.min(block.last, merge.row + merge.numRows - 1); rr++) {
              var hm = clean(cell(raw, rr, 2)).match(/^(\d{1,2})\s*~/);
              if (hm && +hm[1] <= 24) overlappingRows.push(+hm[1] * 60);
            }
            if (!overlappingRows.length) continue;
            var start = Math.min.apply(null, overlappingRows);
            var end = Math.max.apply(null, overlappingRows) + 60;
            var slotRooms = [];
            for (var cc = Math.max(firstCol, merge.col); cc <= Math.min(firstCol + 1, merge.col + merge.numCols - 1); cc++) slotRooms.push(roomNames[cc - firstCol]);
            var song = songMap[value];
            var hasFormula = false;
            for (var fr = Math.max(1, merge.row); fr <= Math.min(63, merge.row + merge.numRows - 1); fr++) for (var fc = Math.max(1, merge.col); fc <= Math.min(25, merge.col + merge.numCols - 1); fc++) if (formula(raw, fr, fc)) hasFormula = true;
            var structural = merge.col < firstCol || merge.col + merge.numCols > firstCol + 2 || merge.row < block.first || merge.row + merge.numRows - 1 > block.last;
            // Merged two-room or header-spanning cells are reserved source layout,
            // even when blank. Only one-room rectangles have safe booking semantics.
            var unknown = structural || merge.numCols !== 1 || (!roomKnown && !inferred) || (value && !song) || !!(song && song.missingMembers);
            var inferredAllowed = !!((raw.options || {}).allowInferredRooms);
            var editable = !unknown && !hasFormula && (!inferred || inferredAllowed);
            var slot = {
              id: day.id + ':' + range, a1: range, row: merge.row, col: merge.col, numRows: merge.numRows, numCols: merge.numCols,
              dayId: day.id, rooms: slotRooms, start: start, end: end, value: value, originalValue: original,
              editable: editable, blocked: !!value || unknown || hasFormula || !editable, unknown: !!unknown, formula: hasFormula,
              roomInferred: inferred, songId: song ? song.id : null
            };
            slots.push(slot);
            day.start = Math.min(day.start, start); day.end = Math.max(day.end, end);
            if (value || unknown || hasFormula) {
              events.push({
                id: slot.id, dayId: day.id, rooms: slotRooms, start: start, end: end, songId: song ? song.id : null,
                title: song ? song.title : value || '미정 구간', label: value || '미정',
                members: song ? unique(song.members.map(function (m) { return m.name; })) : [],
                kind: song ? 'practice' : 'blocker', blockAll: !song || song.missingMembers, editable: editable,
                a1: range, roomInferred: inferred
              });
            }
          }
        }
        if (!day.end) { day.start = 540; day.end = 1440; }
      }
    });
    // Keep original source cells intact, while presenting a continuous rehearsal
    // as one editable session. New multi-hour bookings often occupy several
    // unmerged one-hour cells; edits must affect the whole session, not one hour.
    var grouped = [], lastPractice = {};
    events.sort(function (a, b) {
      var da = days.find(function (day) { return day.id === a.dayId; });
      var db = days.find(function (day) { return day.id === b.dayId; });
      return da.ordinal - db.ordinal || a.start - b.start || a.rooms.join(',').localeCompare(b.rooms.join(','));
    }).forEach(function (event) {
      event.slotIds = [event.id];
      var key = event.dayId + ':' + event.rooms.join(',') + ':' + event.songId + ':' + event.editable;
      var previous = lastPractice[key];
      if (event.kind === 'practice' && event.rooms.length === 1 && previous && previous.end === event.start) {
        previous.end = event.end;
        previous.slotIds.push(event.id);
        previous.a1 += ', ' + event.a1;
      } else {
        grouped.push(event);
        if (event.kind === 'practice' && event.rooms.length === 1) lastPractice[key] = event;
      }
    });
    events = grouped;
    var unknownCodes = unique(slots.filter(function (slot) { return slot.value && !slot.songId && !['전수', '돌리기', '28대 포함 돌리기', '전전야제', '추가 연습', '리허설', '공연'].includes(slot.value); }).map(function (slot) { return slot.value; }));
    if (unknownCodes.length) warnings.push('명단에서 찾지 못한 일정(' + unknownCodes.join(', ') + ')은 모든 참여자의 사용 불가 시간으로 처리합니다.');
    warnings.push('검색 결과는 이 시간표에 기록된 일정만 반영합니다. 수업·개인 일정과 실제 연습실 운영 여부는 별도로 확인해 주세요.');
    var sheet = Object.assign({ id: '', title: '겨울 정기 공연 연습 시간표', tabName: SOURCE_TAB, tabId: 0, timezone: 'Asia/Seoul', url: '' }, raw.sheet || {});
    return { sheet: sheet, people: people, songs: songs, days: days, slots: slots, events: events, warnings: warnings, version: hash(raw), syncedAt: raw.syncedAt || new Date().toISOString() };
  }

  function getDay(model, id) { return model.days.find(function (day) { return day.id === id; }); }
  function absolute(model, dayId, minute) {
    var day = getDay(model, dayId);
    if (!day) fail('INVALID', '시간표에 없는 날짜입니다.');
    return day.ordinal * 1440 + minute;
  }
  function overlap(a, b, c, d) { return a < d && c < b; }
  function peopleFree(model, names, dayId, start, end, ignoreIds) {
    var absStart = absolute(model, dayId, start), absEnd = absolute(model, dayId, end);
    var ignored = ignoreIds || [];
    return !model.events.some(function (event) {
      if (ignored.indexOf(event.id) >= 0) return false;
      if (!event.blockAll && !event.members.some(function (name) { return names.indexOf(name) >= 0; })) return false;
      return overlap(absStart, absEnd, absolute(model, event.dayId, event.start), absolute(model, event.dayId, event.end));
    });
  }
  function slotCover(model, dayId, room, start, end, ignoreIds) {
    var ignored = ignoreIds || [];
    var absStart = absolute(model, dayId, start), absEnd = absolute(model, dayId, end);
    if (model.events.some(function (event) {
      return ignored.indexOf(event.id) < 0 && event.rooms.indexOf(room) >= 0 && overlap(absStart, absEnd, absolute(model, event.dayId, event.start), absolute(model, event.dayId, event.end));
    })) return null;
    var possible = model.slots.filter(function (slot) {
      return slot.dayId === dayId && slot.rooms.length === 1 && slot.rooms[0] === room && slot.editable && (!slot.value || ignored.indexOf(slot.id) >= 0) && slot.start >= start && slot.end <= end;
    }).sort(function (a, b) { return a.start - b.start; });
    var cursor = start, ids = [];
    for (var i = 0; i < possible.length; i++) {
      if (possible[i].start !== cursor) continue;
      ids.push(possible[i].id); cursor = possible[i].end;
      if (cursor === end) return ids;
    }
    return null;
  }
  function validPeople(model, names) {
    if (!Array.isArray(names) || !names.length) fail('INVALID', '참여자를 한 명 이상 선택해 주세요.');
    names = unique(names.map(clean));
    if (names.some(function (name) { return model.people.indexOf(name) < 0; })) fail('INVALID', '명단에 없는 참여자가 포함되어 있습니다.');
    return names;
  }
  function validWindow(start, end) {
    return Number.isInteger(start) && Number.isInteger(end) && start >= 0 && end <= 1500 && start < end && start % 60 === 0 && end % 60 === 0;
  }
  function findAvailability(model, options) {
    options = options || {};
    var names = validPeople(model, options.people);
    var duration = options.duration == null ? 120 : +options.duration;
    var from = options.start == null ? 540 : +options.start;
    var until = options.end == null ? 1440 : +options.end;
    if (!Number.isInteger(duration) || duration < 60 || duration > 600 || duration % 60 || !validWindow(from, until)) fail('INVALID', '검색 시간을 1시간 단위로 선택해 주세요.');
    var dayIds = options.dayIds || [];
    var rooms = options.rooms && options.rooms.length ? options.rooms : ROOMS;
    if (rooms.some(function (room) { return ROOMS.indexOf(room) < 0; })) fail('INVALID', '지원하지 않는 연습실입니다.');
    if (dayIds.some(function (id) { return !getDay(model, id); })) fail('INVALID', '검색 날짜를 확인해 주세요.');
    var results = [];
    model.days.forEach(function (day) {
      if (dayIds.length && dayIds.indexOf(day.id) < 0) return;
      for (var start = Math.max(from, day.start); start + duration <= Math.min(until, day.end); start += 60) {
        var end = start + duration;
        if (!peopleFree(model, names, day.id, start, end)) continue;
        var slotIdsByRoom = {};
        rooms.forEach(function (room) { var cover = slotCover(model, day.id, room, start, end); if (cover) slotIdsByRoom[room] = cover; });
        var freeRooms = Object.keys(slotIdsByRoom);
        if (freeRooms.length) results.push({ id: day.id + '-' + start + '-' + end, dayId: day.id, start: start, end: end, rooms: freeRooms, slotIdsByRoom: slotIdsByRoom });
      }
    });
    return results;
  }

  function planMutation(model, request) {
    request = request || {};
    if (!request.expectedVersion || request.expectedVersion !== model.version) fail('CONFLICT', '다른 사람이 시간표를 수정했습니다. 새로고침한 뒤 다시 저장해 주세요.');
    var type = request.type;
    if (['save', 'delete', 'move', 'book'].indexOf(type) < 0) fail('INVALID', '지원하지 않는 수정 요청입니다.');
    var source = type === 'book' ? null : model.events.find(function (event) { return event.id === request.eventId; });
    var sourceSlots = source ? (source.slotIds || [source.id]).map(function (id) { return model.slots.find(function (slot) { return slot.id === id; }); }) : [];
    if (type !== 'book' && (!source || source.kind !== 'practice' || !source.editable || !sourceSlots.length || sourceSlots.some(function (slot) { return !slot || !slot.value || !slot.songId || !slot.editable || slot.formula; }))) fail('READ_ONLY', '이 일정은 앱에서 수정할 수 없습니다. 원본 시간표를 확인해 주세요.');
    var writes = [];
    function write(slot, value) {
      if (!slot.editable || slot.formula || /^[=+@\-]/.test(value)) fail('READ_ONLY', '허용되지 않은 셀 또는 곡 코드입니다.');
      writes.push({ id: slot.id, a1: slot.a1, row: slot.row, col: slot.col, numRows: slot.numRows, numCols: slot.numCols, value: value, expectedValue: slot.originalValue });
    }
    if (type === 'delete') {
      sourceSlots.forEach(function (slot) { write(slot, ''); });
    } else {
      var song = model.songs.find(function (item) { return item.id === request.songId; });
      if (!song || song.missingMembers) fail('INVALID', '참여자가 등록된 곡을 선택해 주세요.');
      var names = unique(song.members.map(function (member) { return member.name; }).concat(request.people || []));
      names = validPeople(model, names);
      var dayId = type === 'save' ? source.dayId : request.dayId;
      var start = type === 'save' ? source.start : +request.start;
      var end = type === 'save' ? source.end : +request.end;
      var room = type === 'save' ? source.rooms[0] : request.room;
      if (!getDay(model, dayId) || !validWindow(start, end) || end - start > 600 || ROOMS.indexOf(room) < 0) fail('INVALID', '연습 날짜·시간·연습실을 확인해 주세요.');
      var ignoreIds = source ? unique([source.id].concat(sourceSlots.map(function (slot) { return slot.id; }))) : [];
      if (!peopleFree(model, names, dayId, start, end, ignoreIds)) fail('BUSY', '선택한 곡의 참여자에게 겹치는 연습 또는 전체 일정이 있습니다.');
      if (type === 'save') {
        sourceSlots.forEach(function (slot) { if (slot.value !== song.id) write(slot, song.id); });
      } else {
        var ids = slotCover(model, dayId, room, start, end, ignoreIds);
        if (!ids) fail('BUSY', '연습실이 비어 있지 않거나, 원본의 병합 칸을 나눠 예약할 수 없는 시간입니다.');
        sourceSlots.forEach(function (slot) { write(slot, ''); });
        ids.forEach(function (id) { write(model.slots.find(function (slot) { return slot.id === id; }), song.id); });
      }
    }
    // A move may target its old cells. Retain one final write per anchor.
    var byAnchor = {};
    writes.forEach(function (item) { byAnchor[item.row + ':' + item.col] = item; });
    return { type: type, version: model.version, writes: Object.keys(byAnchor).map(function (key) { return byAnchor[key]; }) };
  }
  function applyPlan(raw, plan) {
    if (!plan || plan.version !== hash(raw)) fail('CONFLICT', '미리보기 데이터가 바뀌었습니다. 다시 시도해 주세요.');
    var copy = JSON.parse(JSON.stringify(raw));
    plan.writes.forEach(function (write) {
      if (cell(copy, write.row, write.col) !== write.expectedValue || formula(copy, write.row, write.col)) fail('CONFLICT', '저장할 칸이 변경되었습니다.');
      copy.values[write.row - 1][write.col - 1] = write.value;
    });
    copy.syncedAt = new Date().toISOString();
    return copy;
  }
  return { normalize: normalize, findAvailability: findAvailability, planMutation: planMutation, applyPlan: applyPlan, sourceTab: SOURCE_TAB };
}());

if (typeof module !== 'undefined' && module.exports) module.exports = PracticeCore;
