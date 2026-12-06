/* Each category's ink, mark and picture generator. Four inks, so categories
   share them; the mark is what tells two blue cards apart. The generator draws
   the story's picture, seeded by the story's id, so a story always gets the
   same one. Only line generators are used for stories: the chosen style is
   thin line drawing. Anything not listed (including a new category a source
   introduces) falls back to charcoal, the plain ring and radial lines.

   A classic script rather than a module, so dashboard.js can read it the
   same way /lab does: window.HSDesign.categoryStyle(name). */
(function () {
  'use strict';

  var CATEGORIES = [
    { name: 'Models & Releases',         ink: 'orange', symbol: 'cat-models', generator: 'orbital' },
    { name: 'Funding & M&A',             ink: 'orange', symbol: 'cat-funding', generator: 'spiral' },
    { name: 'AI Tools & Agents',         ink: 'orange', symbol: 'cat-agents', generator: 'network' },
    { name: 'Science & Space',           ink: 'orange', symbol: 'cat-science', generator: 'orbital' },
    { name: 'AI Research',               ink: 'blue',   symbol: 'cat-research', generator: 'radial' },
    { name: 'Crypto & Fintech',          ink: 'blue',   symbol: 'cat-crypto', generator: 'interference' },
    { name: 'Security',                  ink: 'blue',   symbol: 'cat-security', generator: 'interference' },
    { name: 'Big Tech',                  ink: 'blue',   symbol: 'cat-bigtech', generator: 'globe' },
    { name: 'Enterprise AI',             ink: 'blue',   symbol: 'cat-enterprise', generator: 'network' },
    { name: 'Chips & Hardware',          ink: 'olive',  symbol: 'cat-chips', generator: 'circuit' },
    { name: 'Business & Markets',        ink: 'olive',  symbol: 'cat-business', generator: 'contour' },
    { name: 'Policy & Regulation',       ink: 'olive',  symbol: 'cat-policy', generator: 'contour' },
    { name: 'Data & Infrastructure',     ink: 'olive',  symbol: 'cat-data', generator: 'circuit' },
    { name: 'Engineering & Open Source', ink: 'char',   symbol: 'cat-engineering', generator: 'symbols' },
    { name: 'Other',                     ink: 'char',   symbol: 'cat-other', generator: 'radial' }
  ];

  var FALLBACK = { ink: 'char', symbol: 'cat-other', generator: 'radial' };
  var byName = {};
  CATEGORIES.forEach(function (category) { byName[category.name] = category; });

  window.HSDesign = {
    categories: CATEGORIES,
    categoryStyle: function (name) {
      return byName[name] ||
        { name: name, ink: FALLBACK.ink, symbol: FALLBACK.symbol, generator: FALLBACK.generator };
    }
  };
})();
