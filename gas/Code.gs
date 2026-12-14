/**
 * 숭의여자중학교 법정의무연수 이수관리 — Google Apps Script 백엔드 (Code.gs)
 *
 * 시트 구성 (14개 탭):
 *   기본: 설정, 교직원, 연수목록, 제출기록, 현황, 미제출자, 기록
 *   확장: 이수기준, 과정사전, 이수인정, 담당자, 확인대기, 교내연수, 서명
 *
 * 드라이브 저장 경로:
 *   이수증수합_{학년도}/연수별/{연수명}/{부서}_{이름}_{연수명}_{이수일}.pdf (링크 공유 끔)
 */

const SHEETS = {
  CONFIG: '설정',
  STAFF: '교직원',
  COURSES: '연수목록',
  SUBMISSIONS: '제출기록',
  STATUS: '현황',
  INCOMPLETE: '미제출자',
  LOGS: '기록',
  STANDARDS: '이수기준',
  DICT: '과정사전',
  CREDITS: '이수인정',
  MANAGERS: '담당자',
  PENDING: '확인대기',
  SESSIONS: '교내연수',
  SIGNS: '서명'
};

const SCHEMAS = {
  [SHEETS.CONFIG]: ['키', '값'],
  [SHEETS.STAFF]: ['ID', '성명', '이메일', '부서', '직종', '임용일', '태그', '재직상태', 'PIN해시', 'PIN실패', '잠금시각', '서명시각', '서명파일ID'],
  [SHEETS.COURSES]: ['항목ID', '약칭', '연수명', '주기', '기준구분', '누적년수', '기한', '신규기한', '대상', '담당부서', '사용'],
  [SHEETS.SUBMISSIONS]: ['제출ID', '제출시각', '학년도', '성명', '이메일', '부서', '과정명', '정규화키', '이수번호', '이수일', '인식방법', '가림방식', '매칭항목', '파일ID', '상태'],
  [SHEETS.STATUS]: ['성명', '부서', '직종', '완료수', '완료율'],
  [SHEETS.INCOMPLETE]: ['항목ID', '연수명', '미제출인원', '미제출자명단'],
  [SHEETS.LOGS]: ['시각', '사용자', '행동', '상세'],
  [SHEETS.STANDARDS]: ['항목ID', '약칭', '항목명', '주기', '기준구분', '누적년수', '기한', '신규기한', '대상', '담당부서', '추천과정', '키워드', '사용'],
  [SHEETS.DICT]: ['정규화키', '과정명', '포함항목ID', '등록자', '등록시각'],
  [SHEETS.CREDITS]: ['인정ID', '학년도', '성명', '이메일', '항목ID', '이수일', '이수번호', '방식', '제출ID', '파일ID', '갱신시각'],
  [SHEETS.MANAGERS]: ['이메일', '성명', '역할', '담당항목'],
  [SHEETS.PENDING]: ['대기ID', '과정명', '정규화키', '제출ID목록', '제출자목록', '최초등록시각'],
  [SHEETS.SESSIONS]: ['연수ID', '연수명', '실시일', '포함항목ID', '코드', '열림', '생성자', '생성시각'],
  [SHEETS.SIGNS]: ['서명ID', '연수ID', '성명', '이메일', '부서', '서명시각', '서명파일ID']
};

// 22개 법정의무연수 (서울 기준 포함)
// [항목ID, 약칭, 항목명, 주기, 기준구분, 누적년수, 기한, 신규기한, 대상, 담당부서, 추천과정, 키워드, 사용]
const DEFAULT_STANDARDS = [
  ['m01', '성희롱', '성희롱 예방', '매년', '학년도', 1, '08-31', '05-31', '전체', '보건실', '4대폭력 예방 통합교육 (서울시교육연수원)', '성희롱', 'Y'],
  ['m02', '성폭력', '성폭력 예방', '매년', '학년도', 1, '08-31', '05-31', '전체', '보건실', '4대폭력 예방 통합교육 (서울시교육연수원)', '성폭력,성교육', 'Y'],
  ['m03', '성매매', '성매매 예방', '매년', '학년도', 1, '08-31', '05-31', '전체', '보건실', '4대폭력 예방 통합교육 (서울시교육연수원)', '성매매', 'Y'],
  ['m04', '가정폭력', '가정폭력 예방', '매년', '학년도', 1, '08-31', '05-31', '전체', '보건실', '4대폭력 예방 통합교육 (서울시교육연수원)', '가정폭력', 'Y'],
  ['m05', '아동학대', '아동학대 신고의무자', '매년', '학년도', 1, '08-31', '05-31', '전체', '생활안전부', '아동학대 신고의무자 교육 (중앙교육연수원)', '아동학대', 'Y'],
  ['m06', '장애인학대', '장애인학대 신고의무자', '매년', '학년도', 1, '08-31', '', '전체', '상담복지부', '장애인학대 신고의무자 교육 (서울시교육연수원)', '장애인학대', 'Y'],
  ['m07', '장애인식', '장애인식 개선', '매년', '학년도', 1, '08-31', '', '전체', '상담복지부', '직장 내 장애인 인식개선 (한국장애인고용공단)', '장애인식,장애인인식,장애이해', 'Y'],
  ['m08', '긴급복지', '긴급복지 신고의무자', '매년', '학년도', 1, '08-31', '', '전체', '상담복지부', '긴급복지지원 신고의무자 교육 (한국보건복지인재원)', '긴급복지,긴급지원', 'Y'],
  ['m09', '생명존중', '생명존중(자살예방)', '매년', '학년도', 1, '02-28', '', '교원', '상담복지부', '생명존중 및 자살예방 (서울시교육연수원)', '생명존중,자살예방,게이트키퍼', 'Y'],
  ['m10', '인성', '인성교육', '매년', '학년도', 1, '02-28', '', '교원', '생활안전부', '인성교육 직무연수 (서울시교육연수원)', '인성교육,인성', 'Y'],
  ['m11', '학교폭력', '학교폭력 예방', '학기별', '학년도', 1, '08-31', '', '전체', '생활안전부', '학교폭력 예방교육 (서울시교육연수원)', '학교폭력,학폭', 'Y'],
  ['m12', '교권보호', '교육활동 침해 예방', '매년', '학년도', 1, '02-28', '', '교원', '교무부', '교육활동 보호 연수 (서울시교육연수원)', '교권,교육활동침해,교육활동보호', 'Y'],
  ['m13', '부패방지', '부패방지(청렴)', '매년', '연도', 1, '08-18', '08-18', '전체', '연구부', '청렴·반부패 종합과정 (서울시교육연수원)', '부패방지,청렴,이해충돌,갑질', 'Y'],
  ['m14', '부정청탁', '부정청탁 금지', '매년', '연도', 1, '08-18', '08-18', '전체', '연구부', '청탁금지법 이해 (국민권익위원회)', '부정청탁,청탁금지', 'Y'],
  ['m15', '행동강령', '공무원 행동강령', '매년', '연도', 1, '08-18', '08-18', '전체', '연구부', '공무원 행동강령 (서울시교육연수원)', '행동강령', 'Y'],
  ['m16', '개인정보', '개인정보 보호', '매년', '연도', 1, '12-31', '', '전체', '정보부', '개인정보 보호 교육 (개인정보보호 포털)', '개인정보', 'Y'],
  ['m17', '보안', '보안교육', '반기별', '연도', 1, '12-31', '', '전체', '정보부', '정보보안 인식 제고 교육 (서울시교육연수원)', '보안교육,정보보안', 'Y'],
  ['m18', '응급처치', '심폐소생술·응급처치', '매년', '학년도', 1, '02-28', '', '전체', '보건실', '심폐소생술 및 응급처치 (교내 연수)', '심폐소생술,응급처치,cpr', 'Y'],
  ['m19', '학교안전', '학교안전교육', '3년 누적', '학년도', 3, '02-28', '', '전체', '생활안전부', '학교안전교육 7대 영역 (학교안전공제중앙회)', '학교안전,안전교육,7대영역', 'Y'],
  ['m20', '다문화', '다문화 이해', '3년 누적', '학년도', 3, '02-28', '', '교원', '상담복지부', '다문화교육 직무연수 (중앙다문화교육센터)', '다문화', 'Y'],
  ['m21', '도박예방', '도박 예방교육', '매년', '학년도', 1, '08-31', '05-31', '전체', '생활안전부', '청소년 도박문제 예방교육 (한국도박문제예방치유원)', '도박', 'Y'],
  ['m22', '마약예방', '마약류 중독·오남용 예방', '매년', '학년도', 1, '02-28', '', '전체', '보건실', '마약류 예방교육 (서울시교육연수원)', '마약,약물', 'Y']
];

const DEFAULT_DICT = [
  ['법정의무교육한번에이수하기', '법정의무교육 한 번에 이수하기', 'm01,m02,m03,m04,m05,m07,m09,m10,m11,m12,m13,m16,m18,m22', '시스템', ''],
  ['필수정책통합과정직무연수', '필수정책통합과정직무연수', 'm05,m07,m09,m10,m11,m12,m13,m18', '시스템', ''],
  ['4대폭력예방통합교육', '4대폭력 예방 통합교육', 'm01,m02,m03,m04', '시스템', ''],
  ['청렴및반부패통합과정', '청렴 및 반부패 통합과정', 'm13,m14,m15', '시스템', '']
];

const SESSION_TTL_SEC = 30 * 60;
const PIN_MAX_FAIL = 5;
const PIN_LOCK_MS = 10 * 60 * 1000;

const WRITE_ACTIONS = [
  'pinLogin', 'submitCert', 'deleteSubmission', 'saveSignature', 'signInhouse',
  'syncStaff', 'editStaff', 'saveManagers', 'saveStandards',
  'batchInhouse', 'createSession', 'toggleSession', 'resolvePending', 'addCourseDict'
];

// ============================================================================
// 1. 시트 커스텀 메뉴 및 초기 설정
// ============================================================================

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('이수관리')
    .addItem('1. 초기 시트·폴더 생성 (setup)', 'setup')
    .addItem('2. 현황·미제출자 시트 재생성', 'rebuildStatusSheets')
    .addSeparator()
    .addItem('3. 학년도 마감·이월 실행', 'rolloverAcademicYear')
    .addItem('4. 자동 갱신 트리거 설치', 'installTriggers')
    .addToUi();
}

function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const ay = getCurrentAcademicYear();

  Object.keys(SCHEMAS).forEach(name => {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    if (sh.getLastRow() === 0) {
      const headers = SCHEMAS[name];
      sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
      sh.setFrozenRows(1);
    }
  });

  const cfg = getConfigMap(ss);
  const rootFolder = getOrCreateRootFolder(ay, cfg['루트폴더ID']);
  const defaults = [
    ['학교명', '숭의여자중학교'],
    ['학년도', String(ay)],
    ['연도', String(new Date().getFullYear())],
    ['학교도메인', ''],
    ['GOOGLE_CLIENT_ID', ''],
    ['PIN로그인허용', 'Y'],
    ['루트폴더ID', rootFolder.getId()]
  ];
  const cfgSh = ss.getSheetByName(SHEETS.CONFIG);
  defaults.forEach(([k, v]) => {
    if (cfg[k] === undefined) cfgSh.appendRow([k, v]);
  });

  const stdSh = ss.getSheetByName(SHEETS.STANDARDS);
  if (stdSh.getLastRow() < 2) {
    stdSh.getRange(2, 1, DEFAULT_STANDARDS.length, DEFAULT_STANDARDS[0].length).setValues(DEFAULT_STANDARDS);
  }
  const courseSh = ss.getSheetByName(SHEETS.COURSES);
  if (courseSh.getLastRow() < 2) {
    const courseRows = DEFAULT_STANDARDS.map(r => [r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8], r[9], r[12]]);
    courseSh.getRange(2, 1, courseRows.length, courseRows[0].length).setValues(courseRows);
  }

  const dictSh = ss.getSheetByName(SHEETS.DICT);
  if (dictSh.getLastRow() < 2) {
    const nowStr = formatKst(new Date());
    dictSh.getRange(2, 1, DEFAULT_DICT.length, 5).setValues(DEFAULT_DICT.map(r => [r[0], r[1], r[2], r[3], nowStr]));
  }

  const byCourseFolder = getOrCreateSubFolder(rootFolder, '연수별');
  DEFAULT_STANDARDS.forEach(s => getOrCreateSubFolder(byCourseFolder, sanitizeFileName(s[2])));
  getOrCreateSubFolder(rootFolder, '서명');
  getOrCreateSubFolder(rootFolder, '미분류');

  ['시트1', 'Sheet1'].forEach(defName => {
    const defSh = ss.getSheetByName(defName);
    if (defSh && defSh.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(defSh);
  });

  rebuildStatusSheets();
  Logger.log('초기 설정 완료. 루트 폴더 ID: ' + rootFolder.getId());
}

// ============================================================================
// 2. HTTP 엔트리포인트 (doGet / doPost)
// ============================================================================

function doGet(e) {
  const action = (e && e.parameter && e.parameter.action) ? String(e.parameter.action) : 'ping';
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (action === 'config') {
    const cfg = getConfigMap(ss);
    return jsonOut({
      ok: true,
      schoolName: cfg['학교명'] || '숭의여자중학교',
      academicYear: Number(cfg['학년도'] || getCurrentAcademicYear()),
      googleClientId: cfg['GOOGLE_CLIENT_ID'] || '',
      pinEnabled: String(cfg['PIN로그인허용'] || 'Y').toUpperCase() === 'Y'
    });
  }
  return jsonOut({ ok: true, status: 'ready', time: formatKst(new Date()) });
}

function doPost(e) {
  let req;
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    req = JSON.parse(raw);
  } catch (err) {
    return jsonOut({ ok: false, error: '요청 형식이 올바르지 않습니다.' });
  }

  const action = String(req.action || '').trim();
  if (!action) return jsonOut({ ok: false, error: 'action 값이 비어 있습니다.' });

  let lock = null;
  if (WRITE_ACTIONS.indexOf(action) !== -1) {
    lock = LockService.getScriptLock();
    try { lock.waitLock(20000); }
    catch (err) { return jsonOut({ ok: false, error: '동시 요청 처리 중입니다. 잠시 후 다시 시도해 주세요.' }); }
  }

  try {
    return jsonOut(dispatchAction(action, req));
  } catch (err) {
    return jsonOut({ ok: false, error: '처리 중 오류: ' + err.message });
  } finally {
    if (lock) { try { lock.releaseLock(); } catch (ignore) {} }
  }
}

function dispatchAction(action, req) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  if (action === 'config') {
    const cfg = getConfigMap(ss);
    return {
      ok: true,
      schoolName: cfg['학교명'] || '숭의여자중학교',
      academicYear: Number(cfg['학년도'] || getCurrentAcademicYear()),
      googleClientId: cfg['GOOGLE_CLIENT_ID'] || '',
      pinEnabled: String(cfg['PIN로그인허용'] || 'Y').toUpperCase() === 'Y'
    };
  }
  if (action === 'googleLogin') return handleGoogleLogin(ss, req);
  if (action === 'pinLogin') return handlePinLogin(ss, req);

  const auth = verifySession(ss, req.token);
  if (!auth) return { ok: false, error: 'SESSION_EXPIRED' };

  switch (action) {
    case 'bootstrap':        return Object.assign({ ok: true }, buildBootstrapPayload(ss, auth));
    case 'logout':           return handleLogout(req.token);
    case 'initUpload':       return handleInitUpload(ss, auth, req);
    case 'submitCert':       return handleSubmitCert(ss, auth, req);
    case 'deleteSubmission': return handleDeleteSubmission(ss, auth, req);
    case 'viewFile':         return handleViewFile(ss, auth, req);
    case 'saveSignature':    return handleSaveSignature(ss, auth, req);
    case 'signInhouse':      return handleSignInhouse(ss, auth, req);
    case 'createSession':    return handleCreateSession(ss, auth, req);
    case 'toggleSession':    return handleToggleSession(ss, auth, req);
    case 'getSignSheet':     return handleGetSignSheet(ss, auth, req);
    case 'syncStaff':        return handleSyncStaff(ss, auth, req);
    case 'editStaff':        return handleEditStaff(ss, auth, req);
    case 'saveManagers':     return handleSaveManagers(ss, auth, req);
    case 'saveStandards':    return handleSaveStandards(ss, auth, req);
    case 'batchInhouse':     return handleBatchInhouse(ss, auth, req);
    case 'resolvePending':   return handleResolvePending(ss, auth, req);
    case 'addCourseDict':    return handleAddCourseDict(ss, auth, req);
    default:                 return { ok: false, error: '지원하지 않는 요청입니다: ' + action };
  }
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ============================================================================
// 3. 인증 (Google ID 토큰 + SHA-256 솔트 PIN + 30분 슬라이딩 세션)
// ============================================================================

function handleGoogleLogin(ss, req) {
  const idToken = String(req.idToken || '').trim();
  if (!idToken) return { ok: false, error: '구글 인증 토큰이 비어 있습니다.' };

  const cfg = getConfigMap(ss);
  const res = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken), { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) return { ok: false, error: '구글 토큰 검증에 실패했습니다.' };
  const info = JSON.parse(res.getContentText());
  if (String(info.email_verified) !== 'true' || !info.email) return { ok: false, error: '인증되지 않은 구글 계정입니다.' };
  if (cfg['GOOGLE_CLIENT_ID'] && info.aud !== cfg['GOOGLE_CLIENT_ID']) return { ok: false, error: '허용되지 않은 앱 클라이언트입니다.' };

  const email = normEmail(info.email);
  const domain = normEmail(cfg['학교도메인']);
  if (domain && !email.endsWith('@' + domain)) return { ok: false, error: '학교 구글 계정(@' + domain + ')으로 로그인해 주세요.' };

  const person = readObjects(ss, SHEETS.STAFF).find(s => normEmail(s['이메일']) === email);
  if (!person) return { ok: false, error: '교직원 명단에 등록되지 않은 이메일입니다.' };
  if (String(person['재직상태'] || '재직') === '전출') return { ok: false, error: '재직 중인 교직원만 접속할 수 있습니다.' };

  const token = issueSessionToken(person);
  appendLog(ss, email, '로그인', '구글 로그인');
  const auth = verifySession(ss, token);
  return Object.assign({ ok: true, token: token }, buildBootstrapPayload(ss, auth));
}

function handlePinLogin(ss, req) {
  const cfg = getConfigMap(ss);
  if (String(cfg['PIN로그인허용'] || 'Y').toUpperCase() !== 'Y') return { ok: false, error: 'PIN 로그인이 꺼져 있습니다.' };

  const name = String(req.name || '').trim();
  const dept = String(req.dept || '').trim();
  const pin = String(req.pin || '').trim();
  if (!name) return { ok: false, error: '성명을 입력해 주세요.' };
  if (!/^\d{4}$/.test(pin)) return { ok: false, error: 'PIN 4자리 숫자를 입력해 주세요.' };

  const sh = ss.getSheetByName(SHEETS.STAFF);
  const activeMatches = readObjects(ss, SHEETS.STAFF).filter(s => String(s['성명']).trim() === name && String(s['재직상태'] || '재직') !== '전출');
  if (activeMatches.length === 0) return { ok: false, error: '교직원 명단에서 성명을 찾을 수 없습니다.' };

  let person = null;
  if (activeMatches.length === 1) {
    person = activeMatches[0];
  } else {
    if (!dept) {
      return { ok: false, needDept: true, depts: activeMatches.map(m => m['부서'] || '기타'), error: '동명이인이 있습니다. 부서를 선택해 주세요.' };
    }
    person = activeMatches.find(m => String(m['부서'] || '').trim() === dept);
    if (!person) return { ok: false, error: '선택한 부서에서 성명을 찾을 수 없습니다.' };
  }

  const now = new Date();
  if (person['잠금시각']) {
    const lockUntil = new Date(person['잠금시각']);
    if (!isNaN(lockUntil.getTime()) && now.getTime() < lockUntil.getTime()) {
      return { ok: false, error: 'PIN 5회 오류로 잠겼습니다. ' + Math.ceil((lockUntil.getTime() - now.getTime()) / 60000) + '분 후 다시 시도해 주세요.' };
    }
  }

  const storedHash = String(person['PIN해시'] || '').trim();
  let firstPin = false;

  if (!storedHash) {
    const salt = Utilities.getUuid().replace(/-/g, '').slice(0, 16);
    person['PIN해시'] = salt + ':' + sha256Hex(salt + ':' + pin);
    person['PIN실패'] = 0;
    person['잠금시각'] = '';
    updateRowByIndex(sh, SHEETS.STAFF, person._row, person);
    firstPin = true;
    appendLog(ss, person['이메일'] || person['성명'], 'PIN설정', '최초 PIN 설정');
  } else {
    const parts = storedHash.split(':');
    const expected = parts.length === 2 ? sha256Hex(parts[0] + ':' + pin) : '';
    if (!expected || expected !== parts[1]) {
      const fails = Number(person['PIN실패'] || 0) + 1;
      if (fails >= PIN_MAX_FAIL) {
        person['PIN실패'] = 0;
        person['잠금시각'] = new Date(now.getTime() + PIN_LOCK_MS).toISOString();
        updateRowByIndex(sh, SHEETS.STAFF, person._row, person);
        return { ok: false, error: 'PIN을 5회 틀려 10분간 잠겼습니다.' };
      }
      person['PIN실패'] = fails;
      person['잠금시각'] = '';
      updateRowByIndex(sh, SHEETS.STAFF, person._row, person);
      return { ok: false, error: 'PIN이 일치하지 않습니다. (' + fails + '/' + PIN_MAX_FAIL + ')' };
    }
    if (Number(person['PIN실패'] || 0) > 0 || person['잠금시각']) {
      person['PIN실패'] = 0;
      person['잠금시각'] = '';
      updateRowByIndex(sh, SHEETS.STAFF, person._row, person);
    }
    appendLog(ss, person['이메일'] || person['성명'], '로그인', 'PIN 로그인');
  }

  const token = issueSessionToken(person);
  const auth = verifySession(ss, token);
  return Object.assign({ ok: true, token: token, firstPin: firstPin }, buildBootstrapPayload(ss, auth));
}

function issueSessionToken(person) {
  const token = 'ses_' + Utilities.getUuid().replace(/-/g, '');
  CacheService.getScriptCache().put('tok:' + token, JSON.stringify({
    id: person['ID'], name: person['성명'], email: normEmail(person['이메일'])
  }), SESSION_TTL_SEC);
  return token;
}

function verifySession(ss, token) {
  const tok = String(token || '').trim();
  if (!tok) return null;
  const cache = CacheService.getScriptCache();
  const raw = cache.get('tok:' + tok);
  if (!raw) return null;

  let sess;
  try { sess = JSON.parse(raw); } catch (e) { return null; }

  const staffAll = readObjects(ss, SHEETS.STAFF);
  // ID → 이메일 → (동명이인이 없을 때만) 이름 순으로 찾는다
  let person = sess.id ? staffAll.find(s => String(s['ID']) === String(sess.id)) : null;
  if (!person && sess.email) person = staffAll.find(s => normEmail(s['이메일']) === sess.email);
  if (!person) {
    const sameName = staffAll.filter(s => String(s['성명']).trim() === String(sess.name).trim());
    if (sameName.length === 1) person = sameName[0];
  }
  if (!person || String(person['재직상태'] || '재직') === '전출') return null;

  cache.put('tok:' + tok, raw, SESSION_TTL_SEC);

  const managers = readObjects(ss, SHEETS.MANAGERS);
  const email = normEmail(person['이메일']);
  // 담당자 표: 이메일이 있으면 이메일로만, 이메일이 없으면 동명이인이 없을 때만 이름으로 맞춘다
  const myName = String(person['성명']).trim();
  const nameIsUnique = staffAll.filter(s => String(s['성명']).trim() === myName && String(s['재직상태'] || '재직') !== '전출').length <= 1;
  const mgr = managers.find(m => {
    const mEmail = normEmail(m['이메일']);
    if (mEmail) return !!email && mEmail === email;
    return nameIsUnique && String(m['성명']).trim() === myName;
  });
  const role = mgr ? (String(mgr['역할']).trim() === '관리자' ? 'admin' : 'manager') : 'user';
  const managedItems = mgr
    ? (String(mgr['담당항목']).trim() === '*' ? ['*'] : String(mgr['담당항목'] || '').split(',').map(x => x.trim()).filter(Boolean))
    : [];

  return { token: tok, person: person, role: role, isAdmin: role === 'admin', isManager: role === 'admin' || role === 'manager', managedItems: managedItems };
}

function handleLogout(token) {
  if (token) CacheService.getScriptCache().remove('tok:' + String(token).trim());
  return { ok: true };
}

// ============================================================================
// 4. 부트스트랩 (현황 · 기준 · 교내연수 · 제출기록 · 관리자 데이터)
// ============================================================================

function buildBootstrapPayload(ss, auth) {
  const cfg = getConfigMap(ss);
  const ay = Number(cfg['학년도'] || getCurrentAcademicYear());

  const allStandards = readObjects(ss, SHEETS.STANDARDS).map(s => ({
    id: s['항목ID'],
    label: s['약칭'],
    full: s['항목명'],
    cycle: s['주기'],
    basis: s['기준구분'] || '학년도',
    years: Number(s['누적년수'] || 1),
    deadline: s['기한'] || '',
    newDeadline: s['신규기한'] || '',
    target: s['대상'] || '전체',
    dept: s['담당부서'] || '',
    recommended: s['추천과정'] || '',
    keywords: String(s['키워드'] || '').split(',').map(k => k.trim()).filter(Boolean),
    enabled: String(s['사용'] || 'Y').toUpperCase() === 'Y'
  }));
  const activeStandards = allStandards.filter(s => s.enabled);

  const courseDict = readObjects(ss, SHEETS.DICT).map(d => ({
    key: d['정규화키'],
    title: d['과정명'],
    items: String(d['포함항목ID'] || '').split(',').map(x => x.trim()).filter(Boolean)
  }));

  const credits = readObjects(ss, SHEETS.CREDITS);
  const stdMap = {};
  activeStandards.forEach(s => { stdMap[s.id] = s; });

  function buildRecordsFor(person) {
    const recMap = {};
    const pEmail = normEmail(person['이메일']);
    const pName = String(person['성명']).trim();
    credits.forEach(c => {
      if (!isSamePerson(c, pEmail, pName)) return;
      const std = stdMap[c['항목ID']];
      if (!std) return;
      if (!isCreditValidForCurrentPeriod(c, std, ay)) {
        // 학기별 항목은 같은 학년도의 다른 학기 이수를 '절반'으로 보여 준다
        const d = creditDate(c);
        if (std.cycle === '학기별' && d && academicYearOf(d) === ay && !recMap[c['항목ID']]) {
          recMap[c['항목ID']] = { completed: false, partial: true, partLabel: semesterOf(d) + '학기', date: String(c['이수일'] || '') };
        }
        return;
      }
      recMap[c['항목ID']] = {
        completed: true,
        date: String(c['이수일'] || ''),
        certNo: String(c['이수번호'] || ''),
        method: String(c['방식'] || ''),
        fileId: String(c['파일ID'] || ''),
        subId: String(c['제출ID'] || '')
      };
    });
    return recMap;
  }

  const me = auth.person;
  const myEmail = normEmail(me['이메일']);
  const myName = String(me['성명']).trim();

  const allSubsRows = readObjects(ss, SHEETS.SUBMISSIONS);
  const myCredits = credits.filter(c => isSamePerson(c, myEmail, myName));
  // 제출한 이수증이 항목마다 이번 현황에 들어갔는지, 안 들어갔다면 왜인지
  function countedFor(r) {
    return String(r['매칭항목'] || '').split(',').filter(Boolean).map(id => {
      const std = stdMap[id];
      if (!std) return { id: id, ok: false, note: '지금 쓰지 않는 항목이에요' };
      const c = myCredits.find(x => String(x['제출ID']) === String(r['제출ID']) && String(x['항목ID']) === id);
      if (!c) return { id: id, ok: false, note: '나중에 낸 이수증으로 바뀌었어요' };
      const note = creditNotCountedReason(c, std, ay);
      return { id: id, ok: !note, note: note };
    });
  }
  const mySubmissions = allSubsRows
    .filter(r => isSamePerson(r, myEmail, myName))
    .map(r => ({
      counted: countedFor(r),
      id: r['제출ID'],
      submittedAt: r['제출시각'],
      courseName: r['과정명'],
      certNo: r['이수번호'],
      date: r['이수일'],
      method: r['인식방법'],
      matchedItems: String(r['매칭항목'] || '').split(',').filter(Boolean),
      fileId: r['파일ID'],
      status: r['상태']
    })).reverse();

  const sessions = readObjects(ss, SHEETS.SESSIONS).map(s => ({
    id: s['연수ID'],
    title: s['연수명'],
    date: s['실시일'],
    items: String(s['포함항목ID'] || '').split(',').map(x => x.trim()).filter(Boolean),
    code: String(s['코드'] || ''),
    open: String(s['열림'] || 'Y').toUpperCase() === 'Y'
  }));

  const mySignedIds = readObjects(ss, SHEETS.SIGNS)
    .filter(s => isSamePerson(s, myEmail, myName))
    .map(s => s['연수ID']);

  const userObj = {
    id: me['ID'],
    name: me['성명'],
    email: me['이메일'] || '',
    dept: me['부서'] || '',
    job: me['직종'] || '교사',
    hireDate: me['임용일'] || '',
    tags: me['태그'] || '',
    role: auth.role,
    managedItems: auth.managedItems,
    signedAt: me['서명시각'] || null,
    records: buildRecordsFor(me)
  };

  let staffPayload = [];
  let pendingPayload = [];
  let managersPayload = [];

  if (auth.isManager) {
    staffPayload = readObjects(ss, SHEETS.STAFF).map(s => ({
      id: s['ID'],
      name: s['성명'],
      email: s['이메일'] || '',
      dept: s['부서'] || '',
      job: s['직종'] || '교사',
      hireDate: s['임용일'] || '',
      tags: s['태그'] || '',
      status: s['재직상태'] || '재직',
      signedAt: s['서명시각'] || null,
      records: buildRecordsFor(s)
    }));

    const allSubs = allSubsRows;
    pendingPayload = readObjects(ss, SHEETS.PENDING).map(p => {
      const subIds = String(p['제출ID목록'] || '').split(',').filter(Boolean);
      const firstSub = allSubs.find(s => subIds.indexOf(s['제출ID']) !== -1);
      return {
        id: p['대기ID'],
        courseName: p['과정명'],
        normKey: p['정규화키'],
        sampleFileId: firstSub ? String(firstSub['파일ID'] || '') : '',
        submissions: String(p['제출자목록'] || '').split(',').map(x => x.trim()).filter(Boolean).map(t => ({ teacherName: t }))
      };
    });

    if (auth.isAdmin) {
      managersPayload = readObjects(ss, SHEETS.MANAGERS).map(m => ({
        email: m['이메일'], name: m['성명'], role: m['역할'], items: m['담당항목']
      }));
    }
  }

  return {
    academicYear: ay,
    schoolName: cfg['학교명'] || '숭의여자중학교',
    user: userObj,
    standards: activeStandards,
    allStandards: auth.isAdmin ? allStandards : activeStandards,
    courseDict: courseDict,
    mySubmissions: mySubmissions,
    // 교사에게는 서명 코드를 내려보내지 않는다 (코드를 알아야 서명할 수 있게)
    sessions: auth.isManager ? sessions : sessions.filter(s => s.open).map(s => Object.assign({}, s, { code: '' })),
    signedSessionIds: mySignedIds,
    staff: staffPayload,
    pendingCourses: pendingPayload,
    managers: managersPayload
  };
}

// 이수일 하나가 어느 학년도·학기에 속하는지
function creditDate(row) { return parseDateSafe(String(row['이수일'] || '').replace(/\./g, '-')); }
function academicYearOf(d) { return (d.getMonth() + 1) >= 3 ? d.getFullYear() : d.getFullYear() - 1; }
function semesterOf(d) { const m = d.getMonth() + 1; return (m >= 3 && m <= 8) ? 1 : 2; }

// 같은 기간 안에서는 새 이수증이 옛것을 바꾸고, 기간이 다르면(1학기·2학기 등) 따로 남긴다
function creditPeriodKey(std, d, fallbackAy) {
  if (!d) return 'AY' + fallbackAy;
  const ay = academicYearOf(d);
  if (!std) return 'AY' + ay;
  const years = Math.max(1, Number(std.years || 1));
  if (std.cycle === '3년 누적' || years > 1) return 'AY' + ay;
  if (std.cycle === '학기별') return 'AY' + ay + '-S' + semesterOf(d);
  if (std.cycle === '반기별') return 'Y' + d.getFullYear() + '-H' + (d.getMonth() < 6 ? 1 : 2);
  if (std.basis === '연도') return 'Y' + d.getFullYear();
  return 'AY' + ay;
}

function isCreditValidForCurrentPeriod(creditRow, std, currentAy) {
  return !creditNotCountedReason(creditRow, std, currentAy);
}

// 이번 현황에 들어가지 않는 이유 (들어가면 빈 문자열)
function creditNotCountedReason(creditRow, std, currentAy) {
  const d = creditDate(creditRow);
  // 이수일이 있으면 그 날짜로 학년도를 계산한다 (지난 학년도 이수증을 올해 제출해도 올해로 세지 않게)
  const recAy = d ? academicYearOf(d) : Number(creditRow['학년도'] || 0);
  const years = Math.max(1, Number(std.years || 1));
  if (std.cycle === '3년 누적' || years > 1) {
    return (recAy >= (currentAy - (years - 1)) && recAy <= currentAy) ? '' : recAy + '학년도 이수라 기간이 지났어요';
  }
  if (!d) return recAy === currentAy ? '' : recAy + '학년도 이수로 셈해요';
  const now = new Date();
  if (std.cycle === '학기별') {
    if (recAy !== currentAy) return recAy + '학년도 이수로 셈해요';
    const nowSem = semesterOf(now), recSem = semesterOf(d);
    return recSem === nowSem ? '' : recSem + '학기 이수라 ' + nowSem + '학기에 한 번 더 들어야 해요';
  }
  if (std.cycle === '반기별') {
    const h = d.getMonth() < 6 ? 1 : 2, nh = now.getMonth() < 6 ? 1 : 2;
    if (d.getFullYear() === now.getFullYear() && h === nh) return '';
    return d.getFullYear() + '년 ' + (h === 1 ? '상반기' : '하반기') + ' 이수로 셈해요';
  }
  if (std.basis === '연도') return d.getFullYear() === now.getFullYear() ? '' : d.getFullYear() + '년 이수로 셈해요';
  return recAy === currentAy ? '' : recAy + '학년도 이수로 셈해요';
}

// 이수 기준 항목을 한 번만 읽어 둔다 (요청 하나 안에서)
let STD_MAP_CACHE = null;
function getStandardMap(ss) {
  if (STD_MAP_CACHE) return STD_MAP_CACHE;
  const map = {};
  readObjects(ss, SHEETS.STANDARDS).forEach(s => {
    map[s['항목ID']] = { id: s['항목ID'], cycle: s['주기'], basis: s['기준구분'] || '학년도', years: Number(s['누적년수'] || 1) };
  });
  STD_MAP_CACHE = map;
  return map;
}

// 현황 시트(현황·미제출자)는 1분 뒤 한 번에 다시 만든다. 제출할 때마다 시트를 통째로 다시 쓰면 응답이 느려서.
function scheduleStatusRebuild() {
  const props = PropertiesService.getScriptProperties();
  props.setProperty('statusDirty', String(Date.now()));
  const pendingAt = Number(props.getProperty('statusTriggerAt') || 0);
  if (pendingAt && Date.now() - pendingAt < 10 * 60 * 1000) return;
  try {
    ScriptApp.newTrigger('runDeferredStatusRebuild').timeBased().after(60 * 1000).create();
    props.setProperty('statusTriggerAt', String(Date.now()));
  } catch (err) {
    rebuildStatusSheets();
    props.deleteProperty('statusDirty');
  }
}

function runDeferredStatusRebuild() {
  const props = PropertiesService.getScriptProperties();
  ScriptApp.getProjectTriggers().forEach(t => {
    if (t.getHandlerFunction() === 'runDeferredStatusRebuild') ScriptApp.deleteTrigger(t);
  });
  props.deleteProperty('statusTriggerAt');
  if (!props.getProperty('statusDirty')) return;
  props.deleteProperty('statusDirty');
  const lock = LockService.getScriptLock();
  try { lock.waitLock(30000); } catch (err) { scheduleStatusRebuild(); return; }
  try { rebuildStatusSheets(); } finally { lock.releaseLock(); }
}

// ============================================================================
// 5. 이수증 업로드 · 제출 · 열람 · 삭제
// ============================================================================

function handleInitUpload(ss, auth, req) {
  try {
    const cfg = getConfigMap(ss);
    const ay = Number(cfg['학년도'] || getCurrentAcademicYear());
    const rootFolder = getOrCreateRootFolder(ay, cfg['루트폴더ID']);
    const matched = Array.isArray(req.matchedItems) ? req.matchedItems : [];
    const targetFolder = resolvePrimaryFolder(ss, rootFolder, matched);

    const stdName = matched.length ? getStandardName(ss, matched[0]) : sanitizeFileName(req.courseName || '미분류');
    const fileName = [
      sanitizeFileName(auth.person['부서'] || '미지정'),
      sanitizeFileName(auth.person['성명']),
      sanitizeFileName(stdName),
      sanitizeFileName(req.date || formatDateDot(new Date()))
    ].join('_') + '.pdf';

    const res = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable', {
      method: 'post',
      contentType: 'application/json; charset=UTF-8',
      headers: {
        Authorization: 'Bearer ' + ScriptApp.getOAuthToken(),
        'X-Upload-Content-Type': 'application/pdf'
      },
      payload: JSON.stringify({ name: fileName, mimeType: 'application/pdf', parents: [targetFolder.getId()] }),
      muteHttpExceptions: true
    });
    const headers = res.getHeaders();
    const uploadUrl = headers['Location'] || headers['location'] || '';
    if (res.getResponseCode() === 200 && uploadUrl) {
      // 제출 때 이 파일이 맞는지 확인하려고 30분 동안 기억해 둔다
      CacheService.getScriptCache().put('upl:' + auth.token, JSON.stringify({ name: fileName, folderId: targetFolder.getId() }), SESSION_TTL_SEC);
      return { ok: true, uploadUrl: uploadUrl, fallback: false };
    }
    return { ok: true, fallback: true };
  } catch (err) {
    return { ok: true, fallback: true };
  }
}

function handleSubmitCert(ss, auth, req) {
  const courseName = String(req.courseName || '').trim();
  const certNo = String(req.certNo || '').trim();
  const date = String(req.date || formatDateDot(new Date())).trim();
  const method = String(req.method || 'PDF').trim();
  const redactMode = String(req.redactMode || '자동').trim();
  const requestedItems = Array.isArray(req.matchedItems) ? req.matchedItems.filter(Boolean) : [];
  const pdfBase64 = String(req.pdfBase64 || '').trim();
  const uploadedFileId = String(req.uploadedFileId || '').trim();

  if (!courseName) return { ok: false, error: '과정명을 입력해 주세요.' };
  if (!pdfBase64 && !uploadedFileId) return { ok: false, error: '가림 처리된 PDF 파일이 없습니다.' };

  if (certNo) {
    const normNo = certNo.replace(/\s+/g, '').toLowerCase();
    const dup = readObjects(ss, SHEETS.SUBMISSIONS).find(r =>
      String(r['이수번호'] || '').replace(/\s+/g, '').toLowerCase() === normNo && String(r['상태'] || '') !== '삭제'
    );
    if (dup) return { ok: false, error: '이미 등록된 이수번호입니다. (' + dup['과정명'] + ')' };
  }

  const cfg = getConfigMap(ss);
  const ay = Number(cfg['학년도'] || getCurrentAcademicYear());
  const rootFolder = getOrCreateRootFolder(ay, cfg['루트폴더ID']);
  const normKey = normalizeCourseKey(courseName);

  // 화면에서 고른(또는 자동으로 찾은) 항목을 그대로 쓴다. 비어 있을 때만 과정사전으로 찾는다.
  // (예전에는 사전에 걸리면 화면에서 고른 항목을 버려서, 학교폭력처럼 키워드로 찾은 항목이 빠졌다)
  const stdMapAll = getStandardMap(ss);
  const pickedItems = requestedItems.filter((id, i, arr) => stdMapAll[id] && arr.indexOf(id) === i);
  const finalItems = pickedItems.length ? pickedItems : matchCourseInSheet(ss, normKey).filter(id => stdMapAll[id]);

  const deptSafe = sanitizeFileName(auth.person['부서'] || '미지정');
  const nameSafe = sanitizeFileName(auth.person['성명']);
  const dateSafe = sanitizeFileName(date);

  let primaryFile = null;
  if (uploadedFileId) {
    primaryFile = verifyUploadedFile(auth, uploadedFileId);
    if (!primaryFile) return { ok: false, error: '올린 파일을 확인할 수 없습니다. 다시 제출해 주세요.' };
  }
  if (primaryFile) enforcePrivate(primaryFile);
  let primaryFileId = primaryFile ? primaryFile.getId() : '';
  const itemFileMap = {};

  if (finalItems.length > 0) {
    const byCourseRoot = getOrCreateSubFolder(rootFolder, '연수별');
    finalItems.forEach((itemId, idx) => {
      const stdName = sanitizeFileName(getStandardName(ss, itemId));
      const folder = getOrCreateSubFolder(byCourseRoot, stdName);
      const fileName = deptSafe + '_' + nameSafe + '_' + stdName + '_' + dateSafe + '.pdf';
      let savedFile;
      if (idx === 0 && primaryFile) {
        primaryFile.setName(fileName);
        savedFile = primaryFile;
      } else if (primaryFile) {
        savedFile = primaryFile.makeCopy(fileName, folder);
      } else {
        savedFile = folder.createFile(Utilities.newBlob(Utilities.base64Decode(pdfBase64), 'application/pdf', fileName));
        if (idx === 0) primaryFile = savedFile;
      }
      enforcePrivate(savedFile);
      itemFileMap[itemId] = savedFile.getId();
      if (idx === 0) primaryFileId = savedFile.getId();
    });
  } else {
    const uncatFolder = getOrCreateSubFolder(rootFolder, '미분류');
    const fileName = deptSafe + '_' + nameSafe + '_' + sanitizeFileName(courseName).slice(0, 28) + '_' + dateSafe + '.pdf';
    if (!primaryFile) primaryFile = uncatFolder.createFile(Utilities.newBlob(Utilities.base64Decode(pdfBase64), 'application/pdf', fileName));
    else primaryFile.setName(fileName);
    enforcePrivate(primaryFile);
    primaryFileId = primaryFile.getId();
  }

  const nowStr = formatKst(new Date());
  const subId = 'sub_' + Utilities.getUuid().replace(/-/g, '').slice(0, 10);
  const status = finalItems.length > 0 ? '반영완료' : '미분류';

  ss.getSheetByName(SHEETS.SUBMISSIONS).appendRow([
    subId, nowStr, ay, auth.person['성명'], auth.person['이메일'] || '', auth.person['부서'] || '',
    courseName, normKey, certNo, date, method, redactMode, finalItems.join(','), primaryFileId, status
  ]);

  if (finalItems.length > 0) {
    finalItems.forEach(itemId => {
      upsertCreditWithReplacement(ss, {
        ay: ay, name: auth.person['성명'], email: auth.person['이메일'] || '',
        itemId: itemId, date: date, certNo: certNo, method: method,
        subId: subId, fileId: itemFileMap[itemId] || primaryFileId, nowStr: nowStr
      });
    });
  } else {
    registerPendingCourse(ss, courseName, normKey, subId, auth.person['성명'], nowStr);
  }

  scheduleStatusRebuild();
  appendLog(ss, auth.person['이메일'] || auth.person['성명'], '이수증제출', courseName + ' (' + status + ')');
  return { ok: true, submissionId: subId, status: status, matchedItems: finalItems, bootstrap: buildBootstrapPayload(ss, auth) };
}

function handleDeleteSubmission(ss, auth, req) {
  const subId = String(req.submissionId || '').trim();
  const subSh = ss.getSheetByName(SHEETS.SUBMISSIONS);
  const target = readObjects(ss, SHEETS.SUBMISSIONS).find(r => String(r['제출ID']) === subId);
  if (!target) return { ok: false, error: '제출 기록을 찾을 수 없습니다.' };

  const isOwner = isSamePerson(target, normEmail(auth.person['이메일']), String(auth.person['성명']).trim());
  if (!isOwner && !auth.isManager) return { ok: false, error: '본인 기록만 삭제할 수 있습니다.' };

  if (target['파일ID']) {
    try { DriveApp.getFileById(target['파일ID']).setTrashed(true); } catch (ignore) {}
  }

  // 연결된 이수인정 행 및 복사 파일 삭제
  const crdSh = ss.getSheetByName(SHEETS.CREDITS);
  const crds = readObjects(ss, SHEETS.CREDITS).filter(c => String(c['제출ID']) === subId).reverse();
  crds.forEach(c => {
    if (c['파일ID']) { try { DriveApp.getFileById(c['파일ID']).setTrashed(true); } catch (ignore) {} }
    crdSh.deleteRow(c._row);
  });

  subSh.deleteRow(target._row);
  removeFromPending(ss, subId, String(target['성명'] || ''));
  scheduleStatusRebuild();
  appendLog(ss, auth.person['이메일'] || auth.person['성명'], '제출삭제', target['과정명']);
  return { ok: true, bootstrap: buildBootstrapPayload(ss, auth) };
}

function handleViewFile(ss, auth, req) {
  const fileId = String(req.fileId || '').trim();
  if (!fileId) return { ok: false, error: '파일 ID가 없습니다.' };

  if (!auth.isManager) {
    const myEmail = normEmail(auth.person['이메일']);
    const myName = String(auth.person['성명']).trim();
    const owns = readObjects(ss, SHEETS.SUBMISSIONS).some(r =>
      String(r['파일ID']) === fileId && isSamePerson(r, myEmail, myName)
    );
    if (!owns) return { ok: false, error: '열람 권한이 없습니다.' };
  }

  try {
    const blob = DriveApp.getFileById(fileId).getBlob();
    appendLog(ss, auth.person['이메일'] || auth.person['성명'], '파일열람', fileId);
    return { ok: true, base64: Utilities.base64Encode(blob.getBytes()), mimeType: blob.getContentType(), name: blob.getName() };
  } catch (err) {
    return { ok: false, error: '파일을 찾을 수 없습니다.' };
  }
}

function upsertCreditWithReplacement(ss, info) {
  const sh = ss.getSheetByName(SHEETS.CREDITS);
  const pEmail = normEmail(info.email);
  const std = getStandardMap(ss)[String(info.itemId)];
  const newKey = creditPeriodKey(std, creditDate({ '이수일': info.date }), info.ay);
  // 같은 사람·같은 항목·같은 기간(학기별이면 같은 학기)일 때만 바꾼다
  const existing = readObjects(ss, SHEETS.CREDITS).find(r =>
    String(r['항목ID']) === String(info.itemId) &&
    isSamePerson(r, pEmail, String(info.name).trim()) &&
    creditPeriodKey(std, creditDate(r), Number(r['학년도'] || 0)) === newKey
  );

  if (existing) {
    const oldFileId = String(existing['파일ID'] || '').trim();
    if (oldFileId && oldFileId !== info.fileId) {
      try { DriveApp.getFileById(oldFileId).setTrashed(true); } catch (ignore) {}
    }
    existing['이수일'] = info.date;
    existing['이수번호'] = info.certNo;
    existing['방식'] = info.method;
    existing['제출ID'] = info.subId;
    existing['파일ID'] = info.fileId;
    existing['갱신시각'] = info.nowStr;
    updateRowByIndex(sh, SHEETS.CREDITS, existing._row, existing);
  } else {
    sh.appendRow([
      'crd_' + Utilities.getUuid().replace(/-/g, '').slice(0, 10),
      info.ay, info.name, info.email, info.itemId,
      info.date, info.certNo, info.method, info.subId, info.fileId, info.nowStr
    ]);
  }
}

function registerPendingCourse(ss, courseName, normKey, subId, teacherName, nowStr) {
  const sh = ss.getSheetByName(SHEETS.PENDING);
  const existing = readObjects(ss, SHEETS.PENDING).find(r => String(r['정규화키']) === normKey);
  if (existing) {
    const ids = String(existing['제출ID목록'] || '').split(',').filter(Boolean);
    if (ids.indexOf(subId) === -1) ids.push(subId);
    const names = String(existing['제출자목록'] || '').split(',').filter(Boolean);
    if (names.indexOf(teacherName) === -1) names.push(teacherName);
    existing['제출ID목록'] = ids.join(',');
    existing['제출자목록'] = names.join(',');
    updateRowByIndex(sh, SHEETS.PENDING, existing._row, existing);
  } else {
    sh.appendRow(['pnd_' + Utilities.getUuid().replace(/-/g, '').slice(0, 8), courseName, normKey, subId, teacherName, nowStr]);
  }
}

// ============================================================================
// 6. 전자서명 & 교내 연수 (QR · 6자리 코드 · 서명부)
// ============================================================================

function handleSaveSignature(ss, auth, req) {
  const base64 = String(req.signatureBase64 || '').replace(/^data:image\/\w+;base64,/, '').trim();
  if (!base64) return { ok: false, error: '서명 데이터가 비어 있습니다.' };

  const cfg = getConfigMap(ss);
  const ay = Number(cfg['학년도'] || getCurrentAcademicYear());
  const signFolder = getOrCreateSubFolder(getOrCreateRootFolder(ay, cfg['루트폴더ID']), '서명');

  const oldFileId = String(auth.person['서명파일ID'] || '').trim();
  if (oldFileId) { try { DriveApp.getFileById(oldFileId).setTrashed(true); } catch (ignore) {} }

  const fileName = sanitizeFileName(auth.person['부서'] || '미지정') + '_' + sanitizeFileName(auth.person['성명']) + '_서명.png';
  const file = signFolder.createFile(Utilities.newBlob(Utilities.base64Decode(base64), 'image/png', fileName));
  enforcePrivate(file);

  const stamp = formatShortKst(new Date());
  auth.person['서명시각'] = stamp;
  auth.person['서명파일ID'] = file.getId();
  updateRowByIndex(ss.getSheetByName(SHEETS.STAFF), SHEETS.STAFF, auth.person._row, auth.person);
  appendLog(ss, auth.person['이메일'] || auth.person['성명'], '서명저장', stamp);
  return { ok: true, signedAt: stamp };
}

function handleSignInhouse(ss, auth, req) {
  const sessionId = String(req.sessionId || '').trim();
  const code = String(req.code || '').trim();
  const base64 = String(req.signatureBase64 || '').replace(/^data:image\/\w+;base64,/, '').trim();
  if (!base64) return { ok: false, error: '서명을 먼저 입력해 주세요.' };

  if (!/^\d{6}$/.test(code)) return { ok: false, error: '연수 담당자가 알려준 6자리 코드를 입력해 주세요.' };
  const sessions = readObjects(ss, SHEETS.SESSIONS);
  // 코드가 맞아야 서명할 수 있다 (연수에 오지 않은 사람이 목록만 보고 서명하지 못하게)
  const sess = sessions.find(s => String(s['코드']) === code && (!sessionId || String(s['연수ID']) === sessionId));
  if (!sess) return { ok: false, error: '코드가 맞지 않습니다. 담당자에게 코드를 다시 확인해 주세요.' };
  if (String(sess['열림'] || 'Y').toUpperCase() !== 'Y') return { ok: false, error: '서명 접수가 마감된 연수입니다.' };

  const myEmail = normEmail(auth.person['이메일']);
  const myName = String(auth.person['성명']).trim();
  const already = readObjects(ss, SHEETS.SIGNS).some(s =>
    String(s['연수ID']) === String(sess['연수ID']) &&
    isSamePerson(s, myEmail, myName)
  );
  if (already) return { ok: false, error: '이미 서명한 교내 연수입니다.' };

  const cfg = getConfigMap(ss);
  const ay = Number(cfg['학년도'] || getCurrentAcademicYear());
  const signFolder = getOrCreateSubFolder(getOrCreateRootFolder(ay, cfg['루트폴더ID']), '서명');
  const fileName = '교내_' + sess['코드'] + '_' + sanitizeFileName(myName) + '.png';
  const file = signFolder.createFile(Utilities.newBlob(Utilities.base64Decode(base64), 'image/png', fileName));
  enforcePrivate(file);

  const nowStr = formatKst(new Date());
  const stamp = formatShortKst(new Date());
  ss.getSheetByName(SHEETS.SIGNS).appendRow([
    'sgn_' + Utilities.getUuid().replace(/-/g, '').slice(0, 8),
    sess['연수ID'], myName, auth.person['이메일'] || '', auth.person['부서'] || '', stamp, file.getId()
  ]);

  auth.person['서명시각'] = stamp;
  auth.person['서명파일ID'] = file.getId();
  updateRowByIndex(ss.getSheetByName(SHEETS.STAFF), SHEETS.STAFF, auth.person._row, auth.person);

  const items = String(sess['포함항목ID'] || '').split(',').map(x => x.trim()).filter(Boolean);
  items.forEach(itemId => {
    upsertCreditWithReplacement(ss, {
      ay: ay, name: myName, email: auth.person['이메일'] || '',
      itemId: itemId, date: sess['실시일'] || formatDateDot(new Date()),
      certNo: '교내서명(' + sess['코드'] + ')', method: '교내서명',
      subId: sess['연수ID'], fileId: file.getId(), nowStr: nowStr
    });
  });

  scheduleStatusRebuild();
  appendLog(ss, auth.person['이메일'] || myName, '교내연수서명', sess['연수명']);
  return { ok: true, signedAt: stamp, bootstrap: buildBootstrapPayload(ss, auth) };
}

function handleCreateSession(ss, auth, req) {
  if (!auth.isManager) return { ok: false, error: '담당자 권한이 필요합니다.' };
  const title = String(req.title || '').trim();
  const date = String(req.date || formatDateDot(new Date())).trim();
  const items = Array.isArray(req.itemIds) ? req.itemIds.filter(Boolean) : [];
  if (!title || !items.length) return { ok: false, error: '연수명과 인정 항목을 입력해 주세요.' };

  const existingCodes = readObjects(ss, SHEETS.SESSIONS).map(s => String(s['코드']));
  let code = String(Math.floor(100000 + Math.random() * 900000));
  while (existingCodes.indexOf(code) !== -1) code = String(Math.floor(100000 + Math.random() * 900000));

  const id = 'ses_' + Utilities.getUuid().replace(/-/g, '').slice(0, 8);
  ss.getSheetByName(SHEETS.SESSIONS).appendRow([
    id, title, date, items.join(','), code, 'Y', auth.person['성명'], formatKst(new Date())
  ]);
  appendLog(ss, auth.person['성명'], '교내연수생성', title + ' (' + code + ')');
  return { ok: true, code: code, bootstrap: buildBootstrapPayload(ss, auth) };
}

function handleToggleSession(ss, auth, req) {
  if (!auth.isManager) return { ok: false, error: '담당자 권한이 필요합니다.' };
  const sh = ss.getSheetByName(SHEETS.SESSIONS);
  const target = readObjects(ss, SHEETS.SESSIONS).find(s => String(s['연수ID']) === String(req.sessionId));
  if (!target) return { ok: false, error: '교내 연수를 찾을 수 없습니다.' };
  target['열림'] = req.open ? 'Y' : 'N';
  updateRowByIndex(sh, SHEETS.SESSIONS, target._row, target);
  return { ok: true, bootstrap: buildBootstrapPayload(ss, auth) };
}

function handleGetSignSheet(ss, auth, req) {
  if (!auth.isManager) return { ok: false, error: '담당자 권한이 필요합니다.' };
  const sess = readObjects(ss, SHEETS.SESSIONS).find(s => String(s['연수ID']) === String(req.sessionId));
  if (!sess) return { ok: false, error: '교내 연수를 찾을 수 없습니다.' };

  const signs = readObjects(ss, SHEETS.SIGNS).filter(s => String(s['연수ID']) === String(sess['연수ID']));
  const signed = signs.map(s => {
    let dataUrl = '';
    if (s['서명파일ID']) {
      try {
        const b = DriveApp.getFileById(s['서명파일ID']).getBlob();
        dataUrl = 'data:' + b.getContentType() + ';base64,' + Utilities.base64Encode(b.getBytes());
      } catch (ignore) {}
    }
    return { name: s['성명'], dept: s['부서'], signedAt: s['서명시각'], signDataUrl: dataUrl };
  });

  const signedNames = signed.map(x => x.name);
  const unsigned = readObjects(ss, SHEETS.STAFF)
    .filter(s => String(s['재직상태'] || '재직') !== '전출' && signedNames.indexOf(String(s['성명']).trim()) === -1)
    .map(s => ({ name: s['성명'], dept: s['부서'] || '' }));

  return { ok: true, session: { title: sess['연수명'], date: sess['실시일'], code: sess['코드'] }, signed: signed, unsigned: unsigned };
}

// ============================================================================
// 7. 관리자 기능 (명단 · 개별 수정/PIN 초기화 · 담당자 · 기준 · 일괄 등록 · 매핑)
// ============================================================================

function handleSyncStaff(ss, auth, req) {
  if (!auth.isAdmin) return { ok: false, error: '관리자 권한이 필요합니다.' };
  const incoming = Array.isArray(req.rows) ? req.rows : [];
  if (!incoming.length) return { ok: false, error: '반영할 명단이 비어 있습니다.' };

  const sh = ss.getSheetByName(SHEETS.STAFF);
  const existing = readObjects(ss, SHEETS.STAFF);
  const matchedSet = {};
  const added = [];
  const updated = [];

  incoming.forEach(item => {
    const name = String(item.name || '').trim();
    if (!name) return;
    const email = normEmail(item.email);
    const dept = String(item.dept || '교무부').trim();
    const job = String(item.job || '교사').trim();
    const hireDate = String(item.hireDate || '').trim();

    let found = email ? existing.find(e => normEmail(e['이메일']) === email) : null;
    if (!found) found = existing.find(e => String(e['성명']).trim() === name);

    if (found) {
      matchedSet[found._row] = true;
      found['이메일'] = email || found['이메일'];
      found['부서'] = dept;
      found['직종'] = job;
      if (hireDate) found['임용일'] = hireDate;
      found['재직상태'] = '재직';
      if (!req.preview) updateRowByIndex(sh, SHEETS.STAFF, found._row, found);
      updated.push({ name: name, dept: dept });
    } else {
      const newId = 'stf_' + Utilities.getUuid().replace(/-/g, '').slice(0, 8);
      if (!req.preview) sh.appendRow([newId, name, email, dept, job, hireDate, '', '재직', '', 0, '', '', '']);
      added.push({ name: name, dept: dept });
    }
  });

  const left = [];
  existing.forEach(e => {
    if (!matchedSet[e._row] && String(e['재직상태'] || '재직') !== '전출') {
      e['재직상태'] = '전출';
      if (!req.preview) updateRowByIndex(sh, SHEETS.STAFF, e._row, e);
      left.push({ name: e['성명'], dept: e['부서'] || '' });
    }
  });

  if (!req.preview) {
    scheduleStatusRebuild();
    appendLog(ss, auth.person['성명'], '명단반영', '신규 ' + added.length + ', 변경 ' + updated.length + ', 전출 ' + left.length);
  }
  return { ok: true, preview: Boolean(req.preview), added: added, updated: updated, left: left, bootstrap: req.preview ? null : buildBootstrapPayload(ss, auth) };
}

function handleEditStaff(ss, auth, req) {
  if (!auth.isAdmin) return { ok: false, error: '관리자 권한이 필요합니다.' };
  const sh = ss.getSheetByName(SHEETS.STAFF);
  const staffRows = readObjects(ss, SHEETS.STAFF);
  // ID가 있으면 ID로만 찾는다 (동명이인의 PIN을 잘못 초기화하지 않도록). 이름은 한 명뿐일 때만.
  let target = req.id ? staffRows.find(s => String(s['ID']) === String(req.id)) : null;
  if (!target && !req.id) {
    const byName = staffRows.filter(s => String(s['성명']).trim() === String(req.name || '').trim());
    if (byName.length > 1) return { ok: false, error: '같은 이름이 여러 명입니다. 명단에 ID를 넣어 주세요.' };
    target = byName[0];
  }
  if (!target) return { ok: false, error: '교직원을 찾을 수 없습니다.' };

  if (req.dept !== undefined) target['부서'] = String(req.dept).trim();
  if (req.email !== undefined) target['이메일'] = normEmail(req.email);
  if (req.job !== undefined) target['직종'] = String(req.job).trim();
  if (req.status !== undefined) target['재직상태'] = String(req.status).trim();
  if (req.resetPin) { target['PIN해시'] = ''; target['PIN실패'] = 0; target['잠금시각'] = ''; }

  updateRowByIndex(sh, SHEETS.STAFF, target._row, target);
  scheduleStatusRebuild();
  appendLog(ss, auth.person['성명'], '교직원수정', target['성명'] + (req.resetPin ? ' (PIN 초기화)' : ''));
  return { ok: true, bootstrap: buildBootstrapPayload(ss, auth) };
}

function handleSaveManagers(ss, auth, req) {
  if (!auth.isAdmin) return { ok: false, error: '관리자 권한이 필요합니다.' };
  const list = Array.isArray(req.managers) ? req.managers.filter(m => m.email || m.name) : [];
  if (!list.some(m => m.role === '관리자')) return { ok: false, error: '관리자는 최소 1명 이상 필요합니다.' };

  const sh = ss.getSheetByName(SHEETS.MANAGERS);
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 4).clearContent();
  if (list.length) {
    sh.getRange(2, 1, list.length, 4).setValues(list.map(m => [
      normEmail(m.email), String(m.name || '').trim(), m.role === '관리자' ? '관리자' : '담당', m.role === '관리자' ? '*' : String(m.items || '').trim()
    ]));
  }
  appendLog(ss, auth.person['성명'], '담당자저장', list.length + '명');
  return { ok: true, bootstrap: buildBootstrapPayload(ss, auth) };
}

function handleSaveStandards(ss, auth, req) {
  if (!auth.isAdmin) return { ok: false, error: '관리자 권한이 필요합니다.' };
  const toggles = req.enabledMap || {};
  const sh = ss.getSheetByName(SHEETS.STANDARDS);
  readObjects(ss, SHEETS.STANDARDS).forEach(s => {
    if (toggles[s['항목ID']] !== undefined) {
      s['사용'] = toggles[s['항목ID']] ? 'Y' : 'N';
      updateRowByIndex(sh, SHEETS.STANDARDS, s._row, s);
    }
  });
  STD_MAP_CACHE = null;
  scheduleStatusRebuild();
  appendLog(ss, auth.person['성명'], '기준저장', '이수기준 사용 여부 갱신');
  return { ok: true, bootstrap: buildBootstrapPayload(ss, auth) };
}

function handleBatchInhouse(ss, auth, req) {
  if (!auth.isManager) return { ok: false, error: '담당자 권한이 필요합니다.' };
  const itemId = String(req.itemId || '').trim();
  const date = String(req.date || formatDateDot(new Date())).trim();
  const staffNames = Array.isArray(req.staffNames) ? req.staffNames : [];
  const staffIds = Array.isArray(req.staffIds) ? req.staffIds.map(String) : [];
  if (!itemId || (!staffNames.length && !staffIds.length)) return { ok: false, error: '항목과 참석자를 선택해 주세요.' };

  const cfg = getConfigMap(ss);
  const ay = Number(cfg['학년도'] || getCurrentAcademicYear());
  const nowStr = formatKst(new Date());
  const allStaff = readObjects(ss, SHEETS.STAFF);
  let count = 0;

  const active = allStaff.filter(s => String(s['재직상태'] || '재직') !== '전출');
  // ID로 보낸 경우 ID로, 예전 화면처럼 이름으로 보낸 경우 이름으로 찾는다
  const targets = staffIds.length
    ? active.filter(s => staffIds.indexOf(String(s['ID'])) !== -1)
    : staffNames.map(name => active.find(s => String(s['성명']).trim() === String(name).trim())).filter(Boolean);
  targets.forEach(person => {
    upsertCreditWithReplacement(ss, {
      ay: ay, name: person['성명'], email: person['이메일'] || '',
      itemId: itemId, date: date, certNo: '자체연수', method: '자체',
      subId: 'inhouse_' + Date.now(), fileId: '', nowStr: nowStr
    });
    count++;
  });

  scheduleStatusRebuild();
  appendLog(ss, auth.person['성명'], '자체연수등록', itemId + ' · ' + count + '명');
  return { ok: true, count: count, bootstrap: buildBootstrapPayload(ss, auth) };
}

function handleResolvePending(ss, auth, req) {
  if (!auth.isManager) return { ok: false, error: '담당자 권한이 필요합니다.' };
  const pendingId = String(req.pendingId || '').trim();
  const itemIds = Array.isArray(req.itemIds) ? req.itemIds.filter(Boolean) : [];
  const rememberRule = req.rememberRule !== false;
  if (!pendingId || !itemIds.length) return { ok: false, error: '연결할 항목을 1개 이상 선택해 주세요.' };

  const pendingSh = ss.getSheetByName(SHEETS.PENDING);
  const target = readObjects(ss, SHEETS.PENDING).find(p => String(p['대기ID']) === pendingId);
  if (!target) return { ok: false, error: '미분류 항목을 찾을 수 없습니다.' };

  const nowStr = formatKst(new Date());
  if (rememberRule) upsertCourseDict(ss, target['정규화키'], target['과정명'], itemIds, auth.person['성명'], nowStr);

  const cfg = getConfigMap(ss);
  const ay = Number(cfg['학년도'] || getCurrentAcademicYear());
  const byCourseRoot = getOrCreateSubFolder(getOrCreateRootFolder(ay, cfg['루트폴더ID']), '연수별');
  const subSh = ss.getSheetByName(SHEETS.SUBMISSIONS);
  const matchedSubs = readObjects(ss, SHEETS.SUBMISSIONS).filter(s => String(s['정규화키']) === String(target['정규화키']));

  matchedSubs.forEach(sub => {
    let srcFile = null;
    if (sub['파일ID']) { try { srcFile = DriveApp.getFileById(sub['파일ID']); } catch (ignore) {} }
    itemIds.forEach(itemId => {
      let copiedId = sub['파일ID'] || '';
      if (srcFile) {
        const stdName = sanitizeFileName(getStandardName(ss, itemId));
        const folder = getOrCreateSubFolder(byCourseRoot, stdName);
        const fileName = sanitizeFileName(sub['부서'] || '미지정') + '_' + sanitizeFileName(sub['성명']) + '_' + stdName + '_' + sanitizeFileName(sub['이수일']) + '.pdf';
        const copy = srcFile.makeCopy(fileName, folder);
        enforcePrivate(copy);
        copiedId = copy.getId();
      }
      upsertCreditWithReplacement(ss, {
        ay: Number(sub['학년도'] || ay), name: sub['성명'], email: sub['이메일'] || '',
        itemId: itemId, date: sub['이수일'], certNo: sub['이수번호'], method: '자동분류',
        subId: sub['제출ID'], fileId: copiedId, nowStr: nowStr
      });
    });
    sub['매칭항목'] = itemIds.join(',');
    sub['상태'] = '반영완료';
    updateRowByIndex(subSh, SHEETS.SUBMISSIONS, sub._row, sub);
  });

  pendingSh.deleteRow(target._row);
  scheduleStatusRebuild();
  appendLog(ss, auth.person['성명'], '미분류연결', target['과정명'] + ' -> ' + itemIds.join(','));
  return { ok: true, updatedCount: matchedSubs.length, bootstrap: buildBootstrapPayload(ss, auth) };
}

function handleAddCourseDict(ss, auth, req) {
  if (!auth.isManager) return { ok: false, error: '담당자 권한이 필요합니다.' };
  const title = String(req.title || '').trim();
  const itemIds = Array.isArray(req.itemIds) ? req.itemIds.filter(Boolean) : [];
  if (!title || !itemIds.length) return { ok: false, error: '과정명과 포함 항목을 입력해 주세요.' };
  upsertCourseDict(ss, normalizeCourseKey(title), title, itemIds, auth.person['성명'], formatKst(new Date()));
  return { ok: true, bootstrap: buildBootstrapPayload(ss, auth) };
}

function upsertCourseDict(ss, normKey, title, itemIds, actor, nowStr) {
  const sh = ss.getSheetByName(SHEETS.DICT);
  const existing = readObjects(ss, SHEETS.DICT).find(r => String(r['정규화키']) === normKey);
  if (existing) {
    existing['과정명'] = title;
    existing['포함항목ID'] = itemIds.join(',');
    existing['등록자'] = actor;
    existing['등록시각'] = nowStr;
    updateRowByIndex(sh, SHEETS.DICT, existing._row, existing);
  } else {
    sh.appendRow([normKey, title, itemIds.join(','), actor, nowStr]);
  }
}

// ============================================================================
// 8. 현황 · 미제출자 재생성 & 학년도 자동 갱신 트리거
// ============================================================================

function rebuildStatusSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const cfg = getConfigMap(ss);
  const ay = Number(cfg['학년도'] || getCurrentAcademicYear());

  const standards = readObjects(ss, SHEETS.STANDARDS)
    .filter(s => String(s['사용'] || 'Y').toUpperCase() === 'Y')
    .map(s => ({ id: s['항목ID'], label: s['약칭'], full: s['항목명'], cycle: s['주기'], basis: s['기준구분'] || '학년도', years: Number(s['누적년수'] || 1) }));

  const activeStaff = readObjects(ss, SHEETS.STAFF).filter(s => String(s['재직상태'] || '재직') !== '전출');
  const credits = readObjects(ss, SHEETS.CREDITS);

  const statusSh = ss.getSheetByName(SHEETS.STATUS);
  statusSh.clearContents();
  const statusHeaders = ['성명', '부서', '직종', '완료수', '완료율'].concat(standards.map(s => s.label));
  const statusRows = [statusHeaders];
  const incompleteMap = {};
  standards.forEach(s => { incompleteMap[s.id] = []; });

  activeStaff.forEach(person => {
    const pEmail = normEmail(person['이메일']);
    const pName = String(person['성명']).trim();
    const doneSet = {};
    credits.forEach(c => {
      if (!isSamePerson(c, pEmail, pName)) return;
      const std = standards.find(x => x.id === c['항목ID']);
      if (std && isCreditValidForCurrentPeriod(c, std, ay)) doneSet[std.id] = true;
    });
    const doneCount = Object.keys(doneSet).length;
    const pct = standards.length ? Math.round((doneCount / standards.length) * 100) + '%' : '0%';
    const row = [person['성명'], person['부서'] || '', person['직종'] || '', doneCount + '/' + standards.length, pct];
    standards.forEach(s => {
      if (doneSet[s.id]) row.push('●');
      else { row.push('○'); incompleteMap[s.id].push(person['성명'] + (person['부서'] ? '(' + person['부서'] + ')' : '')); }
    });
    statusRows.push(row);
  });

  statusSh.getRange(1, 1, statusRows.length, statusHeaders.length).setValues(statusRows);
  statusSh.getRange(1, 1, 1, statusHeaders.length).setFontWeight('bold');
  statusSh.setFrozenRows(1);

  const incSh = ss.getSheetByName(SHEETS.INCOMPLETE);
  incSh.clearContents();
  const incRows = [['항목ID', '연수명', '미제출인원', '미제출자명단']];
  standards.forEach(s => { incRows.push([s.id, s.full, incompleteMap[s.id].length, incompleteMap[s.id].join(', ')]); });
  incSh.getRange(1, 1, incRows.length, 4).setValues(incRows);
  incSh.getRange(1, 1, 1, 4).setFontWeight('bold');
  incSh.setFrozenRows(1);
}

function installTriggers() {
  ScriptApp.getProjectTriggers().forEach(t => {
    if (t.getHandlerFunction() === 'checkScheduledRollover') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('checkScheduledRollover').timeBased().everyDays(1).atHour(6).create();
  Logger.log('자동 갱신 트리거 설치 완료 (매일 06:00)');
}

function checkScheduledRollover() {
  const now = new Date();
  if (now.getMonth() + 1 === 3 && now.getDate() === 1) rolloverAcademicYear();
  else if (now.getMonth() + 1 === 1 && now.getDate() === 1) {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    setConfigValue(ss, '연도', String(now.getFullYear()));
    rebuildStatusSheets();
    appendLog(ss, '시스템', '연도갱신', now.getFullYear() + '년 연도 기준 리셋');
  }
}

function rolloverAcademicYear() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const cfg = getConfigMap(ss);
  const prevAy = Number(cfg['학년도'] || getCurrentAcademicYear());
  const targetAy = Math.max(getCurrentAcademicYear(), prevAy + 1);

  const archiveName = '보관_' + prevAy;
  if (!ss.getSheetByName(archiveName)) {
    const statusSh = ss.getSheetByName(SHEETS.STATUS);
    if (statusSh) statusSh.copyTo(ss).setName(archiveName);
  }

  const newRoot = getOrCreateRootFolder(targetAy, '');
  const byCourse = getOrCreateSubFolder(newRoot, '연수별');
  readObjects(ss, SHEETS.STANDARDS).forEach(s => getOrCreateSubFolder(byCourse, sanitizeFileName(s['항목명'])));
  getOrCreateSubFolder(newRoot, '서명');
  getOrCreateSubFolder(newRoot, '미분류');

  setConfigValue(ss, '학년도', String(targetAy));
  setConfigValue(ss, '루트폴더ID', newRoot.getId());

  const staffSh = ss.getSheetByName(SHEETS.STAFF);
  readObjects(ss, SHEETS.STAFF).forEach(s => {
    if (s['서명시각'] || s['서명파일ID']) {
      s['서명시각'] = ''; s['서명파일ID'] = '';
      updateRowByIndex(staffSh, SHEETS.STAFF, s._row, s);
    }
  });

  rebuildStatusSheets();
  appendLog(ss, '시스템', '학년도마감', prevAy + ' -> ' + targetAy);
}

// ============================================================================
// 9. 유틸리티
// ============================================================================

function getConfigMap(ss) {
  const sh = ss.getSheetByName(SHEETS.CONFIG);
  const map = {};
  if (!sh || sh.getLastRow() < 2) return map;
  sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach(r => {
    const k = String(r[0] || '').trim();
    if (k) map[k] = String(r[1] === undefined || r[1] === null ? '' : r[1]).trim();
  });
  return map;
}

function setConfigValue(ss, key, val) {
  const sh = ss.getSheetByName(SHEETS.CONFIG);
  const rows = sh.getLastRow() >= 2 ? sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues() : [];
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][0]).trim() === key) { sh.getRange(i + 2, 2).setValue(val); return; }
  }
  sh.appendRow([key, val]);
}

function readObjects(ss, sheetName) {
  const sh = ss.getSheetByName(sheetName);
  if (!sh || sh.getLastRow() < 2) return [];
  const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(h => String(h || '').trim());
  const values = sh.getRange(2, 1, sh.getLastRow() - 1, headers.length).getValues();
  const list = [];
  values.forEach((row, idx) => {
    if (!row.some(c => String(c || '').trim() !== '')) return;
    const obj = { _row: idx + 2 };
    headers.forEach((h, colIdx) => {
      let v = row[colIdx];
      if (v instanceof Date) v = Utilities.formatDate(v, 'Asia/Seoul', 'yyyy.MM.dd');
      obj[h] = v === undefined || v === null ? '' : v;
    });
    list.push(obj);
  });
  return list;
}

function updateRowByIndex(sh, sheetName, rowIndex, obj) {
  const headers = SCHEMAS[sheetName];
  sh.getRange(rowIndex, 1, 1, headers.length).setValues([headers.map(h => (obj[h] !== undefined ? obj[h] : ''))]);
}

function appendLog(ss, actor, action, detail) {
  const sh = ss.getSheetByName(SHEETS.LOGS);
  if (sh) sh.appendRow([formatKst(new Date()), actor, action, detail]);
}

function getOrCreateRootFolder(ay, existingId) {
  if (existingId) {
    try { const f = DriveApp.getFolderById(existingId); if (!f.isTrashed()) return f; } catch (ignore) {}
  }
  const name = '이수증수합_' + ay;
  const iter = DriveApp.getFoldersByName(name);
  const folder = iter.hasNext() ? iter.next() : DriveApp.createFolder(name);
  enforcePrivate(folder);
  return folder;
}

function getOrCreateSubFolder(parent, name) {
  const iter = parent.getFoldersByName(name);
  const folder = iter.hasNext() ? iter.next() : parent.createFolder(name);
  enforcePrivate(folder);
  return folder;
}

function resolvePrimaryFolder(ss, rootFolder, matchedItems) {
  if (matchedItems && matchedItems.length) {
    return getOrCreateSubFolder(getOrCreateSubFolder(rootFolder, '연수별'), sanitizeFileName(getStandardName(ss, matchedItems[0])));
  }
  return getOrCreateSubFolder(rootFolder, '미분류');
}

function getStandardName(ss, itemId) {
  const found = readObjects(ss, SHEETS.STANDARDS).find(s => String(s['항목ID']) === String(itemId));
  return found ? String(found['항목명']) : String(itemId);
}

function matchCourseInSheet(ss, normKey) {
  if (!normKey) return [];
  const dict = readObjects(ss, SHEETS.DICT);
  for (let i = 0; i < dict.length; i++) {
    const k = String(dict[i]['정규화키'] || '');
    // 짧은 과정명이 긴 사전 키에 우연히 걸리지 않도록 역방향 포함은 6자 이상일 때만
    if (k && (normKey.indexOf(k) !== -1 || (normKey.length >= 6 && k.indexOf(normKey) !== -1))) {
      return String(dict[i]['포함항목ID'] || '').split(',').map(x => x.trim()).filter(Boolean);
    }
  }
  return [];
}

// 같은 사람인지: 둘 다 이메일이 있으면 이메일로, 아니면 이름으로 (학교 계정 이메일을 넣어 두면 동명이인도 구분됨)
function isSamePerson(row, email, name) {
  const rEmail = normEmail(row['이메일']);
  if (email && rEmail) return rEmail === email;
  return String(row['성명'] || '').trim() === String(name || '').trim();
}

// 업로드 시작 때 기억해 둔 파일과 이름·폴더가 같고, 최근에 만든 파일인지 확인
function verifyUploadedFile(auth, fileId) {
  try {
    const cache = CacheService.getScriptCache();
    const raw = cache.get('upl:' + auth.token);
    if (!raw) return null;
    const expect = JSON.parse(raw);
    const file = DriveApp.getFileById(fileId);
    if (file.getName() !== expect.name) return null;
    if (Date.now() - file.getDateCreated().getTime() > SESSION_TTL_SEC * 1000) return null;
    const parents = file.getParents();
    let inFolder = false;
    while (parents.hasNext()) { if (parents.next().getId() === expect.folderId) { inFolder = true; break; } }
    if (!inFolder) return null;
    cache.remove('upl:' + auth.token);
    return file;
  } catch (err) {
    return null;
  }
}

// 제출을 지우면 확인대기(미분류) 목록에서도 빼고, 비면 행을 지운다
function removeFromPending(ss, subId, teacherName) {
  const sh = ss.getSheetByName(SHEETS.PENDING);
  const subs = readObjects(ss, SHEETS.SUBMISSIONS);
  readObjects(ss, SHEETS.PENDING).reverse().forEach(p => {
    const ids = String(p['제출ID목록'] || '').split(',').filter(Boolean);
    if (ids.indexOf(subId) === -1) return;
    const restIds = ids.filter(x => x !== subId);
    if (!restIds.length) { sh.deleteRow(p._row); return; }
    const stillSubmits = subs.some(r => restIds.indexOf(String(r['제출ID'])) !== -1 && String(r['성명']).trim() === teacherName.trim());
    p['제출ID목록'] = restIds.join(',');
    if (!stillSubmits) p['제출자목록'] = String(p['제출자목록'] || '').split(',').filter(n => n.trim() && n.trim() !== teacherName.trim()).join(',');
    updateRowByIndex(sh, SHEETS.PENDING, p._row, p);
  });
}

function enforcePrivate(item) { try { item.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE); } catch (ignore) {} }
function normalizeCourseKey(str) { return String(str || '').replace(/\([^)]*\)/g, '').replace(/\[[^\]]*\]/g, '').replace(/20\d{2}/g, '').replace(/[^가-힣a-zA-Z0-9]/g, '').toLowerCase(); }
function sanitizeFileName(str) { return String(str || '').replace(/[\\/:*?"<>|\s]+/g, '_').replace(/^_+|_+$/g, '') || '미지정'; }
function normEmail(v) { return String(v || '').trim().toLowerCase(); }
function sha256Hex(text) { return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8).map(b => ('0' + ((b + 256) % 256).toString(16)).slice(-2)).join(''); }
function getCurrentAcademicYear() { const n = new Date(); return (n.getMonth() + 1) >= 3 ? n.getFullYear() : n.getFullYear() - 1; }
function formatKst(d) { return Utilities.formatDate(d, 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss'); }
function formatShortKst(d) { return Utilities.formatDate(d, 'Asia/Seoul', 'MM.dd HH:mm'); }
function formatDateDot(d) { return Utilities.formatDate(d, 'Asia/Seoul', 'yyyy.MM.dd'); }
function parseDateSafe(str) { const m = String(str || '').match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/); return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null; }
