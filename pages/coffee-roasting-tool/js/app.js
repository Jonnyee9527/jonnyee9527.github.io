(function () {
  "use strict";

  /* 基础工具与历史存储已拆到 js/utils.js、js/history.js，这里取别名供下方代码使用。 */
  const formatTime = window.RoastUtils.formatTime;
  const formatDateTime = window.RoastUtils.formatDateTime;
  const roastLevelFromR = window.RoastUtils.roastLevelFromR;
  const buildHistoryEntry = window.RoastHistory.buildHistoryEntry;
  const loadHistory = window.RoastHistory.loadHistory;
  const upsertHistoryEntry = window.RoastHistory.upsertHistoryEntry;
  const deleteHistoryEntry = window.RoastHistory.deleteHistoryEntry;
  const clearHistory = window.RoastHistory.clearHistory;

  const SESSION_KEY = "coffee-roast-session-v1";

  const viewRecord = document.getElementById("viewRecord");
  const viewHistory = document.getElementById("viewHistory");
  const navBack = document.getElementById("navBack");
  const navHistory = document.getElementById("navHistory");
  const btnClearAll = document.getElementById("btnClearAll");
  const historyMount = document.getElementById("historyMount");

  function showRecordView() {
    viewRecord.hidden = false;
    viewHistory.hidden = true;
    navBack.hidden = true;
    navHistory.hidden = false;
    btnClearAll.hidden = true;
    document.title = "咖啡烘焙记录";
  }

  function showHistoryView() {
    viewRecord.hidden = true;
    viewHistory.hidden = false;
    navBack.hidden = false;
    navHistory.hidden = true;
    renderHistory();
    document.title = "烘焙历史记录";
  }

  function markLine(label, ms) {
    if (ms == null) return label + " —";
    return label + " " + formatTime(ms);
  }

  function renderHistoryRecord(entry) {
    const degree = entry.roastR != null ? entry.roastR : "—";
    const level =
      entry.roastLevel != null
        ? '<span class="level">' + entry.roastLevel + "</span>"
        : '<span class="level">未算出烘焙度</span>';
    const m = entry.marks || {};
    return (
      '<li class="record" data-id="' +
      entry.id +
      '">' +
      '<div class="record-head">' +
      "<div>" +
      '<time datetime="' +
      new Date(entry.endedAt).toISOString() +
      '">' +
      formatDateTime(entry.endedAt) +
      "</time>" +
      '<div class="record-main"><span class="degree">' +
      degree +
      "</span>" +
      level +
      "</div>" +
      '<div class="record-row">总时长 ' +
      formatTime(entry.elapsedMs) +
      " · 生豆 " +
      (entry.green || "—") +
      "g → 熟豆 " +
      (entry.roasted || "—") +
      "g · 含水率 " +
      (entry.moisture || "—") +
      "%</div>" +
      '<div class="record-row">总失重 ' +
      (entry.wlPct || "—") +
      "% · 干物质损失 " +
      (entry.dmlPct || "—") +
      "%</div>" +
      "</div>" +
      '<button type="button" class="btn-delete" data-delete="' +
      entry.id +
      '">删除</button>' +
      "</div>" +
      '<div class="record-marks">' +
      markLine("转黄", m.yellow) +
      " · " +
      markLine("一爆", m.first) +
      " · " +
      markLine("二爆", m.second) +
      "</div>" +
      "</li>"
    );
  }

  function renderHistory() {
    const list = loadHistory();
    btnClearAll.hidden = list.length === 0;
    if (list.length === 0) {
      historyMount.innerHTML =
        '<div class="empty-history">暂无记录。<button type="button" class="nav-tab" data-goto-record>去记录一锅烘焙</button></div>';
      return;
    }
    historyMount.innerHTML =
      '<ul class="record-list">' +
      list.map(renderHistoryRecord).join("") +
      "</ul>";
  }

  function goRecord() {
    if (location.hash) {
      history.replaceState(null, "", location.pathname + location.search);
    }
    showRecordView();
  }

  navHistory.addEventListener("click", function () {
    location.hash = "#history";
  });
  navBack.addEventListener("click", goRecord);
  btnClearAll.addEventListener("click", function () {
    if (!confirm("确定清空全部历史记录？")) return;
    clearHistory();
    renderHistory();
  });

  viewHistory.addEventListener("click", function (e) {
    if (e.target.closest("[data-goto-record]")) {
      goRecord();
      return;
    }
    const del = e.target.closest("[data-delete]");
    if (!del) return;
    const id = del.getAttribute("data-delete");
    if (!confirm("删除这条历史记录？")) return;
    deleteHistoryEntry(id);
    renderHistory();
  });

  if (location.hash === "#history") {
    showHistoryView();
  } else {
    showRecordView();
  }

  window.addEventListener("hashchange", function () {
    if (location.hash === "#history") {
      showHistoryView();
    } else {
      showRecordView();
    }
  });

  const timerDisplay = document.getElementById("timerDisplay");
  const btnStart = document.getElementById("btnStart");
  const btnEnd = document.getElementById("btnEnd");
  const btnReset = document.getElementById("btnReset");
  const markYellow = document.getElementById("markYellow");
  const markFirst = document.getElementById("markFirst");
  const markSecond = document.getElementById("markSecond");
  const timeYellow = document.getElementById("timeYellow");
  const timeFirst = document.getElementById("timeFirst");
  const timeSecond = document.getElementById("timeSecond");
  const timeline = document.getElementById("timeline");
  const timelineHint = document.getElementById("timelineHint");
  const devTimes = document.getElementById("devTimes");
  const greenWeight = document.getElementById("greenWeight");
  const roastedWeight = document.getElementById("roastedWeight");
  const moistureInput = document.getElementById("moisture");
  const roastR = document.getElementById("roastR");
  const roastLevel = document.getElementById("roastLevel");
  const roastMeta = document.getElementById("roastMeta");

  let elapsedMs = 0;
  let running = false;
  let tickInterval = null;
  let runStartWall = null;
  let wakeLock = null;

  async function requestWakeLock() {
    if (!running || !("wakeLock" in navigator)) return;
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

  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") {
      requestWakeLock();
    }
  });

  const marks = {
    yellow: null,
    first: null,
    second: null,
  };

  let historyRecordId = null;

  function isSessionEnded() {
    return !running && elapsedMs > 0;
  }

  function syncHistory() {
    if (!historyRecordId || !isSessionEnded()) return;
    const entry = buildHistoryEntry({
      id: historyRecordId,
      endedAt: Date.now(),
      elapsedMs: elapsedMs,
      marks: marks,
      green: greenWeight.value,
      roasted: roastedWeight.value,
      moisture: moistureInput.value,
    });
    upsertHistoryEntry(entry);
  }

  function currentElapsed() {
    if (running && runStartWall !== null) {
      return elapsedMs + (Date.now() - runStartWall);
    }
    return elapsedMs;
  }

  function updateDisplay() {
    timerDisplay.textContent = formatTime(currentElapsed());
  }

  function setMarkButtonsEnabled(enabled) {
    markYellow.disabled = !enabled || marks.yellow !== null;
    markFirst.disabled = !enabled || marks.first !== null;
    markSecond.disabled = !enabled || marks.second !== null;
  }

  function syncControls() {
    btnStart.disabled = running || elapsedMs > 0;
    btnEnd.disabled = !running;
  }

  function renderTimeline() {
    const items = [];
    const order = [
      ["yellow", "转黄", marks.yellow],
      ["first", "一爆", marks.first],
      ["second", "二爆", marks.second],
    ];
    order.forEach(function (row) {
      if (row[2] !== null) {
        items.push(
          '<li><span>' +
            row[1] +
            '</span><span>' +
            formatTime(row[2]) +
            "</span></li>"
        );
      }
    });
    if (items.length === 0) {
      timelineHint.hidden = false;
      timeline.innerHTML = "";
      timeline.appendChild(timelineHint);
    } else {
      timelineHint.hidden = true;
      timeline.innerHTML = items.join("");
    }
    renderDevTimes();
  }

  function renderDevTimes() {
    const y = marks.yellow;
    const f = marks.first;
    const s = marks.second;
    const total = currentElapsed();
    if (y === null && f === null && s === null) {
      devTimes.hidden = true;
      devTimes.innerHTML = "";
      return;
    }
    const chips = [];
    if (y !== null && f !== null) {
      chips.push(chip("一爆 − 转黄", f - y));
    }
    if (f !== null) {
      chips.push(chip("发展时间 (一爆后)", total - f));
      if (total > 0) {
        const ratio = ((total - f) / total) * 100;
        chips.push(
          chip("发展率", null, ratio.toFixed(1) + "%")
        );
      }
    }
    if (f !== null && s !== null) {
      chips.push(chip("二爆 − 一爆", s - f));
    }
    devTimes.innerHTML = chips.join("");
    devTimes.hidden = chips.length === 0;
  }

  function chip(label, ms, textOverride) {
    const val =
      textOverride !== undefined ? textOverride : formatTime(Math.max(0, ms));
    return (
      '<div class="dev-chip">' +
      label +
      '<strong>' +
      val +
      "</strong></div>"
    );
  }

  function applyMark(key, btn, timeEl) {
    const t = currentElapsed();
    marks[key] = t;
    timeEl.textContent = formatTime(t);
    btn.classList.add("marked");
    btn.disabled = true;
    renderTimeline();
    updateRoastCalc();
    persist();
  }

  function updateRoastCalc() {
    const g = parseFloat(greenWeight.value);
    const roasted = parseFloat(roastedWeight.value);
    const moisturePct = parseFloat(moistureInput.value);

    function showEmpty(msg) {
      roastR.textContent = "—";
      roastLevel.textContent = msg;
      roastMeta.textContent = "";
    }

    if (!Number.isFinite(g) || g <= 0 || !Number.isFinite(roasted)) {
      showEmpty("请先填写生豆与熟豆重量");
      return;
    }
    if (!Number.isFinite(moisturePct) || moisturePct < 0 || moisturePct >= 100) {
      showEmpty("请填写生豆含水率");
      return;
    }

    const WL = (g - roasted) / g;
    if (WL < 0) {
      showEmpty("数据异常：熟豆重于生豆");
      return;
    }

    const mc = moisturePct / 100;
    const denom = 1 - mc;
    if (denom <= 0) {
      showEmpty("含水率过高，无法算干物质损失率");
      return;
    }

    const DML = (WL - mc) / denom;
    const wlPct = (WL * 100).toFixed(2);
    const dmlPct = (DML * 100).toFixed(2);
    const metaBase =
      "总失重 " + wlPct + "% · 干物质损失 " + dmlPct + "%";

    if (marks.first === null) {
      roastR.textContent = "—";
      roastLevel.textContent = "标记「一爆」后得出烘焙度";
      roastMeta.textContent = metaBase;
      syncHistory();
      persist();
      return;
    }

    const FT = marks.first / 60000;
    const R = DML * 10 + FT * 0.15;
    const ftLabel = formatTime(marks.first) + "（" + FT.toFixed(2) + " 分）";

    roastR.textContent = R.toFixed(2);
    roastLevel.textContent = roastLevelFromR(R);
    roastMeta.textContent = metaBase + " · 一爆 " + ftLabel;
    syncHistory();
    persist();
  }

  function persist() {
    try {
      const data = {
        elapsedMs: currentElapsed(),
        running: running,
        runStartWall: running ? runStartWall : null,
        marks: marks,
        green: greenWeight.value,
        roasted: roastedWeight.value,
        moisture: moistureInput.value,
        historyRecordId: historyRecordId,
      };
      localStorage.setItem(SESSION_KEY, JSON.stringify(data));
    } catch (e) {
      /* ignore */
    }
  }

  function restore() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (data.green) greenWeight.value = data.green;
      if (data.roasted) roastedWeight.value = data.roasted;
      if (data.moisture != null && data.moisture !== "") {
        moistureInput.value = data.moisture;
      }
      if (data.historyRecordId) {
        historyRecordId = data.historyRecordId;
      }
      if (data.marks) {
        Object.assign(marks, data.marks);
        if (marks.yellow !== null) {
          timeYellow.textContent = formatTime(marks.yellow);
          markYellow.classList.add("marked");
        }
        if (marks.first !== null) {
          timeFirst.textContent = formatTime(marks.first);
          markFirst.classList.add("marked");
        }
        if (marks.second !== null) {
          timeSecond.textContent = formatTime(marks.second);
          markSecond.classList.add("marked");
        }
      }
      if (data.running && data.runStartWall) {
        elapsedMs =
          (data.elapsedMs || 0) + (Date.now() - data.runStartWall);
        startTick(false);
      } else {
        elapsedMs = data.elapsedMs || 0;
        updateDisplay();
        syncControls();
        setMarkButtonsEnabled(false);
      }
      if (
        !data.running &&
        (data.elapsedMs || 0) > 0 &&
        !historyRecordId
      ) {
        historyRecordId = String(Date.now());
      }
      renderTimeline();
      updateRoastCalc();
      if (isSessionEnded() && historyRecordId) {
        syncHistory();
        persist();
      }
    } catch (e) {
      /* ignore */
    }
  }

  function startTick(fromUser) {
    if (running || elapsedMs > 0) return;
    running = true;
    runStartWall = Date.now();
    timerDisplay.classList.add("running");
    syncControls();
    setMarkButtonsEnabled(true);
    tickInterval = setInterval(function () {
      updateDisplay();
      if (marks.first !== null) renderDevTimes();
    }, 200);
    requestWakeLock();
    if (fromUser) persist();
  }

  function endRoast() {
    if (!running) return;
    elapsedMs = currentElapsed();
    running = false;
    runStartWall = null;
    releaseWakeLock();
    clearInterval(tickInterval);
    tickInterval = null;
    timerDisplay.classList.remove("running");
    updateDisplay();
    setMarkButtonsEnabled(false);
    renderDevTimes();
    syncControls();
    if (!historyRecordId) {
      historyRecordId = String(Date.now());
    }
    syncHistory();
    persist();
  }

  function resetAll() {
    if (
      (currentElapsed() > 0 ||
        greenWeight.value ||
        roastedWeight.value ||
        moistureInput.value) &&
      !confirm("确定重置计时、阶段标记与重量/含水率？")
    ) {
      return;
    }
    running = false;
    runStartWall = null;
    releaseWakeLock();
    clearInterval(tickInterval);
    tickInterval = null;
    timerDisplay.classList.remove("running");
    elapsedMs = 0;
    historyRecordId = null;
    marks.yellow = marks.first = marks.second = null;
    greenWeight.value = "";
    roastedWeight.value = "";
    moistureInput.value = "";
    [timeYellow, timeFirst, timeSecond].forEach(function (el) {
      el.textContent = "—";
    });
    [markYellow, markFirst, markSecond].forEach(function (b) {
      b.classList.remove("marked");
    });
    updateDisplay();
    setMarkButtonsEnabled(false);
    syncControls();
    renderTimeline();
    updateRoastCalc();
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch (e) {
      /* ignore */
    }
  }

  btnStart.addEventListener("click", function () {
    startTick(true);
  });
  btnEnd.addEventListener("click", endRoast);
  btnReset.addEventListener("click", resetAll);

  markYellow.addEventListener("click", function () {
    applyMark("yellow", markYellow, timeYellow);
  });
  markFirst.addEventListener("click", function () {
    applyMark("first", markFirst, timeFirst);
  });
  markSecond.addEventListener("click", function () {
    applyMark("second", markSecond, timeSecond);
  });

  greenWeight.addEventListener("input", updateRoastCalc);
  roastedWeight.addEventListener("input", updateRoastCalc);
  moistureInput.addEventListener("input", updateRoastCalc);

  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden") {
      persist();
    } else if (running) {
      updateDisplay();
    }
  });

  window.addEventListener("pagehide", persist);

  restore();
  updateDisplay();
  syncControls();
  setMarkButtonsEnabled(running);
})();
