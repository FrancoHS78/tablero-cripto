(() => {
  const root = document.getElementById('grid-monthly-2027');
  const assetSymbol = new URLSearchParams(location.search).get('activo') ?? '';
  const storageKey = `tablero-cripto-sim-v1:${assetSymbol}`;
  function readStorage(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  }
  const assets = readStorage('tablero-cripto-v1')?.assets;
  const asset = Array.isArray(assets) ? assets.find(item => item.symbol === assetSymbol) : undefined;
  if (asset) document.querySelector('#asset-caption').textContent = `${asset.symbol} · enero 2027 a diciembre 2029`;

  const start = Date.UTC(2027, 0, 1);
  const end = Date.UTC(2030, 0, 1);
  const dayMs = 86400000;
  const dayCount = (end - start) / dayMs;
  const dollars = new Intl.NumberFormat('es-MX', {maximumFractionDigits:0});
  const decimal = new Intl.NumberFormat('es-MX', {maximumFractionDigits:2});
  const monthName = new Intl.DateTimeFormat('es-MX', {month:'short', year:'2-digit', timeZone:'UTC'});
  const dateName = new Intl.DateTimeFormat('es-MX', {day:'numeric', month:'short', year:'numeric', timeZone:'UTC'});
  const scenarios = [
    {key:'baseline', label:'Sin salto'},
    {key:'early', label:'Caída temprana', shock:Date.UTC(2027, 3, 15), rally:Date.UTC(2027, 5, 15)},
    {key:'late', label:'Caída tardía', shock:Date.UTC(2029, 3, 15), rally:Date.UTC(2029, 5, 15)}
  ];

  const core = [
    ['capital', 'Aporte inicial (USD)', 2000, 1, 100000000],
    ['factor', 'Precio final (×)', 5, 0.01, 1000],
    ['gridApr', 'Rejilla anual en rango (%)', 300, 0, 1000],
    ['minimumReinvestment', 'Reinversión mínima (USD)', 50.25, 0, 1000000],
    ['drop', 'Caída abrupta (%)', 55, 1, 99.9],
    ['rise', 'Subida abrupta (%)', 60, 1, 500]
  ];
  const risk = [
    ['operatingPct', 'Aporte a operativo (%)', 25, 1, 100],
    ['leverage', 'Exposición sobre operativo (×)', 3, 1, 20],
    ['lower', 'Piso del rango (−%)', 30, 1, 99],
    ['upper', 'Techo del rango (+%)', 25, 1, 500],
    ['earningCap', 'Capital que genera rejilla (USD o 0 sin tope)', 0, 0, 100000000],
    ['activityPct', 'Tasa capturada en rango (%)', 100, 0, 100],
    ['minimumBuffer', 'Distancia mínima al reinvertir (%)', 55, 0, 99.9],
    ['maintenancePct', 'Margen de mantenimiento (%)', 1, 0, 20],
    ['fundingPct', 'Costo anual de funding (%)', 8, 0, 200],
    ['stopAt', 'Activar stop en patrimonio (×)', 2, 1, 100000000],
    ['stopDrop', 'Stop desde máximo (% o 0)', 0, 0, 99.9]
  ];

  function field([key, label, value, min, max]) {
    return `<label class="form-label">${label}
      <input class="form-control" name="${key}" type="number" value="${value}" min="${min}" max="${max}" step="any">
    </label>`;
  }

  root.querySelector('.core').innerHTML = core.map(field).join('') + `
    <label class="form-label">Reinvertir rejilla
      <select class="form-select" name="cadence">
        <option value="daily">Diario</option>
        <option value="alternate">Cada dos días</option>
        <option value="trend">Según tendencia</option>
      </select>
    </label>`;
  root.querySelector('.risk').innerHTML = risk.map(field).join('');

  function simulate(settings, scenario) {
    const dropFactor = 1 - settings.drop / 100;
    const riseFactor = 1 + settings.rise / 100;
    const driftFactor = scenario.shock
      ? (settings.factor / (dropFactor * riseFactor)) ** (1 / (dayCount - 2))
      : settings.factor ** (1 / dayCount);
    const dailyActivity = [1.7, 0.15, 1.25, 0.55, 1.55, 0.65, 1.15];
    const maintenance = settings.maintenancePct / 100;
    const inRangeDailyRate = settings.gridApr * settings.activityPct / 10000 / 365;
    const dailyFunding = settings.fundingPct / 100 / 365;
    let operating = settings.capital * settings.operatingPct / 100;
    let quantity = operating * settings.leverage;
    let cost = quantity;
    let realizedGrid = 0;
    let pending = 0;
    let funding = 0;
    let price = 1;
    let rangeCenter = 1;
    let equity = settings.capital;
    let peak = equity;
    let lastReinvested = -1;
    let firstReinvestment = null;
    let stopPeak = settings.stopDrop > 0 && settings.stopAt === 1 ? equity : null;
    let exit = equity <= quantity * maintenance ? {status:'Margen inicial insuficiente', time:start} : null;
    if (exit) equity = 0;
    const markedEquity = () => settings.capital + realizedGrid - funding + quantity * price - cost;
    const liquidation = () => Math.max(0, (cost - settings.capital - realizedGrid + funding) / (quantity * (1 - maintenance)));
    const months = [];
    let openingEquity = settings.capital;
    let monthlyGrid = 0;
    let monthlyOut = 0;
    let shockInfo;

    for (let day = 0; day < dayCount; day++) {
      const time = start + day * dayMs;
      const date = new Date(time);
      const lastPrice = price;
      const multiplier = time === scenario.shock ? dropFactor : time === scenario.rally ? riseFactor : driftFactor;
      price *= multiplier;

      if (!exit) {
        if (time === scenario.shock) {
          shockInfo = {buffer:1 - liquidation() / lastPrice};
        }
        funding += quantity * price * dailyFunding;
        equity = markedEquity();

        if (equity <= quantity * price * maintenance) {
          exit = {status:'Liquidado', time};
          equity = 0;
        } else if (stopPeak !== null && equity <= stopPeak * (1 - settings.stopDrop / 100)) {
          exit = {status:'Stop ejecutado', time};
        } else {
          const below = price < rangeCenter * (1 - settings.lower / 100);
          const above = price > rangeCenter * (1 + settings.upper / 100);
          if (below || above) {
            monthlyOut++;
            if (above) rangeCenter = price;
          } else {
            const earningCapital = Math.min(operating, settings.earningCap || Infinity);
            const profit = earningCapital * inRangeDailyRate * dailyActivity[day % dailyActivity.length];
            monthlyGrid += profit;
            realizedGrid += profit;
            pending += profit;
            const reinvest = settings.cadence === 'daily'
              || day - lastReinvested >= 2
              || (settings.cadence === 'trend' && price <= lastPrice);
            if (reinvest && pending > 0 && pending >= settings.minimumReinvestment) {
              const addedNotional = pending * settings.leverage;
              const newQuantity = quantity + addedNotional / price;
              const newCost = cost + addedNotional;
              const newLiquidation = Math.max(0, (newCost - settings.capital - realizedGrid + funding) / (newQuantity * (1 - maintenance)));
              const minimumBuffer = settings.minimumBuffer / 100;
              if (minimumBuffer === 0 || newLiquidation < price * (1 - minimumBuffer)) {
                quantity = newQuantity;
                cost = newCost;
                operating += pending;
                firstReinvestment ??= {time, amount:pending};
                pending = 0;
                lastReinvested = day;
              }
            }
          }
          equity = markedEquity();
          if (equity <= quantity * price * maintenance) {
            exit = {status:'Liquidado', time};
            equity = 0;
          } else {
            peak = Math.max(peak, equity);
            if (settings.stopDrop > 0 && peak >= settings.capital * settings.stopAt) stopPeak = peak;
          }
        }

      }

      if (new Date(time + dayMs).getUTCDate() === 1) {
        months.push({
          time, year:date.getUTCFullYear(), grid:monthlyGrid, pnl:equity - openingEquity,
          equity, out:monthlyOut, closed: Boolean(exit && exit.time < time - (date.getUTCDate() - 1) * dayMs)
        });
        openingEquity = equity;
        monthlyGrid = 0;
        monthlyOut = 0;
      }
    }
    return {months, exit, equity, funding, realizedGrid, price, shockInfo, scenario, firstReinvestment};
  }

  const inputs = Array.from(root.querySelectorAll('input, select'));
  const dashboardValues = asset?.values ?? {};
  const mapped = {...dashboardValues, minimumBuffer:dashboardValues.stress};
  for (const input of inputs) {
    if (input.type !== 'number' || !mapped[input.name]) continue;
    const before = input.value;
    input.value = mapped[input.name];
    if (!input.value || !input.validity.valid) input.value = before;
  }
  const defaults = Object.fromEntries(inputs.map(input => [input.name, input.value]));
  const alert = root.querySelector('[role=alert]');
  const results = root.querySelector('.results');

  function render() {
    const invalid = inputs.find(input => input.type === 'number' && (!input.value || !input.validity.valid));
    alert.hidden = !invalid;
    results.hidden = Boolean(invalid);
    if (invalid) {
      const label = invalid.closest('label').firstChild.textContent.trim();
      alert.textContent = `${label}. Introduce un valor entre ${invalid.min} y ${invalid.max}.`;
      return false;
    }

    const values = Object.fromEntries(inputs.map(input => [
      input.name, input.type === 'number' ? input.valueAsNumber : input.value
    ]));
    const outcomes = scenarios.map(scenario => simulate(values, scenario));
    const selected = outcomes.find(outcome => outcome.scenario.key === values.scenario);
    results.querySelector('.comparison tbody').innerHTML = outcomes.map(({scenario, exit, equity}) => `
      <tr><th scope="row">${scenario.label}</th><td class="text-end">${dollars.format(equity)}</td>
      <td>${exit ? `${exit.status} · ${dateName.format(exit.time)}` : 'Fin del plazo'}</td></tr>`).join('')
      + `<tr><th scope="row">Spot</th><td class="text-end">${dollars.format(values.capital * values.factor)}</td><td>Fin del plazo</td></tr>`;
    const {scenario, shockInfo, firstReinvestment} = selected;
    const events = scenario.shock
      ? `−${decimal.format(values.drop)}% el ${dateName.format(scenario.shock)} · +${decimal.format(values.rise)}% el ${dateName.format(scenario.rally)}`
      : 'Variación gradual del precio';
    const cushion = shockInfo
      ? ` · Distancia a liquidación antes de la caída ${decimal.format(shockInfo.buffer * 100)}%`
      : '';
    results.querySelector('.event-line').textContent = events + cushion;
    results.querySelector('.reinvestment-line').textContent = firstReinvestment
      ? `Primera reinversión el ${dateName.format(firstReinvestment.time)} · USD ${decimal.format(firstReinvestment.amount)}`
      : 'Sin reinversiones en el plazo';
    results.querySelector('.monthly tbody').innerHTML = selected.months
      .filter(row => values.year === 'all' || row.year === Number(values.year))
      .map(row => `<tr><th scope="row">${monthName.format(row.time)}</th>
        <td class="text-end">${dollars.format(row.grid)}</td>
        <td class="text-end">${dollars.format(row.pnl)}</td>
        <td class="text-end">${dollars.format(row.equity)}</td>
        <td class="text-end">${row.closed ? '—' : row.out}</td></tr>`).join('');
    return true;
  }

  function restore(saved) {
    for (const input of inputs) {
      const value = saved?.[input.name];
      const available = input.tagName !== 'SELECT' || Array.from(input.options).some(option => option.value === value);
      input.value = typeof value === 'string' && available ? value : defaults[input.name];
    }
    if (!render()) {
      for (const input of inputs) input.value = defaults[input.name];
      render();
    }
  }

  root.addEventListener('input', render);
  root.addEventListener('change', () => {
    if (!render()) return;
    const saved = Object.fromEntries(inputs.map(input => [input.name, input.value]));
    try { localStorage.setItem(storageKey, JSON.stringify(saved)); } catch {}
  });
  restore(readStorage(storageKey));
})();
