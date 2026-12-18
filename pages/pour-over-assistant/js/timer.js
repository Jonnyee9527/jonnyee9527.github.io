/*
 * 手冲计时器：只负责计时状态（开始 / 暂停 / 继续 / 重置）、屏幕常亮和段落切换震动。
 * 当前进行到哪一段、下一段提示等显示逻辑留在 app.js，通过 onUpdate 回调驱动。
 * 依赖：window.PourOverTimer = { createBrewTimer(deps) }
 */
(function (global) {
  "use strict";

  function createBrewTimer(deps) {
    var btnStartPause = deps.btnStartPause;
    var getStages = deps.getStages;
    var isValid = deps.isValid;
    var onUpdate = deps.onUpdate;

    var timerState = "idle"; // idle | running | paused
    var accumulatedMs = 0;
    var runStartedAt = null;
    var tickInterval = null;
    var wakeLock = null;
    var lastStageIdx = -2;

    function getState() {
      return timerState;
    }

    function elapsedMsNow() {
      if (timerState === "running" && runStartedAt != null) {
        return accumulatedMs + (Date.now() - runStartedAt);
      }
      return accumulatedMs;
    }

    function currentStageIndex(elapsedSec) {
      var idx = -1;
      var stages = getStages() || [];
      stages.forEach(function (s, i) {
        if (s.time <= elapsedSec + 1e-9) idx = i;
      });
      return idx;
    }

    async function requestWakeLock() {
      if (timerState !== "running" || !("wakeLock" in navigator)) return;
      try {
        wakeLock = await navigator.wakeLock.request("screen");
        wakeLock.addEventListener("release", function () {
          wakeLock = null;
        });
      } catch (e) {
        /* 低电量、页面不可见或不支持时忽略 */
      }
    }

    async function releaseWakeLock() {
      if (!wakeLock) return;
      try {
        await wakeLock.release();
      } catch (e) {
        /* ignore */
      }
      wakeLock = null;
    }

    function startTicking() {
      if (tickInterval != null) return;
      tickInterval = setInterval(tick, 200);
    }

    function stopTicking() {
      if (tickInterval == null) return;
      clearInterval(tickInterval);
      tickInterval = null;
    }

    function updateStartButtonState() {
      var stages = getStages() || [];
      var canStart = isValid() && stages.length > 0;
      btnStartPause.disabled = timerState !== "running" && !canStart;
    }

    function tick() {
      var idx = currentStageIndex(elapsedMsNow() / 1000);
      if (
        timerState === "running" &&
        lastStageIdx >= 0 &&
        idx !== lastStageIdx &&
        idx >= 0 &&
        "vibrate" in navigator
      ) {
        try {
          navigator.vibrate(90);
        } catch (e) {
          /* ignore */
        }
      }
      lastStageIdx = idx;
      onUpdate();
    }

    function toggleStartPause() {
      if (timerState === "running") {
        accumulatedMs = elapsedMsNow();
        runStartedAt = null;
        timerState = "paused";
        stopTicking();
        releaseWakeLock();
        btnStartPause.textContent = "继续冲煮";
        onUpdate();
        return;
      }

      var stages = getStages() || [];
      if (!isValid() || stages.length === 0) return;

      timerState = "running";
      runStartedAt = Date.now();
      lastStageIdx = -2;
      btnStartPause.textContent = "暂停";
      startTicking();
      requestWakeLock();
      tick();
    }

    function reset() {
      timerState = "idle";
      accumulatedMs = 0;
      runStartedAt = null;
      lastStageIdx = -2;
      stopTicking();
      releaseWakeLock();
      btnStartPause.textContent = "开始冲煮";
      onUpdate();
      updateStartButtonState();
    }

    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible") {
        if (timerState === "running") {
          requestWakeLock();
          tick();
        }
      } else if (timerState === "running") {
        onUpdate();
      }
    });

    return {
      getState: getState,
      elapsedMsNow: elapsedMsNow,
      toggleStartPause: toggleStartPause,
      reset: reset,
      updateStartButtonState: updateStartButtonState,
    };
  }

  global.PourOverTimer = {
    createBrewTimer: createBrewTimer,
  };
})(window);
