window.apiFetch = (url, opts = {}) => {
  const headers = { ...opts.headers };
  // Nur bei ngrok nötig — sonst schlägt CORS-Preflight gegen API Gateway fehl
  if (/ngrok/i.test(String(url))) {
    headers["ngrok-skip-browser-warning"] = "true";
  }
  return fetch(url, { ...opts, headers });
};

window.AppLoading = (function () {
  let count = 0;
  const el = () => document.getElementById("app-loading");
  return {
    show() {
      count += 1;
      const node = el();
      if (node) node.hidden = false;
    },
    hide() {
      count = Math.max(0, count - 1);
      const node = el();
      if (node) node.hidden = count === 0;
    },
    async wrap(fn) {
      this.show();
      try {
        return await fn();
      } finally {
        this.hide();
      }
    },
  };
})();
