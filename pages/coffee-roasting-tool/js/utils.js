/*
 * 基础工具：纯函数（时间/日期格式化、烘焙度计算），不操作 DOM。
 * 对外暴露 window.RoastUtils，需在其他脚本之前加载。
 */
(function (global) {
  "use strict";

  function formatTime(ms) {
    if (ms == null || !Number.isFinite(ms)) return "—";
    const totalSec = Math.floor(ms / 1000);
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    if (h > 0) {
      return (
        String(h) +
        ":" +
        String(m).padStart(2, "0") +
        ":" +
        String(s).padStart(2, "0")
      );
    }
    return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
  }

  function formatDateTime(ts) {
    try {
      return new Date(ts).toLocaleString("zh-CN", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch (e) {
      return "";
    }
  }

  function roastLevelFromR(R) {
    if (!Number.isFinite(R)) return null;
    if (R < 1.3) return "浅烘";
    if (R > 1.6) return "深烘";
    return "中烘";
  }

  function computeRoastMetrics(green, roasted, moisturePct, firstCrackMs) {
    const g = parseFloat(green);
    const r = parseFloat(roasted);
    const mPct = parseFloat(moisturePct);
    if (!Number.isFinite(g) || g <= 0 || !Number.isFinite(r)) {
      return null;
    }
    if (!Number.isFinite(mPct) || mPct < 0 || mPct >= 100) {
      return null;
    }
    const WL = (g - r) / g;
    if (WL < 0) return null;
    const mc = mPct / 100;
    const denom = 1 - mc;
    if (denom <= 0) return null;
    const DML = (WL - mc) / denom;
    const base = {
      wlPct: (WL * 100).toFixed(2),
      dmlPct: (DML * 100).toFixed(2),
      roastR: null,
      roastLevel: null,
    };
    if (firstCrackMs == null || !Number.isFinite(firstCrackMs)) {
      return base;
    }
    const FT = firstCrackMs / 60000;
    const R = DML * 10 + FT * 0.15;
    base.roastR = R.toFixed(2);
    base.roastLevel = roastLevelFromR(R);
    return base;
  }

  global.RoastUtils = {
    formatTime: formatTime,
    formatDateTime: formatDateTime,
    roastLevelFromR: roastLevelFromR,
    computeRoastMetrics: computeRoastMetrics,
  };
})(window);
