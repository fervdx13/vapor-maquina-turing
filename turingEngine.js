/**
 * VAPOR-MT // Motor Formal de Máquina de Turing Determinista
 * Soporta definición editable M = (Q, Σ, Γ, δ, q0, B, F, q_rej),
 * validación formal, ejecución paso a paso, retroceso con snapshots
 * y máquina precargada para L = { 0^n 1^n | n >= 1 }.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.VaporMTEngine = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const VALID_DIRECTIONS = ['L', 'R', 'S'];
  const DEFAULT_MAX_STEPS = 2500;

  /**
   * Crea la definición por defecto para L = { 0^n 1^n | n >= 1 }.
   */
  function createDefault0n1nMachine() {
    return {
      name: 'Reconocedor L = { 0ⁿ1ⁿ | n ≥ 1 }',
      description:
        'Máquina de Turing determinista de una cinta que marca pares (0 → X, 1 → Y) y verifica n ≥ 1.',
      states: ['q0', 'q1', 'q2', 'q3', 'q_accept', 'q_reject'],
      initialState: 'q0',
      acceptStates: ['q_accept'],
      rejectStates: ['q_reject'],
      inputAlphabet: ['0', '1'],
      tapeAlphabet: ['0', '1', 'X', 'Y', '⊔'],
      blankSymbol: '⊔',
      transitions: [
        // q0: Inicio / buscar el siguiente 0 sin marcar
        {
          id: 't1',
          from: 'q0',
          read: '0',
          to: 'q1',
          write: 'X',
          dir: 'R',
          note: 'Marca el 0 más a la izquierda con X y busca su 1 correspondiente.'
        },
        {
          id: 't2',
          from: 'q0',
          read: 'Y',
          to: 'q3',
          write: 'Y',
          dir: 'R',
          note: 'No quedan 0 sin marcar; pasa a verificar que solo resten Y hasta el blanco.'
        },
        {
          id: 't3',
          from: 'q0',
          read: '1',
          to: 'q_reject',
          write: '1',
          dir: 'S',
          note: 'Se encontró un 1 sin un 0 previo disponible para emparejar.'
        },
        {
          id: 't4',
          from: 'q0',
          read: '⊔',
          to: 'q_reject',
          write: '⊔',
          dir: 'S',
          note: 'Cadena vacía (ε): el lenguaje exige n ≥ 1 (al menos un 0 y un 1).'
        },

        // q1: Avanzar a la derecha saltando 0 y Y hasta hallar un 1 sin marcar
        {
          id: 't5',
          from: 'q1',
          read: '0',
          to: 'q1',
          write: '0',
          dir: 'R',
          note: 'Salta los 0 pendientes hacia la derecha buscando un 1.'
        },
        {
          id: 't6',
          from: 'q1',
          read: 'Y',
          to: 'q1',
          write: 'Y',
          dir: 'R',
          note: 'Salta los 1 ya marcados (Y) buscando el primer 1 disponible.'
        },
        {
          id: 't7',
          from: 'q1',
          read: '1',
          to: 'q2',
          write: 'Y',
          dir: 'L',
          note: 'Empareja el 1 encontrado marcándolo con Y y retrocede.'
        },
        {
          id: 't8',
          from: 'q1',
          read: '⊔',
          to: 'q_reject',
          write: '⊔',
          dir: 'S',
          note: 'Se alcanzó el blanco sin hallar un 1 para emparejar el 0 marcado (sobran 0).'
        },

        // q2: Retroceder hacia la izquierda hasta hallar la X más reciente
        {
          id: 't9',
          from: 'q2',
          read: '0',
          to: 'q2',
          write: '0',
          dir: 'L',
          note: 'Retrocede sobre los 0 pendientes buscando la última marca X.'
        },
        {
          id: 't10',
          from: 'q2',
          read: 'Y',
          to: 'q2',
          write: 'Y',
          dir: 'L',
          note: 'Retrocede sobre los 1 marcados (Y) buscando la última marca X.'
        },
        {
          id: 't11',
          from: 'q2',
          read: 'X',
          to: 'q0',
          write: 'X',
          dir: 'R',
          note: 'Localizó la X más reciente; avanza una celda a la derecha para el siguiente ciclo.'
        },

        // q3: Verificación final (solo Y seguidos de blanco)
        {
          id: 't12',
          from: 'q3',
          read: 'Y',
          to: 'q3',
          write: 'Y',
          dir: 'R',
          note: 'Verifica que todos los 1 ya estén emparejados con Y.'
        },
        {
          id: 't13',
          from: 'q3',
          read: '⊔',
          to: 'q_accept',
          write: '⊔',
          dir: 'S',
          note: 'Todos los 0 y 1 fueron emparejados exactamente (n ≥ 1).'
        },
        {
          id: 't14',
          from: 'q3',
          read: '0',
          to: 'q_reject',
          write: '0',
          dir: 'S',
          note: 'Apareció un 0 después de los 1 (formato desordenado).'
        },
        {
          id: 't15',
          from: 'q3',
          read: '1',
          to: 'q_reject',
          write: '1',
          dir: 'S',
          note: 'Sobran 1 sin emparejar al final de la cadena.'
        }
      ]
    };
  }

  /**
   * Máquina adicional opcional: Paridad par de '1' sobre {0,1}.
   */
  function createEvenOnesMachine() {
    return {
      name: 'Paridad Par de 1s sobre {0, 1}',
      description: 'Acepta cadenas binarias con una cantidad par de símbolos 1.',
      states: ['q_even', 'q_odd', 'q_accept', 'q_reject'],
      initialState: 'q_even',
      acceptStates: ['q_accept'],
      rejectStates: ['q_reject'],
      inputAlphabet: ['0', '1'],
      tapeAlphabet: ['0', '1', '⊔'],
      blankSymbol: '⊔',
      transitions: [
        { id: 'e1', from: 'q_even', read: '0', to: 'q_even', write: '0', dir: 'R', note: '0 no altera la paridad (par).' },
        { id: 'e2', from: 'q_even', read: '1', to: 'q_odd', write: '1', dir: 'R', note: '1 cambia la paridad a impar.' },
        { id: 'e3', from: 'q_even', read: '⊔', to: 'q_accept', write: '⊔', dir: 'S', note: 'Fin de cadena con cantidad par de 1s.' },
        { id: 'e4', from: 'q_odd', read: '0', to: 'q_odd', write: '0', dir: 'R', note: '0 no altera la paridad (impar).' },
        { id: 'e5', from: 'q_odd', read: '1', to: 'q_even', write: '1', dir: 'R', note: '1 cambia la paridad a par.' },
        { id: 'e6', from: 'q_odd', read: '⊔', to: 'q_reject', write: '⊔', dir: 'S', note: 'Fin de cadena con cantidad impar de 1s.' }
      ]
    };
  }

  function cloneMachine(machine) {
    return {
      name: machine.name || 'Máquina Personalizada',
      description: machine.description || '',
      states: [...(machine.states || [])],
      initialState: machine.initialState || '',
      acceptStates: [...(machine.acceptStates || [])],
      rejectStates: [...(machine.rejectStates || [])],
      inputAlphabet: [...(machine.inputAlphabet || [])],
      tapeAlphabet: [...(machine.tapeAlphabet || [])],
      blankSymbol: machine.blankSymbol || '⊔',
      transitions: (machine.transitions || []).map((t) => ({ ...t }))
    };
  }

  /**
   * Parsea listas separadas por coma eliminando espacios y duplicados preservando orden.
   */
  function parseSymbolList(raw) {
    if (Array.isArray(raw)) {
      return Array.from(new Set(raw.map((s) => String(s).trim()).filter(Boolean)));
    }
    return Array.from(
      new Set(
        String(raw || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );
  }

  /**
   * Valida formalmente la tupla M = (Q, Σ, Γ, δ, q0, B, F, q_rej).
   */
  function validateMachine(machine) {
    const errors = [];
    const warnings = [];

    const states = machine.states || [];
    const acceptStates = machine.acceptStates || [];
    const rejectStates = machine.rejectStates || [];
    const inputAlphabet = machine.inputAlphabet || [];
    const tapeAlphabet = machine.tapeAlphabet || [];
    const blank = machine.blankSymbol;
    const transitions = machine.transitions || [];

    const stateSet = new Set(states);
    const acceptSet = new Set(acceptStates);
    const rejectSet = new Set(rejectStates);
    const inputSet = new Set(inputAlphabet);
    const tapeSet = new Set(tapeAlphabet);

    if (states.length === 0) {
      errors.push('El conjunto de estados Q no puede estar vacío.');
    }

    if (!machine.initialState) {
      errors.push('Debe definirse un estado inicial q₀.');
    } else if (!stateSet.has(machine.initialState)) {
      errors.push(`El estado inicial q₀ ("${machine.initialState}") no pertenece a Q.`);
    }

    if (acceptStates.length === 0) {
      errors.push('Debe definirse al menos un estado de aceptación en F.');
    }
    for (const acc of acceptStates) {
      if (!stateSet.has(acc)) {
        errors.push(`El estado de aceptación "${acc}" no pertenece a Q.`);
      }
      if (rejectSet.has(acc)) {
        errors.push(`El estado "${acc}" no puede estar simultáneamente en F y en q_rej.`);
      }
    }

    if (rejectStates.length === 0) {
      warnings.push('No hay estados explícitos en q_rej (las detenciones sin regla se rechazarán implícitamente).');
    }
    for (const rej of rejectStates) {
      if (!stateSet.has(rej)) {
        errors.push(`El estado de rechazo "${rej}" no pertenece a Q.`);
      }
    }

    if (!blank || blank.length !== 1) {
      errors.push('El símbolo blanco (B o ⊔) debe ser exactamente un carácter.');
    } else {
      if (!tapeSet.has(blank)) {
        errors.push(`El símbolo blanco "${blank}" debe formar parte del alfabeto de la cinta Γ.`);
      }
      if (inputSet.has(blank)) {
        errors.push(`El símbolo blanco "${blank}" no debe pertenecer al alfabeto de entrada Σ.`);
      }
    }

    if (inputAlphabet.length === 0) {
      errors.push('El alfabeto de entrada Σ no puede estar vacío.');
    }
    for (const sym of inputAlphabet) {
      if (sym.length !== 1) {
        errors.push(`El símbolo de entrada "${sym}" debe tener longitud 1.`);
      }
      if (!tapeSet.has(sym)) {
        errors.push(`El símbolo "${sym}" de Σ debe estar incluido en Γ (Σ ⊆ Γ).`);
      }
    }

    for (const sym of tapeAlphabet) {
      if (sym.length !== 1) {
        errors.push(`El símbolo de cinta "${sym}" debe tener longitud 1.`);
      }
    }

    const seenPairs = new Map();
    transitions.forEach((rule, idx) => {
      const label = `Regla #${idx + 1} δ(${rule.from}, ${rule.read})`;
      if (!stateSet.has(rule.from)) {
        errors.push(`${label}: estado origen "${rule.from}" no pertenece a Q.`);
      }
      if (!stateSet.has(rule.to)) {
        errors.push(`${label}: estado destino "${rule.to}" no pertenece a Q.`);
      }
      if (!tapeSet.has(rule.read)) {
        errors.push(`${label}: símbolo leído "${rule.read}" no pertenece a Γ.`);
      }
      if (!tapeSet.has(rule.write)) {
        errors.push(`${label}: símbolo escrito "${rule.write}" no pertenece a Γ.`);
      }
      if (!VALID_DIRECTIONS.includes(rule.dir)) {
        errors.push(`${label}: dirección inválida "${rule.dir}" (use L, R o S).`);
      }

      const key = `${rule.from}\u0000${rule.read}`;
      if (seenPairs.has(key)) {
        errors.push(
          `No determinismo detectado: existen múltiples transiciones para δ(${rule.from}, ${rule.read}).`
        );
      } else {
        seenPairs.set(key, rule);
      }

      if (acceptSet.has(rule.from) || rejectSet.has(rule.from)) {
        warnings.push(
          `${label}: sale de un estado terminal (${rule.from}) y nunca será ejecutada.`
        );
      }
    });

    if (transitions.length === 0) {
      warnings.push('La tabla de transiciones δ está vacía.');
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings
    };
  }

  /**
   * Valida que la cadena de entrada pertenezca a Σ*.
   */
  function validateInputString(input, machine) {
    const str = String(input ?? '');
    const inputSet = new Set(machine.inputAlphabet || []);
    const invalidChars = [];
    for (const ch of str) {
      if (!inputSet.has(ch)) {
        invalidChars.push(ch);
      }
    }
    const uniqueInvalid = Array.from(new Set(invalidChars));
    return {
      valid: uniqueInvalid.length === 0,
      invalidChars: uniqueInvalid,
      message:
        uniqueInvalid.length > 0
          ? `Símbolo(s) fuera de Σ (${machine.inputAlphabet.join(', ')}): ${uniqueInvalid.join(', ')}`
          : 'Cadena válida perteneciente a Σ*.'
    };
  }

  function formatRule(rule) {
    if (!rule) return '—';
    return `δ(${rule.from}, ${rule.read}) → (${rule.to}, ${rule.write}, ${rule.dir})`;
  }

  /**
   * Motor de ejecución de Máquina de Turing con historial completo de snapshots.
   */
  class TuringSimulator {
    constructor(machine, options = {}) {
      this.machine = cloneMachine(machine || createDefault0n1nMachine());
      this.maxSteps = options.maxSteps || DEFAULT_MAX_STEPS;
      this.inputString = '';
      this.history = [];
      this.cursor = 0;
      this.reset('');
    }

    setMachine(machine) {
      this.machine = cloneMachine(machine);
      this.reset(this.inputString);
    }

    reset(inputString = this.inputString) {
      this.inputString = String(inputString ?? '');
      const tape = {};
      const chars = Array.from(this.inputString);
      chars.forEach((ch, idx) => {
        tape[idx] = ch;
      });

      const minIndex = 0;
      const maxIndex = Math.max(0, chars.length - 1);

      const initialState = this.machine.initialState;
      const acceptSet = new Set(this.machine.acceptStates);
      const rejectSet = new Set(this.machine.rejectStates);

      let status = 'ready';
      let verdictReason = 'Máquina lista. Presiona Paso Siguiente o Auto-Play para iniciar.';
      let halted = false;

      if (acceptSet.has(initialState)) {
        status = 'accepted';
        halted = true;
        verdictReason = `El estado inicial "${initialState}" pertenece al conjunto de aceptación F.`;
      } else if (rejectSet.has(initialState)) {
        status = 'rejected';
        halted = true;
        verdictReason = `El estado inicial "${initialState}" pertenece al conjunto de rechazo q_rej.`;
      }

      const initialSnapshot = {
        step: 0,
        state: initialState,
        prevState: null,
        headPos: 0,
        prevHeadPos: null,
        readSymbol: tape[0] !== undefined ? tape[0] : this.machine.blankSymbol,
        writtenSymbol: null,
        changedCellPos: null,
        changedFrom: null,
        changedTo: null,
        appliedRule: null,
        ruleText: 'Inicio',
        dir: '—',
        tape,
        minIndex,
        maxIndex,
        status,
        halted,
        verdictReason
      };

      this.history = [initialSnapshot];
      this.cursor = 0;
      return this.getCurrentSnapshot();
    }

    getCurrentSnapshot() {
      return this.history[this.cursor];
    }

    getHistoryUpToCursor() {
      return this.history.slice(0, this.cursor + 1);
    }

    canStepBackward() {
      return this.cursor > 0;
    }

    canStepForward() {
      const current = this.getCurrentSnapshot();
      return !current.halted && current.step < this.maxSteps;
    }

    readTapeAt(tape, pos) {
      return tape[pos] !== undefined ? tape[pos] : this.machine.blankSymbol;
    }

    findTransition(state, symbol) {
      return (this.machine.transitions || []).find(
        (t) => t.from === state && t.read === symbol
      );
    }

    stepForward() {
      // Si el usuario retrocedió y vuelve a avanzar, podemos seguir desde el historial futuro
      // o recalcular; si ya existe el siguiente paso en caché (sin cambios en máquina), lo reutilizamos.
      if (this.cursor < this.history.length - 1) {
        this.cursor += 1;
        return this.getCurrentSnapshot();
      }

      const current = this.getCurrentSnapshot();
      if (current.halted) {
        return current;
      }

      if (current.step >= this.maxSteps) {
        const limitSnapshot = {
          ...current,
          tape: { ...current.tape },
          halted: true,
          status: 'rejected',
          verdictReason: `Se alcanzó el límite de seguridad (${this.maxSteps} pasos). Posible bucle infinito.`
        };
        this.history[this.cursor] = limitSnapshot;
        return limitSnapshot;
      }

      const validation = validateMachine(this.machine);
      if (!validation.valid) {
        const invalidSnapshot = {
          ...current,
          tape: { ...current.tape },
          halted: true,
          status: 'rejected',
          verdictReason: `La definición de la máquina contiene errores formales: ${validation.errors[0]}`
        };
        this.history[this.cursor] = invalidSnapshot;
        return invalidSnapshot;
      }

      const readSym = this.readTapeAt(current.tape, current.headPos);
      const rule = this.findTransition(current.state, readSym);

      if (!rule) {
        const nextSnap = {
          step: current.step + 1,
          state: current.state,
          prevState: current.state,
          headPos: current.headPos,
          prevHeadPos: current.headPos,
          readSymbol: readSym,
          writtenSymbol: readSym,
          changedCellPos: null,
          changedFrom: null,
          changedTo: null,
          appliedRule: null,
          ruleText: `Sin regla para δ(${current.state}, ${readSym})`,
          dir: '—',
          tape: { ...current.tape },
          minIndex: Math.min(current.minIndex, current.headPos),
          maxIndex: Math.max(current.maxIndex, current.headPos),
          status: 'rejected',
          halted: true,
          verdictReason: `No existe transición definida para δ(${current.state}, ${readSym}). Detención en estado no aceptante (rechazo implícito).`
        };
        this.history.push(nextSnap);
        this.cursor = this.history.length - 1;
        return nextSnap;
      }

      const nextTape = { ...current.tape };
      nextTape[current.headPos] = rule.write;

      let nextHeadPos = current.headPos;
      if (rule.dir === 'L') nextHeadPos -= 1;
      else if (rule.dir === 'R') nextHeadPos += 1;

      const minIndex = Math.min(current.minIndex, current.headPos, nextHeadPos);
      const maxIndex = Math.max(current.maxIndex, current.headPos, nextHeadPos);

      const acceptSet = new Set(this.machine.acceptStates);
      const rejectSet = new Set(this.machine.rejectStates);

      let status = 'running';
      let halted = false;
      let verdictReason =
        rule.note ||
        `Transición ${formatRule(rule)} ejecutada. Estado actual: ${rule.to}.`;

      if (acceptSet.has(rule.to)) {
        status = 'accepted';
        halted = true;
        verdictReason =
          rule.note ||
          `Cadena aceptada al alcanzar el estado de aceptación ${rule.to}.`;
      } else if (rejectSet.has(rule.to)) {
        status = 'rejected';
        halted = true;
        verdictReason =
          rule.note ||
          `Cadena rechazada al transitar al estado de rechazo ${rule.to}.`;
      }

      const nextSnap = {
        step: current.step + 1,
        state: rule.to,
        prevState: current.state,
        headPos: nextHeadPos,
        prevHeadPos: current.headPos,
        readSymbol: readSym,
        writtenSymbol: rule.write,
        changedCellPos: current.headPos,
        changedFrom: readSym !== rule.write ? readSym : null,
        changedTo: readSym !== rule.write ? rule.write : null,
        appliedRule: { ...rule },
        ruleText: formatRule(rule),
        dir: rule.dir,
        tape: nextTape,
        minIndex,
        maxIndex,
        status,
        halted,
        verdictReason
      };

      this.history.push(nextSnap);
      this.cursor = this.history.length - 1;
      return nextSnap;
    }

    stepBackward() {
      if (this.cursor > 0) {
        this.cursor -= 1;
      }
      return this.getCurrentSnapshot();
    }

    jumpToStep(stepIndex) {
      if (stepIndex >= 0 && stepIndex < this.history.length) {
        this.cursor = stepIndex;
      }
      return this.getCurrentSnapshot();
    }

    runAll() {
      let current = this.getCurrentSnapshot();
      while (!current.halted && current.step < this.maxSteps) {
        const next = this.stepForward();
        if (next === current) break;
        current = next;
      }
      if (!current.halted && current.step >= this.maxSteps) {
        current = this.stepForward();
      }
      return current;
    }

    /**
     * Genera representación legible de la cinta en un snapshot, indicando el cabezal con [s].
     */
    formatTapeString(snapshot, pad = 1) {
      const start = Math.min(snapshot.minIndex, snapshot.headPos) - pad;
      const end = Math.max(snapshot.maxIndex, snapshot.headPos) + pad;
      const parts = [];
      for (let i = start; i <= end; i++) {
        const sym = this.readTapeAt(snapshot.tape, i);
        parts.push(i === snapshot.headPos ? `[${sym}]` : sym);
      }
      return parts.join(' ');
    }
  }

  return {
    VALID_DIRECTIONS,
    DEFAULT_MAX_STEPS,
    createDefault0n1nMachine,
    createEvenOnesMachine,
    cloneMachine,
    parseSymbolList,
    validateMachine,
    validateInputString,
    formatRule,
    TuringSimulator
  };
});
