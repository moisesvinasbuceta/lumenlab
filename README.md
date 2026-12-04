# LumenLab — Plataforma de Laboratorios Científicos Interactivos

Plataforma web modular construida en **React 19 + TypeScript + Vite** que reúne tres laboratorios interactivos ejecutados a 60 fps en el navegador, con telemetría en vivo, experimentos guiados, estado serializable en URL y modo embebible (`<iframe>`).

## Laboratorios incluidos

1. **Ondas e Interferencia 2D (`src/labs/waves/`)**
   - Resolución discretizada de la ecuación de onda 2D sobre `Float32Array` con capa absorbente en los bordes.
   - Interacción directa: pulsos, barreras reflectantes (doble rendija, cavidad resonante), efecto Doppler, sonda acústica arrastrable con osciloscopio en vivo y síntesis opcional mediante **Web Audio API**.
2. **Ecosistemas y Evolución (`src/labs/ecosystem/`)**
   - Simulación espacial de agentes (vegetación, presas y depredadores) acelerada con *spatial hash grid* y PRNG determinista.
   - Rasgo de velocidad heredable con mutación y compromiso energético, pinceles de agua/tierra/poblaciones, curva poblacional y diagrama de **espacio de fases Lotka-Volterra**.
3. **Globo 3D Planetario *"¿Y si...?"* (`src/labs/globe/`)**
   - Escena **Three.js** con carga diferida (`React.lazy`) y **shaders GLSL** personalizados.
   - Mapa de elevación real generado a partir de polígonos Natural Earth (`world-atlas`), nivel del mar dinámico en GPU (`-120 m` a `+70 m`), balance esférico de tierra emergida, inclinación axial con trópicos/círculos polares dinámicos y vuelo de cámara a 16 ciudades costeras.
4. **Mareas Atlánticas y Vertidos (`src/labs/tides/`)**
   - Ecuación 2D de **Advección-Difusión-Reacción** (`∂C/∂t + u·∇C = D∇²C − kC`) acoplada a marea semidiurna astronómica $M_2$ ($T = 12{,}42\text{ h}$) y flujo potencial ($\nabla^2 \phi = 0$) alrededor de rías, islas y espigones.
   - Secado y anegamiento intermareal dinámico, varamiento en playas, deriva superficial por viento (~3%), barreras absorbentes dibujables, curva de marea y balance de masa por horas.

## Arquitectura modular

- Cada simulación vive en un motor TypeScript puro completamente desacoplado de React (`WavesEngine`, `EcosystemEngine`, `GlobeEngine`, `TidesEngine`).
- Un único contenedor ([`LabShell.tsx`](src/shell/LabShell.tsx)) interpreta el contrato [`LabDefinition`](src/core/types.ts) para generar controles, guías, sincronización de URL y código `<iframe>` sin repetir lógica.
- `Three.js` y los datos geográficos se aíslan en un chunk bajo demanda para mantener ligera la carga inicial.

## Comandos

```bash
npm install
npm run dev      # Servidor de desarrollo
npm run test     # Tests unitarios (Vitest)
npm run lint     # Análisis estático (Oxlint)
npm run build    # Type-check + build de producción
```
