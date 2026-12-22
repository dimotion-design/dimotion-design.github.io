const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const tabs = $(".tabs"), grid = $("#grid"), box = $("#box"), stage = $(".stage");
let cur = 0, pos = 0;
if (!calm) document.documentElement.classList.add("js");

// Заставка: пока она на экране, страница не листается, потом убираем её совсем
const intro = $(".intro"), stop = e => e.preventDefault();
["wheel", "touchmove"].forEach(n => intro.addEventListener(n, stop, { passive: false }));
intro.addEventListener("animationend", e => { if (e.target === intro) intro.remove(); });

// Превью видео играют только на экране
const seen = new IntersectionObserver(es => es.forEach(e => {
  const v = e.target;
  if (e.isIntersecting && !box.open) v.play().catch(() => {}); else v.pause();
}), { threshold: .15 });

function el(tag, props = {}, ...kids) { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; }

// Работ много: сначала показываем STEP самых сильных, остальные по кнопке «Показать ещё»
const STEP = 9, more = $(".more");
let shown = 0;
// Картинки: AVIF (на ~40% легче) с запасным WebP; доскам и обложкам ещё и уменьшенные копии для телефона
const VAR = [[/^img\/s-[^/]+\.webp$/, 640, 1280], [/^img\/w-[^/]+\.webp$/, 360, 540]];
function picture(src, sizes, props = {}) {
  const v = VAR.find(([re]) => re.test(src)), b = src.slice(0, -5);
  const set = ext => v ? `${b}-${v[1]}.${ext} ${v[1]}w, ${b}.${ext} ${v[2]}w` : `${b}.${ext}`;
  const img = el("img", { alt: "", ...props }), s = el("source", { type: "image/avif" });
  if (v) { img.sizes = s.sizes = sizes; img.srcset = set("webp"); }
  s.srcset = set("avif"); img.src = src;
  return el("picture", {}, s, img);
}
// Экономия трафика или медленная сеть: превью видео не грузим сами, остаются обложки
const slow = !!(navigator.connection && (navigator.connection.saveData || /2g|3g/.test(navigator.connection.effectiveType || "")));

function card(w, n, k) {
  const pic = picture(w.img, w.fit === "h" ? "(max-width: 820px) 100vw, 46vw" : "(max-width: 820px) 50vw, 380px", { loading: n < 2 ? "eager" : "lazy", decoding: "async", fetchPriority: n < 2 ? "high" : "auto" });
  const m = el("span", { className: "m" }, pic);
  m.style.display = "block";
  if (w.loop && !calm && !slow) {
    // обложка для видео — та же картинка, что уже загружена в карточке (без второго скачивания)
    const v = el("video", { src: w.loop, muted: true, loop: true, playsInline: true, preload: "none" }), im = $("img", pic);
    const pos = () => { v.poster = im.currentSrc || im.src; }; im.complete ? pos() : im.addEventListener("load", pos, { once: true });
    v.setAttribute("muted", "");
    m.append(v); seen.observe(v);
  }
  const c = el("button", { className: "card " + (w.fit || ""), type: "button", onclick: () => open(n) }, m,
    el("span", { className: "t" }, el("b", { textContent: w.name }), w.type));
  if (w.video) { c.addEventListener("pointerenter", e => e.pointerType === "mouse" && hear(m, w)); c.addEventListener("pointerleave", () => hush()); }
  c.style.setProperty("--i", k);
  return c;
}
function grow(first) {
  const items = WORKS[cur].items, from = shown; shown = Math.min(items.length, shown + STEP);
  const add = items.slice(from, shown).map((w, k) => card(w, from + k, k));
  first ? grid.replaceChildren(...add) : grid.append(...add);
  // Последний ряд добираем до полного, чтобы порция не кончалась дыркой
  const full = () => { const l = grid.lastElementChild; return !l || l.getBoundingClientRect().right > grid.getBoundingClientRect().right - 8; };
  while (shown < items.length && !full()) { grid.append(card(items[shown], shown, add.length)); shown++; }
  const left = items.length - shown;
  more.hidden = !left; $("span", more).textContent = left;
}
more.addEventListener("click", () => { const y = more.getBoundingClientRect().top; grow(); if (!more.hidden) scrollBy(0, more.getBoundingClientRect().top - y); });

function show(i) {
  hush(); cur = i; tip();
  $$("button", tabs).forEach((b, n) => { b.setAttribute("aria-selected", n === i); b.tabIndex = n === i ? 0 : -1; });
  $$("video", grid).forEach(v => seen.unobserve(v));
  const items = WORKS[i].items;
  grid.className = "grid" + (items.some(w => w.fit === "l" || w.fit === "h") ? " pair" : "") + (items.some(w => w.fit === "h") ? " wide" : "");
  grid.setAttribute("aria-labelledby", "tab" + i);
  shown = 0; grow(true);
}

WORKS.forEach((t, i) => {
  const b = el("button", { type: "button", id: "tab" + i, textContent: t.tab, onclick: () => show(i) });
  b.setAttribute("role", "tab"); b.setAttribute("aria-controls", "grid");
  tabs.append(b);
});
tabs.addEventListener("keydown", e => {
  const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (d) { show((cur + d + WORKS.length) % WORKS.length); $$("button", tabs)[cur].focus(); }
});

// Золотой ток по ободку вкладок: старт слева сверху, дальше по часовой стрелке без остановки
if (!calm) {
  const M = 16, rims = $$("button", tabs).map((b, i) => { const c = el("canvas", { ariaHidden: "true" }); b.append(c); return { b, c, g: c.getContext("2d"), i }; });
  let on = false, raf = 0, t0 = 0;
  const size = () => rims.forEach(r => { const n = Math.min(devicePixelRatio || 1, 2); r.w = r.b.offsetWidth; r.h = r.b.offsetHeight; r.c.width = (r.w + M * 2) * n; r.c.height = (r.h + M * 2) * n; r.g.setTransform(n, 0, 0, n, M * n, M * n); });
  // Точка на ободке на расстоянии s от левого верхнего закругления и направление наружу
  function at(r, s) {
    const R = r.h / 2 - .5, a = r.w - r.h, c = Math.PI * R, P = 2 * (a + c); s = (s % P + P) % P;
    if (s < a) return [r.h / 2 + s, .5, 0, -1]; s -= a;
    if (s < c) { const q = s / R - Math.PI / 2, x = Math.cos(q), y = Math.sin(q); return [r.w - r.h / 2 + x * R, r.h / 2 + y * R, x, y]; } s -= c;
    if (s < a) return [r.w - r.h / 2 - s, r.h - .5, 0, 1]; s -= a;
    const q = s / R + Math.PI / 2, x = Math.cos(q), y = Math.sin(q); return [r.h / 2 + x * R, r.h / 2 + y * R, x, y];
  }
  const buzz = (s, t) => Math.sin(s * .13 + t * 6) * .5 + Math.sin(s * .29 - t * 9) * .33 + Math.sin(s * .47 + t * 13) * .17;
  // Мягкое пятно света: им, как кистью, рисуется свечение
  const dot = el("canvas", { width: 64, height: 64 }), dg = dot.getContext("2d"), dr = dg.createRadialGradient(32, 32, 0, 32, 32, 32);
  dr.addColorStop(0, "rgba(241,190,110,1)"); dr.addColorStop(.35, "rgba(225,160,80,.42)"); dr.addColorStop(1, "rgba(213,143,62,0)"); dg.fillStyle = dr; dg.fillRect(0, 0, 64, 64);
  function draw(t) {
    if (!t0) t0 = t; const sec = (t - t0) / 1000;
    rims.forEach(r => {
      const g = r.g, u = sec - r.i * .22; g.clearRect(-M, -M, r.w + M * 2, r.h + M * 2); if (u <= 0) return;
      const P = 2 * (r.w - r.h + Math.PI * (r.h / 2 - .5)), head = u / 5.6 * P, tail = Math.min(P * .5, head), sel = r.b.getAttribute("aria-selected") === "true", gain = Math.min(1, u / 1.2) * (.92 + .08 * Math.sin(u * 17) * Math.sin(u * 5.3));
      g.save();
      // На светлой выбранной кнопке свет остаётся снаружи, заливка чистая
      if (sel) { const q = r.h / 2; g.beginPath(); g.rect(-M, -M, r.w + M * 2, r.h + M * 2); g.moveTo(q, 0); g.arc(q, q, q, Math.PI * 1.5, Math.PI * .5, true); g.lineTo(r.w - q, r.h); g.arc(r.w - q, q, q, Math.PI * .5, -Math.PI * .5, true); g.closePath(); g.clip("evenodd"); }
      for (let d = 0; d < tail; d += 4) { const k = 1 - d / tail, p = at(r, head - d), z = 9 + 6 * k; g.globalAlpha = gain * (sel ? .3 : .17) * k * k; g.drawImage(dot, p[0] - z, p[1] - z, z * 2, z * 2); }
      const line = (len, step, width, color, power, off) => {
        g.lineWidth = width; g.strokeStyle = color;
        for (let d = 0; d < tail * len; d += step) {
          const k = 1 - d / (tail * len), A = head - d, Z = A - step - .3, p = at(r, A), q = at(r, Z), o = off(A, k), e = off(Z, k);
          g.globalAlpha = gain * power * k * Math.sqrt(k); g.beginPath(); g.moveTo(p[0] + p[2] * o, p[1] + p[3] * o); g.lineTo(q[0] + q[2] * e, q[1] + q[3] * e); g.stroke();
        }
      };
      line(1, 3, 1.8, "#F1CF8E", 1, () => sel ? 1 : 0);
      // Тонкая живая нить рядом с линией: намёк на ток. У самой искры сходится с линией
      line(.62, 2, .9, "#FFE9BE", .8, (s, k) => buzz(s, sec) * 4.2 * Math.sin(Math.PI * Math.min(1, k)) ** .7 + (sel ? 2.5 : 0));
      const p = at(r, head); g.globalAlpha = gain * .85; g.drawImage(dot, p[0] - 13, p[1] - 13, 26, 26);
      g.globalAlpha = gain; g.fillStyle = "#FFF6E2"; g.beginPath(); g.arc(p[0] + p[2] * (sel ? 1 : 0), p[1] + p[3] * (sel ? 1 : 0), 1.7, 0, 7); g.fill(); g.restore();
    });
    raf = on ? requestAnimationFrame(draw) : 0;
  }
  size(); addEventListener("resize", size); document.fonts && document.fonts.ready.then(size);
  new IntersectionObserver(es => { on = es[es.length - 1].isIntersecting; if (on && !raf) raf = requestAnimationFrame(draw); }, { threshold: .2 }).observe(tabs);
}

// Подсказка над работами
const hint = $(".hint"), canHover = matchMedia("(hover: hover)").matches;
function tip(playing) {
  const snd = WORKS[cur].items.some(w => w.video);
  hint.classList.toggle("snd", snd); hint.classList.toggle("play", !!playing);
  $("span", hint).textContent = !snd ? "Нажмите на работу, чтобы рассмотреть крупно"
    : playing ? "Звук играет, пока курсор на видео"
    : canHover ? "Наведите курсор на видео, чтобы включить звук" : "Нажмите на видео, чтобы включить звук";
}

// Наведение на видео: звук плавно нарастает, курсор ушёл - плавно стихает
let live = null;
function fade(v, to, ms, done) {
  clearInterval(v.f); const from = v.volume, t0 = performance.now();
  v.f = setInterval(() => { const k = Math.min(1, (performance.now() - t0) / ms); v.volume = from + (to - from) * k; if (k === 1) { clearInterval(v.f); done && done(); } }, 30);
}
function hear(m, w) {
  hush();
  const loop = $("video", m), v = el("video", { src: w.video, loop: true, playsInline: true, volume: 0, preload: "auto" });
  live = v; v.style.opacity = 0; m.append(v);
  // Сначала уходит фоновая музыка, потом вступает звук видео
  hold("hover", true); const t0 = performance.now();
  v.addEventListener("loadedmetadata", () => { if (loop) v.currentTime = loop.currentTime; }, { once: true });
  v.addEventListener("playing", () => { v.style.opacity = 1; setTimeout(() => { if (live === v) { fade(v, .55, 1600); tip(true); } }, vol ? Math.max(0, 480 - performance.now() + t0) : 0); }, { once: true });
  // До первого клика по странице браузер звук не пускает: тогда остаётся немое превью
  v.play().catch(() => { v.remove(); if (live === v) { live = null; hold("hover", false); } });
}
function hush(ms = 650) {
  const v = live; live = null; if (!v) return; tip(); hold("hover", false);
  fade(v, 0, ms, () => { const p = v.parentNode && $("video", v.parentNode); if (p && p !== v) p.currentTime = v.currentTime % (p.duration || 1); v.pause(); v.remove(); });
}

// Фоновая музыка: файл звучит LOOP секунд и ещё затихает, поэтому следующий круг начинает второй плеер поверх хвоста
// Треки: рояль, вибрафон с арфой, хэндпан, хип-хоп с дудуком. Второе число: длина круга в секундах
const TRACKS = [["audio/lounge.m4a", 96], ["audio/vibes.m4a", 1920 / 22], ["audio/handpan-live.m4a", 7680 / 76], ["audio/duduk.m4a", 7680 / 76]];
let song = 0, turn = false; try { song = +localStorage.getItem("track") % TRACKS.length || 0; } catch {}
const snd = $(".tune"), tune = [0, 1].map(() => Object.assign(new Audio(), { preload: "none", src: TRACKS[song][0] }));
let who = 0, vol = 0, goal = 0, speed = 5000, beat = 0, next = 0, mute = false, begun = false;
try { mute = localStorage.getItem("music") === "off"; } catch {}
const quiet = new Set();
function mood() {
  goal = begun && !mute && !quiet.size && !turn ? 1 : 0; snd.classList.toggle("on", begun && !mute); snd.setAttribute("aria-pressed", begun && !mute);
  if (goal && tune[who].paused) tune[who].play().catch(() => {});
  if (!beat) { let t0 = performance.now(); beat = setInterval(() => {
    const t = performance.now(), d = (t - t0) / speed; t0 = t;
    vol = goal > vol ? Math.min(goal, vol + d) : Math.max(goal, vol - d * speed / 450); tune.forEach(a => a.volume = vol * vol);
    const left = TRACKS[song][1] - tune[who].currentTime;
    if (!tune[who].paused && left < .3 && !next) next = setTimeout(() => { next = 0; who = 1 - who; tune[who].currentTime = 0; tune[who].play().catch(() => {}); }, Math.max(0, left * 1000));
    if (!vol && !goal) { clearTimeout(next); next = 0; tune.forEach(a => a.pause()); clearInterval(beat); beat = 0; if (turn) { turn = false; load(); mood(); } }
  }, 60); }
}
// Смена трека: старый затихает за полсекунды, новый плавно вступает
function load() { who = 0; tune.forEach(a => { a.src = TRACKS[song][0]; a.volume = 0; }); }
const player = $(".player"); let shut = 0, finger = false;
// Safari в клике после касания пишет «мышь», поэтому смотрим на само касание
player.addEventListener("pointerdown", e => finger = e.pointerType !== "mouse");
const peek = () => { player.classList.add("open"); clearTimeout(shut); shut = setTimeout(() => player.classList.remove("open"), 5000); };
$$(".skip button").forEach(b => b.addEventListener("click", e => {
  e.stopPropagation(); song = (song + +b.dataset.d + TRACKS.length) % TRACKS.length; mute = false; speed = 2400;
  try { localStorage.setItem("track", song); localStorage.setItem("music", "on"); } catch {}
  if (finger) peek();
  if (!begun) { load(); begin(); } else { turn = true; mood(); }
}));
// Тишину берём сразу, а музыку возвращаем с паузой: пока стихает видео или курсор переходит на соседнее
const late = {};
function hold(why, on) {
  clearTimeout(late[why]);
  if (on) { quiet.add(why); if (begun) mood(); }
  else if (quiet.has(why)) late[why] = setTimeout(() => { quiet.delete(why); speed = 2400; if (begun) mood(); }, why === "tab" ? 0 : 700);
}
// Браузеры пускают звук только после первого касания или клика, поэтому ждём его
function begin(e) {
  if (begun || mute || (e && e.target && e.target.closest && e.target.closest(".player"))) return;
  tune[0].volume = 0;
  tune[0].play().then(() => {
    if (begun) return; begun = true; speed = 5000; wake.forEach(n => removeEventListener(n, begin, true));
    const b = tune[1]; b.volume = 0; b.muted = true; b.play().then(() => { if (who !== 1) b.pause(); b.currentTime = 0; b.muted = false; }).catch(() => b.muted = false);
    mood(); setTimeout(() => speed = 2400, 5200);
  }).catch(() => {});
}
const wake = ["mousedown", "pointerup", "click", "touchend", "keydown"];
wake.forEach(n => addEventListener(n, begin, true));
snd.addEventListener("click", e => {
  e.stopPropagation(); if (finger) peek();
  if (!begun) { mute = false; begin(); } else { mute = !mute; mood(); }
  try { localStorage.setItem("music", mute ? "off" : "on"); } catch {}
});
document.addEventListener("visibilitychange", () => hold("tab", document.hidden));
intro.addEventListener("animationend", e => e.target === intro && begin());
// Где браузер разрешает звук без нажатия, музыка вступает сразу, ещё на заставке
begin(); addEventListener("pageshow", () => begin());

// Просмотр на весь экран
function open(n) {
  hush(150);
  const items = WORKS[cur].items; pos = (n + items.length) % items.length;
  const w = items[pos];
  stage.replaceChildren(w.video
    ? el("video", { src: w.video, poster: w.img, controls: true, autoplay: true, loop: true, playsInline: true })
    : picture(w.full || w.img, "100vw", { alt: w.name + ". " + w.type }));
  const big = $("video", stage);
  if (big) { big.volume = 0; big.play().catch(() => {}); setTimeout(() => big.isConnected && fade(big, .85, 900), vol ? 460 : 160); }
  $(".cap").replaceChildren(el("b", { textContent: w.name }), w.type);
  if (!box.open) { box.showModal(); mark(); document.documentElement.style.overflow = "hidden"; }
  $$("video", grid).forEach(v => v.pause());
  hold("box", !!w.video);
}
$(".x").onclick = () => box.close();
$(".prev").onclick = () => open(pos - 1);
$(".next").onclick = () => open(pos + 1);
box.addEventListener("click", e => { if (e.target === stage || e.target === box) box.close(); });
box.addEventListener("keydown", e => { if (e.target.tagName === "VIDEO") return; if (e.key === "ArrowLeft") open(pos - 1); if (e.key === "ArrowRight") open(pos + 1); });
box.addEventListener("close", () => {
  stage.replaceChildren(); document.documentElement.style.overflow = ""; hold("box", false);
  if (marked && !leaving) { leaving = true; history.back(); }
  $$("video", grid).forEach(v => { seen.unobserve(v); seen.observe(v); });
});
// Кнопка «Назад» на телефоне закрывает просмотр, а не сайт
// marked: для просмотра добавлена запись в историю, leaving: запись уже убирается
let marked = false, leaving = false;
function mark() { if (marked || leaving) return; marked = true; history.pushState({ box: 1 }, ""); }
addEventListener("popstate", () => {
  const own = leaving; marked = leaving = false;
  if (!box.open) return;
  if (own) mark(); else box.close();
});
let sx = null, sy = 0;
stage.addEventListener("touchstart", e => {
  const t = e.touches[0], v = e.target.tagName === "VIDEO" && e.target.getBoundingClientRect();
  // Низ видео отдан перемотке, жест двумя пальцами - увеличению
  sx = e.touches.length > 1 || (v && t.clientY > v.bottom - 90) ? null : t.clientX; sy = t.clientY;
}, { passive: true });
stage.addEventListener("touchend", e => {
  if (sx === null) return;
  const t = e.changedTouches[0], d = t.clientX - sx; sx = null;
  if (Math.abs(d) > 60 && Math.abs(d) > Math.abs(t.clientY - sy) * 1.5) open(pos + (d < 0 ? 1 : -1));
});

// Портрет: при наведении палец вверх, ухмылка и блик по очкам
const person = $(".person"), cv = $("canvas", person), cx = cv.getContext("2d");
const pic = src => Object.assign(new Image(), { src });
// Сначала портрет, остальное после загрузки страницы: на слабом интернете он не стоит в очереди
const after = f => document.readyState === "complete" ? f() : addEventListener("load", f);
const body = pic("img/me.webp"), PARTS = [{ im: new Image(), src: "img/hand.webp", x: 8, y: 999, w: 360, h: 420, n: 14 }, { im: new Image(), src: "img/face.webp", x: 242, y: 319, w: 350, h: 230, n: 12 }];
let k = 0, want = 0, going = 0, was = "", t1 = 0;
function paint() {
  const f = PARTS.map(p => Math.round(k * (p.n - 1))), key = f.join();
  if (key === was || !body.complete || !body.naturalWidth) return;
  was = key; cx.clearRect(0, 0, cv.width, cv.height); cx.drawImage(body, 0, 0);
  PARTS.forEach((p, i) => { if (f[i] && p.im.complete && p.im.naturalWidth) { cx.clearRect(p.x, p.y, p.w, p.h); cx.drawImage(p.im, f[i] * p.w, 0, p.w, p.h, p.x, p.y, p.w, p.h); } });
}
function pose(t) {
  const d = Math.min(120, Math.max(0, t - t1)) / 620; t1 = t;
  k = want ? Math.min(1, k + d) : Math.max(0, k - d); paint();
  going = k === want ? 0 : requestAnimationFrame(pose);
}
const parts = () => PARTS.forEach(p => p.im.src || (p.im.src = p.src));
const face = on => { if (on) parts(); want = on ? 1 : 0; if (!going) { t1 = performance.now(); going = requestAnimationFrame(pose); } };
// кадры жеста не нужны сразу: грузим, когда страница загружена и браузер свободен, или сразу при наведении
after(() => slow || setTimeout(parts, 3000));
body.onload = paint; if (body.complete) paint();
const hit = $(".hit");
const greet = () => { face(true); if (!calm) person.classList.add("shine"); };
hit.addEventListener("pointerenter", e => e.pointerType === "mouse" && greet());
hit.addEventListener("pointerleave", e => e.pointerType === "mouse" && face(false));
// На телефоне: коснулись портрета, жест держится две секунды
let rest = 0, touch = false;
hit.addEventListener("pointerdown", e => touch = e.pointerType !== "mouse");
hit.addEventListener("click", () => { if (!touch) return; greet(); clearTimeout(rest); rest = setTimeout(() => face(false), 2200); });
$(".beam").addEventListener("animationend", () => person.classList.remove("shine"));

// Меню «Скачать бриф»: закрывается по клику мимо, по Esc и после выбора
const dls = $$(".dl");
document.addEventListener("click", e => dls.forEach(d => { if (d.open && !d.contains(e.target)) d.open = false; }));
document.addEventListener("keydown", e => { if (e.key === "Escape") dls.forEach(d => { if (d.open) { d.open = false; $("summary", d).focus(); } }); });
dls.forEach(d => { $$("a", d).forEach(a => a.addEventListener("click", () => setTimeout(() => d.open = false, 150))); d.addEventListener("toggle", () => { if (d.open) dls.forEach(o => o !== d && (o.open = false)); }); });

// До и после
$$(".cmp").forEach(c => {
  const r = $("input", c), put = () => c.style.setProperty("--p", r.value + "%");
  const at = e => { const b = c.getBoundingClientRect(); r.value = (e.clientX - b.left) / b.width * 100; put(); };
  let x0 = null;
  r.addEventListener("input", put);
  c.addEventListener("pointerdown", e => { if (e.button) return; x0 = e.clientX; if (e.pointerType === "mouse") { e.preventDefault(); at(e); } try { c.setPointerCapture(e.pointerId); } catch {} });
  c.addEventListener("pointermove", e => { if (x0 !== null && (e.pointerType === "mouse" || Math.abs(e.clientX - x0) > 4)) { x0 = -1e4; at(e); } });
  c.addEventListener("pointerup", e => { if (x0 !== null) at(e); x0 = null; });
  c.addEventListener("pointercancel", () => x0 = null);
});

// Цифры набегают один раз
if (!calm) {
  const fmt = n => String(n).replace(/\B(?=(\d{3})+$)/g, " ");
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return; io.unobserve(e.target);
    const b = e.target, N = +b.dataset.n, t0 = performance.now();
    b.style.minWidth = b.offsetWidth + "px";
    (function f(t) { const k = Math.min(1, Math.max(0, (t - t0) / 1400)); b.textContent = fmt(Math.round(N * (1 - (1 - k) ** 4))) + b.dataset.s; if (k < 1) requestAnimationFrame(f); })(t0);
  }), { threshold: .6 });
  $$("[data-n]").forEach(b => io.observe(b));
  const nums = $(".nums"); $$(".nums>div").forEach((d, i) => d.style.setProperty("--i", i));
  // Считаем по положению на экране: цифры не должны остаться скрытыми ни при каком раскладе
  const reveal = () => { const r = nums.getBoundingClientRect(); if (r.top < innerHeight * .82) { nums.classList.add("in"); removeEventListener("scroll", reveal); removeEventListener("resize", reveal); } };
  addEventListener("scroll", reveal, { passive: true }); addEventListener("resize", reveal); reveal();

  // Солнце и портрет плывут навстречу друг другу, узор проступает под курсором
  const hero = $(".hero"), lux = $(".lux"), m = { x: 0, y: 0, tx: 0, ty: 0, lx: 0, ly: 0, cx: 0, cy: 0 };
  let run = 0;
  function tick() {
    m.x += (m.tx - m.x) * .08; m.y += (m.ty - m.y) * .08;
    m.lx += (m.cx - m.lx) * .16; m.ly += (m.cy - m.ly) * .16;
    hero.style.setProperty("--x", m.x * -64 + "px"); hero.style.setProperty("--y", m.y * -40 + "px");
    hero.style.setProperty("--px", m.x * 30 + "px"); hero.style.setProperty("--py", m.y * 14 + "px");
    lux.style.setProperty("--mx", m.lx + "px"); lux.style.setProperty("--my", m.ly + "px");
    run = Math.abs(m.tx - m.x) + Math.abs(m.ty - m.y) > .001 || Math.abs(m.cx - m.lx) + Math.abs(m.cy - m.ly) > .5 ? requestAnimationFrame(tick) : 0;
  }
  addEventListener("pointermove", e => {
    if (e.pointerType !== "mouse") return;
    if (!lux.classList.contains("on")) { m.lx = e.clientX; m.ly = e.clientY; lux.classList.add("on"); }
    m.cx = e.clientX; m.cy = e.clientY; m.tx = e.clientX / innerWidth - .5; m.ty = e.clientY / innerHeight - .5;
    if (!run) run = requestAnimationFrame(tick);
  }, { passive: true });
  document.documentElement.addEventListener("mouseleave", () => lux.classList.remove("on"));
}

// Свет по рамкам карточек: ближние к курсору подсвечиваются вместе
const why = $(".why"), cards = $$(".why-card");
why.addEventListener("pointermove", e => {
  if (e.pointerType !== "mouse") return;
  cards.map(c => c.getBoundingClientRect()).forEach((b, i) => { cards[i].style.setProperty("--cx", e.clientX - b.left + "px"); cards[i].style.setProperty("--cy", e.clientY - b.top + "px"); });
}, { passive: true });
why.addEventListener("pointerleave", () => cards.forEach(c => { c.style.removeProperty("--cx"); c.style.removeProperty("--cy"); }));

// Блоки при прокрутке
if (!calm) {
  const wait = new Set();
  const fx = (sel, step = 0, base = 0) => $$(sel).forEach((e, i) => { e.classList.add("fx"); e.style.setProperty("--d", base + i * step); wait.add(e); });
  fx(".works .head>*", 120); fx(".ba .head>*", 120); fx(".ba figcaption", 120, 200);
  fx(".services h2"); fx(".services dl>div", 90);
  fx(".why h2"); $$(".why .col").forEach((c, i) => { c.dataset.c = i; fx(`.why [data-c="${i}"] .why-card`, 90, i * 110); }); fx(".why .btn", 0, 110); fx(".likes", 0, 220);
  fx(".steps h2"); fx(".steps li", 90, 80);
  fx(".ai .left>*", 90); fx(".ai dl>div", 80, 80);
  fx(".about h2"); fx(".about li", 90); fx(".about .link");
  fx(".bye"); fx(".contact h2"); fx(".ask>*", 120, 80);
  fx(".insta h2"); fx(".insta .copy>.say,.insta .actions", 0, 90); fx(".pts li", 70, 80); fx(".phone", 0, 140);
  // Место элемента в вёрстке, без учёта его собственного сдвига
  const top = e => { let y = 0; for (; e; e = e.offsetParent) y += e.offsetTop; return y; };
  const heroT = $(".hero-text"), fig = $(".figure"), heroB = $(".hero"), grow = [grid, $(".ba-row"), $(".art")], ai = $(".ai"), st = $(".steps");
  const cut = (v, a, b) => Math.min(1, Math.max(0, (v - a) / (b - a)));
  const scr = $(".scr"), roll = $(".roll");
  let ask = 0;
  function scrub() {
    ask = 0; const y = scrollY, H = innerHeight, end = y + H >= document.documentElement.scrollHeight - 4;
    wait.forEach(e => { if (end || top(e) < y + H * .88) { e.classList.add("in"); wait.delete(e); setTimeout(() => e.classList.remove("fx", "in"), 1300 + +e.style.getPropertyValue("--d")); } });
    // Первый экран уходит вглубь
    const p = cut(y, 0, heroB.offsetHeight);
    heroT.style.transform = p ? `translateY(${p * 130}px)` : ""; heroT.style.opacity = p > .3 ? 1 - cut(p, .3, .85) : "";
    fig.style.transform = p ? `translateY(${p * 190}px) scale(${1 - p * .12})` : ""; fig.style.opacity = p > .45 ? 1 - cut(p, .45, 1) : "";
    // Крупные картинки подрастают вместе с прокруткой и встают на место
    grow.forEach(e => { const g = 1 - cut(y + H - top(e), 0, H * .62); e.style.transformOrigin = "50% 0"; e.style.transform = g ? `translateY(${g * 70}px) scale(${1 - g * .1})` : ""; e.style.opacity = g > .55 ? 1 - cut(g, .55, 1) : ""; });
    // Лента в телефоне едет, пока блок проходит экран
    const f = cut(y + H - top(scr), H * .45, H + scr.offsetHeight * .8); roll.style.transform = `translateY(${-f * Math.max(0, roll.offsetHeight - scr.offsetHeight)}px)`;
    // Нейросети наезжают панелью поверх предыдущего блока и раскрываются на всю ширину
    const a = cut(y + H - top(ai), 0, H * .75), r = 1 - a;
    const side = r ? r * .8 * parseFloat(getComputedStyle(ai).paddingLeft) : 0;
    ai.style.clipPath = r ? `inset(0 ${side}px 0 ${side}px round ${r * 48}px ${r * 48}px 0 0)` : "";
    const b = cut(y + H - top(ai), H * .4, H);
    st.style.transform = b && b < 1 ? `translateY(${b * 200}px) scale(${1 - b * .07})` : ""; st.style.opacity = b && b < 1 ? 1 - b * .7 : "";
  }
  const need = () => { if (!ask) ask = requestAnimationFrame(scrub); };
  addEventListener("scroll", need, { passive: true }); addEventListener("resize", need); scrub();

  // Клик по фону: логотипы узора подпрыгивают и разлетаются волной от курсора
  const bc = $(".burst"), bx = bc.getContext("2d"), atlas = document.createElement("canvas"), C = 64, R = 150, src = new Image();
  atlas.width = 1024; atlas.height = 768; src.onload = () => atlas.getContext("2d").drawImage(src, 0, 0, 1024, 768);
  after(() => src.src = "img/icons.svg");
  let bits = [], fly = 0, back = 0, px = 0, py = 0, pt = 0;
  function burst(x, y, over) {
    const n = Math.min(devicePixelRatio || 1, 2);
    if (bc.width !== Math.round(innerWidth * n) || bc.height !== Math.round(innerHeight * n)) { bc.width = Math.round(innerWidth * n); bc.height = Math.round(innerHeight * n); }
    bx.setTransform(n, 0, 0, n, 0, 0); bc.classList.toggle("over", over);
    const now = performance.now();
    for (let c = Math.floor((x - R) / C); c <= (x + R) / C; c++) for (let l = Math.floor((y - R) / C); l <= (y + R) / C; l++) {
      const X = c * C + C / 2, Y = l * C + C / 2, dx = X - x, dy = Y - y, d = Math.hypot(dx, dy); if (d > R) continue;
      const k = 1 - d / R, g = Math.atan2(dy, dx) + (Math.random() - .5) * .5;
      bits.push({ X, Y, sx: ((c % 8) + 8) % 8, sy: ((l % 6) + 6) % 6, t: now + d * .7, dx: Math.cos(g) * (34 + k * 66), dy: Math.sin(g) * (34 + k * 66), up: 18 + k * 26, rot: (Math.random() - .5) * 1.4, a: .16 + k * .26 });
    }
    if (bits.length > 160) bits = bits.slice(-160);
    $(".lux").classList.add("hop"); clearTimeout(back); back = setTimeout(() => $(".lux").classList.remove("hop"), 1300);
    if (!fly) fly = requestAnimationFrame(draw);
  }
  function draw(now) {
    bx.clearRect(0, 0, innerWidth, innerHeight);
    bits = bits.filter(b => now - b.t < 1900);
    for (const b of bits) {
      // Гаснут, не останавливаясь: до самого нуля ещё чуть плывут
      const u = Math.min(1, Math.max(0, (now - b.t) / 1900)), e = 1 - (1 - u) ** 2.4, z0 = 1 - u, f = Math.min(1, u / .07) * z0 * z0 * (3 - 2 * z0);
      bx.save(); bx.globalAlpha = b.a * f; bx.translate(b.X + b.dx * e, b.Y + b.dy * e - Math.sin(Math.PI * Math.min(1, u * 1.7)) * b.up); bx.rotate(b.rot * e);
      const z = 1 + .25 * Math.sin(Math.PI * u); bx.scale(z, z);
      bx.drawImage(atlas, (b.sx * C + 16) * 2, (b.sy * C + 16) * 2, 64, 64, -16, -16, 32, 32); bx.restore();
    }
    fly = bits.length ? requestAnimationFrame(draw) : 0; if (!fly) bx.clearRect(0, 0, innerWidth, innerHeight);
  }
  // pointerup вместо click: Safari на iPhone не шлёт click с пустого фона
  addEventListener("pointerdown", e => { px = e.clientX; py = e.clientY; pt = e.timeStamp; }, { passive: true });
  addEventListener("pointerup", e => {
    if (e.button || Math.hypot(e.clientX - px, e.clientY - py) > 8 || e.timeStamp - pt > 500 || !e.target.closest || e.target.closest("a,button,input,label,textarea,dialog,details,.cmp,.intro,.hit")) return;
    burst(e.clientX, e.clientY, !!e.target.closest(".ai"));
  }, { passive: true });
}

// Этапы работы: набросок, чертёж, цвет, готово
const steps = $("#steps"), li = $$("li", steps); let timer = 0;
function stage_(n) {
  steps.dataset.s = n;
  li.forEach((l, i) => { l.classList.toggle("lit", i < n); l.classList.toggle("now", i === n - 1); });
}
li.forEach((l, i) => $("button", l).addEventListener("click", () => { clearTimeout(timer); stage_(i + 1); }));
if (calm) stage_(4); else {
  stage_(0);
  const start = () => {
    if (steps.getBoundingClientRect().top > innerHeight * .65) return;
    removeEventListener("scroll", start); removeEventListener("resize", start);
    let n = 0; (function go() { stage_(++n); if (n < 4) timer = setTimeout(go, 2700); })();
  };
  addEventListener("scroll", start, { passive: true }); addEventListener("resize", start); start();
}

// Логотипы: догружаем всю строку чуть раньше, чем она покажется, чтобы ни один не всплывал на ходу
const line = $(".run");
new IntersectionObserver((es, io) => { if (es.some(e => e.isIntersecting)) { io.disconnect(); $$("img", line).forEach(i => i.loading = "eager"); } }, { rootMargin: "1600px 0px" }).observe($(".brands"));

// Заявка: ответы складываются в готовое сообщение WhatsApp, на сайте ничего не хранится
const brief = $(".brief"), send = $("#send"), wa = send.href;
function pack() {
  const on = n => $$(`[name=${n}]:checked`, brief).map(e => e.value), need = on("need"), when = on("when")[0], txt = $("textarea", brief).value.trim();
  const msg = ["Здравствуйте, Дмитрий! Пишу с вашего сайта."]; if (need.length) msg.push("Нужно: " + need.join(", ")); if (when) msg.push("Дедлайн до: " + when); if (txt) msg.push("О проекте: " + txt);
  send.href = wa + "?text=" + encodeURIComponent(msg.join("\n"));
}
brief.addEventListener("input", pack); send.addEventListener("click", pack); brief.addEventListener("submit", e => e.preventDefault()); pack();
$$("[data-pick]").forEach(a => a.addEventListener("click", () => { $$("[name=need]", brief).forEach(c => { if (c.value === a.dataset.pick) c.checked = true; }); pack(); }));

// Дедлайн: кнопка раскрывает список дней
const pick = $(".pick"), days = $(".days"), due = on => { pick.setAttribute("aria-expanded", on); if (on) (days.querySelector(":checked") || $("input", days)).focus({ preventScroll: true }); if (on) { const b = days.getBoundingClientRect(), o = b.bottom + 16 - innerHeight; if (o > 0) scrollBy({ top: o, behavior: calm ? "instant" : "smooth" }); } };
pick.addEventListener("click", () => due(pick.getAttribute("aria-expanded") !== "true"));
days.addEventListener("change", () => { const v = days.querySelector(":checked").value; $("span", pick).textContent = v; pick.classList.add("set"); });
// Стрелками список листается, закрывает его выбор мышью, пальцем или Enter
days.addEventListener("click", e => { if (e.target.name === "when" && e.detail) { due(false); pick.focus({ preventScroll: true }); } });
$(".due").addEventListener("keydown", e => { if ((e.key === "Escape" || e.key === "Enter") && pick.getAttribute("aria-expanded") === "true" && e.target !== pick) { e.preventDefault(); due(false); pick.focus({ preventScroll: true }); } });
addEventListener("pointerdown", e => { if (!e.target.closest || !e.target.closest(".due")) due(false); }, { passive: true });

// Сердечки: удар, покачивание и стайка маленьких сердец
$$(".like").forEach(b => b.addEventListener("click", () => {
  if (calm || !b.animate) return;
  const ease = "cubic-bezier(.2,.8,.2,1)";
  $("svg", b).animate([{ transform: "rotate(0) scale(1)" }, { transform: "rotate(-13deg) scale(.9)", offset: .12 }, { transform: "rotate(15deg) scale(1.16)", offset: .34 }, { transform: "rotate(-9deg) scale(1.05)", offset: .56 }, { transform: "rotate(5deg) scale(1.02)", offset: .78 }, { transform: "rotate(0) scale(1)" }], { duration: 900, easing: "ease-out" });
  $(".hrt", b).animate([{ transform: "scale(1)" }, { transform: "scale(1.55)", offset: .2 }, { transform: "scale(.86)", offset: .42 }, { transform: "scale(1.28)", offset: .62 }, { transform: "scale(1)" }], { duration: 820, easing: "ease-out" });
  for (let i = 0; i < 7; i++) {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), q = document.createElementNS("http://www.w3.org/2000/svg", "path"); s.setAttribute("viewBox", "22 15 32 29"); s.setAttribute("class", "fly"); q.setAttribute("d", $(".hrt", b).getAttribute("d")); s.append(q); b.append(s);
    const x = (i - 3) * 25 + (Math.random() - .5) * 26, y = -86 - Math.random() * 74, z = .5 + Math.random() * .7, r = (Math.random() - .5) * 70;
    s.animate([{ transform: "translate(0,0) scale(.2)", opacity: 0 }, { transform: `translate(${x * .5}px,${y * .45}px) scale(${z}) rotate(${r * .4}deg)`, opacity: 1, offset: .3 }, { transform: `translate(${x}px,${y}px) scale(${z * .7}) rotate(${r}deg)`, opacity: 0 }], { duration: 1150 + Math.random() * 500, delay: i * 28, easing: ease, fill: "both" }).onfinish = () => s.remove();
  }
}));

// Кот в конце страницы: три «мяу», на четвёртый раз он доволен и мурчит, дальше его не беспокоим
const bye = $(".bye"), says = $(".say1", bye), calmCat = says.textContent, MEOW = ["Мяу. Ну вот, разбудили.", "Мяу! Теперь чешите за ухом.", "Мяу. Левее. Ещё левее."];
let taps = 0, nap = 0, voice = null;
bye.addEventListener("click", () => {
  if (taps > 3) return;
  const n = taps++; bye.classList.add("met"); clearTimeout(nap); if (voice) voice.pause();
  voice = new Audio(n < 3 ? `audio/cat${n + 1}.m4a` : "audio/purr.m4a"); voice.play().catch(() => {});
  bye.classList.remove("up_");
  if (n === 3) { bye.classList.add("end", "hum"); hold("cat", true); says.textContent = "Мур-р-р… Всё, вы официально друзья."; setTimeout(() => { bye.classList.remove("hum"); hold("cat", false); }, 8200); return; }
  says.textContent = MEOW[n]; void bye.offsetWidth; bye.classList.add("up_");
  nap = setTimeout(() => { bye.classList.remove("up_"); says.textContent = calmCat; }, 3200);
});

// Кнопка наверх
const up = $(".up"), rush = $$(".rush"), streaks = $(".streaks");
function seeUp() {
  const p = Math.min(1, Math.max(0, scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight)));
  up.style.opacity = p.toFixed(3); up.style.visibility = p > .03 ? "visible" : "hidden";
}
addEventListener("scroll", seeUp, { passive: true }); addEventListener("resize", seeUp); seeUp();
// Тихий вжух: шум через фильтр, который пробегает вверх и вниз. Файл не нужен
let ac = null;
function whoosh(sec) {
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume();
    const t = ac.currentTime, n = Math.round(ac.sampleRate * sec), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), lp = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = buf; f.type = "bandpass"; f.Q.value = .9; lp.type = "lowpass"; lp.frequency.value = 2600;
    f.frequency.setValueAtTime(220, t); f.frequency.exponentialRampToValueAtTime(1500, t + sec * .3); f.frequency.exponentialRampToValueAtTime(260, t + sec);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.085, t + sec * .28); g.gain.exponentialRampToValueAtTime(.0001, t + sec);
    s.connect(f).connect(lp).connect(g).connect(ac.destination); s.start(t); s.stop(t + sec);
  } catch {}
}
// Чем выше скорость, тем сильнее размытие по краям и штрихи по бокам
let trip = 0;
function land() { cancelAnimationFrame(trip); trip = 0; rush.forEach(r => { r.classList.remove("go"); r.style.backdropFilter = r.style.webkitBackdropFilter = ""; }); streaks.style.opacity = 0; }
up.addEventListener("click", () => {
  if (trip) return;
  if (calm) { scrollTo(0, 0); return; }
  const from = scrollY, ms = Math.min(1500, 750 + from * .1), t0 = performance.now(); let last = from, lt = t0;
  whoosh(ms / 1000 * 1.9); rush.forEach(r => r.classList.add("go"));
  trip = requestAnimationFrame(function fly(t) {
    const k = Math.min(1, Math.max(0, (t - t0) / ms)), e = k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2, y = from * (1 - e);
    scrollTo({ top: y, behavior: "instant" });
    const v = Math.min(1, Math.max(0, (last - y) / Math.max(4, t - lt) / 9)) ** .6; last = y; lt = t;
    streaks.style.opacity = (v * .55).toFixed(2);
    // Вся картинка смазана, к левому и правому краю вдвое сильнее
    rush.forEach((r, i) => r.style.backdropFilter = r.style.webkitBackdropFilter = `blur(${(v * (i ? 11 : 5)).toFixed(1)}px)`);
    if (k < 1) trip = requestAnimationFrame(fly); else land();
  });
});
["wheel", "touchstart"].forEach(n => addEventListener(n, () => trip && land(), { passive: true }));

const top_ = $(".top"), stick = () => top_.classList.toggle("on", scrollY > 24);
addEventListener("scroll", stick, { passive: true }); stick();
show(0);

// Повторные заходы: картинки и шрифты из кэша браузера, страница и код всегда свежие (sw.js)
if ("serviceWorker" in navigator && location.protocol === "https:") addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
