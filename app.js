/**
 * VAPOR-MT // Controlador Principal de la Aplicación
 * Coordina el motor de Máquina de Turing, el renderizador UI y el audio retro.
 */
(function () {
  'use strict';

  const Engine = window.VaporMTEngine;
  const UIRenderer = window.VaporMTUIRenderer;
  const RetroAudio = window.VaporMTRetroAudio;

  document.addEventListener('DOMContentLoaded', () => {
    const el = {
      activeMachineTitle: document.getElementById('activeMachineTitle'),
      machineStatusPill: document.getElementById('machineStatusPill'),
      machineStatusText: document.getElementById('machineStatusText'),
      presetSelect: document.getElementById('presetSelect'),
      btnRestoreDefault: document.getElementById('btnRestoreDefault'),
      btnCrtToggle: document.getElementById('btnCrtToggle'),
      crtIcon: document.getElementById('crtIcon'),
      crtLabel: document.getElementById('crtLabel'),
      btnAudioToggle: document.getElementById('btnAudioToggle'),
      audioIcon: document.getElementById('audioIcon'),
      audioLabel: document.getElementById('audioLabel'),

      headerStepCount: document.getElementById('headerStepCount'),
      inputLoadForm: document.getElementById('inputLoadForm'),
      tapeInput: document.getElementById('tapeInput'),
      inputValidationMsg: document.getElementById('inputValidationMsg'),
      quickTestPills: Array.from(document.querySelectorAll('.test-pill')),

      tapeViewport: document.getElementById('tapeViewport'),
      tapeTrack: document.getElementById('tapeTrack'),
      btnCenterHead: document.getElementById('btnCenterHead'),

      telState: document.getElementById('telState'),
      telSymbol: document.getElementById('telSymbol'),
      telRule: document.getElementById('telRule'),
      telHeadPos: document.getElementById('telHeadPos'),

      verdictBanner: document.getElementById('verdictBanner'),
      verdictBadge: document.getElementById('verdictBadge'),
      verdictReason: document.getElementById('verdictReason'),

      btnReset: document.getElementById('btnReset'),
      btnStepBack: document.getElementById('btnStepBack'),
      btnStepForward: document.getElementById('btnStepForward'),
      btnAutoPlay: document.getElementById('btnAutoPlay'),
      btnRunAll: document.getElementById('btnRunAll'),
      speedSlider: document.getElementById('speedSlider'),
      speedValueLabel: document.getElementById('speedValueLabel'),

      tabButtons: Array.from(document.querySelectorAll('.tab-btn')),
      tabPanes: Array.from(document.querySelectorAll('.tab-pane')),

      validationBox: document.getElementById('validationBox'),
      validationSummary: document.getElementById('validationSummary'),
      validationList: document.getElementById('validationList'),

      addTransitionForm: document.getElementById('addTransitionForm'),
      newFrom: document.getElementById('newFrom'),
      newRead: document.getElementById('newRead'),
      newTo: document.getElementById('newTo'),
      newWrite: document.getElementById('newWrite'),
      newDir: document.getElementById('newDir'),
      newNote: document.getElementById('newNote'),
      addRuleError: document.getElementById('addRuleError'),
      stateFilter: document.getElementById('stateFilter'),
      transitionCountBadge: document.getElementById('transitionCountBadge'),
      transitionsBody: document.getElementById('transitionsBody'),

      formalTupleForm: document.getElementById('formalTupleForm'),
      inputStates: document.getElementById('inputStates'),
      inputInitial: document.getElementById('inputInitial'),
      inputBlank: document.getElementById('inputBlank'),
      inputAccept: document.getElementById('inputAccept'),
      inputReject: document.getElementById('inputReject'),
      inputAlphabet: document.getElementById('inputAlphabet'),
      inputTapeAlphabet: document.getElementById('inputTapeAlphabet'),
      blankPresetButtons: Array.from(document.querySelectorAll('.blank-preset')),
      btnClearRules: document.getElementById('btnClearRules'),

      stateChipsContainer: document.getElementById('stateChipsContainer'),
      historyBody: document.getElementById('historyBody'),
      btnExportCsv: document.getElementById('btnExportCsv'),

      stateGraphSvg: document.getElementById('stateGraphSvg'),
      btnRunSuite: document.getElementById('btnRunSuite'),
      suiteBody: document.getElementById('suiteBody'),
      suiteSummaryBadge: document.getElementById('suiteSummaryBadge')
    };

    const audio = new RetroAudio();
    const ui = new UIRenderer(el);
    let machine = Engine.createDefault0n1nMachine();
    const simulator = new Engine.TuringSimulator(machine);

    let playTimer = null;
    let isPlaying = false;
    let playDelayMs = Number(el.speedSlider.value) || 320;
    let currentInputValid = true;

    function stopAutoPlay() {
      if (playTimer !== null) {
        clearTimeout(playTimer);
        playTimer = null;
      }
      isPlaying = false;
    }

    function updateInputValidation() {
      const val = el.tapeInput.value;
      const res = Engine.validateInputString(val, machine);
      currentInputValid = res.valid;
      if (res.valid) {
        el.inputValidationMsg.classList.remove('is-error');
        el.inputValidationMsg.textContent =
          val.length === 0
            ? `Cadena vacía (ε) cargada · Alfabeto Σ = { ${machine.inputAlphabet.join(', ')} }`
            : `Cadena válida (|w| = ${val.length}) · Alfabeto Σ = { ${machine.inputAlphabet.join(', ')} }`;
      } else {
        el.inputValidationMsg.classList.add('is-error');
        el.inputValidationMsg.textContent = res.message;
      }
      return res.valid;
    }

    function highlightActiveTestPill(value) {
      el.quickTestPills.forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.test === value);
      });
    }

    function getRecentWritePositions() {
      const positions = [];
      for (let i = Math.max(0, simulator.cursor - 2); i < simulator.cursor; i++) {
        const s = simulator.history[i];
        if (s && s.changedCellPos !== null && s.changedTo !== null) {
          positions.push(s.changedCellPos);
        }
      }
      return positions;
    }

    function handleGraphNodeClick(stateName) {
      el.stateFilter.value =
        el.stateFilter.value === stateName ? '__ALL__' : stateName;
      const snap = simulator.getCurrentSnapshot();
      ui.renderTransitionsTable(machine, snap.appliedRule, el.stateFilter.value, {
        onUpdateRule: handleUpdateRule,
        onDeleteRule: handleDeleteRule
      });
    }

    function renderSimulationView(scrollTape = true) {
      const snapshot = simulator.getCurrentSnapshot();
      const validation = Engine.validateMachine(machine);

      ui.renderHeaderMachineInfo(machine, validation);
      ui.renderValidationBox(validation);
      ui.renderTape(snapshot, machine, scrollTape, getRecentWritePositions());
      ui.renderTelemetryAndVerdict(snapshot, isPlaying);
      ui.renderStateGraph(machine, snapshot, handleGraphNodeClick);
      ui.renderStateChips(machine, snapshot.state);
      ui.renderControlsState({
        canBack: simulator.canStepBackward(),
        canForward: simulator.canStepForward(),
        isPlaying,
        inputValid: currentInputValid,
        machineValid: validation.valid
      });
      ui.renderTransitionsTable(
        machine,
        snapshot.appliedRule,
        el.stateFilter.value,
        {
          onUpdateRule: handleUpdateRule,
          onDeleteRule: handleDeleteRule
        }
      );
      ui.renderHistoryTable(simulator, handleJumpToStep);
    }

    function syncMachineEditorUI() {
      ui.renderFormalTupleInputs(machine);
      ui.renderTransitionSelectors(machine);
    }

    function loadInputString(str) {
      stopAutoPlay();
      el.tapeInput.value = str;
      highlightActiveTestPill(str);
      updateInputValidation();
      simulator.reset(str);
      renderSimulationView(true);
    }

    function playSoundForSnapshot(snap) {
      if (snap.status === 'accepted') {
        audio.playAccept();
      } else if (snap.status === 'rejected') {
        audio.playReject();
      } else if (snap.changedTo !== null) {
        audio.playWrite();
      } else {
        audio.playStep();
      }
    }

    function executeStepForward() {
      if (!updateInputValidation()) return false;
      const validation = Engine.validateMachine(machine);
      if (!validation.valid) return false;

      const prevSnap = simulator.getCurrentSnapshot();
      if (prevSnap.halted) return false;

      const nextSnap = simulator.stepForward();
      playSoundForSnapshot(nextSnap);

      if (nextSnap.halted) {
        stopAutoPlay();
      }
      renderSimulationView(true);
      return !nextSnap.halted;
    }

    function scheduleNextAutoStep() {
      if (!isPlaying) return;
      playTimer = setTimeout(() => {
        if (!isPlaying) return;
        const canContinue = executeStepForward();
        if (canContinue && isPlaying) {
          scheduleNextAutoStep();
        } else {
          stopAutoPlay();
          renderSimulationView(false);
        }
      }, playDelayMs);
    }

    function startAutoPlay() {
      if (!updateInputValidation()) return;
      const validation = Engine.validateMachine(machine);
      if (!validation.valid) return;
      if (!simulator.canStepForward()) return;

      isPlaying = true;
      renderSimulationView(false);
      scheduleNextAutoStep();
    }

    function toggleAutoPlay() {
      if (isPlaying) {
        stopAutoPlay();
        renderSimulationView(false);
      } else {
        startAutoPlay();
      }
    }

    function handleJumpToStep(stepIdx) {
      stopAutoPlay();
      simulator.jumpToStep(stepIdx);
      audio.playStep();
      renderSimulationView(true);
    }

    function applyUpdatedMachine(newMachine, resetInput = true) {
      stopAutoPlay();
      machine = Engine.cloneMachine(newMachine);
      simulator.setMachine(machine);
      if (resetInput) {
        simulator.reset(el.tapeInput.value);
      }
      if (el.suiteSummaryBadge && el.suiteBody) {
        el.suiteSummaryBadge.textContent = 'Listo para evaluar 9 cadenas';
        el.suiteBody.innerHTML =
          '<tr><td colspan="6" class="suite-empty-cell">Pulsa <strong>⚡ Ejecutar Suite Completa</strong> para probar automáticamente las 9 cadenas sobre la máquina activa.</td></tr>';
      }
      updateInputValidation();
      syncMachineEditorUI();
      renderSimulationView(true);
    }

    function handleUpdateRule(ruleId, field, value) {
      const target = machine.transitions.find((r) => r.id === ruleId);
      if (!target) return;
      target[field] = value;
      applyUpdatedMachine(machine, true);
    }

    function handleDeleteRule(ruleId) {
      machine.transitions = machine.transitions.filter((r) => r.id !== ruleId);
      applyUpdatedMachine(machine, true);
    }

    function exportHistoryToCsv() {
      const rows = [
        ['Paso', 'Estado_Origen', 'Estado_Destino', 'Cabezal_Origen', 'Cabezal_Destino', 'Simbolo_Leido', 'Instruccion_Aplicada', 'Direccion', 'Estado_Cinta']
      ];
      simulator.history.forEach((snap) => {
        rows.push([
          snap.step,
          snap.step === 0 ? snap.state : snap.prevState,
          snap.state,
          snap.step === 0 ? snap.headPos : snap.prevHeadPos,
          snap.headPos,
          snap.readSymbol,
          snap.ruleText,
          snap.dir,
          simulator.formatTapeString(snap, 1)
        ]);
      });

      const csvContent = rows
        .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
        .join('\r\n');
      const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `vapor-mt-traza-${Date.now()}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }

    // =========================================================
    // EVENT LISTENERS
    // =========================================================

    el.inputLoadForm.addEventListener('submit', (e) => {
      e.preventDefault();
      loadInputString(el.tapeInput.value);
      audio.playStep();
    });

    el.tapeInput.addEventListener('input', () => {
      highlightActiveTestPill(el.tapeInput.value);
      updateInputValidation();
      const validation = Engine.validateMachine(machine);
      ui.renderControlsState({
        canBack: simulator.canStepBackward(),
        canForward: simulator.canStepForward(),
        isPlaying,
        inputValid: currentInputValid,
        machineValid: validation.valid
      });
    });

    el.quickTestPills.forEach((btn) => {
      btn.addEventListener('click', () => {
        const testStr = btn.dataset.test ?? '';
        loadInputString(testStr);
        audio.playStep();
      });
    });

    el.btnCenterHead.addEventListener('click', () => {
      ui.centerHeadOnElement(null);
    });

    el.btnReset.addEventListener('click', () => {
      stopAutoPlay();
      simulator.reset(el.tapeInput.value);
      audio.playStep();
      renderSimulationView(true);
    });

    el.btnStepBack.addEventListener('click', () => {
      stopAutoPlay();
      if (simulator.canStepBackward()) {
        simulator.stepBackward();
        audio.playStep();
        renderSimulationView(true);
      }
    });

    el.btnStepForward.addEventListener('click', () => {
      stopAutoPlay();
      executeStepForward();
    });

    el.btnAutoPlay.addEventListener('click', () => {
      toggleAutoPlay();
    });

    el.btnRunAll.addEventListener('click', () => {
      stopAutoPlay();
      if (!updateInputValidation()) return;
      const validation = Engine.validateMachine(machine);
      if (!validation.valid) return;

      const finalSnap = simulator.runAll();
      playSoundForSnapshot(finalSnap);
      renderSimulationView(true);
    });

    el.speedSlider.addEventListener('input', () => {
      playDelayMs = Number(el.speedSlider.value);
      el.speedValueLabel.textContent = `${playDelayMs} ms`;
    });

    el.btnAudioToggle.addEventListener('click', () => {
      const next = !audio.enabled;
      audio.setEnabled(next);
      el.btnAudioToggle.classList.toggle('is-on', next);
      el.btnAudioToggle.setAttribute('aria-pressed', String(next));
      el.audioIcon.textContent = next ? '🔊' : '🔇';
      el.audioLabel.textContent = next ? 'Synth ON' : 'Synth OFF';
      if (next) audio.playStep();
    });

    el.btnCrtToggle.addEventListener('click', () => {
      const next = !document.body.classList.contains('crt-mode');
      document.body.classList.toggle('crt-mode', next);
      el.btnCrtToggle.classList.toggle('is-on', next);
      el.btnCrtToggle.setAttribute('aria-pressed', String(next));
      el.crtLabel.textContent = next ? 'CRT ON' : 'CRT OFF';
      audio.playStep();
    });

    el.btnRunSuite.addEventListener('click', () => {
      const results = Engine.runTestSuite(machine);
      ui.renderTestSuiteResults(results, (str) => {
        loadInputString(str);
        audio.playStep();
      });
      audio.playAccept();
    });

    el.btnRestoreDefault.addEventListener('click', () => {
      el.presetSelect.value = '0n1n';
      applyUpdatedMachine(Engine.createDefault0n1nMachine(), true);
      loadInputString('0011');
      audio.playWrite();
    });

    el.presetSelect.addEventListener('change', () => {
      const val = el.presetSelect.value;
      if (val === '0n1n') {
        applyUpdatedMachine(Engine.createDefault0n1nMachine(), true);
        loadInputString('0011');
      } else if (val === 'bitInverter') {
        applyUpdatedMachine(Engine.createBitInverterMachine(), true);
        loadInputString('101100');
      } else if (val === 'palindrome') {
        applyUpdatedMachine(Engine.createBinaryPalindromeMachine(), true);
        loadInputString('0110');
      } else if (val === 'unaryAdd') {
        applyUpdatedMachine(Engine.createUnaryAdditionMachine(), true);
        loadInputString('111+11');
      }
      audio.playWrite();
    });

    // Pestañas del editor
    el.tabButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const tabId = btn.dataset.tab;
        el.tabButtons.forEach((b) => {
          const active = b.dataset.tab === tabId;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-selected', String(active));
        });
        el.tabPanes.forEach((pane) => {
          pane.classList.toggle('is-active', pane.id === `tab-${tabId}`);
        });
      });
    });

    el.stateFilter.addEventListener('change', () => {
      const snap = simulator.getCurrentSnapshot();
      ui.renderTransitionsTable(machine, snap.appliedRule, el.stateFilter.value, {
        onUpdateRule: handleUpdateRule,
        onDeleteRule: handleDeleteRule
      });
    });

    el.addTransitionForm.addEventListener('submit', (e) => {
      e.preventDefault();
      el.addRuleError.hidden = true;

      const from = el.newFrom.value;
      const read = el.newRead.value;
      const to = el.newTo.value;
      const write = el.newWrite.value;
      const dir = el.newDir.value;
      const note = el.newNote.value.trim();

      const duplicate = machine.transitions.find(
        (r) => r.from === from && r.read === read
      );
      if (duplicate) {
        el.addRuleError.hidden = false;
        el.addRuleError.textContent =
          `Ya existe una transición determinista para δ(${from}, ${read}). Edítala o elimínala primero.`;
        audio.playReject();
        return;
      }

      machine.transitions.push({
        id: `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        from,
        read,
        to,
        write,
        dir,
        note
      });

      el.newNote.value = '';
      audio.playWrite();
      applyUpdatedMachine(machine, true);
    });

    el.formalTupleForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const updated = Engine.cloneMachine(machine);
      updated.presetId = null;
      updated.name = 'Máquina Personalizada';
      updated.states = Engine.parseSymbolList(el.inputStates.value);
      updated.initialState = el.inputInitial.value.trim();
      updated.blankSymbol = el.inputBlank.value.trim() || '⊔';
      updated.acceptStates = Engine.parseSymbolList(el.inputAccept.value);
      updated.rejectStates = Engine.parseSymbolList(el.inputReject.value);
      updated.inputAlphabet = Engine.parseSymbolList(el.inputAlphabet.value);
      updated.tapeAlphabet = Engine.parseSymbolList(el.inputTapeAlphabet.value);

      audio.playWrite();
      applyUpdatedMachine(updated, true);
    });

    el.blankPresetButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        el.inputBlank.value = btn.dataset.blank;
      });
    });

    el.btnClearRules.addEventListener('click', () => {
      machine.transitions = [];
      applyUpdatedMachine(machine, true);
    });

    el.btnExportCsv.addEventListener('click', exportHistoryToCsv);

    // Atajos de teclado cuando no se escribe en inputs
    document.addEventListener('keydown', (e) => {
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        toggleAutoPlay();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        stopAutoPlay();
        executeStepForward();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        stopAutoPlay();
        if (simulator.canStepBackward()) {
          simulator.stepBackward();
          audio.playStep();
          renderSimulationView(true);
        }
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        stopAutoPlay();
        simulator.reset(el.tapeInput.value);
        audio.playStep();
        renderSimulationView(true);
      }
    });

    // Inicialización
    syncMachineEditorUI();
    loadInputString('0011');
  });
})();
