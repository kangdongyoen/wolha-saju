/*
 * 월하사주 — 만세력 계산 엔진 (pure JS, no dependencies)
 * ---------------------------------------------------------------
 * - 양력/음력(윤달) 변환: 한국천문연구원 기준 음양력 데이터 (korean_lunar_calendar, MIT) — js/data-lunar.js
 * - 24절기(12節) 절입 시각: 천문 계산 (lunar_python, MIT)을 KST(UTC+9)로 변환 — js/data-terms.js
 * - 연주는 입춘 절입시각, 월주는 12절 절입시각 기준
 * - 일주·시주는 자시(23:00)부터 다음 날 일주로 보는 한국 표준 만세력 관법
 * - 1987~1988년 한국 서머타임 기간 출생은 표준시로 1시간 보정
 *
 * Exposes: window.ManSe
 */
(function (root) {
  'use strict';

  var GAN_HANZI = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
  var GAN_HANGUL = ['갑', '을', '병', '정', '무', '기', '경', '신', '임', '계'];
  var ZHI_HANZI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
  var ZHI_HANGUL = ['자', '축', '인', '묘', '진', '사', '오', '미', '신', '유', '술', '해'];
  var ZHI_ANIMAL = ['쥐', '소', '호랑이', '토끼', '용', '뱀', '말', '양', '원숭이', '닭', '개', '돼지'];

  var ELEM_HANZI = ['木', '火', '土', '金', '水'];
  var ELEM_HANGUL = ['목', '화', '토', '금', '수'];
  // 천간 오행: 甲乙 木, 丙丁 火, 戊己 土, 庚辛 金, 壬癸 水
  var GAN_ELEM = [0, 0, 1, 1, 2, 2, 3, 3, 4, 4];
  // 지지 오행: 子水 丑土 寅木 卯木 辰土 巳火 午火 未土 申金 酉金 戌土 亥水
  var ZHI_ELEM = [4, 2, 0, 0, 2, 1, 1, 2, 3, 3, 2, 4];
  // 지지 본기(정기): 子癸 丑己 寅甲 卯乙 辰戊 巳丙 午丁 未己 申庚 酉辛 戌戊 亥壬
  var ZHI_BONGI = [9, 5, 0, 1, 4, 2, 3, 5, 6, 7, 4, 8];

  var TEN_GODS = {
    '비견': { ko: '비견', hanja: '比肩', cue: '자립·동료·경쟁' },
    '겁재': { ko: '겁재', hanja: '劫財', cue: '추진·과감·재물 경쟁' },
    '식신': { ko: '식신', hanja: '食神', cue: '표현·재능·여유' },
    '상관': { ko: '상관', hanja: '傷官', cue: '재기·표현·개혁' },
    '편재': { ko: '편재', hanja: '偏財', cue: '사업·활동·큰 재물' },
    '정재': { ko: '정재', hanja: '正財', cue: '안정 재물·성실·관리' },
    '편관': { ko: '편관', hanja: '偏官', cue: '도전·압박·결단' },
    '정관': { ko: '정관', hanja: '正官', cue: '명예·조직·책임' },
    '편인': { ko: '편인', hanja: '偏印', cue: '직관·예술·비주류' },
    '정인': { ko: '정인', hanja: '正印', cue: '학문·자격·보호' }
  };

  // 2027 정미(丁未)년 세운
  var SEWOON_2027 = { year: 2027, gan: 3, zhi: 7, hanja: '丁未', hangul: '정미', animal: '양' };

  var LUNAR = (typeof root !== 'undefined' && root.SAJU_LUNAR) ? root.SAJU_LUNAR : null;

  // ---------------------------------------------------------------- utils
  function mod(n, m) { return ((n % m) + m) % m; }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function utcDayNum(y, m, d) { return Math.floor(Date.UTC(y, m - 1, d) / 86400000); }

  // ------------------------------------------------- Korean lunar table
  // Port of korean_lunar_calendar (KASI-based data, years 1000–2050).
  var _cumL = null, _cumS = null;

  function lunarData(y) {
    if (!LUNAR) throw new Error('음양력 데이터가 로드되지 않았습니다.');
    return LUNAR.data[y - LUNAR.baseYear];
  }
  function lunarLeapMonth(y) { return (lunarData(y) >> 12) & 0x0f; }
  function lunarMonthDays(y, m, isLeap) {
    var ld = lunarData(y);
    if (isLeap && lunarLeapMonth(y) === m) return ((ld >> 16) & 1) ? 30 : 29;
    return ((ld >> (12 - m)) & 1) ? 30 : 29;
  }
  function lunarYearDays(y) { return (lunarData(y) >> 17) & 0x1ff; }
  function solarLeapYear(y) { return ((lunarData(y) >> 30) & 1) ? 1 : 0; }
  function solarMonthDays(y, m) {
    if (m === 2) return solarLeapYear(y) ? 29 : 28;
    return [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
  }
  function solarYearDays(y) { return solarLeapYear(y) ? 366 : 365; }

  function ensureCum() {
    if (_cumL) return;
    var base = LUNAR.baseYear, maxY = LUNAR.maxYear;
    _cumL = new Array(maxY + 2); _cumS = new Array(maxY + 2);
    _cumL[base] = 0; _cumS[base] = 0;
    for (var y = base; y <= maxY; y++) {
      _cumL[y + 1] = _cumL[y] + lunarYearDays(y);
      _cumS[y + 1] = _cumS[y] + solarYearDays(y);
    }
  }
  function cumLunarBefore(y) { ensureCum(); return _cumL[y] || 0; }
  function cumSolarBefore(y) { ensureCum(); return _cumS[y] || 0; }

  function lunarMonthsBefore(y, uptoMonth) {
    var days = 0;
    for (var m = 1; m <= uptoMonth; m++) days += lunarMonthDays(y, m, false);
    var lp = lunarLeapMonth(y);
    if (lp > 0 && lp <= uptoMonth) days += lunarMonthDays(y, lp, true);
    return days;
  }
  function solarAbsDays(y, m, d) {
    var days = 0;
    for (var mm = 1; mm < m; mm++) days += solarMonthDays(y, mm);
    return cumSolarBefore(y) + days + d - 43;
  }
  function lunarAbsDays(y, m, d, isLeap) {
    var v = cumLunarBefore(y) + lunarMonthsBefore(y, m - 1) + d;
    if (isLeap) v += lunarMonthDays(y, m, false);
    return v;
  }

  function isLunarLeapYearMonth(y, m) { return lunarLeapMonth(y) === m; }

  function solarToLunar(sy, sm, sd) {
    if (sy < LUNAR.baseYear || sy > LUNAR.maxYear) throw new Error('지원 범위(1900~2050년)를 벗어났습니다.');
    var abs = solarAbsDays(sy, sm, sd);
    var ly = (abs >= lunarAbsDays(sy, 1, 1, false)) ? sy : sy - 1;
    var lm = 0, ld = 0, leap = false;
    for (var m = 12; m >= 1; m--) {
      if (abs >= lunarAbsDays(ly, m, 1, false)) {
        lm = m;
        if (lunarLeapMonth(ly) === m) leap = abs >= lunarAbsDays(ly, m, 1, true);
        ld = abs - lunarAbsDays(ly, lm, 1, leap) + 1;
        break;
      }
    }
    return { y: ly, m: lm, d: ld, leap: leap };
  }

  function lunarToSolar(ly, lm, ld, isLeap) {
    if (ly < LUNAR.baseYear || ly > LUNAR.maxYear) throw new Error('음력 지원 범위(1900~2050년)를 벗어났습니다.');
    if (lm < 1 || lm > 12 || ld < 1) throw new Error('음력 날짜가 올바르지 않습니다.');
    if (isLeap && lunarLeapMonth(ly) !== lm) throw new Error(ly + '년 음력 ' + lm + '월은 윤달이 아닙니다.');
    var maxDay = lunarMonthDays(ly, lm, isLeap);
    if (ld > maxDay) throw new Error(ly + '년 음력 ' + (isLeap ? '윤' : '') + lm + '월에는 ' + maxDay + '일까지 있습니다.');
    var abs = lunarAbsDays(ly, lm, ld, isLeap);
    var sy = (abs < solarAbsDays(ly + 1, 1, 1)) ? ly : ly + 1;
    var sm = 0, sd = 0;
    for (var m = 12; m >= 1; m--) {
      if (abs >= solarAbsDays(sy, m, 1)) {
        sm = m;
        sd = abs - solarAbsDays(sy, m, 1) + 1;
        break;
      }
    }
    return { y: sy, m: sm, d: sd };
  }

  // -------------------------------------------------- solar terms (12節)
  var _termsCache = {};
  var TERMS_MIN = (typeof root !== 'undefined' && root.SAJU_TERMS_YEAR_MIN) ? root.SAJU_TERMS_YEAR_MIN : 1899;
  var TERMS_MAX = (typeof root !== 'undefined' && root.SAJU_TERMS_YEAR_MAX) ? root.SAJU_TERMS_YEAR_MAX : 2051;
  var TERMS_RAW = (typeof root !== 'undefined' && root.SAJU_TERMS_RAW) ? root.SAJU_TERMS_RAW : '';

  function termsForYear(y) {
    if (_termsCache[y]) return _termsCache[y];
    if (y < TERMS_MIN || y > TERMS_MAX) throw new Error('절기 데이터 범위를 벗어났습니다: ' + y);
    var idx = y - TERMS_MIN;
    var rows = TERMS_RAW.split(',');
    var row = rows[idx];
    var body = row.slice(5); // skip "YYYY:"
    var out = [];
    for (var i = 0; i < 12; i++) {
      var s = body.substr(i * 10, 10);
      var mm = parseInt(s.substr(0, 2), 10), dd = parseInt(s.substr(2, 2), 10);
      var hh = parseInt(s.substr(4, 2), 10), mi = parseInt(s.substr(6, 2), 10), ss = parseInt(s.substr(8, 2), 10);
      out.push({ idx: i, sec: Date.UTC(y, mm - 1, dd, hh, mi, ss) / 1000, mm: mm, dd: dd, hh: hh, mi: mi, ss: ss });
    }
    _termsCache[y] = out;
    return out;
  }

  // Korean summer time (1987~1988) — clock was UTC+10 during these windows.
  function kstDstOffset(y, m, d, h, mi) {
    if (y !== 1987 && y !== 1988) return 0;
    var start = (y === 1987) ? Date.UTC(1987, 4, 10, 2, 0) : Date.UTC(1988, 4, 8, 2, 0);
    var end = (y === 1987) ? Date.UTC(1987, 9, 11, 3, 0) : Date.UTC(1988, 9, 9, 3, 0);
    var t = Date.UTC(y, m - 1, d, h, mi);
    return (t >= start && t < end) ? 60 : 0;
  }

  // ------------------------------------------------------ pillars
  function tenGod(dayGan, targetGan) {
    var de = GAN_ELEM[dayGan], te = GAN_ELEM[targetGan];
    var diff = mod(te - de, 5);
    var same = (dayGan % 2) === (targetGan % 2);
    if (diff === 0) return same ? '비견' : '겁재';
    if (diff === 1) return same ? '식신' : '상관';
    if (diff === 2) return same ? '편재' : '정재';
    if (diff === 3) return same ? '편관' : '정관';
    return same ? '편인' : '정인';
  }

  function makePillar(gan, zhi) {
    return {
      gan: gan, zhi: zhi,
      ganHanzi: GAN_HANZI[gan], zhiHanzi: ZHI_HANZI[zhi],
      ganHangul: GAN_HANGUL[gan], zhiHangul: ZHI_HANGUL[zhi],
      hanja: GAN_HANZI[gan] + ZHI_HANZI[zhi],
      hangul: GAN_HANGUL[gan] + ZHI_HANGUL[zhi],
      ganElem: GAN_ELEM[gan], zhiElem: ZHI_ELEM[zhi],
      animal: ZHI_ANIMAL[zhi]
    };
  }

  // 2027 정미년 vs natal relations
  var HAP_STEM = { 0: 5, 5: 0, 1: 6, 6: 1, 2: 7, 7: 2, 3: 8, 8: 3, 4: 9, 9: 4 };
  var CHUNG_STEM = { 0: 6, 6: 0, 1: 7, 7: 1, 2: 8, 8: 2, 3: 9, 9: 3 };
  var YUKHAP = { 0: 1, 1: 0, 2: 11, 11: 2, 3: 10, 10: 3, 4: 9, 9: 4, 5: 8, 8: 5, 6: 7, 7: 6 };

  function relations2027(pillars, timeKnown) {
    var out = [];
    var swGan = SEWOON_2027.gan, swZhi = SEWOON_2027.zhi;
    var stemPos = [['년간', 'year'], ['월간', 'month'], ['일간', 'day']];
    if (timeKnown) stemPos.push(['시간', 'hour']);
    var branchPos = [['년지', 'year'], ['월지', 'month'], ['일지', 'day']];
    if (timeKnown) branchPos.push(['시지', 'hour']);

    stemPos.forEach(function (sp) {
      if (!pillars[sp[1]]) return;
      var g = pillars[sp[1]].gan;
      if (g === swGan) {
        out.push({ kind: '동일', pillar: sp[0], text: '丁(정화)와 같은 ' + GAN_HANZI[g] + ' — 같은 기운이 겹쳐 의욕과 주관이 강해지는 해', short: '천간 동기' });
      } else if (HAP_STEM[swGan] === g) {
        out.push({ kind: '합', pillar: sp[0], text: sp[0] + ' ' + GAN_HANZI[g] + '(' + GAN_HANGUL[g] + ')' + josaPart(GAN_HANGUL[g], '과', '와') + ' 丁이 합(丁壬合木) — 인연·협력·계약이 생기는 결합', short: '丁壬합' });
      } else if (CHUNG_STEM[swGan] === g) {
        out.push({ kind: '충', pillar: sp[0], text: sp[0] + ' ' + GAN_HANZI[g] + '(' + GAN_HANGUL[g] + ')' + josaPart(GAN_HANGUL[g], '과', '와') + ' 丁이 충(丁癸沖) — 생각과 계획이 갑자기 바뀌고 말다툼이 생기기 쉬움', short: '丁癸충' });
      }
    });

    var natalZhi = {};
    branchPos.forEach(function (bp) { if (pillars[bp[1]]) natalZhi[bp[1]] = pillars[bp[1]].zhi; });

    branchPos.forEach(function (bp) {
      if (!pillars[bp[1]]) return;
      var z = pillars[bp[1]].zhi;
      var zn = ZHI_HANZI[z];
      if (YUKHAP[swZhi] === z) {
        out.push({ kind: '합', pillar: bp[0], text: bp[0] + ' ' + zn + '(' + ZHI_HANGUL[z] + ')' + josaPart(ZHI_HANGUL[z], '과', '와') + ' 未가 육합(' + zn + '未合) — 인간관계·계약·연애에 결합운', short: zn + '未 육합' });
      }
      if (mod(z + 6, 12) === swZhi) {
        out.push({ kind: '충', pillar: bp[0], text: bp[0] + ' ' + zn + '(' + ZHI_HANGUL[z] + ')' + josaPart(ZHI_HANGUL[z], '과', '와') + ' 未가 충(' + zn + '未沖) — 이동·변화·갈등이 크니 말과 계약서를 조심', short: zn + '未충' });
      }
      if (z === 11 || z === 3) {
        var complete = natalZhi.year === 11 || natalZhi.month === 11 || natalZhi.day === 11 || natalZhi.hour === 11;
        var hasMao = natalZhi.year === 3 || natalZhi.month === 3 || natalZhi.day === 3 || natalZhi.hour === 3;
        if (hasMao && complete) {
          out.push({ kind: '합', pillar: bp[0], text: bp[0] + ' ' + zn + '(' + ZHI_HANGUL[z] + ')' + josaPart(ZHI_HANGUL[z], '과', '와') + ' 未가 亥卯未 삼합 목국(木局)을 이룸 — 목표 실현과 성장의 큰 흐름', short: '亥卯未 삼합' });
        } else {
          out.push({ kind: '합', pillar: bp[0], text: bp[0] + ' ' + zn + '(' + ZHI_HANGUL[z] + ')' + josaPart(ZHI_HANGUL[z], '과', '와') + ' 未가 반합(亥卯未 木局의 일부) — 인연과 협업의 기운이 열림', short: zn + '未 반합' });
        }
      }
      if (z === 1) {
        out.push({ kind: '형', pillar: bp[0], text: bp[0] + ' 丑(축)' + josaPart('축', '과', '와') + ' 未가 형(丑未刑) — 고집·구설·소송수를 조심하고 문서를 꼼꼼히', short: '丑未형' });
      }
      if (z === 10) {
        out.push({ kind: '형', pillar: bp[0], text: bp[0] + ' 戌(술)' + josaPart('술', '과', '와') + ' 未가 형(戌未刑) — 급한 성질과 구설을 다스리며 건강을 살펴라', short: '戌未형' });
        out.push({ kind: '파', pillar: bp[0], text: bp[0] + ' 戌(술)' + josaPart('술', '과', '와') + ' 未가 파(未戌破) — 약속·협의가 깨지지 않게 서류를 다시 확인', short: '未戌파' });
      }
      if (z === 0) {
        out.push({ kind: '해', pillar: bp[0], text: bp[0] + ' 子(자)' + josaPart('자', '과', '와') + ' 未가 해(子未害) — 가까운 사람과 오해가 생길 수 있어 대화로 풀어라', short: '子未해' });
      }
      if (z === 7) {
        out.push({ kind: '동일', pillar: bp[0], text: bp[0] + ' 未(미)가 세운 未와 겹침(伏吟) — 같은 일이 반복·심화되며 토 기운이 강해짐', short: '未未 복음' });
      }
    });

    // 丑戌未 삼형 completion
    var hasChou = Object.keys(natalZhi).some(function (k) { return natalZhi[k] === 1; });
    var hasSul = Object.keys(natalZhi).some(function (k) { return natalZhi[k] === 10; });
    if (hasChou && hasSul) {
      out.push({ kind: '형', pillar: '원국', text: '원국에 丑과 戌이 있어 세운 未까지 丑戌未 삼형을 완성 — 큰 변동과 구설을 조심', short: '丑戌未 삼형' });
    }
    return out;
  }

  // ----------------------------------------------------- main entry
  function getSaju(input) {
    if (!LUNAR) throw new Error('음양력 데이터가 로드되지 않았습니다.');
    var cal = input.calendar === 'lunar' ? 'lunar' : 'solar';
    var y = parseInt(input.y, 10), m = parseInt(input.m, 10), d = parseInt(input.d, 10);
    var timeKnown = !!input.timeKnown && input.hour !== null && input.hour !== undefined && input.hour !== '';
    var h = timeKnown ? parseInt(input.hour, 10) : 12;
    var mi = timeKnown ? parseInt(input.minute || 0, 10) : 0;
    if (!y || !m || !d) throw new Error('생년월일을 모두 입력해 주세요.');
    if (m < 1 || m > 12 || d < 1 || d > 31) throw new Error('생년월일이 올바르지 않습니다.');
    if (timeKnown && (h < 0 || h > 23 || mi < 0 || mi > 59)) throw new Error('출생 시간이 올바르지 않습니다.');

    var solar, lunar;
    if (cal === 'lunar') {
      var leap = !!input.leap;
      solar = lunarToSolar(y, m, d, leap);
      lunar = { y: y, m: m, d: d, leap: leap };
    } else {
      if (m < 1 || m > 12) throw new Error('날짜가 올바르지 않습니다.');
      var dim = solarMonthDays(y, m);
      if (d > dim) throw new Error(y + '년 ' + m + '월에는 ' + dim + '일까지 있습니다.');
      solar = { y: y, m: m, d: d };
      lunar = solarToLunar(y, m, d);
    }
    if (solar.y < 1900 || solar.y > 2050) throw new Error('1900년~2050년 출생만 지원합니다.');

    // effective standard-time (KST) date-time for pillar boundary checks
    var ey = solar.y, em = solar.m, ed = solar.d, eh = h, emi = mi;
    var dstAdjusted = false;
    if (timeKnown) {
      var dst = kstDstOffset(ey, em, ed, eh, emi);
      if (dst) {
        var t0 = Date.UTC(ey, em - 1, ed, eh, emi) - dst * 60000;
        var dd = new Date(t0);
        ey = dd.getUTCFullYear(); em = dd.getUTCMonth() + 1; ed = dd.getUTCDate();
        eh = dd.getUTCHours(); emi = dd.getUTCMinutes();
        dstAdjusted = true;
      }
    }

    // ---- year & month from solar terms (KST)
    var T = Date.UTC(ey, em - 1, ed, eh, emi) / 1000;
    var termsPrev = termsForYear(ey - 1), termsCur = termsForYear(ey);
    var all = termsPrev.concat(termsCur);
    var chosen = termsPrev[11];
    for (var i = 0; i < all.length; i++) {
      if (all[i].sec <= T) chosen = all[i]; else break;
    }
    var monthIndex = mod(chosen.idx - 1, 12); // 0=寅 … 11=丑
    var monthZhi = mod(monthIndex + 2, 12);

    var lichun = termsCur[1].sec; // 입춘
    var sajuYear = (T >= lichun) ? ey : ey - 1;
    var yearIdx = mod(sajuYear - 4, 60);
    var yearGan = yearIdx % 10, yearZhiIdx = yearIdx % 12;
    var startMonthStem = ((yearGan % 5) * 2 + 2) % 10;
    var monthGan = (startMonthStem + monthIndex) % 10;

    var yearPillar = makePillar(yearGan, yearZhiIdx);
    var monthPillar = makePillar(monthGan, monthZhi);

    // ---- day pillar (switches at 23:00 자시 → next day)
    var dayY = solar.y, dayM = solar.m, dayD = solar.d;
    if (timeKnown && (eh * 60 + emi) >= 23 * 60) {
      var nd = new Date(Date.UTC(solar.y, solar.m - 1, solar.d) + 86400000);
      dayY = nd.getUTCFullYear(); dayM = nd.getUTCMonth() + 1; dayD = nd.getUTCDate();
    }
    var anchor = utcDayNum(1991, 10, 3);
    var dayIdx = mod(utcDayNum(dayY, dayM, dayD) - anchor + 42, 60);
    var dayGan = dayIdx % 10, dayZhi = dayIdx % 12;
    var dayPillar = makePillar(dayGan, dayZhi);

    // ---- hour pillar (五鼠遁)
    var hourPillar = null;
    if (timeKnown) {
      var hb = Math.floor(mod(eh + 1, 24) / 2); // 0=子 … 11=亥
      var hStart = (dayGan % 5) * 2;
      var hGan = (hStart + hb) % 10;
      hourPillar = makePillar(hGan, hb);
    }

    // ---- 오행 분포
    var elemCounts = [0, 0, 0, 0, 0];
    var chars = [];
    [yearPillar, monthPillar, dayPillar].concat(hourPillar ? [hourPillar] : []).forEach(function (p) {
      elemCounts[p.ganElem]++; elemCounts[p.zhiElem]++;
      chars.push({ pos: '천간', char: p.ganHanzi, elem: p.ganElem, stem: p.gan });
      chars.push({ pos: '지지', char: p.zhiHanzi, elem: p.zhiElem, bongi: ZHI_BONGI[p.zhi] });
    });
    var totalChars = timeKnown ? 8 : 6;

    // ---- 십신
    var tenGods = [
      { pos: '년간', char: yearPillar.ganHanzi, god: tenGod(dayGan, yearPillar.gan) },
      { pos: '월간', char: monthPillar.ganHanzi, god: tenGod(dayGan, monthPillar.gan) },
      { pos: '일간', char: dayPillar.ganHanzi, god: '일간(나)' }
    ];
    if (hourPillar) tenGods.push({ pos: '시간', char: hourPillar.ganHanzi, god: tenGod(dayGan, hourPillar.gan) });
    tenGods.push(
      { pos: '년지', char: yearPillar.zhiHanzi, god: tenGod(dayGan, ZHI_BONGI[yearZhiIdx]) },
      { pos: '월지', char: monthPillar.zhiHanzi, god: tenGod(dayGan, ZHI_BONGI[monthZhi]) },
      { pos: '일지', char: dayPillar.zhiHanzi, god: tenGod(dayGan, ZHI_BONGI[dayZhi]) }
    );
    if (hourPillar) tenGods.push({ pos: '시지', char: hourPillar.zhiHanzi, god: tenGod(dayGan, ZHI_BONGI[hourPillar.zhi]) });

    // ---- 일간 강약 (간이: 비겁+인성 vs 식상+재성+관성)
    var me = GAN_ELEM[dayGan], producer = mod(me - 1, 5);
    var support = elemCounts[me] + elemCounts[producer];
    var drain = totalChars - support;
    var strength = support > drain + 1 ? '신강' : (support < drain ? '신약' : '중화');

    // ---- 2027 세운 관계
    var pillarsMap = { year: yearPillar, month: monthPillar, day: dayPillar, hour: hourPillar };
    var relations = relations2027(pillarsMap, timeKnown);
    var sewoonGod = tenGod(dayGan, SEWOON_2027.gan);
    var sewoonZhiGod = tenGod(dayGan, ZHI_BONGI[SEWOON_2027.zhi]);

    // ---- 연도별 절입 안내(시간 모름 + 절입일 경고)
    var warnings = [];
    if (!timeKnown) {
      // check whether the birth date is a 절입(節) day → month/year could differ by time
      var sameDay = termsCur.some(function (t) { return t.mm === solar.m && t.dd === solar.d; }) ||
        termsPrev.some(function (t) { return t.mm === solar.m && t.dd === solar.d; });
      if (sameDay) warnings.push('출생일이 절입(절기) 당일입니다. 시간을 모르면 월주·연주가 달라질 수 있어 정오 기준으로 계산했습니다.');
      warnings.push('출생 시간을 모릅니다 — 시주를 제외한 6글자(연·월·일)로 계산했습니다.');
    }
    if (dstAdjusted) warnings.push('1987~1988년 한국 서머타임 기간 출생으로 표준시(1시간 전)로 보정해 계산했습니다.');

    // ---- 일주 성향 데이터
    var ILJU = (root.SAJU_ILJU || [])[dayIdx] || { kw: '', d: '' };

    var result = {
      input: { calendar: cal, y: parseInt(input.y, 10), m: parseInt(input.m, 10), d: parseInt(input.d, 10), leap: !!input.leap, timeKnown: timeKnown, hour: timeKnown ? parseInt(input.hour, 10) : null, minute: timeKnown ? parseInt(input.minute || 0, 10) : 0, gender: input.gender || '' },
      solar: solar, lunar: lunar,
      timeKnown: timeKnown,
      timeText: timeKnown ? pad2(h) + ':' + pad2(mi) : '시간 모름',
      pillars: { year: yearPillar, month: monthPillar, day: dayPillar, hour: hourPillar },
      dayMaster: { gan: dayGan, hanzi: GAN_HANZI[dayGan], hangul: GAN_HANGUL[dayGan], elem: GAN_ELEM[dayGan], yinYang: dayGan % 2 === 0 ? '양' : '음' },
      dayIndex: dayIdx,
      elemCounts: elemCounts,
      totalChars: totalChars,
      tenGods: tenGods,
      tenGodDesc: TEN_GODS,
      strength: { label: strength, support: support, drain: drain },
      sewoon: { year: 2027, gan: SEWOON_2027.gan, zhi: SEWOON_2027.zhi, hanja: SEWOON_2027.hanja, hangul: SEWOON_2027.hangul, god: sewoonGod, zhiGod: sewoonZhiGod },
      relations: relations,
      ilju: ILJU,
      warnings: warnings,
      dstAdjusted: dstAdjusted,
      monthTerm: { idx: chosen.idx, mm: chosen.mm, dd: chosen.dd, hh: chosen.hh, mi: chosen.mi },
      lichun: { y: ey, sec: lichun }
    };
    result.fortune = buildFortune(result);
    return result;
  }

  // Element advice helpers
  var ELEM_CUE = [
    '시작·기획·성장의 木(목) 기운',
    '표현·홍보·추진력의 火(화) 기운',
    '안정·신뢰·저장의 土(토) 기운',
    '결단·정리·재무의 金(금) 기운',
    '지혜·유연·정보의 水(수) 기운'
  ];

  function hasBatchim(word) {
    var code = word.charCodeAt(word.length - 1);
    return ((code - 0xac00) % 28) !== 0;
  }
  function josa(word, withBatchim, withoutBatchim) {
    return word + (hasBatchim(word) ? withBatchim : withoutBatchim);
  }
  function josaPart(word, withBatchim, withoutBatchim) {
    return hasBatchim(word) ? withBatchim : withoutBatchim;
  }

  function buildFortune(r) {
    var god = r.sewoon.god;
    var godInfo = TEN_GODS[god];
    var g = r.sewoon;
    var dayInfo = r.dayMaster;

    // line 1 — 세운 천간 십신
    var line1 = '2027 정미년은 천간 丁(정화)이 일간 ' + dayInfo.hanzi + '(' + dayInfo.hangul + ')에게 「' + god + '」' + josaPart(god, '으로', '로') + ' 들어오는 해 — ' + godInfo.cue + '의 기운이 수면 위로 올라옵니다.';

    // line 2 — 합·충 관계
    var rel = r.relations || [];
    var hap = rel.filter(function (x) { return x.kind === '합'; });
    var chung = rel.filter(function (x) { return x.kind === '충'; });
    var etc = rel.filter(function (x) { return x.kind === '형' || x.kind === '파' || x.kind === '해'; });
    var line2;
    if (chung.length && hap.length) {
      line2 = hap[0].short + '의 결합운과 ' + chung[0].short + '의 변동운이 동시에 오는 해 — 사람·계약은 열리지만 이동·변경이 잦으니 큰 결정은 서두르지 마세요.';
    } else if (chung.length) {
      line2 = '원국 ' + josa(chung[0].pillar, '과', '와') + ' ' + chung[0].short + '이 겹치는 해 — 자리·관계·계획의 변동이 크니 말과 서류를 신중히 하고, 몸과 일정에 여유를 두세요.';
    } else if (hap.length) {
      line2 = '원국 ' + josa(hap[0].pillar, '과', '와') + ' ' + hap[0].short + '이 들어오는 해 — 인연·협업·계약의 문이 열리고, 함께하는 사람을 통해 기회가 커집니다.';
    } else if (etc.length) {
      line2 = '원국 ' + josa(etc[0].pillar, '과', '와') + ' ' + josa(etc[0].short, '이', '가') + ' 작용하는 해 — 구설·약속·건강의 작은 틈을 세심히 살피면 큰 탈 없이 지나갑니다.';
    } else if (rel.some(function (x) { return x.kind === '동일'; })) {
      line2 = '세운과 같은 기운이 겹치는 해 — 의욕과 주관이 강해지는 만큼 독단과 과로를 경계하면 좋습니다.';
    } else {
      line2 = '원국과 뚜렷한 合·沖 없이 잔잔히 흐르는 해 — 스스로 계획하고 움직이는 만큼 결과가 따라옵니다.';
    }

    // line 3 — 오행 균형 + 강약
    var c = r.elemCounts;
    var maxE = 0, minE = 0;
    for (var i = 1; i < 5; i++) { if (c[i] > c[maxE]) maxE = i; if (c[i] < c[minE]) minE = i; }
    var absent = [];
    for (var j = 0; j < 5; j++) if (c[j] === 0) absent.push(ELEM_HANGUL[j]);
    var line3;
    var weakE = absent.length ? ELEM_HANGUL.indexOf(absent[0]) : minE;
    if (absent.length) {
      line3 = (r.timeKnown ? '여덟 글자에 ' : '여섯 글자에 ') + absent.map(function (e) { return e + '(' + ELEM_HANZI[ELEM_HANGUL.indexOf(e)] + ')'; }).join('·') + ' 기운이 비어 있고 ' + ELEM_HANGUL[maxE] + ' 기운이 ' + c[maxE] + '개로 가장 강합니다 — ' + ELEM_CUE[weakE] + '을 의식적으로 보강하면 운의 흐름이 매끄러워집니다(' + r.strength.label + ').';
    } else {
      line3 = '오행은 ' + ELEM_HANGUL[maxE] + ' 기운 ' + c[maxE] + '개로 가장 강하고 ' + ELEM_HANGUL[minE] + ' 기운은 ' + c[minE] + '개로 약한 편(' + r.strength.label + ') — ' + ELEM_CUE[minE] + '을 의식적으로 보강하면 좋습니다.';
    }
    return [line1, line2, line3];
  }

  var api = {
    GAN_HANZI: GAN_HANZI, GAN_HANGUL: GAN_HANGUL, ZHI_HANZI: ZHI_HANZI, ZHI_HANGUL: ZHI_HANGUL,
    ZHI_ANIMAL: ZHI_ANIMAL, ELEM_HANZI: ELEM_HANZI, ELEM_HANGUL: ELEM_HANGUL,
    TEN_GODS: TEN_GODS, SEWOON_2027: SEWOON_2027,
    solarToLunar: solarToLunar, lunarToSolar: lunarToSolar,
    isLunarLeapYearMonth: isLunarLeapYearMonth,
    solarMonthDays: solarMonthDays, lunarMonthDays: lunarMonthDays, lunarLeapMonth: lunarLeapMonth,
    tenGod: tenGod, getSaju: getSaju, termsForYear: termsForYear
  };

  root.ManSe = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
