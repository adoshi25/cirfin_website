/* Shared site behaviour: scroll reveal + mobile nav */
document.addEventListener("DOMContentLoaded", () => {
  const els = document.querySelectorAll("[data-reveal]");
  if ("IntersectionObserver" in window) {
    const obs = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add("in");
          obs.unobserve(e.target);
        }
      });
    }, { threshold: 0.12 });
    els.forEach((el) => obs.observe(el));
  } else {
    els.forEach((el) => el.classList.add("in"));
  }

  const toggle = document.querySelector(".navmenu-toggle");
  const nav = document.querySelector("nav.main");
  if (toggle && nav) {
    toggle.addEventListener("click", () => {
      nav.classList.toggle("open");
    });
  }

  /* ---- Theme toggle (dark / light) ---- */
  (function () {
    const root = document.documentElement;
    const STORAGE_KEY = "cirfin-theme";

    function syncIcons() {
      const isLight = root.getAttribute("data-theme") === "light";
      document.querySelectorAll(".theme-toggle").forEach((btn) => {
        btn.innerHTML = isLight ? "&#9789;" : "&#9728;";
        const label = isLight ? "Switch to dark mode" : "Switch to light mode";
        btn.setAttribute("aria-label", label);
        btn.setAttribute("title", label);
      });
    }
    syncIcons();

    document.querySelectorAll(".theme-toggle").forEach((btn) => {
      btn.addEventListener("click", () => {
        const isLight = root.getAttribute("data-theme") === "light";
        if (isLight) {
          root.removeAttribute("data-theme");
        } else {
          root.setAttribute("data-theme", "light");
        }
        try { localStorage.setItem(STORAGE_KEY, isLight ? "dark" : "light"); } catch (e) {}
        syncIcons();
      });
    });
  })();

  /* ---- Scroll-down arrows: animated launch + eased smooth scroll ---- */
  (function () {
    const btns = document.querySelectorAll(".scroll-button");
    if (!btns.length) return;

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function easeInCubic(t) {
      return t * t * t;
    }

    function smoothScrollTo(y, duration) {
      const startY = window.pageYOffset;
      const diff = y - startY;
      let startTime = null;
      function step(ts) {
        if (startTime === null) startTime = ts;
        const elapsed = ts - startTime;
        const t = Math.min(elapsed / duration, 1);
        window.scrollTo(0, startY + diff * easeInCubic(t));
        if (t < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    }

    btns.forEach((btn) => {
      const targetSel = btn.getAttribute("href");
      const target = targetSel ? document.querySelector(targetSel) : null;
      if (!target) return;

      btn.addEventListener("click", (e) => {
        e.preventDefault();

        // Fire the click "launch" animation on the button/arrow.
        btn.classList.remove("is-launching");
        // Force reflow so the animation restarts if clicked again mid-flight.
        void btn.offsetWidth;
        btn.classList.add("is-launching");
        btn.addEventListener("animationend", () => btn.classList.remove("is-launching"), { once: true });

        const header = document.querySelector("header.site");
        const headerOffset = header ? header.offsetHeight : 0; // header is sticky, so it covers the top of the viewport
        const y = target.getBoundingClientRect().top + window.pageYOffset - headerOffset;

        if (prefersReducedMotion) {
          target.scrollIntoView();
        } else {
          smoothScrollTo(y, 550);
        }
      });
    });
  })();
});
