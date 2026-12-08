/* ============================================================
   전우정밀 포털 — 데이터 암호화 잠금 (secure.js)
   ------------------------------------------------------------
   · 실제 데이터는 assets/data.enc.json 에 "암호화된 상태"로만 올라갑니다.
   · 비밀번호는 어디에도 저장하지 않습니다. 입력한 비밀번호로 열쇠를 만들어
     암호를 풀어 보고, 풀리면 입장 / 안 풀리면 거부합니다.
   · 방식: PBKDF2-SHA256(반복 60만 회)로 비밀번호 → 열쇠, AES-GCM 256 으로 데이터 잠금
   · 팀/관리자 비밀번호는 각각 같은 데이터 열쇠를 따로 감싸 둡니다(slots).
   ============================================================ */
(function () {
  "use strict";

  var DATA_URL = "assets/data.enc.json";
  var SESSION_KEY = "jeonwoo.portal.secure.v1";
  var subtle = window.crypto && window.crypto.subtle;
  var cachedFile = null;

  function b64ToBytes(b64) {
    var bin = atob(b64), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function bytesToB64(bytes) {
    var bin = "";
    bytes = new Uint8Array(bytes);
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function loadFile() {
    if (cachedFile) return Promise.resolve(cachedFile);
    return fetch(DATA_URL + "?t=" + Date.now(), { cache: "no-store" }).then(function (res) {
      if (!res.ok) throw new Error("암호화된 데이터 파일(data.enc.json)을 찾지 못했습니다.");
      return res.json();
    }).then(function (json) { cachedFile = json; return json; });
  }

  function deriveKek(password, slot, iter) {
    var enc = new TextEncoder();
    return subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveKey"]).then(function (base) {
      return subtle.deriveKey(
        { name: "PBKDF2", salt: b64ToBytes(slot.salt), iterations: iter, hash: "SHA-256" },
        base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]
      );
    });
  }

  /* 한 slot(팀 또는 관리자)으로 데이터 열쇠(raw 32바이트)를 꺼내 봄 — 실패하면 null */
  function tryUnwrap(password, slot, iter) {
    if (!slot) return Promise.resolve(null);
    return deriveKek(password, slot, iter).then(function (kek) {
      return subtle.decrypt({ name: "AES-GCM", iv: b64ToBytes(slot.iv) }, kek, b64ToBytes(slot.wrapped));
    }).then(function (raw) { return new Uint8Array(raw); }, function () { return null; });
  }

  function decryptData(file, rawKey) {
    return subtle.importKey("raw", rawKey, "AES-GCM", false, ["decrypt"]).then(function (key) {
      return subtle.decrypt({ name: "AES-GCM", iv: b64ToBytes(file.data.iv) }, key, b64ToBytes(file.data.ct));
    }).then(function (plain) {
      return JSON.parse(new TextDecoder().decode(plain));
    });
  }

  function remember(role, rawKey) {
    try { sessionStorage.setItem(SESSION_KEY, JSON.stringify({ role: role, k: bytesToB64(rawKey) })); } catch (e) { /* ignore */ }
  }

  /**
   * 비밀번호로 잠금 해제.
   * @param {string} password
   * @param {string} [onlyRole] "admin" 이면 관리자 비밀번호만 확인
   * @returns Promise<{role, data}>  — 비밀번호가 틀리면 reject(Error("WRONG_PASSWORD"))
   */
  function unlock(password, onlyRole) {
    if (!subtle) return Promise.reject(new Error("이 브라우저는 보안 기능(Web Crypto)을 지원하지 않습니다. 최신 크롬·엣지로 접속해 주세요."));
    return loadFile().then(function (file) {
      var iter = file.iter || 600000;
      var order = onlyRole === "admin" ? ["admin"] : ["admin", "team"];
      return Promise.all(order.map(function (r) { return tryUnwrap(password, file.slots[r], iter); })).then(function (keys) {
        for (var i = 0; i < order.length; i++) {
          if (keys[i]) {
            var role = order[i], rawKey = keys[i];
            return decryptData(file, rawKey).then(function (data) {
              remember(role, rawKey);
              return { role: role, data: data };
            });
          }
        }
        throw new Error("WRONG_PASSWORD");
      });
    });
  }

  /* 새로고침 시 같은 탭에서는 다시 입력하지 않도록 (탭을 닫으면 사라짐) */
  function restore() {
    var saved = null;
    try { saved = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null"); } catch (e) { saved = null; }
    if (!saved || !saved.k || !subtle) return Promise.resolve(null);
    return loadFile().then(function (file) {
      return decryptData(file, b64ToBytes(saved.k)).then(function (data) {
        return { role: saved.role === "admin" ? "admin" : "team", data: data };
      });
    }).catch(function () { clear(); return null; });
  }

  function clear() {
    try { sessionStorage.removeItem(SESSION_KEY); } catch (e) { /* ignore */ }
  }

  window.JeonwooSecure = { unlock: unlock, restore: restore, clear: clear };
})();
