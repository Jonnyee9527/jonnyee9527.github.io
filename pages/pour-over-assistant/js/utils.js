/*
 * 基础工具：纯函数（数值解析与格式化、HTML 转义），不操作 DOM。
 * 对外暴露 window.PourOverUtils，需在其他脚本之前加载。
 */
(function (global) {
  "use strict";

  function parseNum(value) {
    if (value == null || String(value).trim() === "") return NaN;
    return parseFloat(value);
  }

  function isValidDose(n) {
    return Number.isFinite(n) && n > 0 && n <= 1000;
  }

  function formatNum(n) {
    if (!Number.isFinite(n)) return "—";
    var rounded = Math.round(n * 10) / 10;
    return String(rounded);
  }

  function formatGrams(n) {
    if (!Number.isFinite(n)) return "—";
    return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  function formatStageTime(sec) {
    var total = Math.max(0, Math.round(sec));
    var m = Math.floor(total / 60);
    var s = total % 60;
    return m + ":" + String(s).padStart(2, "0");
  }

  function formatTimerTime(ms) {
    var totalSec = Math.floor(Math.max(0, ms) / 1000);
    var m = Math.floor(totalSec / 60);
    var s = totalSec % 60;
    return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }


  global.PourOverUtils = {
    parseNum: parseNum,
    isValidDose: isValidDose,
    formatNum: formatNum,
    formatGrams: formatGrams,
    formatStageTime: formatStageTime,
    formatTimerTime: formatTimerTime,
    escapeHtml: escapeHtml,
  };
})(window);
