# SEDI

Prototipo MVP para explorar el mantenimiento de las UT del proyecto Advenion y simular incidencias de elementos industriales. La interfaz sigue el lenguaje visual y las herramientas de `diarioUTs`.

## Desarrollo local

```sh
npm install
npm run dev
```

Validación de producción y pruebas:

```sh
npm run build
npm test
```

El workflow de GitHub Actions ejecuta las pruebas, construye la app y la publica en GitHub Pages al actualizar `main`. URL prevista: <https://dgt03euronutra.github.io/SEDI/>.

## Funcionalidad del MVP

- UT de ejemplo: A5001, A5101, A5102, A5103, A5201, A5202, A5401, A5501 y A5901.
- El inicio muestra únicamente el listado de UT. Al seleccionar una unidad se abre su ficha general; al seleccionar un componente se accede a una guía independiente para ese elemento.
- La ficha de UT agrupa su ubicación física, componentes, planos generales e histórico. La guía de componente ofrece ubicación, esquema concreto, fabricante/manual, cableado, PLC/alarmas, histórico y diagnosis en secciones desplegables.
- Las averías, avisos e históricos se limitan a la UT y al componente correspondientes.
- Vistas genéricas de instalación y esquema; se pueden cargar imágenes de instalación, planos PDF/imágenes y manuales PDF desde **Editar datos**.
- Simulación de avería y previsualización de aviso para SmartLink y Microsoft Teams. No se conecta a esos servicios ni envía mensajes externos.
- Los datos, simulaciones y avisos se guardan en IndexedDB local del navegador (`sedi-local`).

La información, las nomenclaturas y las ilustraciones iniciales son genéricas y deben sustituirse por datos aprobados antes de utilizarlas en una instalación real.
