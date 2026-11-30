(() => {
  const root = document.querySelector('.shell');

  const start = Date.UTC(2027, 0, 1);
  const end = Date.UTC(2030, 0, 1);
  const dayMs = 86400000;
  const dayCount = (end - start) / dayMs;
  const dollars = new Intl.NumberFormat('es-MX', {maximumFractionDigits:0});
  const capitalFormat = new Intl.NumberFormat('es-MX', {minimumFractionDigits:2, maximumFractionDigits:2});
  const decimal = new Intl.NumberFormat('es-MX', {maximumFractionDigits:2});
  const monthName = new Intl.DateTimeFormat('es-MX', {month:'short', year:'2-digit', timeZone:'UTC'});
  const dateName = new Intl.DateTimeFormat('es-MX', {day:'numeric', month:'short', year:'numeric', timeZone:'UTC'});
  const scenarios = [
    {key:'baseline', label:'Sin salto'},
    {key:'early', label:'Caída temprana', shock:Date.UTC(2027, 3, 15), rally:Date.UTC(2027, 5, 15)},
    {key:'late', label:'Caída tardía', shock:Date.UTC(2029, 3, 15), rally:Date.UTC(2029, 5, 15)}
  ];

  const minTotalCapital = 1;
  const maxTotalCapital = 100000000;
  const core = [
    ['capital', 'Capital inicial total (USDT)', 2000, minTotalCapital, maxTotalCapital],
    ['operatingPct', 'Aporte a operativo (%)', 25, 1, 100],
    ['factor', 'Precio final del activo (×)', 5, 0.01, 1000],
    ['gridApr', 'Rejilla anual en rango (%)', 300, 0, 1000],
    ['minimumReinvestment', 'Reinversión mínima (USDT)', 50.25, 0, 1000000]
  ];
  const risk = [
    ['drop', 'Caída abrupta (%)', 55, 1, 99.9],
    ['rise', 'Rebote abrupto (%)', 60, 1, 500]
  ];
  const modelSettings = {
    leverage:3, lower:30, upper:25, maintenancePct:1, fundingPct:8
  };
  const capitalShares = { '1:0':1, '1:1':1 / 2, '1:2':1 / 3, '1:3':1 / 4, '1:4':1 / 5, '0:1':0 };

  function field([key, label, value, min, max]) {
    return `<label class="form-label">${label}
      <input class="form-control" name="${key}" type="number" value="${value}" min="${min}" max="${max}" step="any">
    </label>`;
  }

  root.querySelector('.core').innerHTML = `
    <label class="form-label">Monto que ingresas
      <select class="form-select" name="capitalBasis">
        <option value="total">Capital inicial total</option>
        <option value="operating">Capital operativo</option>
      </select>
    </label>${core.map(field).join('')}
    <label class="form-label">Reparto de ganancia de rejilla
      <select class="form-select" name="gridAllocation">
        <option value="1:0">100% a capital</option>
        <option value="1:1">1 a capital / 1 a margen</option>
        <option value="1:2">1 a capital / 2 a margen</option>
        <option value="1:3">1 a capital / 3 a margen</option>
        <option value="1:4">1 a capital / 4 a margen</option>
        <option value="0:1">100% a margen</option>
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
    const inRangeDailyRate = settings.gridApr / 100 / 365;
    const dailyFunding = settings.fundingPct / 100 / 365;
    const capitalShare = capitalShares[settings.gridAllocation] ?? 1;
    let operating = settings.capital * settings.operatingPct / 100;
    let quantity = operating * settings.leverage;
    let cost = quantity;
    let realizedGrid = 0;
    let pending = 0;
    let funding = 0;
    let price = 1;
    let rangeCenter = 1;
    let equity = settings.capital;
    let firstReinvestment = null;
    let exit = equity <= quantity * maintenance ? {status:'Margen inicial insuficiente', time:start} : null;
    if (exit) equity = 0;
    const markedEquity = () => settings.capital + realizedGrid - funding + quantity * price - cost;
    const months = [];
    let openingEquity = settings.capital;
    let monthlyGrid = 0;
    let monthlyOut = 0;

    for (let day = 0; day < dayCount; day++) {
      const time = start + day * dayMs;
      const date = new Date(time);
      const multiplier = time === scenario.shock ? dropFactor : time === scenario.rally ? riseFactor : driftFactor;
      price *= multiplier;

      if (!exit) {
        funding += quantity * price * dailyFunding;
        equity = markedEquity();

        if (equity <= quantity * price * maintenance) {
          exit = {status:'Liquidado', time};
          equity = 0;
        } else {
          const below = price < rangeCenter * (1 - settings.lower / 100);
          const above = price > rangeCenter * (1 + settings.upper / 100);
          if (below || above) {
            monthlyOut++;
            if (above) rangeCenter = price;
          } else {
            const profit = operating * inRangeDailyRate * dailyActivity[day % dailyActivity.length];
            monthlyGrid += profit;
            realizedGrid += profit;
            pending += profit;
          }
          if (pending > 0 && pending >= settings.minimumReinvestment) {
            const capitalAmount = pending * capitalShare;
            const marginAmount = pending - capitalAmount;
            // Grid profits are already part of equity. Only the capital allocation adds exposure.
            const addedNotional = capitalAmount * settings.leverage;
            quantity += addedNotional / price;
            cost += addedNotional;
            operating += capitalAmount;
            firstReinvestment ??= {time, amount:pending, capitalAmount, marginAmount};
            pending = 0;
          }

          equity = markedEquity();
          if (equity <= quantity * price * maintenance) {
            exit = {status:'Liquidado', time};
            equity = 0;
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
    return {months, exit, equity, funding, realizedGrid, price, scenario, firstReinvestment};
  }

  const controls = Array.from(root.querySelectorAll('.core input, .core select, .risk input, .filters select'));
  const defaults = Object.fromEntries(controls.map(input => [input.name, input.value]));
  const alert = root.querySelector('[role=alert]');
  const results = root.querySelector('.results');
  const capitalInput = root.querySelector('input[name=capital]');
  const allocationInput = root.querySelector('input[name=operatingPct]');
  const basisInput = root.querySelector('select[name=capitalBasis]');
  const breakdown = root.querySelector('#capital-breakdown');
  const allocationBreakdown = root.querySelector('#allocation-breakdown');
  let previousBasis = basisInput.value;

  function splitCapital(amount, operatingPct, basis) {
    const share = operatingPct / 100;
    const total = basis === 'operating' ? amount / share : amount;
    const operating = basis === 'operating' ? amount : amount * share;
    return {total, operating, margin:total - operating};
  }

  function setCapitalBounds() {
    const fraction = basisInput.value === 'operating' && allocationInput.value && allocationInput.validity.valid
      ? allocationInput.valueAsNumber / 100 : 1;
    capitalInput.min = minTotalCapital * fraction;
    capitalInput.max = maxTotalCapital * fraction;
  }

  function render() {
    setCapitalBounds();
    capitalInput.closest('label').firstChild.textContent = basisInput.value === 'operating'
      ? 'Capital operativo (USDT)' : 'Capital inicial total (USDT)';
    const invalid = controls.find(input => input.type === 'number' && (!input.value || !input.validity.valid));
    alert.hidden = !invalid;
    results.hidden = Boolean(invalid);
    if (invalid) {
      const label = invalid.closest('label').firstChild.textContent.trim();
      alert.textContent = `${label}. Introduce un valor entre ${invalid.min} y ${invalid.max}.`;
      breakdown.textContent = '';
      allocationBreakdown.textContent = '';
      return false;
    }

    const values = Object.fromEntries(controls.map(input => [
      input.name, input.type === 'number' ? input.valueAsNumber : input.value
    ]));
    const {total, operating, margin} = splitCapital(values.capital, values.operatingPct, values.capitalBasis);
    values.capital = total;
    breakdown.textContent = `Capital inicial total ${capitalFormat.format(total)} USDT · Capital operativo ${capitalFormat.format(operating)} USDT · Margen de seguridad inicial ${capitalFormat.format(margin)} USDT`;
    const capitalShare = capitalShares[values.gridAllocation];
    allocationBreakdown.textContent = `Reparto diario al acumular ${capitalFormat.format(values.minimumReinvestment)} USDT o más · ${decimal.format(capitalShare * 100)}% a capital operativo y ${decimal.format((1 - capitalShare) * 100)}% a margen.`;
    const outcomes = scenarios.map(scenario => simulate({...modelSettings, ...values}, scenario));
    const selected = outcomes.find(outcome => outcome.scenario.key === values.scenario);
    results.querySelector('.comparison tbody').innerHTML = outcomes.map(({scenario, exit, equity}) => `
      <tr><th scope="row">${scenario.label}</th><td class="text-end">${dollars.format(equity)}</td>
      <td>${exit ? `${exit.status} · ${dateName.format(exit.time)}` : 'Fin del plazo'}</td></tr>`).join('')
      + `<tr><th scope="row">Spot</th><td class="text-end">${dollars.format(values.capital * values.factor)}</td><td>Fin del plazo</td></tr>`;
    const {scenario, firstReinvestment} = selected;
    const events = scenario.shock
      ? `−${decimal.format(values.drop)}% el ${dateName.format(scenario.shock)} · +${decimal.format(values.rise)}% el ${dateName.format(scenario.rally)}`
      : 'Variación gradual del precio';
    results.querySelector('.event-line').textContent = events;
    const splitDescription = firstReinvestment?.marginAmount > 0
      ? ` · capital ${capitalFormat.format(firstReinvestment.capitalAmount)} y margen ${capitalFormat.format(firstReinvestment.marginAmount)}`
      : '';
    results.querySelector('.reinvestment-line').textContent = firstReinvestment
      ? `Primer reparto el ${dateName.format(firstReinvestment.time)} · ${capitalFormat.format(firstReinvestment.amount)} USDT${splitDescription}`
      : 'Sin repartos en el plazo';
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
    for (const input of controls) {
      if (input === capitalInput) continue;
      const value = saved?.[input.name];
      input.value = typeof value === 'string' ? value : defaults[input.name];
      if (!input.value || !input.validity.valid) input.value = defaults[input.name];
    }
    setCapitalBounds();
    const defaultCapital = basisInput.value === 'operating'
      ? Number(defaults.capital) * allocationInput.valueAsNumber / 100 : defaults.capital;
    capitalInput.value = saved?.capital ?? defaultCapital;
    if (!capitalInput.value || !capitalInput.validity.valid) capitalInput.value = defaultCapital;
    previousBasis = basisInput.value;
    render();
  }

  root.addEventListener('asset-selected', event => restore(event.detail));
  root.addEventListener('input', event => {
    if (!controls.includes(event.target)) return;
    if (event.target === basisInput && basisInput.value !== previousBasis) {
      if (capitalInput.value && capitalInput.validity.valid && allocationInput.value && allocationInput.validity.valid) {
        const split = splitCapital(capitalInput.valueAsNumber, allocationInput.valueAsNumber, previousBasis);
        const next = basisInput.value === 'operating' ? split.operating : split.total;
        capitalInput.value = Number(next.toPrecision(14));
      }
      previousBasis = basisInput.value;
    }
    if (!render()) return;
    const values = Object.fromEntries(controls.map(input => [input.name,input.value]));
    root.dispatchEvent(new CustomEvent('simulation-updated', {detail:values}));
  });
  render();
})();
