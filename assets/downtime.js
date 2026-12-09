/* ============================================================
   전우정밀 포털 — 비가동 원인 · 품종 WORST (downtime.js)
   데이터: 암호를 푼 window.JEONWOO_DOWNTIME (데이터암호화도구가 MES
   「기간별생산효율」 파일에서 만든 값). 비밀번호가 틀리면 데이터가 없어 표시 안 됨.
   ============================================================ */
(function () {
  "use strict";

  var LINES = ["TRANSFER", "PROGRESSIVE", "자동화", "PRO", "SHAFT"];
  var MERGED = [
    { name: "치수조정(생산+금형)", keys: ["(생산)치수조정", "(금형)치수조정"], color: "#c00000" },
    { name: "측정대기", keys: ["측정대기"], color: "#ed7d31" },
    { name: "모델교체", keys: ["모델교체"], color: "#5b9bd5" },
    { name: "작업준비", keys: ["작업준비"], color: "#ffc000" },
    { name: "설비수리(설비팀+생산)", keys: ["설비팀수리", "(생산)설비수리"], color: "#70ad47" },
  ];
  var S = { data: null, all: null, period: null, line: "TRANSFER", worst: "전체", charts: {} };
  var CAUSES_DEFAULT = ["모델교체", "(생산)치수조정", "(금형)치수조정", "측정대기", "작업준비", "설비팀수리", "(생산)설비수리", "실적초기화"];

  /* ---------- 월별 묶음 · 연간 누적 ---------- */
  function normalize(raw) {
    if (!raw) return null;
    var months = raw.months;
    if (!months && raw.lines && raw.items) {           /* 예전 한 달짜리 형식 */
      months = {}; months[raw.period || "0000-00"] = raw;
    }
    var ranges = raw.ranges || {};                     /* 여러 달 합계 파일 (예: "2026-01~2026-11") */
    if ((!months || !Object.keys(months).length) && !Object.keys(ranges).length) return null;
    return { months: months || {}, ranges: ranges, causeNames: raw.causeNames || CAUSES_DEFAULT, dept: raw.dept || {} };
  }
  function monthKeys() { return Object.keys(S.all.months).sort(); }
  function rangeKeys() { return Object.keys(S.all.ranges || {}).sort(); }
  function yearsOf() {
    var ys = {}; monthKeys().concat(rangeKeys()).forEach(function (k) { ys[k.slice(0, 4)] = 1; }); return Object.keys(ys).sort();
  }
  function rangeChip(k) {
    var a = k.slice(0, 7), b = k.slice(8, 15);
    return a.slice(0, 4) === b.slice(0, 4) ? (+a.slice(5)) + "~" + (+b.slice(5)) + "월 합계"
                                           : a.slice(2, 4) + "." + (+a.slice(5)) + "~" + b.slice(2, 4) + "." + (+b.slice(5)) + "월 합계";
  }
  function validPeriod(p) {
    if (!p) return false;
    if (p.charAt(0) === "Y") return monthKeys().some(function (k) { return k.slice(0, 4) === p.slice(1); });
    if (p.charAt(0) === "R") return !!(S.all.ranges || {})[p.slice(1)];
    return !!S.all.months[p];
  }
  function defaultPeriod() {
    var m = monthKeys().slice(-1)[0];
    return m || ("R" + rangeKeys().slice(-1)[0]);
  }
  function buildYear(y) {
    var keys = monthKeys().filter(function (k) { return k.slice(0, 4) === y; });
    var names = S.all.causeNames, lines = {}, itemMap = {}, srcs = [], minLoad = null;
    keys.forEach(function (k) {
      var mo = S.all.months[k];
      if (mo.source && srcs.indexOf(mo.source) < 0) srcs.push(mo.source);
      if (minLoad == null) minLoad = mo.minLoad;
      Object.keys(mo.lines || {}).forEach(function (l) {
        var x = mo.lines[l], L = lines[l] || (lines[l] = { count: 0, load: 0, run: 0, loss: 0, prh: 0, qty: 0, bad: 0, exact: true, causes: {} });
        L.count = Math.max(L.count, x.count || 0);
        L.load += x.load || 0; L.run += x.run || 0; L.loss += x.loss || 0;
        if (x.prh == null) L.exact = false; else { L.prh += x.prh; L.qty += x.qty || 0; L.bad += x.bad || 0; }
        names.forEach(function (n) { L.causes[n] = (L.causes[n] || 0) + ((x.causes || {})[n] || 0); });
      });
      (mo.items || []).forEach(function (it) {
        var id = it.l + "|" + it.eq + "|" + it.pn, A = itemMap[id];
        if (!A) A = itemMap[id] = { l: it.l, eq: it.eq, pn: it.pn, nm: it.nm, load: 0, loss: 0, good: 0, bad: 0, wo: 0, wa: 0, wp: 0, wq: 0, cz: {}, months: 0 };
        var w = it.load || 0;
        A.load += w; A.loss += it.loss || 0; A.good += it.good || 0; A.bad += it.bad || 0; A.months++;
        A.wo += it.oee * w; A.wa += it.a * w; A.wp += it.p * w; A.wq += it.q * w;
        if (it.cause && it.cause !== "-") A.cz[it.cause] = (A.cz[it.cause] || 0) + (it.loss || 0);
      });
    });
    Object.keys(lines).forEach(function (l) { if (!lines[l].exact) { delete lines[l].prh; delete lines[l].qty; delete lines[l].bad; } delete lines[l].exact; });
    var items = Object.keys(itemMap).map(function (id) {
      var A = itemMap[id], w = A.load || 1, top = "-", best = 0;
      Object.keys(A.cz).forEach(function (c) { if (A.cz[c] > best) { best = A.cz[c]; top = c; } });
      return { l: A.l, eq: A.eq, pn: A.pn, nm: A.nm, load: A.load, loss: A.loss, good: A.good, bad: A.bad, cause: top, months: A.months,
               oee: A.wo / w, a: A.wa / w, p: A.wp / w, q: A.wq / w };
    });
    var first = +keys[0].slice(5), last = +keys[keys.length - 1].slice(5);
    return { annual: true, year: y, nMonths: keys.length, causeNames: names, dept: S.all.dept, lines: lines, items: items, minLoad: minLoad,
             periodLabel: y + "년 누적 (" + (first === last ? first + "월" : first + "~" + last + "월 중 ") + keys.length + "개월)",
             source: srcs.length > 1 ? "MES 기간별생산효율 " + srcs.length + "개 파일" : (srcs[0] || "") };
  }
  function viewFor(period) {
    if (period.charAt(0) === "Y") return buildYear(period.slice(1));
    var mo = period.charAt(0) === "R" ? S.all.ranges[period.slice(1)] : S.all.months[period];
    return { annual: false, causeNames: S.all.causeNames, dept: S.all.dept, lines: mo.lines, items: mo.items, minLoad: mo.minLoad,
             periodLabel: mo.periodLabel || period, source: mo.source };
  }

  /* ---------- 기간 단추 (월 · 연간 누적) ---------- */
  function renderPeriod() {
    var el = $("#dtPeriod"); if (!el) return;
    var have = S.all.months;
    el.innerHTML = yearsOf().map(function (y) {
      var n = monthKeys().filter(function (k) { return k.slice(0, 4) === y; }).length;
      var btns = [];
      for (var mth = 1; mth <= 12; mth++) {
        var k = y + "-" + (mth < 10 ? "0" : "") + mth, ok = !!have[k];
        btns.push('<button type="button" class="dt-chip dt-mchip' + (S.period === k ? " is-active" : "") + '"' +
          (ok ? ' data-dt-period="' + k + '"' : ' disabled title="아직 올리지 않은 달"') + ">" + mth + "월</button>");
      }
      if (n) btns.push('<button type="button" class="dt-chip dt-ychip' + (S.period === "Y" + y ? " is-active" : "") + '" data-dt-period="Y' + y + '">' +
        y + "년 누적 <small>(" + n + "개월)</small></button>");
      rangeKeys().filter(function (k) { return k.slice(0, 4) === y; }).forEach(function (k) {
        btns.push('<button type="button" class="dt-chip dt-ychip dt-rchip' + (S.period === "R" + k ? " is-active" : "") + '" data-dt-period="R' + esc(k) + '"' +
          ' title="여러 달 합계 파일 (월별·연간 누적과 따로 봅니다)">' + esc(rangeChip(k)) + "</button>");
      });
      return '<div class="dt-period-row"><span class="dt-year">' + y + "년</span>" + btns.join("") + "</div>";
    }).join("");
  }

  /* ---------- 월별 추이 (연간 누적일 때) ---------- */
  function renderTrend() {
    var panel = $("#dtTrendPanel"); if (!panel) return;
    panel.hidden = !S.data.annual;
    if (!S.data.annual || !chartOk()) { destroy("trend"); return; }
    destroy("trend");
    var y = S.data.year, labels = [], data = MERGED.map(function () { return []; });
    for (var mth = 1; mth <= 12; mth++) {
      var k = y + "-" + (mth < 10 ? "0" : "") + mth, mo = S.all.months[k];
      labels.push(mth + "월");
      MERGED.forEach(function (m, i) {
        data[i].push(mo ? +mergedHours(((mo.lines || {})[S.line] || {}).causes, m).toFixed(1) : null);
      });
    }
    $("#dtTrendSub").textContent = S.line + " · 월별 정지시간 (단위: 시간) · 빈 칸 = 아직 올리지 않은 달 · 위 라인 단추로 바꿈";
    S.charts.trend = new Chart($("#chartDtTrend"), {
      type: "bar",
      data: { labels: labels, datasets: MERGED.map(function (m, i) {
        return { label: m.name, backgroundColor: m.color, borderColor: "#fff", borderWidth: 1, data: data[i] }; }) },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: "top", labels: { boxWidth: 10, font: { size: 11 } } },
          tooltip: { callbacks: { label: function (c) { return " " + c.dataset.label + ": " + (c.parsed.y || 0).toFixed(1) + " 시간"; } } } },
        scales: { x: { stacked: true, grid: { display: false } },
                  y: { stacked: true, beginAtZero: true, grid: { color: "#e9edf3" }, title: { display: true, text: "정지시간 (시간)", color: "#8b98ab" } } },
      },
    });
  }

  function $(sel) { return document.querySelector(sel); }
  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function f1(v) { return v == null || isNaN(v) ? "—" : Number(v).toFixed(1); }
  function sum(arr) { return arr.reduce(function (a, b) { return a + (b || 0); }, 0); }
  function mergedHours(causes, m) { return sum(m.keys.map(function (k) { return (causes || {})[k] || 0; })); }

  function band(oee) {
    if (oee <= 30) return { key: "b30", label: "30% 이하" };
    if (oee <= 40) return { key: "b40", label: "30~40%" };
    if (oee <= 50) return { key: "b50", label: "40~50%" };
    return { key: "bok", label: "50% 초과" };
  }
  function weak(it) {
    var m = Math.min(it.a, it.p, it.q);
    if (m === it.a) return "정지(시간가동률)";
    if (m === it.p) return "속도(성능가동률)";
    return "품질(양품률)";
  }
  function note(it) {
    if (it.oee < 0 || it.q < 0 || it.p > 110) return "데이터 확인";
    if (!it.good) return "생산실적 없음";
    if (S.data && S.data.annual) return it.months + "개월 생산";
    return "";
  }
  function dept(it) {
    var d = (S.data && S.data.dept) || {};
    var w = weak(it);
    return d[w === "정지(시간가동률)" ? it.cause : w] || "";
  }

  function chartOk() { return !!window.Chart; }
  function destroy(id) { if (S.charts[id]) { try { S.charts[id].destroy(); } catch (e) { /* */ } S.charts[id] = null; } }

  /* ---------- KPI ---------- */
  function renderKpis() {
    var d = S.data, main = LINES.map(function (l) { return d.lines[l] || {}; });
    var loss = sum(main.map(function (x) { return x.loss; }));
    var items = d.items.filter(function (it) { return LINES.indexOf(it.l) >= 0; });
    var n50 = items.filter(function (it) { return it.oee <= 50; }).length;
    var n30 = items.filter(function (it) { return it.oee <= 30; }).length;
    var tr = d.lines.TRANSFER || {};
    var top = MERGED.map(function (m) { return { n: m.name, h: mergedHours(tr.causes, m) }; }).sort(function (a, b) { return b.h - a.h; })[0];
    function card(label, value, sub, tone) {
      return '<div class="an-kpi' + (tone ? " tone-" + tone : "") + '"><span class="an-kpi-label">' + esc(label) +
        '</span><strong class="an-kpi-value">' + value + '</strong><span class="an-kpi-sub">' + sub + "</span></div>";
    }
    $("#dtKpis").innerHTML =
      card("주력 5개 라인 정지시간", f1(loss) + " <small>시간</small>", "TRANSFER·PROGRESSIVE·자동화·PRO·SHAFT 합계") +
      card("TRANSFER 1위 원인", esc(top ? top.n : "—"), top && tr.loss ? f1(top.h) + "시간 · " + f1(top.h / tr.loss * 100) + "%" : "—", "defect") +
      card("효율 50% 이하 품종", n50 + " <small>개</small>", "주력 라인 분석 대상 " + items.length + "개 중", "warn") +
      card("효율 30% 이하 품종", n30 + " <small>개</small>", "우선 개선 대상", "defect");
  }

  /* ---------- 4대 지표 (시간가동률 · 성능가동률 · 양품률 · 설비종합효율) ----------
     MES와 같은 계산: 가동률 = 가동시간/부하시간, 성능 = Σ(성능×가동시간)/Σ가동시간,
     양품률 = (가동생산량−불량)/가동생산량, 종합효율 = 가동률×성능×양품률.
     예전 파일(설비 '계' 값 없음)은 분석 대상 품번으로 근사 계산. */
  function indicators(ls) {
    var d = S.data, load = 0, run = 0, prh = 0, qty = 0, bad = 0, exact = true;
    ls.forEach(function (l) {
      var x = d.lines[l]; if (!x) return;
      load += x.load || 0; run += x.run || 0;
      if (x.prh == null) exact = false; else { prh += x.prh; qty += x.qty || 0; bad += x.bad || 0; }
    });
    if (!exact) {
      prh = 0; qty = 0; bad = 0; var r2 = 0;
      d.items.forEach(function (it) {
        if (ls.indexOf(it.l) < 0) return;
        var r = (it.a || 0) / 100 * (it.load || 0); r2 += r; prh += (it.p || 0) / 100 * r; qty += it.good || 0; bad += it.bad || 0;
      });
      prh = r2 ? prh / r2 * run : 0;
    }
    var a = load ? run / load : null, p = run ? prh / run : null, q = qty ? (qty - bad) / qty : null;
    return { load: load, a: a, p: p, q: q, oee: a != null && p != null && q != null ? a * p * q : null, exact: exact };
  }
  function pct(v) { return v == null || isNaN(v) ? "—" : (v * 100).toFixed(1) + "%"; }
  function renderIndicators() {
    var tb = $("#dtIndTable"); if (!tb) return;
    var d = S.data, approx = false;
    var rows = LINES.map(function (l) { return { n: l, ls: [l] }; })
      .concat([{ n: "주력 5개 라인", ls: LINES, sum: true }, { n: "기타", ls: ["기타"], muted: true },
               { n: "전체", ls: LINES.concat(["기타"]), sum: true }]);
    $("#dtIndTable thead").innerHTML = '<tr><th>라인</th><th class="t-num">설비수</th><th class="t-num">부하시간</th><th class="t-num">시간가동률</th>' +
      '<th class="t-num">성능가동률</th><th class="t-num">양품률</th><th class="t-num">설비종합효율</th></tr>';
    $("#dtIndTable tbody").innerHTML = rows.map(function (r) {
      if (r.ls.length === 1 && !d.lines[r.n]) return "";
      var k = indicators(r.ls), cnt = sum(r.ls.map(function (l) { return (d.lines[l] || {}).count; }));
      if (!k.exact) approx = true;
      return "<tr" + (r.muted ? ' class="t-muted-row"' : "") + ">" + '<td class="t-name">' + (r.sum ? "<b>" + esc(r.n) + "</b>" : esc(r.n)) + "</td>" +
        '<td class="t-num">' + cnt + '</td><td class="t-num">' + f1(k.load) + '</td><td class="t-num">' + pct(k.a) + '</td><td class="t-num">' + pct(k.p) +
        '</td><td class="t-num">' + pct(k.q) + '</td><td class="t-num"><b>' + pct(k.oee) + "</b></td></tr>";
    }).join("");
    $("#dtIndSub").textContent = (d.periodLabel || "") + " · 종합효율 = 시간가동률 × 성능가동률 × 양품률 (MES 계산 방식)" +
      (approx ? " · ※ 성능·양품률은 품번 실적으로 근사 계산 (데이터 파일을 새 도구로 다시 만들면 정확한 값)" : "");
  }

  /* ---------- 칩(라인 선택) ---------- */
  function chips(el, list, current, attr) {
    el.innerHTML = list.map(function (l) {
      return '<button type="button" class="dt-chip' + (l === current ? " is-active" : "") + '" ' + attr + '="' + esc(l) + '">' + esc(l) + "</button>";
    }).join("");
  }

  /* ---------- 원인 차트 (선택 라인, 큰 순) ---------- */
  function renderCause() {
    chips($("#dtLineChips"), LINES, S.line, "data-dt-line");
    if (!chartOk()) return;
    destroy("cause");
    var ln = S.data.lines[S.line] || { causes: {}, loss: 0 };
    var rows = MERGED.map(function (m) { return { n: m.name, h: mergedHours(ln.causes, m) }; }).sort(function (a, b) { return b.h - a.h; });
    var total = sum(rows.map(function (r) { return r.h; })) || 1;
    S.charts.cause = new Chart($("#chartDtCause"), {
      type: "bar",
      data: {
        labels: rows.map(function (r) { return r.n + "  " + (r.h / total * 100).toFixed(1) + "%"; }),
        datasets: [{ data: rows.map(function (r) { return +r.h.toFixed(1); }),
          backgroundColor: rows.map(function (r, i) { return i === 0 && r.h > 0 ? "#c00000" : "#9dc3e6"; }),
          borderRadius: 4, maxBarThickness: 30 }],
      },
      options: {
        indexAxis: "y", responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false },
          tooltip: { callbacks: { label: function (c) { return " " + c.parsed.x.toFixed(1) + " 시간"; } } } },
        scales: {
          x: { beginAtZero: true, grace: "15%", grid: { color: "#e9edf3" }, title: { display: true, text: S.line + " · 정지시간 (시간)", color: "#8b98ab" } },
          y: { grid: { display: false }, ticks: { font: { size: 11.5, weight: "600" }, color: "#334155" } },
        },
      },
      plugins: [{ id: "valueLabels", afterDatasetsDraw: function (chart) {
        var ctx = chart.ctx, meta = chart.getDatasetMeta(0);
        ctx.save(); ctx.font = "700 11px sans-serif"; ctx.fillStyle = "#0f1b2d"; ctx.textBaseline = "middle";
        meta.data.forEach(function (bar, i) { ctx.fillText(chart.data.datasets[0].data[i].toFixed(1) + "h", bar.x + 6, bar.y); });
        ctx.restore();
      } }],
    });
  }

  /* ---------- 라인 비교 누적 차트 ---------- */
  function renderStack() {
    if (!chartOk()) return;
    destroy("stack");
    var d = S.data;
    S.charts.stack = new Chart($("#chartDtStack"), {
      type: "bar",
      data: {
        labels: LINES,
        datasets: MERGED.map(function (m) {
          return { label: m.name, backgroundColor: m.color, borderColor: "#fff", borderWidth: 1,
            data: LINES.map(function (l) { return +mergedHours((d.lines[l] || {}).causes, m).toFixed(1); }) };
        }),
      },
      options: {
        indexAxis: "y", responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: "top", labels: { boxWidth: 10, font: { size: 11 } } } },
        scales: { x: { stacked: true, beginAtZero: true, grid: { color: "#e9edf3" } }, y: { stacked: true, grid: { display: false } } },
      },
    });
  }

  /* ---------- 라인별 표 ---------- */
  function renderLineTable() {
    var d = S.data, names = d.causeNames;
    var th = "<tr><th>라인</th><th class=\"t-num\">설비수</th><th class=\"t-num\">부하시간</th><th class=\"t-num\">가동시간</th><th class=\"t-num\">시간가동률</th>" +
      names.map(function (n) { return '<th class="t-num">' + esc(n) + "</th>"; }).join("") + '<th class="t-num">정지 합계</th></tr>';
    var rows = LINES.concat(["기타"]).map(function (l) {
      var x = d.lines[l]; if (!x) return "";
      var top = names.reduce(function (best, n) { return (x.causes[n] || 0) > (x.causes[best] || 0) ? n : best; }, names[0]);
      return "<tr" + (l === "기타" ? ' class="t-muted-row"' : "") + '><td class="t-name">' + esc(l) + "</td>" +
        '<td class="t-num">' + x.count + '</td><td class="t-num">' + f1(x.load) + '</td><td class="t-num">' + f1(x.run) + "</td>" +
        '<td class="t-num">' + (x.load ? f1(x.run / x.load * 100) + "%" : "—") + "</td>" +
        names.map(function (n) {
          var h = x.causes[n] || 0, hot = x.loss && h / x.loss >= 0.15;
          return '<td class="t-num' + (hot ? " dt-hot" : "") + '">' + f1(h) + (n === top && h > 0 ? " ●" : "") + "</td>";
        }).join("") + '<td class="t-num"><b>' + f1(x.loss) + "</b></td></tr>";
    }).join("");
    $("#dtLineTable thead").innerHTML = th;
    $("#dtLineTable tbody").innerHTML = rows;
    $("#dtTableSub").textContent = (d.periodLabel || "") + " · 빨간 칸 = 그 라인 정지시간의 15% 이상 · ● = 1위 원인";
  }

  /* ---------- 효율 구간 ---------- */
  function renderBands() {
    var d = S.data;
    $("#dtMinLoad").textContent = d.minLoad;
    $("#dtBandTable thead").innerHTML = '<tr><th>라인</th><th class="t-num">분석 품종수</th><th class="t-num">30% 이하</th><th class="t-num">40% 이하(누적)</th><th class="t-num">50% 이하(누적)</th><th class="t-num">50% 이하 품종 부하시간</th><th class="t-num">비중</th></tr>';
    $("#dtBandTable tbody").innerHTML = LINES.concat(["기타"]).map(function (l) {
      var its = d.items.filter(function (it) { return it.l === l; });
      var c = function (t) { return its.filter(function (it) { return it.oee <= t; }).length; };
      var l50 = sum(its.filter(function (it) { return it.oee <= 50; }).map(function (it) { return it.load; }));
      var lt = sum(its.map(function (it) { return it.load; }));
      return "<tr" + (l === "기타" ? ' class="t-muted-row"' : "") + '><td class="t-name">' + esc(l) + '</td><td class="t-num">' + its.length +
        '</td><td class="t-num' + (c(30) ? " dt-hot" : "") + '">' + c(30) + '</td><td class="t-num">' + c(40) + '</td><td class="t-num">' + c(50) +
        '</td><td class="t-num">' + f1(l50) + '</td><td class="t-num">' + (lt ? f1(l50 / lt * 100) + "%" : "—") + "</td></tr>";
    }).join("");
  }

  /* ---------- WORST 10 ---------- */
  function renderWorst() {
    var list = ["전체"].concat(LINES);
    chips($("#dtWorstChips"), list, S.worst, "data-dt-worst");
    var d = S.data;
    var its = d.items.filter(function (it) { return S.worst === "전체" ? LINES.indexOf(it.l) >= 0 : it.l === S.worst; })
      .slice().sort(function (a, b) { return a.oee - b.oee; }).slice(0, 10);
    $("#dtWorstTable thead").innerHTML = "<tr><th class=\"t-num\">순위</th><th>라인</th><th>설비</th><th>품명</th><th class=\"t-num\">효율</th>" +
      "<th class=\"t-num\">시간가동</th><th class=\"t-num\">성능</th><th class=\"t-num\">양품률</th><th class=\"t-num\">부하h</th><th class=\"t-num\">정지h</th>" +
      "<th>가장 큰 정지원인</th><th>약점 요소</th><th>관련부서(참고)</th><th>비고</th></tr>";
    $("#dtWorstTable tbody").innerHTML = its.length ? its.map(function (it, i) {
      var b = band(it.oee), nt = note(it);
      return '<tr><td class="t-num">' + (i + 1) + "</td><td>" + esc(it.l) + '</td><td class="t-name">' + esc(it.eq) +
        '</td><td class="dt-pname">' + esc(it.nm) + '</td><td class="t-num"><span class="dt-band ' + b.key + '">' + f1(it.oee) + "%</span></td>" +
        '<td class="t-num">' + f1(it.a) + '</td><td class="t-num">' + f1(it.p) + '</td><td class="t-num">' + f1(it.q) +
        '</td><td class="t-num">' + f1(it.load) + '</td><td class="t-num">' + f1(it.loss) + "</td><td>" + esc(it.cause || "-") +
        "</td><td>" + esc(weak(it)) + "</td><td>" + esc(dept(it)) + "</td><td>" + (nt ? '<span class="dt-note">' + esc(nt) + "</span>" : "") + "</td></tr>";
    }).join("") : '<tr><td colspan="14" class="t-muted">분석 대상 품번이 없습니다.</td></tr>';
  }

  function renderAll() {
    if (!S.all) return;
    if (!validPeriod(S.period)) S.period = defaultPeriod();
    S.data = viewFor(S.period);
    $("#dtSub").textContent = (S.data.periodLabel || "") + " · 라인별로 설비가 멈춘 시간(정지LOSS)의 원인과 효율이 낮은 품번을 봅니다." +
      (S.data.annual ? " 누적 효율은 품번별 부하시간 가중평균입니다." : "");
    if ($("#dtSource")) $("#dtSource").textContent = (S.data.source || "") + " · " + (S.data.periodLabel || "");
    renderPeriod(); renderKpis(); renderIndicators(); renderCause(); renderTrend(); renderStack(); renderLineTable(); renderBands(); renderWorst();
  }

  /* 생산 화면(전체·생산실적)에서만 보이기 */
  function render(filter) {
    var sec = $("#downtime");
    if (!sec) return;
    var show = !!S.all && (filter === "all" || filter === "result" || !filter);
    sec.hidden = !show;
    if (show) renderAll();
  }

  function setData(data) {
    S.all = normalize(data);
    S.data = null;
    S.period = S.all ? defaultPeriod() : null;   /* 처음엔 가장 최근 달 (달이 없으면 기간 합계) */
  }

  document.addEventListener("click", function (e) {
    var b = e.target.closest ? e.target.closest("[data-dt-line],[data-dt-worst],[data-dt-period]") : null;
    if (!b || !S.all) return;
    if (b.hasAttribute("data-dt-period")) { S.period = b.getAttribute("data-dt-period"); renderAll(); }
    else if (b.hasAttribute("data-dt-line")) { S.line = b.getAttribute("data-dt-line"); renderCause(); renderTrend(); }
    else { S.worst = b.getAttribute("data-dt-worst"); renderWorst(); }
  });

  window.JeonwooDowntime = { setData: setData, render: render };
})();
