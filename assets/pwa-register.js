if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      /* 注册失败时静默忽略，站点仍可正常使用 */
    });
  });
}