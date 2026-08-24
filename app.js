/* ==========================================================================
   StereoStack — gear inventory + compatibility pairing engine
   All data lives in localStorage; nothing leaves the browser.
   ========================================================================== */

const STORAGE_KEY = 'stereostack.gear.v1';

const CATEGORY_META = {
  speaker:    { label: 'Speaker',      icon: '\u{1F50A}' },
  amplifier:  { label: 'Amp / Receiver', icon: '\u{1F39B}️' },
  source:     { label: 'Source',       icon: '\u{1F4BF}' },
  dac:        { label: 'DAC',          icon: '\u{1F50C}' },
  headphones: { label: 'Headphones',   icon: '\u{1F3A7}' },
  cable:      { label: 'Cable',        icon: '\u{1F517}' },
};

const CONNECTOR_OPTIONS = ['RCA', 'XLR', 'Optical', 'Coax', 'USB', 'Bluetooth', 'HDMI-ARC', 'Phono', 'I2S'];

// Field schema per category. Drives both the add/edit form and the display cards.
const CATEGORY_FIELDS = {
  speaker: [
    { key: 'speakerType', label: 'Type', type: 'select', options: ['Bookshelf', 'Floorstanding', 'Subwoofer', 'In-wall / On-wall', 'Center Channel', 'Surround'] },
    { key: 'impedance', label: 'Impedance (Ω)', type: 'number', step: '0.1', placeholder: '8' },
    { key: 'sensitivity', label: 'Sensitivity (dB @ 1W/1m)', type: 'number', step: '0.1', placeholder: '88' },
    { key: 'powerMin', label: 'Recommended Power Min (W)', type: 'number', placeholder: '20' },
    { key: 'powerMax', label: 'Power Handling Max (W)', type: 'number', placeholder: '150' },
  ],
  amplifier: [
    { key: 'ampType', label: 'Type', type: 'select', options: ['Integrated Amp', 'AV Receiver', 'Power Amp', 'Preamp'] },
    { key: 'powerPerChannel', label: 'Power per Channel (W @ 8Ω)', type: 'number', placeholder: '100' },
    { key: 'minImpedance', label: 'Min Stable Impedance (Ω)', type: 'number', step: '0.1', placeholder: '4' },
    { key: 'maxImpedance', label: 'Max Rated Impedance (Ω)', type: 'number', step: '0.1', placeholder: '16' },
    { key: 'channels', label: 'Channels', type: 'number', placeholder: '2' },
    { key: 'hasPhono', label: 'Phono Input', type: 'select', options: ['No', 'MM', 'MC', 'MM/MC'] },
    { key: 'headphoneOut', label: 'Headphone Output', type: 'select', options: ['No', 'Yes'] },
    { key: 'inputs', label: 'Line Inputs', type: 'multiselect', options: CONNECTOR_OPTIONS },
  ],
  source: [
    { key: 'sourceType', label: 'Source Type', type: 'select', options: ['Turntable', 'CD Player', 'Network Streamer', 'Tape Deck', 'Tuner'] },
    { key: 'outputs', label: 'Outputs', type: 'multiselect', options: CONNECTOR_OPTIONS },
    { key: 'cartridgeType', label: 'Cartridge Type (turntables only)', type: 'select', options: ['N/A', 'MM', 'MC'] },
    { key: 'builtInPhonoPreamp', label: 'Built-in Phono Preamp (turntables only)', type: 'select', options: ['N/A', 'No', 'Yes'] },
  ],
  dac: [
    { key: 'inputs', label: 'Inputs', type: 'multiselect', options: CONNECTOR_OPTIONS },
    { key: 'outputs', label: 'Outputs', type: 'multiselect', options: CONNECTOR_OPTIONS },
  ],
  headphones: [
    { key: 'impedance', label: 'Impedance (Ω)', type: 'number', step: '0.1', placeholder: '32' },
    { key: 'sensitivity', label: 'Sensitivity (dB)', type: 'number', step: '0.1', placeholder: '100' },
    { key: 'connector', label: 'Connector', type: 'select', options: ['3.5mm', '6.35mm (1/4")', 'XLR4 Balanced', 'USB'] },
  ],
  cable: [
    { key: 'cableType', label: 'Cable Type', type: 'select', options: ['Speaker Cable', 'Interconnect (RCA)', 'Interconnect (XLR)', 'Digital (Optical)', 'Digital (Coax)', 'USB', 'Phono'] },
    { key: 'length', label: 'Length (m)', type: 'number', step: '0.1', placeholder: '2' },
  ],
};

/* -------------------------------------------------------------------------
   Storage
   ------------------------------------------------------------------------- */

function loadGear() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    console.warn('Could not read gear from storage', e);
    return [];
  }
}

function saveGear(gear) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(gear));
}

let gear = loadGear();

/* -------------------------------------------------------------------------
   Tabs
   ------------------------------------------------------------------------- */

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});
document.querySelectorAll('[data-goto]').forEach(btn => {
  btn.addEventListener('click', () => switchTab(btn.dataset.goto));
});

function switchTab(tab) {
  document.querySelectorAll('.tab-btn').forEach(b => {
    const active = b.dataset.tab === tab;
    b.classList.toggle('active', active);
    b.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.tab-panel').forEach(p => {
    p.classList.toggle('active', p.id === `tab-${tab}`);
  });
  if (tab === 'inventory') renderInventory();
  if (tab === 'pairings') renderPairingPicker();
}

/* -------------------------------------------------------------------------
   Add / Edit form
   ------------------------------------------------------------------------- */

const categorySelect = document.getElementById('category');
const dynamicFields = document.getElementById('dynamicFields');
const gearForm = document.getElementById('gearForm');
const cancelEditBtn = document.getElementById('cancelEdit');
const submitBtn = document.getElementById('submitBtn');
const formTitle = document.getElementById('formTitle');

categorySelect.addEventListener('change', () => renderDynamicFields(categorySelect.value, {}));

function renderDynamicFields(category, values) {
  dynamicFields.innerHTML = '';
  const fields = CATEGORY_FIELDS[category];
  if (!fields) return;

  const grid = document.createElement('div');
  grid.className = 'form-grid';

  fields.forEach(field => {
    const group = document.createElement('div');
    group.className = 'form-group';

    const label = document.createElement('label');
    label.textContent = field.label;
    label.htmlFor = `f_${field.key}`;
    group.appendChild(label);

    if (field.type === 'select') {
      const select = document.createElement('select');
      select.id = `f_${field.key}`;
      select.dataset.key = field.key;
      field.options.forEach(opt => {
        const o = document.createElement('option');
        o.value = opt;
        o.textContent = opt;
        select.appendChild(o);
      });
      if (values[field.key]) select.value = values[field.key];
      group.appendChild(select);
    } else if (field.type === 'multiselect') {
      const wrap = document.createElement('div');
      wrap.className = 'chip-select';
      wrap.dataset.key = field.key;
      const selected = new Set(values[field.key] || []);
      field.options.forEach(opt => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'chip';
        chip.textContent = opt;
        if (selected.has(opt)) chip.classList.add('chip--selected');
        chip.addEventListener('click', () => chip.classList.toggle('chip--selected'));
        wrap.appendChild(chip);
      });
      group.appendChild(wrap);
    } else {
      const input = document.createElement('input');
      input.type = field.type;
      input.id = `f_${field.key}`;
      input.dataset.key = field.key;
      if (field.step) input.step = field.step;
      if (field.placeholder) input.placeholder = field.placeholder;
      if (values[field.key] !== undefined) input.value = values[field.key];
      group.appendChild(input);
    }

    grid.appendChild(group);
  });

  dynamicFields.appendChild(grid);
}

function collectDynamicValues(category) {
  const fields = CATEGORY_FIELDS[category] || [];
  const specs = {};
  fields.forEach(field => {
    if (field.type === 'multiselect') {
      const wrap = dynamicFields.querySelector(`.chip-select[data-key="${field.key}"]`);
      const selected = wrap ? [...wrap.querySelectorAll('.chip--selected')].map(c => c.textContent) : [];
      specs[field.key] = selected;
    } else if (field.type === 'number') {
      const el = document.getElementById(`f_${field.key}`);
      specs[field.key] = el && el.value !== '' ? parseFloat(el.value) : undefined;
    } else {
      const el = document.getElementById(`f_${field.key}`);
      specs[field.key] = el ? el.value : undefined;
    }
  });
  return specs;
}

gearForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const id = document.getElementById('itemId').value || crypto.randomUUID();
  const category = categorySelect.value;
  const item = {
    id,
    name: document.getElementById('name').value.trim(),
    brand: document.getElementById('brand').value.trim(),
    category,
    notes: document.getElementById('notes').value.trim(),
    specs: collectDynamicValues(category),
  };

  const existingIndex = gear.findIndex(g => g.id === id);
  if (existingIndex >= 0) {
    gear[existingIndex] = item;
  } else {
    gear.push(item);
  }
  saveGear(gear);
  resetForm();
  switchTab('inventory');
});

cancelEditBtn.addEventListener('click', resetForm);

function resetForm() {
  gearForm.reset();
  document.getElementById('itemId').value = '';
  dynamicFields.innerHTML = '';
  cancelEditBtn.hidden = true;
  submitBtn.textContent = 'Add to Rack';
  formTitle.textContent = 'Add Gear';
}

function editItem(id) {
  const item = gear.find(g => g.id === id);
  if (!item) return;
  document.getElementById('itemId').value = item.id;
  document.getElementById('name').value = item.name;
  document.getElementById('brand').value = item.brand || '';
  document.getElementById('notes').value = item.notes || '';
  categorySelect.value = item.category;
  renderDynamicFields(item.category, item.specs || {});
  cancelEditBtn.hidden = false;
  submitBtn.textContent = 'Save Changes';
  formTitle.textContent = `Editing ${item.name}`;
  switchTab('add');
}

function deleteItem(id) {
  const item = gear.find(g => g.id === id);
  if (!item) return;
  if (!confirm(`Remove "${item.name}" from your rack?`)) return;
  gear = gear.filter(g => g.id !== id);
  saveGear(gear);
  renderInventory();
  renderPairingPicker();
}

/* -------------------------------------------------------------------------
   Inventory rendering
   ------------------------------------------------------------------------- */

const inventoryGrid = document.getElementById('inventoryGrid');
const inventoryEmpty = document.getElementById('inventoryEmpty');
const filterCategory = document.getElementById('filterCategory');

Object.entries(CATEGORY_META).forEach(([key, meta]) => {
  const opt = document.createElement('option');
  opt.value = key;
  opt.textContent = meta.label;
  filterCategory.appendChild(opt);
});
filterCategory.addEventListener('change', renderInventory);

function specSummary(item) {
  const fields = CATEGORY_FIELDS[item.category] || [];
  const parts = [];
  fields.forEach(field => {
    const val = item.specs ? item.specs[field.key] : undefined;
    if (val === undefined || val === '' || val === 'N/A' || (Array.isArray(val) && val.length === 0)) return;
    const display = Array.isArray(val) ? val.join(', ') : val;
    parts.push(`<span class="spec"><strong>${field.label}:</strong> ${escapeHtml(String(display))}</span>`);
  });
  return parts.join('');
}

function renderInventory() {
  const filter = filterCategory.value;
  const items = filter === 'all' ? gear : gear.filter(g => g.category === filter);

  inventoryGrid.innerHTML = '';
  inventoryEmpty.hidden = gear.length !== 0;

  items.forEach(item => {
    const meta = CATEGORY_META[item.category] || { label: item.category, icon: '\u{1F3B5}' };
    const card = document.createElement('div');
    card.className = 'gear-card';
    card.innerHTML = `
      <div class="gear-card-head">
        <span class="gear-icon">${meta.icon}</span>
        <div class="gear-title">
          <h3>${escapeHtml(item.name)}</h3>
          <span class="gear-brand">${escapeHtml(item.brand || '')}</span>
        </div>
        <span class="category-badge">${meta.label}</span>
      </div>
      <div class="gear-specs">${specSummary(item) || '<span class="spec spec--muted">No specs added</span>'}</div>
      ${item.notes ? `<p class="gear-notes">${escapeHtml(item.notes)}</p>` : ''}
      <div class="gear-card-actions">
        <button class="btn btn-small btn-ghost" data-edit="${item.id}">Edit</button>
        <button class="btn btn-small btn-danger" data-delete="${item.id}">Delete</button>
      </div>
    `;
    inventoryGrid.appendChild(card);
  });

  inventoryGrid.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => editItem(b.dataset.edit)));
  inventoryGrid.querySelectorAll('[data-delete]').forEach(b => b.addEventListener('click', () => deleteItem(b.dataset.delete)));
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

/* -------------------------------------------------------------------------
   Export / Import
   ------------------------------------------------------------------------- */

document.getElementById('exportBtn').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(gear, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'stereostack-gear.json';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
});

document.getElementById('importBtn').addEventListener('click', () => {
  document.getElementById('importFile').click();
});

document.getElementById('importFile').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const imported = JSON.parse(reader.result);
      if (!Array.isArray(imported)) throw new Error('Invalid file format');
      gear = imported;
      saveGear(gear);
      renderInventory();
      renderPairingPicker();
    } catch (err) {
      alert('Could not import that file: ' + err.message);
    }
  };
  reader.readAsText(file);
  e.target.value = '';
});

/* ==========================================================================
   Compatibility engine
   ========================================================================== */

function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }

function scoreToVerdict(score) {
  if (score >= 85) return { key: 'great', label: 'Great Match' };
  if (score >= 60) return { key: 'good', label: 'Good Match' };
  if (score >= 35) return { key: 'caution', label: 'Use Caution' };
  return { key: 'incompatible', label: 'Not Compatible' };
}

function connectorOverlap(a, b) {
  const setB = new Set(b || []);
  return (a || []).filter(c => setB.has(c));
}

// amp <-> speaker
function pairAmpSpeaker(amp, speaker) {
  const reasons = [];
  let score = 100;
  const s = speaker.specs, a = amp.specs;

  if (s.impedance && a.minImpedance && a.maxImpedance) {
    if (s.impedance < a.minImpedance) {
      score -= 50;
      reasons.push({ ok: false, text: `Speaker impedance (${s.impedance}Ω) is below the amp's minimum stable impedance (${a.minImpedance}Ω) — risk of overheating or protection shutdown under load.` });
    } else if (s.impedance > a.maxImpedance) {
      score -= 15;
      reasons.push({ ok: false, text: `Speaker impedance (${s.impedance}Ω) exceeds the amp's rated max (${a.maxImpedance}Ω) — should be safe, but the amp will deliver less power than its 8Ω spec.` });
    } else {
      reasons.push({ ok: true, text: `Impedance match: ${s.impedance}Ω falls within the amp's stable ${a.minImpedance}–${a.maxImpedance}Ω range.` });
    }
  }

  if (a.powerPerChannel && s.powerMin && s.powerMax) {
    if (a.powerPerChannel < s.powerMin * 0.5) {
      score -= 35;
      reasons.push({ ok: false, text: `Amp power (${a.powerPerChannel}W) is well under the speaker's recommended minimum (${s.powerMin}W) — driving it hard risks clipping, which can damage tweeters.` });
    } else if (a.powerPerChannel > s.powerMax * 2) {
      score -= 10;
      reasons.push({ ok: false, text: `Amp has a lot of headroom (${a.powerPerChannel}W vs ${s.powerMax}W max handling) — sounds great, but be careful not to slam the volume.` });
    } else {
      reasons.push({ ok: true, text: `Power match: ${a.powerPerChannel}W per channel fits the speaker's ${s.powerMin}–${s.powerMax}W handling range.` });
    }
  }

  if (reasons.length === 0) reasons.push({ ok: null, text: 'Add impedance/power specs on both items for a detailed compatibility check.' });
  return { score: clamp(score, 0, 100), reasons };
}

// amp <-> turntable/source with phono needs
function pairAmpTurntable(amp, tt) {
  const reasons = [];
  let score = 100;
  const a = amp.specs, t = tt.specs;
  const needsPhono = t.builtInPhonoPreamp !== 'Yes';

  if (needsPhono) {
    if (!a.hasPhono || a.hasPhono === 'No') {
      score -= 60;
      reasons.push({ ok: false, text: `This turntable has no built-in phono preamp, and the amp has no phono input — you'll need a standalone phono preamp between them (or a line input on the amp won't work directly).` });
    } else if (t.cartridgeType && t.cartridgeType !== 'N/A' && a.hasPhono !== 'MM/MC' && a.hasPhono !== t.cartridgeType) {
      score -= 30;
      reasons.push({ ok: false, text: `Cartridge is ${t.cartridgeType} but the amp's phono stage is set up for ${a.hasPhono} — gain/loading mismatch can cause low output or extra noise.` });
    } else {
      reasons.push({ ok: true, text: `Amp's ${a.hasPhono} phono input matches the turntable's ${t.cartridgeType && t.cartridgeType !== 'N/A' ? t.cartridgeType : 'cartridge'} output.` });
    }
  } else {
    reasons.push({ ok: true, text: `Turntable has a built-in phono preamp, so it outputs line-level signal — connects to any line input (RCA).` });
  }

  return { score: clamp(score, 0, 100), reasons };
}

// amp/dac <-> line-level source (connector match)
function pairConnector(itemA, itemB, outKey, inKey) {
  const reasons = [];
  const outputs = itemA.specs[outKey] || [];
  const inputs = itemB.specs[inKey] || [];
  const common = connectorOverlap(outputs, inputs);
  let score;
  if (outputs.length === 0 || inputs.length === 0) {
    score = 50;
    reasons.push({ ok: null, text: `Add the connector types on both items to check if they can physically connect.` });
  } else if (common.length === 0) {
    score = 15;
    reasons.push({ ok: false, text: `No shared connector: outputs are ${outputs.join(', ')}, inputs are ${inputs.join(', ')}. You'd need an adapter or converter.` });
  } else {
    score = 90;
    reasons.push({ ok: true, text: `Can connect directly via ${common.join(' or ')}.` });
  }
  return { score, reasons };
}

// amp <-> headphones
function pairAmpHeadphones(amp, hp) {
  const reasons = [];
  let score = 100;
  const a = amp.specs, h = hp.specs;

  if (a.headphoneOut !== 'Yes') {
    score -= 80;
    reasons.push({ ok: false, text: `This amp doesn't have a headphone output — you'd need a separate headphone amp/DAC to use these here.` });
  } else {
    reasons.push({ ok: true, text: `Amp has a headphone output.` });
    if (h.impedance >= 150) {
      score -= 10;
      reasons.push({ ok: false, text: `${h.impedance}Ω is fairly high impedance — check the amp's headphone out can swing enough voltage to reach full volume; a dedicated headphone amp may drive it better.` });
    } else if (h.impedance && h.sensitivity && h.impedance <= 32 && h.sensitivity >= 100) {
      reasons.push({ ok: true, text: `Easy to drive: low impedance (${h.impedance}Ω) and high sensitivity (${h.sensitivity}dB) — plenty of volume from most headphone outs.` });
    }
  }
  return { score: clamp(score, 0, 100), reasons };
}

// Dispatch table: returns null if the two categories don't have a defined relationship
function getCompatibility(itemA, itemB) {
  const cats = [itemA.category, itemB.category].sort().join('-');
  const byCat = { [itemA.category]: itemA, [itemB.category]: itemB };

  if (cats === 'amplifier-speaker') {
    return pairAmpSpeaker(byCat.amplifier, byCat.speaker);
  }

  if (cats === 'amplifier-source') {
    const source = byCat.source;
    if (source.specs.sourceType === 'Turntable') {
      return pairAmpTurntable(byCat.amplifier, source);
    }
    return pairConnector(source, byCat.amplifier, 'outputs', 'inputs');
  }

  if (cats === 'amplifier-dac') {
    return pairConnector(byCat.dac, byCat.amplifier, 'outputs', 'inputs');
  }

  if (cats === 'dac-source') {
    return pairConnector(byCat.source, byCat.dac, 'outputs', 'inputs');
  }

  if (cats === 'amplifier-headphones') {
    return pairAmpHeadphones(byCat.amplifier, byCat.headphones);
  }

  return null;
}

/* -------------------------------------------------------------------------
   Pairing Finder UI
   ------------------------------------------------------------------------- */

const pairingBaseSelect = document.getElementById('pairingBase');
const pairingResults = document.getElementById('pairingResults');
const pairingEmpty = document.getElementById('pairingEmpty');

pairingBaseSelect.addEventListener('change', renderPairingResults);

function renderPairingPicker() {
  const currentValue = pairingBaseSelect.value;
  pairingBaseSelect.innerHTML = '<option value="">Select an item&hellip;</option>';
  gear.forEach(item => {
    const meta = CATEGORY_META[item.category];
    const opt = document.createElement('option');
    opt.value = item.id;
    opt.textContent = `${meta ? meta.icon + ' ' : ''}${item.name}`;
    pairingBaseSelect.appendChild(opt);
  });
  if (gear.some(g => g.id === currentValue)) pairingBaseSelect.value = currentValue;

  pairingEmpty.hidden = gear.length >= 2;
  document.querySelector('.pairing-picker').hidden = gear.length < 2;
  renderPairingResults();
}

function renderPairingResults() {
  const baseId = pairingBaseSelect.value;
  pairingResults.innerHTML = '';
  if (!baseId) {
    pairingResults.hidden = true;
    return;
  }
  pairingResults.hidden = false;
  const base = gear.find(g => g.id === baseId);
  const others = gear.filter(g => g.id !== baseId);

  const applicable = [];
  const unrelated = [];

  others.forEach(other => {
    const result = getCompatibility(base, other);
    if (result) {
      applicable.push({ other, ...result, verdict: scoreToVerdict(result.score) });
    } else {
      unrelated.push(other);
    }
  });

  applicable.sort((a, b) => b.score - a.score);

  if (applicable.length === 0) {
    const p = document.createElement('p');
    p.className = 'muted';
    p.textContent = `No items in your rack have a defined compatibility relationship with "${base.name}" yet. Try adding an amp, speaker, source, DAC, or headphones.`;
    pairingResults.appendChild(p);
  }

  applicable.forEach(({ other, score, reasons, verdict }) => {
    const meta = CATEGORY_META[other.category];
    const card = document.createElement('div');
    card.className = `pairing-card verdict--${verdict.key}`;
    card.innerHTML = `
      <div class="pairing-card-head">
        <span class="gear-icon">${meta.icon}</span>
        <div class="gear-title">
          <h3>${escapeHtml(other.name)}</h3>
          <span class="gear-brand">${escapeHtml(other.brand || meta.label)}</span>
        </div>
        <div class="verdict-badge verdict-badge--${verdict.key}">
          <span>${verdict.label}</span>
          <div class="score-bar"><div class="score-bar-fill" style="width:${score}%"></div></div>
        </div>
      </div>
      <ul class="reasons-list">
        ${reasons.map(r => `<li class="${r.ok === true ? 'reason-ok' : r.ok === false ? 'reason-bad' : 'reason-neutral'}">${escapeHtml(r.text)}</li>`).join('')}
      </ul>
    `;
    pairingResults.appendChild(card);
  });

  if (unrelated.length) {
    const details = document.createElement('details');
    details.className = 'unrelated-block';
    details.innerHTML = `<summary>${unrelated.length} item(s) with no direct connection to "${escapeHtml(base.name)}"</summary>`;
    const list = document.createElement('ul');
    list.className = 'unrelated-list';
    unrelated.forEach(u => {
      const li = document.createElement('li');
      li.textContent = `${CATEGORY_META[u.category].icon} ${u.name}`;
      list.appendChild(li);
    });
    details.appendChild(list);
    pairingResults.appendChild(details);
  }
}

/* -------------------------------------------------------------------------
   Init
   ------------------------------------------------------------------------- */

renderInventory();
renderPairingPicker();
