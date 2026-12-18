// Wakes the speech server as soon as the page opens.
// The server runs on Render's free plan, which sleeps after ~15 minutes
// without traffic and takes up to about a minute to wake up.
(function () {
  const BASE_URL = "https://voice-text-studio-api.onrender.com";
  const HEALTH_URL = BASE_URL + "/health";
  const RETRY_EVERY_MS = 5000;
  const GIVE_UP_AFTER_MS = 90000;
  const KEEP_AWAKE_EVERY_MS = 10 * 60 * 1000; // only while the tab is visible

  let state = "waking"; // waking | ready | down
  const statusEl = () => document.getElementById("tts-status");

  function show(text) {
    const el = statusEl();
    // Do not overwrite a message from a generation that is in progress.
    const btn = document.getElementById("gen-btn");
    if (el && !(btn && btn.disabled)) el.textContent = text;
  }

  async function ping(timeoutMs) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(HEALTH_URL, { cache: "no-store", signal: ctrl.signal });
      return res.ok;
    } catch (e) {
      return false;
    } finally {
      clearTimeout(timer);
    }
  }

  async function wake() {
    const started = Date.now();
    state = "waking";
    show("⏳ جاري تشغيل خادم الصوت... قد يستغرق ذلك حتى دقيقة عند أول استخدام.");
    while (Date.now() - started < GIVE_UP_AFTER_MS) {
      if (await ping(20000)) {
        state = "ready";
        show("✅ خادم الصوت جاهز. اكتب النص ثم اضغط «توليد الصوت».");
        return true;
      }
      await new Promise((r) => setTimeout(r, RETRY_EVERY_MS));
    }
    state = "down";
    show("⚠️ خادم الصوت لا يستجيب حالياً. يمكنك استخدام «نطق سريع بالمتصفح» أو إعادة المحاولة لاحقاً.");
    return false;
  }

  // Turns a failed generation into a message a user can act on.
  window.studioExplainError = function (err) {
    if (err instanceof TypeError) {
      // fetch() itself failed: no answer from the server at all.
      if (!navigator.onLine) return "لا يوجد اتصال بالإنترنت. تحقق من الاتصال ثم أعد المحاولة.";
      if (state !== "ready") {
        wake();
        return "الخادم المجاني ما زال يستيقظ بعد فترة خمول. انتظر دقيقة ثم أعد المحاولة، أو استخدم «نطق سريع بالمتصفح».";
      }
      return "تعذر الوصول إلى خادم الصوت. أعد المحاولة بعد قليل، أو استخدم «نطق سريع بالمتصفح».";
    }
    // The server answered with an explanation (detail): show it as is.
    return (err && err.message) || "حدث خطأ غير معروف. أعد المحاولة.";
  };

  window.studioServerState = () => state;

  setInterval(() => {
    if (document.visibilityState === "visible") ping(20000).then((ok) => { if (ok) state = "ready"; });
  }, KEEP_AWAKE_EVERY_MS);

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", wake);
  } else {
    wake();
  }
})();
