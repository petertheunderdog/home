/* 차곡 · 우리집 가계부 PWA
 * 데이터는 구글 시트(Apps Script API)에 있고, 이 앱은 화면만 담당해요.
 * 열 때는 폰에 저장해 둔 마지막 화면을 바로 보여주고, 뒤에서 최신 데이터를 받아와요. */
'use strict';
const VERSION = '1.6.3';
const API = 'https://script.google.com/macros/s/AKfycbyxgtCCZJEixEnxgHr_g-XbBrFy4j7oqd0GTJ7GK29Z3okMu5Kk8JN_FBFjkBSBsMXkdg/exec';
const SHEET_URL = 'https://docs.google.com/spreadsheets/d/1O9fVSgn2GEPlz2eURBd0J_kQzQH5vuwphPRmo1yAco4/edit';
const GUBUN_ORDER = ['변동', '고정', '수입', '회사경비', '저축'];
const GOOGLE_CLIENT_ID = '1022673988298-t7kv7qqbld5fgovvujputd0uhuef2l7f.apps.googleusercontent.com';
const REDIRECT_URI = 'https://petertheunderdog.github.io/home/';

const S = {
  key: localStorage.getItem('gb.key') || readCookie('gb_key'),
  user: localStorage.getItem('gb.user') || '',
  cfg: readJ('gb.cfg'),
  ym: null, data: null, tab: 'home', led: 'sum',
  baby: bNorm(readJ('gb.baby')), babyAt: 0, bview: 'list', bcat: 'all', bopen: {},
  alb: readJ('gb.alb'), albAt: 0, thumbs: {}, albMode: 'cal', albYm: null, albDay: null, albLimit: 60,
  home: readJ('gb.home'), homeAt: 0, reTab: 'home',
  filter: 'all', cat: '', q: '',
  loading: 0, fetchedAt: {}, err: ''
};

/* 탭 · 화면 아이콘 (선 아이콘, currentColor) */
const SV = (d) => '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
const IC = {
  home: SV('<path d="M3.5 10.5 12 3.5l8.5 7V20a1 1 0 0 1-1 1H15v-6h-6v6H4.5a1 1 0 0 1-1-1z"/>'),
  tx: SV('<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>'),
  asset: SV('<path d="M4 20h16"/><path d="M5 16l4.5-5 3.5 3 6-7"/><path d="M15 7h4v4"/>'),
  baby: SV('<path d="M12 4v6h8a7.5 7.5 0 0 0-8-6z"/><path d="M2.5 6H5l1.6 5.4A3 3 0 0 0 9.5 13.5H17a3 3 0 0 0 3-3V10"/><circle cx="9" cy="18.5" r="1.8"/><circle cx="17" cy="18.5" r="1.8"/>'),
  re: SV('<path d="M4 20.5h16"/><path d="M6 20.5V6.5l6-3 6 3v14"/><path d="M9.5 9h.01M14.5 9h.01M9.5 12.5h.01M14.5 12.5h.01M10.5 20.5v-4h3v4"/>'),
  set: SV('<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>')
};

/* ────────── utils ────────── */
/* 아이폰은 홈 화면 앱과 사파리의 저장 공간이 따로라서, 홈 화면에 추가할 때 함께 복사되는 쿠키에도 연결 코드를 남겨둬요 */
function readCookie(n) { const m = document.cookie.match(new RegExp('(?:^|; )' + n + '=([^;]*)')); return m ? decodeURIComponent(m[1]) : ''; }
function saveKey(k) {
  localStorage.setItem('gb.key', k);
  document.cookie = 'gb_key=' + encodeURIComponent(k) + '; max-age=31536000; path=/; Secure; SameSite=Lax';
}
function clearKey() { localStorage.removeItem('gb.key'); document.cookie = 'gb_key=; max-age=0; path=/; Secure; SameSite=Lax'; }
function readJ(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
function writeJ(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 저장 공간 부족 등은 무시 */ } }
const $ = (id) => document.getElementById(id);
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function won(n) { n = Math.round(Number(n) || 0); return (n < 0 ? '-' : '') + '₩' + Math.abs(n).toLocaleString('ko-KR'); }
function num(n) { return Math.round(Number(n) || 0).toLocaleString('ko-KR'); }
function man(n) {
  n = Number(n) || 0; const a = Math.abs(n), s = n < 0 ? '-' : '';
  if (a >= 1e8) { const e = Math.floor(a / 1e8), m = Math.round((a % 1e8) / 1e4); return s + e + '억' + (m ? ' ' + m.toLocaleString('ko-KR') + '만' : ''); }
  if (a >= 1e4) return s + (a >= 1e6 ? Math.round(a / 1e4).toLocaleString('ko-KR') : (Math.round(a / 1e3) / 10).toLocaleString('ko-KR')) + '만';
  return s + a.toLocaleString('ko-KR');
}
function pad2(n) { return ('0' + n).slice(-2); }
function ymOf(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1); }
function ymShift(ym, k) { const p = ym.split('-'); return ymOf(new Date(+p[0], +p[1] - 1 + k, 1)); }
function ymLabel(ym) { const p = ym.split('-'); return (p[0] === String(new Date().getFullYear()) ? '' : p[0] + '년 ') + Number(p[1]) + '월'; }
function todayIso() { const d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
function ago(iso) {
  if (!iso) return '';
  const t = new Date(iso).getTime(); if (!t) return '';
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return '방금'; if (m < 60) return m + '분 전';
  const h = Math.round(m / 60); if (h < 24) return h + '시간 전';
  const d = new Date(iso); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}
let toastT = 0;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2000); }
function haptic() { try { navigator.vibrate && navigator.vibrate(8); } catch (e) { /* noop */ } }

/* ────────── API ────────── */
async function api(fn, ...args) {
  const ctl = new AbortController();
  const to = setTimeout(() => ctl.abort(), 30000);
  try {
    const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'app', key: S.key, fn, args }), signal: ctl.signal, redirect: 'follow' });
    const j = await r.json();
    if (!j.ok) {
      if (j.error === 'unauthorized') { disconnect('다시 로그인해 주세요.'); }
      throw new Error(j.error || '서버 오류');
    }
    if (j.user && j.user !== S.user) { S.user = j.user; localStorage.setItem('gb.user', j.user); }
    return j.data;
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('응답이 늦어요. 잠시 후 다시 시도해 주세요.');
    if (!navigator.onLine) throw new Error('인터넷 연결을 확인해 주세요.');
    throw e;
  } finally { clearTimeout(to); }
}

function setLoading(on) {
  S.loading = Math.max(0, S.loading + (on ? 1 : -1));
  $('refresh').classList.toggle('spin', S.loading > 0);
  renderStatus();
}

/* 쓰기 작업: 서버가 새 월 데이터를 돌려주면 그대로 반영 */
async function write(fn, args, okMsg) {
  setLoading(true);
  try {
    const d = await api(fn, ...args);
    if (d && d.month && d.rows) applyMonth(d);
    if (okMsg) toast(okMsg);
    haptic();
    return d;
  } catch (e) { toast(e.message); throw e; } finally { setLoading(false); }
}

/* ────────── 데이터 흐름 ────────── */
function applyMonth(d) {
  writeJ('gb.m.' + d.month, d);
  S.fetchedAt[d.month] = Date.now();
  if (d.month === S.ym) { S.data = d; S.err = ''; render(); }
}

async function boot() {
  const ym = S.ym;
  loadBaby(true);
  loadAlbum(true);
  loadHome(true);
  setLoading(true);
  try {
    const d = await api('boot', ym);
    S.cfg = d.config; writeJ('gb.cfg', d.config);
    applyMonth(d.month);
  } catch (e) { S.err = e.message; renderStatus(); } finally { setLoading(false); }
}

async function loadMonth(ym, force) {
  S.ym = ym;
  S.data = readJ('gb.m.' + ym);
  render();
  if (!force && S.fetchedAt[ym] && Date.now() - S.fetchedAt[ym] < 60000) return;
  setLoading(true);
  try { applyMonth(await api('getMonthData', ym)); }
  catch (e) { S.err = e.message; renderStatus(); }
  finally { setLoading(false); }
}

/* ────────── PC 화면 (가로 1024px 이상) ──────────
   휴대폰은 아래 탭으로 화면을 나눠 보지만, PC는 탭 없이 한 화면에 다 보여줘요.
   위: 이번 달 개요 / 3단: 할 일·지출 분석 | 거래내역 표 | 짹짹이·6개월 흐름 / 아래: 자산·부동산, 짹짹이 준비물 */
const DESK = window.matchMedia('(min-width:1024px)');
function isDesk() { return DESK.matches; }
const DK_HOME = {};
const DK_MOVE = ['ledAsset', 'pgAsset', 'pgBaby'];
const DK_IC = {
  search: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  set: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/></svg>',
  down: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>'
};
function dkDday(due) { return due ? (due.left > 0 ? 'D-' + due.left : due.left === 0 ? 'D-day' : 'D+' + (-due.left)) : ''; }
function dkG(g) { return { 변동: 'v', 고정: 'f', 수입: 'i', 회사경비: 'c', 저축: 's' }[g] || 'f'; }

function deskMount(on) {
  document.body.classList.toggle('desk', on);
  let pg = $('pgDesk');
  if (on) {
    S.tab = 'home';
    if (!pg) {
      pg = document.createElement('section');
      pg.id = 'pgDesk'; pg.className = 'pg'; pg.dataset.p = 'desk';
      pg.innerHTML = '<div id="dkOv"></div>' +
        '<div class="dkGrid"><div class="dkCol" id="dkL"></div>' +
        '<div class="dkCol dkColM" id="dkM"><div class="card dkCard dkTx" id="dkTxCard">' +
          '<div class="dkCH"><h3>거래내역 <span class="dkMeta" id="dkCnt"></span></h3>' +
          '<label class="dkSearch">' + DK_IC.search + '<input id="dkQ" type="search" placeholder="가맹점, 내용, 금액 검색" autocomplete="off"></label></div>' +
          '<div class="dkFil" id="dkFil"></div>' +
          '<div class="dkTh"><span>내용</span><span>분류</span><span>결제수단</span><span class="r">금액</span></div>' +
          '<div class="dkTb" id="dkTb"></div></div></div>' +
        '<div class="dkCol" id="dkR"></div></div>' +
        '<div class="dkSec"><div class="dkSecCol"><div class="dkSecH" id="dkAssetH"><h2>자산</h2><span class="dkMeta" id="dkAssetMeta"></span></div><div id="dkAsset"></div></div>' +
        '<div class="dkSecCol"><div class="dkSecH" id="dkReH"><h2>부동산</h2></div><div id="dkRe"></div></div></div>' +
        '<div class="dkSecH dkBabyH" id="dkBabyH"><h2>짹짹이 준비물</h2><button class="dkBtn" id="dkBAdd">+ 메모 · 살 것 · 사진</button></div>' +
        '<div id="dkBaby"></div>';
      $('main').prepend(pg);
      $('dkBAdd').onclick = () => (S.bview === 'album' ? pickPhotos() : bPlusSheet());
      $('dkQ').oninput = () => { S.q = $('dkQ').value; dkTxRender(); };
      pg.addEventListener('click', (e) => { const t = e.target.closest('[data-dkb]'); if (t && !e.target.closest('a,button:not([data-dkb])')) dkBDetail(t.dataset.dkb); });
      $('dkFil').onclick = (e) => { const b = e.target.closest('[data-dkf]'); if (!b) return; S.filter = b.dataset.dkf; S.cat = ''; dkTxRender(); };
    }
    if ($('pgBaby').parentNode.id !== 'dkBaby') {
      DK_MOVE.forEach((id) => { const el = $(id); DK_HOME[id] = { parent: el.parentNode, next: el.nextSibling }; });
      $('dkAsset').appendChild($('ledAsset'));
      $('dkRe').appendChild($('pgAsset'));
      $('dkBaby').appendChild($('pgBaby'));
      $('ledSum').innerHTML = ''; $('pgHome').innerHTML = '';
      const st = $('status'); DK_HOME.status = { parent: st.parentNode, next: st.nextSibling };
      $('hdr').querySelector('.hr').prepend(st);
    }
    $('ledAsset').hidden = false;
    if ($('dkQ').value !== (S.q || '')) $('dkQ').value = S.q || '';
    let sb = $('setBtn');
    if (!sb) {
      sb = document.createElement('button');
      sb.className = 'ic'; sb.id = 'setBtn'; sb.setAttribute('aria-label', '설정'); sb.innerHTML = DK_IC.set;
      sb.onclick = () => deskSet(!S.deskSet);
      $('refresh').after(sb);
    }
    sb.hidden = false;
  } else if (pg) {
    if ($('pgBaby').parentNode.id === 'dkBaby') {
      DK_MOVE.slice().reverse().forEach((id) => { const h = DK_HOME[id]; if (h) h.parent.insertBefore($(id), h.next && h.next.parentNode === h.parent ? h.next : null); });
      const h = DK_HOME.status; if (h) h.parent.insertBefore($('status'), h.next && h.next.parentNode === h.parent ? h.next : null);
    }
    if ($('setBtn')) $('setBtn').hidden = true;
  }
}
function deskSet(on) {
  S.deskSet = !!on;
  document.body.classList.toggle('dset', S.deskSet);
  if (S.deskSet) { renderDeskSet(); $('scrim').hidden = false; }
  else if (!$('sheet').classList.contains('on')) $('scrim').hidden = true;
}
function renderDeskSet() {
  if (!S.data) return;
  renderSet();
  $('pgSet').insertAdjacentHTML('afterbegin', '<div class="dkSecH dksh"><h2>설정</h2><button class="dkBtn" id="dkSetX">닫기</button></div>');
  $('dkSetX').onclick = () => deskSet(false);
}

/* 위: 이번 달 개요 (총지출과 예산 + 숫자 6개) */
function dkOverview(d) {
  const ov = d.ov || {}, budget = d.budget || 0, v = d.variable || 0, fx = d.fixed || 0, planned = d.plannedFixed || 0;
  const pct = budget ? v / budget : 0;
  const t = ov.totals || { asset: 0, debt: 0, net: 0 };
  let chg = '자산 ' + man(t.asset) + ' · 부채 ' + man(t.debt), chgCls = '';
  if (ov.change30 && (ov.hist || []).length > 1) {
    const a = ov.change30.amt;
    chg = (a > 0 ? '▲ ' : a < 0 ? '▼ ' : '') + man(Math.abs(a)) + ' · ' + ov.change30.from.slice(5).replace('-', '/') + ' 대비';
    chgCls = a > 0 ? 'good' : a < 0 ? 'bad' : '';
  }
  let bud;
  if (budget) {
    const left = budget - v, pr = d.pace && d.pace.projected;
    bud = '<div class="dkBud"><div class="r1"><span>변동지출 예산</span><span class="num"><b>' + man(v) + '</b> / ' + man(budget) + '</span></div>' +
      '<div class="dkBar' + (pct > 1 ? ' over' : '') + '"><i style="width:' + Math.min(100, pct * 100) + '%"></i>' + (pr && v ? '<s title="이 속도면 월말" style="left:' + Math.min(100, pr / budget * 100) + '%"></s>' : '') + '</div>' +
      '<div class="r2">' + (left >= 0 ? '<span class="good">' + man(left) + ' 남음</span>' : '<span class="bad">' + man(-left) + ' 초과</span>') +
      (pr && v ? '<span>' + d.pace.day + '일째 · 이 속도면 월말 ' + man(pr) + (pr > budget ? ' <em class="bad">초과 예상</em>' : '') + '</span>' : '') + '</div></div>';
  } else bud = '<div class="dkBud"><div class="r2"><span>변동지출 예산을 정하면 남은 금액을 보여줘요</span></div></div>';
  const hero = '<div class="dkHero"><div class="lab">' + Number(d.month.slice(5)) + '월 총지출 <small>변동 + 고정</small></div>' +
    '<div class="dkBig num">' + num(v + fx) + '<small>원</small></div>' +
    '<div class="dkSplit"><span><i class="gd g-v"></i>변동 ' + man(v) + '</span><span><i class="gd g-f"></i>고정 ' + man(fx) + (planned ? ' <small>예정 ' + man(planned) + ' 포함</small>' : '') + '</span>' +
    (d.company ? '<span><i class="gd g-c"></i>회사경비 ' + man(d.company) + ' <small>별도</small></span>' : '') + '</div>' + bud + '</div>';
  const due = S.baby ? bDue() : null;
  const m = (lab, val, sub, cls, go) => '<div class="dkM' + (go ? ' link' : '') + '"' + (go ? ' data-go="' + go + '"' : '') + '><div class="lab">' + lab + (go ? '<span class="go">›</span>' : '') + '</div><div class="v num ' + (cls || '') + '">' + val + '</div><div class="s">' + sub + '</div></div>';
  return '<div class="dkOv">' + hero + '<div class="dkMs">' +
    m('남은 돈', won(d.remain), prePay(d) ? '월급 입금 전' : (d.savings ? '저축 ' + man(d.savings) + '원 반영' : '저축 계획 없음'), d.remain < 0 && !prePay(d) ? 'neg' : '') +
    m('수입', won(d.income), d.income ? '이번 달 들어온 돈' : '아직 없음', d.income ? 'inc' : 'mute') +
    m('고정지출', won(fx), planned ? '예정 ' + man(planned) + '원 포함' : '모두 확정', '') +
    m('회사경비', won(d.company), '정산 예정 · 지출에서 제외', d.company ? 'co' : 'mute') +
    m('순자산', won(t.net), '<span class="' + chgCls + '">' + esc(chg) + '</span>', '', 'txasset') +
    m('짹짹이', due ? dkDday(due) : '-', due ? '예정일 ' + esc(due.due.slice(5).replace('-', '/')) + (due.left > 0 && due.w >= 0 ? ' · 임신 ' + due.w + '주 ' + due.d + '일' : '') : '예정일 미입력', '', 'baby') +
    '</div></div>';
}

/* 왼쪽: 할 일 (확인 필요 + 날짜 지난 예정) */
function dkTodo(d) {
  const od = (d.ov && d.ov.overdue) || [], rv = d.rows.filter((r) => r.review), n = rv.length + od.length;
  let h = '<div class="card dkCard" id="odCard"><div class="dkCH"><h3>할 일' + (n ? ' <span class="dkBadge">' + n + '</span>' : '') + '</h3>' +
    (n ? '<span class="dkMeta">' + [rv.length ? '확인 ' + rv.length : '', od.length ? '확정 ' + od.length : ''].filter(Boolean).join(' · ') + '</span>' : '') + '</div>';
  if (!n) return h + '<div class="dkEmpty"><b>✓</b>확인하거나 확정할 거래가 없어요</div></div>';
  const row = (nm, attr, meta, amt, btn) => '<div class="dkTd"><div class="l"><div class="nm" ' + attr + '>' + nm + '</div><div class="m">' + meta + '</div></div><div class="r"><b class="num">' + num(amt) + '</b>' + btn + '</div></div>';
  h += '<div class="dkTodoL">' +
    rv.map((r) => row(esc(r.memo || '-'), 'data-edit="' + r.row + '"', [esc(r.date), esc(r.pay || ''), esc(r.cat)].filter(Boolean).join(' · '), r.amt, '<button class="dkBtn pri" data-ok="' + r.row + '">맞아요</button>')).join('') +
    od.map((r) => row(esc(r.memo || '-'), r.ym === d.month ? 'data-edit="' + r.row + '"' : 'data-ym="' + esc(r.ym) + '" title="' + Number(r.ym.slice(5)) + '월로 이동"', [esc(r.iso.slice(5).replace('-', '/')), esc(r.pay || ''), esc(r.cat)].filter(Boolean).join(' · '), r.amt, '<button class="dkBtn pri" data-okp="' + r.row + '">나갔어요</button>')).join('') +
    '</div><div class="dkNote">계좌이체는 문자가 없어서 직접 확인해요. 이름을 누르면 고칠 수 있어요.</div></div>';
  return h;
}

/* 왼쪽: 어디에 썼나 */
function dkCats(d) {
  if (!(d.cats && d.cats.length)) return '';
  const v = d.variable || 1;
  return '<div class="card dkCard"><div class="dkCH"><h3>어디에 썼나</h3><span class="dkMeta">변동 ' + man(d.variable) + '</span></div>' +
    d.cats.slice(0, 8).map((c) => '<div class="dkCat" data-cat="' + esc(c.name) + '"><span class="n">' + esc(c.name) + '</span><span class="b"><i style="width:' + Math.max(2, c.pctMax * 100) + '%"></i></span><span class="v num">' + man(c.amt) + '</span><span class="p num">' + Math.round(c.amt / v * 100) + '%</span></div>').join('') + '</div>';
}

/* 오른쪽: 짹짹이 요약 */
function dkBabyCard() {
  if (!S.baby) return '<div class="card dkCard"><div class="skel" style="width:40%"></div><div class="skel" style="height:60px"></div><div class="skel"></div></div>';
  const sm = bSummary(), due = bDue(), memos = (S.baby.memos || []).filter((m) => m.st === '열림');
  let h = '<div class="card dkCard dkBabyC"><div class="dkCH"><h3>짹짹이</h3>' + (due ? '<span class="dkMeta"><b>' + dkDday(due) + '</b>' + (due.left > 0 && due.w >= 0 ? ' · 임신 ' + due.w + '주 ' + due.d + '일' : '') + '</span>' : '') + '</div>';
  h += homePhotos();
  h += '<div class="dkTri"><div><b class="num">' + sm.conf.length + '</b><span>구매 예정</span></div><div><b class="num">' + sm.done.length + '</b><span>구매 완료</span></div><div><b class="num">' + sm.cand.length + '</b><span>후보</span></div></div>';
  if (sm.conf.length) h += '<div class="dkPicks">' + sm.conf.slice(0, 4).map((i) => { const b = bBest(i); return '<div class="dkPick" data-dkb="' + esc(i.id) + '"><span class="nm">' + esc(i.name.replace(/\s*\(.*\)$/, '')) + '</span><b class="num' + (b ? '' : ' na') + '">' + (b ? man(b.p) : '확인 중') + '</b></div>'; }).join('') + '</div>';
  if (sm.confKnown) h += '<div class="dkSum"><span>구매 예정 ' + sm.conf.length + '개 지금 사면</span><b class="num">' + man(sm.confSum) + '원</b></div>';
  if (memos.length) h += '<div class="dkMemo" data-go="baby" data-bv="memo"><span class="k">메모</span>' + bWhoChip(memos[0].by) + '<span class="t">' + esc(memos[0].text.split('\n')[0]) + '</span>' + (memos.length > 1 ? '<b class="cnt">' + memos.length + '</b>' : '') + '</div>';
  return h + '<button class="dkLink" data-go="baby">준비물 전체 보기 ' + DK_IC.down + '</button></div>';
}

/* 오른쪽: 최근 6개월 */
function dkTrend(d) {
  const tr = ((d.ov && d.ov.trend) || []).slice(-6);
  if (!tr.length) return '';
  const mx = Math.max(1, ...tr.map((t) => Math.max(t.income, t.fixed + t.variable)));
  return '<div class="card dkCard"><div class="dkCH"><h3>최근 6개월</h3><span class="dkLeg"><span><i class="li"></i>수입</span><span><i class="ls"></i>지출</span></span></div><div class="dkChart">' +
    tr.map((t) => { const sp = t.fixed + t.variable, mo = Number(t.m.slice(5)); return '<div class="dkBarC' + (t.m === S.ym ? ' on' : '') + '" data-ym="' + t.m + '" title="' + mo + '월 · 수입 ' + man(t.income) + ' · 지출 ' + man(sp) + '"><div class="bars"><i class="bi" style="height:' + (t.income / mx * 100) + '%"></i><i class="bs" style="height:' + (sp / mx * 100) + '%"></i></div><b class="num">' + man(sp) + '</b><span>' + mo + '월</span></div>'; }).join('') +
    '</div></div>';
}

/* 가운데: 거래내역 표 */
function dkRow(r) {
  const cls = r.gubun === '수입' ? 'inc' : r.gubun === '회사경비' ? 'co' : '';
  const tags = (r.review ? '<span class="tag rv">확인</span>' : '') + (r.planned ? '<span class="tag pl">예정</span>' : '') + (r.isNew && !r.review ? '<span class="tag nw">NEW</span>' : '');
  return '<div class="dkTr' + (r.planned ? ' plan' : '') + '" data-edit="' + r.row + '"><span class="c1"><i class="gd g-' + dkG(r.gubun) + '" title="' + esc(r.gubun) + '"></i><span class="nm">' + esc(r.memo || r.cat || '-') + '</span>' + tags + '</span>' +
    '<span class="c2">' + esc(r.cat || '') + '</span><span class="c3">' + esc(r.pay || '') + '</span><span class="c4 num ' + cls + '">' + (r.gubun === '수입' ? '+' : '') + num(r.amt) + '</span></div>';
}
function dkTxRender() {
  const d = S.data; if (!d || !$('dkTb')) return;
  const nRv = d.rows.filter((r) => r.review).length;
  const chips = [['all', '전체'], ['변동', '변동'], ['고정', '고정'], ['수입', '수입'], ['회사경비', '회사경비'], ['review', '확인 필요' + (nRv ? ' ' + nRv : '')]];
  $('dkFil').innerHTML = (S.cat ? '<button class="on" data-dkf="all">' + esc(S.cat) + ' ✕</button>' : '') +
    chips.map((c) => '<button class="' + (S.filter === c[0] && !S.cat ? 'on' : '') + '" data-dkf="' + c[0] + '">' + c[1] + '</button>').join('');
  const q = (S.q || '').trim().toLowerCase();
  const rows = d.rows.filter((r) => {
    if (S.cat && !(r.gubun === '변동' && r.cat === S.cat)) return false;
    if (!S.cat && S.filter === 'review' && !r.review) return false;
    if (!S.cat && S.filter !== 'all' && S.filter !== 'review' && r.gubun !== S.filter) return false;
    if (q) { const hay = (r.memo + ' ' + r.cat + ' ' + r.pay + ' ' + r.src + ' ' + r.amt).toLowerCase(); if (hay.indexOf(q) < 0) return false; }
    return true;
  });
  $('dkCnt').textContent = rows.length === d.rows.length ? rows.length + '건' : rows.length + ' / ' + d.rows.length + '건';
  if (!rows.length) { $('dkTb').innerHTML = '<div class="dkEmpty">조건에 맞는 거래가 없어요</div>'; return; }
  const wd = ['일', '월', '화', '수', '목', '금', '토'], groups = [];
  rows.filter((r) => !r.planned).forEach((r) => { const g = groups[groups.length - 1]; if (g && g.day === r.iso) g.rows.push(r); else groups.push({ day: r.iso, rows: [r] }); });
  const plans = rows.filter((r) => r.planned).sort((a, b) => (a.iso < b.iso ? -1 : 1));
  $('dkTb').innerHTML = groups.map((g) => {
    const dt = new Date(g.day + 'T00:00:00');
    const spend = g.rows.filter((r) => r.gubun === '변동' || r.gubun === '고정').reduce((a, r) => a + r.amt, 0);
    return '<div class="dkDay"><span>' + (dt.getMonth() + 1) + '월 ' + dt.getDate() + '일 <small>' + wd[dt.getDay()] + '요일</small></span><span class="num">' + (spend ? '-' + num(spend) : '') + '</span></div>' + g.rows.map(dkRow).join('');
  }).join('') +
    (plans.length ? '<div class="dkDay pl"><span>아직 안 나간 고정지출 <small>예정</small></span><span class="num">-' + num(plans.reduce((a, r) => a + r.amt, 0)) + '</span></div>' +
      plans.map((r) => dkRow(r).replace('<span class="c2">', '<span class="c2">' + esc(r.iso.slice(5).replace('-', '/')) + ' · ')).join('') : '');
}

/* 아래: 짹짹이 준비물 타일 (PC 전용). 크기를 맞추려고 내용은 줄이고, 자세한 건 눌러서 봐요.
   사진은 실제 상품 사진이 있을 때만 보여요. */
function dkBPrice(it) {
  const b = bBest(it), chg = bChange(it);
  if (it.status === '구매 완료' && it.paid) return { p: won(it.paid), d: '<span class="chg flat">결제</span>', s: '실제 결제 금액' };
  if (it.status === '물려받음·대여') return { p: '<span class="na">가격 확인 안 함</span>', d: '', s: '물려받거나 빌린 물건이에요' };
  if (b) {
    let d = '';
    if (chg) d = '<span class="chg ' + (chg < 0 ? 'pdown' : 'pup') + '">' + (chg < 0 ? '▼' : '▲') + num(Math.abs(chg)) + '</span>';
    else if (it.ref && b.p !== it.ref) { const pc = (b.p - it.ref) / it.ref * 100; d = '<span class="chg ' + (pc < 0 ? 'pdown' : 'pup') + '">기준가 ' + (pc > 0 ? '+' : '') + Math.round(pc) + '%</span>'; }
    return { p: won(b.p), d: d, s: esc(b.s) + ' · ' + esc(b.d.slice(5).replace('-', '/')) + (b.o ? '' : ' · <b class="warn">정품 미확인</b>') };
  }
  return { p: '', d: '', s: (it.shops || []).length ? '다음 가격 확인 때 채워져요' : '판매처 링크 없음' };
}
function dkBCard(it, nMemo) {
  const cls = bCls(it.status);
  const P = dkBPrice(it), shops = new Set((it.shops || []).map((x) => x.s)).size;
  const foot = [shops ? '판매처 ' + shops + '곳' : '', nMemo ? '메모 ' + nMemo : ''].filter(Boolean).join(' · ');
  return '<div class="card dkB' + cls + '" data-dkb="' + esc(it.id) + '">' +
    '<div class="dkBH"><div class="dkBT"><div class="tg"><span class="bbadge' + cls + '">' + esc(it.status) + '</span>' + (it.cat ? '<span class="ct">' + esc(it.cat) + '</span>' : '') + '</div>' +
    '<div class="nm">' + esc(it.name) + '</div></div>' + (it.img ? bImg(it, 'dkBImg') : '') + '</div>' +
    '<div class="pr num">' + (P.p ? P.p + ' ' + P.d : '<span class="na">가격 확인 전</span>') + '</div>' +
    '<div class="src">' + P.s + '</div>' +
    (it.note ? '<div class="note">' + esc(it.note) + '</div>' : '') +
    '<div class="ft"><span>' + (foot || '&nbsp;') + '</span><span class="go">자세히 ›</span></div></div>';
}
function dkBDetail(id) {
  const it = ((S.baby && S.baby.items) || []).find((x) => x.id === id); if (!it) return;
  const P = dkBPrice(it), jp = bJp(it), b = bBest(it);
  let jpH = '';
  if (jp) { const gap = b && jp.l ? b.p - jp.l : 0; jpH = '<div class="bjp">일본 최저 ' + esc(jp.s) + ' ' + (jp.jpy ? num(jp.jpy) + '엔' : '') + (jp.l ? ' · 배대지 포함 약 <b>' + won(jp.l) + '</b>' : '') + (gap > 0 ? ' · 한국보다 ' + man(gap) + '원 저렴' : '') + '</div>'; }
  openSheet('<h2>' + esc(it.name) + '</h2>' +
    '<div class="dkBD">' + (it.img ? bImg(it, 'dkBDImg') : '') + '<div><span class="bbadge' + bCls(it.status) + '">' + esc(it.status) + '</span>' +
    '<div class="bpr num">' + (P.p ? P.p + ' ' + P.d : '<span class="na">가격 확인 전</span>') + '</div><div class="bsrc">' + P.s + '</div>' + (it.ref ? '<div class="bsrc">기준가 ' + won(it.ref) + '</div>' : '') + '</div></div>' +
    (it.note ? '<div class="bnote dkBDn">' + esc(it.note) + '</div>' : '') + bSpark(it.trend) + jpH + String(bShops(it) || '').replace('<details', '<details open') +
    '<div class="sheet-acts"><button class="btn" id="dkBx">닫기</button><button class="btn primary" id="dkBe">상태 · 메모 고치기</button></div>');
  $('dkBx').onclick = closeSheet;
  $('dkBe').onclick = () => { closeSheet(); bItemSheet(id); };
}

function renderDesk() {
  deskMount(true);
  const d = S.data;
  if (!d) {
    $('dkOv').innerHTML = '<div class="dkOv"><div class="dkHero"><div class="skel" style="width:30%"></div><div class="skel" style="height:40px;width:60%"></div><div class="skel"></div></div><div class="dkMs"></div></div>';
    $('dkL').innerHTML = ''; $('dkR').innerHTML = dkBabyCard();
  } else {
    $('dkOv').innerHTML = dkOverview(d);
    $('dkL').innerHTML = dkTodo(d) + dkCats(d);
    dkTxRender();
    $('dkR').innerHTML = dkBabyCard() + dkTrend(d) + tripCard(d.trips || []);
    const t = (d.ov && d.ov.totals) || null;
    $('dkAssetMeta').textContent = t ? '순자산 ' + man(t.net) : '';
    renderAsset();
  }
  renderRe();
  renderBaby();
  if (S.deskSet) renderDeskSet();
}
function deskGo(tab) {
  if (tab === 'set') { deskSet(true); return; }
  if (S.deskSet) deskSet(false);
  render();
  if (tab === 'baby' || tab === 'home') { loadBaby(); loadAlbum(); }
  if (tab === 'asset') loadHome();
  const target = tab === 'baby' ? 'dkBabyH' : tab === 'asset' ? 'dkReH' : tab === 'tx' && S.led === 'asset' ? 'dkAssetH' : tab === 'tx' && S.led === 'list' ? 'dkTxCard' : '';
  const el = target && $(target);
  if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); if (target === 'dkTxCard') $('dkTb').scrollTop = 0; }
  else window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ────────── 렌더 ────────── */
function render() {
  renderHeader();
  renderStatus();
  if (isDesk()) { renderDesk(); return; }
  if (S.tab === 'baby') { renderBaby(); return; }
  if (S.tab === 'asset') { renderRe(); return; }
  if (!S.data) { renderSkeleton(); return; }
  if (S.tab === 'home') renderHome();
  if (S.tab === 'tx') renderLedger();
  if (S.tab === 'asset') renderAsset();
  if (S.tab === 'set') renderSet();
}

function renderHeader() {
  if (isDesk()) {
    $('prev').style.display = ''; $('next').style.display = '';
    $('title').textContent = S.ym.slice(0, 4) + '년 ' + Number(S.ym.slice(5)) + '월';
    $('addBtn').style.visibility = 'visible'; $('addBtn').setAttribute('aria-label', '거래 추가');
    renderBell(); return;
  }
  const monthTab = S.tab === 'tx' && S.led !== 'asset';
  $('prev').style.display = monthTab ? '' : 'none';
  $('next').style.display = monthTab ? '' : 'none';
  $('title').textContent = monthTab ? ymLabel(S.ym) + ' 금융' : ({ home: '차곡', tx: '금융', asset: '부동산', baby: '짹짹이', set: '설정' }[S.tab] || '');
  $('addBtn').style.visibility = S.tab === 'set' || S.tab === 'asset' || (S.tab === 'tx' && S.led === 'asset') ? 'hidden' : 'visible';
  $('addBtn').setAttribute('aria-label', S.tab === 'baby' ? '메모 · 살 것 추가' : '거래 추가');
  renderBell();
}

/* 가장 최근에 데이터가 들어온 시각: 실시간 수집 · 보완 수집 · 일일 정리 중 가장 늦은 것 */
function latestSync(sy) { return sy ? [sy.lastSms, sy.lastMac, sy.lastRun].filter(Boolean).sort().pop() || '' : ''; }
function renderStatus() {
  const el = $('status');
  if (S.err) { el.innerHTML = '<span class="bad">' + esc(S.err) + '</span>'; return; }
  if (S.loading) { el.textContent = '동기화 중…'; return; }
  if (S.tab === 'baby') { el.textContent = S.babyAt ? '최신 업데이트: ' + ago(new Date(S.babyAt).toISOString()) : ''; return; }
  const t = latestSync(S.data && S.data.ov && S.data.ov.sync);
  el.textContent = t ? '최신 업데이트: ' + ago(t) : '';
}

function renderSkeleton() {
  const pg = pageEl(S.tab);
  pg.innerHTML = '<div class="card"><div class="skel" style="width:40%"></div><div class="skel" style="height:34px;width:70%"></div><div class="skel"></div></div>' +
    '<div class="card"><div class="skel"></div><div class="skel"></div><div class="skel" style="width:60%"></div></div>';
}
function pageEl(t) { return { home: $('pgHome'), tx: $('ledSum'), asset: $('pgAsset'), baby: $('pgBaby'), set: $('pgSet') }[t]; }

/* 가계부: 요약 | 내역 */
function renderLedger() {
  [...$('ledSeg').children].forEach((b) => b.classList.toggle('on', b.dataset.led === S.led));
  $('ledSum').hidden = S.led !== 'sum';
  $('ledList').hidden = S.led !== 'list';
  $('ledAsset').hidden = S.led !== 'asset';
  if (S.led === 'sum') renderLedgerSum(); else if (S.led === 'asset') renderAsset(); else renderTx();
}
/* 이번 달인데 아직 수입이 없으면 '월급 입금 전'으로 보고, 남은 돈 마이너스를 빨간색으로 겁주지 않아요 */
function prePay(d) { return !!d && d.month === ymOf(new Date()) && !(d.income > 0); }
function sumParts(d) {
  const ov = d.ov || {};
  const budget = d.budget || 0, v = d.variable || 0, fx = d.fixed || 0;
  const pct = budget ? v / budget : 0;
  let line;
  if (!budget) line = '<span>변동지출 예산을 정하면 얼마나 남았는지 보여줘요</span>';
  else if (v > budget) line = '<span class="nw">' + man(budget) + '원 중 ' + man(v) + '원 사용</span> · <span class="nw bad">' + man(v - budget) + '원 초과</span>';
  else line = '<span class="nw">' + man(budget) + '원 중 ' + man(v) + '원 사용</span> · <span class="nw good">' + man(budget - v) + '원 남음</span>';
  let pace = '';
  if (d.pace && v && budget) {
    const p = d.pace.projected;
    pace = '<div class="sub"><span class="nw">' + d.pace.day + '일째</span> · <span class="nw">이 속도면 월말 변동지출</span> <span class="nw">약 ' + man(p) + '원' + (p > budget ? ' <span class="bad">(초과 예상)</span>' : '') + '</span></div>';
  }
  const planned = d.plannedFixed || 0;
  const reviews = d.rows.filter((r) => r.review);
  const recent = d.rows.filter((r) => !r.planned).slice(0, 5);
  const trend = (ov.trend || []).slice(-6);
  const tmax = Math.max(1, ...trend.map((t) => Math.max(t.income, t.fixed + t.variable)));

  const P = { hero: '', stats: '', rv: '', od: '', cats: '', trips: '', trend: '', recent: '', foot: '' };
  P.hero = '<div class="card"><div class="lab">이번 달 총지출 <small>변동 + 고정</small></div><div class="big num" id="hero">' + won(v + fx) + '</div>' +
    '<div class="sub"><span class="nw">변동 ' + man(v) + '</span> + <span class="nw">고정 ' + man(fx) + '</span></div>' +
    (planned || d.company ? '<div class="sub2">' + [planned ? '<span class="nw">고정 중 예정 ' + man(planned) + ' 포함</span>' : '', d.company ? '<span class="nw">회사경비 ' + man(d.company) + '은 별도</span>' : ''].filter(Boolean).join(' · ') + '</div>' : '') +
    '<div class="bud"><div class="lab">변동지출 예산</div>' +
    '<div class="bar' + (pct > 1 ? ' over' : '') + '"><div style="width:' + Math.min(100, pct * 100) + '%"></div></div>' +
    '<div class="sub">' + line + '</div>' + pace + '</div></div>';
  P.stats = '<div class="grid2">' +
    stat('수입', won(d.income), '', 'inc') +
    stat('고정지출', won(d.fixed), planned ? '예정 ' + man(planned) + '원 포함' : '모두 확정', '') +
    stat('회사경비', won(d.company), '정산 예정 · 지출 제외', 'co') +
    stat('남은 돈', won(d.remain), prePay(d) ? '월급 입금 전' : (d.savings ? '저축 ' + man(d.savings) + '원 반영' : '저축 계획 없음'), d.remain < 0 && !prePay(d) ? 'neg' : '') + '</div>';

  if (reviews.length) {
    P.rv = '<div class="card"><h3 class="sec">확인 필요 <small>' + reviews.length + '건</small></h3>' +
      reviews.map((r) => '<div class="rv"><div style="min-width:0"><div class="nm">' + esc(r.memo || '-') + '</div>' +
        '<div class="m num">' + [esc(r.date), esc(r.pay || ''), won(r.amt), esc(r.gubun + '/' + r.cat)].filter(Boolean).map((x) => '<span class="nw">' + x + '</span>').join(' · ') + '</div></div>' +
        '<div class="acts"><button class="btn" data-edit="' + r.row + '">고치기</button><button class="btn primary" data-ok="' + r.row + '">맞아요</button></div></div>').join('') + '</div>';
  }

  const od = ov.overdue || [];
  if (od.length) {
    P.od = '<div class="card" id="odCard"><h3 class="sec">확정 필요 <small>날짜 지난 예정 ' + od.length + '건</small></h3>' +
      od.map((r) => '<div class="rv"><div style="min-width:0"><div class="nm">' + esc(r.memo || '-') + '</div>' +
        '<div class="m num">' + [esc(r.iso.slice(5).replace('-', '/')), esc(r.pay || ''), won(r.amt), esc(r.gubun + '/' + r.cat)].filter(Boolean).map((x) => '<span class="nw">' + x + '</span>').join(' · ') + '</div></div>' +
        '<div class="acts">' + (r.ym === d.month ? '<button class="btn" data-edit="' + r.row + '">고치기</button>' : '<button class="btn" data-ym="' + esc(r.ym) + '">' + Number(r.ym.slice(5)) + '월 보기</button>') +
        '<button class="btn primary" data-okp="' + r.row + '">나갔어요</button></div></div>').join('') +
      '<div class="lab" style="margin-top:8px"><span class="nw">계좌이체는 문자가 없어서 직접 확인해요.</span> <span class="nw">실제로 나갔으면 "나갔어요",</span> <span class="nw">금액이 다르거나 안 나갔으면 "고치기"</span></div></div>';
  }

  if (d.cats && d.cats.length) {
    P.cats = '<div class="card"><h3 class="sec">어디에 썼나 <small>변동지출</small></h3>' +
      d.cats.slice(0, 6).map((c) => '<div class="cat" data-cat="' + esc(c.name) + '"><span>' + esc(c.name) + '</span><div class="b"><div style="width:' + (c.pctMax * 100) + '%"></div></div><span class="v num">' + man(c.amt) + '</span></div>').join('') + '</div>';
  }

  P.trips = tripCard(d.trips || []);

  if (trend.length) {
    P.trend = '<div class="card"><h3 class="sec">최근 6개월 <span class="legend"><span><i style="background:var(--good)"></i>수입</span><span><i style="background:var(--accent)"></i>지출</span></span></h3><div class="trend">' +
      trend.map((t) => '<div class="tcol' + (t.m === S.ym ? ' on' : '') + '" data-ym="' + t.m + '"><div class="tbars"><i style="height:' + (t.income / tmax * 96) + 'px"></i><i class="sp" style="height:' + ((t.fixed + t.variable) / tmax * 96) + 'px"></i></div><span>' + Number(t.m.slice(5)) + '월</span></div>').join('') +
      '</div></div>';
  }

  P.recent = '<div class="card"><h3 class="sec">최근 거래 <button data-led="list">전체 보기</button></h3>' +
    (recent.length ? '<div>' + recent.map(txRow).join('') + '</div>' : '<div class="empty">아직 거래가 없어요</div>') + '</div>';
  P.foot = '<div class="foot">카드 문자는 받는 즉시 기록돼요 · 1시간마다 자동 동기화</div>';
  return P;
}
function renderLedgerSum() {
  const P = sumParts(S.data);
  $('ledSum').innerHTML = P.hero + P.stats + P.rv + P.od + P.cats + P.trips + P.trend + P.recent + P.foot;
}

/* 홈: 우리집 전체를 한눈에 (2단 타일 + 넓은 카드) */
function tile(go, icon, lab, val, sub, cls) {
  return '<div class="tile' + (cls ? ' ' + cls : '') + '" data-go="' + go + '"><div class="tl">' + (icon || '') + '<span>' + lab + '</span></div><div class="tv num">' + val + '</div>' + (sub ? '<div class="ts">' + sub + '</div>' : '') + '</div>';
}
function homeDue() {
  const due = S.baby ? bDue() : null;
  return due ? '<div class="strip" data-go="baby">' + IC.baby + '<span>짹짹이 만나기까지 <b class="num">' + (due.left > 0 ? 'D-' + due.left : due.left === 0 ? 'D-day' : 'D+' + (-due.left)) + '</b></span>' + (due.left > 0 && due.w >= 0 ? '<small>임신 ' + due.w + '주 ' + due.d + '일</small>' : '') + '</div>' : '';
}
function homeBaby() {
  if (!S.baby) return '';
  let h = '';
    const sm = bSummary(), ev = bEvents(), memos = (S.baby.memos || []).filter((m) => m.st === '열림');
    // 가장 최근에 내려간 것부터, 같은 날이면 많이 내려간 순
    const lastDay = (i) => { const t = i.trend || []; return t.length ? t[t.length - 1][0] : ''; };
    const drops = sm.items.filter((i) => (i.status === '후보' || i.status === '구매 예정') && bChange(i) < 0).sort((a, b) => (lastDay(b) > lastDay(a) ? 1 : lastDay(b) < lastDay(a) ? -1 : bChange(a) - bChange(b)));
    const lines = [];
    if (drops.length) lines.push('<div class="hl1"><span class="k">가격</span><span class="hn">' + esc(drops[0].name.replace(/\s*\(.*\)$/, '')) + ' <b class="pdown">▼' + man(-bChange(drops[0])) + '</b>' + (drops.length > 1 ? ' 외 ' + (drops.length - 1) + '개' : '') + '</span></div>');
    if (ev.length) lines.push('<div class="hl1"><span class="k">행사</span><span class="hn">' + esc(ev[0].name) + ' ' + esc(ev[0].label) + '</span><b>' + esc(ev[0].tag) + '</b></div>');
    if (memos.length) lines.push('<div class="hl1" data-go="baby" data-bv="memo"><span class="k">메모</span>' + bWhoChip(memos[0].by) + '<span class="hn">' + esc(memos[0].text.split('\n')[0]) + '</span>' + (memos.length > 1 ? '<b class="cnt">' + memos.length + '</b>' : '') + '</div>');
    h += '<div class="card hsec cmp" data-go="baby"><h3 class="sec"><span class="st">' + IC.baby + '짹짹이</span><span class="hsum">예정 ' + sm.conf.length + ' · 완료 ' + sm.done.length + ' · 후보 ' + sm.cand.length + '<span class="chev">›</span></span></h3>' +
      '<div class="picks">' + sm.conf.slice(0, 4).map((i) => { const b = bBest(i); return '<div class="pick">' + bImg(i, 'hph') + '<div><div class="pn">' + esc(i.name.replace(/\s*\(.*\)$/, '')) + '</div><b class="num">' + (b ? man(b.p) : '확인 중') + '</b></div></div>'; }).join('') +
      (sm.conf.length ? '' : '<div class="ts">아직 구매 예정인 품목이 없어요</div>') + '</div>' +
      (sm.confKnown ? '<div class="ts tot">구매 예정 ' + sm.conf.length + '개 지금 사면 <b class="num">' + man(sm.confSum) + '원</b></div>' : '') +
      lines.join('') + '</div>';
  return h;
}
function renderHome() {
  // 원칙: 홈은 한 화면 안에서 '지금 상태 + 어디로 갈지'만. 자세한 건 각 탭에서.
  const d = S.data, ov = d.ov || {};
  let h = '';
  h += homePhotos();
  h += homeDue();
  const budget = d.budget || 0, v = d.variable || 0, pct = budget ? v / budget : 0;
  const spendAll = v + (d.fixed || 0);
  const reviews = d.rows.filter((r) => r.review).length;
  const t = ov.totals || { asset: 0, debt: 0, net: 0 };
  let chg = '<span class="nw">자산 ' + man(t.asset) + '</span> · <span class="nw">부채 ' + man(t.debt) + '</span>';
  if (ov.change30 && (ov.hist || []).length > 1) { const a = ov.change30.amt; chg = '<span class="chg ' + (a > 0 ? 'up' : a < 0 ? 'down' : 'flat') + '">' + (a > 0 ? '▲' : a < 0 ? '▼' : '') + man(Math.abs(a)) + '</span> <span class="nw">' + esc(ov.change30.from.slice(5).replace('-', '/')) + ' 대비</span>'; }
  const bsub = budget ? '<div class="bar sm' + (pct > 1 ? ' over' : '') + '"><div style="width:' + Math.min(100, pct * 100) + '%"></div></div>' +
    (v > budget ? '<span class="bad nw">변동 예산</span> <span class="bad nw">' + man(v - budget) + ' 초과</span>' : '<span class="good nw">변동 예산</span> <span class="good nw">' + man(budget - v) + ' 남음</span>') : '<span class="nw">변동 ' + man(v) + '</span> · <span class="nw">고정 ' + man(d.fixed || 0) + '</span>';
  h += '<div class="tiles">' +
    tile('tx', IC.tx, ymLabel(S.ym) + ' 총지출', man(spendAll), bsub) +
    tile('txasset', IC.asset, '순자산', man(t.net), chg) +
    tile('tx', '', '이번 달 남은 돈', '<span class="' + (d.remain < 0 && !prePay(d) ? 'neg' : '') + '">' + man(d.remain) + '</span>', prePay(d) ? '<span class="nw">월급 입금 전</span> · <span class="nw">지출 ' + man(spendAll) + '</span>' : '<span class="nw">수입 ' + man(d.income) + '</span> · <span class="nw">지출 ' + man(spendAll) + '</span>') +
    tile(reviews ? 'txrev' : 'tx', '', '확인할 거래', reviews ? '<span class="warn">' + reviews + '건</span>' : '없음', reviews ? '눌러서 바로 확인' : '모두 정리됐어요', reviews ? 'alert' : '') +
    '</div>';
  h += homeBaby();
  const last = d.rows.filter((r) => !r.planned)[0];
  if (last) h += '<div class="strip light" data-go="tx" data-led2="list"><span class="k">최근 거래</span><span class="hn">' + esc(last.memo || last.cat) + '</span><b class="num">' + num(last.amt) + '</b><span class="chev">›</span></div>';
  $('pgHome').innerHTML = h;
}
function stat(l, v, s, cls) { return '<div class="stat"><div class="lab">' + l + '</div><div class="v num ' + cls + '">' + v + '</div><div class="s">' + esc(s) + '</div></div>'; }

function txRow(r) {
  const sign = r.gubun === '수입' ? '+' : '';
  const cls = r.gubun === '수입' ? 'inc' : (r.gubun === '회사경비' ? 'co' : '');
  const tags = (r.review ? '<span class="tag rv">확인</span>' : '') + (r.planned ? '<span class="tag pl">예정</span>' : '') + (r.isNew && !r.review ? '<span class="tag nw">NEW</span>' : '');
  return '<div class="tx' + (r.planned ? ' plan' : '') + '" data-edit="' + r.row + '"><div class="l"><div class="nm">' + esc(r.memo || r.cat || '-') + tags + '</div>' +
    '<div class="m">' + esc(r.cat) + (r.pay ? ' · ' + esc(r.pay) : '') + '</div></div><div class="a num ' + cls + '">' + sign + num(r.amt) + '</div></div>';
}

/* 거래 */
function renderTx() {
  const d = S.data;
  const chips = [['all', '전체'], ['변동', '변동'], ['고정', '고정'], ['수입', '수입'], ['회사경비', '회사경비'], ['review', '확인 필요']];
  let ch = chips.map((c) => '<button class="chip' + (S.filter === c[0] && !S.cat ? ' on' : '') + '" data-f="' + c[0] + '">' + c[1] + '</button>').join('');
  if (S.cat) ch = '<button class="chip on" data-f="all">' + esc(S.cat) + ' ✕</button>' + ch;
  $('txChips').innerHTML = ch;
  const q = S.q.trim().toLowerCase();
  const rows = d.rows.filter((r) => {
    if (S.cat && !(r.gubun === '변동' && r.cat === S.cat)) return false;
    if (!S.cat && S.filter === 'review' && !r.review) return false;
    if (!S.cat && S.filter !== 'all' && S.filter !== 'review' && r.gubun !== S.filter) return false;
    if (q) { const hay = (r.memo + ' ' + r.cat + ' ' + r.pay + ' ' + r.src + ' ' + r.amt).toLowerCase(); if (hay.indexOf(q) < 0) return false; }
    return true;
  });
  if (!rows.length) { $('txList').innerHTML = '<div class="empty">조건에 맞는 거래가 없어요</div>'; return; }
  const groups = [];
  rows.filter((r) => !r.planned).forEach((r) => { const g = groups[groups.length - 1]; if (g && g.day === r.iso) g.rows.push(r); else groups.push({ day: r.iso, rows: [r] }); });
  const plans = rows.filter((r) => r.planned).sort((a, b) => (a.iso < b.iso ? -1 : 1));
  const wd = ['일', '월', '화', '수', '목', '금', '토'];
  $('txList').innerHTML = groups.map((g) => {
    const dt = new Date(g.day + 'T00:00:00');
    const spend = g.rows.filter((r) => r.gubun === '변동' || r.gubun === '고정').reduce((a, r) => a + r.amt, 0);
    return '<div class="day"><span>' + (dt.getMonth() + 1) + '월 ' + dt.getDate() + '일 ' + wd[dt.getDay()] + '요일</span><span class="num">' + (spend ? '-' + num(spend) : '') + '</span></div>' +
      '<div class="card tight">' + g.rows.map(txRow).join('') + '</div>';
  }).join('') +
    (plans.length ? '<div class="day"><span>아직 안 나간 고정지출 (예정)</span><span class="num">-' + num(plans.reduce((a, r) => a + r.amt, 0)) + '</span></div>' +
      '<div class="card tight">' + plans.map((r) => txRow(r).replace('<div class="m">', '<div class="m">' + esc(r.date) + ' · ')).join('') + '</div>' : '') +
    '<div class="foot">' + rows.length + '건</div>';
}

/* 자산 */
function renderAsset() {
  const ov = S.data.ov || {}, t = ov.totals || { asset: 0, debt: 0, net: 0 };
  const hist = ov.hist || [];
  let chg = '';
  if (ov.change30 && hist.length > 1) {
    const a = ov.change30.amt, cl = a > 0 ? 'up' : a < 0 ? 'down' : 'flat';
    chg = '<div class="chg ' + cl + '">' + (a > 0 ? '▲ ' : a < 0 ? '▼ ' : '') + won(Math.abs(a)) + ' <span style="color:var(--ink3);font-weight:500">' + esc(ov.change30.from.slice(5).replace('-', '/')) + ' 대비</span></div>';
  }
  // 전세보증금 · 전세대출은 부동산으로 묶고, 나머지(통장 · 저축 · 대출)를 금융으로 보여줘요
  const isRe = (a) => /전세|보증금|버팀목/.test(a.name);
  const all = ov.assets || [];
  const assets = all.filter((a) => a.kind !== '부채' && !isRe(a)), debts = all.filter((a) => a.kind === '부채' && !isRe(a));
  const reRows = all.filter(isRe);
  const sum = (l) => l.reduce((s, a) => s + (Number(a.amt) || 0), 0);
  const reNet = sum(reRows.filter((a) => a.kind !== '부채')) - sum(reRows.filter((a) => a.kind === '부채'));
  const finNet = sum(assets) - sum(debts);
  const row = (a) => '<div class="arow" data-asset="' + a.row + '"><div><div class="nm">' + esc(a.name) + (a.mode === '문자' ? '<span class="tag auto">문자 자동</span>' : '') + '</div>' +
    '<div class="m">' + esc([a.org, a.updated ? a.updated.slice(5).replace('-', '/') + ' 기준' : '값 없음'].filter(Boolean).join(' · ')) + '</div></div>' +
    '<div class="a num' + (a.kind === '부채' ? ' neg' : '') + '">' + num(a.amt) + '</div></div>';
  let h = '<div class="card"><div class="lab">순자산 (금융 + 부동산)</div><div class="big num">' + won(t.net) + '</div>' + chg + spark(hist) +
    '<div class="sub">금융 <b class="num">' + man(finNet) + '</b> · 부동산 <b class="num">' + man(reNet) + '</b></div></div>';
  h += '<div class="card"><h3 class="sec">통장 · 저축 <small class="num">' + man(sum(assets)) + '</small></h3>' + (assets.map(row).join('') || '<div class="empty">없음</div>') + '</div>';
  h += '<div class="card"><h3 class="sec">부채 <small class="num">' + man(sum(debts)) + '</small></h3>' + (debts.map(row).join('') || '<div class="empty">없음</div>') + '</div>';
  if (reRows.length) h += '<div class="card"><h3 class="sec">부동산 <button data-go="asset">' + man(reNet) + ' ›</button></h3>' + reRows.map(row).join('') +
    '<div class="sub">보증금에서 전세대출을 뺀 내 돈이에요 · 자세한 건 부동산 탭에서</div></div>';
  h += '<div class="foot">금액을 누르면 고칠 수 있어요 · 순자산은 하루 단위로 기록돼요</div>';
  $('ledAsset').innerHTML = h;
}
function spark(h) {
  if (h.length < 2) return '<div class="sub">기록이 쌓이면 추이가 보여요</div>';
  const W = 300, H = 70, p = 4; let mn = Infinity, mx = -Infinity;
  h.forEach((x) => { mn = Math.min(mn, x.net); mx = Math.max(mx, x.net); });
  if (mx === mn) { mx += 1; mn -= 1; }
  const X = (i) => p + (W - 2 * p) * i / (h.length - 1), Y = (v) => p + (H - 2 * p) * (1 - (v - mn) / (mx - mn));
  const dd = h.map((x, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(x.net).toFixed(1)).join(' ');
  return '<svg class="spark" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none"><path d="' + dd + ' L' + X(h.length - 1) + ' ' + H + ' L' + X(0) + ' ' + H + 'Z" fill="var(--accent-soft)"/>' +
    '<path d="' + dd + '" fill="none" stroke="var(--accent)" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>';
}

/* ────────── 부동산 ──────────
   자산 탭 안의 화면이에요: 현재 거주지 | 관심 매물.
   관심 단지의 전세 매물은 맥 루틴이 하루 한 번 네이버 부동산에서 확인하고, 실거래는 국토부 자료를 넣어요. */
(function reCss() {
  const st = document.createElement('style');
  st.textContent = '.reback{display:inline-block;font-size:14px;font-weight:600;color:var(--accent);padding:2px 0 10px}' +
    '.rebar{display:flex;height:8px;border-radius:4px;overflow:hidden;gap:2px;margin:2px 0 6px;background:var(--card2)}.rebar i{display:block;height:100%}' +
    '.arow .a small{display:block;font-size:11.5px;font-weight:500;color:var(--ink3);margin-top:1px}' +
    '.reli{list-style:none;margin:0;padding:0}.reli li{display:flex;justify-content:space-between;gap:10px;padding:10px 0;border-top:1px solid var(--line);font-size:13.5px}.reli li:first-child{border-top:0}' +
    '.reli .l{min-width:0}.reli .l a{color:var(--ink);text-decoration:none;font-weight:600}.reli .l small{display:block;color:var(--ink3);font-size:12px;margin-top:1px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.reli .r{flex:none;text-align:right;font-weight:600}.reli .r small{display:block;font-weight:500;color:var(--ink3);font-size:11.5px}' +
    '.rehd{font-size:13.5px;font-weight:700;margin:18px 0 4px}.rehd small{font-weight:500;margin-left:4px}' +
    '.recalc{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px}.recalc label{font-size:11.5px;color:var(--ink3)}.recalc .inp{padding:10px;font-size:15px;margin-top:3px}' +
    '.reout .srow{padding:10px 0;font-size:14px}.renote{font-size:12px;color:var(--ink3);margin-top:8px;line-height:1.5}.renote.warn{color:var(--co)}' +
    '.respark{width:100%;height:56px;display:block;margin-top:6px}';
  document.head.appendChild(st);
})();

async function loadHome(force) {
  if (!S.key) return;
  if (!force && S.homeAt && Date.now() - S.homeAt < 60000) return;
  S.homeAt = Date.now();
  try {
    const d = await api('homeGet');
    S.home = d; writeJ('gb.home', d);
    if (S.tab === 'asset' || isDesk()) render(); else renderBell();
  } catch (e) { S.homeAt = 0; if (S.tab === 'asset') toast(e.message); }
}
function hv(k) { const H = (S.home && S.home.home) || {}; return H[k] ? H[k].v : ''; }
function hm(k) { const H = (S.home && S.home.home) || {}; return H[k] ? H[k].m : ''; }
function hnum(v) { const n = Number(String(v == null ? '' : v).replace(/[^\d.\-]/g, '')); return isFinite(n) ? n : 0; }
function reDep() { const c = hnum(hv('계약서 보증금')), x = hnum(hv('추가 지급')), l = hnum(hv('대출')); return { contract: c, extra: x, total: c + x, loan: l, own: c + x - l }; }
function reCost() {
  const c = (S.home && S.home.cost) || {}, d = reDep(), rate = hnum(hv('대출 금리'));
  const it = c.interest ? c.interest.amt : Math.round(d.loan * rate / 100 / 12);
  const mg = c.mgmt ? c.mgmt.amt : hnum(hv('관리비'));
  return { interest: it, mgmt: mg, total: it + mg, fromLedger: !!(c.interest || c.mgmt) };
}
/* 4.15억처럼 억 단위로 짧게 */
function eok(n) { n = Number(n) || 0; return n >= 1e8 ? (Math.round(n / 1e6) / 100).toLocaleString('ko-KR', { maximumFractionDigits: 2 }) + '억' : man(n); }
function kmOrM(m) { m = Number(m) || 0; return m >= 1000 ? (Math.round(m / 100) / 10) + 'km' : m + 'm'; }
function reT(s) { return s ? new Date(s + ':00+09:00').getTime() : 0; }
function reFresh() { return ((S.home && S.home.watch) || []).reduce((s, x) => s + ((x.fresh || []).length), 0); }
function reTypeLine(x) {
  return [x.ex ? '전용 ' + Math.round(x.ex) + '㎡' : '', (x.room ? '방' + x.room : '') + (x.bath ? ' 욕' + x.bath : ''),
    x.st ? x.st + '역 ' + (x.sd ? kmOrM(x.sd) : '') : '',
    x.dist === 0 ? '지금 사는 건물' : x.dist ? '집에서 ' + kmOrM(x.dist) : ''].filter(Boolean).join(' · ');
}
function reCard() {
  if (!S.home) return '';
  const d = reDep(), c = reCost(), w = S.home.watch || [], f = reFresh();
  const mins = w.filter((x) => x.last && x.last.n).map((x) => x.last.min);
  return '<div class="card hsec" data-re="home"><h3 class="sec"><span class="st">' + IC.re + '부동산</span><button>자세히 ›</button></h3>' +
    '<div class="hrow"><span class="hn">' + esc(hv('거주지') || '현재 거주지') + ' · 전세</span><b class="num">' + man(d.total) + '</b></div>' +
    '<div class="hrow"><span class="hn">월 주거비 (이자 + 관리비)</span><b class="num">' + man(c.total) + '</b></div>' +
    '<div class="hrow" data-re="watch"><span class="hn">관심 단지 ' + w.length + '곳' + (f ? ' <span class="tag nw">새 매물 ' + f + '</span>' : '') + '</span><b class="num">' + (mins.length ? '전세 최저 ' + eok(Math.min(...mins)) : '매물 없음') + '</b></div></div>';
}
function renderRe() {
  const f = reFresh();
  let h = '<div class="seg pseg"><button data-retab="home" class="' + (S.reTab === 'home' ? 'on' : '') + '">현재 거주지</button>' +
    '<button data-retab="watch" class="' + (S.reTab === 'watch' ? 'on' : '') + '">관심 매물' + (f ? '<span class="cnt">' + f + '</span>' : '') + '</button></div>';
  if (!S.home) h += '<div class="card"><div class="skel" style="width:40%"></div><div class="skel" style="height:34px;width:70%"></div><div class="skel"></div></div>';
  else h += S.reTab === 'watch' ? reWatchView() : reHomeView();
  $('pgAsset').innerHTML = h;
}
function reHomeView() {
  const d = reDep(), c = reCost(), loanP = d.total ? Math.round(d.loan / d.total * 100) : 0;
  const start = String(hv('계약 시작') || ''), end = String(hv('계약 만기') || '');
  let left = '';
  if (/^\d{4}-\d{2}/.test(end)) { const p = end.split('-'), now = new Date(); const m = (+p[0] - now.getFullYear()) * 12 + (+p[1] - 1 - now.getMonth()); left = m > 0 ? m + '개월 남음' : '만기 지남'; }
  let h = '<div class="card"><div class="lab">' + esc([hv('거주지'), hv('타입'), hv('형태')].filter(Boolean).join(' · ')) + '</div>' +
    '<div class="big num">' + man(d.total) + '</div>' +
    '<div class="rebar"><i style="flex:' + Math.max(d.own, 0) + ';background:var(--accent)"></i><i style="flex:' + d.loan + ';background:color-mix(in srgb,var(--accent) 35%,transparent)"></i></div>' +
    '<div class="sub">내 돈 <b class="num">' + man(d.own) + '</b> · 대출 <b class="num">' + man(d.loan) + '</b> (' + loanP + '%)</div></div>';
  h += '<div class="card"><h3 class="sec">보증금</h3>' +
    '<div class="srow"><span>계약서 금액</span><span class="num">' + man(d.contract) + '</span></div>' +
    (d.extra ? '<div class="srow"><span>추가 지급' + (hm('추가 지급') ? '<div class="lab" style="font-size:12px">' + esc(hm('추가 지급')) + '</div>' : '') + '</span><span class="num">' + man(d.extra) + '</span></div>' : '') + '</div>';
  h += '<div class="card"><h3 class="sec">매달 드는 돈 <small>' + (c.fromLedger ? '최근 3개월 거래 평균' : '') + '</small></h3>' +
    '<div class="srow"><span>전세 이자<div class="lab" style="font-size:12px">' + esc([hm('대출') || '대출', man(d.loan), hv('대출 금리') ? '금리 ' + hv('대출 금리') + '%' : ''].filter(Boolean).join(' · ')) + '</div></span><span class="num">' + man(c.interest) + '</span></div>' +
    '<div class="srow"><span>관리비</span><span class="num">' + man(c.mgmt) + '</span></div>' +
    '<div class="srow"><b>합계</b><b class="num">' + man(c.total) + '</b></div></div>';
  h += '<div class="card"><h3 class="sec">계약</h3><div class="srow"><span>계약 기간</span><span class="num">' + esc(start + ' ~ ' + end) + '</span></div>' +
    (left ? '<div class="srow"><span>만기까지</span><span>' + left + '</span></div>' : '') + '</div>';
  h += '<div class="foot">값은 시트의 \'부동산_집\' 탭에서 고칠 수 있어요</div>';
  return h;
}
function reWatchView() {
  const w = S.home.watch || [];
  if (!w.length) return '<div class="card"><div class="empty">관심 단지가 아직 없어요</div></div>';
  let h = '<div class="card tight">' + w.map((x) => {
    const f = (x.fresh || []).length, l = x.last;
    const right = l && l.n ? '<span class="num">' + eok(l.min) + '</span><small>전세 ' + l.n + '건</small>' : '<span style="color:var(--ink3);font-weight:500">매물 없음</span>';
    return '<div class="arow" data-reitem="' + esc(x.id) + '"><div style="min-width:0"><div class="nm">' + esc(x.name) + (f ? '<span class="tag nw">새 매물 ' + f + '</span>' : '') + '</div>' +
      '<div class="m">' + esc(reTypeLine(x)) + '</div>' +
      (x.dealN ? '<div class="m">신규 전세 실거래 가운데 ' + eok(x.dealMed) + ' (' + x.dealN + '건)</div>' : '') + '</div>' +
      '<div class="a" style="text-align:right">' + right + '</div></div>';
  }).join('') + '</div>';
  h += '<div class="foot">전세 호가는 네이버 부동산, 실거래는 국토부 자료예요' + (S.home.updated ? ' · 매물 확인 ' + esc(ago(S.home.updated + ':00+09:00')) : '') + '</div>';
  return h;
}
function reSpark(t) {
  const W = 300, H = 56, p = 4; let mn = Infinity, mx = -Infinity;
  t.forEach((x) => { mn = Math.min(mn, x[1]); mx = Math.max(mx, x[1]); });
  if (mx === mn) { mx += 1; mn -= 1; }
  const X = (i) => p + (W - 2 * p) * i / (t.length - 1), Y = (v) => p + (H - 2 * p) * (1 - (v - mn) / (mx - mn));
  const dd = t.map((x, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(x[1]).toFixed(1)).join(' ');
  return '<svg class="respark" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none"><path d="' + dd + '" fill="none" stroke="var(--accent)" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>' +
    '<div class="lab" style="display:flex;justify-content:space-between;font-size:11.5px"><span>' + esc(t[0][0].slice(5).replace('-', '/')) + ' ' + eok(t[0][1]) + '</span><span>' +
    esc(t[t.length - 1][0].slice(5).replace('-', '/')) + ' ' + eok(t[t.length - 1][1]) + '</span></div>';
}
function reItemSheet(id) {
  const x = ((S.home && S.home.watch) || []).find((w) => w.id === id); if (!x) return;
  const l = x.last, fr = {}; (x.fresh || []).forEach((a) => { fr[a.no] = 1; });
  const link = 'https://new.land.naver.com/complexes/' + encodeURIComponent(x.no) + '?a=OPST:APT&b=B1&e=RETAIL';
  let h = '<h2>' + esc(x.name) + '</h2><div class="lab" style="margin:-6px 0 4px">' + esc(reTypeLine(x)) + '</div>' + (x.memo ? '<div class="lab">' + esc(x.memo) + '</div>' : '');
  h += '<div class="rehd">지금 나온 전세' + (l ? '<small class="lab">' + esc(ago(l.at + ':00+09:00')) + ' 확인</small>' : '') + '</div>';
  if (l && l.n) {
    h += '<ul class="reli">' + l.list.map((a) => '<li><span class="l"><a href="' + esc(link + '&articleNo=' + a.no) + '" target="_blank" rel="noopener">' +
      esc([a.tp, a.fl ? a.fl + '층' : '', a.dir].filter(Boolean).join(' · ')) + ' ↗</a>' + (fr[a.no] || (a.f && reT(a.f) > Date.now() - 3 * 864e5) ? '<span class="tag nw">새 매물</span>' : '') +
      (a.pp && a.da && reT(a.da) > Date.now() - 14 * 864e5 ? '<span class="tag nw">▼' + man(a.pp - a.p) + '</span>' : '') +
      '<small>' + esc(a.desc || '') + '</small></span><span class="r num">' + eok(a.p) + '</span></li>').join('') + '</ul>';
  } else h += '<div class="renote">지금 나온 전세가 없어요. 새로 나오면 종으로 알려드려요.</div>';
  if ((x.trend || []).length >= 2) h += '<div class="rehd">최저 호가 추이</div>' + reSpark(x.trend);
  h += '<div class="rehd">실거래<small class="lab">국토부 · 최근 1년</small></div>';
  h += (x.deals || []).length ? '<ul class="reli">' + x.deals.map((dd) => '<li><span class="l">' + esc(dd.d) + ' · ' + esc(dd.fl) + '층' +
      '<span class="tag ' + (dd.kind === '신규' ? 'nw' : 'pl') + '">' + esc(dd.kind || '-') + '</span><small>' +
      esc([dd.ex ? '전용 ' + Number(dd.ex).toFixed(1) + '㎡' : '', dd.term ? '기간 ' + dd.term : '', dd.prev ? '종전 ' + eok(dd.prev) : ''].filter(Boolean).join(' · ')) +
      '</small></span><span class="r num">' + eok(dd.dep) + (dd.rent ? '<small>월 ' + man(dd.rent) + '</small>' : '') + '</span></li>').join('') + '</ul>'
    : '<div class="renote">최근 1년 전세 실거래가 없어요.</div>';
  const base = l && l.n ? l.min : (x.dealMed || 0);
  h += '<div class="rehd">이사 계산기</div><div class="recalc">' +
    '<div><label>보증금 (억)</label><input class="inp num" id="rcD" inputmode="decimal" value="' + (base ? Math.round(base / 1e6) / 100 : '') + '"></div>' +
    '<div><label>대출 (억)</label><input class="inp num" id="rcL" inputmode="decimal"></div>' +
    '<div><label>금리 (%)</label><input class="inp num" id="rcR" inputmode="decimal" value="3.0"></div></div><div class="reout" id="rcO"></div>';
  h += '<div class="sheet-acts"><a class="btn" style="flex:1;padding:14px 0;font-size:15px;text-align:center;text-decoration:none" href="' + esc(link) + '" target="_blank" rel="noopener">네이버 부동산 ↗</a>' +
    '<button class="btn primary" id="rcX">닫기</button></div>';
  openSheet(h);
  let loanTouched = false;
  const calc = () => {
    const dep = Math.round(hnum($('rcD').value) * 1e8);
    if (!loanTouched) $('rcL').value = dep ? Math.round(Math.min(2.4e8, dep * 0.8) / 1e6) / 100 : '';
    const loan = Math.round(hnum($('rcL').value) * 1e8), rate = hnum($('rcR').value);
    const d = reDep(), c = reCost(), need = dep - loan, more = need - d.own, it = Math.round(loan * rate / 100 / 12);
    $('rcO').innerHTML = '<div class="srow"><span>필요 현금 (보증금 − 대출)</span><span class="num">' + man(need) + '</span></div>' +
      '<div class="srow"><span>지금 집에서 돌려받는 내 돈</span><span class="num">' + man(d.own) + '</span></div>' +
      '<div class="srow"><b>' + (more >= 0 ? '더 필요한 돈' : '남는 돈') + '</b><b class="num">' + man(Math.abs(more)) + '</b></div>' +
      '<div class="srow"><span>월 이자</span><span class="num">' + man(it) + ' <small class="lab">지금 ' + man(c.interest) + '</small></span></div>' +
      '<div class="renote' + (dep > 5e8 ? ' warn' : '') + '">' + (dep > 5e8 ? '보증금이 5억을 넘으면 신생아 특례 버팀목을 쓸 수 없어요. ' : '') +
      '신생아 특례 버팀목은 수도권 보증금 5억 이하, 대출은 보증금의 80% 안에서 최대 2.4억이에요. 실제 금리와 한도는 은행 심사로 정해져요.</div>';
  };
  $('rcD').oninput = calc; $('rcR').oninput = calc; $('rcL').oninput = () => { loanTouched = true; calc(); };
  $('rcX').onclick = closeSheet;
  calc();
}
/* 토스 모임통장은 문자가 오지 않아서 직접 적어요 */
function tossAsset() { return (((S.data && S.data.ov) || {}).assets || []).find((x) => /토스/.test(x.name) && x.kind !== '부채'); }
function tossSheet() {
  const a = tossAsset(); if (!a) { toast('토스 모임 항목을 찾지 못했어요'); return; }
  numSheet(a.name, a.amt, '토스 앱의 모임통장 잔액을 그대로 적어주세요', (v) => write('updateAsset', [S.ym, a.row, v], '저장했어요'));
}


/* 설정 */
function renderSet() {
  const d = S.data, sy = (d.ov && d.ov.sync) || {}, sp = d.savePlan || { total: 0, parkPct: 50 };
  const lb = (S.cfg && S.cfg.saveLabels) || ['파킹통장', '배당 ETF'];
  const dot = (ok) => '<span class="dot' + (ok ? '' : ' off') + '"></span>';
  const recent = (iso, hrs) => iso && Date.now() - new Date(iso).getTime() < hrs * 3600e3;
  const when = (iso, none) => (iso ? ago(iso) : none);
  let h = '<div class="card"><h3 class="sec">데이터 동기화 <small>최신 업데이트: ' + esc(when(latestSync(sy), '-')) + '</small></h3>' +
    '<div class="srow"><span>' + dot(recent(sy.lastSms, 72)) + '실시간 수집 (카드 문자)</span><span class="r">' + when(sy.lastSms, '기록 없음') + '</span></div>' +
    '<div class="srow"><span>' + dot(recent(sy.lastMac, 48)) + '보완 수집 (Mac · 3시간마다)</span><span class="r">' + when(sy.lastMac, '기록 없음') + '</span></div>' +
    '<div class="srow"><span>' + dot(sy.on) + '정기 동기화 (1시간마다)</span><span class="r">' + (sy.lastRun ? ago(sy.lastRun) : (sy.on ? '사용 중' : '꺼짐')) + '</span></div>' +
    (sy.macFilled ? '<div class="srow"><span><span class="dot mid"></span>보완 수집으로 반영 (최근 7일)</span><span class="r">' + sy.macFilled + '건</span></div>' : '') +
    '</div>';
  h += '<div class="card"><h3 class="sec">' + esc(ymLabel(S.ym)) + ' 설정</h3>' +
    '<div class="srow link" data-set="budget"><span>생활비 예산</span><span class="r num">' + (d.budget ? won(d.budget) : '정하기') + '</span></div>' +
    '<div class="srow link" data-set="save"><span>저축 계획</span><span class="r num">' + won(sp.total) + ' · ' + esc(lb[0]) + ' ' + sp.parkPct + '%</span></div>' +
    '<div class="srow link" data-set="carry"><span>지난달 고정지출 이어받기</span><span class="r">이미 있으면 건너뜀</span></div></div>';
  const bm = (S.baby && S.baby.meta) || {};
  h += '<div class="card"><h3 class="sec">짹짹이</h3>' +
    '<div class="srow link" data-set="due"><span>출산 예정일</span><span class="r num">' + esc(bm.dueDate || '정하기') + '</span></div>' +
    '<div class="srow"><span>' + dot(bm.updated && Date.now() - new Date(bm.updated).getTime() < 36 * 3600e3) + '가격 확인 (맥 · 매일 오전 9시)</span><span class="r">' + (bm.updated ? ago(bm.updated) : '기록 없음') + '</span></div></div>';
  h += '<div class="card"><h3 class="sec">바로가기</h3>' +
    '<a class="srow link" href="' + SHEET_URL + '" target="_blank" rel="noopener" style="color:inherit;text-decoration:none"><span>구글 시트 열기</span><span class="r">원본 데이터</span></a></div>';
  h += '<div class="card"><h3 class="sec">연결</h3>' +
    '<div class="srow"><span>로그인</span><span class="r">' + esc(S.user || '-') + '</span></div>' +
    '<div class="srow link" data-set="logout"><span style="color:var(--bad)">로그아웃</span><span class="r"></span></div></div>';
  h += '<div class="foot">차곡 v' + VERSION + '</div>';
  $('pgSet').innerHTML = h;
}

/* ────────── 시트(편집 창) ────────── */
function openSheet(html) {
  const sh = $('sheet');
  sh.innerHTML = '<div class="grab"></div>' + html;
  $('scrim').hidden = false;
  requestAnimationFrame(() => sh.classList.add('on'));
}
function closeSheet() { $('sheet').classList.remove('on'); $('scrim').hidden = true; }

function txSheet(r) {
  const cfg = S.cfg || { catsBy: {}, pays: [] };
  const isNew = !r;
  const trips = ((S.data && S.data.trips) || []).map((x) => x.name);
  const t = r ? { date: r.iso, gubun: r.gubun, cat: r.cat, memo: r.memo, pay: r.pay, amt: r.amt, trip: r.trip || '' }
    : { date: todayIso(), gubun: '변동', cat: '', memo: '', pay: (cfg.pays || [])[0] || '', amt: '', trip: '' };
  const st = { ...t };
  const catsFor = (g) => { const l = ((cfg.catsBy || {})[g] || cfg.cats || []).slice(); if (st.cat && l.indexOf(st.cat) < 0 && g === t.gubun) l.unshift(st.cat); return l; };
  const draw = () => {
    openSheet(
      '<h2>' + (isNew ? '거래 추가' : '거래 수정') + '</h2>' +
      (r && r.src && r.src !== r.memo ? '<div class="lab" style="margin:-6px 0 8px">원본: ' + esc(r.src) + '</div>' : '') +
      '<input class="amt num" id="fAmt" inputmode="numeric" placeholder="₩0" value="' + (st.amt !== '' ? won(st.amt) : '') + '">' +
      '<div class="fl">구분</div><div class="seg" id="fG">' + GUBUN_ORDER.map((g) => '<button data-g="' + g + '" class="' + (st.gubun === g ? 'on' : '') + '">' + g + '</button>').join('') + '</div>' +
      '<div class="fl">카테고리</div><div class="wrapchips" id="fC">' + catsFor(st.gubun).map((c) => '<button class="chip' + (st.cat === c ? ' on' : '') + '" data-c="' + esc(c) + '">' + esc(c) + '</button>').join('') + '</div>' +
      '<div class="fl">내용</div><input class="inp" id="fM" value="' + esc(st.memo) + '" placeholder="예: 마트 장보기">' +
      '<div class="fl">날짜</div><input class="inp" id="fD" type="date" value="' + esc(st.date) + '">' +
      '<div class="fl">결제수단</div><div class="wrapchips" id="fP">' + (cfg.pays || []).map((p) => '<button class="chip' + (st.pay === p ? ' on' : '') + '" data-p="' + esc(p) + '">' + esc(p) + '</button>').join('') + '</div>' +
      (!isNew && trips.length ? '<div class="fl">여행</div><div class="wrapchips" id="fT">' + [''].concat(trips).map((n) => '<button class="chip' + (st.trip === n ? ' on' : '') + '" data-t="' + esc(n) + '">' + esc(n || '여행 아님') + '</button>').join('') + '</div>' : '') +
      '<div class="sheet-acts">' + (isNew ? '' : '<button class="btn danger" id="fDel">삭제</button>') + '<button class="btn" id="fCancel">취소</button><button class="btn primary" id="fSave">저장</button></div>');
    const amt = $('fAmt');
    amt.oninput = () => { const v = amt.value.replace(/[^\d-]/g, ''); st.amt = v === '' ? '' : Number(v); amt.value = v === '' ? '' : won(st.amt); };
    $('fG').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; sync(); st.gubun = b.dataset.g; if (catsFor(st.gubun).indexOf(st.cat) < 0) st.cat = ''; draw(); };
    $('fC').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; st.cat = b.dataset.c; [...$('fC').children].forEach((x) => x.classList.toggle('on', x === b)); };
    $('fP').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; st.pay = b.dataset.p; [...$('fP').children].forEach((x) => x.classList.toggle('on', x === b)); };
    if ($('fT')) $('fT').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; st.trip = b.dataset.t; [...$('fT').children].forEach((x) => x.classList.toggle('on', x === b)); };
    $('fCancel').onclick = closeSheet;
    if ($('fDel')) $('fDel').onclick = async () => {
      if (!confirm('이 거래를 삭제할까요?')) return;
      closeSheet(); await write('deleteTx', [S.ym, r.row], '삭제했어요');
    };
    $('fSave').onclick = async () => {
      sync();
      if (!st.amt && st.amt !== 0) { toast('금액을 입력해 주세요'); return; }
      if (!st.cat) { toast('카테고리를 골라주세요'); return; }
      const btn = $('fSave'); btn.disabled = true; btn.textContent = '저장 중…';
      const payload = { date: st.date, gubun: st.gubun, cat: st.cat, memo: st.memo, pay: st.pay, amt: st.amt };
      try {
        const targetYm = st.date ? st.date.slice(0, 7) : S.ym;
        if (isNew) await write('addTransaction', [targetYm, payload], '추가했어요');
        else {
          await write('updateTx', [S.ym, r.row, payload], st.trip !== t.trip ? '' : '저장했어요');
          if (st.trip !== t.trip) await write('setTxTrip', [S.ym, r.row, st.trip], st.trip ? '\'' + st.trip + '\'에 묶었어요' : '여행에서 뺐어요');
        }
        closeSheet();
        if (isNew && targetYm !== S.ym) loadMonth(targetYm, true);
      } catch (e) { btn.disabled = false; btn.textContent = '저장'; }
    };
    if (isNew) setTimeout(() => amt.focus(), 300);
  };
  const sync = () => { if ($('fM')) st.memo = $('fM').value; if ($('fD')) st.date = $('fD').value; };
  draw();
}

/* ────────── 여행 ──────────
   여행별로 얼마 썼는지 모아봐요. 여행비도 변동지출 · 예산에는 그대로 들어가요.
   여행 기간 안의 변동지출은 자동으로 묶이고, 미리 낸 항공권 · 숙소는 거래 수정에서 여행을 골라 묶어요. */
function tripDates(t) {
  const f = (s) => (s ? Number(s.slice(5, 7)) + '/' + Number(s.slice(8, 10)) : '');
  return t.start ? (t.start.slice(0, 4) !== String(new Date().getFullYear()) ? t.start.slice(0, 4) + '년 ' : '') + f(t.start) + (t.end && t.end !== t.start ? ' ~ ' + f(t.end) : '') : '기간 미정';
}
function tripCard(trips) {
  let h = '<div class="card"><h3 class="sec">여행 <button data-tripadd="1">+ 여행 추가</button></h3>';
  if (!trips.length) return h + '<div class="empty">여행을 다녀오면 결제 기록으로 자동으로 찾아서 만들어 줘요</div></div>';
  return h + trips.map((x) => '<div class="trip" data-trip="' + esc(x.name) + '"><div class="l"><div class="nm">' + esc(x.name) + (x.auto ? '<span class="tag nw">자동</span>' : '') + '</div>' +
    '<div class="m">' + esc(tripDates(x)) + ' · ' + x.count + '건</div></div><div class="a num">' + man(x.total) + '</div></div>').join('') + '</div>';
}
async function tripSheet(name) {
  openSheet('<h2>' + esc(name) + '</h2><div class="skel"></div><div class="skel" style="width:60%"></div>');
  let d;
  try { d = await api('getTrip', name); } catch (e) { closeSheet(); toast(e.message); return; }
  const t = d.trip, max = Math.max(1, ...d.cats.map((c) => c.amt));
  const html = '<h2>' + esc(t.name) + '</h2>' +
    '<div class="lab" style="margin:-6px 0 4px">' + esc(tripDates(t)) + (t.memo ? ' · ' + esc(t.memo) : '') + '</div>' +
    '<div class="big num">' + won(d.total) + '</div>' +
    '<div class="sub" style="margin-top:-6px">' + d.rows.length + '건' + (d.before ? ' · 출발 전에 미리 낸 돈 ' + man(d.before) + ' 포함' : '') + (d.company ? ' · 회사경비 ' + man(d.company) + ' 제외' : '') + '</div>' +
    (d.cats.length ? '<div class="fl">어디에 썼나</div>' + d.cats.map((c) => '<div class="cat"><span>' + esc(c.name) + '</span><div class="b"><div style="width:' + Math.max(0, c.amt / max * 100) + '%"></div></div><span class="v num">' + man(c.amt) + '</span></div>').join('') : '') +
    (t.auto ? '<div class="tauto"><div>결제 기록으로 자동으로 찾은 여행이에요. 맞나요?</div><div class="acts"><button class="btn" id="tNo">아니에요</button><button class="btn primary" id="tYes">맞아요</button></div></div>' : '') +
    ((d.suggest || []).length ? '<div class="fl">미리 낸 돈일 수 있어요 <small>항공 · 숙소 예약 · 눌러서 추가</small></div><div id="tSug">' +
      d.suggest.map((r) => '<div class="tx" data-srow="' + r.row + '"><div class="l"><div class="nm">' + esc(r.memo || r.cat || '-') + '</div><div class="m">' + esc(r.iso.slice(5)) + ' · ' + esc(r.cat) + (r.pay ? ' · ' + esc(r.pay) : '') + '</div></div><div class="a num">+ ' + num(r.amt) + '</div></div>').join('') + '</div>' : '') +
    '<div class="fl">거래 <small>눌러서 이 여행에서 빼기</small></div><div id="tRows">' +
    (d.rows.length ? d.rows.map((r) => '<div class="tx" data-trow="' + r.row + '" data-tym="' + r.ym + '"><div class="l"><div class="nm">' + esc(r.memo || r.cat || '-') + '</div>' +
      '<div class="m">' + esc(r.date) + ' · ' + esc(r.cat) + (r.pay ? ' · ' + esc(r.pay) : '') + (r.gubun !== '변동' ? ' · ' + esc(r.gubun) : '') + '</div></div><div class="a num' + (r.gubun === '회사경비' ? ' co' : '') + '">' + num(r.amt) + '</div></div>').join('')
      : '<div class="empty">아직 묶인 거래가 없어요</div>') + '</div>' +
    '<div class="hint" style="margin-top:10px">항공권 · 숙소처럼 미리 낸 돈은 그 거래를 열어 \'여행\'에서 이 여행을 골라주세요.</div>' +
    '<div class="sheet-acts"><button class="btn" id="tEdit">여행 정보 수정</button><button class="btn primary" id="tClose">닫기</button></div>';
  openSheet(html);
  $('tClose').onclick = closeSheet;
  $('tEdit').onclick = () => tripEditSheet(t);
  if ($('tYes')) $('tYes').onclick = async () => { try { await api('confirmTrip', t.name); toast('확인했어요'); loadMonth(S.ym, true); tripSheet(t.name); } catch (e) { toast(e.message); } };
  if ($('tNo')) $('tNo').onclick = async () => {
    if (!confirm('이 여행을 지울까요? 거래는 그대로 남고, 같은 기간은 다시 자동으로 만들지 않아요.')) return;
    try { await api('deleteTrip', t.name); closeSheet(); toast('지웠어요'); loadMonth(S.ym, true); } catch (e) { toast(e.message); }
  };
  if ($('tSug')) $('tSug').onclick = async (e) => {
    const r = e.target.closest('[data-srow]'); if (!r) return;
    try { await api('addTripRows', t.name, [Number(r.dataset.srow)]); toast('여행에 추가했어요'); loadMonth(S.ym, true); tripSheet(t.name); } catch (err) { toast(err.message); }
  };
  $('tRows').onclick = async (e) => {
    const r = e.target.closest('[data-trow]'); if (!r) return;
    if (!confirm('이 거래를 \'' + t.name + '\'에서 뺄까요? 거래 자체는 그대로 남아요.')) return;
    try { await api('setTxTrip', r.dataset.tym, Number(r.dataset.trow), ''); toast('여행에서 뺐어요'); loadMonth(S.ym, true); tripSheet(t.name); } catch (err) { toast(err.message); }
  };
}
function tripEditSheet(t) {
  const isNew = !t; t = t || { name: '', start: '', end: '', memo: '' };
  openSheet('<h2>' + (isNew ? '여행 추가' : '여행 정보 수정') + '</h2>' +
    '<div class="fl">여행 이름</div><input class="inp" id="tN" value="' + esc(t.name) + '" placeholder="예: 싱가포르 신혼여행">' +
    '<div class="fl">시작일</div><input class="inp" id="tS" type="date" value="' + esc(t.start) + '">' +
    '<div class="fl">종료일</div><input class="inp" id="tE" type="date" value="' + esc(t.end) + '">' +
    '<div class="fl">메모</div><input class="inp" id="tM" value="' + esc(t.memo) + '" placeholder="예: 풀러튼 베이 · 카펠라">' +
    '<div class="hint" style="margin-top:10px">이 기간의 변동지출은 자동으로 이 여행에 묶여요. 예산 계산에서는 빠지지 않아요.</div>' +
    '<div class="sheet-acts">' + (isNew ? '' : '<button class="btn danger" id="tDel">삭제</button>') + '<button class="btn" id="tC">취소</button><button class="btn primary" id="tOk">저장</button></div>');
  $('tC').onclick = () => (isNew ? closeSheet() : tripSheet(t.name));
  if ($('tDel')) $('tDel').onclick = async () => {
    if (!confirm('\'' + t.name + '\' 여행을 지울까요? 거래는 그대로 남고 여행 묶음만 풀려요.')) return;
    try { await api('deleteTrip', t.name); closeSheet(); toast('여행을 지웠어요'); loadMonth(S.ym, true); } catch (e) { toast(e.message); }
  };
  $('tOk').onclick = async () => {
    const v = { name: $('tN').value.trim(), start: $('tS').value, end: $('tE').value, memo: $('tM').value.trim() };
    if (!v.name) { toast('여행 이름을 적어주세요'); return; }
    const b = $('tOk'); b.disabled = true; b.textContent = '저장 중…';
    try { await api('saveTrip', v, isNew ? '' : t.name); toast('저장했어요'); loadMonth(S.ym, true); tripSheet(v.name); }
    catch (e) { toast(e.message); b.disabled = false; b.textContent = '저장'; }
  };
}

function numSheet(title, value, hint, onSave) {
  openSheet('<h2>' + esc(title) + '</h2>' + (hint ? '<div class="lab" style="margin:-6px 0 10px">' + esc(hint) + '</div>' : '') +
    '<input class="amt num" id="nV" inputmode="numeric" value="' + (value ? won(value) : '') + '" placeholder="₩0">' +
    '<div class="sheet-acts"><button class="btn" id="nC">취소</button><button class="btn primary" id="nS">저장</button></div>');
  const inp = $('nV'); let v = value || 0;
  inp.oninput = () => { const s = inp.value.replace(/[^\d]/g, ''); v = Number(s || 0); inp.value = s ? won(v) : ''; };
  $('nC').onclick = closeSheet;
  $('nS').onclick = async () => { const b = $('nS'); b.disabled = true; b.textContent = '저장 중…'; try { await onSave(v); closeSheet(); } catch (e) { b.disabled = false; b.textContent = '저장'; } };
  setTimeout(() => { inp.focus(); inp.select(); }, 300);
}

function saveSheet() {
  const sp = (S.data && S.data.savePlan) || { total: 0, parkPct: 50 };
  const lb = (S.cfg && S.cfg.saveLabels) || ['파킹통장', '배당 ETF'];
  let total = sp.total || 0, pct = sp.parkPct;
  openSheet('<h2>' + esc(ymLabel(S.ym)) + ' 저축 계획</h2>' +
    '<input class="amt num" id="sV" inputmode="numeric" value="' + (total ? won(total) : '') + '" placeholder="₩0">' +
    '<div class="fl">나누기 · <span id="sL"></span></div><input type="range" id="sR" min="0" max="100" step="5" value="' + pct + '" style="width:100%">' +
    '<div class="sheet-acts"><button class="btn" id="sC">취소</button><button class="btn primary" id="sS">저장</button></div>');
  const paint = () => { const a = Math.round(total * pct / 100); $('sL').textContent = lb[0] + ' ' + pct + '% ' + man(a) + ' · ' + lb[1] + ' ' + (100 - pct) + '% ' + man(total - a); };
  paint();
  $('sV').oninput = () => { const s = $('sV').value.replace(/[^\d]/g, ''); total = Number(s || 0); $('sV').value = s ? won(total) : ''; paint(); };
  $('sR').oninput = () => { pct = Number($('sR').value); paint(); };
  $('sC').onclick = closeSheet;
  $('sS').onclick = async () => { $('sS').disabled = true; try { await write('setSavePlan', [S.ym, total, pct], '저장했어요'); closeSheet(); } catch (e) { $('sS').disabled = false; } };
}


/* ────────── 출산준비 ──────────
   살 물건 목록 · 판매처별 가격(매일 맥이 확인) · 둘이 남기는 아이디어/메모 */
const B_STATUS = ['후보', '구매 예정', '구매 완료', '물려받음·대여', '보류'];
// 2026-12-26 '구매 확정'을 '구매 예정'으로 바꾸고, 물려받거나 빌린 물건은 '물려받음·대여'로 따로 둬요. 예전 이름은 새 이름으로 읽어요.
function bNorm(d) { ((d && d.items) || []).forEach((i) => { if (i.status === '구매 확정') i.status = '구매 예정'; }); return d; }
function bCls(s) { return { '구매 예정': ' conf', '구매 완료': ' done', '물려받음·대여': ' hand', '보류': ' hold' }[s] || ''; }
const B_GROUPS = ['공식몰', '가격비교', '백화점·종합몰', '기타', '해외 (일본)'];
const B_WHO = { '성현': 'w1', '소민': 'w2' };

async function loadBaby(force) {
  if (!S.key) return;
  if (!force && S.babyAt && Date.now() - S.babyAt < 60000) return;
  setLoading(true);
  try { applyBaby(await api('babyGet')); }
  catch (e) { if (S.tab === 'baby') { S.err = e.message; renderStatus(); } }
  finally { setLoading(false); }
}
function applyBaby(d) {
  if (!d || !d.items) return;
  S.baby = bNorm(d); S.babyAt = Date.now(); writeJ('gb.baby', d); renderBell();
  if (S.tab === 'baby' || S.tab === 'home') render();
}
async function bWrite(fn, args, okMsg) {
  setLoading(true);
  try { const d = await api(fn, ...args); applyBaby(d); if (okMsg) toast(okMsg); haptic(); return d; }
  catch (e) { toast(e.message); throw e; } finally { setLoading(false); }
}

/* 계산 */
function isoShift(iso, k) { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + k); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
function bBest(it) {
  const kr = (it.shops || []).filter((e) => e.m !== 'JP');
  if (!kr.length) return null;
  const last = kr.reduce((a, e) => (e.d > a ? e.d : a), '');
  const cut = isoShift(last, -3);
  return kr.filter((e) => e.d >= cut).sort((a, b) => (a.o === b.o ? a.p - b.p : (a.o ? -1 : 1)))[0];
}
function bJp(it) {
  const jp = (it.shops || []).filter((e) => e.m === 'JP');
  if (!jp.length) return null;
  const last = jp.reduce((a, e) => (e.d > a ? e.d : a), '');
  return jp.filter((e) => e.d === last).sort((a, b) => (a.l || a.p) - (b.l || b.p))[0];
}
function bGroup(e) {
  if (e.g) return e.g;
  if (e.m === 'JP') return '해외 (일본)';
  if (/공식/.test(e.s)) return '공식몰';
  if (/다나와|가격비교/.test(e.s)) return '가격비교';
  if (/롯데|신세계|현대|SSG|갤러리아/.test(e.s)) return '백화점·종합몰';
  return '기타';
}
function bChange(it) {
  const t = it.trend || [];
  if (t.length < 2) return 0;
  return t[t.length - 1][1] - t[t.length - 2][1];
}
function bCats() {
  const seen = [];
  ((S.baby && S.baby.items) || []).forEach((it) => { if (seen.indexOf(it.cat) < 0) seen.push(it.cat); });
  return seen;
}
function bDue() {
  const due = S.baby && S.baby.meta && S.baby.meta.dueDate;
  if (!due) return null;
  const left = Math.round((new Date(due + 'T00:00:00') - new Date(todayIso() + 'T00:00:00')) / 864e5);
  const gd = 280 - left;
  return { due, left, w: Math.floor(gd / 7), d: gd % 7 };
}
function bEvents() {
  const ev = (S.baby && S.baby.meta && S.baby.meta.events) || [];
  const now = new Date(todayIso() + 'T00:00:00'), y = now.getFullYear();
  const mk = (m, d) => { let dt = new Date(y, m - 1, d); if (dt - now < -200 * 864e5) dt = new Date(y + 1, m - 1, d); return dt; };
  return ev.map((s) => {
    const m = String(s).match(/(\d{1,2})\/(\d{1,2})(?:\s*~\s*(\d{1,2})\/(\d{1,2}))?/);
    if (!m) return null;
    const st = mk(+m[1], +m[2]), en = m[3] ? mk(+m[3], +m[4]) : st;
    const name = String(s).replace(m[0], '').replace(/\s*약\s*$/, '').trim();
    return { name, st, en, label: (st.getMonth() + 1) + '/' + st.getDate() + (m[3] ? '~' + (en.getMonth() + 1) + '/' + en.getDate() : '') + (/약/.test(s) ? ' (예상)' : '') };
  }).filter((e) => e && e.en >= now).sort((a, b) => a.st - b.st)
    .map((e) => { const dd = Math.round((e.st - now) / 864e5); return Object.assign(e, { dd, tag: dd <= 0 ? '진행 중' : 'D-' + dd }); });
}
function bSummary() {
  const items = (S.baby && S.baby.items) || [];
  const conf = items.filter((i) => i.status === '구매 예정'), done = items.filter((i) => i.status === '구매 완료');
  const hand = items.filter((i) => i.status === '물려받음·대여');
  const cand = items.filter((i) => i.status === '후보');
  let confSum = 0, confKnown = 0;
  conf.forEach((i) => { const b = bBest(i); if (b) { confSum += b.p; confKnown++; } });
  const paid = done.reduce((a, i) => a + (i.paid || 0), 0);
  return { items, conf, done, cand, hand, confSum, confKnown, paid };
}
function bImg(it, cls) {
  if (!it.img) return '<div class="' + cls + ' noimg">' + IC.baby + '</div>';
  const src = /^https?:/.test(it.img) ? it.img : it.img;
  return '<img class="' + cls + '" src="' + esc(src) + '" alt="" loading="lazy">';
}
function bWhoChip(n) { return '<span class="who ' + (B_WHO[n] || 'w0') + '">' + esc(n || '?') + '</span>'; }
function bSpark(t) {
  if (!t || !t.length) return '';
  if (t.length === 1) return '<div class="bsp1">가격 기록 ' + esc(t[0][0].slice(5).replace('-', '/')) + '부터 쌓이는 중</div>';
  const W = 300, H = 44, p = 4; let mn = Infinity, mx = -Infinity;
  t.forEach((x) => { mn = Math.min(mn, x[1]); mx = Math.max(mx, x[1]); });
  if (mx === mn) { mx += 1; mn -= 1; }
  const X = (i) => p + (W - 2 * p) * i / (t.length - 1), Y = (v) => p + (H - 2 * p) * (1 - (v - mn) / (mx - mn));
  const dd = t.map((x, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(x[1]).toFixed(1)).join(' ');
  return '<svg class="bsp" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none"><path d="' + dd + '" fill="none" stroke="var(--accent)" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>' +
    '<div class="bspl"><span>' + esc(t[0][0].slice(5).replace('-', '/')) + '</span><span>최저 ' + man(Math.min(...t.map((x) => x[1]))) + '</span><span>' + esc(t[t.length - 1][0].slice(5).replace('-', '/')) + '</span></div>';
}

/* 화면 */
function renderBaby() {
  const pg = $('pgBaby');
  if (!S.baby) {
    pg.innerHTML = '<div class="card"><div class="skel" style="width:40%"></div><div class="skel" style="height:34px;width:70%"></div><div class="skel"></div></div>';
    return;
  }
  const sm = bSummary(), due = bDue(), ev = bEvents();
  const memos = S.baby.memos || [], openM = memos.filter((m) => m.st === '열림');
  let h = '<div class="card bhero">' +
    (due ? '<div class="lab">짹짹이 만나기까지</div><div class="big num">' + (due.left > 0 ? 'D-' + due.left : due.left === 0 ? 'D-day' : 'D+' + (-due.left)) + '</div>' +
      '<div class="sub">예정일 ' + esc(due.due.slice(5).replace('-', '/')) + (due.left > 0 && due.w >= 0 ? ' · 임신 ' + due.w + '주 ' + due.d + '일' : '') + '</div>'
      : '<div class="lab">짹짹이</div><div class="sub link" data-set="due">예정일을 넣으면 D-day가 보여요 ›</div>') +
    '<div class="grid3">' +
    '<div><div class="lab">구매 예정</div><div class="v num">' + sm.conf.length + '개</div><div class="s">' + (sm.confKnown ? '지금 최저 ' + man(sm.confSum) : '가격 확인 중') + '</div></div>' +
    '<div><div class="lab">구매 완료</div><div class="v num">' + sm.done.length + '개</div><div class="s">' + (sm.paid ? man(sm.paid) + '원 결제' : '-') + '</div></div>' +
    '<div><div class="lab">후보</div><div class="v num">' + sm.cand.length + '개</div><div class="s">비교 중</div></div></div></div>';

  h += '<div class="seg pseg" id="bSeg"><button data-bview="list" class="' + (S.bview === 'list' ? 'on' : '') + '">살 것 목록</button>' +
    '<button data-bview="memo" class="' + (S.bview === 'memo' ? 'on' : '') + '">메모' + (openM.length ? ' <b class="cnt">' + openM.length + '</b>' : '') + '</button>' +
    '<button data-bview="album" class="' + (S.bview === 'album' ? 'on' : '') + '">앨범</button></div>';

  if (S.bview === 'memo') h += bMemoView(memos);
  else if (S.bview === 'album') h += albumView();
  else h += bListView(sm.items, ev);
  const up = S.baby.meta && S.baby.meta.updated;
  if (S.bview !== 'album') h += '<div class="foot">가격은 매일 오전 9시에 맥이 확인해요' + (up ? ' · 마지막 ' + esc(ago(up)) : '') + '</div>';
  else h += '<div class="foot">사진은 성현님 구글 드라이브에 비공개로 저장돼요 · 둘만 볼 수 있어요</div>';
  pg.innerHTML = h;
}

function bListView(items, ev) {
  const cats = bCats();
  const chips = [['all', '전체'], ['pick', '예정·완료']].concat(cats.map((c) => [c, c]));
  let h = '<div class="chips bchips">' + chips.map((c) => '<button class="chip' + (S.bcat === c[0] ? ' on' : '') + '" data-bcat="' + esc(c[0]) + '">' + esc(c[1]) + '</button>').join('') + '</div>';
  const rank = (i) => ({ '구매 예정': 0, '구매 완료': 1, '물려받음·대여': 2, '후보': 3, '보류': 4 }[i.status] ?? 3);
  let list = items.filter((i) => S.bcat === 'all' || (S.bcat === 'pick' ? (i.status === '구매 예정' || i.status === '구매 완료') : i.cat === S.bcat));
  list = list.slice().sort((a, b) => rank(a) - rank(b) || a.ord - b.ord);
  if (!list.length) h += '<div class="empty">여기에 해당하는 품목이 없어요</div>';
  const memos = (S.baby.memos || []);
  const cardsH = list.map((it) => (isDesk() ? dkBCard : bCard)(it, memos.filter((m) => m.item === it.id).length)).join('');
  h += isDesk() ? '<div class="dkBGrid">' + cardsH + '</div>' : cardsH;
  if (ev.length && S.bcat === 'all') {
    h += '<div class="card"><h3 class="sec">다가오는 행사 <small>싸게 살 기회</small></h3>' +
      ev.slice(0, 5).map((e) => '<div class="srow"><span>' + esc(e.name) + '</span><span class="r">' + esc(e.label) + ' · <b class="' + (e.dd <= 7 ? 'hot' : '') + '">' + e.tag + '</b></span></div>').join('') + '</div>';
  }
  h += '<button class="addrow" data-badd="item">+ 살 것 추가하기</button>';
  return h;
}

function bCard(it, nMemo) {
  const b = bBest(it), jp = bJp(it), chg = bChange(it);
  const cls = bCls(it.status);
  const badge = it.status !== '후보' ? '<span class="bbadge' + cls + '">' + esc(it.status) + '</span>' : '';
  let pr;
  if (it.status === '구매 완료' && it.paid) pr = '<div class="bpr num">' + won(it.paid) + ' <span class="chg flat">결제</span></div>';
  else if (it.status === '물려받음·대여') pr = '<div class="bpr na">가격 확인 안 함</div><div class="bsrc">물려받거나 빌린 물건이에요</div>';
  else if (b) {
    let d = '';
    if (chg) d = '<span class="chg ' + (chg < 0 ? 'pdown' : 'pup') + '">' + (chg < 0 ? '▼' : '▲') + ' ' + num(Math.abs(chg)) + '</span>';
    else if (it.ref && b.p !== it.ref) { const pc = (b.p - it.ref) / it.ref * 100; d = '<span class="chg ' + (pc < 0 ? 'pdown' : 'pup') + '">기준가 대비 ' + (pc > 0 ? '+' : '') + pc.toFixed(1) + '%</span>'; }
    pr = '<div class="bpr num">' + won(b.p) + ' ' + d + '</div><div class="bsrc">' + esc(b.s) + ' · ' + esc(b.d.slice(5).replace('-', '/')) + (b.o ? '' : ' · <b class="warn">정품 미확인</b>') + '</div>';
  } else pr = '<div class="bpr na">가격 확인 전</div><div class="bsrc">다음 가격 확인 때 채워져요</div>';
  let h = '<div class="card bcard' + cls + '"><div class="btop" data-bitem="' + esc(it.id) + '">' + bImg(it, 'bph') +
    '<div class="bbody"><div class="bnm">' + badge + esc(it.name) + '</div>' + pr +
    (it.ref ? '<div class="bsrc">기준가 ' + won(it.ref) + '</div>' : '') +
    (it.note ? '<div class="bnote">' + esc(it.note) + '</div>' : '') +
    (nMemo ? '<div class="bsrc">메모 ' + nMemo + '개</div>' : '') + '</div></div>';
  h += bSpark(it.trend);
  if (jp) {
    const gap = b && jp.l ? b.p - jp.l : 0;
    h += '<div class="bjp">일본 최저 ' + esc(jp.s) + ' ' + (jp.jpy ? num(jp.jpy) + '엔' : '') + (jp.l ? ' · 배대지 포함 약 <b>' + won(jp.l) + '</b>' : '') +
      (gap > 0 ? ' · 한국보다 ' + man(gap) + '원 저렴' : '') + '</div>';
  }
  h += bShops(it);
  return h + '</div>';
}

function bShops(it) {
  const shops = it.shops || [];
  const by = {}; B_GROUPS.forEach((g) => { by[g] = []; });
  shops.forEach((e) => { const g = bGroup(e); (by[g] = by[g] || []).push(e); });
  let inner = '';
  Object.keys(by).forEach((g) => {
    const es = by[g].slice().sort((a, b) => (a.l || a.p) - (b.l || b.p));
    let li = es.map((e) => {
      const pr = (e.jpy ? num(e.jpy) + '엔 · 총 ' : '') + won(e.l || e.p);
      const nm = esc(e.s) + (e.o ? '' : ' <b class="warn">*</b>');
      return '<li><span class="sn">' + (e.u ? '<a href="' + esc(e.u) + '" target="_blank" rel="noopener">' + nm + ' ↗</a>' : nm) + '</span><span class="sp num">' + pr + '</span><span class="sd">' + esc(e.d.slice(5).replace('-', '/')) + '</span>' +
        (e.n ? '<span class="snote">' + esc(e.n) + '</span>' : '') + '</li>';
    }).join('');
    (it.ch || []).filter((c) => c.group === g).forEach((c) => {
      const key = String(c.name).split(' (')[0];
      if (es.some((e) => e.s.indexOf(key) >= 0 || String(c.name).indexOf(e.s) >= 0)) return;
      li += '<li class="nop"><span class="sn"><a href="' + esc(c.url) + '" target="_blank" rel="noopener">' + esc(c.name) + ' ↗</a></span><span class="sp na">미확인</span><span class="sd"></span></li>';
    });
    if (li) inner += '<div class="gt">' + esc(g) + '</div><ul>' + li + '</ul>';
  });
  if (!inner) return '';
  const kr = shops.filter((e) => e.m !== 'JP').map((e) => e.p);
  return '<details class="bshops" data-bshops="' + esc(it.id) + '"' + (S.bopen[it.id] ? ' open' : '') + '><summary>판매처별 현재가 (' + shops.length + '곳 확인' + (kr.length ? ' · 최저 ' + won(Math.min(...kr)) : '') + ')</summary>' +
    inner + '<div class="sh">이름을 누르면 판매처로 이동해요 · * 정품 판매처 여부 미확인</div></details>';
}

function bMemoView(memos) {
  const items = S.baby.items || [];
  const nameOf = (id) => { const i = items.find((x) => x.id === id); return i ? i.name : ''; };
  let h = '<div class="card compose"><textarea id="mTxt" rows="3" placeholder="떠오른 아이디어, 사고 싶은 것, 의견을 자유롭게 남겨요"></textarea>' +
    '<div class="crow"><span class="lab">' + esc(S.baby.me || '') + ' 이름으로 남겨요</span><button class="btn primary" id="mSend">남기기</button></div></div>';
  if (!memos.length) return h + '<div class="empty">아직 메모가 없어요. 첫 아이디어를 남겨보세요</div>';
  h += memos.map((m) => {
    const it = m.item ? nameOf(m.item) : '';
    const st = m.st === '반영됨' ? '<span class="tag auto">목록에 추가됨</span>' : m.st === '완료' ? '<span class="tag pl">완료</span>' : '';
    return '<div class="card memo' + (m.st !== '열림' ? ' closed' : '') + '"><div class="mh">' + bWhoChip(m.by) + '<span class="mt">' + esc(ago(m.at)) + (m.edited ? ' · ' + (m.editedBy && m.editedBy !== m.by ? esc(m.editedBy) + ' ' : '') + '수정' : '') + '</span>' + st + '</div>' +
      '<div class="mx">' + esc(m.text).replace(/\n/g, '<br>') + '</div>' +
      (it ? '<div class="mi" data-bitem="' + esc(m.item) + '">관련: ' + esc(it) + ' ›</div>' : '') +
      '<div class="ma">' + (m.st === '열림' ? '<button class="btn" data-mact="add" data-mid="' + esc(m.id) + '">목록에 추가</button><button class="btn" data-mact="done" data-mid="' + esc(m.id) + '">완료</button>' :
        '<button class="btn" data-mact="open" data-mid="' + esc(m.id) + '">다시 열기</button>') +
      '<button class="btn" data-mact="edit" data-mid="' + esc(m.id) + '">수정</button><button class="btn ghost" data-mact="del" data-mid="' + esc(m.id) + '">삭제</button></div></div>';
  }).join('');
  return h;
}

/* 편집 창 */
function bItemSheet(id) {
  const it = (S.baby.items || []).find((x) => x.id === id); if (!it) return;
  const memos = (S.baby.memos || []).filter((m) => m.item === id);
  const st = { status: it.status, paid: it.paid, cat: it.cat };
  const cats = bCats(); if (cats.indexOf('기타') < 0) cats.push('기타');
  openSheet('<h2>' + esc(it.name) + '</h2>' +
    '<div class="fl">상태</div><div class="seg st5" id="iSt">' + B_STATUS.map((s) => '<button data-s="' + s + '" class="' + (st.status === s ? 'on' : '') + '">' + s + '</button>').join('') + '</div>' +
    '<div id="iPaidW"' + (st.status === '구매 완료' ? '' : ' hidden') + '><div class="fl">실제 결제 금액</div><input class="inp num" id="iPaid" inputmode="numeric" placeholder="₩0" value="' + (it.paid ? won(it.paid) : '') + '"></div>' +
    '<div class="fl">메모 · 의견 ' + (memos.length ? memos.length + '개' : '') + '</div>' +
    (memos.length ? '<div class="imemos">' + memos.map((m) => '<div class="im">' + bWhoChip(m.by) + '<span>' + esc(m.text) + '</span><span class="mt">' + esc(ago(m.at)) + (m.edited ? ' · 수정' : '') + '</span><span class="mt" style="margin-left:auto;text-decoration:underline;cursor:pointer" data-mact="edit" data-mid="' + esc(m.id) + '">수정</span></div>').join('') + '</div>' : '') +
    '<div class="irow"><input class="inp" id="iMemo" placeholder="이 품목에 대한 의견 남기기"><button class="btn" id="iMemoBtn">남기기</button></div>' +
    '<details class="iedit"><summary>이름 · 카테고리 · 기준가 고치기</summary>' +
    '<div class="fl">이름</div><input class="inp" id="iName" value="' + esc(it.name) + '">' +
    '<div class="fl">카테고리</div><div class="wrapchips" id="iCat">' + cats.map((c) => '<button class="chip' + (c === st.cat ? ' on' : '') + '" data-c="' + esc(c) + '">' + esc(c) + '</button>').join('') + '</div>' +
    '<div class="fl">기준가</div><input class="inp num" id="iRef" inputmode="numeric" value="' + (it.ref ? won(it.ref) : '') + '" placeholder="비교 기준 가격 (선택)">' +
    '<div class="fl">설명</div><input class="inp" id="iNote" value="' + esc(it.note) + '" placeholder="색상, 구성 등 (선택)">' +
    '<div class="fl">판매처 링크 추가</div><input class="inp" id="iUrl" placeholder="https:// (선택)"></details>' +
    '<div class="sheet-acts"><button class="btn" id="iC">닫기</button><button class="btn primary" id="iS">저장</button></div>');
  const money = (el) => { el.oninput = () => { const s = el.value.replace(/[^\d]/g, ''); el.value = s ? won(Number(s)) : ''; }; };
  money($('iPaid')); money($('iRef'));
  $('iSt').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; st.status = b.dataset.s; [...$('iSt').children].forEach((x) => x.classList.toggle('on', x === b)); $('iPaidW').hidden = st.status !== '구매 완료'; };
  $('iCat').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; st.cat = b.dataset.c; [...$('iCat').children].forEach((x) => x.classList.toggle('on', x === b)); };
  $('iC').onclick = closeSheet;
  $('iMemoBtn').onclick = async () => {
    const t = $('iMemo').value.trim(); if (!t) return;
    $('iMemoBtn').disabled = true;
    try { await bWrite('babyAddMemo', [t, id], '메모를 남겼어요'); bItemSheet(id); } catch (e) { $('iMemoBtn').disabled = false; }
  };
  $('iS').onclick = async () => {
    const btn = $('iS'); btn.disabled = true; btn.textContent = '저장 중…';
    const v = (x) => { const s = $(x).value.replace(/[^\d]/g, ''); return s ? Number(s) : null; };
    try {
      const paid = st.status === '구매 완료' ? v('iPaid') : it.paid;
      if (st.status !== it.status || paid !== it.paid) await bWrite('babySetStatus', [id, st.status, paid == null ? '' : paid]);
      const f = {}, nm = $('iName').value.trim(), ref = v('iRef'), note = $('iNote').value.trim(), url = $('iUrl').value.trim();
      if (nm && nm !== it.name) f.name = nm;
      if (st.cat !== it.cat) f.cat = st.cat;
      if (ref !== it.ref) f.ref = ref == null ? '' : ref;
      if (note !== (it.note || '')) f.note = note;
      if (url) { if (!/^https?:\/\//.test(url)) { toast('링크는 https:// 로 시작해야 해요'); btn.disabled = false; btn.textContent = '저장'; return; } f.url = url; }
      if (Object.keys(f).length) await bWrite('babyEditItem', [id, f]);
      toast('저장했어요'); closeSheet();
    } catch (e) { btn.disabled = false; btn.textContent = '저장'; }
  };
}

function bAddSheet(pre) {
  pre = pre || {};
  const cats = bCats(); if (cats.indexOf('기타') < 0) cats.push('기타');
  const st = { cat: pre.cat || (S.bcat !== 'all' && S.bcat !== 'pick' ? S.bcat : '') };
  openSheet('<h2>살 것 추가</h2>' + (pre.memoText ? '<div class="lab" style="margin:-6px 0 10px">메모: ' + esc(pre.memoText.slice(0, 80)) + '</div>' : '') +
    '<div class="fl">이름</div><input class="inp" id="aName" placeholder="예: 젖병 소독기" value="' + esc(pre.name || '') + '">' +
    '<div class="fl">카테고리</div><div class="wrapchips" id="aCat">' + cats.map((c) => '<button class="chip' + (c === st.cat ? ' on' : '') + '" data-c="' + esc(c) + '">' + esc(c) + '</button>').join('') +
    '<button class="chip" data-new="1">+ 새 카테고리</button></div>' +
    '<input class="inp" id="aNewCat" placeholder="새 카테고리 이름 (예: 수유)" hidden style="margin-top:8px">' +
    '<div class="fl">기준가 (선택)</div><input class="inp num" id="aRef" inputmode="numeric" placeholder="₩0">' +
    '<div class="fl">참고 링크 (선택)</div><input class="inp" id="aUrl" placeholder="https://">' +
    '<div class="fl">설명 (선택)</div><input class="inp" id="aNote" placeholder="원하는 색상, 구성 등">' +
    '<div class="lab" style="margin-top:12px">추가하면 다음 날부터 매일 가격을 같이 확인해요</div>' +
    '<div class="sheet-acts"><button class="btn" id="aC">취소</button><button class="btn primary" id="aS">추가</button></div>');
  $('aRef').oninput = () => { const s = $('aRef').value.replace(/[^\d]/g, ''); $('aRef').value = s ? won(Number(s)) : ''; };
  $('aCat').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    [...$('aCat').children].forEach((x) => x.classList.toggle('on', x === b));
    if (b.dataset.new) { st.cat = ''; $('aNewCat').hidden = false; $('aNewCat').focus(); } else { st.cat = b.dataset.c; $('aNewCat').hidden = true; }
  };
  $('aC').onclick = closeSheet;
  $('aS').onclick = async () => {
    const name = $('aName').value.trim(); if (!name) { toast('이름을 적어주세요'); return; }
    const cat = st.cat || $('aNewCat').value.trim() || '기타';
    const url = $('aUrl').value.trim();
    if (url && !/^https?:\/\//.test(url)) { toast('링크는 https:// 로 시작해야 해요'); return; }
    const s = $('aRef').value.replace(/[^\d]/g, '');
    $('aS').disabled = true;
    try {
      await bWrite('babyAddItem', [{ name, cat, ref: s ? Number(s) : '', url, note: $('aNote').value.trim(), memo: pre.memo || '' }], '목록에 추가했어요');
      closeSheet(); S.bview = 'list'; S.bcat = 'all'; render();
    } catch (e) { $('aS').disabled = false; }
  };
  setTimeout(() => { if (!pre.name) $('aName').focus(); }, 300);
}

function bPlusSheet() {
  openSheet('<h2>무엇을 남길까요?</h2>' +
    '<button class="srow link big" id="pMemo"><span>아이디어 · 메모 남기기<br><small class="lab">사고 싶은 것, 의견, 떠오른 생각</small></span><span class="r"></span></button>' +
    '<button class="srow link big" id="pItem"><span>살 것 목록에 추가<br><small class="lab">매일 가격을 같이 확인해요</small></span><span class="r"></span></button>' +
    '<button class="srow link big" id="pPhoto"><span>앨범에 사진 올리기<br><small class="lab">찍은 날짜에 맞춰 달력에 들어가요</small></span><span class="r"></span></button>');
  $('pPhoto').onclick = () => { closeSheet(); S.bview = 'album'; render(); pickPhotos(); };
  $('pMemo').onclick = () => { closeSheet(); S.bview = 'memo'; render(); setTimeout(() => $('mTxt') && $('mTxt').focus(), 250); };
  $('pItem').onclick = () => { closeSheet(); setTimeout(() => bAddSheet(), 200); };
}

function dueSheet() {
  const cur = (S.baby && S.baby.meta && S.baby.meta.dueDate) || '';
  openSheet('<h2>출산 예정일</h2><div class="lab" style="margin:-6px 0 10px">홈과 짹짹이 탭에 D-day와 임신 주수가 보여요</div>' +
    '<input class="inp" id="dD" type="date" value="' + esc(cur) + '">' +
    '<div class="sheet-acts"><button class="btn" id="dC">취소</button><button class="btn primary" id="dS">저장</button></div>');
  $('dC').onclick = closeSheet;
  $('dS').onclick = async () => { $('dS').disabled = true; try { await bWrite('babySetMeta', [{ dueDate: $('dD').value }], '저장했어요'); closeSheet(); if (S.tab === 'set' || isDesk()) render(); } catch (e) { $('dS').disabled = false; } };
}

function bMemoEditSheet(m) {
  openSheet('<h2>메모 수정</h2><div class="lab" style="margin:-6px 0 10px">' + esc(m.by || '') + ' · ' + esc(ago(m.at)) + ' 작성 · 누구나 고칠 수 있어요</div>' +
    '<textarea class="inp" id="meTxt" rows="5" style="width:100%;resize:vertical"></textarea>' +
    '<div class="sheet-acts"><button class="btn" id="meC">취소</button><button class="btn primary" id="meS">저장</button></div>');
  $('meTxt').value = m.text;
  $('meC').onclick = closeSheet;
  $('meS').onclick = async () => {
    const t = $('meTxt').value.trim(); if (!t) { toast('내용을 적어주세요'); return; }
    if (t === m.text) { closeSheet(); return; }
    $('meS').disabled = true;
    try { await bWrite('babyMemoEdit', [m.id, t], '메모를 고쳤어요'); closeSheet(); } catch (e) { $('meS').disabled = false; }
  };
}

async function bMemoAct(act, id) {
  const m = (S.baby.memos || []).find((x) => x.id === id); if (!m) return;
  if (act === 'add') { bAddSheet({ memo: id, memoText: m.text, name: m.text.split('\n')[0].slice(0, 40) }); return; }
  if (act === 'edit') { bMemoEditSheet(m); return; }
  if (act === 'del' && !confirm('이 메모를 지울까요?')) return;
  const st = { done: '완료', open: '열림', del: '삭제' }[act];
  await bWrite('babyMemoSet', [id, st], act === 'del' ? '지웠어요' : act === 'done' ? '완료로 표시했어요' : '다시 열었어요');
}


/* ────────── 아기 앨범 ──────────
   달력에서 날짜별로 사진을 보고, 전체 보기로 모아 봐요. 홈에는 고른 사진 3장이 떠요.
   사진은 성현 구글 드라이브(비공개)에 저장되고, 썸네일은 폰에 저장해 두고 다시 쓰여요. */
const ALB_CACHE = 'gb-album';
const WD = ['일', '월', '화', '수', '목', '금', '토'];

async function loadAlbum(force) {
  if (!S.key) return;
  if (!force && S.albAt && Date.now() - S.albAt < 60000) return;
  try { applyAlbum(await api('albList')); } catch (e) { /* 다음에 다시 */ }
}
function applyAlbum(d) {
  if (!d || !d.photos) return;
  S.alb = d; S.albAt = Date.now(); writeJ('gb.alb', d); renderBell();
  (d.pins || []).forEach((p) => { if (p.thumb) { S.thumbs[p.id] = p.thumb; putThumb(p.id, p.thumb); } });
  if (S.tab === 'home' || (S.tab === 'baby' && S.bview === 'album')) render();
}
async function aWrite(fn, args, okMsg) {
  setLoading(true);
  try { const d = await api(fn, ...args); if (d && d.photos) applyAlbum(d); if (okMsg) toast(okMsg); haptic(); return d; }
  catch (e) { toast(e.message); throw e; } finally { setLoading(false); }
}

/* 썸네일 저장소 (폰의 Cache Storage) */
async function getThumb(id) {
  if (S.thumbs[id]) return S.thumbs[id];
  try { const c = await caches.open(ALB_CACHE); const r = await c.match('/alb/' + id); if (r) { const t = await r.text(); S.thumbs[id] = t; return t; } } catch (e) { /* 없음 */ }
  return null;
}
async function putThumb(id, data) { try { const c = await caches.open(ALB_CACHE); await c.put('/alb/' + id, new Response(data)); } catch (e) { /* 저장 공간 부족 등 */ } }
let thumbQ = Promise.resolve();
function ensureThumbs(ids) {
  thumbQ = thumbQ.then(async () => {
    const miss = [];
    for (const id of ids) { if (!(await getThumb(id))) miss.push(id); }
    for (let i = 0; i < miss.length; i += 30) {
      try {
        const got = await api('albThumbs', miss.slice(i, i + 30));
        Object.keys(got).forEach((k) => { S.thumbs[k] = got[k]; putThumb(k, got[k]); });
      } catch (e) { break; }
    }
    paintThumbs();
  });
  return thumbQ;
}
function paintThumbs() {
  document.querySelectorAll('[data-thumb]').forEach((el) => {
    const t = S.thumbs[el.dataset.thumb];
    if (t && el.dataset.painted !== '1') { el.style.backgroundImage = 'url("' + t + '")'; el.dataset.painted = '1'; el.classList.add('has'); }
  });
}

/* 날짜 → 임신 주수 / 예정일 이후 일수 */
function ageLabel(iso) {
  const due = S.baby && S.baby.meta && S.baby.meta.dueDate;
  if (!due) return '';
  const left = Math.round((new Date(due + 'T00:00:00') - new Date(iso + 'T00:00:00')) / 864e5);
  if (left > 0) { const gd = 280 - left; return gd >= 0 ? '임신 ' + Math.floor(gd / 7) + '주 ' + (gd % 7) + '일' : ''; }
  return '예정일 +' + (-left) + '일';
}
function dayTitle(iso) { const d = new Date(iso + 'T00:00:00'); return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + WD[d.getDay()] + ')'; }

/* 앨범 화면 (출산준비 탭의 세 번째 칸) */
function albumView() {
  const A = S.alb || { photos: [] };
  if (!S.albYm) S.albYm = A.photos.length ? A.photos[0].date.slice(0, 7) : ymOf(new Date());
  let h = '<div class="albbar"><div class="seg mini" id="aMode"><button data-amode="cal" class="' + (S.albMode === 'cal' ? 'on' : '') + '">달력</button><button data-amode="all" class="' + (S.albMode === 'all' ? 'on' : '') + '">전체</button></div>' +
    '<button class="btn primary" data-aup="1">＋ 사진 올리기</button></div>';
  if (!A.photos.length) {
    return h + '<div class="card empty albempty">아직 사진이 없어요<br><small>초음파 사진부터 올려보세요. 홈에는 고른 사진 3장이 보여요</small></div>';
  }
  h += S.albMode === 'all' ? albumAll(A.photos) : albumCal(A.photos);
  return h;
}
function albumCal(photos) {
  const ym = S.albYm, p = ym.split('-'), y = +p[0], m = +p[1];
  const byDay = {};
  photos.forEach((ph) => { if (ph.date.slice(0, 7) === ym) (byDay[ph.date] = byDay[ph.date] || []).push(ph); });
  const first = new Date(y, m - 1, 1).getDay(), days = new Date(y, m, 0).getDate();
  const today = todayIso();
  let cells = '';
  for (let i = 0; i < first; i++) cells += '<div class="cd empty"></div>';
  const want = [];
  for (let d = 1; d <= days; d++) {
    const iso = ym + '-' + pad2(d), ps = byDay[iso] || [];
    if (ps.length) want.push(ps[0].id);
    cells += '<div class="cd' + (ps.length ? ' ph' : '') + (iso === today ? ' today' : '') + (iso === S.albDay ? ' sel' : '') + '"' + (ps.length ? ' data-aday="' + iso + '"' : '') + '>' +
      (ps.length ? '<i class="th" data-thumb="' + ps[0].id + '"></i>' : '') + '<span class="dn">' + d + '</span>' + (ps.length > 1 ? '<b class="pc">' + ps.length + '</b>' : '') + '</div>';
  }
  const cnt = Object.values(byDay).reduce((a, x) => a + x.length, 0);
  let h = '<div class="card calcard"><div class="calhd"><button class="nav" data-amon="-1">‹</button><div><b>' + y + '년 ' + m + '월</b><small>' + (cnt ? '사진 ' + cnt + '장' : '사진 없음') + '</small></div><button class="nav" data-amon="1">›</button></div>' +
    '<div class="wk">' + WD.map((w, i) => '<span class="' + (i === 0 ? 'sun' : i === 6 ? 'sat' : '') + '">' + w + '</span>').join('') + '</div>' +
    '<div class="cal">' + cells + '</div></div>';
  const sel = S.albDay && S.albDay.slice(0, 7) === ym ? (byDay[S.albDay] || []) : [];
  if (sel.length) {
    h += '<div class="card"><h3 class="sec">' + esc(dayTitle(S.albDay)) + ' <small>' + esc(ageLabel(S.albDay)) + '</small></h3>' + gridHtml(sel) + '</div>';
    sel.forEach((x) => want.push(x.id));
  } else h += '<div class="foot">사진이 있는 날짜를 누르면 그날 사진이 보여요</div>';
  setTimeout(() => { paintThumbs(); ensureThumbs(want); }, 0);
  return h;
}
function albumAll(photos) {
  const lim = S.albLimit || 60, list = photos.slice(0, lim);
  const groups = [];
  list.forEach((ph) => { const k = ph.date.slice(0, 7), g = groups[groups.length - 1]; if (g && g.k === k) g.ps.push(ph); else groups.push({ k, ps: [ph] }); });
  let h = groups.map((g) => '<div class="day"><span>' + ymLabel(g.k) + '</span><span>' + g.ps.length + '장</span></div><div class="card tight albgrid">' + gridHtml(g.ps) + '</div>').join('');
  if (photos.length > lim) h += '<button class="addrow" data-amore="1">더 보기 (' + (photos.length - lim) + '장 더)</button>';
  setTimeout(() => { paintThumbs(); ensureThumbs(list.map((x) => x.id)); }, 0);
  return h;
}
function gridHtml(ps) {
  return '<div class="pgrid">' + ps.map((ph) => '<button class="pt" data-aph="' + esc(ph.id) + '"><i class="th" data-thumb="' + esc(ph.id) + '"></i>' + (ph.pin ? '<b class="pin">★</b>' : '') + '</button>').join('') + '</div>';
}

/* 홈: 고른 사진 3장 (D-day 위) */
function homePhotos() {
  const A = S.alb;
  if (!A) return '';
  const pins = (A.pins || []).slice(0, 3);
  if (!pins.length) {
    return '<div class="strip light hpempty" data-go="baby" data-bv="album"><span class="k">앨범</span><span class="hn">' + (A.photos.length ? '사진을 눌러 ★ 홈에 고정하면 여기 3장이 보여요' : '짹짹이 사진을 올리면 여기 3장이 보여요') + '</span><span class="chev">›</span></div>';
  }
  setTimeout(() => { paintThumbs(); ensureThumbs(pins.map((p) => p.id)); }, 0);
  return '<div class="hpics">' + pins.map((p) => '<button class="hp" data-aph="' + esc(p.id) + '"><i class="th" data-thumb="' + esc(p.id) + '"' + (S.thumbs[p.id] ? ' style="background-image:url(&quot;' + S.thumbs[p.id] + '&quot;)" data-painted="1"' : '') + '></i><span>' + esc(p.date.slice(5).replace('-', '.')) + '</span></button>').join('') + '</div>';
}

/* 사진 보기 · 고치기 */
async function photoSheet(id) {
  const ph = ((S.alb && S.alb.photos) || []).find((x) => x.id === id) || ((S.alb && S.alb.pins) || []).find((x) => x.id === id);
  if (!ph) return;
  const thumb = await getThumb(id);
  openSheet('<div class="pview"><img id="pvImg" src="' + (thumb || '') + '" alt=""><div class="pvload" id="pvLoad">원본 불러오는 중…</div></div>' +
    '<div class="pvmeta"><span>' + esc(dayTitle(ph.date)) + '</span><small>' + esc(ageLabel(ph.date)) + (ph.by ? ' · ' + esc(ph.by) + ' 올림' : '') + '</small></div>' +
    '<div class="fl">날짜</div><input class="inp" id="pvDate" type="date" value="' + esc(ph.date) + '">' +
    '<div class="fl">메모</div><textarea class="inp" id="pvMemo" rows="2" placeholder="이날의 기록을 남겨요 (예: 첫 초음파, 100일)">' + esc(ph.memo) + '</textarea>' +
    '<div class="sheet-acts"><button class="btn danger" id="pvDel">삭제</button><button class="btn" id="pvPin">' + (ph.pin ? '★ 홈 고정 해제' : '☆ 홈에 고정') + '</button><button class="btn primary" id="pvSave">저장</button></div>');
  api('albPhoto', id).then((r) => { const im = $('pvImg'); if (im && r && r.src) { im.src = r.src; } const l = $('pvLoad'); if (l) l.remove(); }).catch(() => { const l = $('pvLoad'); if (l) l.textContent = '원본을 못 불러왔어요'; });
  $('pvPin').onclick = async () => { $('pvPin').disabled = true; try { await aWrite('albPin', [id, !ph.pin], ph.pin ? '홈 고정을 풀었어요' : '홈에 고정했어요'); closeSheet(); } catch (e) { $('pvPin').disabled = false; } };
  $('pvDel').onclick = async () => { if (!confirm('이 사진을 지울까요? 드라이브에서도 휴지통으로 옮겨져요.')) return; try { await aWrite('albDelete', [id], '지웠어요'); closeSheet(); } catch (e) { /* toast */ } };
  $('pvSave').onclick = async () => {
    const f = {}; const dv = $('pvDate').value, mv = $('pvMemo').value.trim();
    if (dv && dv !== ph.date) f.date = dv; if (mv !== (ph.memo || '')) f.memo = mv;
    if (!Object.keys(f).length) { closeSheet(); return; }
    $('pvSave').disabled = true;
    try { await aWrite('albEdit', [id, f], '저장했어요'); if (f.date) { S.albYm = f.date.slice(0, 7); S.albDay = f.date; } closeSheet(); } catch (e) { $('pvSave').disabled = false; }
  };
}

/* 올리기: 폰에서 줄여서(원본 1600px · 썸네일 400px) 한 장씩 보내요 */
function pickPhotos() {
  let inp = $('albFile');
  if (!inp) { inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.multiple = true; inp.id = 'albFile'; inp.hidden = true; document.body.appendChild(inp); }
  inp.value = '';
  inp.onchange = () => uploadPhotos([...inp.files]);
  inp.click();
}
async function uploadPhotos(files) {
  if (!files.length) return;
  let ok = 0, last = '';
  setLoading(true);
  for (let i = 0; i < files.length; i++) {
    toast('사진 올리는 중 ' + (i + 1) + '/' + files.length);
    try {
      const f = files[i];
      const date = (await exifDate(f)) || isoOfTime(f.lastModified) || todayIso();
      const full = await shrink(f, 1600, 0.85), thumb = await shrink(f, 400, 0.75);
      const r = await api('albUpload', { date, full, thumb });
      S.thumbs[r.id] = thumb; putThumb(r.id, thumb);
      ok++; last = date;
    } catch (e) { toast((e && e.message) || '이 사진은 올리지 못했어요'); await new Promise((r) => setTimeout(r, 1200)); }
  }
  setLoading(false);
  if (ok) { S.albYm = last.slice(0, 7); S.albDay = last; await loadAlbum(true); toast(ok + '장 올렸어요 · 사진을 눌러 ☆ 홈에 고정할 수 있어요'); }
}
function isoOfTime(t) { if (!t) return ''; const d = new Date(t); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
async function shrink(file, max, q) {
  let src;
  try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch (e) {
    src = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('이 사진 형식은 열 수 없어요 (HEIC는 아이폰에서 올리면 자동 변환돼요)')); im.src = URL.createObjectURL(file); });
  }
  const w = src.width, h = src.height, s = Math.min(1, max / Math.max(w, h));
  const cv = document.createElement('canvas'); cv.width = Math.round(w * s); cv.height = Math.round(h * s);
  cv.getContext('2d').drawImage(src, 0, 0, cv.width, cv.height);
  return cv.toDataURL('image/jpeg', q);
}
/* 사진 속 촬영 날짜(EXIF DateTimeOriginal) 읽기 */
async function exifDate(file) {
  try {
    const buf = new DataView(await file.slice(0, 256 * 1024).arrayBuffer());
    if (buf.getUint16(0) !== 0xFFD8) return '';
    let o = 2;
    while (o + 4 < buf.byteLength) {
      const mk = buf.getUint16(o), len = buf.getUint16(o + 2);
      if (mk === 0xFFE1 && buf.getUint32(o + 4) === 0x45786966) {
        const t = o + 10, le = buf.getUint16(t) === 0x4949;
        const u16 = (p) => buf.getUint16(p, le), u32 = (p) => buf.getUint32(p, le);
        const readIfd = (ifd, tag) => { const n = u16(t + ifd); for (let i = 0; i < n; i++) { const e = t + ifd + 2 + i * 12; if (u16(e) === tag) return e; } return 0; };
        const ex = readIfd(u32(t + 4), 0x8769);
        const dto = ex ? readIfd(u32(ex + 8), 0x9003) : 0;
        const dt = dto || readIfd(u32(t + 4), 0x0132);
        if (!dt) return '';
        const off = t + u32(dt + 8); let s = '';
        for (let i = 0; i < 10; i++) s += String.fromCharCode(buf.getUint8(off + i));
        return /^\d{4}:\d{2}:\d{2}$/.test(s) ? s.replace(/:/g, '-') : '';
      }
      if ((mk & 0xFF00) !== 0xFF00) break;
      o += 2 + len;
    }
  } catch (e) { /* 날짜 없음 */ }
  return '';
}


/* ────────── 알림 (헤더 오른쪽 종) ──────────
   · 확인 필요 거래(해외결제 등): 정리될 때까지 계속 떠요
   · 상대방이 남긴 새 메모 · 새 사진, 가격이 내려간 품목, 3일 안에 시작하는 행사: 종을 열어보면 '읽음'이 돼요 */
const BELL_ICON = SV('<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>');
function seenAt() { return localStorage.getItem('gb.seen') || ''; }
function bellItems() {
  const out = [], seen = seenAt();
  const cur = (S.data && S.data.month === ymOf(new Date())) ? S.data : readJ('gb.m.' + ymOf(new Date()));
  const reviews = cur ? (cur.rows || []).filter((r) => r.review) : [];
  reviews.forEach((r) => out.push({ k: 'rev', sticky: true, t: '확인 필요 거래', d: [esc(r.date), esc(r.memo || '-'), won(r.amt)].map((x) => '<span class="nw">' + x + '</span>').join(' · '), go: 'txrev' }));
  // 날짜가 지났는데 아직 '예정'인 계좌이체 고정지출 → 확정할 때까지 남아 있음
  const ovx = (S.data && S.data.ov) || (cur && cur.ov) || {};
  (ovx.overdue || []).forEach((r) => out.push({ k: 'plan', sticky: true, t: '확정 필요 · 날짜 지난 예정', d: [esc(r.iso.slice(5).replace('-', '/')), esc(r.memo || r.cat || '-'), won(r.amt)].map((x) => '<span class="nw">' + x + '</span>').join(' · '), go: 'plan' }));
  const me = (S.baby && S.baby.me) || '';
  ((S.baby && S.baby.memos) || []).filter((m) => m.st === '열림' && m.by !== me && m.at > seen)
    .forEach((m) => out.push({ k: 'memo', t: esc(m.by) + '님의 새 메모', d: esc(m.text.split('\n')[0]), go: 'memo', at: m.at }));
  const newPh = ((S.alb && S.alb.photos) || []).filter((p) => p.by && p.by !== me && p.at > seen);
  if (newPh.length) out.push({ k: 'photo', t: '새 사진 ' + newPh.length + '장', d: esc(newPh[0].by) + '님이 앨범에 올렸어요', go: 'album', at: newPh[0].at });
  // 가격 소식: 최근 가격 확인(meta.updated)이 종을 마지막으로 연 뒤에 들어왔을 때만 새 알림으로
  const upd = (S.baby && S.baby.meta && S.baby.meta.updated) || '', updT = upd ? new Date(upd).getTime() : 0, seenT = seen ? new Date(seen).getTime() : 0, updDay = upd.slice(0, 10);
  ((S.baby && S.baby.items) || []).forEach((i) => {
    const t = i.trend || []; if (t.length < 2) return;
    const ch = t[t.length - 1][1] - t[t.length - 2][1];
    if (ch < 0 && t[t.length - 1][0] >= updDay && (!seenT || updT > seenT)) out.push({ k: 'price', t: '가격 내려감', d: esc(i.name.replace(/\s*\(.*\)$/, '')) + ' <b class="pdown nw">▼' + man(-ch) + '</b>', go: 'list', at: t[t.length - 1][0] });
  });
  if (S.baby) bEvents().filter((e) => e.dd <= 3).forEach((e) => out.push({ k: 'event', t: e.dd <= 0 ? '행사 진행 중' : '행사 ' + e.tag, d: esc(e.name) + ' ' + esc(e.label), go: 'list', sticky: true }));
  // 부동산: 관심 단지 새 전세(가격 상관없이)와 가격 인하 (종을 연 뒤에 생긴 것, 최근 7일)
  // 서버가 매물마다 f(처음 본 시각), pp/da(내리기 전 가격, 내린 시각)를 붙여 줘요. 표시가 없는 옛 기록은 예전처럼 fresh로 판단해요.
  ((S.home && S.home.watch) || []).forEach((x) => {
    const l = x.last; if (!l) return;
    const lastT = reT(l.at), wk = Date.now() - 7 * 864e5, fr = {}; (x.fresh || []).forEach((a) => { fr[a.no] = 1; });
    const nw = (l.list || []).filter((a) => a.f ? (reT(a.f) > seenT && reT(a.f) > wk) : (fr[a.no] && (!seenT || lastT > seenT)));
    if (nw.length) out.push({ k: 'home', t: '관심 단지 새 전세', d: esc(x.name) + ' <b class="nw num">' + eok(Math.min(...nw.map((a) => a.p || Infinity))) + '</b>' + (nw.length > 1 ? ' 외 ' + (nw.length - 1) + '건' : ''), go: 're', id: x.id, at: l.at });
    const dn = (l.list || []).filter((a) => a.pp && a.da && reT(a.da) > seenT && reT(a.da) > wk);
    if (dn.length) out.push({ k: 'home', t: '관심 단지 가격 인하', d: esc(x.name) + ' ' + eok(dn[0].p) + ' <b class="pdown nw">▼' + man(dn[0].pp - dn[0].p) + '</b>' + (dn.length > 1 ? ' 외 ' + (dn.length - 1) + '건' : ''), go: 're', id: x.id, at: dn[0].da });
  });
  // 토스 모임통장은 문자가 없어서 직접 적어요 → 한 달 넘게 안 고쳤으면 알려드려요
  const toss = (ovx.assets || []).find((a) => /토스/.test(a.name) && a.kind !== '부채');
  if (toss) {
    const days = toss.updated ? (Date.now() - new Date(toss.updated + 'T00:00:00').getTime()) / 864e5 : 999;
    if (days > 31) out.push({ k: 'toss', sticky: true, t: '토스 모임 잔액 입력', d: toss.updated ? '마지막 입력 ' + esc(toss.updated.slice(5).replace('-', '/')) : '아직 입력 전이에요', go: 'toss' });
  }
  return out;
}
function renderBell() {
  const b = $('bell'); if (!b) return;
  const n = bellItems().length;
  b.querySelector('b').textContent = n > 99 ? '99+' : String(n);
  b.classList.toggle('has', n > 0);
}
function bellSheet() {
  const items = bellItems();
  const ICO = { rev: '!', plan: '✓', memo: '✎', photo: '▣', price: '↓', event: '◷', home: '⌂', toss: '₩' };
  openSheet('<h2>알림</h2>' + (items.length ? '<div class="bl">' + items.map((it, i) =>
    '<button class="bli ' + it.k + '" data-bl="' + i + '"><span class="bi">' + ICO[it.k] + '</span><span class="bt"><b>' + it.t + '</b><small>' + it.d + '</small></span><span class="chev">›</span></button>').join('') + '</div>'
    : '<div class="empty">새 알림이 없어요</div>') +
    '<div class="lab" style="margin-top:12px">확인 필요 거래와 임박한 행사는 정리될 때까지 남아 있어요</div>');
  localStorage.setItem('gb.seen', new Date().toISOString());
  renderBell();
  $('sheet').onclick = (e) => {
    const el = e.target.closest('[data-bl]'); if (!el) return;
    const it = items[Number(el.dataset.bl)]; closeSheet(); $('sheet').onclick = null;
    if (it.go === 'txrev') { S.led = 'list'; S.filter = 'review'; S.cat = ''; go('tx'); }
    else if (it.go === 'plan') { S.led = 'sum'; go('tx'); setTimeout(() => { const c = $('odCard'); if (c) c.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 350); }
    else if (it.go === 're') { S.reTab = 'watch'; go('asset'); if (it.id) setTimeout(() => reItemSheet(it.id), 350); }
    else if (it.go === 'toss') { S.led = 'asset'; go('tx'); setTimeout(tossSheet, 350); }
    else { S.bview = it.go; go('baby'); }
  };
}

/* ────────── 이벤트 ────────── */
function findRow(row) { return S.data && S.data.rows.find((r) => r.row === Number(row)); }
function go(tab) {
  if (isDesk()) { deskGo(tab); return; }
  S.tab = tab;
  document.querySelectorAll('.pg').forEach((p) => p.classList.toggle('on', p.dataset.p === tab));
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('on', t.dataset.t === tab));
  window.scrollTo(0, 0);
  render();
  if (tab === 'baby' || tab === 'home') { loadBaby(); loadAlbum(); }
  if (tab === 'asset') loadHome();
}

function bind() {
  $('tabs').onclick = (e) => { const t = e.target.closest('.tab'); if (t) { haptic(); go(t.dataset.t); } };
  $('prev').onclick = () => loadMonth(ymShift(S.ym, -1));
  $('next').onclick = () => loadMonth(ymShift(S.ym, 1));
  $('refresh').onclick = () => { S.err = ''; if (isDesk()) { loadMonth(S.ym, true); loadBaby(true); loadAlbum(true); loadHome(true); return; } if (S.tab === 'baby') { loadBaby(true); loadAlbum(true); } else { loadMonth(S.ym, true); if (S.tab === 'home') { loadBaby(true); loadAlbum(true); } if (S.tab === 'asset') loadHome(true); } };
  $('bell').onclick = () => { haptic(); bellSheet(); };
  $('addBtn').onclick = () => (S.tab === 'baby' ? (S.bview === 'album' ? pickPhotos() : bPlusSheet()) : txSheet(null));
  $('ledSeg').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; S.led = b.dataset.led; window.scrollTo(0, 0); render(); };
  document.addEventListener('toggle', (e) => { const t = e.target; if (t.dataset && t.dataset.bshops) S.bopen[t.dataset.bshops] = t.open; }, true);
  $('scrim').onclick = () => { if (S.deskSet && !$('sheet').classList.contains('on')) deskSet(false); else closeSheet(); };
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && S.deskSet && !$('sheet').classList.contains('on')) deskSet(false); });
  DESK.addEventListener('change', () => {
    if (isDesk()) { S.tab = 'home'; render(); loadHome(); }
    else { deskSet(false); deskMount(false); go(S.tab || 'home'); }
  });
  $('q').oninput = () => { S.q = $('q').value; renderTx(); };
  $('txChips').onclick = (e) => { const b = e.target.closest('.chip'); if (!b) return; S.filter = b.dataset.f; S.cat = ''; renderTx(); };
  document.addEventListener('click', async (e) => {
    if (e.target.closest('a,summary')) return;
    if (e.target.id === 'mSend') {
      const t = $('mTxt').value.trim(); if (!t) { toast('내용을 적어주세요'); return; }
      e.target.disabled = true;
      try { await bWrite('babyAddMemo', [t, ''], '메모를 남겼어요'); } catch (err) { e.target.disabled = false; }
      return;
    }
    const el = e.target.closest('[data-ok],[data-okp],[data-edit],[data-cat],[data-go],[data-ym],[data-asset],[data-set],[data-led],[data-bview],[data-bcat],[data-bitem],[data-mact],[data-badd],[data-trip],[data-tripadd],[data-amode],[data-aup],[data-aday],[data-amon],[data-aph],[data-amore],[data-re],[data-reback],[data-retab],[data-reitem]');
    if (!el || el.closest('#sheet')) return;
    if (el.dataset.trip) { tripSheet(el.dataset.trip); return; }
    if (el.dataset.re) { S.reTab = el.dataset.re === 'watch' ? 'watch' : 'home'; go('asset'); return; }
    if (el.dataset.retab) { S.reTab = el.dataset.retab; render(); return; }
    if (el.dataset.reitem) { reItemSheet(el.dataset.reitem); return; }
    if (el.dataset.tripadd) { tripEditSheet(null); return; }
    if (el.dataset.led) { S.led = el.dataset.led; window.scrollTo(0, 0); render(); return; }
    if (el.dataset.bview) { S.bview = el.dataset.bview; render(); if (S.bview === 'album') loadAlbum(); return; }
    if (el.dataset.amode) { S.albMode = el.dataset.amode; render(); return; }
    if (el.dataset.aup) { pickPhotos(); return; }
    if (el.dataset.aday) { S.albDay = S.albDay === el.dataset.aday ? null : el.dataset.aday; render(); return; }
    if (el.dataset.amon) { S.albYm = ymShift(S.albYm || ymOf(new Date()), Number(el.dataset.amon)); S.albDay = null; render(); return; }
    if (el.dataset.aph) { photoSheet(el.dataset.aph); return; }
    if (el.dataset.amore) { S.albLimit = (S.albLimit || 60) + 60; render(); return; }
    if (el.dataset.bcat) { S.bcat = el.dataset.bcat; render(); return; }
    if (el.dataset.bitem) { bItemSheet(el.dataset.bitem); return; }
    if (el.dataset.mact) { bMemoAct(el.dataset.mact, el.dataset.mid); return; }
    if (el.dataset.badd) { bAddSheet(); return; }
    if (el.dataset.set === 'due') { dueSheet(); return; }
    if (el.dataset.go === 'txrev') { S.led = 'list'; S.filter = 'review'; S.cat = ''; go('tx'); return; }
    if (el.dataset.go === 'txasset') { S.led = 'asset'; go('tx'); return; }
    if (el.dataset.go && el.dataset.led2) { S.led = el.dataset.led2; }
    if (el.dataset.go && el.dataset.bv) { S.bview = el.dataset.bv; }
    if (el.dataset.okp) { el.disabled = true; await write('confirmTx', [S.ym, Number(el.dataset.okp)], '확정했어요'); return; }
    if (el.dataset.ok) { el.disabled = true; await write('confirmTx', [S.ym, Number(el.dataset.ok)], '확인했어요 · 다음부터 자동 분류'); return; }
    if (el.dataset.edit) { const r = findRow(el.dataset.edit); if (r) txSheet(r); return; }
    if (el.dataset.cat) { S.cat = el.dataset.cat; S.filter = 'all'; S.led = 'list'; go('tx'); return; }
    if (el.dataset.go) { go(el.dataset.go); return; }
    if (el.dataset.ym) { loadMonth(el.dataset.ym); return; }
    if (el.dataset.asset) {
      const a = ((S.data.ov || {}).assets || []).find((x) => x.row === Number(el.dataset.asset)); if (!a) return;
      numSheet(a.name, a.amt, a.mode === '문자' ? '은행 문자가 오면 자동으로 바뀌어요' : '', (v) => write('updateAsset', [S.ym, a.row, v], '저장했어요'));
      return;
    }
    if (el.dataset.set === 'budget') numSheet(ymLabel(S.ym) + ' 생활비 예산', S.data.budget, '변동지출 기준이에요', (v) => write('setBudget', [S.ym, v], '저장했어요'));
    if (el.dataset.set === 'save') saveSheet();
    if (el.dataset.set === 'carry') { const d = await write('carryFixed', [S.ym]); if (d && d.carried) toast(d.carried.count ? d.carried.from + ' 고정지출 ' + d.carried.count + '건을 가져왔어요' : '가져올 새 항목이 없어요'); }
    if (el.dataset.set === 'logout') { if (confirm('이 기기에서 로그아웃할까요? 다시 쓰려면 Google 계정으로 로그인하면 돼요.')) disconnect(''); }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !S.key) { $('gBtn').disabled = false; claimLogin(); }
    if (document.visibilityState === 'visible' && S.key && S.ym && (!S.fetchedAt[S.ym] || Date.now() - S.fetchedAt[S.ym] > 60000)) loadMonth(S.ym, true);
    if (document.visibilityState === 'visible' && S.key) { loadBaby(); loadAlbum(); loadHome(); }
  });
  window.addEventListener('online', () => { S.err = ''; loadMonth(S.ym, true); });
  $('gBtn').onclick = googleLogin;
  $('keyBtn').onclick = () => connect($('keyIn').value);
  $('keyIn').onkeydown = (e) => { if (e.key === 'Enter') connect($('keyIn').value); };
}

/* ────────── 연결 ────────── */
async function connect(k, how) {
  k = String(k || '').trim();
  if (!/^gb_[0-9a-f]{20,}$/.test(k)) { $('keyErr').textContent = '연결 코드 형식이 아니에요.'; return; }
  $('keyBtn').disabled = true; $('gBtn').disabled = true; $('keyErr').textContent = '';
  S.key = k;
  try {
    const d = await api('boot', S.ym);
    saveKey(k);
    S.cfg = d.config; writeJ('gb.cfg', d.config);
    $('connect').hidden = true;
    applyMonth(d.month);
    loadBaby(true);
    loadAlbum(true);
    toast(how === 'google' ? (S.user ? S.user + ' 계정으로 로그인했어요' : '로그인했어요') : '연결됐어요');
  } catch (e) { $('keyErr').textContent = e.message === 'unauthorized' ? '연결 코드가 맞지 않아요.' : e.message; S.key = ''; }
  finally { $('keyBtn').disabled = false; $('gBtn').disabled = false; }
}

/* ────────── Google 로그인 ──────────
   구글 로그인 화면으로 갔다가 돌아오면 주소 뒤(#)에 로그인 증명(id_token)이 붙어 와요.
   서버가 그걸 구글에 다시 확인하고 허용된 계정이면 연결 코드를 줘요.
   아이폰 홈 화면 앱에서 로그인이 사파리로 넘어가 끝나도, 앱으로 돌아오면 state 값으로 결과를 찾아와요. */
function rnd16() { return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => ('0' + b.toString(16)).slice(-2)).join(''); }
function pendingLogin() { const o = readJ('gb.oauth'); return o && Date.now() - o.t < 10 * 60000 ? o : null; }
function googleLogin() {
  const o = { st: rnd16(), nonce: rnd16(), t: Date.now() };
  writeJ('gb.oauth', o);
  const q = new URLSearchParams({ client_id: GOOGLE_CLIENT_ID, redirect_uri: REDIRECT_URI, response_type: 'id_token',
    scope: 'openid email', nonce: o.nonce, state: o.st, prompt: 'select_account' });
  $('gBtn').disabled = true;
  location.href = 'https://accounts.google.com/o/oauth2/v2/auth?' + q.toString();
}
async function post(body) {
  const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), redirect: 'follow' });
  return r.json();
}
async function finishLogin(hp) {
  const mine = readJ('gb.oauth');
  const st = hp.get('state') || '';
  const err = hp.get('error');
  $('connect').hidden = false;
  if (err) { localStorage.removeItem('gb.oauth'); $('keyErr').textContent = err === 'access_denied' ? '로그인을 취소했어요.' : '로그인하지 못했어요 (' + err + ')'; return; }
  if (mine && mine.st !== st) { $('keyErr').textContent = '로그인 정보가 맞지 않아요. 다시 시도해 주세요.'; return; }
  $('gBtn').disabled = true; $('keyErr').textContent = '로그인 확인 중…';
  try {
    const j = await post({ action: 'login', idToken: hp.get('id_token'), nonce: mine ? mine.nonce : '', state: st });
    localStorage.removeItem('gb.oauth');
    if (!j.ok) {
      $('keyErr').textContent = j.error === 'not_allowed' ? (j.email || '이 계정') + '은 등록된 계정이 아니에요.' : '로그인을 확인하지 못했어요. 다시 시도해 주세요.';
      return;
    }
    S.user = j.user; localStorage.setItem('gb.user', j.user);
    await connect(j.key, 'google');
    // 홈 화면 앱에서 시작한 로그인이 사파리에서 끝난 경우 안내
    if (!mine && !matchMedia('(display-mode: standalone)').matches && !navigator.standalone) toast('홈 화면 앱으로 돌아가면 자동으로 연결돼요');
  } catch (e) { $('keyErr').textContent = '연결이 원활하지 않아요. 다시 시도해 주세요.'; }
  finally { $('gBtn').disabled = false; }
}
/* 사파리에서 끝난 로그인 결과 찾아오기 */
let claimBusy = false;
async function claimLogin() {
  const o = pendingLogin();
  if (!o || S.key || claimBusy) return;
  claimBusy = true;
  try {
    const j = await post({ action: 'claim', state: o.st });
    if (j.ok) { localStorage.removeItem('gb.oauth'); S.user = j.user; localStorage.setItem('gb.user', j.user); await connect(j.key, 'google'); }
  } catch (e) { /* 다음에 다시 시도 */ }
  finally { claimBusy = false; }
}
function disconnect(msg) {
  clearKey(); localStorage.removeItem('gb.user');
  Object.keys(localStorage).filter((k) => k.indexOf('gb.m.') === 0 || k === 'gb.cfg' || k === 'gb.baby' || k === 'gb.alb').forEach((k) => localStorage.removeItem(k));
  try { caches.delete(ALB_CACHE); } catch (e) { /* noop */ } S.alb = null; S.thumbs = {};
  S.key = ''; S.data = null; S.user = ''; S.baby = null; S.babyAt = 0;
  $('keyErr').textContent = msg || '';
  $('connect').hidden = false;
}

/* 새 버전 확인: 서버의 app.js 버전이 지금과 다르면 한 번 새로고침해요 (하루 1번 이상 반복하지 않게) */
let verChecking = false;
async function checkNewVersion() {
  if (verChecking || !navigator.onLine) return;
  verChecking = true;
  try {
    const t = await (await fetch('app.js?vc=' + Date.now(), { cache: 'no-store' })).text();
    const m = t.match(/const VERSION = '([\d.]+)'/);
    if (m && m[1] !== VERSION) {
      const key = 'gb.reloadFor';
      if (sessionStorage.getItem(key) !== m[1]) { sessionStorage.setItem(key, m[1]); toast('새 버전(v' + m[1] + ')으로 바꾸는 중…'); setTimeout(() => location.reload(), 600); }
    }
  } catch (e) { /* 다음에 다시 확인 */ } finally { verChecking = false; }
}

/* ────────── 시작 ────────── */
(function start() {
  const m = location.hash.match(/k=(gb_[0-9a-f]+)/);
  if (m) { S.key = m[1]; saveKey(m[1]); history.replaceState(null, '', location.pathname + location.search); }
  const hp = new URLSearchParams(location.hash.slice(1));
  const oauth = hp.has('id_token') || hp.has('error');
  if (oauth) history.replaceState(null, '', location.pathname + location.search);
  S.ym = ymOf(new Date());
  bind();
  if (oauth && hp.get('state')) { render(); finishLogin(hp); return; }
  if (!S.key) {
    $('connect').hidden = false; render();
    if (pendingLogin()) { claimLogin(); setInterval(() => { if (!S.key && document.visibilityState === 'visible') claimLogin(); }, 4000); }
    return;
  }
  if (!readCookie('gb_key')) saveKey(S.key);
  S.data = readJ('gb.m.' + S.ym);
  render();
  boot();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
      // 앱을 다시 열 때마다 새 버전이 있는지 확인해요
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
    }).catch(() => { /* 오프라인 캐시는 선택 기능 */ });
    checkNewVersion();
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkNewVersion(); });
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded) { reloaded = true; location.reload(); } });
  }
})();
