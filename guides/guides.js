// guides.js: topic filter on the guides index, current-section highlight in the table of contents.
(function () {
  'use strict';
  var chips = document.querySelectorAll('.g-chip');
  for (var i = 0; i < chips.length; i++) chips[i].addEventListener('click', function () {
    var c = this.getAttribute('data-cat');
    for (var j = 0; j < chips.length; j++) chips[j].classList.toggle('active', chips[j] === this);
    var cards = document.querySelectorAll('.g-grid .g-card');
    for (var k = 0; k < cards.length; k++) cards[k].hidden = !!c && cards[k].getAttribute('data-cat') !== c;
  });
  var links = document.querySelectorAll('.g-toc a');
  if (!links.length || !('IntersectionObserver' in window)) return;
  var map = {};
  for (var n = 0; n < links.length; n++) map[links[n].getAttribute('href').slice(1)] = links[n];
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      for (var m = 0; m < links.length; m++) links[m].classList.remove('on');
      var a = map[e.target.id]; if (a) a.classList.add('on');
    });
  }, { rootMargin: '0px 0px -70% 0px' });
  Object.keys(map).forEach(function (id) { var h = document.getElementById(id); if (h) io.observe(h); });
})();
