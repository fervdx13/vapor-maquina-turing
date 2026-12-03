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

    renderTape(snapshot, machine, shouldScroll = true) {
      const track = this.el.tapeTrack;
      track.innerHTML = '';

      const blank = machine.blankSymbol || '⊔';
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
        const isBlank = sym === blank;
        const isMarked = !isBlank && !machine.inputAlphabet.includes(sym);

        const cell = document.createElement('div');
        cell.className = 'tape-cell';
        if (isBlank) cell.classList.add('is-blank');
        if (isMarked) cell.classList.add('is-marked');
        if (isHead) cell.classList.add('is-head');
        if (isWritten) cell.classList.add('is-written');
        cell.dataset.index = String(i);

        if (isHead) {
          const indicator = document.createElement('div');
          indicator.className = 'cell-head-indicator';

          const statePill = document.createElement('span');
          statePill.className = 'head-state-pill';
          statePill.textContent = snapshot.state;

          const arrow = document.createElement('span');
          arrow.className = 'head-arrow';

          indicator.appendChild(statePill);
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
  }

  root.VaporMTRetroAudio = RetroAudioSynth;
  root.VaporMTUIRenderer = UIRenderer;
})(window);
