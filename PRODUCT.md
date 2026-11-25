# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

SvelteKit, Tailwind CSS y Bun. PWA instalable con base de datos interna del navegador, sin backend ni cuentas.

## Users

Equipo de varias personas que usarán JW Tools con datos separados. Cada perfil conserva su información únicamente en el navegador donde se crea.

## Product Purpose

Organizar la actividad de predicación y estudio bíblico: registrar tiempo, mantener revisitas y estudios, gestionar territorios y escribir notas con citas y dictado. La app debe ser útil sin conexión y con baja fricción en móvil.

## Positioning

Un espacio personal offline-first que reúne calendario, contactos, estudios, territorios y notas en una sola PWA, sin depender de servicios externos ni sincronizar datos a una cuenta.

## Operating Context

Uso móvil y de escritorio, con navegación inferior en pantallas pequeñas. En las notas, las acciones de cita y dictado deben estar disponibles al mantener pulsado el texto o al usar el botón derecho del ratón.

## Capabilities and Constraints

- Calendario: registrar y editar horas y minutos por día en un modal; mostrar los registros y el total mensual.
- Revisitas: crear categorías y guardar personas con datos básicos, dirección, teléfono, tema y próxima visita.
- Estudios: listado de personas; agregar, editar, iniciar y quitar estudios.
- Mapa: módulo de territorios y ubicaciones, incluido por decisión del usuario.
- Notas: categorías, título, subtítulos y subsubtítulos, editor de texto, citas bíblicas y dictado por voz.
- Citas: registrar referencia con o sin texto; el texto es opcional. Se admitirá un input para escribirlo o pegarlo. Si se aporta una Biblia RTF o EPUB, se intentará usar como fuente local importable.
- Perfiles: varias personas pueden usar el mismo navegador con datos separados.
- Persistencia local; no hay sincronización en la nube ni autenticación.
- Pendiente de aportar: archivo de Biblia RTF/EPUB y, si existen, logotipo o fotos reales.

## Brand Commitments

Nombre: JW Tools. Diseño minimalista y limpio guiado por los mockups de `docs/mockups/`. El sistema visual de referencia es Sapphire Precision.

## Evidence on Hand

Mockups funcionales en `docs/mockups/calendario_y_registro_de_tiempo/`, `revisitas_por_categor_a/`, `estudios_b_blicos/`, `mapa_de_territorio_y_ubicaciones/` y `notas_y_editor_con_dictado_y_citas/`, con su sistema visual en `docs/mockups/sapphire_precision/DESIGN.md`. No se han aportado datos reales de usuarios, logotipo oficial ni archivo bíblico; no deben inventarse.

## Product Principles

- Los datos del usuario permanecen bajo su control en el dispositivo.
- Cada tarea principal se completa con el menor número de pasos posible.
- La información crítica se entiende de un vistazo, sin ruido visual.
- Las funciones avanzadas no estorban el uso cotidiano.
- Los datos de una persona nunca se mezclan con los de otra.

## Accessibility & Inclusion

Objetivos táctiles de al menos 44 px, navegación por teclado, foco visible, contraste suficiente, etiquetas en formularios y alternativa escrita al dictado. La interfaz debe adaptarse a móvil y escritorio.
