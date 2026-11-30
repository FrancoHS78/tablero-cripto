(() => {
  'use strict';
  const storageKey = 'tablero-cripto-v1';
  const root = document.querySelector('.shell');
  const form = document.querySelector('#add-asset');
  const symbolInput = document.querySelector('#symbol');
  const assetSelect = document.querySelector('#asset-select');

  function read(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  }

  const stored = read(storageKey);
  const state = Array.isArray(stored?.assets) ? stored : { selected:'', assets:[] };
  const requested = new URLSearchParams(location.search).get('activo');
  if (state.assets.some(asset => asset.symbol === requested)) state.selected = requested;

  function save() {
    try { localStorage.setItem(storageKey, JSON.stringify(state)); } catch {}
  }
  function selectedAsset() {
    return state.assets.find(asset => asset.symbol === state.selected);
  }
  function paint() {
    const asset = selectedAsset();
    assetSelect.replaceChildren(new Option('Sin activo', ''));
    for (const item of state.assets) assetSelect.add(new Option(item.symbol, item.symbol));
    assetSelect.value = asset?.symbol ?? '';
    const prior = read(`tablero-cripto-sim-v1:${asset?.symbol ?? ''}`);
    const setup = asset?.simulation ?? (asset ? {...asset.values, ...prior} : state.genericSimulation ?? prior);
    root.dispatchEvent(new CustomEvent('asset-selected', {detail:setup}));
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    const symbol = symbolInput.value.trim().toUpperCase();
    if (!symbol) return;
    if (!state.assets.some(asset => asset.symbol === symbol)) state.assets.push({symbol});
    state.selected = symbol;
    symbolInput.value = '';
    save();
    paint();
  });
  assetSelect.addEventListener('change', () => {
    state.selected = assetSelect.value;
    save();
    paint();
  });
  root.addEventListener('simulation-updated', event => {
    const asset = selectedAsset();
    if (asset) asset.simulation = event.detail;
    else state.genericSimulation = event.detail;
    save();
  });
  paint();
})();
