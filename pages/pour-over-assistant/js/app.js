    (function () {
      "use strict";

      /* 基础工具与内置配方已拆到 js/utils.js、js/recipes.js，这里取别名供下方代码使用。 */
      var parseNum = window.PourOverUtils.parseNum;
      var isValidDose = window.PourOverUtils.isValidDose;
      var formatNum = window.PourOverUtils.formatNum;
      var formatGrams = window.PourOverUtils.formatGrams;
      var formatStageTime = window.PourOverUtils.formatStageTime;
      var formatTimerTime = window.PourOverUtils.formatTimerTime;
      var escapeHtml = window.PourOverUtils.escapeHtml;
      var PRESET_NAMES = window.PourOverRecipes.PRESET_NAMES;
      var DURATION_NOTES = window.PourOverRecipes.DURATION_NOTES;
      var buildPresetStages = window.PourOverRecipes.buildPresetStages;

      var STORAGE_KEY = "pour-over-assistant-v1";
      var MAX_CUSTOM_ROWS = 10;
      var BAR_COLORS = ["#7c4a2d", "#9c6b4f", "#b98a68", "#a0785a", "#8a5a3b", "#c4a882"];

      var form = document.getElementById("brewForm");
      var doseInput = document.getElementById("doseInput");
      var doseChips = Array.prototype.slice.call(document.querySelectorAll(".dose-chip"));
      var ratioCustomInput = document.getElementById("ratioCustom");
      var totalWaterEl = document.getElementById("totalWater");
      var ratioFormulaEl = document.getElementById("ratioFormula");
      var summaryMetaEl = document.getElementById("summaryMeta");
      var customEditor = document.getElementById("customEditor");
      var customRowsEl = document.getElementById("customRows");
      var btnAddRow = document.getElementById("btnAddRow");
      var btnCopyPreset = document.getElementById("btnCopyPreset");
      var copyPresetLabel = document.getElementById("copyPresetLabel");
      var btnAutoAdjust = document.getElementById("btnAutoAdjust");
      var customFeedback = document.getElementById("customFeedback");
      var customInfoEl = document.getElementById("customInfo");
      var customNoticeEl = document.getElementById("customNotice");
      var customErrorsEl = document.getElementById("customErrors");
      var stageBarEl = document.getElementById("stageBar");
      var stageListEl = document.getElementById("stageList");
      var stageEmptyEl = document.getElementById("stageEmpty");
      var durationNoteEl = document.getElementById("durationNote");
      var totalBadgeEl = document.getElementById("totalBadge");
      var timerDisplayEl = document.getElementById("timerDisplay");
      var timerStatusEl = document.getElementById("timerStatus");
      var timerNextEl = document.getElementById("timerNext");
      var btnStartPause = document.getElementById("btnStartPause");
      var btnResetTimer = document.getElementById("btnResetTimer");

      var lastPreset = "three-pour";
      var previousUnit = "g";
      var customNotice = "";
      var saveTimer = null;

      var currentStages = [];
      var currentTimerValid = false;
      var currentTotal = null;

      function getDose() {
        var n = parseNum(doseInput.value);
        return isValidDose(n) ? n : null;
      }

      function getCheckedValue(name) {
        var el = document.querySelector('input[name="' + name + '"]:checked');
        return el ? el.value : null;
      }

      function setCheckedValue(name, value) {
        var els = document.querySelectorAll('input[name="' + name + '"]');
        for (var i = 0; i < els.length; i++) {
          if (els[i].value === String(value)) {
            els[i].checked = true;
            return true;
          }
        }
        return false;
      }

      function getRatio() {
        var checked = getCheckedValue("ratioPreset");
        if (checked === "custom") {
          var n = parseNum(ratioCustomInput.value);
          return Number.isFinite(n) && n > 0 && n <= 60 ? n : null;
        }
        var v = parseNum(checked);
        return Number.isFinite(v) && v > 0 ? v : null;
      }

      function getMethod() {
        return getCheckedValue("method") || "three-pour";
      }

      function getCustomUnit() {
        return getCheckedValue("customUnit") || "g";
      }

      function computeTotal(dose, ratio) {
        if (dose == null || ratio == null) return null;
        return Math.round(dose * ratio);
      }

      /* ---------- 自定义分段（编辑器实现见 js/custom.js） ---------- */

      var customEditorApi = window.PourOverCustom.createCustomEditor({
        containerEl: customRowsEl,
        getUnit: getCustomUnit,
        onInput: function () {
          customNotice = "";
          refresh();
          queueSave();
        },
        onRemove: function () {
          customNotice = "";
          refresh();
          saveState();
        },
      });

      /* ---------- 渲染 ---------- */

      function renderSummary(dose, ratio, total) {
        if (total == null) {
          totalWaterEl.textContent = "—";
          ratioFormulaEl.textContent = "填写咖啡克重与有效比例后自动计算";
          summaryMetaEl.textContent = "";
          return;
        }
        totalWaterEl.textContent = formatGrams(total) + "g";
        ratioFormulaEl.textContent =
          formatNum(dose) + "g × 1:" + formatNum(ratio) + " = " + formatGrams(total) + "g 水";
        summaryMetaEl.textContent = "闷蒸参考水量 " + formatGrams(Math.round(dose * 2)) + "g（2 倍粉量）";
      }

      function renderStages(stages, total) {
        if (stages.length === 0) {
          stageListEl.innerHTML = "";
          stageBarEl.innerHTML = "";
          stageEmptyEl.hidden = false;
          totalBadgeEl.textContent = "";
          return;
        }
        stageEmptyEl.hidden = true;

        var sumAdded = stages.reduce(function (acc, s) {
          return acc + s.added;
        }, 0);
        totalBadgeEl.textContent = "共 " + stages.length + " 段 · 合计 " + formatGrams(sumAdded) + "g";

        // 条形图
        var barHtml = "";
        var barLabelParts = [];
        stages.forEach(function (s, i) {
          var pct = total != null && total > 0 ? (s.added / total) * 100 : 0;
          barHtml +=
            '<div class="stage-bar-segment" style="width:' +
            pct.toFixed(2) +
            "%;background:" +
            BAR_COLORS[i % BAR_COLORS.length] +
            '"></div>';
          barLabelParts.push(s.name + " +" + s.added + "g");
        });
        if (total != null && sumAdded < total) {
          var gapPct = ((total - sumAdded) / total) * 100;
          barHtml += '<div class="stage-bar-segment stage-bar-gap" style="width:' + gapPct.toFixed(2) + '%"></div>';
          barLabelParts.push("还差 " + (total - sumAdded) + "g");
        }
        stageBarEl.innerHTML = barHtml;
        stageBarEl.setAttribute(
          "aria-label",
          "注水分布：" + barLabelParts.join("，") + (total != null ? "；目标水量 " + total + "g" : "")
        );

        stageListEl.innerHTML = stages
          .map(function (s, i) {
            var pctText =
              total != null && total > 0 ? "（约 " + Math.round((s.added / total) * 100) + "%）" : "";
            return (
              '<li class="stage-item" data-index="' +
              i +
              '">' +
              '<div class="stage-top">' +
              '<span class="stage-time">' +
              formatStageTime(s.time) +
              "</span>" +
              '<span class="stage-name">' +
              escapeHtml(s.name) +
              "</span>" +
              '<span class="stage-state" hidden></span>' +
              "</div>" +
              '<div class="stage-nums">本段 <strong>+' +
              formatGrams(s.added) +
              "g</strong> · 累计 <strong>" +
              formatGrams(s.cumulative) +
              "g</strong> " +
              '<span class="stage-pct">' +
              pctText +
              "</span></div>" +
              (s.note ? '<p class="stage-note">' + escapeHtml(s.note) + "</p>" : "") +
              "</li>"
            );
          })
          .join("");
      }

      function renderDurationNote(method, stages) {
        if (stages.length === 0) {
          durationNoteEl.textContent = "";
          return;
        }
        if (method === "custom") {
          var last = stages[stages.length - 1];
          durationNoteEl.textContent =
            "最后一注开始于 " + formatStageTime(last.time) + "，注完后继续滴落约 30–60 秒完成冲煮。";
          return;
        }
        durationNoteEl.textContent = DURATION_NOTES[method] || "";
      }

      function renderCustomFeedback(result) {
        var isCustom = getMethod() === "custom";
        customFeedback.hidden = !isCustom;
        if (!isCustom) return;

        customInfoEl.textContent = result ? result.infoText : "—";

        if (customNotice) {
          customNoticeEl.hidden = false;
          customNoticeEl.textContent = customNotice;
        } else {
          customNoticeEl.hidden = true;
          customNoticeEl.textContent = "";
        }

        var messages = [];
        if (result) {
          result.warnings.forEach(function (w) {
            messages.push(w);
          });
          result.errors.forEach(function (e) {
            messages.push(e);
          });
        }
        customErrorsEl.innerHTML = messages
          .map(function (m) {
            return "<li>" + escapeHtml(m) + "</li>";
          })
          .join("");
      }

      function updateDoseChips(dose) {
        doseChips.forEach(function (chip) {
          var v = parseNum(chip.getAttribute("data-dose"));
          chip.setAttribute("aria-pressed", dose != null && v === dose ? "true" : "false");
        });
      }

      /* ---------- 计时（实现见 js/timer.js；显示刷新仍在本文件下方） ---------- */

      var brewTimer = window.PourOverTimer.createBrewTimer({
        btnStartPause: btnStartPause,
        getStages: function () {
          return currentStages;
        },
        isValid: function () {
          return currentTimerValid;
        },
        onUpdate: function () {
          updateTimerDisplay();
          updateHighlight();
          updateTimerTexts();
        },
      });

      function elapsedMsNow() {
        return brewTimer.elapsedMsNow();
      }

      function currentStageIndex(elapsedSec) {
        var idx = -1;
        currentStages.forEach(function (s, i) {
          if (s.time <= elapsedSec + 1e-9) idx = i;
        });
        return idx;
      }

      function nextStageIndex(elapsedSec) {
        for (var i = 0; i < currentStages.length; i++) {
          if (currentStages[i].time > elapsedSec + 1e-9) return i;
        }
        return -1;
      }

      function updateTimerDisplay() {
        timerDisplayEl.textContent = formatTimerTime(elapsedMsNow());
      }

      function updateStartButtonState() {
        brewTimer.updateStartButtonState();
      }

      // 以下两个显示函数原属计时区块，拆分时应随页面逻辑留在本文件。
      function updateHighlight() {
        var elapsedSec = elapsedMsNow() / 1000;
        var items = stageListEl.querySelectorAll(".stage-item");
        if (currentStages.length === 0) return;

        var curIdx = -1;
        var nxtIdx = -1;
        if (brewTimer.getState() === "idle") {
          nxtIdx = 0;
        } else {
          curIdx = currentStageIndex(elapsedSec);
          nxtIdx = nextStageIndex(elapsedSec);
        }

        Array.prototype.forEach.call(items, function (item, i) {
          var badge = item.querySelector(".stage-state");
          item.classList.toggle("is-current", i === curIdx);
          item.classList.toggle("is-next", i === nxtIdx);
          if (i === curIdx) {
            item.setAttribute("aria-current", "step");
            if (badge) {
              badge.hidden = false;
              badge.textContent = "进行中";
            }
          } else if (i === nxtIdx) {
            item.removeAttribute("aria-current");
            if (badge) {
              badge.hidden = false;
              badge.textContent = "下一段";
            }
          } else {
            item.removeAttribute("aria-current");
            if (badge) {
              badge.hidden = true;
              badge.textContent = "";
            }
          }
        });
      }

      function updateTimerTexts() {
        var elapsedSec = elapsedMsNow() / 1000;
        var state = brewTimer.getState();

        if (state === "running" || state === "paused") {
          var prefix = state === "paused" ? "已暂停。" : "";
          var curIdx = currentStageIndex(elapsedSec);
          var nxtIdx = nextStageIndex(elapsedSec);
          if (curIdx >= 0) {
            var cur = currentStages[curIdx];
            timerStatusEl.textContent =
              (prefix ? prefix + " " : "") +
              "正在进行：第 " +
              (curIdx + 1) +
              " 段「" +
              cur.name +
              "」（本段 +" +
              formatGrams(cur.added) +
              "g，累计 " +
              formatGrams(cur.cumulative) +
              "g）";
          } else if (currentStages.length > 0) {
            timerStatusEl.textContent = prefix ? prefix : "等待第一段开始…";
          } else {
            timerStatusEl.textContent = "暂无可执行的分段，请先完成上方设置。";
          }

          if (nxtIdx >= 0) {
            var nxt = currentStages[nxtIdx];
            var waitSec = Math.ceil(nxt.time - elapsedSec);
            timerNextEl.textContent =
              "下一段：" +
              waitSec +
              " 秒后（" +
              formatStageTime(nxt.time) +
              "）「" +
              nxt.name +
              "」注水 +" +
              formatGrams(nxt.added) +
              "g（累计 " +
              formatGrams(nxt.cumulative) +
              "g）";
          } else {
            timerNextEl.textContent =
              currentStages.length > 0 ? "已是最后一段，注完后继续滴落至参考时间。" : "";
          }
          return;
        }

        // idle
        if (currentStages.length > 0) {
          timerStatusEl.textContent = "点击「开始冲煮」后，当前段会高亮，切换段落时轻震提醒。";
          var first = currentStages[0];
          timerNextEl.textContent =
            "第一段：" +
            formatStageTime(first.time) +
            "「" +
            first.name +
            "」 · 本段 +" +
            formatGrams(first.added) +
            "g（累计 " +
            formatGrams(first.cumulative) +
            "g）";
        } else {
          timerStatusEl.textContent = "填写咖啡克重后即可开始计时。";
          timerNextEl.textContent = "";
        }
      }

      /* ---------- 主刷新 ---------- */

      function refresh() {
        var dose = getDose();
        var ratio = getRatio();
        var total = computeTotal(dose, ratio);
        var method = getMethod();

        currentTotal = total;
        renderSummary(dose, ratio, total);
        updateDoseChips(dose);

        var customResult = null;
        var stages = [];
        var timerValid = false;

        if (method === "custom") {
          customResult = customEditorApi.buildResult(dose, total);
          stages = customResult.stages;
          timerValid = customResult.timerValid;
          if (dose == null || ratio == null) {
            stageEmptyEl.textContent = "请先填写有效的咖啡克重与比例，系统才能算出每段克数。";
          } else {
            stageEmptyEl.textContent = "自定义分段暂无有效段落，请填写每段时间（秒）与本段水量。";
          }
        } else if (total != null) {
          stages = buildPresetStages(method, dose, total);
          timerValid = stages.length > 0;
          stageEmptyEl.textContent = "请先填写有效的咖啡克重与比例，系统会生成分段计划。";
        } else {
          stageEmptyEl.textContent = "请先填写有效的咖啡克重与比例，系统会生成分段计划。";
        }

        currentStages = stages;
        currentTimerValid = timerValid;

        renderStages(stages, total);
        renderDurationNote(method, stages);
        renderCustomFeedback(customResult);
        updateStartButtonState();
        updateTimerDisplay();
        updateHighlight();
        updateTimerTexts();
      }

      function queueSave() {
        if (saveTimer != null) clearTimeout(saveTimer);
        saveTimer = setTimeout(saveState, 250);
      }

      function saveState() {
        try {
          var rows = customEditorApi.readRows();
          localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify({
              dose: doseInput.value,
              ratioPreset: getCheckedValue("ratioPreset"),
              ratioCustom: ratioCustomInput.value,
              method: getMethod(),
              customUnit: getCustomUnit(),
              lastPreset: lastPreset,
              customRows: rows.map(function (r) {
                return { name: r.name, time: r.timeRaw, amount: r.amountRaw };
              }),
            })
          );
        } catch (e) {}
      }

      function loadState() {
        try {
          var raw = localStorage.getItem(STORAGE_KEY);
          if (!raw) return null;
          var data = JSON.parse(raw);
          return data && typeof data === "object" ? data : null;
        } catch (e) {
          return null;
        }
      }

      /* ---------- 自定义编辑操作 ---------- */

      function copyPresetToCustom() {
        var dose = getDose();
        var ratio = getRatio();
        var total = computeTotal(dose, ratio);
        if (dose == null || total == null) {
          customNotice = "请先填写有效的咖啡克重与比例，再复制预设。";
          refresh();
          return;
        }
        customNotice = "";
        var stages = buildPresetStages(lastPreset, dose, total);

        if (getCustomUnit() !== "g") {
          setCheckedValue("customUnit", "g");
          previousUnit = "g";
        }
        customEditorApi.copyStages(stages);
        refresh();
        saveState();
      }

      function autoAdjustCustom() {
        var result = customEditorApi.autoAdjust(currentTotal);
        if (result.notice) customNotice = result.notice;
        refresh();
        if (result.notice) {
          if (result.focusInput) result.focusInput.focus();
        } else {
          saveState();
        }
      }

      function onCustomUnitChange() {
        var newUnit = getCustomUnit();
        var total = currentTotal;
        customEditorApi.convertUnitAmounts(previousUnit, newUnit, total);
        previousUnit = newUnit;
        customNotice = "";
        customEditorApi.updateAmountLabels();
        refresh();
        saveState();
      }

      /* ---------- 事件绑定 ---------- */

      form.addEventListener("submit", function (e) {
        e.preventDefault();
      });

      doseInput.addEventListener("input", function () {
        customNotice = "";
        if (getDose() != null) doseInput.removeAttribute("aria-invalid");
        refresh();
        queueSave();
      });

      doseInput.addEventListener("blur", function () {
        if (getDose() == null) {
          doseInput.setAttribute("aria-invalid", "true");
        } else {
          doseInput.removeAttribute("aria-invalid");
        }
      });

      doseChips.forEach(function (chip) {
        chip.addEventListener("click", function () {
          doseInput.value = chip.getAttribute("data-dose");
          doseInput.removeAttribute("aria-invalid");
          customNotice = "";
          refresh();
          saveState();
        });
      });

      Array.prototype.forEach.call(document.querySelectorAll('input[name="ratioPreset"]'), function (radio) {
        radio.addEventListener("change", function () {
          var isCustom = getCheckedValue("ratioPreset") === "custom";
          ratioCustomInput.disabled = !isCustom;
          customNotice = "";
          refresh();
          saveState();
          if (isCustom) ratioCustomInput.focus();
        });
      });

      ratioCustomInput.addEventListener("input", function () {
        setCheckedValue("ratioPreset", "custom");
        ratioCustomInput.disabled = false;
        customNotice = "";
        refresh();
        queueSave();
      });

      Array.prototype.forEach.call(document.querySelectorAll('input[name="method"]'), function (radio) {
        radio.addEventListener("change", function () {
          var method = getMethod();
          if (method !== "custom") lastPreset = method;
          customEditor.hidden = method !== "custom";
          copyPresetLabel.textContent = "复制「" + PRESET_NAMES[lastPreset] + "」预设";
          customNotice = "";
          refresh();
          saveState();
        });
      });

      Array.prototype.forEach.call(document.querySelectorAll('input[name="customUnit"]'), function (radio) {
        radio.addEventListener("change", onCustomUnitChange);
      });

      /* 自定义分段的行输入与删除由 js/custom.js 内部绑定，并通过回调刷新。 */

            btnAddRow.addEventListener("click", function () {
        var rows = customEditorApi.readRows();
        if (rows.length >= MAX_CUSTOM_ROWS) {
          customNotice = "最多添加 " + MAX_CUSTOM_ROWS + " 段。";
          refresh();
          return;
        }
        customNotice = "";
        var nextTime = 0;
        if (rows.length > 0) {
          var lastTime = rows[rows.length - 1].time;
          nextTime = Number.isFinite(lastTime) ? lastTime + 30 : 0;
        }
        var rowEl = customEditorApi.addRow({ name: "", time: nextTime, amount: "" });
        refresh();
        saveState();
        var nameInput = rowEl.querySelector(".cr-name-input");
        if (nameInput) nameInput.focus();
      });

      btnCopyPreset.addEventListener("click", copyPresetToCustom);
      btnAutoAdjust.addEventListener("click", autoAdjustCustom);
      btnStartPause.addEventListener("click", function () {
        brewTimer.toggleStartPause();
      });
      btnResetTimer.addEventListener("click", function () {
        brewTimer.reset();
      });

      /* ---------- 初始化 ---------- */

      function init() {
        var saved = loadState();

        if (saved) {
          if (saved.dose != null && saved.dose !== "") doseInput.value = saved.dose;
          if (saved.ratioPreset != null) setCheckedValue("ratioPreset", saved.ratioPreset);
          if (saved.ratioCustom != null) ratioCustomInput.value = saved.ratioCustom;
          if (saved.method != null) setCheckedValue("method", saved.method);
          if (saved.customUnit != null) setCheckedValue("customUnit", saved.customUnit);
          if (saved.lastPreset && PRESET_NAMES[saved.lastPreset]) lastPreset = saved.lastPreset;
        }

        previousUnit = getCustomUnit();
        ratioCustomInput.disabled = getCheckedValue("ratioPreset") !== "custom";
        customEditor.hidden = getMethod() !== "custom";
        copyPresetLabel.textContent = "复制「" + PRESET_NAMES[lastPreset] + "」预设";

        if (saved && Array.isArray(saved.customRows) && saved.customRows.length > 0) {
          saved.customRows.slice(0, MAX_CUSTOM_ROWS).forEach(function (r) {
            if (!r || typeof r !== "object") return;
            customEditorApi.addRow({
              name: typeof r.name === "string" ? r.name : "",
              time: r.time != null ? r.time : "",
              amount: r.amount != null ? r.amount : "",
            });
          });
        }
        if (customRowsEl.querySelectorAll(".custom-row").length === 0) {
          var dose = getDose();
          var ratio = getRatio();
          var total = computeTotal(dose, ratio);
          var stages = total != null ? buildPresetStages("three-pour", dose, total) : [];
          if (stages.length > 0) {
            stages.forEach(function (s) {
              customEditorApi.addRow({ name: s.name, time: s.time, amount: s.added });
            });
          } else {
            customEditorApi.addRow({ name: "闷蒸", time: 0, amount: "" });
            customEditorApi.addRow({ name: "主注", time: 30, amount: "" });
          }
        }

        if (getDose() == null) doseInput.setAttribute("aria-invalid", "true");

        customEditorApi.updateAmountLabels();
        customEditorApi.updateRemoveButtons();
        refresh();
      }

      init();
    })();
