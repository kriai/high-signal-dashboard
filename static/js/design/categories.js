/* Each category's ink and mark. Four inks, so categories share them; the mark
   is what tells two blue cards apart. Anything not listed (including a new
   category a source introduces) falls back to charcoal and the plain ring.

   A classic script rather than a module, so dashboard.js can read it the
   same way /lab does: window.HSDesign.categoryStyle(name). */
(function () {
  'use strict';

  var CATEGORIES = [
    { name: 'Models & Releases',         ink: 'orange', symbol: 'cat-models' },
    { name: 'Funding & M&A',             ink: 'orange', symbol: 'cat-funding' },
    { name: 'AI Tools & Agents',         ink: 'orange', symbol: 'cat-agents' },
    { name: 'Science & Space',           ink: 'orange', symbol: 'cat-science' },
    { name: 'AI Research',               ink: 'blue',   symbol: 'cat-research' },
    { name: 'Crypto & Fintech',          ink: 'blue',   symbol: 'cat-crypto' },
    { name: 'Security',                  ink: 'blue',   symbol: 'cat-security' },
    { name: 'Big Tech',                  ink: 'blue',   symbol: 'cat-bigtech' },
    { name: 'Enterprise AI',             ink: 'blue',   symbol: 'cat-enterprise' },
    { name: 'Chips & Hardware',          ink: 'olive',  symbol: 'cat-chips' },
    { name: 'Business & Markets',        ink: 'olive',  symbol: 'cat-business' },
    { name: 'Policy & Regulation',       ink: 'olive',  symbol: 'cat-policy' },
    { name: 'Data & Infrastructure',     ink: 'olive',  symbol: 'cat-data' },
    { name: 'Engineering & Open Source', ink: 'char',   symbol: 'cat-engineering' },
    { name: 'Other',                     ink: 'char',   symbol: 'cat-other' }
  ];

  var FALLBACK = { ink: 'char', symbol: 'cat-other' };
  var byName = {};
  CATEGORIES.forEach(function (category) { byName[category.name] = category; });

  window.HSDesign = {
    categories: CATEGORIES,
    categoryStyle: function (name) {
      return byName[name] || { name: name, ink: FALLBACK.ink, symbol: FALLBACK.symbol };
    }
  };
})();
