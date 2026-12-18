/*
 * 历史记录存储：localStorage 读写与记录组装，不直接操作页面 DOM。
 * 对外暴露 window.RoastHistory，需在 js/utils.js 之后、js/app.js 之前加载。
 */
(function (global) {
  "use strict";

  const computeRoastMetrics = global.RoastUtils.computeRoastMetrics;

  const HISTORY_KEY = "coffee-roast-history-v1";
  const MAX_HISTORY = 100;

  function buildHistoryEntry(opts) {
    if (!opts || !opts.id) return null;
    const marks = opts.marks || {};
    const metrics = computeRoastMetrics(
      opts.green,
      opts.roasted,
      opts.moisture,
      marks.first
    );
    const m = metrics || {};
    return {
      id: opts.id,
      endedAt: opts.endedAt || Date.now(),
      elapsedMs: opts.elapsedMs || 0,
      marks: {
        yellow: marks.yellow,
        first: marks.first,
        second: marks.second,
      },
      green: opts.green || "",
      roasted: opts.roasted || "",
      moisture: opts.moisture || "",
      wlPct: m.wlPct != null ? m.wlPct : null,
      dmlPct: m.dmlPct != null ? m.dmlPct : null,
      roastR: m.roastR != null ? m.roastR : null,
      roastLevel: m.roastLevel != null ? m.roastLevel : null,
    };
  }

  function loadHistory() {
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      if (!raw) return [];
      const list = JSON.parse(raw);
      return Array.isArray(list) ? list : [];
    } catch (e) {
      return [];
    }
  }

  function saveHistoryList(list) {
    try {
      localStorage.setItem(
        HISTORY_KEY,
        JSON.stringify(list.slice(0, MAX_HISTORY))
      );
    } catch (e) {
      /* ignore */
    }
  }

  function upsertHistoryEntry(entry) {
    if (!entry || !entry.id) return;
    const list = loadHistory();
    const i = list.findIndex(function (e) {
      return e.id === entry.id;
    });
    if (i >= 0) {
      list[i] = entry;
    } else {
      list.unshift(entry);
    }
    saveHistoryList(list);
  }

  function deleteHistoryEntry(id) {
    saveHistoryList(
      loadHistory().filter(function (e) {
        return e.id !== id;
      })
    );
  }

  function clearHistory() {
    try {
      localStorage.removeItem(HISTORY_KEY);
    } catch (e) {
      /* ignore */
    }
  }

  global.RoastHistory = {
    HISTORY_KEY: HISTORY_KEY,
    MAX_HISTORY: MAX_HISTORY,
    buildHistoryEntry: buildHistoryEntry,
    loadHistory: loadHistory,
    saveHistoryList: saveHistoryList,
    upsertHistoryEntry: upsertHistoryEntry,
    deleteHistoryEntry: deleteHistoryEntry,
    clearHistory: clearHistory,
  };
})(window);
