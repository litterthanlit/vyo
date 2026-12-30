(() => {
  "use strict";

  /* Copy buttons: the clipboard API, then a hidden textarea, then select the command so it can be copied by hand. */
  const oldCopy = (text) => {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;top:0;left:0;opacity:0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (_) {}
    ta.remove();
    return ok;
  };
  document.querySelectorAll(".copy").forEach((btn) => {
    const label = btn.querySelector(".copy-label");
    let timer;
    btn.addEventListener("click", async () => {
      let ok = false;
      try { await navigator.clipboard.writeText(btn.dataset.copy); ok = true; } catch (_) { ok = oldCopy(btn.dataset.copy); btn.focus(); }
      if (!ok) getSelection().selectAllChildren(btn.parentElement.querySelector("code"));
      label.textContent = ok ? "Copied" : "Selected";
      btn.toggleAttribute("data-done", ok);
      clearTimeout(timer);
      timer = setTimeout(() => { label.textContent = "Copy"; btn.removeAttribute("data-done"); }, 1800);
    });
  });

  /* How to read one: point at a rule, or press it, to light up what it is about. */
  const crop = document.querySelector(".crop");
  const rules = [...document.querySelectorAll("[data-rule]")];
  let held = null;
  const light = (rule) => (rule ? crop.setAttribute("data-show", rule) : crop.removeAttribute("data-show"));
  rules.forEach((li) => {
    const h3 = li.querySelector("h3");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.setAttribute("aria-pressed", "false");
    btn.append(...h3.childNodes);
    h3.append(btn);
    btn.addEventListener("click", () => {
      held = held === li.dataset.rule ? null : li.dataset.rule;
      rules.forEach((r) => r.querySelector("button").setAttribute("aria-pressed", String(r.dataset.rule === held)));
      light(held);
    });
    li.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") light(li.dataset.rule); });
    li.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") light(held); });
  });

  /* Lightbox: a modal <dialog>, so focus stays inside and Esc closes. Arrows step. Without it, the links open the image. */
  const lb = document.getElementById("lightbox");
  if (typeof lb.showModal === "function") {
    const [img, cap, link, count] = ["lb-img", "lb-cap", "lb-link", "lb-count"].map((id) => document.getElementById(id));
    let list = [];
    let at = 0;
    const show = (i) => {
      at = (i + list.length) % list.length;
      const a = list[at];
      img.removeAttribute("src");
      img.width = a.dataset.w;
      img.height = a.dataset.h;
      img.alt = a.querySelector("img").alt;
      img.src = a.href;
      cap.textContent = a.dataset.caption;
      link.hidden = !a.dataset.link;
      if (a.dataset.link) { link.href = a.dataset.link; link.textContent = a.dataset.linkText; }
      count.textContent = `${at + 1} of ${list.length}`;
      new Image().src = list[(at + 1) % list.length].href;
    };
    document.querySelectorAll(".shot").forEach((a) => {
      a.setAttribute("aria-haspopup", "dialog");
      a.addEventListener("click", (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        list = [...a.closest("ul").querySelectorAll(".shot")];
        show(list.indexOf(a));
        lb.showModal();
        lb.querySelector('[data-lb="close"]').focus();
      });
    });
    lb.addEventListener("click", (e) => {
      const act = e.target.closest("[data-lb]")?.dataset.lb;
      if (act === "prev") show(at - 1);
      else if (act === "next") show(at + 1);
      else if (act === "close" || e.target.matches(".lb, .lb-in, .lb-fig")) lb.close();
    });
    lb.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      e.preventDefault();
      show(at + (e.key === "ArrowRight" ? 1 : -1));
    });
    lb.addEventListener("close", () => {
      img.removeAttribute("src");
      list[at]?.focus();
    });
  }

  /* Star count: one GitHub API read, kept for the session. Nothing shows at zero or on failure. */
  const star = document.querySelector("[data-star]");
  const showStars = (n) => {
    if (!(n > 0)) return;
    star.querySelector("[data-star-n]").textContent = n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, "")}k` : n;
    star.setAttribute("aria-label", `Star litterthanlit/vyo on GitHub, ${n} ${n === 1 ? "star" : "stars"}`);
  };
  let kept = null;
  try { kept = sessionStorage.getItem("vyo-stars"); } catch (_) {}
  if (kept !== null) showStars(+kept);
  else {
    fetch("https://api.github.com/repos/litterthanlit/vyo", { headers: { Accept: "application/vnd.github+json" } })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(({ stargazers_count: n }) => {
        if (!Number.isInteger(n)) return;
        try { sessionStorage.setItem("vyo-stars", n); } catch (_) {}
        showStars(n);
      })
      .catch(() => {});
  }
})();
