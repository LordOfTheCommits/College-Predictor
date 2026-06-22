const DATASET_BY_YEAR = {
    2021: 'data/wbjeeorcr_2021.csv',
    2022: 'data/wbjeeorcr_2022.csv',
    2023: 'data/wbjeeorcr_2023.csv',
    2024: 'data/wbjeeorcr_2024.csv',
    2025: 'data/wbjeeorcr_2025.csv'
};

const DEFAULT_YEAR = '2025';

const elements = {
    sourceBadge: document.getElementById('sourceBadge'),
    rowCount: document.getElementById('rowCount'),
    matchCount: document.getElementById('matchCount'),
    yearSelect: document.getElementById('yearSelect'),
    rankModeSelect: document.getElementById('rankModeSelect'),
    rankInput: document.getElementById('rankInput'),
    rankInputLabel: document.getElementById('rankInputLabel'),
    searchInput: document.getElementById('searchInput'),
    roundSelect: document.getElementById('roundSelect'),
    seatTypeSelect: document.getElementById('seatTypeSelect'),
    domicileSelect: document.getElementById('domicileSelect'),
    categorySelect: document.getElementById('categorySelect'),
    branchSelect: document.getElementById('branchSelect'),
    sortSelect: document.getElementById('sortSelect'),
    eligibleOnly: document.getElementById('eligibleOnly'),
    resetBtn: document.getElementById('resetBtn'),
    statusText: document.getElementById('statusText'),
    resultsBody: document.getElementById('resultsBody'),
    emptyState: document.getElementById('emptyState'),
    rowTemplate: document.getElementById('rowTemplate')
};

const FIELD_INDEX = {
    serial: 0,
    round: 1,
    college: 2,
    branch: 3,
    program: 4,
    seatType: 5,
    domicile: 6,
    category: 7,
    openingRank: 8,
    closingRank: 9
};

const state = {
    year: DEFAULT_YEAR,
    rawRows: [],
    records: [],
    filtered: []
};

const defaultOptionLabel = 'All';

const categoryLabels = {
    'Open': 'General',
    'Open (PwD)': 'General (PwD)',
    'OBC - A': 'OBC-A',
    'OBC - A (PwD)': 'OBC-A (PwD)',
    'OBC - B': 'OBC-B',
    'OBC - B (PwD)': 'OBC-B (PwD)',
    'Tuition Fee Waiver': 'TFW'
};

const rankModeLabels = {
    wbjee: 'WBJEE Rank',
    jeeMain: 'JEE Main Rank'
};

function normalize(value) {
    return String(value ?? '')
        .trim()
        .replace(/\s+/g, ' ')
        .toLowerCase();
}

function toNumber(value) {
    const cleaned = String(value ?? '').replace(/,/g, '').trim();
    const parsed = Number.parseInt(cleaned, 10);
    return Number.isFinite(parsed) ? parsed : null;
}

function parseCSV(text) {
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;

    for (let index = 0; index < text.length; index += 1) {
        const char = text[index];
        const next = text[index + 1];

        if (char === '"') {
            if (inQuotes && next === '"') {
                field += '"';
                index += 1;
            } else {
                inQuotes = !inQuotes;
            }
            continue;
        }

        if (char === ',' && !inQuotes) {
            row.push(field);
            field = '';
            continue;
        }

        if ((char === '\n' || char === '\r') && !inQuotes) {
            if (char === '\r' && next === '\n') {
                index += 1;
            }

            row.push(field);
            if (row.some((value) => String(value).trim() !== '')) {
                rows.push(row);
            }
            row = [];
            field = '';
            continue;
        }

        field += char;
    }

    if (field.length || row.length) {
        row.push(field);
        if (row.some((value) => String(value).trim() !== '')) {
            rows.push(row);
        }
    }

    return rows;
}

function rowsToRecords(rows) {
    return rows
        .filter((row) => row.length >= 10)
        .map((row) => ({
            serial: row[FIELD_INDEX.serial],
            round: row[FIELD_INDEX.round],
            college: row[FIELD_INDEX.college],
            branch: row[FIELD_INDEX.branch],
            program: row[FIELD_INDEX.program],
            seatType: row[FIELD_INDEX.seatType],
            domicile: row[FIELD_INDEX.domicile],
            category: row[FIELD_INDEX.category],
            openingRank: toNumber(row[FIELD_INDEX.openingRank]),
            closingRank: toNumber(row[FIELD_INDEX.closingRank]),
            searchText: normalize([
                row[FIELD_INDEX.college],
                row[FIELD_INDEX.branch],
                row[FIELD_INDEX.program],
                row[FIELD_INDEX.seatType],
                row[FIELD_INDEX.domicile],
                row[FIELD_INDEX.category],
                row[FIELD_INDEX.round]
            ].join(' '))
        }))
        .filter((record) => record.college && record.branch);
}

function uniqueValues(records, key) {
    return [...new Set(records.map((record) => record[key]).filter(Boolean))]
        .sort((left, right) => left.localeCompare(right, undefined, { numeric: true, sensitivity: 'base' }));
}

function fillSelect(select, values) {
    const currentValue = select.value || defaultOptionLabel;
    select.innerHTML = '';

    const allOption = document.createElement('option');
    allOption.value = defaultOptionLabel;
    allOption.textContent = defaultOptionLabel;
    select.appendChild(allOption);

    for (const value of values) {
        const option = document.createElement('option');
        if (typeof value === 'object' && value !== null) {
            option.value = value.value;
            option.textContent = value.label ?? value.value;
        } else {
            option.value = value;
            option.textContent = value;
        }
        select.appendChild(option);
    }

    if ([...select.options].some((option) => option.value === currentValue)) {
        select.value = currentValue;
    }
}

function chanceInfo(record, rank) {
    if (!Number.isFinite(rank) || !Number.isFinite(record.openingRank) || !Number.isFinite(record.closingRank)) {
        return { label: 'Add rank', className: 'chance-out' };
    }

    if (rank > record.closingRank) {
        return { label: 'No match', className: 'chance-out' };
    }

    if (rank <= record.openingRank) {
        return { label: 'Safe', className: 'chance-safe' };
    }

    const range = Math.max(1, record.closingRank - record.openingRank);
    const position = (rank - record.openingRank) / range;

    if (position <= 0.35) {
        return { label: 'Strong', className: 'chance-strong' };
    }

    if (position <= 0.7) {
        return { label: 'Likely', className: 'chance-likely' };
    }

    return { label: 'Borderline', className: 'chance-borderline' };
}

function displayCategory(value) {
    return categoryLabels[value] || value;
}

function getRankModeLabel() {
    return rankModeLabels[elements.rankModeSelect.value] || rankModeLabels.wbjee;
}

function getDatasetLabel(year) {
    return `WBJEE ${year} CSV`;
}

async function loadDataset(year) {
    const normalizedYear = DATASET_BY_YEAR[year] ? year : DEFAULT_YEAR;
    const response = await fetch(DATASET_BY_YEAR[normalizedYear], { cache: 'no-store' });

    if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
    }

    const text = await response.text();
    state.year = normalizedYear;
    setDataset(text, getDatasetLabel(normalizedYear));
}

function matchesFilters(record, filters) {
    if (filters.search && !record.searchText.includes(filters.search)) {
        return false;
    }

    if (filters.round !== defaultOptionLabel && record.round !== filters.round) {
        return false;
    }

    if (filters.seatType !== defaultOptionLabel && record.seatType !== filters.seatType) {
        return false;
    }

    if (filters.domicile !== defaultOptionLabel && record.domicile !== filters.domicile) {
        return false;
    }

    if (filters.category !== defaultOptionLabel && record.category !== filters.category) {
        return false;
    }

    if (filters.branch !== defaultOptionLabel && record.branch !== filters.branch) {
        return false;
    }

    if (filters.eligibleOnly && Number.isFinite(filters.rank)) {
        if (!(filters.rank >= record.openingRank && filters.rank <= record.closingRank)) {
            return false;
        }
    }

    return true;
}

function getSortComparator(sortKey, rank) {
    const compareText = (left, right) => left.localeCompare(right, undefined, { sensitivity: 'base', numeric: true });

    if (sortKey === 'collegeAsc') {
        return (left, right) => compareText(left.college, right.college) || compareText(left.branch, right.branch);
    }

    if (sortKey === 'branchAsc') {
        return (left, right) => compareText(left.branch, right.branch) || compareText(left.college, right.college);
    }

    if (sortKey === 'openingAsc') {
        return (left, right) => (left.openingRank ?? Number.MAX_SAFE_INTEGER) - (right.openingRank ?? Number.MAX_SAFE_INTEGER);
    }

    if (sortKey === 'closingAsc') {
        return (left, right) => (left.closingRank ?? Number.MAX_SAFE_INTEGER) - (right.closingRank ?? Number.MAX_SAFE_INTEGER);
    }

    if (sortKey === 'closingDesc') {
        return (left, right) => (right.closingRank ?? -1) - (left.closingRank ?? -1);
    }

    return (left, right) => {
        const leftChance = chanceInfo(left, rank);
        const rightChance = chanceInfo(right, rank);
        const score = {
            Safe: 0,
            Strong: 1,
            Likely: 2,
            Borderline: 3,
            'Add rank': 4,
            'No match': 5
        };

        const leftScore = score[leftChance.label] ?? 99;
        const rightScore = score[rightChance.label] ?? 99;

        if (leftScore !== rightScore) {
            return leftScore - rightScore;
        }

        const leftGap = Number.isFinite(rank) && Number.isFinite(left.openingRank) ? rank - left.openingRank : Number.MAX_SAFE_INTEGER;
        const rightGap = Number.isFinite(rank) && Number.isFinite(right.openingRank) ? rank - right.openingRank : Number.MAX_SAFE_INTEGER;

        if (leftGap !== rightGap) {
            return leftGap - rightGap;
        }

        return (left.closingRank ?? Number.MAX_SAFE_INTEGER) - (right.closingRank ?? Number.MAX_SAFE_INTEGER);
    };
}

function updateSummary(filtered, rank) {
    const eligibleCount = Number.isFinite(rank)
        ? filtered.filter((record) => rank >= record.openingRank && rank <= record.closingRank).length
        : 0;

    elements.rowCount.textContent = `${state.records.length.toLocaleString()} rows`;
    elements.matchCount.textContent = `${filtered.length.toLocaleString()} matches`;
    elements.emptyState.classList.toggle('hidden', filtered.length !== 0);

    return eligibleCount;
}

function renderTable(filtered) {
    const rank = toNumber(elements.rankInput.value);
    const fragment = document.createDocumentFragment();
    elements.resultsBody.innerHTML = '';

    for (const record of filtered) {
        const row = elements.rowTemplate.content.firstElementChild.cloneNode(true);
        const chance = chanceInfo(record, rank);

        row.querySelector('.chance-pill').textContent = chance.label;
        row.querySelector('.chance-pill').classList.add(chance.className);
        row.querySelector('.college-name').textContent = record.college;
        row.querySelector('.college-round').textContent = `${record.round} • ${record.program}`;
        row.querySelector('.branch-cell').textContent = record.branch;
        row.querySelector('.seat-cell').textContent = `${record.seatType} • ${record.domicile} • ${displayCategory(record.category)}`;
        row.querySelector('.opening-cell').textContent = Number.isFinite(record.openingRank) ? record.openingRank.toLocaleString() : '—';
        row.querySelector('.closing-cell').textContent = Number.isFinite(record.closingRank) ? record.closingRank.toLocaleString() : '—';

        fragment.appendChild(row);
    }

    elements.resultsBody.appendChild(fragment);
}

function applyFilters() {
    const filters = {
        search: normalize(elements.searchInput.value),
        round: elements.roundSelect.value,
        seatType: elements.seatTypeSelect.value,
        domicile: elements.domicileSelect.value,
        category: elements.categorySelect.value,
        branch: elements.branchSelect.value,
        eligibleOnly: elements.eligibleOnly.checked,
        rank: toNumber(elements.rankInput.value)
    };

    const filtered = state.records
        .filter((record) => matchesFilters(record, filters))
        .sort(getSortComparator(elements.sortSelect.value, filters.rank));

    state.filtered = filtered;
    const eligibleCount = updateSummary(filtered, filters.rank);
    renderTable(filtered);

    if (!state.records.length) {
        elements.statusText.textContent = 'Bundled CSV was not found. Place wbjeeorcr_2025.csv in data/ to continue.';
        return;
    }

    const scopeLabel = filters.eligibleOnly && Number.isFinite(filters.rank)
        ? 'Eligible matches only'
        : 'All matching rows';

    const eligibleText = Number.isFinite(filters.rank)
        ? ` ${eligibleCount.toLocaleString()} rank-eligible.`
        : '';

    elements.statusText.textContent = `${scopeLabel} across ${filtered.length.toLocaleString()} visible rows.${eligibleText}`;
}

function populateFilters() {
    fillSelect(elements.roundSelect, uniqueValues(state.records, 'round'));
    fillSelect(elements.seatTypeSelect, uniqueValues(state.records, 'seatType'));
    fillSelect(elements.domicileSelect, uniqueValues(state.records, 'domicile'));
    fillSelect(elements.categorySelect, uniqueValues(state.records, 'category').map((value) => ({ value, label: displayCategory(value) })));
    fillSelect(elements.branchSelect, uniqueValues(state.records, 'branch'));
}

function setDataset(text, sourceLabel) {
    const rows = parseCSV(text);
    const records = rowsToRecords(rows);

    state.rawRows = rows;
    state.records = records;

    populateFilters();
    applyFilters();

    elements.sourceBadge.textContent = sourceLabel;
    elements.statusText.textContent = `Loaded ${records.length.toLocaleString()} records from ${sourceLabel}.`;
}

async function loadBundledCsv() {
    try {
        await loadDataset(state.year);
    } catch (error) {
        elements.sourceBadge.textContent = 'Bundled CSV missing';
        elements.statusText.textContent = 'Bundled CSV was not available. Place the WBJEE CSV files in data/ to continue.';
        console.warn('Failed to load bundled CSV:', error);
    }
}

function populateYearSelect() {
    fillSelect(
        elements.yearSelect,
        Object.keys(DATASET_BY_YEAR).map((year) => ({ value: year, label: year }))
    );
    elements.yearSelect.value = state.year;
}

function resetFilters() {
    elements.rankModeSelect.value = 'wbjee';
    updateRankModeUI();
    elements.rankInput.value = '';
    elements.searchInput.value = '';
    elements.roundSelect.value = defaultOptionLabel;
    elements.seatTypeSelect.value = defaultOptionLabel;
    elements.domicileSelect.value = defaultOptionLabel;
    elements.categorySelect.value = defaultOptionLabel;
    elements.branchSelect.value = defaultOptionLabel;
    elements.sortSelect.value = 'chance';
    elements.eligibleOnly.checked = false;
    applyFilters();
}

function updateRankModeUI() {
    const modeLabel = getRankModeLabel();
    elements.rankInputLabel.textContent = `Your ${modeLabel}`;
    elements.rankInput.placeholder = `Enter ${modeLabel.toLowerCase()}`;
}

function wireEvents() {
    const rerender = () => applyFilters();

    elements.yearSelect.addEventListener('change', async () => {
        const nextYear = elements.yearSelect.value;
        elements.sourceBadge.textContent = `Loading WBJEE ${nextYear} CSV...`;
        elements.statusText.textContent = `Loading WBJEE ${nextYear} data...`;

        try {
            await loadDataset(nextYear);
        } catch (error) {
            elements.sourceBadge.textContent = 'Bundled CSV missing';
            elements.statusText.textContent = `WBJEE ${nextYear} CSV was not available. Place the matching file in data/ to continue.`;
            console.warn(`Failed to load WBJEE ${nextYear} CSV:`, error);
            elements.yearSelect.value = state.year;
        }
    });

    elements.rankModeSelect.addEventListener('change', () => {
        updateRankModeUI();
        rerender();
    });
    elements.rankInput.addEventListener('input', rerender);
    elements.searchInput.addEventListener('input', rerender);
    elements.roundSelect.addEventListener('change', rerender);
    elements.seatTypeSelect.addEventListener('change', rerender);
    elements.domicileSelect.addEventListener('change', rerender);
    elements.categorySelect.addEventListener('change', rerender);
    elements.branchSelect.addEventListener('change', rerender);
    elements.sortSelect.addEventListener('change', rerender);
    elements.eligibleOnly.addEventListener('change', rerender);
    elements.resetBtn.addEventListener('click', resetFilters);
}

function showBootstrapFallback() {
    elements.sourceBadge.textContent = 'Loading dataset';
    elements.statusText.textContent = 'Loading the selected WBJEE CSV...';
    elements.rowCount.textContent = '0 rows';
    elements.matchCount.textContent = '0 matches';
    elements.emptyState.classList.remove('hidden');
}

populateYearSelect();
wireEvents();
updateRankModeUI();
showBootstrapFallback();
loadBundledCsv();
