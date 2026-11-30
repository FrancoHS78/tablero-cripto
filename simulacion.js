(() => {
  const root = document.querySelector('.shell');

  function localCalendarDay(now = new Date()) {
    return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  }

  const start = localCalendarDay();
  const end = Date.UTC(2030, 0, 1);
  const dayMs = 86400000;
  const dayCount = (end - start) / dayMs;
  const dollars = new Intl.NumberFormat('es-MX', {maximumFractionDigits:0});
  const signedDollars = new Intl.NumberFormat('es-MX', {maximumFractionDigits:0, signDisplay:'exceptZero'});
  const capitalFormat = new Intl.NumberFormat('es-MX', {minimumFractionDigits:2, maximumFractionDigits:2});
  const decimal = new Intl.NumberFormat('es-MX', {maximumFractionDigits:2});
  const marginPercentFormat = new Intl.NumberFormat('es-MX', {minimumFractionDigits:1, maximumFractionDigits:1});
  const priceChangeFormat = new Intl.NumberFormat('es-MX', {style:'percent', minimumFractionDigits:1, maximumFractionDigits:1, signDisplay:'exceptZero'});
  const monthName = new Intl.DateTimeFormat('es-MX', {month:'short', year:'2-digit', timeZone:'UTC'});
  const dateName = new Intl.DateTimeFormat('es-MX', {day:'numeric', month:'short', year:'numeric', timeZone:'UTC'});
  function makeScenarios(from, count) {
    const baseline = {key:'baseline', label:'Sin caída abrupta', events:[]};
    if (count < 3) return [baseline];
    // Keep the timing of both shocks and rebounds proportionate to the remaining horizon.
    const event = (shockOffset, rallyOffset, firstDay, lastDay) => {
      const shockDay = Math.max(firstDay, Math.min(lastDay - 1, Math.round(count * shockOffset / 1096)));
      const rallyDay = Math.min(lastDay, Math.max(shockDay + 1, Math.round(count * rallyOffset / 1096)));
      return {shock:from + shockDay * dayMs, rally:from + rallyDay * dayMs, rallyDay};
    };
    const early = event(104, 165, 0, count >= 5 ? count - 3 : count - 1);
    const late = event(835, 896, 0, count - 1);
    const outcomes = [baseline,
      {key:'early', label:'Caída temprana', events:[early]},
      {key:'late', label:'Caída tardía', events:[late]}
    ];
    if (count >= 5) {
      const second = event(835, 896, early.rallyDay + 1, count - 1);
      outcomes.push({key:'both', label:'Temprana + tardía', events:[early, second]});
    }
    return outcomes;
  }

  const scenarios = makeScenarios(start, dayCount);

  function makeDailyPriceMoves(from, count) {
    // Synthetic monthly log-return adjustments, with daily swings around each month's trend.
    const monthlyMoves = [
      0.07, 0.09, -0.17, 0.05, -0.10, 0.12, 0.04, -0.23,
      0.15, 0.08, -0.07, 0.02, 0.11, -0.14, 0.06, 0.14,
      -0.21, 0.10, -0.04, 0.07, 0.04, -0.12, 0.13, 0.02
    ];
    const first = new Date(from);
    return Array.from({length:count}, (_, day) => {
      const date = new Date(from + day * dayMs);
      const year = date.getUTCFullYear();
      const month = date.getUTCMonth();
      const monthIndex = (year - first.getUTCFullYear()) * 12 + month - first.getUTCMonth();
      const daysInMonth = (Date.UTC(year, month + 1, 1) - Date.UTC(year, month, 1)) / dayMs;
      const dailySwing = 0.013 * Math.sin(day * 2 * Math.PI / 9) + 0.008 * Math.sin(day * 2 * Math.PI / 17);
      return monthlyMoves[monthIndex % monthlyMoves.length] / daysInMonth + dailySwing;
    });
  }

  const dailyPriceMoves = makeDailyPriceMoves(start, dayCount);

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
  const legacyCapitalPct = { '1:0':100, '2:1':200 / 3, '1:1':50, '1:2':100 / 3, '1:3':25, '1:4':20, '0:1':0 };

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
    <label class="form-label">Rejilla a capital (%)
      <input class="form-control" name="capitalProfitPct" type="number" value="100" min="0" max="100" step="0.01">
    </label>
    <label class="form-label">Rejilla a margen (%)
      <input class="form-control" name="marginProfitPct" type="number" value="0" min="0" max="100" step="0.01">
    </label>`;
  root.querySelector('.risk').innerHTML = risk.map(field).join('');
  const yearSelect = root.querySelector('select[name=year]');
  const scenarioSelect = root.querySelector('select[name=scenario]');
  for (let year = new Date(start).getUTCFullYear(); year < 2030; year++) {
    yearSelect.add(new Option(String(year)));
  }
  yearSelect.add(new Option('Todos', 'all'));
  for (const scenario of scenarios) scenarioSelect.add(new Option(scenario.label, scenario.key));
  scenarioSelect.value = dayCount >= 3 ? 'early' : 'baseline';
  root.querySelector('#simulation-period').textContent = dayCount > 0
    ? `Del ${dateName.format(start)} al ${dateName.format(end - dayMs)}`
    : `El plazo de simulación terminó el ${dateName.format(end - dayMs)}.`;

  function simulate(settings, scenario) {
    const dropFactor = 1 - settings.drop / 100;
    const riseFactor = 1 + settings.rise / 100;
    const eventFactors = new Map(scenario.events.flatMap(({shock, rally}) => [[shock, dropFactor], [rally, riseFactor]]));
    const ordinaryPriceMove = dailyPriceMoves.reduce((sum, move, day) =>
      eventFactors.has(start + day * dayMs) ? sum : sum + move, 0);
    const eventPriceMove = scenario.events.length * Math.log(dropFactor * riseFactor);
    // Fit the same terminal multiple after ordinary volatility and any exact event jumps.
    const dailyDrift = (Math.log(settings.factor) - ordinaryPriceMove - eventPriceMove)
      / (dayCount - eventFactors.size);
    const dailyActivity = [1.7, 0.15, 1.25, 0.55, 1.55, 0.65, 1.15];
    const maintenance = settings.maintenancePct / 100;
    const inRangeDailyRate = settings.gridApr / 100 / 365;
    const dailyFunding = settings.fundingPct / 100 / 365;
    const capitalShare = settings.capitalProfitPct / 100;
    let operating = settings.capital * settings.operatingPct / 100;
    const initialSafetyMargin = settings.capital - operating;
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
    const positionPnl = () => quantity * price - cost;
    const markedEquity = () => settings.capital + realizedGrid - funding + positionPnl();
    const months = [];
    let openingEquity = settings.capital;
    let openingPrice = price;
    let monthlyGrid = 0;
    let monthlyOut = 0;

    for (let day = 0; day < dayCount; day++) {
      const time = start + day * dayMs;
      const date = new Date(time);
      price *= eventFactors.get(time) ?? Math.exp(dailyDrift + dailyPriceMoves[day]);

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
        const distributedGrid = realizedGrid - pending;
        const safetyMargin = initialSafetyMargin + distributedGrid * (1 - capitalShare);
        months.push({
          time, year:date.getUTCFullYear(), grid:monthlyGrid, pnl:equity - openingEquity,
          priceChange:price / openingPrice - 1,
          floatingPnl:exit ? null : positionPnl(),
          equityAdjustment:exit ? null : pending - funding,
          equity, out:monthlyOut, closed: Boolean(exit && exit.time < time - (date.getUTCDate() - 1) * dayMs),
          operating: exit ? null : operating,
          safetyMargin: exit ? null : safetyMargin,
          safetyMarginPct: exit ? null : 100 * safetyMargin / (settings.capital + distributedGrid),
          equityBufferPct: exit ? null : 100 * (equity - operating) / equity
        });
        openingEquity = equity;
        openingPrice = price;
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
  const capitalProfitInput = root.querySelector('input[name=capitalProfitPct]');
  const marginProfitInput = root.querySelector('input[name=marginProfitPct]');
  const basisInput = root.querySelector('select[name=capitalBasis]');
  const breakdown = root.querySelector('#capital-breakdown');
  const allocationBreakdown = root.querySelector('#allocation-breakdown');
  let previousBasis = basisInput.value;

  function syncProfitSplit(source, value = source.valueAsNumber, allowBlank = false) {
    const points = Math.min(10000, Math.max(0, Math.round((Number.isFinite(value) ? value : 0) * 100)));
    const other = source === capitalProfitInput ? marginProfitInput : capitalProfitInput;
    other.value = (10000 - points) / 100;
    if ((!allowBlank || source.value !== '') && source.valueAsNumber !== points / 100) {
      source.value = points / 100;
    }
  }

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
    if (dayCount <= 0) {
      results.hidden = true;
      return false;
    }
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
    allocationBreakdown.textContent = `Reparto diario al acumular ${capitalFormat.format(values.minimumReinvestment)} USDT o más · ${decimal.format(values.capitalProfitPct)}% a capital operativo y ${decimal.format(values.marginProfitPct)}% a margen.`;
    const outcomes = scenarios.map(scenario => simulate({...modelSettings, ...values}, scenario));
    const selected = outcomes.find(outcome => outcome.scenario.key === values.scenario);
    results.querySelector('.comparison tbody').innerHTML = outcomes.map(({scenario, exit, equity}) => `
      <tr><th scope="row">${scenario.label}</th><td class="text-end">${dollars.format(equity)}</td>
      <td>${exit ? `${exit.status} · ${dateName.format(exit.time)}` : 'Fin del plazo'}</td></tr>`).join('')
      + `<tr><th scope="row">Spot</th><td class="text-end">${dollars.format(values.capital * values.factor)}</td><td>Fin del plazo</td></tr>`;
    const {scenario, firstReinvestment} = selected;
    const events = scenario.events.map(({shock, rally}) =>
      `−${decimal.format(values.drop)}% el ${dateName.format(shock)} · +${decimal.format(values.rise)}% el ${dateName.format(rally)}`);
    results.querySelector('.event-line').textContent = events.length
      ? `Caídas y rebotes programados · ${events.join(' / ')}`
      : 'Trayectoria con retrocesos y recuperaciones, sin desplomes programados.';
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
        <td class="text-end"><span${row.pnl < 0 ? ' class="text-destructive"' : ''}>${dollars.format(row.pnl)}</span><br><small>Activo ${priceChangeFormat.format(row.priceChange)}</small></td>
        <td class="text-end">${row.operating === null ? '—' : dollars.format(row.operating)}</td>
        <td class="text-end${row.floatingPnl < 0 ? ' text-destructive' : ''}">${row.floatingPnl === null ? '—' : dollars.format(row.floatingPnl)}</td>
        <td class="text-end">${row.safetyMargin === null ? '—' : `${dollars.format(row.safetyMargin)}<br><small>${marginPercentFormat.format(row.safetyMarginPct)}%</small>`}</td>
        <td class="text-end equity-column">${dollars.format(row.equity)}${row.equityAdjustment === null ? '' : `<br><small>Ajuste ${signedDollars.format(row.equityAdjustment)}</small>`}</td>
        <td class="text-end">${row.equityBufferPct === null ? '—' : `${marginPercentFormat.format(row.equityBufferPct)}%`}</td>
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
    const oldSplit = legacyCapitalPct[saved?.gridAllocation];
    syncProfitSplit(capitalProfitInput, saved?.capitalProfitPct === undefined && typeof oldSplit === 'number'
      ? oldSplit : capitalProfitInput.valueAsNumber);
    render();
  }

  function saveInputs() {
    if (!render()) return;
    const values = Object.fromEntries(controls.map(input => [input.name,input.value]));
    root.dispatchEvent(new CustomEvent('simulation-updated', {detail:values}));
  }

  root.addEventListener('asset-selected', event => restore(event.detail));
  root.addEventListener('input', event => {
    if (!controls.includes(event.target)) return;
    if (event.target === capitalProfitInput || event.target === marginProfitInput) {
      syncProfitSplit(event.target, event.target.valueAsNumber, true);
    }
    if (event.target === basisInput && basisInput.value !== previousBasis) {
      if (capitalInput.value && capitalInput.validity.valid && allocationInput.value && allocationInput.validity.valid) {
        const split = splitCapital(capitalInput.valueAsNumber, allocationInput.valueAsNumber, previousBasis);
        const next = basisInput.value === 'operating' ? split.operating : split.total;
        capitalInput.value = Number(next.toPrecision(14));
      }
      previousBasis = basisInput.value;
    }
    saveInputs();
  });
  root.addEventListener('focusout', event => {
    if ((event.target === capitalProfitInput || event.target === marginProfitInput) && event.target.value === '') {
      syncProfitSplit(event.target);
      saveInputs();
    }
  });
  render();
})();
