/* 월하사주 · app UI (vanilla JS) */
(function () {
  'use strict';

  var CFG = window.SAJU_CONFIG || {};
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };

  var state = { calendar: 'solar', gender: 'm', result: null, input: null };

  var ELEM_COLORS = ['#6FD08C', '#FF7A6B', '#E3B15B', '#E8E3D3', '#6FA8FF'];
  var ELEM_CLASS = ['e-木', 'e-火', 'e-土', 'e-金', 'e-水'];
  var KIND_CLASS = { '합': 'hap', '충': 'chung', '형': 'hyung', '파': 'pa', '해': 'hae', '동일': 'same' };

  // ------------------------------------------------------------ toast
  var toastTimer = null;
  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2400);
  }

  // ------------------------------------------------------------ selects
  function fillSelect(sel, from, to, fmt, selected, placeholder) {
    var html = '';
    if (placeholder) html += '<option value="">' + placeholder + '</option>';
    for (var i = from; i <= to; i++) {
      html += '<option value="' + i + '"' + (i === selected ? ' selected' : '') + '>' + fmt(i) + '</option>';
    }
    sel.innerHTML = html;
  }

  function initForm() {
    /* 생년월일은 비워 두고 방문자가 직접 고른다 (특정인의 생일을 기본값으로 넣지 않는다) */
    fillSelect($('#byear'), 1900, 2050, function (y) { return y + '년'; }, null, '연도');
    fillSelect($('#bmonth'), 1, 12, function (m) { return m + '월'; }, null, '월');
    fillSelect($('#bday'), 1, 31, function (d) { return d + '일'; }, null, '일');
    fillSelect($('#bhour'), 0, 23, function (h) {
      var zhi = ['자', '축', '인', '묘', '진', '사', '오', '미', '신', '유', '술', '해'][Math.floor(((h + 1) % 24) / 2)];
      return (h < 10 ? '0' : '') + h + '시 (' + zhi + ')';
    }, 12);
    fillSelect($('#bminute'), 0, 59, function (m) { return (m < 10 ? '0' : '') + m + '분'; }, 0);
    rebuildDays();
    syncLeap();
  }

  function rebuildDays() {
    var yRaw = $('#byear').value;
    var mRaw = $('#bmonth').value;
    var daySel = $('#bday');
    var prev = parseInt(daySel.value, 10) || null;
    if (!yRaw || !mRaw) {
      fillSelect(daySel, 1, 31, function (d) { return d + '일'; }, prev, '일');
      return;
    }
    var y = parseInt(yRaw, 10);
    var m = parseInt(mRaw, 10);
    var max = 31;
    try {
      if (state.calendar === 'lunar') {
        var leap = $('#leap').checked;
        if (leap && ManSe.isLunarLeapYearMonth(y, m)) max = ManSe.lunarMonthDays(y, m, true);
        else max = ManSe.lunarMonthDays(y, m, false);
      } else {
        max = ManSe.solarMonthDays(y, m);
      }
    } catch (e) { max = 31; }
    fillSelect(daySel, 1, max, function (d) { return d + '일'; }, prev ? Math.min(prev, max) : null, '일');
  }

  function syncLeap() {
    var field = $('#leap-field');
    var hint = $('#leap-hint');
    var chk = $('#leap');
    if (state.calendar !== 'lunar') { field.hidden = true; chk.checked = false; return; }
    field.hidden = false;
    if (!$('#byear').value || !$('#bmonth').value) {
      chk.disabled = true;
      chk.checked = false;
      hint.hidden = true;
      return;
    }
    var y = parseInt($('#byear').value, 10);
    var m = parseInt($('#bmonth').value, 10);
    var lp = 0;
    try { lp = ManSe.lunarLeapMonth(y); } catch (e) { lp = 0; }
    if (lp && lp === m) {
      chk.disabled = false;
      hint.hidden = true;
    } else {
      chk.disabled = true;
      chk.checked = false;
      hint.hidden = false;
      hint.textContent = lp ? (y + '년은 윤' + lp + '월이 있는 해입니다. 윤달은 ' + lp + '월에만 있습니다.') : (y + '년은 윤달이 없는 해입니다.');
    }
  }

  // ------------------------------------------------------------ form events
  function bindForm() {
    $$('.seg-btn[data-cal]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.calendar = btn.getAttribute('data-cal');
        $$('.seg-btn[data-cal]').forEach(function (b) {
          var on = b === btn;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-checked', on ? 'true' : 'false');
        });
        syncLeap();
        rebuildDays();
      });
    });
    $$('.gender-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.gender = btn.getAttribute('data-gender');
        $$('.gender-btn').forEach(function (b) {
          var on = b === btn;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-checked', on ? 'true' : 'false');
        });
      });
    });
    ['#byear', '#bmonth'].forEach(function (id) {
      $(id).addEventListener('change', function () { syncLeap(); rebuildDays(); });
    });
    $('#leap').addEventListener('change', rebuildDays);
    $('#unknown-time').addEventListener('change', function () {
      var on = $('#unknown-time').checked;
      $('#time-row').classList.toggle('is-disabled', on);
      $('#bhour').disabled = on;
      $('#bminute').disabled = on;
      $('#time-hint').textContent = on
        ? '시간을 모르면 시주를 제외한 6글자(연·월·일)로 계산합니다. 절입일 출생이면 월주가 달라질 수 있어요.'
        : '자시(23:00)부터는 다음 날 일주로 봅니다. 모르시면 ‘시간 모름’을 선택하세요.';
    });
    $('#saju-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      runFromForm(true);
    });
  }

  function readForm() {
    var yRaw = $('#byear').value, mRaw = $('#bmonth').value, dRaw = $('#bday').value;
    if (!yRaw || !mRaw || !dRaw) return null;
    var y = parseInt(yRaw, 10);
    var m = parseInt(mRaw, 10);
    var d = parseInt(dRaw, 10);
    if (!y || !m || !d) return null;
    var unknown = $('#unknown-time').checked;
    return {
      calendar: state.calendar,
      y: y, m: m, d: d,
      leap: state.calendar === 'lunar' && $('#leap').checked,
      timeKnown: !unknown,
      hour: unknown ? null : parseInt($('#bhour').value, 10),
      minute: unknown ? 0 : parseInt($('#bminute').value, 10),
      gender: state.gender
    };
  }

  function showError(msg) {
    var el = $('#form-error');
    if (!msg) { el.hidden = true; el.textContent = ''; return; }
    el.textContent = msg;
    el.hidden = false;
  }

  function runFromForm(scroll) {
    var input = readForm();
    showError(null);
    if (!input) {
      showError('출생 연도·월·일을 선택해 주세요.');
      return;
    }
    var res;
    try {
      res = ManSe.getSaju(input);
    } catch (e) {
      showError(e && e.message ? e.message : '입력을 확인해 주세요.');
      return;
    }
    state.result = res;
    state.input = input;
    render(res);
    var sec = $('#result');
    sec.hidden = false;
    updateUrl(input);
    if (scroll) {
      setTimeout(function () { sec.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 40);
    }
  }

  // ------------------------------------------------------------ URL state
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function updateUrl(input) {
    try {
      var p = new URLSearchParams();
      p.set('d', '' + input.y + pad2(input.m) + pad2(input.d));
      p.set('c', input.calendar === 'lunar' ? 'l' : 's');
      if (input.leap) p.set('l', '1');
      if (input.timeKnown) p.set('t', pad2(input.hour) + pad2(input.minute));
      p.set('g', input.gender || '');
      var url = location.pathname + '?' + p.toString();
      history.replaceState(null, '', url);
    } catch (e) { /* ignore */ }
  }

  function applyFromUrl() {
    var p = new URLSearchParams(location.search);
    var d = p.get('d');
    if (!d || !/^\d{8}$/.test(d)) return false;
    var y = parseInt(d.slice(0, 4), 10), m = parseInt(d.slice(4, 6), 10), dd = parseInt(d.slice(6, 8), 10);
    var cal = p.get('c') === 'l' ? 'lunar' : 'solar';
    var leap = p.get('l') === '1';
    var t = p.get('t');
    var g = p.get('g');
    $('#byear').value = String(y);
    $('#bmonth').value = String(m);
    state.calendar = cal;
    $$('.seg-btn[data-cal]').forEach(function (b) {
      var on = b.getAttribute('data-cal') === cal;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    syncLeap();
    if (cal === 'lunar' && leap && !$('#leap').disabled) $('#leap').checked = true;
    rebuildDays();
    $('#bday').value = String(dd);
    if (t && /^\d{4}$/.test(t)) {
      $('#unknown-time').checked = false;
      $('#time-row').classList.remove('is-disabled');
      $('#bhour').disabled = false; $('#bminute').disabled = false;
      $('#bhour').value = String(parseInt(t.slice(0, 2), 10));
      $('#bminute').value = String(parseInt(t.slice(2, 4), 10));
    } else {
      $('#unknown-time').checked = true;
      $('#time-row').classList.add('is-disabled');
      $('#bhour').disabled = true; $('#bminute').disabled = true;
    }
    if (g === 'f' || g === 'm') {
      state.gender = g;
      $$('.gender-btn').forEach(function (b) {
        var on = b.getAttribute('data-gender') === g;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-checked', on ? 'true' : 'false');
      });
    }
    return true;
  }

  // ------------------------------------------------------------ render
  function genderText(g) { return g === 'f' ? '여성' : (g === 'm' ? '남성' : '성별 미선택'); }

  function render(res) {
    var inp = res.input;
    var gtxt = genderText(inp.gender);

    // header
    var titleDate;
    if (inp.calendar === 'lunar') {
      titleDate = '음력 ' + inp.y + '년 ' + (inp.leap ? '윤' : '') + inp.m + '월 ' + inp.d + '일';
    } else {
      titleDate = inp.y + '년 ' + inp.m + '월 ' + inp.d + '일';
    }
    $('#res-title').textContent = titleDate + ' ' + (res.timeKnown ? res.timeText : '시간 모름') + ' · ' + gtxt;
    var lunarStr = res.lunar.y + '.' + pad2(res.lunar.m) + '.' + pad2(res.lunar.d) + (res.lunar.leap ? ' (윤달)' : '');
    var solarStr = res.solar.y + '.' + pad2(res.solar.m) + '.' + pad2(res.solar.d) + (res.timeKnown ? ' ' + res.timeText : '');
    var lunarLabel = inp.calendar === 'lunar' ? '음력 ' + lunarStr + ' → 양력 ' + solarStr : '양력 ' + solarStr + ' · 음력 ' + lunarStr;
    $('#res-sub').textContent = lunarLabel + ' · ' + res.pillars.day.animal + '띠 · 2027 정미년 기준';

    var warn = $('#res-warn');
    if (res.warnings && res.warnings.length) {
      warn.textContent = res.warnings.join(' ');
      warn.hidden = false;
    } else { warn.hidden = true; }

    // pillars
    var p = res.pillars;
    var gods = {};
    res.tenGods.forEach(function (t) { gods[t.pos] = t.god; });
    var posMap = { year: '년간', month: '월간', day: '일간', hour: '시간' };
    var labelMap = { year: '년주', month: '월주', day: '일주', hour: '시주' };
    var html = '';
    ['year', 'month', 'day', 'hour'].forEach(function (k) {
      if (k === 'hour' && !p.hour) {
        html += '<div class="pillar unknown">' +
          '<div class="pillar-label">시주</div>' +
          '<div class="pillar-unknown-txt">時 ?</div>' +
          '<div class="pillar-unknown-sub">시간 모름<br>6글자로 계산</div>' +
          '</div>';
        return;
      }
      var pl = p[k];
      var god = k === 'day' ? '일간 · 나' : (gods[posMap[k]] || '');
      html += '<div class="pillar' + (k === 'day' ? ' day' : '') + '">' +
        '<div class="pillar-label">' + labelMap[k] + '</div>' +
        '<div class="pillar-god">' + god + '</div>' +
        '<div class="char gan ' + ELEM_CLASS[pl.ganElem] + '">' + pl.ganHanzi + '</div>' +
        '<div class="char zhi ' + ELEM_CLASS[pl.zhiElem] + '">' + pl.zhiHanzi + '</div>' +
        '<div class="char-elem">' + ManSe.ELEM_HANZI[pl.ganElem] + ' · ' + ManSe.ELEM_HANZI[pl.zhiElem] + '</div>' +
        '<div class="pillar-hangul">' + pl.hangul + '</div>' +
        '</div>';
    });
    $('#pillars').innerHTML = html;

    // ten gods chips
    var tg = '';
    res.tenGods.forEach(function (t) {
      var me = t.god === '일간(나)';
      tg += '<span class="tg-chip' + (me ? ' me' : '') + '">' + t.pos + ' ' + t.char + ' · <span class="tg-god">' + (me ? '일간' : t.god) + '</span></span>';
    });
    $('#ten-gods').innerHTML = tg;

    // ilju
    $('#ilju-hanja').textContent = p.day.hanja;
    $('#ilju-kw').textContent = res.ilju.kw || '';
    $('#ilju-desc').textContent = res.ilju.d || '';
    $('#day-master-line').textContent = '일간 ' + res.dayMaster.hanzi + '(' + res.dayMaster.hangul + ') · ' + ManSe.ELEM_HANZI[res.dayMaster.elem] + '(' + ManSe.ELEM_HANGUL[res.dayMaster.elem] + ') · ' + res.dayMaster.yinYang + '간 · 간이 강약 판정: ' + res.strength.label + ' (' + (res.timeKnown ? '8글자' : '6글자') + ' 기준)';

    // elements
    var counts = res.elemCounts;
    var maxC = Math.max.apply(null, counts) || 1;
    var eh = '';
    for (var i = 0; i < 5; i++) {
      var w = counts[i] === 0 ? 0 : Math.max(10, Math.round(counts[i] / maxC * 100));
      eh += '<div class="elem-row">' +
        '<span class="elem-name ' + ELEM_CLASS[i] + '">' + ManSe.ELEM_HANZI[i] + ' <small>' + ManSe.ELEM_HANGUL[i] + '</small></span>' +
        '<div class="bar-track"><div class="bar-fill" data-w="' + w + '" style="background:' + ELEM_COLORS[i] + '"></div></div>' +
        '<span class="elem-num">' + counts[i] + '개</span>' +
        '</div>';
    }
    $('#elem-bars').innerHTML = eh;
    $('#elem-total').textContent = (res.timeKnown ? '8글자' : '6글자 · 시간 모름') + ' 기준';
    requestAnimationFrame(function () {
      $$('#elem-bars .bar-fill').forEach(function (b) { b.style.width = b.getAttribute('data-w') + '%'; });
    });

    // fortune
    $('#fortune').innerHTML = res.fortune.map(function (line) { return '<li>' + escapeHtml(line) + '</li>'; }).join('');

    // relations
    var rels = res.relations || [];
    var seen = {};
    var seenText = {};
    var tags = '';
    var list = '';
    rels.forEach(function (r) {
      var key = r.kind + '|' + r.short + '|' + r.pillar;
      if (seen[key]) return;
      seen[key] = 1;
      tags += '<span class="tag ' + (KIND_CLASS[r.kind] || 'same') + '">' + escapeHtml(r.short) + ' · ' + escapeHtml(r.pillar) + '</span>';
      if (!seenText[r.text]) { seenText[r.text] = 1; list += '<li>' + escapeHtml(r.text) + '</li>'; }
    });
    if (!rels.length) {
      tags = '<span class="tag same">원국과 직접 合·沖·刑 없음</span>';
      list = '<li>2027 정미년의 丁·未가 원국 천간·지지와 직접 합·충·형을 만들지 않습니다.</li>';
    }
    $('#rel-tags').innerHTML = tags;
    $('#rel-list').innerHTML = list;
    $('#sewoon-foot').textContent = '세운 천간 丁 = ' + res.sewoon.god + ' · 세운 지지 未(기본기 己) = ' + res.sewoon.zhiGod + ' · 십신·합충은 원국과 세운의 실제 간지로 계산했습니다.';

    // locked preview rows (2027 monthly pillars)
    var months = window.SAJU_2027_MONTHS || [];
    $('#lock-rows').innerHTML = months.slice(0, 5).map(function (mo) {
      return '<div class="lock-row"><span>' + mo.m + '월</span><span class="lock-gz">' + mo.gz + '</span><span class="lock-note">' + escapeHtml(mo.note) + '</span></div>';
    }).join('');
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // ------------------------------------------------------------ share
  function currentShareUrl() {
    return CFG.siteUrl ? CFG.siteUrl.replace(/\/$/, '') + '/' + (location.search || '') : location.href;
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () { return legacyCopy(text); });
    }
    return Promise.resolve(legacyCopy(text));
  }
  function legacyCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed'; ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }

  function shareSummaryText(res) {
    var p = res.pillars;
    var chars = [p.year.hanja, p.month.hanja, p.day.hanja, p.hour ? p.hour.hanja : '시주 모름'].join(' ');
    return '월하사주 2027 정미년 신년운세\n' + (res.input.calendar === 'lunar' ? '음력 ' : '양력 ') + res.input.y + '.' + pad2(res.input.m) + '.' + pad2(res.input.d) + ' ' + res.timeText + '\n사주: ' + chars + ' (일주 ' + p.day.hanja + ' ' + (res.ilju.kw || '') + ')\n' + res.fortune.join('\n') + '\n' + currentShareUrl();
  }

  function wrapCanvasText(ctx, text, maxWidth) {
    var lines = [];
    var line = '';
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (ch === '\n') { lines.push(line); line = ''; continue; }
      var test = line + ch;
      if (ctx.measureText(test).width > maxWidth && line.length) {
        lines.push(line);
        line = ch === ' ' ? '' : ch;
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  function drawShareCard(res) {
    var W = 1080, H = 1350;
    var c = document.createElement('canvas');
    c.width = W; c.height = H;
    var x = c.getContext('2d');

    var g = x.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#080C1E'); g.addColorStop(0.5, '#0E1438'); g.addColorStop(1, '#1B1A4C');
    x.fillStyle = g; x.fillRect(0, 0, W, H);

    // stars
    var seed = 19;
    function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
    for (var i = 0; i < 90; i++) {
      x.beginPath();
      x.arc(rnd() * W, rnd() * H, rnd() * 2.2 + 0.5, 0, Math.PI * 2);
      x.fillStyle = 'rgba(246,239,224,' + (0.25 + rnd() * 0.55) + ')';
      x.fill();
    }
    // moon (top-right, clear of the pillar cards)
    x.beginPath(); x.arc(1004, 72, 58, 0, Math.PI * 2); x.fillStyle = '#E7C36A'; x.fill();
    x.globalCompositeOperation = 'destination-out';
    x.beginPath(); x.arc(1028, 53, 51, 0, Math.PI * 2); x.fill();
    x.globalCompositeOperation = 'source-over';
    x.beginPath(); x.arc(1028, 53, 51, 0, Math.PI * 2); x.fillStyle = '#0C1230'; x.fill();

    // header
    x.fillStyle = '#F6EFE0'; x.textBaseline = 'alphabetic';
    x.font = "700 44px 'Noto Serif KR', 'Batang', serif";
    x.fillText('월하사주', 64, 104);
    x.fillStyle = '#B4B3CC';
    x.font = "500 22px 'Noto Sans KR', 'Malgun Gothic', sans-serif";
    x.fillText('2027 정미년 신년운세 · 정통 만세력', 238, 100);

    // date line
    var inp = res.input;
    var dateTxt = (inp.calendar === 'lunar' ? '음력 ' : '양력 ') + inp.y + '.' + pad2(inp.m) + '.' + pad2(inp.d) + ' ' + res.timeText + ' · ' + genderText(inp.gender);
    x.fillStyle = '#E7C36A';
    x.font = "700 30px 'Noto Sans KR', 'Malgun Gothic', sans-serif";
    x.fillText(dateTxt, 64, 168);

    // pillars
    var p = res.pillars;
    var labels = ['년주', '월주', '일주', '시주'];
    var keys = ['year', 'month', 'day', 'hour'];
    var gods = {};
    res.tenGods.forEach(function (t) { gods[t.pos] = t.god; });
    var godPos = ['년간', '월간', '일간', '시간'];
    var x0 = 64, cw = 224, gap = 16, cy0 = 200, chh = 330;
    for (var k = 0; k < 4; k++) {
      var cx = x0 + k * (cw + gap);
      var isDay = k === 2;
      x.fillStyle = isDay ? 'rgba(231,195,106,0.14)' : 'rgba(255,255,255,0.05)';
      roundRect(x, cx, cy0, cw, chh, 22); x.fill();
      x.strokeStyle = isDay ? 'rgba(231,195,106,0.85)' : 'rgba(255,255,255,0.14)'; x.lineWidth = 2;
      roundRect(x, cx, cy0, cw, chh, 22); x.stroke();
      x.textAlign = 'center';
      x.fillStyle = isDay ? '#F2D68F' : '#B4B3CC';
      x.font = "700 22px 'Noto Sans KR', 'Malgun Gothic', sans-serif";
      x.fillText(labels[k], cx + cw / 2, cy0 + 38);
      var pl = p[keys[k]];
      if (!pl) {
        x.fillStyle = '#8383A4';
        x.font = "700 76px 'Noto Serif KR', 'Batang', serif";
        x.fillText('?', cx + cw / 2, cy0 + 170);
        x.font = "500 22px 'Noto Sans KR', sans-serif";
        x.fillText('시간 모름', cx + cw / 2, cy0 + 230);
        continue;
      }
      x.fillStyle = '#E7C36A';
      x.font = "700 22px 'Noto Sans KR', 'Malgun Gothic', sans-serif";
      x.fillText(k === 2 ? '일간 · 나' : (gods[godPos[k]] || ''), cx + cw / 2, cy0 + 70);
      x.fillStyle = ELEM_COLORS[pl.ganElem];
      x.font = "700 92px 'Noto Serif KR', 'Batang', serif";
      x.fillText(pl.ganHanzi, cx + cw / 2, cy0 + 168);
      x.fillStyle = ELEM_COLORS[pl.zhiElem];
      x.fillText(pl.zhiHanzi, cx + cw / 2, cy0 + 256);
      x.fillStyle = '#B4B3CC';
      x.font = "600 24px 'Noto Sans KR', sans-serif";
      x.fillText(pl.hangul, cx + cw / 2, cy0 + 300);
      x.textAlign = 'left';
    }
    x.textAlign = 'left';

    // elements
    var ey = 580;
    x.fillStyle = '#E7C36A';
    x.font = "700 24px 'Noto Sans KR', 'Malgun Gothic', sans-serif";
    x.fillText('오행 분포', 64, ey);
    x.fillStyle = '#8383A4';
    x.font = "500 20px 'Noto Sans KR', sans-serif";
    x.fillText((res.timeKnown ? '8글자' : '6글자·시간 모름') + ' 기준', 178, ey);
    var maxC = Math.max.apply(null, res.elemCounts) || 1;
    for (var e = 0; e < 5; e++) {
      var yy = ey + 30 + e * 40;
      x.fillStyle = ELEM_COLORS[e];
      x.font = "700 24px 'Noto Sans KR', 'Malgun Gothic', sans-serif";
      x.fillText(ManSe.ELEM_HANZI[e] + ' ' + ManSe.ELEM_HANGUL[e], 64, yy + 22);
      x.fillStyle = 'rgba(255,255,255,0.08)';
      roundRect(x, 180, yy + 2, 700, 22, 11); x.fill();
      var bw = res.elemCounts[e] ? Math.max(30, Math.round(res.elemCounts[e] / maxC * 700)) : 0;
      if (bw) { x.fillStyle = ELEM_COLORS[e]; roundRect(x, 180, yy + 2, bw, 22, 11); x.fill(); }
      x.fillStyle = '#B4B3CC';
      x.font = "500 22px 'Noto Sans KR', sans-serif";
      x.fillText(res.elemCounts[e] + '개', 900, yy + 21);
    }

    // fortune
    var fy = 860;
    x.fillStyle = '#E7C36A';
    x.font = "700 26px 'Noto Sans KR', 'Malgun Gothic', sans-serif";
    x.fillText('2027 정미년 핵심 총운', 64, fy);
    x.fillStyle = '#F6EFE0';
    x.font = "500 24px 'Noto Sans KR', 'Malgun Gothic', sans-serif";
    var fyLine = fy + 44;
    for (var f = 0; f < res.fortune.length; f++) {
      x.fillStyle = '#E7C36A';
      x.font = "700 24px 'Noto Sans KR', sans-serif";
      x.fillText(String(f + 1), 64, fyLine);
      x.fillStyle = '#F0ECFA';
      x.font = "500 24px 'Noto Sans KR', 'Malgun Gothic', sans-serif";
      var lines = wrapCanvasText(x, res.fortune[f], 860);
      for (var l = 0; l < lines.length; l++) {
        x.fillText(lines[l], 100, fyLine);
        fyLine += 34;
      }
      fyLine += 8;
      if (fyLine > 1260) break;
    }

    // footer
    x.strokeStyle = 'rgba(231,195,106,0.28)'; x.lineWidth = 1.5;
    x.beginPath(); x.moveTo(64, 1240); x.lineTo(1016, 1240); x.stroke();
    x.fillStyle = '#B4B3CC';
    x.font = "600 22px 'Noto Sans KR', 'Malgun Gothic', sans-serif";
    x.fillText('월하사주 · 정통 만세력 · 2027 정미년 신년운세', 64, 1282);
    x.fillStyle = '#8383A4';
    x.font = "500 20px 'Noto Sans KR', sans-serif";
    x.fillText((CFG.siteUrl || 'kangdongyoen.github.io/wolha-saju/'), 64, 1316);

    return c;
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function shareImage() {
    if (!state.result) return;
    var canvas;
    try { canvas = drawShareCard(state.result); } catch (e) { toast('이미지를 만들지 못했습니다.'); return; }
    window.__wolhaLastCanvas = canvas; // QA/증빙용 참조
    canvas.toBlob(function (blob) {
      if (!blob) { toast('이미지를 만들지 못했습니다.'); return; }
      var file = null;
      try { file = new File([blob], 'wolha-saju-' + state.input.y + pad2(state.input.m) + pad2(state.input.d) + '.png', { type: 'image/png' }); } catch (e) { file = null; }
      var canClip = navigator.clipboard && window.ClipboardItem && file &&
        window.ClipboardItem.supported && window.ClipboardItem.supported({ 'image/png': blob });
      if (navigator.clipboard && navigator.clipboard.write && window.ClipboardItem && file) {
        try {
          navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).then(function () {
            toast('결과 이미지를 클립보드에 복사했습니다.');
          }).catch(function () { downloadBlob(blob); });
        } catch (e) { downloadBlob(blob); }
      } else {
        downloadBlob(blob);
      }
    }, 'image/png');
  }

  function downloadBlob(blob) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'wolha-saju-' + state.input.y + pad2(state.input.m) + pad2(state.input.d) + '.png';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 500);
    toast('결과 이미지를 PNG 파일로 저장했습니다.');
  }

  function bindShare() {
    $('#share-link').addEventListener('click', function () {
      if (!state.result) return;
      copyText(currentShareUrl()).then(function (ok) {
        toast(ok ? '결과 링크를 복사했습니다.' : '링크를 복사하지 못했습니다.');
      });
    });
    $('#share-image').addEventListener('click', shareImage);
    if (navigator.share) {
      var nb = $('#share-native');
      nb.hidden = false;
      $('#share-hint').textContent = '링크 복사·이미지 복사 또는 기기 공유 시트로 바로 보낼 수 있습니다.';
      nb.addEventListener('click', function () {
        if (!state.result) return;
        navigator.share({ title: '월하사주 · 2027 정미년 신년운세', text: shareSummaryText(state.result), url: currentShareUrl() }).catch(function () {});
      });
    }
  }

  // ------------------------------------------------------------ CTA sheet
  var sheetTrigger = null;
  function openSheet(channel) {
    var links = CFG.links || {};
    if (channel === 'kmong' && links.kmong) { window.open(links.kmong, '_blank', 'noopener'); return; }
    if (channel === 'gumroad' && links.gumroad) { window.open(links.gumroad, '_blank', 'noopener'); return; }

    var res = state.result;
    var title, desc, subject, body;
    if (channel === 'kmong') {
      title = '크몽 상품 페이지 준비 중';
      desc = '크몽·검로드 상품 페이지를 곧 오픈합니다. 지금 문의하시면 오픈 즉시 안내드리고, 원하시면 이메일로 먼저 신청·안내해 드려요.';
    } else if (channel === 'gumroad') {
      title = '검로드 상품 페이지 준비 중';
      desc = '검로드 상품 페이지를 곧 오픈합니다. 지금 문의하시면 오픈 즉시 안내드리고, 원하시면 이메일로 먼저 신청·안내해 드려요.';
    } else {
      title = '2027 신년운세 상세 리포트 문의';
      desc = '아래 버튼을 누르면 내 사주 요약이 담긴 문의 메일이 열립니다. 월하사주 2027 상세 PDF 리포트(34쪽) 안내를 받으실 수 있습니다.';
    }
    $('#sheet-title').textContent = title;
    $('#sheet-desc').textContent = desc;
    subject = encodeURIComponent('[월하사주] 2027 신년운세 상세 PDF 리포트 문의');
    var summary = res ? shareSummaryText(res).split('\n').slice(0, 6).join('\n') : '';
    body = encodeURIComponent('안녕하세요, 월하사주 2027 신년운세 상세 PDF 리포트를 신청·문의합니다.\n\n' + summary + '\n\n결제·전달 방법을 안내해 주세요.');
    var mailto = 'mailto:' + (links.email || '01091433368z@gmail.com') + '?subject=' + subject + '&body=' + body;
    var actions = '<a class="btn gold" href="' + mailto + '">문의 메일 보내기</a>' +
      '<button type="button" class="btn soft" id="sheet-copy">사주 요약 복사</button>' +
      '<p class="sheet-meta">가격 $7.99 (약 10,800원) · PDF 34쪽 · 검로드에서 바로 결제·다운로드할 수 있습니다.</p>';
    $('#sheet-actions').innerHTML = actions;
    $('#sheet').hidden = false;
    document.body.style.overflow = 'hidden';
    sheetTrigger = document.activeElement;
    $('#sheet-close').focus();
    $('#sheet-copy').addEventListener('click', function () {
      if (!state.result) return;
      copyText(shareSummaryText(state.result)).then(function (ok) { toast(ok ? '사주 요약을 복사했습니다.' : '복사하지 못했습니다.'); });
    });
  }

  function closeSheet() {
    $('#sheet').hidden = true;
    document.body.style.overflow = '';
    if (sheetTrigger && sheetTrigger.focus) sheetTrigger.focus();
  }

  function bindCta() {
    $$('.cta-buy').forEach(function (b) {
      b.addEventListener('click', function () { openSheet(b.getAttribute('data-channel')); });
    });
    $('#sheet-close').addEventListener('click', closeSheet);
    $('#sheet').addEventListener('click', function (ev) { if (ev.target === $('#sheet')) closeSheet(); });
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && !$('#sheet').hidden) closeSheet(); });
  }

  // ------------------------------------------------------------ boot
  function boot() {
    initForm();
    bindForm();
    bindShare();
    bindCta();

    if (applyFromUrl()) {
      // shared link → compute immediately
      setTimeout(function () {
        runFromForm(false);
        var sec = $('#result');
        if (!sec.hidden) sec.scrollIntoView({ block: 'start' });
      }, 60);
    }

    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('sw.js').catch(function () {});
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
