/* ============================================================
   전우정밀 포털 — 실시간 설비 가동 현황 (live.js)
   ------------------------------------------------------------
   · 사내 PC의 MES 중계기가 30초마다 현황을 "암호화"해서 중계 서버에 올립니다.
   · 중계 서버에는 암호문만 있고, 열쇠는 data.enc.json 안에 잠겨 있어서
     포털 비밀번호로 로그인한 사람의 브라우저에서만 풀립니다.
   · 암호가 안 걸린 자료(누가 몰래 넣은 자료 등)는 보여 주지 않습니다.
   ============================================================ */
(function () {
  "use strict";

  var RELAY_URL = "https://floral-wood-cc25.kim6665.workers.dev";
  var POLL_MS = 30000;
  var STALE_MIN = 3;                        /* 이보다 오래된 자료면 '중계기 꺼짐?' 안내 */
  var CATS = ["대형", "소형", "자동화", "세척", "용접"];
  var subtle = window.crypto && window.crypto.subtle;

  var S = { key: null, list: null, serverTime: "", sentAt: null, cat: "ALL", st: "ALL", timer: null, shown: false, busy: false, err: "" };

  function $(s) { return document.querySelector(s); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function b64ToBytes(b64) { var bin = atob(b64), out = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; }

  function setKey(k) {
    S.key = null; S.list = null; S.err = "";
    if (!k || !subtle) { render(S.filter); return; }
    subtle.importKey("raw", b64ToBytes(k), "AES-GCM", false, ["decrypt"]).then(function (key) {
      S.key = key;
      render(S.filter);
    }, function () { S.key = null; render(S.filter); });
  }

  /* 중계 서버 응답에서 암호문 꺼내기 (최상위 enc 또는 '__enc__' 칸) */
  function pickSealed(json) {
    if (json && json.enc && json.enc.iv && json.enc.ct) return json.enc;
    var items = (json && json.items) || [];
    for (var i = 0; i < items.length; i++) {
      if (items[i] && items[i].machine === "__enc__" && items[i].part && items[i].statusText) return { iv: items[i].statusText, ct: items[i].part };
    }
    return null;
  }

  function refresh() {
    if (!S.key || S.busy) return;
    S.busy = true;
    fetch(RELAY_URL + "?t=" + Date.now(), { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error("중계 서버 응답 오류 (" + r.status + ")");
      return r.json();
    }).then(function (json) {
      var sealed = pickSealed(json);
      if (!sealed) throw new Error("NOT_SEALED");
      return subtle.decrypt({ name: "AES-GCM", iv: b64ToBytes(sealed.iv) }, S.key, b64ToBytes(sealed.ct)).then(function (plain) {
        return JSON.parse(new TextDecoder().decode(plain));
      }, function () { throw new Error("BAD_KEY"); });
    }).then(function (d) {
      S.list = Array.isArray(d.items) ? d.items : [];
      S.serverTime = d.serverTime || "";
      S.sentAt = d.sentAt ? new Date(d.sentAt) : null;
      S.err = "";
    }).catch(function (e) {
      var m = e && e.message;
      S.err = m === "NOT_SEALED" ? "중계 서버에 암호화된 자료가 아직 없습니다. 사내 PC에서 '보안판' 중계기를 실행해 주세요."
            : m === "BAD_KEY" ? "실시간 자료의 열쇠가 맞지 않습니다. 중계기 폴더의 열쇠 파일(mes_relay_key.txt)이 지금 사이트 자료와 같은지 확인해 주세요."
            : "실시간 자료를 불러오지 못했습니다. 잠시 후 다시 시도합니다.";
    }).then(function () { S.busy = false; paint(); });
  }

  function ago(d) {
    if (!d || isNaN(d)) return "";
    var min = Math.round((Date.now() - d.getTime()) / 60000);
    return min <= 0 ? "방금" : min < 60 ? min + "분 전" : Math.floor(min / 60) + "시간 " + (min % 60) + "분 전";
  }

  function stLabel(t) { return t === "running" ? "가동" : t === "wait" ? "대기" : "정지"; }

  function paint() {
    var sec = $("#live");
    if (!sec || sec.hidden) return;
    var info = $("#liveInfo"), kpis = $("#liveKpis"), grid = $("#liveGrid");
    if (S.err && !S.list) {
      info.innerHTML = '<span class="lv-warn">' + esc(S.err) + "</span>";
      kpis.innerHTML = ""; grid.innerHTML = "";
      return;
    }
    if (!S.list) { info.textContent = "불러오는 중…"; return; }

    var stale = S.sentAt && (Date.now() - S.sentAt.getTime()) > STALE_MIN * 60000;
    info.innerHTML = "MES 기준 " + esc(S.serverTime) + (S.sentAt ? " · " + ago(S.sentAt) + " 갱신" : "") + " · 30초마다 자동 새로고침" +
      (stale ? ' <span class="lv-warn">· ' + STALE_MIN + "분 넘게 갱신이 없습니다. 사내 PC 중계기가 꺼졌는지 확인해 주세요.</span>" : "") +
      (S.err ? ' <span class="lv-warn">· ' + esc(S.err) + "</span>" : "");

    var all = S.list, n = all.length;
    var run = all.filter(function (x) { return x.statusType === "running"; }).length;
    var wait = all.filter(function (x) { return x.statusType === "wait"; }).length;
    var stop = n - run - wait;
    function card(label, value, sub, tone) {
      return '<div class="an-kpi' + (tone ? " tone-" + tone : "") + '"><span class="an-kpi-label">' + esc(label) +
        '</span><strong class="an-kpi-value">' + value + '</strong><span class="an-kpi-sub">' + sub + "</span></div>";
    }
    kpis.innerHTML =
      card("전체 설비", n + " <small>대</small>", "중계 대상 설비") +
      card("가동", run + " <small>대</small>", n ? "가동 비율 " + Math.round(run / n * 100) + "%" : "—", "good") +
      card("대기", wait + " <small>대</small>", "준비·대기 상태", "warn") +
      card("정지", stop + " <small>대</small>", "멈춘 설비", "defect");

    var catBtns = ["ALL"].concat(CATS).map(function (c) {
      var cnt = c === "ALL" ? n : all.filter(function (x) { return x.category === c; }).length;
      if (c !== "ALL" && !cnt) return "";
      return '<button type="button" class="dt-chip' + (S.cat === c ? " is-active" : "") + '" data-lv-cat="' + esc(c) + '">' + (c === "ALL" ? "전체 라인" : esc(c)) + " " + cnt + "</button>";
    }).join("");
    var stBtns = [["ALL", "전체 상태"], ["running", "가동"], ["wait", "대기"], ["stop", "정지"]].map(function (p) {
      return '<button type="button" class="dt-chip' + (S.st === p[0] ? " is-active" : "") + '" data-lv-st="' + p[0] + '">' + p[1] + "</button>";
    }).join("");
    $("#liveChips").innerHTML = '<div class="dt-period-row">' + catBtns + '</div><div class="dt-period-row">' + stBtns + "</div>";

    var list = all.filter(function (x) {
      return (S.cat === "ALL" || x.category === S.cat) && (S.st === "ALL" || x.statusType === S.st);
    });
    grid.innerHTML = list.length ? list.map(function (x) {
      var t = x.statusType === "running" || x.statusType === "wait" ? x.statusType : "stop";
      return '<div class="lv-card lv-' + t + '">' +
        '<div class="lv-top"><span class="lv-cat">' + esc(x.category || "기타") + '</span><span class="lv-badge"><i></i>' + esc(x.statusText || stLabel(t)) + "</span></div>" +
        '<h4 class="lv-name">' + esc(x.machine) + "</h4>" +
        '<p class="lv-part" title="' + esc(x.part) + '">' + esc(x.part || "품목 없음") + "</p>" +
        '<div class="lv-foot"><span><small>당일 생산</small><b>' + (Number(x.qty) || 0).toLocaleString() + "</b> EA</span>" +
        (x.worker ? '<span class="lv-worker"><small>작업자</small>' + esc(x.worker) + "</span>" : "") + "</div></div>";
    }).join("") : '<p class="t-muted">선택한 조건에 해당하는 설비가 없습니다.</p>';
  }

  /* 로그인 후, 생산 화면(전체·생산계획·생산실적)에서만 보이기 */
  function render(filter) {
    S.filter = filter;
    var sec = $("#live");
    if (!sec) return;
    var show = !!S.key && (!filter || filter === "all" || filter === "plan" || filter === "result");
    sec.hidden = !show;
    S.shown = show;
    if (show) {
      paint();
      if (!S.list) refresh();
      if (!S.timer) S.timer = setInterval(function () { if (S.shown && !document.hidden) refresh(); }, POLL_MS);
    } else if (S.timer) { clearInterval(S.timer); S.timer = null; }
  }

  document.addEventListener("visibilitychange", function () { if (!document.hidden && S.shown) refresh(); });
  document.addEventListener("click", function (e) {
    var b = e.target.closest ? e.target.closest("[data-lv-cat],[data-lv-st],[data-lv-refresh]") : null;
    if (!b) return;
    if (b.hasAttribute("data-lv-cat")) S.cat = b.getAttribute("data-lv-cat");
    else if (b.hasAttribute("data-lv-st")) S.st = b.getAttribute("data-lv-st");
    else { refresh(); return; }
    paint();
  });

  window.JeonwooLive = { setKey: setKey, render: render };
})();
