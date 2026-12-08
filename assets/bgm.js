/* 배경음악 — 포털 입장 후 파헬벨 「캐논」 재생
   음원: 작곡 요한 파헬벨 / 편곡 프랭크 허드슨 / 연주 미 공군 밴드 Strolling Strings / 녹음 미 공군
   Public domain, via Wikimedia Commons
   https://commons.wikimedia.org/wiki/File:Canon_(2004)_-_Strolling_Strings_-_United_States_Air_Force_Band.mp3

   - 비밀번호로 입장한 뒤에만 재생 (게이트 화면에서는 조용히)
   - 상단 "♪ 음악" 버튼으로 켜기/끄기, 끈 상태는 이 브라우저에 기억
   - 브라우저가 자동 재생을 막으면, 화면을 처음 누르는 순간 재생 */
(function () {
  "use strict";
  var SRC = "assets/bgm/canon.mp3";
  var VOLUME = 0.25;
  var OFF_KEY = "jeonwoo.portal.bgm.off";
  var CREDIT = "배경음악: 파헬벨 「캐논」 · 미 공군 밴드 Strolling Strings (퍼블릭 도메인, 위키미디어 공용)";

  var audio, btn, app, wantPlay = false;

  function isOff() { try { return localStorage.getItem(OFF_KEY) === "1"; } catch (e) { return false; } }
  function setOff(v) { try { v ? localStorage.setItem(OFF_KEY, "1") : localStorage.removeItem(OFF_KEY); } catch (e) {} }

  function paint() {
    if (!btn) return;
    var on = audio && !audio.paused;
    btn.textContent = on ? "♪ 음악 끄기" : "♪ 음악 켜기";
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    btn.title = CREDIT;
  }

  function play() {
    if (!audio) {
      audio = new Audio(SRC);
      audio.loop = true;
      audio.volume = VOLUME;
      audio.addEventListener("play", paint);
      audio.addEventListener("pause", paint);
    }
    var p = audio.play();
    if (p && p.catch) p.catch(function () { wantPlay = true; paint(); }); /* 자동 재생 막힘 → 첫 클릭 때 재생 */
    else paint();
  }

  function stop() { if (audio) audio.pause(); wantPlay = false; paint(); }

  function onAppShown() {
    if (!app || app.hidden) { stop(); return; }
    if (!isOff()) play();
  }

  /* 첫 클릭·터치 때 막혀 있던 재생 다시 시도 */
  document.addEventListener("pointerdown", function (e) {
    if (!wantPlay || isOff() || !app || app.hidden) return;
    if (btn && btn.contains(e.target)) return;
    wantPlay = false;
    play();
  }, true);

  document.addEventListener("DOMContentLoaded", function () {
    app = document.getElementById("app");
    var actions = document.querySelector(".util-actions");
    if (!app || !actions) return;

    btn = document.createElement("button");
    btn.type = "button";
    btn.className = "util-btn";
    btn.id = "bgmBtn";
    btn.addEventListener("click", function () {
      if (audio && !audio.paused) { setOff(true); stop(); }
      else { setOff(false); wantPlay = false; play(); }
    });
    var logout = actions.querySelector('[data-action="logout"]');
    actions.insertBefore(btn, logout || null);
    paint();

    /* 입장(앱 화면 표시) / 나가기를 감지 */
    new MutationObserver(onAppShown).observe(app, { attributes: true, attributeFilter: ["hidden"] });
    onAppShown();
  });
})();
