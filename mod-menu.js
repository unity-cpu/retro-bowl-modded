(function () {
  function boot() {
    if (typeof GameMaker_Init !== "function") {
      setTimeout(boot, 40);
      return;
    }
    GameMaker_Init();
    setTimeout(installGameplayHooks, 500); // small delay so game fully loads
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
  var stiffArmCooldown = 0;

  // Load settings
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

  if (openBtn) openBtn.onclick = openPanel;
  var closeBtn = document.getElementById("jax-close");
  if (closeBtn) closeBtn.onclick = closePanel;
  if (dimmer) dimmer.onclick = closePanel;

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
  if (speedSlider && speedLabel) {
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
      if (panel.classList.contains("open")) closePanel();
      else openPanel();
    }
  });

  // ========== HELPERS ==========
  function eachList(list, fn) {
    if (!list) return;
    try {
      if (list._l !== undefined) {
        for (var i = 0; i < list._l; i++) {
          var item = list._a ? list._a[i] : list[i];
          if (item) fn(item);
        }
      } else if (Array.isArray(list)) {
        list.forEach(fn);
      }
    } catch (e) {}
  }

  function eachFieldPlayer(fn) {
    if (typeof window._si !== "function") return;
    try {
      for (var id = 140; id < 200; id++) {
        var list = window._si(id);
        eachList(list, function (p) {
          if (p && typeof p.x === "number") fn(p);
        });
      }
    } catch (e) {}
  }

  // ========== MAIN HOOKS ==========
  function installGameplayHooks() {
    // Safe No Fumbles hook
    if (typeof window._W31 === "function") {
      var original = window._W31;
      window._W31 = function () {
        if (gameplayMods.noFumbles) return 0;
        return original.apply(this, arguments);
      };
    }

    // Main loop - only do light things
    setInterval(function () {
      try {
        // Player Speed (this one works for you)
        if (gameplayMods.playerSpeedMult > 1) {
          eachFieldPlayer(function (player) {
            if (!player._7j || typeof window._Yi !== "function") return;
            if (!(player._lT === true || player._lT === 1)) return;

            var m = gameplayMods.playerSpeedMult;
            window._Yi(player._7j, "speed", 6 * m);
            window._Yi(player._7j, "max_speed", 8 * m);
          });
        }

        // Infinite Stamina
        if (gameplayMods.infiniteStamina) {
          eachFieldPlayer(function (p) {
            if (p._u51 !== undefined) p._u51 = 2;
            if (p._p51 !== undefined) p._p51 = 2;
          });
        }

        // Freeze Clock
        if (gameplayMods.freezeClock && window.global) {
          if (frozenClock === null && window.global._p01 !== undefined) {
            frozenClock = window.global._p01;
          }
          if (frozenClock !== null) {
            window.global._p01 = frozenClock;
          }
        } else {
          frozenClock = null;
        }

        // Unlimited Downs
        if (gameplayMods.unlimitedDowns && window.global && window.global._k01 !== undefined) {
          window.global._k01 = 1;
        }

        // Always Catch (lighter version)
        if (gameplayMods.alwaysCatch) {
          applyAlwaysCatchLight();
        }

        // Auto Stiff Arm
        if (gameplayMods.autoStiffArm) {
          if (stiffArmCooldown > 0) {
            stiffArmCooldown--;
          } else {
            eachFieldPlayer(function (p) {
              if ((p._lT === true || p._lT === 1) && p._u51 !== undefined) {
                p._u51 = 2;
              }
            });
            stiffArmCooldown = 18;
          }
        }

      } catch (err) {
        // silent
      }
    }, 40);
  }

  // Lighter Always Catch so it doesn't break things
  function applyAlwaysCatchLight() {
    if (!window.global || typeof window._si !== "function") return;

    try {
      var ball = null;
      if (window.global._d01 !== undefined) {
        var balls = window._si(window.global._d01);
        eachList(balls, function (b) {
          if (!ball && b && typeof b.x === "number") ball = b;
        });
      }
      if (!ball) return;

      eachFieldPlayer(function (player) {
        if (!(player._lT === true || player._lT === 1)) return;

        var dx = ball.x - player.x;
        var dy = (ball.y || 0) - (player.y || 0);
        var dist = Math.sqrt(dx * dx + dy * dy) || 1;

        if (dist > 220) return; // only help when reasonably close

        var pull = dist < 70 ? 4.5 : 2.8;
        player.x += (dx / dist) * pull;
        player.y += (dy / dist) * pull;
      });
    } catch (e) {}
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

  // Buttons
  function bind(id, fn) {
    var el = document.getElementById(id);
    if (el) el.onclick = fn;
  }

  bind("a-credits", function () { editSave({ coach_credit: "999999" }); });
  bind("a-salary", function () { editSave({ salary_cap: "500" }); });
  bind("a-fans", function () { editSave({ fans: "100000" }); });
  bind("a-roster", function () { editSave({ roster_limit: "60" }); });
  bind("a-picks", function () {
    editSave({
      draft_pick_1: "1", draft_pick_2: "1", draft_pick_3: "1",
      draft_pick_4: "1", draft_pick_5: "1", draft_pick_6: "1", draft_pick_7: "1"
    });
  });
  bind("a-fac", function () {
    editSave({ facility_stadium: "10", facility_training: "10", facility_rehab: "10" });
  });
  bind("a-morale", function () { editSave({ team_morale: "100" }); });
  bind("a-td", function () { alert("Not working yet"); });
  bind("a-win", function () { alert("Not working yet"); });
  bind("a-reload", function () { location.reload(); });

  // Export
  bind("a-export", function () {
    if (exportBox) exportBox.classList.add("show");
  });
  bind("export-cancel", function () {
    if (exportBox) exportBox.classList.remove("show");
  });
  bind("export-ok", function () {
    var s = getSave();
    if (!s) return alert("No save found.");
    var name = (exportName && exportName.value ? exportName.value : "retrobowl-save").replace(/[^\w\-]+/g, "_");
    var blob = new Blob([JSON.stringify({ localStorage: { [s.key]: s.data } }, null, 2)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name + ".json";
    a.click();
    if (exportBox) exportBox.classList.remove("show");
  });

  // Import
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
          }
          location.reload();
        } catch (err) {
          alert("Import failed.");
        }
      };
      r.readAsText(f);
      e.target.value = "";
    };
  }

  // Starter prompt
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
})();
