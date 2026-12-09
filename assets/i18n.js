"use strict";

(() => {
  const STORAGE_KEY = "mimicportal-lang";

  function readStoredLang() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved === "en" || saved === "zh" ? saved : null;
    } catch (_) {
      return null;
    }
  }

  function writeStoredLang(lang) {
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch (_) {}
  }

  function resolveInitialLang() {
    try {
      const param = new URLSearchParams(window.location.search).get("lang");
      if (param === "en" || param === "zh") return param;
    } catch (_) {}
    return readStoredLang() || "zh";
  }

  let currentLang = resolveInitialLang();

  function applyRootAttributes(lang) {
    const root = document.documentElement;
    root.setAttribute("data-ui-lang", lang);
    root.setAttribute("lang", lang === "en" ? "en" : "zh-CN");
  }

  function syncTranslatableAttributes(lang) {
    const titleEl = document.querySelector("head title[data-en]");
    if (titleEl) {
      if (titleEl.dataset.zh === undefined) {
        titleEl.dataset.zh = titleEl.textContent;
      }
      document.title = lang === "en" ? titleEl.dataset.en : titleEl.dataset.zh;
    }

    const descEl = document.querySelector('head meta[name="description"][data-en]');
    if (descEl) {
      if (descEl.dataset.zh === undefined) {
        descEl.dataset.zh = descEl.getAttribute("content") || "";
      }
      descEl.setAttribute("content", lang === "en" ? descEl.dataset.en : descEl.dataset.zh);
    }

    const attrPairs = [
      ["data-alt-en", "alt", "altZh"],
      ["data-aria-label-en", "aria-label", "ariaLabelZh"],
      ["data-title-en", "title", "titleZh"],
    ];

    for (const [dataAttr, targetAttr, cacheKey] of attrPairs) {
      for (const el of document.querySelectorAll(`[${dataAttr}]`)) {
        if (el.dataset[cacheKey] === undefined) {
          el.dataset[cacheKey] = el.getAttribute(targetAttr) || "";
        }
        const nextVal = lang === "en" ? el.getAttribute(dataAttr) : el.dataset[cacheKey];
        if (nextVal !== null) {
          el.setAttribute(targetAttr, nextVal);
        }
      }
    }

    for (const btn of document.querySelectorAll("[data-lang-toggle]")) {
      btn.setAttribute("aria-pressed", String(lang === "en"));
      btn.dataset.currentLang = lang;
    }
  }

  function setLang(next, { persist = true, emit = true } = {}) {
    const lang = next === "en" ? "en" : "zh";
    currentLang = lang;
    applyRootAttributes(lang);
    if (persist) {
      writeStoredLang(lang);
    }
    if (document.readyState !== "loading") {
      syncTranslatableAttributes(lang);
    }
    if (emit) {
      document.dispatchEvent(new CustomEvent("langchange", { detail: { lang } }));
    }
  }

  // Apply immediately before body parses to avoid flash of hidden language.
  applyRootAttributes(currentLang);

  function initDom() {
    syncTranslatableAttributes(currentLang);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initDom);
  } else {
    initDom();
  }

  document.addEventListener("click", (event) => {
    const toggle = event.target.closest("[data-lang-toggle]");
    if (!toggle) return;
    const next = currentLang === "zh" ? "en" : "zh";
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has("lang")) {
        url.searchParams.set("lang", next);
        window.history.replaceState(null, "", url.toString());
      }
    } catch (_) {}
    setLang(next, { persist: true, emit: true });
  });

  window.MP_I18N = {
    lang() {
      return currentLang;
    },
    bi(zh, en) {
      const frag = document.createDocumentFragment();
      const zhSpan = document.createElement("span");
      zhSpan.lang = "zh-CN";
      zhSpan.textContent = zh;
      const enSpan = document.createElement("span");
      enSpan.lang = "en";
      enSpan.textContent = en;
      frag.append(zhSpan, enSpan);
      return frag;
    },
    pick(zh, en) {
      return currentLang === "en" ? en : zh;
    },
    sync() {
      syncTranslatableAttributes(currentLang);
    },
  };
})();
