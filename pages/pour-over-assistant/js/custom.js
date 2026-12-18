/*
 * 自定义分段编辑器：管理分段行 DOM（新增 / 删除 / 命名）、按克或百分比换算、
 * 合计校验与「自动补齐至目标水量」。编辑或删除时通过 deps.onInput / onRemove
 * 通知 app.js 刷新计划与保存设置。
 * 对外暴露 window.PourOverCustom = { createCustomEditor(deps) }，需在 utils.js 之后加载。
 */
(function (global) {
  "use strict";

  var parseNum = global.PourOverUtils.parseNum;
  var formatNum = global.PourOverUtils.formatNum;
  var formatGrams = global.PourOverUtils.formatGrams;
  var formatStageTime = global.PourOverUtils.formatStageTime;
  var escapeHtml = global.PourOverUtils.escapeHtml;

  function createCustomEditor(deps) {
    var customRowsEl = deps.containerEl;
    var getCustomUnit = deps.getUnit;
    var customRowSeq = 0;

    function readCustomRows() {
      return Array.prototype.slice
        .call(customRowsEl.querySelectorAll(".custom-row"))
        .map(function (rowEl, index) {
          var timeInput = rowEl.querySelector(".cr-time-input");
          var amountInput = rowEl.querySelector(".cr-amount-input");
          var nameInput = rowEl.querySelector(".cr-name-input");
          var removeBtn = rowEl.querySelector(".cr-remove");
          return {
            el: rowEl,
            index: index,
            timeInput: timeInput,
            amountInput: amountInput,
            nameInput: nameInput,
            removeBtn: removeBtn,
            name: nameInput ? nameInput.value.trim() : "",
            timeRaw: timeInput ? timeInput.value : "",
            amountRaw: amountInput ? amountInput.value : "",
            time: timeInput ? parseNum(timeInput.value) : NaN,
            amount: amountInput ? parseNum(amountInput.value) : NaN,
          };
        });
    }

    function updateAmountLabels() {
      var unit = getCustomUnit();
      var suffix = unit === "pct" ? "%" : "g";
      var placeholder = unit === "pct" ? "例: 20" : "例: 60";
      Array.prototype.forEach.call(customRowsEl.querySelectorAll(".custom-row"), function (rowEl) {
        var amountLabel = rowEl.querySelector(".cr-amount-label");
        var amountInput = rowEl.querySelector(".cr-amount-input");
        if (amountLabel) amountLabel.textContent = "本段水量 (" + suffix + ")";
        if (amountInput) amountInput.placeholder = placeholder;
      });
    }

    function updateRemoveButtons() {
      var rows = readCustomRows();
      rows.forEach(function (row, i) {
        if (row.removeBtn) {
          row.removeBtn.disabled = rows.length <= 1;
          row.removeBtn.setAttribute("aria-label", "删除第 " + (i + 1) + " 段");
        }
      });
    }

    function addCustomRow(data) {
      data = data || {};
      customRowSeq += 1;
      var id = customRowSeq;
      var row = document.createElement("div");
      row.className = "custom-row";
      row.innerHTML =
        '<div class="cr-field">' +
        '<label for="cr-time-' +
        id +
        '">时间 (秒)</label>' +
        '<input type="number" class="cr-time-input" id="cr-time-' +
        id +
        '" min="0" step="1" inputmode="numeric" autocomplete="off" placeholder="例: 30" value="' +
        escapeHtml(data.time != null ? data.time : "") +
        '" />' +
        "</div>" +
        '<div class="cr-field">' +
        '<label class="cr-amount-label" for="cr-amount-' +
        id +
        '">本段水量 (g)</label>' +
        '<input type="number" class="cr-amount-input" id="cr-amount-' +
        id +
        '" min="0" step="any" inputmode="decimal" autocomplete="off" placeholder="例: 60" value="' +
        escapeHtml(data.amount != null ? data.amount : "") +
        '" />' +
        "</div>" +
        '<div class="cr-field cr-name-field">' +
        '<label for="cr-name-' +
        id +
        '">名称（可选）</label>' +
        '<input type="text" class="cr-name-input" id="cr-name-' +
        id +
        '" maxlength="20" autocomplete="off" placeholder="如: 闷蒸" value="' +
        escapeHtml(data.name || "") +
        '" />' +
        "</div>" +
        '<button type="button" class="cr-remove" aria-label="删除该段">&times;</button>';
      customRowsEl.appendChild(row);
      updateAmountLabels();
      updateRemoveButtons();
      return row;
    }

    function buildCustomResult(dose, total) {
      var unit = getCustomUnit();
      var rows = readCustomRows();
      var errors = [];
      var warnings = [];
      var errorRowIndexes = {};
      var validRows = [];

      rows.forEach(function (row, i) {
        var label = "第 " + (i + 1) + " 段";
        var timeOk = Number.isFinite(row.time) && row.time >= 0;
        var amountOk = Number.isFinite(row.amount) && row.amount > 0;
        if (!timeOk) {
          errors.push(label + "的时间未填写或无效（需 ≥ 0 秒）。");
          errorRowIndexes[row.index] = true;
          row.timeInput.setAttribute("aria-invalid", "true");
        } else {
          row.timeInput.removeAttribute("aria-invalid");
        }
        if (!amountOk) {
          errors.push(label + "的水量未填写或无效（需大于 0）。");
          errorRowIndexes[row.index] = true;
          row.amountInput.setAttribute("aria-invalid", "true");
        } else {
          row.amountInput.removeAttribute("aria-invalid");
        }
        if (timeOk && amountOk) validRows.push(row);
      });

      var orderInvalid = false;
      for (var i = 1; i < validRows.length; i++) {
        if (validRows[i].time <= validRows[i - 1].time) {
          orderInvalid = true;
          errors.push(
            "第 " +
              (validRows[i].index + 1) +
              " 段时间（" +
              formatStageTime(validRows[i].time) +
              "）需大于上一段（" +
              formatStageTime(validRows[i - 1].time) +
              "）。"
          );
          validRows[i].timeInput.setAttribute("aria-invalid", "true");
        }
      }

      if (validRows.length > 0 && validRows[0].time !== 0) {
        warnings.push("第一段时间是 " + formatStageTime(validRows[0].time) + "，通常从 0 秒开始（不影响计算）。");
      }

      var stages = [];
      var sumAdded = null;
      var sumAmount = 0;
      validRows.forEach(function (r) {
        sumAmount += r.amount;
      });

      if (total != null && validRows.length > 0) {
        var cumRaw = 0;
        var prevCumRounded = 0;
        stages = validRows.map(function (row, i) {
          var rawAdded = unit === "pct" ? (row.amount / 100) * total : row.amount;
          cumRaw += rawAdded;
          var cumRounded = Math.round(cumRaw);
          var added = cumRounded - prevCumRounded;
          prevCumRounded = cumRounded;
          return {
            name: row.name || "第 " + (row.index + 1) + " 段",
            time: row.time,
            added: added,
            cumulative: cumRounded,
            note: "",
          };
        });
        sumAdded = prevCumRounded;
      }

      var diff = null;
      var infoText = "—";
      if (total == null) {
        infoText = "请先填写有效的咖啡克重与比例，再核对自定义水量。";
      } else if (unit === "pct") {
        diff = Math.round((100 - sumAmount) * 10) / 10;
        if (validRows.length === 0) {
          infoText = "尚未填写有效的分段水量。";
        } else if (diff === 0) {
          infoText = "自定义合计 100%（目标 " + formatGrams(total) + "g），已达目标。";
        } else if (diff > 0) {
          infoText = "自定义合计 " + formatNum(sumAmount) + "%，还差 " + formatNum(diff) + "% 达目标水量。";
        } else {
          infoText = "自定义合计 " + formatNum(sumAmount) + "%，超出目标 " + formatNum(-diff) + "%。";
        }
      } else {
        if (sumAdded == null) {
          infoText = "尚未填写有效的分段水量（目标 " + formatGrams(total) + "g）。";
        } else {
          diff = total - sumAdded;
          if (diff === 0) {
            infoText = "自定义合计 " + formatGrams(sumAdded) + "g（目标 " + formatGrams(total) + "g），已达目标。";
          } else if (diff > 0) {
            infoText = "自定义合计 " + formatGrams(sumAdded) + "g，距目标还差 " + formatGrams(diff) + "g。";
          } else {
            infoText = "自定义合计 " + formatGrams(sumAdded) + "g，超出目标 " + formatGrams(-diff) + "g。";
          }
        }
      }

      return {
        stages: stages,
        timerValid: stages.length > 0 && !orderInvalid,
        errors: errors,
        warnings: warnings,
        infoText: infoText,
        rows: rows,
      };
    }


    function bindEditorEvents() {
      customRowsEl.addEventListener("input", function () {
        deps.onInput();
      });

      customRowsEl.addEventListener("click", function (e) {
        var removeBtn = e.target.closest(".cr-remove");
        if (!removeBtn || removeBtn.disabled) return;
        var rowEl = removeBtn.closest(".custom-row");
        if (!rowEl) return;
        if (customRowsEl.querySelectorAll(".custom-row").length <= 1) return;
        rowEl.remove();
        updateRemoveButtons();
        deps.onRemove();
      });
    }

    function copyStages(stages) {
      customRowsEl.innerHTML = "";
      stages.forEach(function (s) {
        addCustomRow({ name: s.name, time: s.time, amount: s.added });
      });
      updateAmountLabels();
      updateRemoveButtons();
    }

    function convertUnitAmounts(oldUnit, newUnit, total) {
      if (total == null || oldUnit === newUnit) return;
      readCustomRows().forEach(function (row) {
        if (!Number.isFinite(row.amount)) return;
        var converted;
        if (oldUnit === "g" && newUnit === "pct") {
          converted = Math.round((row.amount / total) * 100 * 10) / 10;
        } else if (oldUnit === "pct" && newUnit === "g") {
          converted = Math.round((row.amount / 100) * total);
        } else {
          return;
        }
        row.amountInput.value = String(converted);
      });
    }

    // 自动补齐至目标水量；返回 { notice, focusInput }，notice 为 null 表示成功（输入框已改好）。
    function autoAdjust(total) {
      var unit = getCustomUnit();
      var rows = readCustomRows();

      if (unit === "g" && total == null) {
        return {
          notice: "请先填写有效的咖啡克重与比例，系统才能补齐到目标水量。",
          focusInput: null,
        };
      }
      if (rows.length === 0) {
        return { notice: "还没有任何分段，请先添加一段。", focusInput: null };
      }
      for (var i = 0; i < rows.length; i++) {
        if (!Number.isFinite(rows[i].amount) || rows[i].amount <= 0) {
          return {
            notice: "请先填写每段的有效水量（大于 0），再使用自动补齐。",
            focusInput: rows[i].amountInput,
          };
        }
      }

      if (unit === "pct") {
        var sumPct = rows.reduce(function (acc, r) {
          return acc + r.amount;
        }, 0);
        if (!(sumPct > 0)) {
          return { notice: "百分比合计需大于 0 才能缩放，请检查填写。", focusInput: null };
        }
        var scaledPct = rows.map(function (r) {
          return Math.round(r.amount * (100 / sumPct) * 10) / 10;
        });
        var scaledSum = scaledPct.reduce(function (acc, v) {
          return acc + v;
        }, 0);
        scaledPct[scaledPct.length - 1] =
          Math.round((scaledPct[scaledPct.length - 1] + (100 - scaledSum)) * 10) / 10;
        rows.forEach(function (row, idx) {
          row.amountInput.value = String(scaledPct[idx]);
        });
      } else {
        var sumG = rows.reduce(function (acc, r) {
          return acc + r.amount;
        }, 0);
        var diff = total - sumG;
        var lastRow = rows[rows.length - 1];
        var adjustedLast = Math.round((lastRow.amount + diff) * 10) / 10;
        if (adjustedLast > 0) {
          lastRow.amountInput.value = String(adjustedLast);
        } else if (sumG > 0) {
          var scaledG = rows.map(function (r) {
            return Math.round((r.amount * (total / sumG)) * 10) / 10;
          });
          var scaledSumG = scaledG.reduce(function (acc, v) {
            return acc + v;
          }, 0);
          scaledG[scaledG.length - 1] =
            Math.round((scaledG[scaledG.length - 1] + (total - scaledSumG)) * 10) / 10;
          rows.forEach(function (row, idx) {
            row.amountInput.value = String(scaledG[idx]);
          });
        }
      }

      return { notice: null, focusInput: null };
    }

    bindEditorEvents();

    return {
      readRows: readCustomRows,
      addRow: addCustomRow,
      buildResult: buildCustomResult,
      updateAmountLabels: updateAmountLabels,
      updateRemoveButtons: updateRemoveButtons,
      copyStages: copyStages,
      convertUnitAmounts: convertUnitAmounts,
      autoAdjust: autoAdjust,
    };
  }

  global.PourOverCustom = {
    createCustomEditor: createCustomEditor,
  };
})(window);
