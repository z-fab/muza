document.documentElement.classList.add("js");

// The video: a closer cut on the phone, a button to stop it, and still for who asks for less motion.
(function () {
  var video = document.querySelector("video");
  var button = document.querySelector(".play");
  if (window.matchMedia("(max-width: 640px)").matches) {
    video.poster = "media/hero-small.jpg";
    video.width = 1000; video.height = 948;
    video.src = "media/hero-small.mp4";
  }
  function show() {
    button.classList.toggle("is-paused", video.paused);
    button.setAttribute("aria-label", video.paused ? "Play the video" : "Pause the video");
  }
  video.addEventListener("play", show);
  video.addEventListener("pause", show);
  button.addEventListener("click", function () { if (video.paused) video.play(); else video.pause(); });
  button.hidden = false;
  show();
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    var started = video.play();
    if (started) started.catch(show);
  }
})();

// The agents, in tabs.
(function () {
  var list = document.querySelector(".tabs");
  var tabs = Array.prototype.slice.call(list.children);
  function pick(tab) {
    tabs.forEach(function (t) {
      var on = t === tab;
      t.setAttribute("aria-selected", on);
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
    });
  }
  tabs.forEach(function (tab, i) {
    document.getElementById(tab.getAttribute("aria-controls")).setAttribute("role", "tabpanel");
    tab.addEventListener("click", function () { pick(tab); });
    tab.addEventListener("keydown", function (e) {
      var step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!step) return;
      var next = tabs[(i + step + tabs.length) % tabs.length];
      pick(next); next.focus();
    });
  });
  list.hidden = false;
  pick(tabs[0]);
})();

document.querySelectorAll(".copy").forEach(function (button) {
  button.hidden = false;
  button.addEventListener("click", function () {
    var code = button.parentNode.querySelector("code");
    function say(text) { button.textContent = text; setTimeout(function () { button.textContent = "Copy"; }, 1800); }
    function byHand() {
      var sel = getSelection(), range = document.createRange(), ok = false;
      range.selectNodeContents(code); sel.removeAllRanges(); sel.addRange(range);
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      if (ok) sel.removeAllRanges();
      say(ok ? "Copied" : "Press ⌘C");
    }
    if (navigator.clipboard) navigator.clipboard.writeText(code.textContent).then(function () { say("Copied"); }, byHand); else byHand();
  });
});
