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
  var OPT_KEYS = ["RetroBowl.0.optiondata.dat", "RetroBowlModded.0.optiondata.dat"];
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
  var playerObjectIds = null;
  var stiffArmCooldown = 0;
  var uiState = 0;

  // Custom ticker text
  if (typeof window._Q_ === "function") {
    window._Q_ = function () {
      tickerMessageIndex = (tickerMessageIndex + 1) % 2;
      return tickerMessageIndex === 0
        ? "UNITY MOD MENU"
        : "Purple Edition • Enjoy the cheats";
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
    if (typeof gameplayMods.playerSpeedMult !== "number") {
      gameplayMods.playerSpeedMult = 1;
    }
    gameplayMods.playerSpeedMult = Math.max(1, Math.min(gameplayMods.playerSpeedMult, 8));
  } catch (e) {
    gameplayMods.playerSpeedMult = 1;
  }

  function saveGameplayMods() {
    try {
      localStorage.setItem(MOD_SETTINGS_KEY, JSON.stringify(gameplayMods));
    } catch (e) {}
  }

  // ========== UI CONTROLS ==========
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

  // Toggle checkboxes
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
    speedLabel.textContent = Number(gameplayMods.playerSpeedMult).toFixed(1) + "x";

    speedSlider.oninput = function () {
      var v = parseFloat(this.value) || 1;
      v = Math.max(1, Math.min(v, 8));
      gameplayMods.playerSpeedMult = v;
      speedLabel.textContent = v.toFixed(1) + "x";
      saveGameplayMods();
    };
  }

  // Keyboard shortcut
  window.addEventListener("keydown", function (e) {
    if (e.key === "/" && document.activeElement.tagName !== "INPUT" && document.activeElement.tagName !== "TEXTAREA") {
      e.preventDefault();
      if (panel.classList.contains("open")) closePanel();
      else openPanel();
    }
  });

  // ========== HELPERS ==========
  function eachList(list, fn) {
    if (!list) return;
    if (list._l !== undefined) {
      for (var i = 0; i < list._l; i++) {
        var item = list._a ? list._a[i] : list[i];
        if (item) fn(item, i);
      }
    } else if (Array.isArray(list)) {
      list.forEach(fn);
    }
  }

  function eachFieldPlayer(fn) {
    if (!window.global || !window._si) return;
    try {
      // Common player object ranges in Retro Bowl
      for (var id = 140; id < 180; id++) {
        var list = window._si(id);
        eachList(list, function (p) {
          if (p && (p._lT === true || p._lT === 1 || p.x !== undefined)) {
            fn(p);
          }
        });
      }
    } catch (e) {}
  }

  // ========== GAMEPLAY HOOKS ==========
  function installGameplayHooks() {
    // No Fumbles
    if (typeof window._W31 === "function") {
      var origFumble = window._W31;
      window._W31 = function () {
        if (gameplayMods.noFumbles) return false;
        return origFumble.apply(this, arguments);
      };
    }

    // No Injuries / other common hooks can be expanded here
    // (many are applied in the interval below)

    // Main loop
    setInterval(function () {
      applyMatchControls();
      applyAlwaysCatch();
      applyAutoStiffArm();
      applyPlayerSpeed();
    }, 33);
  }

  function applyMatchControls() {
    try {
      if (!window.global) return;

      // Freeze clock
      if (gameplayMods.freezeClock) {
        if (frozenClock === null && window.global._p01 !== undefined) {
          frozenClock = window.global._p01;
        }
        if (frozenClock !== null) {
          window.global._p01 = frozenClock;
        }
      } else {
        frozenClock = null;
      }

      // Unlimited downs
      if (gameplayMods.unlimitedDowns && window.global._k01 !== undefined) {
        window.global._k01 = 1;
      }

      // Infinite stamina + no fatigue style effects
      if (gameplayMods.infiniteStamina) {
        eachFieldPlayer(function (p) {
          if (p._u51 !== undefined) p._u51 = 2;
          if (p._p51 !== undefined) p._p51 = 2;
        });
      }
    } catch (e) {}
  }

  function applyPlayerSpeed() {
    if (gameplayMods.playerSpeedMult <= 1) return;
    try {
      eachFieldPlayer(function (player) {
        if (!player || !player._7j) return;
        if (!(player._lT === true || player._lT === 1)) return;

        if (player._jaxBaseSpeed === undefined && typeof window._Yi === "function") {
          // store base once
          try {
            // fallback values
            player._jaxBaseSpeed = 6;
            player._jaxBaseMax = 8;
          } catch (e) {}
        }

        if (typeof window._Yi === "function") {
          var mult = gameplayMods.playerSpeedMult;
          window._Yi(player._7j, "speed", (player._jaxBaseSpeed || 6) * mult);
          window._Yi(player._7j, "max_speed", (player._jaxBaseMax || 8) * mult);
        }
      });
    } catch (e) {}
  }

function applyAlwaysCatch() {
  if (!gameplayMods.alwaysCatch) return;

  try {
    if (!window.global || typeof window._si !== "function") return;

    // Try to find the ball
    var ball = null;
    if (window.global._d01 !== undefined) {
      var balls = window._si(window.global._d01);
      eachList(balls, function (b) {
        if (!ball && b && b.x !== undefined) ball = b;
      });
    }

    // Fallback: search common object IDs for a ball-like object
    if (!ball) {
      for (var id = 1; id < 50; id++) {
        var list = window._si(id);
        eachList(list, function (obj) {
          if (ball) return;
          if (obj && obj.x !== undefined && obj.y !== undefined && 
              (obj._X_ === -4 || obj._X_ === undefined || obj.sprite_index !== undefined)) {
            // rough ball detection
            if (Math.abs(obj.x) < 2000 && Math.abs(obj.y) < 2000) {
              ball = obj;
            }
          }
        });
        if (ball) break;
      }
    }

    if (!ball) return;

    // Only act when the ball is in the air / loose
    if (ball._X_ !== undefined && ball._X_ !== null && ball._X_ !== -4 && ball._X_ !== 0) {
      // still allow mild help
    }

    eachFieldPlayer(function (player) {
      // Only help offensive players
      if (!(player._lT === true || player._lT === 1)) return;

      var dx = ball.x - player.x;
      var dy = (ball.y || 0) - (player.y || 0);
      var dist = Math.sqrt(dx * dx + dy * dy) || 1;

      // Stronger pull when close, lighter when far
      var pull = dist < 80 ? 5.5 : (dist < 160 ? 3.8 : 2.4);

      player.x += (dx / dist) * pull;
      player.y += (dy / dist) * pull;

      // Temporary speed boost
      if (player._7j && typeof window._Yi === "function") {
        window._Yi(player._7j, "speed", 15);
        window._Yi(player._7j, "max_speed", 15);
      }
    });
  } catch (err) {}
}
  function applyAutoStiffArm() {
    if (!gameplayMods.autoStiffArm) return;
    if (stiffArmCooldown > 0) {
      stiffArmCooldown--;
      return;
    }
    try {
      eachFieldPlayer(function (player) {
        if (!(player._lT === true || player._lT === 1)) return;
        // Simple auto stiff-arm trigger
        if (player._u51 !== undefined) player._u51 = 2;
      });
      stiffArmCooldown = 12;
    } catch (e) {}
  }

  // ========== SAVE EDITOR BUTTONS ==========
  function getSave() {
    for (var i = 0; i < SAVE_KEYS.length; i++) {
      var data = localStorage.getItem(SAVE_KEYS[i]);
      if (data) return { key: SAVE_KEYS[i], data: data };
    }
    return null;
  }

  function setSave(key, data) {
    localStorage.setItem(key, data);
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
    setSave(s.key, data);
    location.reload();
  }

  document.getElementById("a-credits").onclick = function () {
    editSave({ coach_credit: "999999" });
  };
  document.getElementById("a-salary").onclick = function () {
    editSave({ salary_cap: "500" });
  };
  document.getElementById("a-fans").onclick = function () {
    editSave({ fans: "100000" });
  };
  document.getElementById("a-roster").onclick = function () {
    editSave({ roster_limit: "60" });
  };
  document.getElementById("a-picks").onclick = function () {
    editSave({
      draft_pick_1: "1",
      draft_pick_2: "1",
      draft_pick_3: "1",
      draft_pick_4: "1",
      draft_pick_5: "1",
      draft_pick_6: "1",
      draft_pick_7: "1"
    });
  };
  document.getElementById("a-fac").onclick = function () {
    editSave({
      facility_stadium: "10",
      facility_training: "10",
      facility_rehab: "10"
    });
  };

  document.getElementById("a-morale").onclick = function () {
    editSave({ team_morale: "100" });
  };

  // Placeholder quick actions (can be expanded)
  document.getElementById("a-td").onclick = function () {
    alert("Give Touchdown is experimental – use in-game for now.");
  };
  document.getElementById("a-win").onclick = function () {
    alert("Win Game is experimental.");
  };

  // Export / Import
  document.getElementById("a-export").onclick = function () {
    exportBox.classList.add("show");
  };
  document.getElementById("export-cancel").onclick = function () {
    exportBox.classList.remove("show");
  };
  document.getElementById("export-ok").onclick = function () {
    var s = getSave();
    if (!s) {
      alert("No save found.");
      return;
    }
    var name = (exportName.value || "retrobowl-save").replace(/[^\w\-]+/g, "_");
    var blob = new Blob([JSON.stringify({ localStorage: { [s.key]: s.data } }, null, 2)], {
      type: "application/json"
    });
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

  document.getElementById("a-reload").onclick = function () {
    location.reload();
  };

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

  // Sync initial checkbox states
  function syncValues() {
    document.querySelectorAll("[data-mod]").forEach(function (el) {
      var mod = el.getAttribute("data-mod");
      el.checked = !!gameplayMods[mod];
    });
  }
  syncValues();
})();
