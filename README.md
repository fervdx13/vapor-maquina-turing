# VAPOR-MT // Simulador Visual de Máquina de Turing

> **Demo en vivo (GitHub Pages):** [https://fervdx13.github.io/vapor-maquina-turing/](https://fervdx13.github.io/vapor-maquina-turing/)

Aplicación web interactiva de estética **Vaporwave / Outrun retro-futurista** diseñada para la especificación formal, validación determinista y simulación visual paso a paso de Máquinas de Turing de una cinta. Incluye una Máquina de Turing completa precargada para el reconocimiento exacto del lenguaje libre de contexto (no regular):

$$L = \{ 0^n 1^n \mid n \ge 1 \}$$

---

## Descripción General

**VAPOR-MT** permite experimentar con la teoría de la computación de forma visual e interactiva sin dependencias externas ni pasos de compilación:

- **Cinta visual infinita simulada:** Desplazamiento horizontal con expansión dinámica de celdas en blanco (`⊔`) hacia la izquierda (índices negativos) y derecha, indicador animado del cabezal con dirección (`◄ L` / `R ►` / `◆ S`) y destello/rastro neón al sobrescribir (`0 → X`, `1 → Y`).
- **Grafo de Estados SVG Interactivo en Vivo:** Diagrama dinámico con nodos circulares, doble círculo para aceptación, nodo terminal de rechazo, aristas curvas y auto-bucles sincronizados en tiempo real con `turingEngine.js` (resaltando el estado actual, la transición $\delta$ ejecutada y el veredicto final en cyan o magenta). Al editar o cambiar la máquina, el grafo se reorganiza dinámicamente.
- **Suite de Pruebas Automática (1-Clic):** Botón **⚡ Ejecutar Suite Completa** que evalúa automáticamente las 9 cadenas de referencia (`01`, `0011`, `000111`, `00001111`, `001`, `011`, `0101`, `00011`, `111000`) mostrando resultado, estado final, total de pasos, cinta final y botón para cargar cualquier caso en la cinta principal.
- **Selector de Máquinas Precargadas:** Mantiene $L = \{0^n 1^n \mid n \ge 1\}$ por defecto e incluye ejemplos adicionales listos para explorar:
  - `L = { 0^n 1^n | n ≥ 1 }` *(Por defecto)*
  - `Inversor de Bits (Complemento a 1)`
  - `Palíndromos Binarios`
  - `Suma Unaria (1^n + 1^m)`
- **Control total de ejecución:** Botones de **Paso Siguiente**, **Paso Anterior** (con historial reversible por snapshots), **Auto-Play / Pausar**, **Ejecutar Todo**, **Reiniciar**, control deslizante de velocidad y atajos de teclado.
- **Editor formal integrado:** Permite modificar los componentes de la tupla ($Q, q_0, F, q_{rej}, \Sigma, \Gamma, B/\sqcup$) y agregar, editar o eliminar transiciones $\delta(q, s) = (q', s', D)$ con validación en tiempo real.
- **Trazabilidad completa:** Tabla de historial paso a paso con exportación a **CSV** e inspección directa haciendo clic en cualquier fila.
- **Atmósfera Vaporwave y Audio Retro:** Filtro opcional de monitor **CRT retro** (*scanlines* suaves desde la barra superior) y sintetizador opcional con **Web Audio API** para pasos, escrituras, aceptación y rechazo.

---

## Definición Formal para $L = \{0^n 1^n \mid n \ge 1\}$

La Máquina de Turing determinista precargada se define formalmente mediante la tupla:

$$M = (Q, \Sigma, \Gamma, \delta, q_0, \sqcup, F)$$

*(con estado explícito de rechazo $q_{rej} = \{q_{reject}\}$)*

| Componente | Definición | Descripción |
| :--- | :--- | :--- |
| **$Q$** | $\{q_0, q_1, q_2, q_3, q_{accept}, q_{reject}\}$ | Conjunto finito de estados |
| **$\Sigma$** | $\{0, 1\}$ | Alfabeto de entrada |
| **$\Gamma$** | $\{0, 1, X, Y, \sqcup\}$ | Alfabeto de la cinta ($\Sigma \subset \Gamma$) |
| **$q_0$** | $q_0$ | Estado inicial |
| **$\sqcup$** | $\sqcup$ *(también configurable como `B`)* | Símbolo blanco de la cinta ($\sqcup \in \Gamma \setminus \Sigma$) |
| **$F$** | $\{q_{accept}\}$ | Conjunto de estados de aceptación |
| **$q_{rej}$** | $\{q_{reject}\}$ | Conjunto de estados de rechazo explícitos |

### Lógica de Marcado y Verificación

1. **Inicio / Selección de `0` (`q0`):** Lee el `0` más a la izquierda sin marcar, lo reemplaza por `X`, avanza a la derecha (`R`) y pasa a `q1`. Si encuentra `Y` (todos los `0` ya fueron emparejados), avanza a `q3` para la verificación final. Si encuentra `1` o `⊔` desde el inicio, transita a `q_reject`.
2. **Búsqueda de `1` (`q1`):** Avanza hacia la derecha saltando `0` y `Y` hasta encontrar el primer `1` sin marcar; lo sobrescribe con `Y`, retrocede a la izquierda (`L`) y pasa a `q2`. Si alcanza `⊔` antes de hallar un `1`, rechaza (`q_reject`).
3. **Retorno a la última marca (`q2`):** Retrocede hacia la izquierda saltando `0` y `Y` hasta localizar la `X` más reciente; entonces se mueve una posición a la derecha (`R`) y regresa a `q0`.
4. **Verificación final (`q3`):** Recorre hacia la derecha verificando que únicamente existan símbolos `Y` hasta encontrar el símbolo blanco `⊔`, momento en el que transita a `q_accept`. Si aparece un `0` o `1` residual, transita a `q_reject`.

---

## Tabla Completa de Transiciones ($\delta$)

Todas las reglas siguen el formato $\delta(q, s) = (q', s', D)$ con $D \in \{L, R, S\}$:

| Estado ($q$) | Lee ($s$) | Nuevo Estado ($q'$) | Escribe ($s'$) | Dir. ($D$) | Comportamiento |
| :---: | :---: | :---: | :---: | :---: | :--- |
| `q0` | `0` | `q1` | `X` | `R` | Marca el `0` más a la izquierda con `X` y busca su `1` pareja |
| `q0` | `Y` | `q3` | `Y` | `R` | No quedan `0` por marcar; inicia verificación final |
| `q0` | `1` | `q_reject` | `1` | `S` | Rechaza: apareció un `1` sin un `0` previo |
| `q0` | `⊔` | `q_reject` | `⊔` | `S` | Rechaza: cadena vacía ($\varepsilon$), se requiere $n \ge 1$ |
| `q1` | `0` | `q1` | `0` | `R` | Salta `0` pendientes hacia la derecha |
| `q1` | `Y` | `q1` | `Y` | `R` | Salta `1` ya emparejados (`Y`) hacia la derecha |
| `q1` | `1` | `q2` | `Y` | `L` | Marca el `1` encontrado con `Y` y retrocede |
| `q1` | `⊔` | `q_reject` | `⊔` | `S` | Rechaza: faltan `1` para emparejar (sobran `0`) |
| `q2` | `0` | `q2` | `0` | `L` | Retrocede sobre `0` pendientes hacia la izquierda |
| `q2` | `Y` | `q2` | `Y` | `L` | Retrocede sobre `Y` hacia la izquierda |
| `q2` | `X` | `q0` | `X` | `R` | Localiza la `X` más reciente y avanza a la siguiente celda |
| `q3` | `Y` | `q3` | `Y` | `R` | Verifica que solo existan símbolos `Y` emparejados |
| `q3` | `⊔` | `q_accept` | `⊔` | `S` | **Acepta:** todos los `0` y `1` quedaron emparejados ($n \ge 1$) |
| `q3` | `0` | `q_reject` | `0` | `S` | Rechaza: apareció un `0` después de los `1` (desordenado) |
| `q3` | `1` | `q_reject` | `1` | `S` | Rechaza: sobran `1` sin emparejar al final |

---

## Casos de Prueba Incluidos

### Cadenas Aceptadas ($w \in L$)

| Cadena | $n$ | Resultado | Cinta Final |
| :--- | :---: | :--- | :--- |
| `01` | $1$ | **CADENA ACEPTADA** | `X Y [⊔]` |
| `0011` | $2$ | **CADENA ACEPTADA** | `X X Y Y [⊔]` |
| `000111` | $3$ | **CADENA ACEPTADA** | `X X X Y Y Y [⊔]` |
| `00001111` | $4$ | **CADENA ACEPTADA** | `X X X X Y Y Y Y [⊔]` |

### Cadenas Rechazadas ($w \notin L$)

| Cadena | Resultado | Motivo del Rechazo |
| :--- | :--- | :--- |
| `ε` *(vacía)* | **CADENA RECHAZADA** | El lenguaje requiere $n \ge 1$ (al menos un `0` y un `1`). |
| `001` | **CADENA RECHAZADA** | Se alcanzó el blanco `⊔` en `q1` sin hallar un `1` para el segundo `0`. |
| `011` | **CADENA RECHAZADA** | Sobran símbolos `1` sin emparejar al verificar en `q3`. |
| `0101` | **CADENA RECHAZADA** | Aparece un `0` después de un `1` (estructura no perteneciente a $0^*1^*$). |
| `00011` | **CADENA RECHAZADA** | Cantidad desigual ($n_0 > n_1$); se alcanza el blanco buscando un `1`. |
| `111000` | **CADENA RECHAZADA** | La cadena inicia directamente con `1` antes de cualquier `0`. |

---

## Arquitectura de Archivos

```text
vapor-mt/
├── index.html       # Estructura semántica, visor de cinta, formularios y créditos
├── styles.css       # Estética Vaporwave / Glassmorphism, cuadrícula 3D sutil y animaciones
├── turingEngine.js  # Motor formal determinista, validación de tupla, snapshots y presets
├── uiRenderer.js    # Renderizador de cinta, cabezal, tablas y sintetizador Web Audio
├── app.js           # Controlador de eventos, Auto-Play, atajos de teclado y exportación CSV
└── README.md        # Documentación técnica del proyecto
```

---

## Guía de Uso

1. **Abrir la aplicación:**
   - Accede directamente a la demo en vivo: [https://fervdx13.github.io/vapor-maquina-turing/](https://fervdx13.github.io/vapor-maquina-turing/)
   - O ejecútala localmente abriendo `index.html` en cualquier navegador moderno (o sirviendo la carpeta con `python -m http.server 8080`).
2. **Cargar una cadena:** Escribe cualquier cadena sobre $\Sigma = \{0, 1\}$ en el campo de entrada y pulsa **Cargar en Cinta**, o selecciona cualquiera de los botones de prueba rápida (**Válidas** / **Inválidas**).
3. **Controlar la simulación:**
   - **Paso Siguiente (`→`)** / **Paso Anterior (`←`)**: Avanza o retrocede exactamente una transición.
   - **Auto-Play / Pausar (`Espacio`)**: Ejecuta automáticamente según el deslizador de velocidad (`40 ms` – `1400 ms`).
   - **Ejecutar Todo**: Completa la ejecución hasta aceptar o rechazar.
   - **Reiniciar (`R`)**: Restablece la cinta al paso `0`.
4. **Personalizar la máquina:** En la sección **Arquitectura de la Máquina**, alterna entre **Transiciones ($\delta$)** y **Tupla Formal ($Q, \Sigma, \Gamma$)** para editar estados, alfabetos, símbolo blanco (`⊔` / `B`) o reglas. Puedes volver en cualquier momento con **↺ Restaurar 0ⁿ1ⁿ**.
5. **Trazabilidad y Audio:** Haz clic en cualquier fila del **Historial Completo de Ejecución** para inspeccionar ese instante en la cinta, descarga la traza con **⬇ Exportar CSV**, y activa o silencia el audio retro con **🔊 Synth ON/OFF**.

---

## Créditos Institucionales

- **Institución:** Instituto Tecnológico de Pachuca
- **Alumno:** Fernando Vidal Delgado (`23200905`)
- **Catedrático:** Mtro. Diego David Pérez Spíndola
- **Asignatura:** Lenguajes y Autómatas I
