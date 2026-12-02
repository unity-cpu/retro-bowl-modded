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
    superDive: false,
    playerSpeedMult: 1
  });

  var frozenClock = null;
  var tickerMessageIndex = 0;
  var stiffArmCooldown = 0;

  // Ticker text
  if (typeof window._Q_ === "function") {
    window._Q_ = function () {
      tickerMessageIndex = (tickerMessageIndex + 1) % 2;
      return tickerMessageIndex === 0 ? "UNITY MOD MENU MAKE SURE TO LIKE THE GITHUB <3" : "THANKS FOR THE SUPPORT <3";
    };
  }

  // Load saved settings
  try {
    var saved = JSON.parse(localStorage.getItem(MOD_SETTINGS_KEY) || "{}");
    Object.keys(gameplayMods).forEach(function (key) {
      if (typeof saved[key] === "boolean" || typeof saved[key] === "number") {
        gameplayMods[key] = saved[key];
      }
    });
    gameplayMods.playerSpeedMult = Math.max(1, Math.min(Number(gameplayMods.playerSpeedMult) || 1, 8));
  } catch (e) {
    gameplayMods.playerSpeedMult = 1;
  }

  function saveGameplayMods() {
    try {
      localStorage.setItem(MOD_SETTINGS_KEY, JSON.stringify(gameplayMods));
    } catch (e) {}
  }

  // ========== UI ==========
  function openPanel() {
    panel.classList.add("open");
    dimmer.classList.add("visible");
    openBtn.classList.add("hidden");
  }
  function closePanel() {
    panel.classList.remove("open");
    dimmer.classList.remove("visible");
    openBtn.classList.remove("hidden");
  }

  openBtn.onclick = openPanel;
  document.getElementById("jax-close").onclick = closePanel;
  dimmer.onclick = closePanel;

  // Checkboxes
  document.querySelectorAll("[data-mod]").forEach(function (el) {
    var mod = el.getAttribute("data-mod");
    el.checked = !!gameplayMods[mod];
    el.onchange = function () {
      gameplayMods[mod] = el.checked;
      saveGameplayMods();
    };
  });

  // Speed slider
  var speedSlider = document.getElementById("v-speed");
  var speedLabel = document.getElementById("v-speed-label");
  if (speedSlider) {
    speedSlider.max = 8;
    speedSlider.value = gameplayMods.playerSpeedMult;
    speedLabel.textContent = gameplayMods.playerSpeedMult.toFixed(1) + "x";

    speedSlider.oninput = function () {
      var v = parseFloat(this.value) || 1;
      v = Math.max(1, Math.min(v, 8));
      gameplayMods.playerSpeedMult = v;
      speedLabel.textContent = v.toFixed(1) + "x";
      saveGameplayMods();
    };
  }

  // Keybind
  window.addEventListener("keydown", function (e) {
    if (e.key === "/" && !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) {
      e.preventDefault();
      panel.classList.contains("open") ? closePanel() : openPanel();
    }
  });

  // ========== HELPERS ==========
  function eachList(list, fn) {
    if (!list) return;
    if (list._l !== undefined) {
      for (var i = 0; i < list._l; i++) {
        var item = list._a ? list._a[i] : list[i];
        if (item) fn(item);
      }
    } else if (Array.isArray(list)) {
      list.forEach(fn);
    }
  }

  function eachFieldPlayer(fn) {
    if (!window._si) return;
    try {
      for (var id = 140; id < 190; id++) {
        var list = window._si(id);
        eachList(list, function (p) {
          if (p && p.x !== undefined) fn(p);
        });
      }
    } catch (e) {}
  }

  // ========== HOOKS ==========
  function installGameplayHooks() {
    // No Fumbles
    if (typeof window._W31 === "function") {
      var originalFumble = window._W31;
      window._W31 = function () {
        if (gameplayMods.noFumbles) return 0;
        return originalFumble.apply(this, arguments);
      };
    }

    // Main loop
    setInterval(function () {
      try {
        applyMatchControls();
        applyPlayerSpeed();
        applyAlwaysCatch();
        applyAutoStiffArm();
      } catch (e) {}
    }, 33);
  }

  function applyMatchControls() {
    if (!window.global) return;

    // Freeze Clock
    if (gameplayMods.freezeClock) {
      if (frozenClock === null && window.global._p01 !== undefined) {
        frozenClock = window.global._p01;
      }
      if (frozenClock !== null) window.global._p01 = frozenClock;
    } else {
      frozenClock = null;
    }

    // Unlimited Downs
    if (gameplayMods.unlimitedDowns && window.global._k01 !== undefined) {
      window.global._k01 = 1;
    }

    // Infinite Stamina
    if (gameplayMods.infiniteStamina) {
      eachFieldPlayer(function (p) {
        if (p._u51 !== undefined) p._u51 = 2;
        if (p._p51 !== undefined) p._p51 = 2;
      });
    }
  }

  function applyPlayerSpeed() {
    if (gameplayMods.playerSpeedMult <= 1) return;

    eachFieldPlayer(function (player) {
      if (!player._7j || typeof window._Yi !== "function") return;
      if (!(player._lT === true || player._lT === 1)) return;

      var mult = gameplayMods.playerSpeedMult;
      window._Yi(player._7j, "speed", 6 * mult);
      window._Yi(player._7j, "max_speed", 8 * mult);
    });
  }

  function applyAlwaysCatch() {
    if (!gameplayMods.alwaysCatch) return;
    if (!window.global || typeof window._si !== "function") return;

    try {
      var ball = null;

      // Try common ball object
      if (window.global._d01 !== undefined) {
        var balls = window._si(window.global._d01);
        eachList(balls, function (b) {
          if (!ball && b && b.x !== undefined) ball = b;
        });
      }

      if (!ball) return;

      eachFieldPlayer(function (player) {
        // Only offensive players
        if (!(player._lT === true || player._lT === 1)) return;

        var dx = ball.x - player.x;
        var dy = (ball.y || 0) - (player.y || 0);
        var dist = Math.sqrt(dx * dx + dy * dy) || 1;

        // Pull strength
        var pull = dist < 90 ? 5.8 : 3.6;

        player.x += (dx / dist) * pull;
        player.y += (dy / dist) * pull;

        // Speed boost while chasing
        if (player._7j && typeof window._Yi === "function") {
          window._Yi(player._7j, "speed", 16);
          window._Yi(player._7j, "max_speed", 16);
        }
      });
    } catch (e) {}
  }

  function applyAutoStiffArm() {
    if (!gameplayMods.autoStiffArm) return;
    if (stiffArmCooldown > 0) {
      stiffArmCooldown--;
      return;
    }
    eachFieldPlayer(function (player) {
      if (player._lT === true || player._lT === 1) {
        if (player._u51 !== undefined) player._u51 = 2;
      }
    });
    stiffArmCooldown = 15;
  }

  // ========== SAVE EDITOR ==========
  function getSave() {
    for (var i = 0; i < SAVE_KEYS.length; i++) {
      var data = localStorage.getItem(SAVE_KEYS[i]);
      if (data) return { key: SAVE_KEYS[i], data: data };
    }
    return null;
  }

  function editSave(replacements) {
    var s = getSave();
    if (!s) {
      alert("No save found. Start or load a game first.");
      return;
    }
    var data = s.data;
    Object.keys(replacements).forEach(function (k) {
      var re = new RegExp(k + '="[^"]*"', "g");
      data = data.replace(re, k + '="' + replacements[k] + '"');
    });
    localStorage.setItem(s.key, data);
    location.reload();
  }

  document.getElementById("a-credits").onclick = function () { editSave({ coach_credit: "999999" }); };
  document.getElementById("a-salary").onclick = function () { editSave({ salary_cap: "500" }); };
  document.getElementById("a-fans").onclick = function () { editSave({ fans: "100000" }); };
  document.getElementById("a-roster").onclick = function () { editSave({ roster_limit: "60" }); };
  document.getElementById("a-picks").onclick = function () {
    editSave({
      draft_pick_1: "1", draft_pick_2: "1", draft_pick_3: "1",
      draft_pick_4: "1", draft_pick_5: "1", draft_pick_6: "1", draft_pick_7: "1"
    });
  };
  document.getElementById("a-fac").onclick = function () {
    editSave({ facility_stadium: "10", facility_training: "10", facility_rehab: "10" });
  };
  document.getElementById("a-morale").onclick = function () { editSave({ team_morale: "100" }); };

  document.getElementById("a-td").onclick = function () { alert("Experimental - not fully working yet"); };
  document.getElementById("a-win").onclick = function () { alert("Experimental - not fully working yet"); };

  // Export / Import
  document.getElementById("a-export").onclick = function () { exportBox.classList.add("show"); };
  document.getElementById("export-cancel").onclick = function () { exportBox.classList.remove("show"); };
  document.getElementById("export-ok").onclick = function () {
    var s = getSave();
    if (!s) return alert("No save found.");
    var name = (exportName.value || "retrobowl-save").replace(/[^\w\-]+/g, "_");
    var blob = new Blob([JSON.stringify({ localStorage: { [s.key]: s.data } }, null, 2)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name + ".json";
    a.click();
    exportBox.classList.remove("show");
  };

  document.getElementById("a-import").onclick = function () {
    document.getElementById("f-import").click();
  };
  document.getElementById("f-import").onchange = function (e) {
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
        }
        location.reload();
      } catch (err) {
        alert("Import failed.");
      }
    };
    r.readAsText(f);
    e.target.value = "";
  };

  document.getElementById("a-reload").onclick = function () { location.reload(); };

  // Starter save prompt
  var alertBox = document.getElementById("jax-alert");
  if (!localStorage.getItem("jax_starter_prompted")) {
    alertBox.classList.add("show");
  }
  document.getElementById("alert-no").onclick = function () {
    localStorage.setItem("jax_starter_prompted", "1");
    alertBox.classList.remove("show");
  };
  document.getElementById("alert-yes").onclick = function () {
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
        alertBox.classList.remove("show");
      });
  };
})();
