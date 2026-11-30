(() => {
  'use strict';
  const storageKey = 'tablero-cripto-v1';
  const form = document.querySelector('#add-asset');
  const symbolInput = document.querySelector('#symbol');
  const assetSelect = document.querySelector('#asset-select');
  const workspace = document.querySelector('#workspace');
  const simulationLink = document.querySelector('#simulation-link');
  const riskFields = [
    ['mark', 'Precio de marca (USDT)', '0.000000000001'],
    ['liquidation', 'Liquidación tras reinvertir (USDT)', '0'],
    ['stress', 'Caída que quieres soportar (%)', '1', '99.9']
  ];
  const capitalFields = [
    ['capital', 'Capital para simular (USDT)', '1', '100000000'],
    ['operatingPct', 'Aporte a operativo (%)', '1', '100'],
    ['profit', 'Rejilla disponible (USDT)', '0'],
    ['minimumReinvestment', 'Reinversión mínima (USDT)', '0', '1000000'],
    ['gridApr', 'APR de rejilla en rango (%)', '0', '1000'],
    ['factor', 'Precio final para simular (×)', '0.01', '1000']
  ];
  function numberField([key, label, min, max]) {
    return `<label>${label}<input type="number" step="any" min="${min}" ${max ? `max="${max}"` : ''} name="${key}"></label>`;
  }
  document.querySelector('#risk-fields').innerHTML = riskFields.map(numberField).join('');
  document.querySelector('#capital-fields').innerHTML = capitalFields.map(numberField).join('');
  document.querySelector('#tranches').innerHTML = Array.from({ length:3 }, (_, index) => `
    <div class="tranche">
      ${numberField([`level${index}`, `Nivel ${index + 1} (USDT)`, '0.000000000001'])}
      ${numberField([`amount${index}`, 'Aporte planeado (USDT)', '0'])}
      <output id="level-status-${index}"></output>
    </div>`).join('');

  const fields = Array.from(workspace.querySelectorAll('input'));
  let state = { selected:'', assets:[] };
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (Array.isArray(saved?.assets)) state = saved;
  } catch {}
  const entry = () => state.assets.find(asset => asset.symbol === state.selected);
  const percent = new Intl.NumberFormat('es-MX', { maximumFractionDigits:1 });
  const usd = new Intl.NumberFormat('es-MX', { minimumFractionDigits:2, maximumFractionDigits:2 });

  function save() {
    try { localStorage.setItem(storageKey, JSON.stringify(state)); } catch {}
  }
  function paint() {
    const asset = entry();
    assetSelect.replaceChildren();
    if (!asset) assetSelect.add(new Option('Sin activos', ''));
    for (const item of state.assets) assetSelect.add(new Option(item.symbol, item.symbol));
    assetSelect.value = asset?.symbol ?? '';
    workspace.hidden = !asset;
    document.querySelector('#empty').hidden = Boolean(asset);
    simulationLink.href = asset ? `./simulacion.html?activo=${encodeURIComponent(asset.symbol)}` : './simulacion.html';
    if (!asset) return;
    for (const field of fields) field.value = asset.values[field.name] ?? '';
    updateReadouts();
  }
  function updateReadouts() {
    function read(name) {
      const input = fields.find(field => field.name === name);
      return input.validity.valid ? input.valueAsNumber : NaN;
    }
    const mark = read('mark');
    const liq = read('liquidation');
    const stress = read('stress');
    const gap = mark > 0 && liq >= 0 ? 100 * (1 - liq / mark) : NaN;
    const buffer = document.querySelector('#buffer');
    const riskNote = document.querySelector('#risk-note');
    buffer.textContent = Number.isFinite(gap) ? `${percent.format(gap)}%` : '—';
    riskNote.classList.toggle('danger', Number.isFinite(gap) && gap <= stress);
    riskNote.textContent = Number.isFinite(gap)
      ? Number.isFinite(stress) && gap <= stress
        ? 'La reinversión propuesta deja una distancia insuficiente para la caída que quieres soportar.'
        : 'Usa el precio de marca y la liquidación de la vista previa del exchange.'
      : 'Captura el precio de marca y la liquidación que mostraría el exchange después de reinvertir.';
    const profit = read('profit');
    const min = read('minimumReinvestment');
    document.querySelector('#grid-note').textContent = Number.isFinite(profit) && Number.isFinite(min)
      ? profit < min ? `Faltan ${usd.format(min - profit)} USDT para alcanzar el mínimo.` : 'La rejilla disponible alcanza el mínimo.'
      : 'El mínimo de reinversión se puede ajustar por activo.';
    for (let index = 0; index < 3; index++) {
      const level = read(`level${index}`);
      const amount = read(`amount${index}`);
      document.querySelector(`#level-status-${index}`).textContent = level > 0 && amount > 0 && mark > 0
        ? mark <= level ? 'Nivel alcanzado' : 'En espera'
        : '';
    }
  }
  form.addEventListener('submit', event => {
    event.preventDefault();
    const symbol = symbolInput.value.trim().toUpperCase();
    if (!symbol) return;
    if (!state.assets.some(asset => asset.symbol === symbol)) {
      state.assets.push({ symbol, values:{capital:'2000', operatingPct:'25', gridApr:'300', factor:'5', stress:'55', minimumReinvestment:'50.25'} });
    }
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
  workspace.addEventListener('input', event => {
    const asset = entry();
    if (!asset || !fields.includes(event.target)) return;
    if (event.target.validity.valid) {
      asset.values[event.target.name] = event.target.value;
      save();
    }
    updateReadouts();
  });
  paint();
})();
