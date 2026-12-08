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
  var S = { data: null, line: "TRANSFER", worst: "전체", charts: {} };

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
    $("#dtWorstTable thead").innerHTML = "<tr><th class=\"t-num\">순위</th><th>라인</th><th>설비</th><th>품번</th><th>품명</th><th class=\"t-num\">효율</th>" +
      "<th class=\"t-num\">시간가동</th><th class=\"t-num\">성능</th><th class=\"t-num\">양품률</th><th class=\"t-num\">부하h</th><th class=\"t-num\">정지h</th>" +
      "<th>가장 큰 정지원인</th><th>약점 요소</th><th>관련부서(참고)</th><th>비고</th></tr>";
    $("#dtWorstTable tbody").innerHTML = its.length ? its.map(function (it, i) {
      var b = band(it.oee), nt = note(it);
      return '<tr><td class="t-num">' + (i + 1) + "</td><td>" + esc(it.l) + '</td><td class="t-name">' + esc(it.eq) + "</td><td>" + esc(it.pn) +
        '</td><td class="dt-pname">' + esc(it.nm) + '</td><td class="t-num"><span class="dt-band ' + b.key + '">' + f1(it.oee) + "%</span></td>" +
        '<td class="t-num">' + f1(it.a) + '</td><td class="t-num">' + f1(it.p) + '</td><td class="t-num">' + f1(it.q) +
        '</td><td class="t-num">' + f1(it.load) + '</td><td class="t-num">' + f1(it.loss) + "</td><td>" + esc(it.cause || "-") +
        "</td><td>" + esc(weak(it)) + "</td><td>" + esc(dept(it)) + "</td><td>" + (nt ? '<span class="dt-note">' + esc(nt) + "</span>" : "") + "</td></tr>";
    }).join("") : '<tr><td colspan="15" class="t-muted">분석 대상 품번이 없습니다.</td></tr>';
  }

  function renderAll() {
    if (!S.data) return;
    $("#dtSub").textContent = (S.data.periodLabel || "") + " · 라인별로 설비가 멈춘 시간(정지LOSS)의 원인과 효율이 낮은 품번을 봅니다.";
    $("#dtSource").textContent = (S.data.source || "") + " · " + (S.data.periodLabel || "");
    renderKpis(); renderCause(); renderStack(); renderLineTable(); renderBands(); renderWorst();
  }

  /* 생산 화면(전체·생산실적)에서만 보이기 */
  function render(filter) {
    var sec = $("#downtime");
    if (!sec) return;
    var show = !!S.data && (filter === "all" || filter === "result" || !filter);
    sec.hidden = !show;
    if (show) renderAll();
  }

  function setData(data) {
    S.data = data && data.lines && data.items ? data : null;
  }

  document.addEventListener("click", function (e) {
    var b = e.target.closest ? e.target.closest("[data-dt-line],[data-dt-worst]") : null;
    if (!b || !S.data) return;
    if (b.hasAttribute("data-dt-line")) { S.line = b.getAttribute("data-dt-line"); renderCause(); }
    else { S.worst = b.getAttribute("data-dt-worst"); renderWorst(); }
  });

  window.JeonwooDowntime = { setData: setData, render: render };
})();
