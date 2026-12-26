// The asset library: every category with a picture, then its assets by section, each drawn by the
// game's own renderer (pictures/, made by scripts/draw-asset-pictures.mjs).
import { icon } from '../../ui/icons.js';
import { ASSET_CATEGORIES, ASSET_LIBRARY } from '../../../public/world-builder/assets.js';

// Older worlds still use a few assets that newer ones have replaced.
const OFFERED = ASSET_LIBRARY.filter((a) => !a.older);
// Each category's icon, and the asset that stands for it.
const FACES = {
  buildings: ['building', 'building/house'],
  homes: ['home', 'home/bergen'],
  town: ['city', 'town/pool'],
  landmarks: ['castle', 'landmark/macedon'],
  modular: ['wall', 'modular/stairs'],
  furniture: ['furniture', 'furniture/sofa'],
  garden: ['flower', 'garden/flowers'],
  nature: ['tree', 'nature/broadleaf'],
  water: ['water', 'water/waterfall'],
  infrastructure: ['traffic', 'infra/bus-stop'],
  vehicles: ['car', 'vehicle/fire'],
  people: ['person', 'person/technician'],
  animals: ['paw', 'animal/cow'],
  iot: ['device', 'iot/fan'],
};
const escape = (s) =>
  String(s ?? '').replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c],
  );
export const pictureOf = (id) => `pictures/${id}.webp`;
export const categoryIcon = (category, size = 16) => icon(FACES[category]?.[0] || 'object', size);
const metres = (v) => String(Math.round(v * 10) / 10);
const sizeText = (a) => (a.size ? `${metres(a.size[0])} × ${metres(a.size[2])} m` : '');
const wordsOf = new Map(
  OFFERED.map((a) => [
    a.id,
    // Every word after a space, so that a search finds the start of words: tree, not street.
    [
      '',
      a.name,
      a.id,
      a.subcategory,
      ASSET_CATEGORIES.find((c) => c.id === a.category)?.name,
      ...(a.tags || []),
    ]
      .join(' ')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' '),
  ]),
);
// The assets that have every word of a search, in the library's order.
export function searchAssets(text, { category = 'all', only = null } = {}) {
  const words = text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  return OFFERED.filter(
    (a) =>
      (category === 'all' || a.category === category) &&
      (!only || only.has(a.id)) &&
      words.every((w) => wordsOf.get(a.id).includes(' ' + w)),
  );
}

const picture = (id) =>
  `<img src="${pictureOf(escape(id))}" alt="" loading="lazy" decoding="async" draggable="false" />`;
function card(a, favourites) {
  const kept = favourites.has(a.id);
  return `
    <div class="wb-asset-card" role="button" tabindex="0" data-asset="${escape(a.id)}" title="Place ${escape(a.name)}">
      ${picture(a.id)}
      <button class="fav-btn" data-fav="${escape(a.id)}" aria-pressed="${kept}" title="${kept ? 'Remove from favourites' : 'Add to favourites'}">${icon('star', 14)}</button>
      <span class="name">${escape(a.name)}</span>
      <span class="meta">${sizeText(a)}</span>
    </div>`;
}
const plainCard = (attribute, id, name, meta, face) => `
    <div class="wb-asset-card" role="button" tabindex="0" ${attribute}="${escape(id)}" title="Place ${escape(name)}">
      <span class="blank">${icon(face, 28)}</span>
      <span class="name">${escape(name)}</span>
      <span class="meta">${escape(meta)}</span>
    </div>`;
const nothing = (text) => `<p class="wb-empty">${text}</p>`;
// Assets under a heading for each section, or each category.
function sections(assets, favourites, headingOf) {
  const groups = new Map();
  for (const a of assets) {
    const heading = headingOf(a);
    if (!groups.has(heading)) groups.set(heading, []);
    groups.get(heading).push(a);
  }
  return [...groups]
    .map(
      ([heading, list]) => `
      <section class="wb-section">
        <h3>${escape(heading)} <span>${list.length}</span></h3>
        <div class="wb-asset-cards">${list.map((a) => card(a, favourites)).join('')}</div>
      </section>`,
    )
    .join('');
}

// Draws the library into `grid`, and where one is in it into `trail`. Only what has changed is
// drawn again, so that the list stays where it was scrolled to.
export class AssetLibrary {
  constructor({ grid, trail, onCategory, onAsset, onPrefab, onFavourite }) {
    this.grid = grid;
    this.trail = trail;
    this.drawn = '';
    trail.addEventListener('click', (e) => {
      if (e.target.closest('[data-cat]')) onCategory(e.target.closest('[data-cat]').dataset.cat);
    });
    const open = (e) => {
      const at = (name) => e.target.closest(`[data-${name}]`)?.dataset[name];
      if (at('fav')) onFavourite(at('fav'));
      else if (at('cat')) onCategory(at('cat'));
      else if (at('asset')) onAsset(at('asset'));
      else if (at('prefab')) onPrefab(at('prefab'));
      else return false;
      return true;
    };
    grid.addEventListener('click', open);
    grid.addEventListener('keydown', (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && !e.target.closest('button') && open(e))
        e.preventDefault();
    });
    // An asset without a picture yet shows its category's icon.
    grid.addEventListener(
      'error',
      (e) => {
        const holder = e.target.closest?.('[data-asset], [data-cat]');
        if (e.target.tagName !== 'IMG' || !holder) return;
        const id = holder.dataset.asset,
          category = holder.dataset.cat || OFFERED.find((a) => a.id === id)?.category;
        e.target.outerHTML = `<span class="blank">${categoryIcon(category, 28)}</span>`;
      },
      true,
    );
  }
  // view: { category, search, favouritesOnly, favourites: Set, prefabs, imported, placing, placingPrefab }
  show(view) {
    const { category, search, favouritesOnly, favourites, prefabs, imported } = view,
      q = search.trim().toLowerCase(),
      named = (list) => list.filter((it) => !q || it.name.toLowerCase().includes(q)),
      only = favouritesOnly ? favourites : null;
    let html;
    if (category === 'prefabs') {
      const list = named(prefabs);
      html = list.length
        ? `<div class="wb-asset-cards">${list
            .map((p) =>
              plainCard('data-prefab', p.id, p.name, `${p.items.length} objects`, 'layers'),
            )
            .join('')}</div>`
        : nothing(
            'No prefabs yet. Select some objects in the world, then choose Save as prefab on the right.',
          );
    } else if (category === 'imported') {
      const list = named(imported);
      html = list.length
        ? `<div class="wb-asset-cards">${list
            .map((a) =>
              plainCard('data-asset', 'imported/' + a.id, a.name, `Scale ${a.scale}`, 'cube'),
            )
            .join('')}</div>`
        : nothing('No imported models yet. Add a .glb or .gltf file in the Project panel.');
    } else if (category === 'all' && !q && !only) {
      const tile = (id, name, count, face) => `
        <button class="wb-category" data-cat="${id}">
          ${face}
          <span class="name">${escape(name)}</span>
          <span class="meta">${count}</span>
        </button>`;
      html = `<div class="wb-categories">${[
        ...ASSET_CATEGORIES.map((c) =>
          tile(
            c.id,
            c.name,
            OFFERED.filter((a) => a.category === c.id).length,
            picture(FACES[c.id]?.[1] || ''),
          ),
        ),
        tile(
          'prefabs',
          'My prefabs',
          prefabs.length,
          `<span class="blank">${icon('layers', 28)}</span>`,
        ),
        tile(
          'imported',
          'Imported models',
          imported.length,
          `<span class="blank">${icon('cube', 28)}</span>`,
        ),
      ].join('')}</div>`;
    } else {
      const found = searchAssets(q, { category, only });
      html = found.length
        ? sections(found, favourites, (a) =>
            category === 'all'
              ? ASSET_CATEGORIES.find((c) => c.id === a.category).name
              : a.subcategory,
          )
        : nothing(
            q
              ? `Nothing called “${escape(search.trim())}” here.${category === 'all' ? '' : ' Go back to search every category.'}`
              : 'No favourites here yet. Use the star on an asset to keep it here.',
          );
    }
    const name =
        { prefabs: 'My prefabs', imported: 'Imported models' }[category] ||
        ASSET_CATEGORIES.find((c) => c.id === category)?.name,
      trail =
        category === 'all'
          ? ''
          : `<button class="button" data-cat="all" title="Back to every category">${icon('back', 14)}All assets</button><strong>${escape(name)}</strong>`;
    if (this.trail.innerHTML !== trail) {
      this.trail.innerHTML = trail;
      this.trail.hidden = !trail;
    }
    if (html !== this.drawn) {
      const place = `${category}|${q}|${favouritesOnly}`;
      this.drawn = html;
      this.grid.innerHTML = html;
      if (place !== this.place) this.grid.scrollTop = 0;
      this.place = place;
    }
    for (const el of this.grid.querySelectorAll('.wb-asset-card'))
      el.classList.toggle(
        'active',
        el.dataset.prefab
          ? el.dataset.prefab === view.placingPrefab
          : el.dataset.asset === view.placing,
      );
  }
}
