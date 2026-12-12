// ====================================================================
// nav.js  —  Two-level navigation
// ====================================================================

var NAV_GROUPS = [
  {
    id: 'home',
    label: ' Home',
    tabs: []
  },
  {
    id: 'calculator',
    label: ' Calculator',
    tabs: [
      { id: 'calc',        label: 'Laminate Calculator'    },
      { id: 'sensitivity', label: 'Sensitivity & Optimizer'},
      { id: 'arrhenius',   label: 'Arrhenius Predictor'   },
      { id: 'standards',   label: 'Test Standards'        }
    ]
  },
  {
    id: 'food',
    label: ' Food ',
    tabs: [
      { id: 'shelflife',  label: 'Shelf Life'          },
      { id: 'carbonfp',   label: 'Carbon Footprint'    },
      { id: 'headspace',  label: 'MAP / O₂ Evolution'  },
      { id: 'ppwr-label', label: 'PPWR Label Generator'}
    ]
  },
  {
    id: 'biomedical',
    label: ' Biomedical ',
    tabs: [
      { id: 'pharma-mvtr',   label: 'MVTR / ICH Conditions'},
      { id: 'pharma-uptake', label: 'Desiccant Sizing Calculator' }
    ]
  },
  {
    id: 'photovoltaic',
    label: ' Photovoltaic ',
    tabs: [
      { id: 'pv-lifetime', label: 'Photovoltaic Module Degradation' }
    ]
  },
  {
    id: 'print3d',
    label: ' 3D Printing ',
    tabs: [
      { id: 'print3d',    label: 'Filament Storage'    },
      { id: 'p3-drying',  label: 'Drying Guide'        },
      { id: 'p3-compare', label: 'Material Comparison' }
    ]
  },
  {
    id: 'community',
    label: ' Database',
    tabs: [
      { id: 'materials', label: 'Materials'},
      { id: 'laminates', label: 'Laminates'},
      { id: 'bags',      label: 'Storage Bags'},
      { id: 'filaments', label: '3D Filaments'}
    ]
  },
];

// ------------------------------------------------------------------
// Helpers
// ------------------------------------------------------------------
function getActiveGroup() {
  if (State.tab === 'home') return 'home';
  for (var i = 0; i < NAV_GROUPS.length; i++) {
    var g = NAV_GROUPS[i];
    for (var j = 0; j < g.tabs.length; j++) {
      if (g.tabs[j].id === State.tab) return g.id;
    }
  }
  return 'calculator';
}

// ------------------------------------------------------------------
// renderNav  — the only navigation renderer (two-level tabs)
// ------------------------------------------------------------------
function renderNav() {
  var activeGroup = getActiveGroup();

  // ── Top nav ──────────────────────────────────────────────────────
  var topHtml = '';
  for (var i = 0; i < NAV_GROUPS.length; i++) {
    var g        = NAV_GROUPS[i];
    var isActive = (g.id === activeGroup);

    var dot = '';

    if (g.id === 'home') {
      topHtml += '<button class="nav-tab' + (isActive ? ' active' : '') +
        '" data-group="home"' +
        ' onclick="onGroupClick(\'home\')">' +
        'Home' +
        '</button>';
    } else {
      topHtml += '<button class="nav-tab' + (isActive ? ' active' : '') +
        '" data-group="' + g.id + '"' +
        ' onclick="onGroupClick(\'' + g.id + '\')">' +
        dot + g.label +
        '</button>';
    }
  }

  // Static guides open as normal pages, styled like the other tabs
  topHtml += '<a class="nav-tab" href="guides/">Guides</a>';
  document.getElementById('nav-tabs').innerHTML = topHtml;

  // ── Sub nav ───────────────────────────────────────────────────────
  var subEl = document.getElementById('nav-subtabs');
  if (!subEl) return;

  var activeGroupObj = null;
  for (var k = 0; k < NAV_GROUPS.length; k++) {
    if (NAV_GROUPS[k].id === activeGroup) { activeGroupObj = NAV_GROUPS[k]; break; }
  }

  if (!activeGroupObj || activeGroupObj.tabs.length === 0) {
    subEl.style.display = 'none';
    return;
  }

  subEl.style.display = 'flex';
  var subHtml = '';
  for (var j = 0; j < activeGroupObj.tabs.length; j++) {
    var tab = activeGroupObj.tabs[j];
    subHtml += '<button class="nav-subtab' + (State.tab === tab.id ? ' active' : '') +
      '"' + (State.tab === tab.id ? ' aria-current="page"' : '') +
      ' onclick="onSubTabClick(\'' + tab.id + '\')">' + tab.label + '</button>';
  }
  subEl.innerHTML = subHtml;
}

// ------------------------------------------------------------------
// Click handlers
// ------------------------------------------------------------------
function onGroupClick(groupId) {
  if (groupId === 'home') { goTo('home'); return; }

  var g = null;
  for (var i = 0; i < NAV_GROUPS.length; i++) {
    if (NAV_GROUPS[i].id === groupId) { g = NAV_GROUPS[i]; break; }
  }
  if (!g || g.tabs.length === 0) return;

  // Stay on current sub-tab if already inside this group
  for (var j = 0; j < g.tabs.length; j++) {
    if (g.tabs[j].id === State.tab) { goTo(State.tab); return; }
  }
  goTo(g.tabs[0].id);
}

function onSubTabClick(tabId) {
  goTo(tabId);
}
