/* www.byrobes.com/support — help videos, question search, ?from=app.
   Videos come from /data/help-videos.json (one entry per video; topic chips are its distinct topics).
   /support/videos/<slug> opens the page with that video selected (server.js serves this page there). */
(function () {
  'use strict';

  var IN_APP = document.documentElement.classList.contains('in-app');
  var QUERY = IN_APP ? '?from=app' : '';
  var SITE = 'https://www.byrobes.com';
  var PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z"/></svg>';

  // ── Counting: www runs no analytics yet. Each view fires `robes:support` on window
  // (and Plausible if it is ever added), with from=app|web so app traffic can be told apart.
  function track(name, props) {
    props = props || {};
    props.from = IN_APP ? 'app' : 'web';
    try { window.dispatchEvent(new CustomEvent('robes:support', { detail: { name: name, props: props } })); } catch (e) {}
    if (window.plausible) window.plausible(name, { props: props });
  }
  track('Support view', { path: location.pathname });

  var $ = function (id) { return document.getElementById(id); };
  var list = $('video-list'), chips = $('video-topics'), video = $('player-video');
  var videos = [], topics = [], topic = null, current = null;

  function slugFromPath() {
    var m = location.pathname.match(/^\/support\/videos\/([a-z0-9-]+)\/?$/);
    return m ? m[1] : null;
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function bySlug(slug) { for (var i = 0; i < videos.length; i++) if (videos[i].slug === slug) return videos[i]; return null; }

  // ── Topic chips (one now; more appear as topics are added) ──
  function paintChips() {
    chips.innerHTML = topics.map(function (t) {
      var n = videos.filter(function (v) { return v.topic === t; }).length;
      return '<button type="button" class="sp-chip" data-topic="' + esc(t) + '" aria-pressed="' + (t === topic) + '">' + esc(t) + '<span>' + n + '</span></button>';
    }).join('');
  }

  // ── The list of the chosen topic's videos ──
  function paintList() {
    var n = 0;
    list.innerHTML = videos.filter(function (v) { return v.topic === topic; }).map(function (v) {
      n += 1;
      return '<li data-slug="' + v.slug + '"><button type="button" class="sp-row" data-slug="' + v.slug + '" aria-current="' + (current === v) + '">' +
        '<span class="sp-disc">' + PLAY + '</span>' +
        '<span class="sp-thumb" aria-hidden="true">' + (v.poster ? '<img src="' + v.poster + '" alt="" loading="lazy" decoding="async">' : '') + '<span>' + PLAY + '</span></span>' +
        '<span class="sp-row-txt"><span class="sp-row-num">' + pad(n) + '</span><span class="sp-row-t">' + esc(v.title) + '</span><span class="sp-row-d">' + esc(v.description) + '</span></span>' +
        '</button></li>';
    }).join('');
    filter();
  }

  // ── Select a video: the player shows it, the row is marked, the address becomes its own ──
  function select(v, opts) {
    opts = opts || {};
    if (!v) return;
    if (v.topic !== topic) { topic = v.topic; paintChips(); }
    current = v;
    paintList();
    $('player-title').textContent = v.title;
    video.poster = v.poster || '';
    if (video.getAttribute('src') !== v.file) { video.src = v.file; }
    resetCopy();
    if (opts.address !== false && window.history && history.replaceState) {
      try { history.replaceState(null, '', '/support/videos/' + v.slug + location.search); } catch (e) {}
    }
    if (opts.play) {
      var p = video.play(); if (p && p.catch) p.catch(function () {});
      track('Help video', { slug: v.slug });
    }
    if (opts.scroll) {
      var top = $('player').getBoundingClientRect().top;
      var stuck = getComputedStyle($('player')).position === 'sticky';
      if (!stuck || top < 0 || top > window.innerHeight * 0.6) $(stuck ? 'videos' : 'player').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  // ── In the app a tap plays the video full screen (a <dialog>; iPhone goes native full screen) ──
  var dlg = $('video-dialog'), dvid = dlg.querySelector('video');
  function playFull(v) {
    track('Help video', { slug: v.slug });
    if (typeof dlg.showModal !== 'function') { location.href = v.file; return; }
    $('video-dialog-t').textContent = v.title;
    dvid.poster = v.poster || ''; dvid.src = v.file;
    dlg.showModal();
    var p = dvid.play(); if (p && p.catch) p.catch(function () {});
  }
  dlg.addEventListener('close', function () { dvid.pause(); dvid.removeAttribute('src'); dvid.load(); });
  dvid.addEventListener('webkitendfullscreen', function () { if (dlg.open) dlg.close(); });

  list.addEventListener('click', function (e) {
    var b = e.target.closest('.sp-row'); if (!b) return;
    var v = bySlug(b.getAttribute('data-slug'));
    if (IN_APP) { current = v; return playFull(v); }
    select(v, { play: true, scroll: true });
  });
  chips.addEventListener('click', function (e) {
    var b = e.target.closest('.sp-chip'); if (!b) return;
    var first = videos.filter(function (v) { return v.topic === b.getAttribute('data-topic'); })[0];
    select(first);
  });

  // ── Copy link: the selected video's own address ──
  var copyBtn = $('copy-link'), copyTxt = copyBtn.querySelector('span'), copyTimer;
  function resetCopy() { clearTimeout(copyTimer); copyTxt.textContent = 'Copy link'; }
  function copied() { copyTxt.textContent = 'Link copied'; clearTimeout(copyTimer); copyTimer = setTimeout(resetCopy, 2400); }
  copyBtn.addEventListener('click', function () {
    if (!current) return;
    var url = SITE + '/support/videos/' + current.slug;
    function fallback() {
      var t = document.createElement('textarea'); t.value = url; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select();
      try { document.execCommand('copy'); copied(); } catch (e) {}
      t.remove();
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(copied, fallback);
    else fallback();
    track('Help video link copied', { slug: current.slug });
  });

  // ── FAQ "Watch" links: select that video and bring the player into view ──
  function addWatchLinks() {
    [].forEach.call(document.querySelectorAll('#faq-list details[data-video]'), function (d) {
      var v = bySlug(d.getAttribute('data-video')); if (!v || d.querySelector('.sp-watch')) return;
      var a = document.createElement('a');
      a.className = 'sp-watch'; a.href = '/support/videos/' + v.slug + QUERY;
      a.innerHTML = '<span>' + PLAY + '</span>Watch: ' + esc(v.title);
      a.addEventListener('click', function (e) { e.preventDefault(); select(v, { scroll: true }); });
      d.querySelector('.sp-a').appendChild(a);
    });
  }

  // ── Search: one box filters videos and questions alike ──
  var input = $('help-search');
  var faqs = [].slice.call(document.querySelectorAll('#faq-list details'));
  var groups = [].slice.call(document.querySelectorAll('#faq-list .sp-group'));
  function norm(s) { return String(s).toLowerCase().replace(/[’']/g, "'"); }
  function words() { return norm(input.value).split(/\s+/).filter(Boolean); }
  function hits(text, w) { text = norm(text); return w.every(function (x) { return text.indexOf(x) !== -1; }); }
  function filter() {
    var w = words(), firstFaq = null, anyVideo = false;
    [].forEach.call(list.children, function (li) {
      var v = bySlug(li.getAttribute('data-slug'));
      var hit = !w.length || hits(v.title + ' ' + v.description + ' ' + v.topic, w);
      li.hidden = !hit; if (hit) anyVideo = true;
    });
    $('videos').hidden = !!w.length && !anyVideo;
    faqs.forEach(function (d) {
      var hit = !w.length || hits(d.textContent, w);
      d.hidden = !hit; if (hit && !firstFaq) firstFaq = d;
    });
    groups.forEach(function (g) { g.hidden = !g.querySelector('details:not([hidden])'); });
    $('faq-none').hidden = !w.length || !!firstFaq || anyVideo;
    $('questions').querySelector('.sp-q-head').hidden = !!w.length && !firstFaq && anyVideo;
    return { faq: firstFaq, video: anyVideo };
  }
  input.addEventListener('input', function () {
    var r = filter();
    if (words().length && r.faq) faqs.forEach(function (d) { d.open = d === r.faq; });
  });
  $('help-search-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var r = filter();
    var target = r.video ? $('videos') : $('questions');
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    input.blur();
  });

  // ── Load the videos ──
  fetch('/data/help-videos.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (data) {
    videos = data || [];
    if (!videos.length) { $('videos').hidden = true; return; }
    videos.forEach(function (v) { if (topics.indexOf(v.topic) === -1) topics.push(v.topic); });
    $('video-count').textContent = videos.length;
    var deep = bySlug(slugFromPath());
    topic = (deep || videos[0]).topic;
    paintChips();
    select(deep || videos[0], { address: !!deep });
    addWatchLinks();
    if (deep) {
      track('Help video link', { slug: deep.slug });
      var row = list.querySelector('[data-slug="' + deep.slug + '"]');
      (IN_APP && row ? row : $('videos')).scrollIntoView({ block: IN_APP ? 'center' : 'start' });
    }
  }).catch(function () { $('videos').hidden = true; });
})();
