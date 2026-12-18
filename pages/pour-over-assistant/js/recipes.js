/*
 * 内置冲煮配方：预设名称、参考时长，以及一刀流 / 三段式 / 四六法
 * 按总水量拆成时间点 + 累计水量的计算（纯计算，不操作 DOM）。
 * 对外暴露 window.PourOverRecipes。
 */
(function (global) {
  "use strict";

  var PRESET_NAMES = {
    "one-pour": "一刀流",
    "three-pour": "三段式",
    "four-six": "四六法",
  };

  var DURATION_NOTES = {
    "one-pour": "参考总时长：闷蒸 30 秒后开始主注，约在 1:45 注至目标水量，自然滴落至 2:30–3:00。",
    "three-pour": "参考总时长：第三段在 1:30 开始注水，注完后自然滴落至 2:30–3:00。",
    "four-six":
      "参考总时长：最后一注在 2:15 开始，滴落至 3:00–3:30。按四六法概念，前 40% 决定甜度，后 60% 决定强度与口感走向。",
  };


  /* ---------- 预设配方 ---------- */

  function stagesFromCumulative(total, points) {
    var prevCum = 0;
    return points.map(function (p, i) {
      var cum = i === points.length - 1 ? total : Math.round(p.cum);
      if (cum < prevCum) cum = prevCum;
      var added = cum - prevCum;
      prevCum = cum;
      return {
        name: p.name,
        time: p.time,
        added: added,
        cumulative: cum,
        note: p.note || "",
      };
    });
  }

  function buildPresetStages(method, dose, total) {
    if (dose == null || total == null) return [];
    var bloom = Math.max(1, Math.round(dose * 2));

    if (method === "one-pour") {
      return stagesFromCumulative(total, [
        { name: "闷蒸", time: 0, cum: bloom, note: "注入 2 倍于粉量的水，轻轻晃匀，等待 30 秒。" },
        {
          name: "一刀流主注",
          time: 30,
          cum: total,
          note: "慢速绕小圈持续注水，在 1:30–1:45 之间注至目标水量，不要中断。",
        },
      ]);
    }

    if (method === "four-six") {
      return stagesFromCumulative(total, [
        { name: "第一注", time: 0, cum: total * 0.2, note: "前 40% 的一半，兼作闷蒸；注后等待至 0:45。" },
        { name: "第二注", time: 45, cum: total * 0.4, note: "补足前 40%；注后等待至 1:15。" },
        { name: "第三注", time: 75, cum: total * 0.6, note: "后 60% 的第一注；注后等待 30 秒。" },
        { name: "第四注", time: 105, cum: total * 0.8, note: "后 60% 的第二注；注后等待 30 秒。" },
        { name: "第五注", time: 135, cum: total, note: "后 60% 的最后一注；注完后自然滴落至 3:00–3:30。" },
      ]);
    }

    // three-pour（默认）
    return stagesFromCumulative(total, [
      { name: "闷蒸", time: 0, cum: bloom, note: "注入 2 倍于粉量的水，轻轻晃匀，等待 30 秒。" },
      { name: "第一段主注", time: 30, cum: total * 0.55, note: "注至总水量的 55%，约 15 秒内注完。" },
      { name: "第二段主注", time: 60, cum: total * 0.8, note: "注至总水量的 80%，水流可略放慢。" },
      { name: "第三段主注", time: 90, cum: total, note: "注至目标水量，注完后继续滴落。" },
    ]);
  }


  global.PourOverRecipes = {
    PRESET_NAMES: PRESET_NAMES,
    DURATION_NOTES: DURATION_NOTES,
    buildPresetStages: buildPresetStages,
  };
})(window);
