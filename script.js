document.addEventListener('DOMContentLoaded', () => {
    // Input elements
    const celsiusInput = document.getElementById('celsius');
    const fahrenheitInput = document.getElementById('fahrenheit');
    const kelvinInput = document.getElementById('kelvin');
    const rankineInput = document.getElementById('rankine');
    const reaumurInput = document.getElementById('reaumur');

    // Control elements
    const advancedToggle = document.getElementById('advanced-toggle');
    const advancedScales = document.getElementById('advanced-scales');
    const clearHistoryBtn = document.getElementById('clear-history');
    const historyList = document.getElementById('history-list');

    // Visualizer elements
    const thermoLiquid = document.getElementById('thermo-liquid');
    const svgTicks = document.getElementById('ticks');
    const svgTickLabels = document.getElementById('tick-labels');
    const overlayValue = document.getElementById('overlay-value');
    const overlayDesc = document.getElementById('overlay-desc');

    const visToggleC = document.getElementById('vis-toggle-c');
    const visToggleF = document.getElementById('vis-toggle-f');
    const visToggleK = document.getElementById('vis-toggle-k');

    // State
    let currentCelsius = 0;
    let visualizerUnit = 'C'; // 'C', 'F', or 'K'
    let history = JSON.parse(localStorage.getItem('temp_conv_history')) || [];
    let historyDebounceTimer;

    // Advanced scale collapse/expand
    advancedToggle.addEventListener('click', () => {
        const isExpanded = advancedToggle.getAttribute('aria-expanded') === 'true';
        advancedToggle.setAttribute('aria-expanded', !isExpanded);
        advancedScales.classList.toggle('show');
        advancedScales.setAttribute('aria-hidden', isExpanded);
    });

    // Copy to clipboard functionality
    document.querySelectorAll('.copy-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const inputId = btn.id.replace('copy-', '');
            const inputEl = document.getElementById(inputId);
            
            if (inputEl && inputEl.value !== '') {
                const textToCopy = inputEl.value;
                navigator.clipboard.writeText(textToCopy).then(() => {
                    btn.classList.add('copied');
                    setTimeout(() => {
                        btn.classList.remove('copied');
                    }, 1500);
                }).catch(err => {
                    console.error('Failed to copy text: ', err);
                });
            }
        });
    });

    // Presets
    document.querySelectorAll('.preset-card').forEach(card => {
        card.addEventListener('click', () => {
            const cVal = parseFloat(card.dataset.celsius);
            updateAllFromCelsius(cVal, null);
            saveToHistoryDelayed(cVal, 'preset');
        });
    });

    // Temperature conversion formulas
    const convert = {
        celsius: {
            toFahrenheit: c => c * 9/5 + 32,
            toKelvin: c => c + 273.15,
            toRankine: c => (c + 273.15) * 9/5,
            toReaumur: c => c * 4/5
        },
        fahrenheit: {
            toCelsius: f => (f - 32) * 5/9
        },
        kelvin: {
            toCelsius: k => k - 273.15
        },
        rankine: {
            toCelsius: r => (r - 491.67) * 5/9
        },
        reaumur: {
            toCelsius: re => re * 5/4
        }
    };

    // Update all inputs and visualizer based on a Celsius value
    // excludeInputId: the ID of the input that is currently being typed in, to avoid cursor jumps
    function updateAllFromCelsius(cVal, excludeInputId) {
        // Clamp to Absolute Zero
        if (cVal < -273.15) {
            cVal = -273.15;
        }

        currentCelsius = cVal;

        // Calculate other values
        const fVal = convert.celsius.toFahrenheit(cVal);
        const kVal = convert.celsius.toKelvin(cVal);
        const raVal = convert.celsius.toRankine(cVal);
        const reVal = convert.celsius.toReaumur(cVal);

        // Precision formatting (max 4 decimal places, remove trailing zeros)
        const formatVal = (val) => {
            return parseFloat(val.toFixed(4)).toString();
        };

        // Update inputs
        if (excludeInputId !== 'celsius') celsiusInput.value = formatVal(cVal);
        if (excludeInputId !== 'fahrenheit') fahrenheitInput.value = formatVal(fVal);
        if (excludeInputId !== 'kelvin') kelvinInput.value = formatVal(kVal);
        if (excludeInputId !== 'rankine') rankineInput.value = formatVal(raVal);
        if (excludeInputId !== 'reaumur') reaumurInput.value = formatVal(reVal);

        // Update active input styles/values if empty values are cleared
        if (isNaN(cVal)) {
            clearAllInputs();
            return;
        }

        updateVisualizer();
    }

    function clearAllInputs() {
        celsiusInput.value = '';
        fahrenheitInput.value = '';
        kelvinInput.value = '';
        rankineInput.value = '';
        reaumurInput.value = '';
        overlayValue.textContent = '--';
        overlayDesc.textContent = 'Enter Value';
        
        // Reset thermometer height to minimum
        thermoLiquid.setAttribute('height', '10');
        thermoLiquid.setAttribute('y', '165');
        setThermoTheme('cold');
    }

    // Set liquid visualizer theme colors
    function setThermoTheme(theme) {
        const svg = document.querySelector('.thermometer-svg');
        if (theme === 'cold') {
            svg.style.setProperty('--temp-theme-start', 'var(--temp-cold-start)');
            svg.style.setProperty('--temp-theme-end', 'var(--temp-cold-end)');
            svg.style.setProperty('--temp-theme-glow', 'var(--temp-cold-glow)');
        } else if (theme === 'mild') {
            svg.style.setProperty('--temp-theme-start', 'var(--temp-mild-start)');
            svg.style.setProperty('--temp-theme-end', 'var(--temp-mild-end)');
            svg.style.setProperty('--temp-theme-glow', 'var(--temp-mild-glow)');
        } else if (theme === 'warm') {
            svg.style.setProperty('--temp-theme-start', 'var(--temp-warm-start)');
            svg.style.setProperty('--temp-theme-end', 'var(--temp-warm-end)');
            svg.style.setProperty('--temp-theme-glow', 'var(--temp-warm-glow)');
        } else if (theme === 'hot') {
            svg.style.setProperty('--temp-theme-start', 'var(--temp-hot-start)');
            svg.style.setProperty('--temp-theme-end', 'var(--temp-hot-end)');
            svg.style.setProperty('--temp-theme-glow', 'var(--temp-hot-glow)');
        }
    }

    // Setup bounds and configuration for visualizer based on unit
    const visConfigs = {
        C: { min: -40, max: 120, format: v => `${v.toFixed(1)}°C` },
        F: { min: -40, max: 248, format: v => `${v.toFixed(1)}°F` },
        K: { min: 233.15, max: 393.15, format: v => `${v.toFixed(1)} K` }
    };

    function updateVisualizer() {
        const config = visConfigs[visualizerUnit];
        let displayVal = currentCelsius;
        if (visualizerUnit === 'F') {
            displayVal = convert.celsius.toFahrenheit(currentCelsius);
        } else if (visualizerUnit === 'K') {
            displayVal = convert.celsius.toKelvin(currentCelsius);
        }

        // Overlay text
        overlayValue.textContent = config.format(displayVal);

        // Description text based on Celsius temperature
        let desc = 'Comfortable';
        let theme = 'mild';

        if (currentCelsius < 0) {
            desc = 'Freezing';
            theme = 'cold';
        } else if (currentCelsius >= 0 && currentCelsius < 15) {
            desc = 'Cool';
            theme = 'cold';
        } else if (currentCelsius >= 15 && currentCelsius <= 28) {
            desc = 'Moderate';
            theme = 'mild';
        } else if (currentCelsius > 28 && currentCelsius <= 45) {
            desc = 'Hot';
            theme = 'warm';
        } else {
            desc = 'Extreme Heat';
            theme = 'hot';
        }
        overlayDesc.textContent = desc;
        setThermoTheme(theme);

        // Calculate height of thermometer stem liquid
        // Liquid stem area goes from y = 175 (0%) to y = 25 (100%), height = 150
        const percentage = Math.max(0, Math.min(100, ((displayVal - config.min) / (config.max - config.min)) * 100));
        const liquidHeight = 10 + (percentage / 100) * 140; // bulb is at 10px min
        const liquidY = 175 - (percentage / 100) * 140;

        thermoLiquid.setAttribute('height', liquidHeight);
        thermoLiquid.setAttribute('y', liquidY);
    }

    function drawTicks() {
        const config = visConfigs[visualizerUnit];
        const range = config.max - config.min;
        const tickCount = 5;

        // Clear existing ticks
        svgTicks.innerHTML = '';
        svgTickLabels.innerHTML = '';

        for (let i = 0; i <= tickCount; i++) {
            const ratio = i / tickCount;
            const tickValue = config.min + ratio * range;
            const y = 175 - ratio * 140;

            // Draw line
            const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
            line.setAttribute('x1', '75');
            line.setAttribute('y1', y);
            line.setAttribute('x2', i % 2 === 0 ? '87' : '82');
            line.setAttribute('y2', y);
            svgTicks.appendChild(line);

            // Draw text for major ticks
            if (i % 2 === 0 || i === tickCount) {
                const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
                text.setAttribute('x', '92');
                text.setAttribute('y', y + 3.5);
                text.textContent = Math.round(tickValue);
                svgTickLabels.appendChild(text);
            }
        }
    }

    // Handle Input Events
    celsiusInput.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        if (isNaN(val)) {
            clearAllInputs();
            return;
        }
        updateAllFromCelsius(val, 'celsius');
        saveToHistoryDelayed(val, 'input');
    });

    fahrenheitInput.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        if (isNaN(val)) {
            clearAllInputs();
            return;
        }
        const cVal = convert.fahrenheit.toCelsius(val);
        updateAllFromCelsius(cVal, 'fahrenheit');
        saveToHistoryDelayed(cVal, 'input');
    });

    kelvinInput.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        if (isNaN(val)) {
            clearAllInputs();
            return;
        }
        const cVal = convert.kelvin.toCelsius(val);
        updateAllFromCelsius(cVal, 'kelvin');
        saveToHistoryDelayed(cVal, 'input');
    });

    rankineInput.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        if (isNaN(val)) {
            clearAllInputs();
            return;
        }
        const cVal = convert.rankine.toCelsius(val);
        updateAllFromCelsius(cVal, 'rankine');
        saveToHistoryDelayed(cVal, 'input');
    });

    reaumurInput.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        if (isNaN(val)) {
            clearAllInputs();
            return;
        }
        const cVal = convert.reaumur.toCelsius(val);
        updateAllFromCelsius(cVal, 'reaumur');
        saveToHistoryDelayed(cVal, 'input');
    });

    // Visualizer Unit Toggles
    const toggleButtons = [visToggleC, visToggleF, visToggleK];
    toggleButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            toggleButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            visualizerUnit = btn.dataset.unit;
            drawTicks();
            if (!isNaN(currentCelsius)) {
                updateVisualizer();
            }
        });
    });

    // History Logic
    function saveToHistoryDelayed(cVal, source) {
        clearTimeout(historyDebounceTimer);
        
        // Debounce history additions so we don't save every keystroke
        const delay = source === 'preset' ? 100 : 1500;
        
        historyDebounceTimer = setTimeout(() => {
            if (isNaN(cVal)) return;

            // Prevent duplicating identical adjacent conversions in history
            if (history.length > 0 && Math.abs(history[0].c - cVal) < 0.0001) {
                return;
            }

            const historyItem = {
                id: Date.now(),
                c: cVal,
                f: convert.celsius.toFahrenheit(cVal),
                k: convert.celsius.toKelvin(cVal)
            };

            history.unshift(historyItem);
            
            // Limit history to 10 entries
            if (history.length > 10) {
                history.pop();
            }

            localStorage.setItem('temp_conv_history', JSON.stringify(history));
            renderHistory();
        }, delay);
    }

    function renderHistory() {
        if (history.length === 0) {
            historyList.innerHTML = '<div class="history-empty">No history yet. Type a value to start.</div>';
            return;
        }

        historyList.innerHTML = '';
        history.forEach(item => {
            const itemEl = document.createElement('div');
            itemEl.className = 'history-item';
            itemEl.setAttribute('role', 'button');
            itemEl.setAttribute('tabindex', '0');
            itemEl.innerHTML = `
                <span class="history-item-left">${parseFloat(item.c.toFixed(2))}°C</span>
                <span class="history-item-right">${parseFloat(item.f.toFixed(2))}°F / ${parseFloat(item.k.toFixed(2))} K</span>
            `;

            // Load on click
            const loadVal = () => {
                updateAllFromCelsius(item.c, null);
            };

            itemEl.addEventListener('click', loadVal);
            itemEl.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    loadVal();
                }
            });

            historyList.appendChild(itemEl);
        });
    }

    clearHistoryBtn.addEventListener('click', () => {
        history = [];
        localStorage.removeItem('temp_conv_history');
        renderHistory();
    });

    // Initialize UI
    drawTicks();
    updateAllFromCelsius(20.0, null); // Start at standard room temperature
    renderHistory();
});
