// The editorial preview works without JavaScript or X. Load X only on request.
let widgets;
function loadWidgets() {
  if (!widgets) {
    widgets = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://platform.twitter.com/widgets.js";
      script.async = true;
      const timeout = setTimeout(() => reject(new Error("X widgets timed out")), 8000);
      script.onload = () => {
        if (window.twttr?.ready) window.twttr.ready((api) => {
          clearTimeout(timeout);
          resolve(api);
        });
        else { clearTimeout(timeout); reject(new Error("X widgets unavailable")); }
      };
      script.onerror = () => { clearTimeout(timeout); reject(new Error("X widgets unavailable")); };
      document.head.append(script);
    });
  }
  return widgets;
}
document.querySelectorAll("[data-x-post]").forEach((button) => {
  button.hidden = false;
  button.addEventListener("click", async () => {
    const target = button.closest(".x-post-card").querySelector(".x-post-live");
    button.disabled = true;
    target.textContent = "正在加载 X 原帖…";
    try {
      const api = await loadWidgets();
      target.textContent = "";
      const embed = await Promise.race([
        api.widgets.createTweet(button.dataset.xPost, target, {
          dnt: true,
          conversation: "none",
          theme: document.documentElement.dataset.theme === "light" ? "light" : "dark"
        }),
        new Promise((_, reject) => setTimeout(() => reject(new Error("X post timed out")), 8000))
      ]);
      if (!embed) throw new Error("X post unavailable");
      button.hidden = true;
    } catch {
      target.textContent = "暂时无法在此加载，请点「在 X 查看」。";
      button.disabled = false;
    }
  });
});
