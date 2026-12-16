/* Each category's ink, mark and picture generator. Four inks, so categories
   share them; the mark is what tells two blue cards apart. The generator draws
   the story's picture, seeded by the story's id, so a story always gets the
   same one. Only line generators are used for stories: the chosen style is
   thin line drawing. Anything not listed (including a new category a source
   introduces) falls back to charcoal, the plain ring and radial lines.
   `short` is the name where space is tight (Latest's topic bar); the full
   name stays everywhere else, and in that bar's tooltip and overflow menu.

   It sets window.HSDesign rather than exporting, a shape kept from before
   the React pages; they import it for that side effect (web/src/lib/
   categories.ts) and read window.HSDesign.categoryStyle(name). */
(function () {
  'use strict';

  var CATEGORIES = [
    { name: 'Models & Releases',         ink: 'orange', symbol: 'cat-models', generator: 'orbital', short: 'Models' },
    { name: 'Funding & M&A',             ink: 'orange', symbol: 'cat-funding', generator: 'spiral', short: 'Funding' },
    { name: 'AI Tools & Agents',         ink: 'orange', symbol: 'cat-agents', generator: 'network', short: 'Agents' },
    { name: 'Science & Space',           ink: 'orange', symbol: 'cat-science', generator: 'orbital', short: 'Science' },
    { name: 'AI Research',               ink: 'blue',   symbol: 'cat-research', generator: 'radial', short: 'Research' },
    { name: 'Crypto & Fintech',          ink: 'blue',   symbol: 'cat-crypto', generator: 'interference', short: 'Crypto' },
    { name: 'Security',                  ink: 'blue',   symbol: 'cat-security', generator: 'interference', short: 'Security' },
    { name: 'Big Tech',                  ink: 'blue',   symbol: 'cat-bigtech', generator: 'globe', short: 'Big Tech' },
    { name: 'Enterprise AI',             ink: 'blue',   symbol: 'cat-enterprise', generator: 'network', short: 'Enterprise' },
    { name: 'Chips & Hardware',          ink: 'olive',  symbol: 'cat-chips', generator: 'circuit', short: 'Chips' },
    { name: 'Business & Markets',        ink: 'olive',  symbol: 'cat-business', generator: 'contour', short: 'Markets' },
    { name: 'Policy & Regulation',       ink: 'olive',  symbol: 'cat-policy', generator: 'contour', short: 'Policy' },
    { name: 'Data & Infrastructure',     ink: 'olive',  symbol: 'cat-data', generator: 'circuit', short: 'Data' },
    { name: 'Engineering & Open Source', ink: 'char',   symbol: 'cat-engineering', generator: 'symbols', short: 'Open source' },
    { name: 'Other',                     ink: 'char',   symbol: 'cat-other', generator: 'radial', short: 'Other' }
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
