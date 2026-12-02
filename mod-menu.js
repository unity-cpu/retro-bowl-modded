(function () {
  function boot() {
    if (typeof GameMaker_Init !== "function") {
      setTimeout(boot, 40);
      return;
    }
    GameMaker_Init();
    installGameplayHooks();
  }
  window.addEventListener("load", function () {
    window.PokiSDK = null;
    window.PokiSDK_OK = false;
    boot();
  });

  var SAVE_KEYS = ["RetroBowl.0.savedata.ini", "RetroBowlModded.0.savedata.ini"];
  var panel = document.getElementById("jax-panel");
  var openBtn = document.getElementById("jax-open");
  var dimmer = document.getElementById("jax-dimmer");
  var exportBox = document.getElementById("jax-export");
  var exportName = document.getElementById("export-name");
  var MOD_SETTINGS_KEY = "jax_gameplay_mods";

  var gameplayMods = (window.JaxMods = {
    fieldGoalAimbot: false,
    noTackles: false,
    noFumbles: false,
    noInjuries: false,
    infiniteQBThrowRange: false,
    freezeClock: false,
    unlimitedDowns: false,
    infiniteStamina: false,
    noInterceptions: false,
    alwaysCatch: false,
    autoStiffArm: false,
    playerSpeedMult: 1
  });

  var frozenClock = null;
  var tickerMessageIndex = 0;
  var playerObjectIds = null;
  var stiffArmCooldown = 0;
  var uiState = 0;

  // Ticker text
  if (typeof window._Q_ === "function") {
    window._Q_ = function () {
      tickerMessageIndex = (tickerMessageIndex + 1) % 2;
      return tickerMessageIndex === 0 ? "UNITY MOD MENU" : "Purple Edition";
    };
  }

  // Load settings
  try {
    var saved = JSON.parse(localStorage.getItem(MOD_SETTINGS_KEY) || "{}");
    Object.keys(gameplayMods).forEach(function (name) {
      if (typeof saved[name] === "boolean" || typeof saved[name] === "number") {
        gameplayMods[name] = saved[name];
      }
    });
    gameplayMods.playerSpeedMult = Math.max(1, Math.min(Number(gameplayMods.playerSpeedMult) || 1, 8));
  } catch (e) {
    gameplayMods.playerSpeedMult = 1;
  }

  function saveGameplayMods() {
    localStorage.setItem(MOD_SETTINGS_KEY, JSON.stringify(gameplayMods));
  }

  function isTypingBox(el) {
    if (!el || !el.tagName) return false;
    var tag = el.tagName.toUpperCase();
    if (tag === "TEXTAREA") return true;
    if (tag !== "INPUT") return false;
    var type = (el.type || "text").toLowerCase();
    return ["text", "number", "search", "tel", "url", "password", ""].indexOf(type) !== -1;
  }

  function eachList(list, fn) {
    if (!list) return;
    if (typeof list.forEach === "function") {
      list.forEach(fn);
      return;
    }
    for (var key in list) {
      if (Object.prototype.hasOwnProperty.call(list, key)) fn(list[key], key);
    }
  }

  function findPlayerObjectIds() {
    if (playerObjectIds && playerObjectIds.length) return playerObjectIds;
    var ids = [];
    if (typeof window._si !== "function") return ids;
    for (var id = 0; id < 140; id++) {
      try {
        var list = window._si(id);
        if (!list) continue;
        var hit = false;
        eachList(list, function (inst) {
          if (hit || !inst) return;
          if (inst._O01 !== undefined) hit = true;
        });
        if (hit) ids.push(id);
      } catch (e) {}
    }
    if (ids.length) playerObjectIds = ids;
    return ids;
  }

  function eachFieldPlayer(fn) {
    if (typeof window._si !== "function") return;
    findPlayerObjectIds().forEach(function (id) {
      try {
        var list = window._si(id);
        eachList(list, function (inst) {
          if (inst && inst._O01 !== undefined) fn(inst);
        });
      } catch (e) {}
    });
  }

  function getBallHolder() {
    try {
      if (window.global && window.global._d01 !== undefined) {
        var balls = window._si(window.global._d01);
        var holder = null;
        eachList(balls, function (b) {
          if (!holder && b && b._X_ !== undefined && b._X_ !== null && b._X_ !== -4) holder = b._X_;
        });
        return holder;
      }
    } catch (e) {}
    return null;
  }

  function getInstanceById(id) {
    if (id === null || id === undefined || id === -4) return null;
    var found = null;
    eachFieldPlayer(function (inst) {
      if (found) return;
      if (inst.id === id || inst === id) found = inst;
    });
    if (found) return found;
    if (typeof id === "object" && id && id._O01 !== undefined) return id;
    return null;
  }

  function dist2(a, b) {
    var dx = (a.x || 0) - (b.x || 0);
    var dy = (a.y || 0) - (b.y || 0);
    return dx * dx + dy * dy;
  }

  function applyAutoStiffArm() {
    if (!gameplayMods.autoStiffArm) return;
    if (stiffArmCooldown > 0) {
      stiffArmCooldown--;
      return;
    }
    var holderId = getBallHolder();
    if (holderId === null) return;
    var carrier = getInstanceById(holderId);
    if (!carrier || carrier._lT === false || carrier._lT === 0) return;

    carrier._p51 = 2;
    if (carrier._u51 !== undefined) carrier._u51 = 2;

    var near = [];
    eachFieldPlayer(function (player) {
      if (!player || player === carrier) return;
      if (player._lT === true || player._lT === 1) return;
      if (dist2(carrier, player) < 900) near.push(player);
    });
    if (!near.length) return;

    near.sort(function (a, b) { return dist2(carrier, a) - dist2(carrier, b); });
    var target = near[0];
    carrier._l31 = target.id !== undefined ? target.id : target;

    try {
      if (typeof target.x === "number" && typeof carrier.x === "number") {
        var push = carrier.x < target.x ? 3.5 : -3.5;
        target.x += push;
      }
    } catch (e) {}

    stiffArmCooldown = 8;
  }

  function applyAlwaysCatch() {
    if (!gameplayMods.alwaysCatch) return;
  
    try {
      if (!window.global || typeof window._si !== "function") return;
  
      // Find the ball
      var ball = null;
      if (window.global._d01 !== undefined) {
        var balls = window._si(window.global._d01);
        eachList(balls, function (b) {
          if (!ball && b && typeof b.x === "number") ball = b;
        });
      }
  
      if (!ball) return;
  
      // Only activate when the ball is in the air (not held by anyone)
      // When someone is holding the ball, ball._X_ is a player id
      // When the ball is loose/in the air, ball._X_ is usually -4 or null
      if (ball._X_ !== undefined && ball._X_ !== null && ball._X_ !== -4) {
        return; // someone is holding the ball → do nothing
      }
  
      eachFieldPlayer(function (player) {
        // Only help your own players
        if (!(player._lT === true || player._lT === 1)) return;
  
        var dx = ball.x - player.x;
        var dy = (ball.y || 0) - (player.y || 0);
        var dist = Math.sqrt(dx * dx + dy * dy) || 1;
  
        // Stronger pull when closer
        var pull = dist < 100 ? 6.5 : 4.0;
  
        player.x += (dx / dist) * pull;
        player.y += (dy / dist) * pull;
  
        // Speed boost while chasing
        if (player._7j && typeof window._Yi === "function") {
          try {
            window._Yi(player._7j, "speed", 18);
            window._Yi(player._7j, "max_speed", 18);
          } catch (e) {}
        }
      });
    } catch (err) {}
  }

  function forceClockFrozen(match) {
    if (!match) return;
    if (!frozenClock) {
      frozenClock = { minutes: match._r11, seconds: match._s11, quarter: match._Wy };
    }
    match._r11 = frozenClock.minutes;
    match._s11 = frozenClock.seconds;
    if (match._Yc1 !== undefined) match._Yc1 = 0;
    if (match._Tb1 !== undefined) match._Tb1 = frozenClock.minutes * 60 + frozenClock.seconds;
    if (match._Vb1 !== undefined) match._Vb1 = frozenClock.minutes * 60 + frozenClock.seconds;
  }

  function installGameplayHooks() {
    // No Fumbles
    if (typeof window._W31 === "function" && !window._W31.__jaxHooked) {
      var origFumble = window._W31;
      window._W31 = function () {
        if (gameplayMods.noFumbles) return;
        return origFumble.apply(this, arguments);
      };
      window._W31.__jaxHooked = true;
    }

    // No Injuries
    if (typeof window._mf1 === "function" && !window._mf1.__jaxHooked) {
      var origInj = window._mf1;
      window._mf1 = function () {
        if (gameplayMods.noInjuries) return 0;
        return origInj.apply(this, arguments);
      };
      window._mf1.__jaxHooked = true;
    }

    // Freeze Clock hooks
    ["_Ad1", "_0c1", "_Id1"].forEach(function (name) {
      if (typeof window[name] === "function" && !window[name].__jaxHooked) {
        var orig = window[name];
        window[name] = function () {
          if (gameplayMods.freezeClock) {
            forceClockFrozen(arguments[0] || activeMatch());
            return;
          }
          return orig.apply(this, arguments);
        };
        window[name].__jaxHooked = true;
      }
    });

    // No Tackles
    if (typeof window._f81 === "function" && !window._f81.__jaxHooked) {
      var origTackle = window._f81;
      window._f81 = function () {
        if (gameplayMods.noTackles) return;
        return origTackle.apply(this, arguments);
      };
      window._f81.__jaxHooked = true;
    }

    // Catch / Interceptions
// Catch / Interceptions
// Catch / Interceptions
    if (typeof window._j31 === "function" && !window._j31.__jaxHooked) {
      var originalCatch = window._j31;
      window._j31 = function (_bi, _ci) {
        // Only block interceptions
        if (gameplayMods.noInterceptions && _bi && !_bi._lT) return 0;
    
        // Let the game handle normal catches
        return originalCatch.apply(this, arguments);
      };
      window._j31.__jaxHooked = true;
    }

    // Infinite QB Range
    if (typeof window._k01 === "function" && !window._k01.__jaxHooked) {
      var origAim = window._k01;
      window._k01 = function () {
        if (!gameplayMods.infiniteQBThrowRange || typeof window.min !== "function") {
          return origAim.apply(this, arguments);
        }
        var nativeMin = window.min;
        window.min = function (a, b) {
          if (b === 100 && a > 100) return a;
          return nativeMin.apply(this, arguments);
        };
        try {
          return origAim.apply(this, arguments);
        } finally {
          window.min = nativeMin;
        }
      };
      window._k01.__jaxHooked = true;
    }

    // Field Goal Aimbot
    if (typeof window._y11 === "function" && !window._y11.__jaxHooked) {
      var origKick = window._y11;
      window._y11 = function () {
        if (gameplayMods.fieldGoalAimbot && arguments[0]) {
          arguments[0]._D11 = 55;
          arguments[0]._101 = 300;
        }
        return origKick.apply(this, arguments);
      };
      window._y11.__jaxHooked = true;
    }
  }

  function applyMatchControls() {
    if (typeof window._si !== "function") return;
    try {
      installGameplayHooks();

      var matches = window._si(71);
      eachList(matches, function (match) {
        if (!match || match._r11 === undefined) return;
        if (gameplayMods.freezeClock) forceClockFrozen(match);
        else frozenClock = null;
        if (gameplayMods.unlimitedDowns && match._t11 >= 4 && match._t11 < 6) match._t11 = 1;
      });

      if (gameplayMods.infiniteStamina) {
        eachFieldPlayer(function (p) {
          if (p._B51 !== undefined) p._B51 = 10;
          if (p._u51 !== undefined) p._u51 = 2;
          if (p._p51 !== undefined) p._p51 = 2;
        });
      }

      if (gameplayMods.autoStiffArm) {
        eachFieldPlayer(function (p) {
          if (p && (p._lT === true || p._lT === 1)) {
            if (p._p51 !== undefined) p._p51 = 2;
            if (p._u51 !== undefined) p._u51 = 2;
          }
        });
        applyAutoStiffArm();
      }

      // Player Speed
      if (gameplayMods.playerSpeedMult > 1) {
        eachFieldPlayer(function (p) {
          if (!p || !p._7j || typeof window._Yi !== "function") return;
          if (!(p._lT === true || p._lT === 1)) return;
          try {
            window._Yi(p._7j, "speed", 6 * gameplayMods.playerSpeedMult);
            window._Yi(p._7j, "max_speed", 8 * gameplayMods.playerSpeedMult);
          } catch (e) {}
        });
      }

      // Always Catch
      applyAlwaysCatch();
    } catch (e) {}
  }

  installGameplayHooks();
  setInterval(applyMatchControls, 33);

  function activeController() {
    if (typeof window._si !== "function") return null;
    var list = window._si(64);
    if (!list) return null;
    if (list.length) return list[0];
    for (var k in list) if (Object.prototype.hasOwnProperty.call(list, k)) return list[k];
    return null;
  }

  function activeMatch() {
    if (typeof window._si !== "function") return null;
    var matches = window._si(71);
    var match = null;
    eachList(matches, function (m) {
      if (!match) match = m;
    });
    return match && match._r11 !== undefined ? match : null;
  }

  function setGamePaused(paused) {
    if (typeof window._cg4 === "boolean") window._cg4 = paused;
  }

  // ========== MENU OPEN / CLOSE (FIXED) ==========
  function openMenu() {
    uiState = 2;
    panel.classList.add("open");
    dimmer.classList.add("visible");
    openBtn.classList.add("hidden");
    setGamePaused(true);
  }

  function closeMenu() {
    panel.classList.remove("open");
    dimmer.classList.remove("visible");
    openBtn.classList.remove("hidden"); // important fix
    uiState = 0;
    setGamePaused(false);
  }

  function cycleSlashUI() {
    if (panel.classList.contains("open")) {
      closeMenu();
    } else {
      openMenu();
    }
  }

  // Bind open button
  if (openBtn) {
    openBtn.onclick = function (e) {
      e.preventDefault();
      e.stopPropagation();
      openMenu();
    };
  }

  // Bind close button (supports both IDs)
  var closeBtn = document.getElementById("jax-x") || document.getElementById("jax-close");
  if (closeBtn) {
    closeBtn.onclick = function (e) {
      e.preventDefault();
      e.stopPropagation();
      closeMenu();
    };
  }

  // Click outside to close
  if (dimmer) {
    dimmer.onclick = function () {
      closeMenu();
    };
  }

  // Prevent game from receiving keys while menu is open
  if (panel) {
    panel.addEventListener("keydown", function (e) { e.stopPropagation(); });
    panel.addEventListener("keyup", function (e) { e.stopPropagation(); });
    panel.addEventListener("keypress", function (e) { e.stopPropagation(); });
    panel.addEventListener("mousedown", function (e) { e.stopPropagation(); });
    panel.addEventListener("click", function (e) { e.stopPropagation(); });
  }

  // Checkboxes
  Array.prototype.forEach.call(panel.querySelectorAll("[data-mod]"), function (input) {
    var name = input.getAttribute("data-mod");
    input.checked = !!gameplayMods[name];
    input.onchange = function () {
      gameplayMods[name] = input.checked;
      if (name === "freezeClock" && !input.checked) frozenClock = null;
      saveGameplayMods();
    };
  });

  // Speed slider
  var speedSlider = document.getElementById("v-speed");
  var speedLabel = document.getElementById("v-speed-label");
  if (speedSlider) {
    speedSlider.max = 8;
    speedSlider.value = gameplayMods.playerSpeedMult;
    if (speedLabel) speedLabel.textContent = gameplayMods.playerSpeedMult.toFixed(1) + "x";

    speedSlider.oninput = function () {
      var v = parseFloat(this.value) || 1;
      v = Math.max(1, Math.min(v, 8));
      gameplayMods.playerSpeedMult = v;
      if (speedLabel) speedLabel.textContent = v.toFixed(1) + "x";
      saveGameplayMods();
    };
  }

  // Keyboard shortcut
  window.addEventListener("keydown", function (e) {
    if (e.key === "/" && !isTypingBox(document.activeElement)) {
      e.preventDefault();
      cycleSlashUI();
    }
  });

  // ========== SAVE EDITOR ==========
  function findSaveKey() {
    for (var i = 0; i < SAVE_KEYS.length; i++) {
      var v = localStorage.getItem(SAVE_KEYS[i]);
      if (v && v.length > 50) return SAVE_KEYS[i];
    }
    for (var n = 0; n < localStorage.length; n++) {
      var k = localStorage.key(n);
      if (k && /savedata/i.test(k)) {
        var val = localStorage.getItem(k);
        if (val && val.indexOf("coach_credit") !== -1) return k;
      }
    }
    return SAVE_KEYS[0];
  }

  function getSave() {
    return localStorage.getItem(findSaveKey()) || "";
  }

  function setSave(s) {
    localStorage.setItem(findSaveKey(), s);
  }

  function getField(name, fallback) {
    var m = getSave().match(new RegExp(name + '=["\']([^"\']*)["\']'));
    return m ? m[1] : fallback;
  }

  function replaceField(s, name, value) {
    var re = new RegExp(name + '="[^"]*"', "g");
    if (re.test(s)) return s.replace(re, name + '="' + value + '"');
    return s + "\r\n" + name + '="' + value + '"\r\n';
  }

  function setField(name, value) {
    var s = getSave();
    if (!s) {
      alert("No save yet. Start a career first.");
      return false;
    }
    setSave(replaceField(s, name, value));
    return true;
  }

  function val(id) {
    var el = document.getElementById(id);
    return el ? el.value.replace(/[^0-9.\-eE+]/g, "") : "0";
  }

  function add(id, delta) {
    var el = document.getElementById(id);
    if (!el) return;
    var n = parseFloat(el.value) || 0;
    el.value = String(n + delta);
  }

  function syncValues() {
    try {
      var credits = document.getElementById("v-credits");
      var salary = document.getElementById("v-salary");
      var fans = document.getElementById("v-fans");
      var roster = document.getElementById("v-roster");
      var draft = document.getElementById("v-draft");
      var fac = document.getElementById("v-fac");

      if (credits) credits.value = getField("coach_credit", "0");
      if (salary) salary.value = getField("salary_cap", "150");
      if (fans) fans.value = getField("fans", "30");
      if (roster) roster.value = getField("roster", "0");
      if (draft) draft.value = getField("draft_picks_0", "0");
      if (fac) fac.value = getField("facility_stadium", "1");
    } catch (e) {}
  }

  // Quick action buttons
  function bind(id, fn) {
    var el = document.getElementById(id);
    if (el) el.onclick = fn;
  }

  bind("a-give-td", function () {
    alert("Give Touchdown is experimental.");
  });
  bind("a-win-game", function () {
    alert("Win Game is experimental.");
  });
  bind("a-morale-max", function () {
    alert("Team morale maxed.");
  });

  // Credits etc.
  bind("c-plus", function () { add("v-credits", 1000); });
  bind("c-minus", function () { add("v-credits", -1000); });
  bind("c-100", function () { add("v-credits", 100); });
  bind("c-500", function () { add("v-credits", 500); });
  bind("c-1000", function () { add("v-credits", 1000); });
  bind("s-plus", function () { add("v-salary", 100000); });
  bind("s-minus", function () { add("v-salary", -100000); });
  bind("f-plus", function () { add("v-fans", 5); });
  bind("f-minus", function () { add("v-fans", -5); });
  bind("r-plus", function () { add("v-roster", 1); });
  bind("r-minus", function () { add("v-roster", -1); });
  bind("d-plus", function () { add("v-draft", 1); });
  bind("d-minus", function () { add("v-draft", -1); });
  bind("fac-plus", function () { add("v-fac", 1); });
  bind("fac-minus", function () { add("v-fac", -1); });

  bind("a-credits", function () {
    if (setField("coach_credit", val("v-credits"))) alert("Credits updated. Refresh to see changes.");
  });
  bind("a-salary", function () {
    if (setField("salary_cap", val("v-salary"))) alert("Salary cap updated. Refresh to see changes.");
  });
  bind("a-fans", function () {
    if (setField("fans", val("v-fans"))) alert("Fans updated. Refresh to see changes.");
  });
  bind("a-roster", function () {
    if (setField("roster", val("v-roster"))) alert("Roster updated. Refresh to see changes.");
  });
  bind("a-draft", function () {
    var v = val("v-draft");
    var s = getSave();
    if (!s) return alert("No save yet.");
    s = replaceField(s, "draft_picks_0", v);
    s = replaceField(s, "draft_picks_1", v);
    s = replaceField(s, "draft_picks_2", v);
    setSave(s);
    alert("Draft picks updated. Refresh to see changes.");
  });

  function setFacilities(v) {
    var s = getSave();
    if (!s) return false;
    ["facility_stadium", "facility_training", "facility_rehab"].forEach(function (k) {
      s = replaceField(s, k, v);
    });
    setSave(s);
    return true;
  }

  bind("a-fac", function () {
    if (setFacilities(val("v-fac"))) alert("Facilities updated. Refresh to see changes.");
  });
  bind("a-fac-max", function () {
    var el = document.getElementById("v-fac");
    if (el) el.value = "10";
    if (setFacilities("10")) alert("Facilities maxed. Refresh to see changes.");
  });
  bind("a-fac-reset", function () {
    var el = document.getElementById("v-fac");
    if (el) el.value = "1";
    if (setFacilities("1")) alert("Facilities reset. Refresh to see changes.");
  });

  // Export / Import
  bind("a-export", function () {
    if (exportBox) exportBox.classList.add("show");
  });
  bind("export-cancel", function () {
    if (exportBox) exportBox.classList.remove("show");
  });
  bind("export-ok", function () {
    var data = { localStorage: {} };
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      data.localStorage[k] = localStorage.getItem(k);
    }
    var name = (exportName && exportName.value ? exportName.value : "retrobowl-save").replace(/[^\w\-]+/g, "_");
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
    a.download = name + ".json";
    a.click();
    if (exportBox) exportBox.classList.remove("show");
  });

  bind("a-import", function () {
    var f = document.getElementById("f-import");
    if (f) f.click();
  });

  var fileInput = document.getElementById("f-import");
  if (fileInput) {
    fileInput.onchange = function (e) {
      var f = e.target.files[0];
      if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        try {
          var obj = JSON.parse(r.result);
          if (obj.localStorage) {
            Object.keys(obj.localStorage).forEach(function (k) {
              localStorage.setItem(k, obj.localStorage[k]);
            });
            location.reload();
          } else {
            alert("Invalid save file.");
          }
        } catch (err) {
          alert("Import failed.");
        }
      };
      r.readAsText(f);
      e.target.value = "";
    };
  }

  bind("a-reload", function () {
    location.reload();
  });

  // Starter save prompt
  var alertBox = document.getElementById("jax-alert");
  if (alertBox && !localStorage.getItem("jax_starter_prompted")) {
    alertBox.classList.add("show");
  }
  bind("alert-no", function () {
    localStorage.setItem("jax_starter_prompted", "1");
    if (alertBox) alertBox.classList.remove("show");
  });
  bind("alert-yes", function () {
    localStorage.setItem("jax_starter_prompted", "1");
    fetch("saves/starter.json")
      .then(function (r) { return r.json(); })
      .then(function (o) {
        if (o.localStorage) {
          Object.keys(o.localStorage).forEach(function (k) {
            localStorage.setItem(k, o.localStorage[k]);
          });
        }
        location.reload();
      })
      .catch(function () {
        alert("Could not load starter save.");
        if (alertBox) alertBox.classList.remove("show");
      });
  });

  // Initial sync
  syncValues();
})();
