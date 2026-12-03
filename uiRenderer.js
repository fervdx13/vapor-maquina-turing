/**
 * VAPOR-MT // Renderizador de Interfaz y Sintetizador Retro Web Audio
 * Se encarga de pintar cinta, cabezal, telemetría, editor de transiciones,
 * tabla de historial y generar efectos de audio synthwave opcionales.
 */
(function (root) {
  'use strict';

  class RetroAudioSynth {
    constructor() {
      this.enabled = true;
      this.ctx = null;
    }

    ensureContext() {
      if (!this.enabled) return null;
      const AudioCtx = root.AudioContext || root.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    setEnabled(val) {
      this.enabled = Boolean(val);
    }

    playTone({ freq = 440, endFreq = null, duration = 0.08, type = 'triangle', gain = 0.08, delay = 0 }) {
      const ctx = this.ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
      }

      amp.gain.setValueAtTime(0.0001, now);
      amp.gain.exponentialRampToValueAtTime(gain, now + 0.012);
      amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(amp);
      amp.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    playStep() {
      this.playTone({ freq: 340, endFreq: 420, duration: 0.055, type: 'triangle', gain: 0.05 });
    }

    playWrite() {
      this.playTone({ freq: 523.25, endFreq: 698.46, duration: 0.09, type: 'sine', gain: 0.07 });
    }

    playAccept() {
      // Arpegio synthwave mayor ascendente
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, idx) => {
        this.playTone({
          freq: f,
          duration: 0.16,
          type: 'triangle',
          gain: 0.08,
          delay: idx * 0.075
        });
      });
    }

    playReject() {
      // Tono descendente estilo outrun error
      this.playTone({ freq: 260, endFreq: 140, duration: 0.18, type: 'sawtooth', gain: 0.06, delay: 0 });
      this.playTone({ freq: 185, endFreq: 95, duration: 0.24, type: 'sawtooth', gain: 0.06, delay: 0.14 });
    }
  }

  class UIRenderer {
    constructor(elements) {
      this.el = elements;
    }

    renderHeaderMachineInfo(machine, validation) {
      this.el.activeMachineTitle.textContent = machine.name || 'Máquina de Turing';
      if (validation.valid) {
        this.el.machineStatusPill.classList.remove('status-invalid');
        this.el.machineStatusPill.classList.add('status-valid');
        this.el.machineStatusText.textContent =
          validation.warnings.length > 0
            ? `Válida (${validation.warnings.length} aviso${validation.warnings.length > 1 ? 's' : ''})`
            : 'Máquina Válida';
      } else {
        this.el.machineStatusPill.classList.remove('status-valid');
        this.el.machineStatusPill.classList.add('status-invalid');
        this.el.machineStatusText.textContent = `${validation.errors.length} Error${validation.errors.length > 1 ? 'es' : ''}`;
      }
    }

    renderValidationBox(validation) {
      const box = this.el.validationBox;
      box.classList.remove('is-valid', 'has-warnings', 'has-errors');
      this.el.validationList.innerHTML = '';

      if (!validation.valid) {
        box.classList.add('has-errors');
        this.el.validationSummary.textContent =
          `✕ Definición incompleta o inválida (${validation.errors.length} error${validation.errors.length > 1 ? 'es' : ''}):`;
        validation.errors.forEach((err) => {
          const li = document.createElement('li');
          li.textContent = err;
          this.el.validationList.appendChild(li);
        });
      } else if (validation.warnings.length > 0) {
        box.classList.add('has-warnings');
        this.el.validationSummary.textContent =
          `⚠ Máquina formalmente válida con ${validation.warnings.length} advertencia(s):`;
        validation.warnings.forEach((warn) => {
          const li = document.createElement('li');
          li.textContent = warn;
          this.el.validationList.appendChild(li);
        });
      } else {
        box.classList.add('is-valid');
        this.el.validationSummary.textContent = '✓ Máquina bien formada y determinista.';
      }
    }

    renderTape(snapshot, machine, shouldScroll = true, trailPositions = []) {
      const track = this.el.tapeTrack;
      track.innerHTML = '';

      const blank = machine.blankSymbol || '⊔';
      const trailSet = new Set(trailPositions || []);
      // Expansión dinámica de blancos a izquierda y derecha
      const padLeft = 4;
      const padRight = 4;
      const startIdx = Math.min(snapshot.minIndex, snapshot.headPos) - padLeft;
      const endIdx = Math.max(snapshot.maxIndex, snapshot.headPos) + padRight;

      let headElement = null;

      for (let i = startIdx; i <= endIdx; i++) {
        const sym = snapshot.tape[i] !== undefined ? snapshot.tape[i] : blank;
        const isHead = i === snapshot.headPos;
        const isWritten = snapshot.changedCellPos === i && snapshot.changedTo !== null;
        const isTrail = !isWritten && trailSet.has(i);
        const isBlank = sym === blank;
        const isMarked = !isBlank && !machine.inputAlphabet.includes(sym);

        const cell = document.createElement('div');
        cell.className = 'tape-cell';
        if (isBlank) cell.classList.add('is-blank');
        if (isMarked) cell.classList.add('is-marked');
        if (isHead) cell.classList.add('is-head');
        if (isTrail) cell.classList.add('is-trail');
        if (isWritten) cell.classList.add('is-written');
        cell.dataset.index = String(i);

        if (isHead) {
          const indicator = document.createElement('div');
          indicator.className = 'cell-head-indicator';

          const topRow = document.createElement('div');
          topRow.className = 'head-top-row';

          const statePill = document.createElement('span');
          statePill.className = 'head-state-pill';
          statePill.textContent = snapshot.state;
          topRow.appendChild(statePill);

          if (snapshot.dir === 'L' || snapshot.dir === 'R' || snapshot.dir === 'S') {
            const dirPill = document.createElement('span');
            dirPill.className = `head-dir-pill dir-${snapshot.dir}`;
            dirPill.textContent =
              snapshot.dir === 'L' ? '◄ L' : snapshot.dir === 'R' ? 'R ►' : '◆ S';
            topRow.appendChild(dirPill);
          }

          const arrow = document.createElement('span');
          arrow.className = 'head-arrow';

          indicator.appendChild(topRow);
          indicator.appendChild(arrow);
          cell.appendChild(indicator);
          headElement = cell;
        }

        const symEl = document.createElement('span');
        symEl.className = 'cell-symbol';
        symEl.textContent = sym;
        cell.appendChild(symEl);

        const idxEl = document.createElement('span');
        idxEl.className = 'cell-index';
        idxEl.textContent = String(i);
        cell.appendChild(idxEl);

        if (isWritten) {
          const writeTag = document.createElement('span');
          writeTag.className = 'cell-write-tag';
          writeTag.textContent = `${snapshot.changedFrom} → ${snapshot.changedTo}`;
          cell.appendChild(writeTag);
        }

        track.appendChild(cell);
      }

      if (shouldScroll && headElement) {
        this.centerHeadOnElement(headElement);
      }
    }

    centerHeadOnElement(headElement) {
      const viewport = this.el.tapeViewport;
      if (!viewport) return;
      const target =
        headElement || viewport.querySelector('.tape-cell.is-head');
      if (!target) return;

      const offsetLeft =
        target.offsetLeft - viewport.clientWidth / 2 + target.offsetWidth / 2;
      viewport.scrollTo({
        left: Math.max(0, offsetLeft),
        behavior: 'smooth'
      });
    }

    renderTelemetryAndVerdict(snapshot, isPlaying) {
      this.el.headerStepCount.textContent = String(snapshot.step);
      this.el.telState.textContent = snapshot.state;
      this.el.telSymbol.textContent = snapshot.readSymbol;
      this.el.telRule.textContent = snapshot.ruleText;
      this.el.telHeadPos.textContent = String(snapshot.headPos);

      const banner = this.el.verdictBanner;
      banner.classList.remove(
        'verdict-ready',
        'verdict-running',
        'verdict-accepted',
        'verdict-rejected'
      );

      if (snapshot.status === 'accepted') {
        banner.classList.add('verdict-accepted');
        this.el.verdictBadge.textContent = 'CADENA ACEPTADA';
      } else if (snapshot.status === 'rejected') {
        banner.classList.add('verdict-rejected');
        this.el.verdictBadge.textContent = 'CADENA RECHAZADA';
      } else if (isPlaying || snapshot.step > 0) {
        banner.classList.add('verdict-running');
        this.el.verdictBadge.textContent = isPlaying ? 'EJECUTANDO...' : 'EN PAUSA / PASO A PASO';
      } else {
        banner.classList.add('verdict-ready');
        this.el.verdictBadge.textContent = 'LISTA PARA SIMULAR';
      }

      this.el.verdictReason.textContent = snapshot.verdictReason;
    }

    renderControlsState({ canBack, canForward, isPlaying, inputValid, machineValid }) {
      this.el.btnStepBack.disabled = !canBack || isPlaying;
      this.el.btnStepForward.disabled = !canForward || isPlaying || !inputValid || !machineValid;
      this.el.btnRunAll.disabled = !canForward || isPlaying || !inputValid || !machineValid;
      this.el.btnAutoPlay.disabled = (!canForward && !isPlaying) || !inputValid || !machineValid;

      if (isPlaying) {
        this.el.btnAutoPlay.textContent = '⏸ Pausar';
        this.el.btnAutoPlay.classList.add('is-playing');
      } else {
        this.el.btnAutoPlay.textContent = '▶ Auto-Play';
        this.el.btnAutoPlay.classList.remove('is-playing');
      }
    }

    renderStateChips(machine, currentState) {
      const container = this.el.stateChipsContainer;
      container.innerHTML = '';
      const acceptSet = new Set(machine.acceptStates);
      const rejectSet = new Set(machine.rejectStates);

      machine.states.forEach((st) => {
        const chip = document.createElement('span');
        chip.className = 'state-chip';
        if (acceptSet.has(st)) chip.classList.add('is-accept');
        if (rejectSet.has(st)) chip.classList.add('is-reject');
        if (st === currentState) chip.classList.add('is-current');
        chip.textContent = st === machine.initialState ? `${st} (q₀)` : st;
        container.appendChild(chip);
      });
    }

    renderFormalTupleInputs(machine) {
      this.el.inputStates.value = machine.states.join(', ');
      this.el.inputInitial.value = machine.initialState;
      this.el.inputBlank.value = machine.blankSymbol;
      this.el.inputAccept.value = machine.acceptStates.join(', ');
      this.el.inputReject.value = machine.rejectStates.join(', ');
      this.el.inputAlphabet.value = machine.inputAlphabet.join(', ');
      this.el.inputTapeAlphabet.value = machine.tapeAlphabet.join(', ');
    }

    renderTransitionSelectors(machine) {
      const fillSelect = (selectEl, items, currentValue) => {
        selectEl.innerHTML = '';
        items.forEach((item) => {
          const opt = document.createElement('option');
          opt.value = item;
          opt.textContent = item;
          selectEl.appendChild(opt);
        });
        if (currentValue && items.includes(currentValue)) {
          selectEl.value = currentValue;
        }
      };

      fillSelect(this.el.newFrom, machine.states, this.el.newFrom.value);
      fillSelect(this.el.newTo, machine.states, this.el.newTo.value);
      fillSelect(this.el.newRead, machine.tapeAlphabet, this.el.newRead.value);
      fillSelect(this.el.newWrite, machine.tapeAlphabet, this.el.newWrite.value);

      const prevFilter = this.el.stateFilter.value;
      this.el.stateFilter.innerHTML = '<option value="__ALL__">Todos</option>';
      machine.states.forEach((st) => {
        const opt = document.createElement('option');
        opt.value = st;
        opt.textContent = st;
        this.el.stateFilter.appendChild(opt);
      });
      if (prevFilter === '__ALL__' || machine.states.includes(prevFilter)) {
        this.el.stateFilter.value = prevFilter;
      }
    }

    renderTransitionsTable(machine, activeRule, filterState, callbacks) {
      const tbody = this.el.transitionsBody;
      tbody.innerHTML = '';

      const rules = machine.transitions.filter(
        (r) => !filterState || filterState === '__ALL__' || r.from === filterState
      );

      this.el.transitionCountBadge.textContent = `${rules.length} regla${rules.length === 1 ? '' : 's'}`;

      if (rules.length === 0) {
        const tr = document.createElement('tr');
        const td = document.createElement('td');
        td.colSpan = 6;
        td.textContent = 'No hay transiciones registradas para este filtro.';
        td.style.textAlign = 'center';
        td.style.color = 'var(--text-dim)';
        tr.appendChild(td);
        tbody.appendChild(tr);
        return;
      }

      const buildInlineSelect = (options, selectedValue, onChange) => {
        const sel = document.createElement('select');
        sel.className = 'cell-select';
        const opts = options.includes(selectedValue) ? options : [selectedValue, ...options];
        opts.forEach((item) => {
          const opt = document.createElement('option');
          opt.value = item;
          opt.textContent = item;
          if (item === selectedValue) opt.selected = true;
          sel.appendChild(opt);
        });
        sel.addEventListener('change', () => onChange(sel.value));
        return sel;
      };

      rules.forEach((rule) => {
        const tr = document.createElement('tr');
        if (
          activeRule &&
          activeRule.from === rule.from &&
          activeRule.read === rule.read &&
          activeRule.to === rule.to
        ) {
          tr.classList.add('is-active-rule');
        }
        if (rule.note) {
          tr.title = rule.note;
        }

        const tdFrom = document.createElement('td');
        tdFrom.appendChild(
          buildInlineSelect(machine.states, rule.from, (val) =>
            callbacks.onUpdateRule(rule.id, 'from', val)
          )
        );

        const tdRead = document.createElement('td');
        tdRead.appendChild(
          buildInlineSelect(machine.tapeAlphabet, rule.read, (val) =>
            callbacks.onUpdateRule(rule.id, 'read', val)
          )
        );

        const tdTo = document.createElement('td');
        tdTo.appendChild(
          buildInlineSelect(machine.states, rule.to, (val) =>
            callbacks.onUpdateRule(rule.id, 'to', val)
          )
        );

        const tdWrite = document.createElement('td');
        tdWrite.appendChild(
          buildInlineSelect(machine.tapeAlphabet, rule.write, (val) =>
            callbacks.onUpdateRule(rule.id, 'write', val)
          )
        );

        const tdDir = document.createElement('td');
        tdDir.appendChild(
          buildInlineSelect(['L', 'R', 'S'], rule.dir, (val) =>
            callbacks.onUpdateRule(rule.id, 'dir', val)
          )
        );

        const tdAction = document.createElement('td');
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn-icon-del';
        delBtn.textContent = '✕';
        delBtn.title = 'Eliminar transición';
        delBtn.addEventListener('click', () => callbacks.onDeleteRule(rule.id));
        tdAction.appendChild(delBtn);

        tr.append(tdFrom, tdRead, tdTo, tdWrite, tdDir, tdAction);
        tbody.appendChild(tr);
      });
    }

    renderHistoryTable(simulator, onJumpStep) {
      const tbody = this.el.historyBody;
      tbody.innerHTML = '';

      const history = simulator.history;
      const activeIdx = simulator.cursor;
      const blank = simulator.machine.blankSymbol || '⊔';

      history.forEach((snap, idx) => {
        const tr = document.createElement('tr');
        tr.className = 'history-row-clickable';
        if (idx === activeIdx) tr.classList.add('is-active-history');
        tr.title = 'Haz clic para inspeccionar este paso en la cinta';
        tr.addEventListener('click', () => onJumpStep(idx));

        // Paso #
        const tdStep = document.createElement('td');
        tdStep.textContent = String(snap.step);

        // Estado Actual
        const tdState = document.createElement('td');
        tdState.textContent =
          snap.step === 0
            ? snap.state
            : `${snap.prevState} → ${snap.state}`;

        // Posición Cabezal
        const tdHead = document.createElement('td');
        tdHead.textContent =
          snap.step === 0
            ? String(snap.headPos)
            : `${snap.prevHeadPos} → ${snap.headPos}`;

        // Símbolo Leído
        const tdRead = document.createElement('td');
        tdRead.textContent = snap.readSymbol;

        // Instrucción Aplicada
        const tdRule = document.createElement('td');
        tdRule.textContent = snap.ruleText;

        // Dirección
        const tdDir = document.createElement('td');
        if (snap.dir === 'L' || snap.dir === 'R' || snap.dir === 'S') {
          const badge = document.createElement('span');
          badge.className = `dir-badge dir-${snap.dir}`;
          badge.textContent = snap.dir;
          tdDir.appendChild(badge);
        } else {
          tdDir.textContent = '—';
        }

        // Estado de la Cinta (resaltando celda del cabezal)
        const tdTape = document.createElement('td');
        const start = Math.min(snap.minIndex, snap.headPos) - 1;
        const end = Math.max(snap.maxIndex, snap.headPos) + 1;
        for (let p = start; p <= end; p++) {
          const sym = snap.tape[p] !== undefined ? snap.tape[p] : blank;
          if (p === snap.headPos) {
            const span = document.createElement('span');
            span.className = 'tape-trace-head';
            span.textContent = `[${sym}]`;
            tdTape.appendChild(span);
          } else {
            tdTape.appendChild(document.createTextNode(sym));
          }
          if (p < end) {
            tdTape.appendChild(document.createTextNode(' '));
          }
        }

        tr.append(tdStep, tdState, tdHead, tdRead, tdRule, tdDir, tdTape);
        tbody.appendChild(tr);
      });

      const activeRow = tbody.children[activeIdx];
      if (activeRow) {
        activeRow.scrollIntoView({ block: 'nearest' });
      }
    }

    /**
     * Calcula coordenadas de nodos para presets conocidos o distribución dinámica.
     */
    computeGraphLayout(machine) {
      const states = machine.states || [];
      const presetLayouts = {
        '0n1n': {
          q0: { x: 165, y: 155 },
          q1: { x: 405, y: 80 },
          q2: { x: 405, y: 245 },
          q3: { x: 165, y: 310 },
          q_reject: { x: 675, y: 110 },
          q_accept: { x: 675, y: 310 }
        },
        bitInverter: {
          q0: { x: 240, y: 190 },
          q_accept: { x: 600, y: 120 },
          q_reject: { x: 600, y: 270 }
        },
        palindrome: {
          q0: { x: 145, y: 190 },
          q1: { x: 345, y: 80 },
          q2: { x: 525, y: 80 },
          q5: { x: 345, y: 190 },
          q3: { x: 345, y: 300 },
          q4: { x: 525, y: 300 },
          q_accept: { x: 705, y: 125 },
          q_reject: { x: 705, y: 260 }
        },
        unaryAdd: {
          q0: { x: 155, y: 185 },
          q1: { x: 375, y: 185 },
          q2: { x: 560, y: 115 },
          q_accept: { x: 715, y: 115 },
          q_reject: { x: 560, y: 290 }
        }
      };

      const known = machine.presetId && presetLayouts[machine.presetId];
      if (known && states.every((st) => Boolean(known[st]))) {
        return known;
      }

      // Disposición automática dinámica para máquinas editadas o personalizadas
      const pos = {};
      const acceptSet = new Set(machine.acceptStates || []);
      const rejectSet = new Set(machine.rejectStates || []);
      const regular = states.filter((s) => !acceptSet.has(s) && !rejectSet.has(s));
      const accepts = states.filter((s) => acceptSet.has(s));
      const rejects = states.filter((s) => rejectSet.has(s));

      // Colocar q0 primero si está en regular
      const initIdx = regular.indexOf(machine.initialState);
      if (initIdx > 0) {
        regular.splice(initIdx, 1);
        regular.unshift(machine.initialState);
      }

      if (regular.length === 1) {
        pos[regular[0]] = { x: 240, y: 190 };
      } else if (regular.length > 1) {
        const cx = 320;
        const cy = 190;
        const rx = Math.min(200, 95 + regular.length * 18);
        const ry = Math.min(125, 65 + regular.length * 14);
        regular.forEach((st, idx) => {
          const angle = Math.PI + (idx / regular.length) * (2 * Math.PI);
          pos[st] = {
            x: Math.round(cx + rx * Math.cos(angle)),
            y: Math.round(cy + ry * Math.sin(angle))
          };
        });
      }

      accepts.forEach((st, idx) => {
        pos[st] = {
          x: 695,
          y: accepts.length === 1 ? 120 : 90 + idx * 75
        };
      });

      rejects.forEach((st, idx) => {
        pos[st] = {
          x: 695,
          y: rejects.length === 1 ? 275 : 240 + idx * 75
        };
      });

      return pos;
    }

    /**
     * Renderiza el Grafo de Estados SVG en vivo sincronizado con el motor.
     */
    renderStateGraph(machine, snapshot, onNodeClick) {
      const svg = this.el.stateGraphSvg;
      if (!svg) return;

      const svgNS = 'http://www.w3.org/2000/svg';
      const makeSvg = (tag, attrs = {}) => {
        const node = document.createElementNS(svgNS, tag);
        Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, String(v)));
        return node;
      };

      svg.innerHTML = '';

      // Definición de marcadores de flechas
      const defs = makeSvg('defs');
      const addMarker = (id, color) => {
        const marker = makeSvg('marker', {
          id,
          viewBox: '0 0 10 10',
          refX: '9',
          refY: '5',
          markerWidth: '6.5',
          markerHeight: '6.5',
          orient: 'auto-start-reverse'
        });
        marker.appendChild(makeSvg('path', { d: 'M 0 1.2 L 9.5 5 L 0 8.8 z', fill: color }));
        defs.appendChild(marker);
      };

      addMarker('arrow-default', '#9d89cf');
      addMarker('arrow-active', '#fee440');
      addMarker('arrow-accept', '#00f5d4');
      addMarker('arrow-reject', '#ff2a85');
      svg.appendChild(defs);

      const states = machine.states || [];
      if (states.length === 0) return;

      const positions = this.computeGraphLayout(machine);
      const R = 28;
      const acceptSet = new Set(machine.acceptStates || []);
      const rejectSet = new Set(machine.rejectStates || []);

      // Centroide para orientar auto-bucles hacia afuera
      let cxAll = 0;
      let cyAll = 0;
      states.forEach((st) => {
        const p = positions[st] || { x: 400, y: 190 };
        cxAll += p.x;
        cyAll += p.y;
      });
      cxAll /= states.length;
      cyAll /= states.length;

      // Agrupar transiciones por (from, to)
      const edgeGroups = new Map();
      (machine.transitions || []).forEach((rule) => {
        if (!positions[rule.from] || !positions[rule.to]) return;
        const key = `${rule.from}\u0000${rule.to}`;
        if (!edgeGroups.has(key)) {
          edgeGroups.set(key, { from: rule.from, to: rule.to, rules: [] });
        }
        edgeGroups.get(key).rules.push(rule);
      });

      const edgesLayer = makeSvg('g', { class: 'svg-edges-layer' });
      const nodesLayer = makeSvg('g', { class: 'svg-nodes-layer' });
      svg.appendChild(edgesLayer);
      svg.appendChild(nodesLayer);

      const activeRule = snapshot ? snapshot.appliedRule : null;

      edgeGroups.forEach((group) => {
        const p1 = positions[group.from];
        const p2 = positions[group.to];
        const isGroupActive =
          Boolean(activeRule) &&
          group.rules.some(
            (r) =>
              r.from === activeRule.from &&
              r.read === activeRule.read &&
              r.to === activeRule.to
          );

        const isToAccept = acceptSet.has(group.to);
        const isToReject = rejectSet.has(group.to);

        const edgeG = makeSvg('g', { class: 'svg-edge-group' });
        if (isGroupActive) edgeG.classList.add('is-active-edge');
        if (isToAccept) edgeG.classList.add('is-accept-edge');
        if (isToReject) edgeG.classList.add('is-reject-edge');

        let markerId = 'arrow-default';
        if (isGroupActive) {
          markerId = isToAccept ? 'arrow-accept' : isToReject ? 'arrow-reject' : 'arrow-active';
        } else if (isToAccept) {
          markerId = 'arrow-accept';
        } else if (isToReject) {
          markerId = 'arrow-reject';
        }

        let pathD = '';
        let labelX = 0;
        let labelY = 0;

        if (group.from === group.to) {
          // Auto-bucle orientado hacia afuera del centroide
          let vx = p1.x - cxAll;
          let vy = p1.y - cyAll;
          if (Math.hypot(vx, vy) < 12) {
            vx = 0;
            vy = -1;
          }
          // Ajuste fino para q1/q2/q3 en 0n1n
          if (machine.presetId === '0n1n' && group.from === 'q3') {
            vx = -1;
            vy = 0.2;
          }
          const theta = Math.atan2(vy, vx);
          const a1 = theta - 0.42;
          const a2 = theta + 0.42;
          const sx = p1.x + R * Math.cos(a1);
          const sy = p1.y + R * Math.sin(a1);
          const ex = p1.x + (R + 2) * Math.cos(a2);
          const ey = p1.y + (R + 2) * Math.sin(a2);
          const c1x = p1.x + (R + 54) * Math.cos(theta - 0.55);
          const c1y = p1.y + (R + 54) * Math.sin(theta - 0.55);
          const c2x = p1.x + (R + 54) * Math.cos(theta + 0.55);
          const c2y = p1.y + (R + 54) * Math.sin(theta + 0.55);

          pathD = `M ${sx.toFixed(1)} ${sy.toFixed(1)} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${ex.toFixed(1)} ${ey.toFixed(1)}`;
          labelX = p1.x + (R + 47) * Math.cos(theta);
          labelY = p1.y + (R + 47) * Math.sin(theta);
        } else {
          const dx = p2.x - p1.x;
          const dy = p2.y - p1.y;
          const dist = Math.max(1, Math.hypot(dx, dy));
          const tx = dx / dist;
          const ty = dy / dist;
          const nx = -ty;
          const ny = tx;

          const hasReverse = edgeGroups.has(`${group.to}\u0000${group.from}`);
          let bend = hasReverse ? 34 : 14;

          // Evitar cruce sobre nodos intermedios en atajos hacia q_reject
          if (!hasReverse && dist > 380) {
            bend = group.from === 'q0' && group.to === 'q_reject' ? -58 : -32;
          }

          const mx = (p1.x + p2.x) / 2 + bend * nx;
          const my = (p1.y + p2.y) / 2 + bend * ny;

          const sDx = mx - p1.x;
          const sDy = my - p1.y;
          const sDist = Math.max(1, Math.hypot(sDx, sDy));
          const sx = p1.x + R * (sDx / sDist);
          const sy = p1.y + R * (sDy / sDist);

          const eDx = p2.x - mx;
          const eDy = p2.y - my;
          const eDist = Math.max(1, Math.hypot(eDx, eDy));
          const ex = p2.x - (R + 3) * (eDx / eDist);
          const ey = p2.y - (R + 3) * (eDy / eDist);

          pathD = `M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`;
          labelX = 0.25 * sx + 0.5 * mx + 0.25 * ex;
          labelY = 0.25 * sy + 0.5 * my + 0.25 * ey;
        }

        const pathEl = makeSvg('path', {
          class: 'svg-edge-path',
          d: pathD,
          'marker-end': `url(#${markerId})`
        });
        edgeG.appendChild(pathEl);

        // Etiquetas agrupadas con fondo legible
        const labels = group.rules.map((r) => ({
          text: `${r.read}→${r.write},${r.dir}`,
          isActive:
            Boolean(activeRule) &&
            r.from === activeRule.from &&
            r.read === activeRule.read &&
            r.to === activeRule.to
        }));

        const maxLen = Math.max(...labels.map((l) => l.text.length), 5);
        const boxW = maxLen * 6.8 + 14;
        const lineH = 14;
        const boxH = labels.length * lineH + 6;
        const clampedX = Math.max(boxW / 2 + 6, Math.min(820 - boxW / 2 - 6, labelX));
        const clampedY = Math.max(boxH / 2 + 6, Math.min(380 - boxH / 2 - 6, labelY));

        const rect = makeSvg('rect', {
          class: 'svg-edge-label-bg',
          x: (clampedX - boxW / 2).toFixed(1),
          y: (clampedY - boxH / 2).toFixed(1),
          width: boxW.toFixed(1),
          height: boxH.toFixed(1),
          rx: '6',
          ry: '6'
        });
        edgeG.appendChild(rect);

        labels.forEach((lbl, idx) => {
          const textY = clampedY - boxH / 2 + 13 + idx * lineH;
          const tEl = makeSvg('text', {
            class: lbl.isActive ? 'svg-edge-label-text is-active-rule-text' : 'svg-edge-label-text',
            x: clampedX.toFixed(1),
            y: textY.toFixed(1)
          });
          tEl.textContent = lbl.text;
          edgeG.appendChild(tEl);
        });

        edgesLayer.appendChild(edgeG);
      });

      // Flecha de estado inicial q0
      if (machine.initialState && positions[machine.initialState]) {
        const initPos = positions[machine.initialState];
        const startX = Math.max(12, initPos.x - R - 46);
        const endX = initPos.x - R - 4;
        nodesLayer.appendChild(
          makeSvg('line', {
            class: 'svg-init-arrow',
            x1: startX,
            y1: initPos.y,
            x2: endX,
            y2: initPos.y,
            'marker-end': 'url(#arrow-active)'
          })
        );
        const initLabel = makeSvg('text', {
          class: 'svg-init-text',
          x: startX,
          y: initPos.y - 8
        });
        initLabel.textContent = 'q₀';
        nodesLayer.appendChild(initLabel);
      }

      // Dibujar nodos
      states.forEach((st) => {
        const p = positions[st];
        if (!p) return;

        const isAccept = acceptSet.has(st);
        const isReject = rejectSet.has(st);
        const isCurrent = snapshot && snapshot.state === st;

        const nodeG = makeSvg('g', { class: 'svg-node' });
        if (isAccept) nodeG.classList.add('is-accept');
        if (isReject) nodeG.classList.add('is-reject');
        if (isCurrent) {
          nodeG.classList.add('is-current');
          if (snapshot.status === 'accepted') nodeG.classList.add('is-final-accepted');
          if (snapshot.status === 'rejected') nodeG.classList.add('is-final-rejected');
        }

        const titleEl = makeSvg('title');
        titleEl.textContent = `Estado ${st} (clic para filtrar reglas)`;
        nodeG.appendChild(titleEl);

        nodeG.appendChild(
          makeSvg('circle', {
            class: 'svg-node-circle',
            cx: p.x,
            cy: p.y,
            r: R
          })
        );

        if (isAccept) {
          nodeG.appendChild(
            makeSvg('circle', {
              class: 'svg-node-inner-ring',
              cx: p.x,
              cy: p.y,
              r: R - 5
            })
          );
        }

        const label = makeSvg('text', {
          class: 'svg-node-label',
          x: p.x,
          y: p.y
        });
        label.textContent = st;
        nodeG.appendChild(label);

        if (typeof onNodeClick === 'function') {
          nodeG.addEventListener('click', () => onNodeClick(st));
        }

        nodesLayer.appendChild(nodeG);
      });
    }

    /**
     * Renderiza la tabla de resultados de la Suite de Pruebas Automática (1-Clic).
     */
    renderTestSuiteResults(results, onLoadInput) {
      const tbody = this.el.suiteBody;
      const badge = this.el.suiteSummaryBadge;
      if (!tbody || !badge) return;

      tbody.innerHTML = '';

      let acceptedCount = 0;
      let rejectedCount = 0;
      let otherCount = 0;

      results.forEach((res) => {
        if (res.status === 'accepted') acceptedCount++;
        else if (res.status === 'rejected') rejectedCount++;
        else otherCount++;

        const tr = document.createElement('tr');
        tr.title = res.verdictReason || '';

        const tdInput = document.createElement('td');
        tdInput.textContent = res.input === '' ? 'ε' : res.input;
        tdInput.style.fontWeight = '700';

        const tdRes = document.createElement('td');
        const pill = document.createElement('span');
        pill.className = 'suite-badge';
        if (res.status === 'accepted') {
          pill.classList.add('suite-badge-accept');
          pill.textContent = 'ACEPTADA';
        } else if (res.status === 'rejected') {
          pill.classList.add('suite-badge-reject');
          pill.textContent = 'RECHAZADA';
        } else {
          pill.classList.add('suite-badge-warn');
          pill.textContent = res.status === 'invalid_input' ? 'FUERA DE Σ' : 'ERROR';
        }
        tdRes.appendChild(pill);

        const tdState = document.createElement('td');
        tdState.textContent = res.finalState;

        const tdSteps = document.createElement('td');
        tdSteps.textContent = String(res.steps);

        const tdTape = document.createElement('td');
        tdTape.textContent = res.finalTape;

        const tdBtn = document.createElement('td');
        const loadBtn = document.createElement('button');
        loadBtn.type = 'button';
        loadBtn.className = 'btn btn-sm btn-ghost';
        loadBtn.textContent = 'Cargar';
        loadBtn.disabled = !res.validInput;
        loadBtn.addEventListener('click', () => onLoadInput(res.input));
        tdBtn.appendChild(loadBtn);

        tr.append(tdInput, tdRes, tdState, tdSteps, tdTape, tdBtn);
        tbody.appendChild(tr);
      });

      badge.textContent =
        otherCount > 0
          ? `${acceptedCount} Aceptadas · ${rejectedCount} Rechazadas · ${otherCount} Fuera de Σ`
          : `${acceptedCount} Aceptadas · ${rejectedCount} Rechazadas`;
    }
  }

  root.VaporMTRetroAudio = RetroAudioSynth;
  root.VaporMTUIRenderer = UIRenderer;
})(window);
