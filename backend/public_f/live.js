/* 4-2 이후 장면을 실제 서비스(점수·요청서·승인·알림·기록)에 연결한다.
   - 서비스가 떠 있으면(기본 http://localhost:8000) 그 응답을 그대로 쓰고, 승인 버튼은 실제로 POST 한다.
   - 꺼져 있으면 같은 서비스에서 미리 받아 둔 응답(live-snapshot.js)을 쓰고, 화면에 "기록본"이라고 적는다.
   주소를 바꾸려면 주소창에 ?api=http://다른주소:8000 (부모 페이지 포함). */
(function () {
  var D = null, LIVE = false, BASE = 'http://localhost:8000';
  var S = { focus: 0, approved: false, resp: null, notifs: [], events: [], msg: '' };
  var ME = '운영팀 담당자';

  try {
    var q = (location.search + '&' + (window.parent !== window ? parent.location.search : '')).match(/[?&]api=([^&]+)/);
    if (q) BASE = decodeURIComponent(q[1]).replace(/\/$/, '');
  } catch (e) {}

  var nf = function (n) { return Number(n).toLocaleString('en-US'); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var lab = function (s) { return String(s).replace(/_증가$/, ' 증가').replace(/_/g, ' '); };

  function api(path, opt) {
    var ctl = new AbortController(), t = setTimeout(function () { ctl.abort(); }, 7000);
    opt = opt || {}; opt.signal = ctl.signal;
    return fetch(BASE + path, opt).then(function (r) {
      clearTimeout(t);
      return r.json().then(function (j) { if (!r.ok) { var e = new Error(j.detail || r.status); e.status = r.status; throw e; } return j; });
    }, function (e) { clearTimeout(t); throw e; });
  }
  function reasonsOf(body) {
    var out = [];
    String(body).split('\n').forEach(function (ln) {
      var m = ln.match(/^- (.+?): (\S+) \((.+)\)$/);
      if (m) out.push({ label: m[1], value: m[2], note: m[3] });
    });
    return out;
  }

  function loadLive() {
    var d = { week: null, alerts: [], reqs: {} };
    return api('/status').then(function (st) {
      d.week = st.latest_week;
      return api('/alerts?week=' + d.week);
    }).then(function (a) {
      d.alerts = a.alerts;
      return api('/requests');
    }).then(function (r) {
      var of = r.requests.filter(function (x) { return x.week === d.week; }), by = {};
      of.forEach(function (x) { by[x.device_id] = x; });
      return Promise.all(d.alerts.slice(0, 7).map(function (al) {
        var x = by[al.device_id]; if (!x) return null;
        return api('/requests/' + x.id).then(function (f) {
          var m = String(f.body).match(/위험 순위: \d+ \/ (\d+)/);
          d.reqs[al.device_id] = { id: x.id, status: f.status, body: f.body, explanation: f.explanation, reasons: reasonsOf(f.body), n: m ? +m[1] : 0, provider: f.provider };
        });
      }));
    }).then(function () {
      d.top = d.alerts[0].device_id; d.n = d.reqs[d.top].n;
      return Promise.all([api('/devices/' + d.top), api('/notifications?limit=5'), api('/events?limit=6'), api('/metrics')]);
    }).then(function (x) {
      d.detail = { device: x[0].device, recent: x[0].recent_records.slice(0, 3) };
      d.notifications_before = x[1].notifications; d.events_before = x[2].events; d.metrics = x[3];
      d.jobs = (window.LIVE_SNAPSHOT && window.LIVE_SNAPSHOT.jobs) || null;
      return d;
    });
  }

  function init() {
    loadLive().then(function (d) { D = d; LIVE = true; }, function (e) {
      console.log('LIVE 서비스 연결 실패 → 기록본: ' + (e && e.message));
      D = JSON.parse(JSON.stringify(window.LIVE_SNAPSHOT || {})); LIVE = false;
    }).then(function () {
      if (!D || !D.alerts) return;
      /* 지난 연습에서 이미 승인한 요청은 건너뛰고, 아직 대기 중인 첫 요청에 초점을 둔다 */
      S.focus = 0;
      if (LIVE) for (var i = 0; i < Math.min(7, D.alerts.length); i++) { var r = D.reqs[D.alerts[i].device_id]; if (r && r.status === 'pending') { S.focus = i; break; } }
      S.notifs = D.notifications_before || []; S.events = D.events_before || [];
      bindAll();
    });
  }

  function cur() { return D.alerts[S.focus]; }
  function req() { return D.reqs[cur().device_id]; }
  function P(i) { return window.panels && window.panels[i]; }
  function setCU(el, v, dp) { if (!el) return; el.dataset.to = v; el.dataset.dp = dp; el.textContent = '0'; }

  function badge(i, extra) {
    var p = P(i); if (!p) return;
    var b = p.querySelector('.livebadge');
    if (!b) { b = document.createElement('div'); b.className = 'livebadge'; p.appendChild(b); }
    b.className = 'livebadge ' + (LIVE ? 'on' : 'rec');
    b.textContent = (LIVE ? '● 서비스 연결됨 ' + BASE.replace(/^https?:\/\//, '') : '○ 기록본 (서비스에서 미리 받은 응답)') + (extra ? ' · ' + extra : '');
  }

  function bindAll() {
    try { s4(); s5(); s8(); s9(); s10(); s11(); s12(); s13(); s14(); s15(); s16(); } catch (e) { console.log('LIVE bind ' + e.message); }
  }

  /* 4-4 서버 → API → 저장소 */
  function s4() {
    var p = P(3); if (!p) return;
    var t = p.querySelector('.api .s'); if (t) t.textContent = 'POST /records';
    var d = p.querySelector('.db text'); if (d) d.textContent = 'SQLite';
    [].forEach.call(p.querySelectorAll('.logw .lg'), function (e, i) {
      var a = D.alerts[i]; if (a) e.innerHTML = '<span>POST /records</span> 200 &nbsp;' + esc(a.device_id) + ' &nbsp;' + D.week;
    });
  }
  /* 4-5 날짜와 함께 쌓입니다 — 1순위 장비의 실제 3주 기록 */
  function s5() {
    var p = P(4); if (!p) return;
    var rec = D.detail.recent.slice().reverse(), id = D.top;
    var tt = p.querySelector('.t5 .bar span'); if (tt) tt.textContent = 'sqlite · records';
    var th = p.querySelectorAll('.t5 thead th'); if (th.length >= 5) { th[1].textContent = '장비'; th[2].textContent = '재할당'; th[3].textContent = '읽기 오류'; th[4].textContent = '대기 섹터'; }
    p.querySelector('.t5 tbody').innerHTML = rec.map(function (r, i) {
      return '<tr style="--i:' + i + '"><td>' + r.week.slice(5) + '</td><td>' + esc(id) + '</td><td class="n">' + nf(r.reallocated) + '</td><td class="n">' + nf(r.uncorrectable) + '</td><td class="n">' + nf(r.pending) + '</td></tr>';
    }).join('');
    var ct = p.querySelector('.c5 .bar span'); if (ct) ct.textContent = id + ' · 3주 추이';
    var ser = [['reallocated', '재할당', '#ffffff'], ['uncorrectable', '읽기 오류', '#ffd21f'], ['pending', '대기 섹터', '#ff7a2f']], X = [90, 330, 570];
    var y = function (v) { return Math.max(60, 330 - v * 0.0193); };
    var paths = p.querySelectorAll('.chart .cl'), dots = p.querySelectorAll('.chart .cp'), txt = p.querySelectorAll('.chart .cv');
    ser.forEach(function (s, k) {
      var ys = rec.map(function (r) { return y(r[s[0]]); });
      if (paths[k]) paths[k].setAttribute('d', 'M' + X[0] + ' ' + ys[0].toFixed(0) + ' L' + X[1] + ' ' + ys[1].toFixed(0) + ' L' + X[2] + ' ' + ys[2].toFixed(0));
      for (var j = 0; j < 3; j++) { var c = dots[k * 3 + j]; if (c) c.setAttribute('cy', ys[j].toFixed(0)); }
      if (txt[k]) { txt[k].setAttribute('y', (ys[2] + (k === 0 ? 34 : k === 1 ? -14 : -40)).toFixed(0)); txt[k].textContent = s[1] + ' ' + nf(rec[2][s[0]]); }
    });
  }
  /* 4-8 점수 순위 */
  function s8() {
    var p = P(7); if (!p) return;
    setCU(p.querySelector('.dh b'), D.n, 0);
    var h = p.querySelectorAll('.rkh span'); if (h[3]) h[3].textContent = '위험 점수';
    var top = D.alerts[0].score;
    [].forEach.call(p.querySelectorAll('.rk'), function (r, i) {
      var a = D.alerts[i]; if (!a) { r.style.display = 'none'; return; }
      r.style.setProperty('--w', (a.score / top * 100).toFixed(1) + '%');
      r.querySelector('.id').textContent = a.device_id; r.querySelector('.md').textContent = a.model;
      var b = r.querySelector('b'); b.innerHTML = '<span class="cu" data-to="' + a.score.toFixed(3) + '" data-dp="2" data-d="2.8">0</span>';
    });
    var dl = p.querySelector('.dleg'); if (dl) dl.innerHTML = '<i></i>점검 대상 <b class="cu" data-to="' + D.alerts.length + '" data-dp="0" data-d="3.3">0</b>';
    badge(7, '이번 주 ' + D.n + '대 점수 · 상위 ' + D.alerts.length + '대가 점검 대상');
  }
  /* 4-9 점검 앱 */
  function s9() {
    var p = P(8); if (!p) return;
    var a = cur(), r = req();
    p.querySelector('.top9 span').textContent = D.week;
    var al = p.querySelector('.al9'); al.innerHTML = '<i></i>점검 대상 <b class="cu" data-to="' + D.alerts.length + '" data-dp="0" data-d=".5">0</b>대';
    var lst = p.querySelector('.lst9'); lst.innerHTML = D.alerts.slice(0, 6).map(function (x, i) { return '<div class="it' + (i === S.focus ? ' sel' : '') + '"><b>' + esc(x.device_id) + '</b><span>' + x.score.toFixed(2) + '</span></div>'; }).join('');
    var gn = p.querySelector('.gn'); gn.innerHTML = '<span class="cu" data-to="' + a.score.toFixed(3) + '" data-dp="2" data-d="1.2">0</span>';
    var gf = p.querySelector('.gf'); if (gf) gf.style.setProperty('--to', (628.3 * (1 - Math.min(1, a.score * 2))).toFixed(1));
    p.querySelector('.id2').textContent = a.device_id + ' · ' + a.model;
    p.querySelector('.bs').textContent = '위험 점수 · 같은 주 ' + D.n + '대 중 ' + a.rank + '위 · 아래 이유로 점검 대상';
    var rs = (r && r.reasons) || [], W = function (n) { var m = n.match(/상위 (\d+)%/); var v = m ? +m[1] : 10; return v <= 1 ? 100 : v <= 4 ? 80 : v <= 10 ? 62 : 45; };
    [].forEach.call(p.querySelectorAll('.wy'), function (w, i) {
      var x = rs[i]; if (!x) { w.style.display = 'none'; return; }
      w.style.display = ''; w.style.setProperty('--w', W(x.note) + '%');
      w.querySelector('span').textContent = lab(x.label) + ' ' + nf(x.value);
      w.querySelector('code').textContent = x.note.replace('같은 주 전체 장비 중 ', '');
    });
    badge(8);
  }
  /* 4-10 점검 요청서 */
  function s10() {
    var p = P(9); if (!p) return;
    var r = req(), rs = r.reasons, tx = p.querySelector('.doc .tx');
    if (tx) tx.dataset.t = r.body.replace(/\n승인자:.*$/m, '').trim();
    var g = p.querySelectorAll('.chp');
    var col = ['#ffffff', '#ffd21f', '#ff7a2f'];
    [].forEach.call(g, function (c, i) {
      var x = rs[i]; if (!x) { c.style.display = 'none'; return; }
      c.style.display = '';
      c.querySelector('.cv1').textContent = nf(x.value); c.querySelector('.cv2').textContent = lab(x.label);
    });
    var core = p.querySelector('.ct1'); if (core) core.textContent = r.provider === 'template' ? '설명' : 'LLM';
    badge(9, '요청 #' + r.id + ' · 설명 만들기: ' + (r.provider === 'template' ? '규칙 문장(LLM 미연결)' : r.provider));
  }
  /* 4-11 승인 */
  function s11() {
    var p = P(10); if (!p) return;
    var a = cur(), r = req(), card = p.querySelector('.ap2');
    card.classList.remove('done');
    p.querySelector('h4').textContent = '점검 요청 · ' + a.device_id;
    p.querySelector('.m2').textContent = a.model + ' · 요청 #' + r.id;
    var bg = p.querySelector('.big2'); bg.innerHTML = '<span class="cu" data-to="' + a.score.toFixed(3) + '" data-dp="2" data-d=".8">0</span>';
    p.querySelector('.m3').innerHTML = '위험 점수 · ' + a.rank + '위 / ' + r.n + '대<br>교체 지시가 아니라 점검 요청입니다';
    var btn = p.querySelector('.btn2'); btn.style.cursor = 'pointer'; btn.title = '눌러서 승인';
    var h = p.querySelector('.hint11');
    if (!h) { h = document.createElement('div'); h.className = 'hint11'; p.querySelector('.btns').insertAdjacentElement('afterend', h); }
    h.textContent = '사람이 하는 일은 이 버튼 한 번입니다 — 눌러 보세요';
    btn.onclick = function (ev) { ev.stopPropagation(); approve(p, card, h); };
    badge(10, '승인하면 실제로 POST /requests/' + r.id + '/decision');
  }
  function approve(p, card, hint) {
    if (S.approved) return;
    var r = req(), body = { approver: ME, decision: 'approve', comment: '점검 진행' };
    var finish = function (resp, notifs, events, how) {
      S.approved = true; S.resp = resp; S.notifs = notifs; S.events = events; S.how = how;
      card.classList.add('done'); hint.textContent = '승인됨 — 기록됐습니다';
      s12(); s13(); s15();
    };
    if (LIVE) {
      api('/requests/' + r.id + '/decision', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function (resp) {
        return Promise.all([api('/notifications?limit=5'), api('/events?limit=6')]).then(function (x) { finish(resp, x[0].notifications, x[1].events, 'live'); });
      }, function (e) { hint.textContent = e.status === 409 ? '이미 결정된 요청입니다(서비스가 거절: 409)' : '서비스 응답 없음: ' + e.message; });
    } else {
      var ap = (window.LIVE_SNAPSHOT || {}).approve;
      if (ap) finish(ap.response, ap.notifications, ap.events, 'rec');
    }
  }
  /* 4-12 알림 */
  function s12() {
    var p = P(11); if (!p) return;
    var a = cur(), n = S.notifs, nb = p.querySelectorAll('.nb'), chip = p.querySelector('.chip12');
    chip.innerHTML = S.approved ? '<b>승인됨 ✓</b><span>' + esc(a.device_id) + '</span>' : '<b>승인 대기</b><span>' + esc(a.device_id) + '</span>';
    var lk = p.querySelector('.lk'); if (lk) lk.textContent = '알림';
    var item = function (x) { return x ? '<b>' + esc(x.message) + '</b><span>' + esc(x.at.slice(0, 16)) + '</span>' : ''; };
    var set = function (el, x) { if (!el) return; var d = el.querySelector('div'); if (x) { el.style.display = ''; d.innerHTML = item(x); } else el.style.display = 'none'; };
    set(nb[0], n[0]); set(nb[1], n[1]);
    var nt = p.querySelector('.note12'); if (nt) nt.innerHTML = '알림 주소(웹훅)만<br>넣으면 고객사<br>메신저로 갑니다';
    badge(11, '알림 ' + n.length + '건 중 최근 2건');
  }
  /* 4-13 기록 */
  function s13() {
    var p = P(12); if (!p) return;
    var r = req(), body = p.querySelector('.t13 .body');
    var tb = p.querySelector('.tb13 tbody'), ev = S.events || [];
    if (S.approved) {
      body.innerHTML = '<div class="ln"><b style="color:var(--y)">POST /requests/' + r.id + '/decision</b></div><div class="ln dim">{"approver": "' + ME + '", "decision": "approve"}</div><div class="ln">→ 200 ' + esc(JSON.stringify(S.resp)) + '</div>';
    } else {
      body.innerHTML = '<div class="ln dim">GET /events</div><div class="ln">→ 200 · 승인 전 기록 ' + ev.length + '건</div>';
    }
    var bar = p.querySelector('.tb13 .bar span'); if (bar) bar.textContent = 'sqlite · events';
    var th = p.querySelectorAll('.tb13 thead th'); if (th.length >= 2) { th[0].textContent = '시각'; th[1].textContent = '누가 · 한 일 · 내용'; }
    tb.innerHTML = ev.slice(0, 3).reverse().map(function (e, i, arr) {
      var last = i === arr.length - 1 && S.approved;
      return '<tr' + (last ? ' class="new" style="--i:3.2"' : '') + '><td>' + esc(e.at.slice(11, 19)) + '</td><td>' + esc(e.actor) + ' · ' + esc(e.action) + ' · ' + esc(e.ref || '') + ' · ' + esc(e.detail || '') + '</td></tr>';
    }).join('');
    badge(12);
  }
  /* 4-14 스케줄러 한 번 */
  function s14() {
    var p = P(13); if (!p) return;
    var j = D.jobs && D.jobs[D.jobs.length - 1]; if (!j) return;
    var t = p.querySelector('.t14 .typ'); if (t) t.dataset.t = 'python -m app.scheduler --once';
    var bar = p.querySelector('.t14 .bar span'); if (bar) bar.textContent = 'service/10';
    var body = p.querySelector('.t14 .body'), cmd = body.querySelector('.cmd');
    [].slice.call(body.querySelectorAll('.ln')).forEach(function (x) { x.remove(); });
    var ing = j.ingest, sc = j.score, rq = j.requests;
    var lines = [
      ['dim', '입력  새 파일 ' + ing.files + '개 · 기록 ' + nf(ing.records) + '행 · 센서 ' + nf(ing.monitor_rows) + '줄'],
      ['ok', '<i>✔</i> 점수  ' + nf(sc.devices) + '대 계산 → 점검 대상 ' + sc.flagged + '대'],
      ['ok', '<i>✔</i> 요청서  새로 ' + rq.created + '건 · 승인 대기'],
      ['ok', '<i>✔</i> 감시  경고 ' + j.monitor.length + '건'],
      ['ok', '<i>✔</i> 결과  ' + (j.ok ? '정상 끝' : '실패')]
    ];
    lines.forEach(function (l, i) { var d = document.createElement('div'); d.className = 'ln ' + l[0]; d.style.setProperty('--i', i); d.innerHTML = l[1]; body.appendChild(d); });
    var ct = p.querySelectorAll('.row14 .ct');
    var set = function (c, b, s, em) { if (!c) return; c.querySelector('b').textContent = b; c.querySelector('span').textContent = s; c.querySelector('em').textContent = em; };
    set(ct[0], '입력', ing.files + '개 파일', '읽음'); set(ct[1], '점수', sc.flagged + '대 선정', '계산됨'); set(ct[2], '요청서', rq.created + '건', '승인 대기');
    var bw = p.querySelector('.bw .bar span'); if (bw) bw.textContent = BASE.replace(/^https?:\/\//, '') + '/alerts';
    [].forEach.call(p.querySelectorAll('.bw .mb s'), function (s, i) { var a = D.alerts[i]; if (a) s.style.setProperty('--w', Math.round(a.score * 220) + '%'); });
    badge(13, '매주 토요일 06:00 자동 · 지금은 한 번만 실행한 결과');
  }
  /* 4-15 흐름 한 줄 */
  function s15() {
    var r = req(), rs = r.reasons;
    window.LIVE_TX = [rs[0] ? nf(rs[0].value) : '', '→ 200', '저장됨', cur().score.toFixed(2), '점검 대상', S.approved ? '승인됨' : '승인 대기', S.approved ? '기록됨' : '기록 전'];
    var p = P(14); if (!p) return;
    var em = p.querySelector('.run em'); if (em) em.textContent = window.LIVE_TX[0];
    [].forEach.call(p.querySelectorAll('.fn b'), function (b) { if (b.textContent === '경고') b.textContent = '점검 대상'; });
    [].forEach.call(p.querySelectorAll('.fn small'), function (s) {
      var t = s.textContent;
      s.textContent = t === 'POST /ingest' ? 'POST /records' : t === 'smart_weekly' ? 'records' : t === 'POST /checks' ? 'POST /decision' : t === 'LightGBM' ? 'sklearn HGB' : t === '72.08%' ? cur().score.toFixed(2) : t === '경고' ? '점검 대상' : t;
    });
    badge(14);
  }
  /* 4-16 입구만 바꿉니다 */
  function s16() {
    var p = P(15); if (!p) return;
    [].forEach.call(p.querySelectorAll('svg text'), function (t) { if (t.textContent === 'POST /ingest') t.textContent = 'POST /records'; });
    badge(15);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.__live = { state: S, bind: bindAll };
})();
