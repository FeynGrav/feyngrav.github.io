(() => {
  "use strict";
  const one = (selector, scope = document) => scope.querySelector(selector);
  const all = (selector, scope = document) => [...scope.querySelectorAll(selector)];
  const menu = one(".menu"), nav = one("#fg-nav");
  menu.addEventListener("click", () => menu.setAttribute("aria-expanded", String(nav.classList.toggle("open"))));
  document.addEventListener("click", e => {
    if (nav.classList.contains("open") && !nav.contains(e.target) && !menu.contains(e.target)) {
      nav.classList.remove("open"); menu.setAttribute("aria-expanded","false");
    }
  });
  all(".copy").forEach(button => button.addEventListener("click", async () => {
    const text = one("pre code", button.parentElement).textContent;
    let copied = false;
    try { await navigator.clipboard.writeText(text); copied = true; } catch {
      const area = document.createElement("textarea");
      area.value = text; area.style.cssText="position:fixed;left:-9999px";
      document.body.append(area); area.select();
      try {copied = document.execCommand("copy");} finally {area.remove(); button.focus();}
    }
    button.textContent = copied ? "Copied" : "Select code";
    if (!copied) {
      const range = document.createRange(); range.selectNodeContents(one("pre code",button.parentElement));
      getSelection().removeAllRanges(); getSelection().addRange(range);
    }
    setTimeout(() => {button.textContent="Copy";},1500);
  }));
  const outline = all(".outline a");
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) {
        for (const link of outline) link.classList.toggle("active", decodeURIComponent(link.hash.slice(1)) === entry.target.id);
      }
    }, {rootMargin:"-12% 0px -60% 0px"});
    all("article h2[id]").forEach(h => observer.observe(h));
  }

  const modal = one("#fg-search"), input = one("#fg-query"), note = one(".search-note"), hits = one(".hits");
  const home = new URL(document.body.dataset.home,location.href);
  let loading, active = -1;
  const norm = s => s.normalize("NFKC").toLowerCase().replace(/[–—‑-]/g," ").replace(/\s+/g," ").trim();
  function index() {
    if (!loading) loading = new Promise((done,fail) => {
      const script = document.createElement("script"); script.src=document.body.dataset.index;
      script.onload = () => {
        const {entries, bodies} = window.FeynGravSearch;
        const docs = Object.fromEntries(Object.entries(bodies).map(([url,b])=>[url,norm(b)]));
        for (const e of entries) {
          e.titleKey=norm(e.title); e.contextKey=norm(e.context); e.qualified=norm(e.context+e.title);
          e.head=norm([e.title,e.context,e.section,e.summary,e.status || "",e.replacementTitle || ""].join(" "));
          e.body=e.type==="page" ? docs[e.url] || "" : "";
        }
        done(entries);
      };
      script.onerror = () => {loading=undefined; fail(new Error("index unavailable"));};
      document.head.append(script);
    });
    return loading;
  }
  function score(e,q,words) {
    if (!q) return 0;
    if (e.qualified===q && e.type!=="page") return 3000;
    if (e.status && (e.titleKey===q || e.titleKey.replace(/^"|"$/g,"")===q)) return 2800;
    if (e.titleKey===q) return e.type==="symbol" ? 2600 : 2100;
    if (!words.every(w=>e.head.includes(w) || e.body.includes(w))) return 0;
    let n=e.titleKey.startsWith(q) ? 1200 : (e.titleKey.includes(q) ? 600 : 0);
    if(e.qualified.startsWith(q)) n+=100;
    for (const w of words) n+=e.titleKey.includes(w)?90:(e.head.includes(w)?30:3);
    if(e.head.includes(q)) n+=36;
    if(e.type==="symbol" && words.every(w=>e.contextKey.includes(w)||e.titleKey.includes(w))) n+=45;
    if(e.url==="Symbols.html"||e.url==="Topics.html") n-=1;
    if (e.status) n-=120;
    return n;
  }
  function paint(entries) {
    const q=norm(input.value), words=q.split(" ").filter(Boolean);
    let matches;
    if (q) {
      matches=entries.map(e=>[score(e,q,words),e]).filter(v=>v[0]>0)
        .sort((a,b)=>b[0]-a[0]||a[1].title.localeCompare(b[1].title)||a[1].context.localeCompare(b[1].context)).map(v=>v[1]);
      const destination = e => e.url.split("#")[0] + "|" + e.titleKey;
      const symbolPages = new Set(matches.filter(e=>e.type!=="page").map(destination));
      matches = matches.filter(e=>e.type!=="page" || !symbolPages.has(destination(e)));
      note.textContent=matches.length ? (matches.length>30 ? "Showing the first 30 of "+matches.length+" results" : matches.length+" result"+(matches.length===1?"":"s")) : "No matches. Try a shorter name or another term.";
    } else {
      const urls=["GettingStarted.html","Topics.html","Models.html","Services/Calculation/FeynGravSimplify.html","Examples/index.html"];
      matches=urls.map(url=>entries.find(e=>e.url===url)).filter(Boolean);
      note.textContent="Browse the manual";
    }
    hits.replaceChildren(); active=-1;
    for (const e of matches.slice(0,30)) {
      const li=document.createElement("li"), a=document.createElement("a"), title=document.createElement("strong");
      a.href=new URL(e.url,home).href; title.textContent=e.title; a.append(title);
      const context=document.createElement("small"); context.textContent=e.type==="symbol" ? e.context+e.title : e.section; a.append(context);
      if(e.summary && e.summary!==e.title){ const detail=document.createElement("span"); detail.textContent=e.summary; a.append(detail);}
      li.append(a);
      if (e.status) {
        const status=document.createElement("b");
        status.className="migration-status"; status.textContent=e.status; title.after(status);
        const replacement=document.createElement("a");
        replacement.className="replacement"; replacement.href=new URL(e.replacementUrl,home).href;
        replacement.textContent="Use today: "+e.replacementTitle; li.append(replacement);
      }
      hits.append(li);
    }
  }
  async function search() {
    try {paint(await index());} catch {note.textContent="The search index could not be loaded. Use the alphabetical index in the navigation.";}
  }
  function open() {
    if (!modal.open) {modal.showModal(); note.textContent="Opening the search index…";}
    input.focus(); search();
  }
  one(".search-trigger").addEventListener("click",open);
  one("#fg-close").addEventListener("click",()=>modal.close());
  modal.addEventListener("click",e=>{if(e.target===modal){const r=modal.getBoundingClientRect(); if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close();}});
  input.addEventListener("input",search);
  function openSelection(e) {
    e.preventDefault();
    const links=all("li > a:first-child",hits);
    if(links.length) links[Math.max(0,active)].click();
  }
  input.addEventListener("keydown", e=>{if(e.key==="Enter" && !e.isComposing) openSelection(e);});
  one(".search-form").addEventListener("submit",openSelection);
  document.addEventListener("keydown",e=>{
    if ((e.key.toLowerCase()==="k" && (e.ctrlKey||e.metaKey)) || (e.key==="/" && !e.ctrlKey && !e.altKey && !e.metaKey && !e.target.matches("input,textarea,[contenteditable=true]"))) {
      e.preventDefault(); open(); return;
    }
    if(!modal.open || !["ArrowDown","ArrowUp"].includes(e.key)) return;
    const links=all("li > a:first-child",hits); if (!links.length) return;
    e.preventDefault(); active=e.key==="ArrowDown" ? (active+1)%links.length : (active<=0?links.length-1:active-1);
    links.forEach((a,i)=>a.classList.toggle("chosen",i===active)); links[active].scrollIntoView({block:"nearest"});
  });
})();
