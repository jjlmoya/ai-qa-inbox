<div align="center">

# AI QA INBOX

### EL TRAMO QUE FALTA ENTRE «LISTO» Y «APROBADO»

<p><strong>Una bandeja local para revisar los cambios de tus agentes de código.</strong><br>Tu agente puede terminar diez cambios mientras tú te concentras en uno. Cada entrega conserva la vista previa, los pasos de prueba, las capturas y tus comentarios para que revises cuando quieras.</p>

<a href="docs/images/cover-es.svg"><img src="docs/images/cover-es.svg" alt="Terminado no significa revisado: el agente deja un recibo con la vista previa, pruebas y capturas antes y después; la persona decide si aprueba o devuelve comentarios" width="100%"></a>

<p align="center"><strong>Una bandeja local. El siguiente paso claro para cada cambio.</strong><br><code>VISTA PREVIA</code> · <code>PRUEBAS</code> · <code>CAPTURAS</code> · <code>COMENTARIOS</code> · <code>ESTADO</code></p>

[⚡ Empezar](#01--empezar)　·　[↻ Ver el ciclo](#02--el-ciclo-de-revisión)　·　[◈ Comparar cambios visuales](#04--comparar-sin-perder-el-contexto)　·　[🤖 Configurar el agente](#05--conecta-tu-agente)　·　[English](README.md)

[![versión npm](https://img.shields.io/npm/v/ai-qa-inbox)](https://www.npmjs.com/package/ai-qa-inbox)
[![descargas npm](https://img.shields.io/npm/dm/ai-qa-inbox)](https://www.npmjs.com/package/ai-qa-inbox)
[![estrellas en GitHub](https://img.shields.io/github/stars/jjlmoya/ai-qa-inbox?style=social)](https://github.com/jjlmoya/ai-qa-inbox/stargazers)
[![licencia](https://img.shields.io/github/license/jjlmoya/ai-qa-inbox)](LICENSE)
[![comprobaciones de CI](https://img.shields.io/github/actions/workflow/status/jjlmoya/ai-qa-inbox/publish.yml?branch=main&label=CI)](https://github.com/jjlmoya/ai-qa-inbox/actions/workflows/publish.yml)

</div>

<blockquote><strong>Un requisito:</strong> Node.js 22.13 o posterior para la demo y la bandeja local.</blockquote>

<blockquote><strong>Prueba el flujo antes de añadirlo a tu proyecto.</strong> Ejecuta una muestra completa desde cualquier carpeta. Pulsa <strong>Ctrl+C</strong> para cerrar la demo y eliminar su cola temporal; no se modifican archivos del proyecto.</blockquote>

```sh
npx ai-qa-inbox demo
```

<blockquote><strong>¿Listo para usarlo en tu proyecto?</strong> Desde la carpeta de tu proyecto, copia este recorrido completo:</blockquote>

```sh
npm install --save-dev ai-qa-inbox
npx ai-qa-inbox init
npx ai-qa-inbox doctor
npx ai-qa-inbox serve
```

<p align="center"><a href="#01--empezar"><strong>Qué hace cada paso ↓</strong></a>　·　<a href="#02--el-ciclo-de-revisión">Ver primero cómo funciona ↗</a></p>

<table>
  <tr>
    <td width="50%"><a href="docs/images/dashboard-es.png"><img src="docs/images/dashboard-es.png" alt="Bandeja de AI QA Inbox con el progreso en vivo de Codex, pruebas informadas por el agente, capturas antes y después y comentarios" width="100%"></a><p align="center"><strong>Todo el trabajo terminado, en una cola</strong><br>Sigue el último hito del agente sin crear otra entrega pendiente.</p></td>
    <td width="50%"><a href="docs/images/comparison-es.png"><img src="docs/images/comparison-es.png" alt="Comparador visual en español con modos Antes, Después, Deslizar y Diferencias" width="100%"></a><p align="center"><strong>Mira qué cambió de verdad</strong><br>Alterna Antes y Después, arrastra Deslizar e inspecciona los píxeles que cambiaron.</p></td>
  </tr>
  <tr><td colspan="2" align="center"><a href="docs/images/settings-es.png"><img src="docs/images/settings-es.png" alt="Ajustes de AI QA Inbox en español para borrado, orden, idioma, avisos y copias" width="62%"></a><br><strong>Haz tuyo el flujo de revisión</strong> · Ajusta la cola y vuelve al trabajo.</td></tr>
  <tr><td colspan="2" align="center"><a href="docs/images/first-run-es.png"><img src="docs/images/first-run-es.png" alt="Bandeja vacía en español con la guía desplegada para crear una entrega de prueba sin conectar un agente" width="80%"></a><br><strong>Prueba el ciclo antes de conectar un agente</strong> · Copia un comando para tu vista previa y vuelve a la bandeja para revisar el cambio.</td></tr>
</table>

<details>
  <summary><strong>Así se ve la bandeja en el móvil</strong> · Revisión adaptable, sin marco de escritorio</summary>
  <p align="center"><a href="docs/images/dashboard-mobile-es.png"><img src="docs/images/dashboard-mobile-es.png" alt="AI QA Inbox en una pantalla móvil estrecha, con el título de cada cambio encima de sus acciones y sin desplazamiento horizontal" width="34%"></a></p>
  <p align="center"><em>Pulsa la imagen para verla a tamaño completo.</em></p>
</details>

<table>
  <tr>
    <td width="50%" valign="top"><strong>01 → 04 / LA MESA DE REVISIÓN</strong><br><a href="#01--empezar">Empezar</a> · <a href="#02--el-ciclo-de-revisión">Seguir una entrega</a> · <a href="#03--configura-la-bandeja-a-tu-gusto">Configurar la bandeja</a> · <a href="#04--comparar-sin-perder-el-contexto">Comparar píxeles</a></td>
    <td width="50%" valign="top"><strong>05 → 06 / LA GUÍA DE CAMPO</strong><br><a href="#05--conecta-tu-agente">Enseñar al agente</a> · <a href="#06--comandos">Usar el CLI</a> · <a href="docs/commands.es.md">Ver todos los comandos</a> · <a href="docs/troubleshooting.es.md">Resolver problemas</a></td>
  </tr>
</table>

<a href="docs/images/change-receipt-es.svg"><img src="docs/images/change-receipt-es.svg" alt="Recibo visual de una entrega con resumen, enlace de vista previa, pasos de prueba, capturas antes y después, commit y comentarios" width="100%"></a>

<p align="center"><strong>Cada cambio terminado deja su recibo de revisión.</strong><br>Retoma el trabajo donde lo dejó el agente, con el contexto necesario para decidir.</p>

<p align="center"><code>01 · EL CAMBIO</code> &nbsp; → &nbsp; <code>02 · LAS PRUEBAS</code> &nbsp; → &nbsp; <code>03 · TU DECISIÓN</code></p>

<blockquote><strong>La unidad útil no es un mensaje de «hecho». Es un cambio que puedes revisar de verdad.</strong><br>AI QA Inbox da a cada entrega un lugar donde llegar, un rastro que seguir y una forma clara de responder.</blockquote>

## Una forma mejor de decir «hecho»

<p align="center"><strong>No es otra lista de tareas. Es la mesa de control entre el agente y tu criterio.</strong><br>Empieza por la instalación, salta a la estación que necesitas o despliega los detalles técnicos cuando toque.</p>

<p><strong>LA RUTA DEL RECIBO</strong><br><code>01 / ENTREGA</code> — El agente deja contexto<br><code>02 / ORDENA</code> — La bandeja guarda el cambio</p>

<p><strong>EL CONTROL HUMANO</strong><br><code>03 / COMPRUEBA</code> — Sigues pasos reales<br><code>04 / DECIDE</code> — Apruebas o pides ajustes</p>

<p align="center"><em>No dejes lo que estás haciendo cada vez que termina un agente. Acumula las entregas y revísalas a tu ritmo.</em></p>

<p><strong>LO QUE VIAJA / Contexto completo</strong><br>URL exacta, instrucciones, commit, capturas y comentarios vuelven a estar juntos.</p>

<p><strong>LO QUE SE VE / Evidencia visual</strong><br>Revisa cada lado por separado, desliza la línea divisoria o inspecciona las diferencias de píxeles. Guarda pares de escritorio y móvil.</p>

<p><strong>LO QUE SE QUEDA AQUÍ / Tu proyecto sigue siendo tuyo</strong><br>Cola, capturas y navegador locales. Sin cuenta, bandeja alojada ni sincronización en la nube.</p>

<details>
  <summary><strong>¿Qué incluye una entrega que sí se puede revisar?</strong> · Un ejemplo</summary>

  <table>
    <tr><td><strong>Qué cambió</strong><br>«Ajustar el diseño de la tarjeta de perfil»</td></tr>
    <tr><td><strong>Dónde verlo</strong><br><code>http://localhost:3000/profile/</code></td></tr>
    <tr><td><strong>Cómo probarlo</strong><br>«Abre el perfil y revisa el espacio entre tarjetas en escritorio y móvil»</td></tr>
    <tr><td><strong>Qué cambió visualmente</strong><br>Capturas antes y después de la misma zona</td></tr>
  </table>
  <p align="center"><em>Contexto suficiente para revisar. Lo justo para seguir avanzando.</em></p>
</details>

<details>
  <summary><strong>Qué puede hacer AI QA Inbox</strong> · El recorrido completo</summary>

  <table>
    <tr><td><strong>Una cola para el trabajo terminado</strong></td><td>Cada entrega conserva el resumen, la vista previa y los pasos para probarla.</td></tr>
    <tr><td><strong>Comparativas visuales útiles</strong></td><td>Capturas antes y después de la zona modificada. Revisa cada lado por separado, arrastra el comparador o consulta los píxeles cambiados.</td></tr>
    <tr><td><strong>Un ciclo de revisión claro</strong></td><td>Marca el cambio como revisado o deja comentarios para la siguiente iteración autorizada.</td></tr>
    <tr><td><strong>A tu ritmo</strong></td><td>Busca, exporta y ajusta orden, actualización automática y borrado en Ajustes. Activa avisos de escritorio genéricos: no muestran el resumen ni la URL, y solo piden permiso cuando los activas. Siguen el intervalo de actualización y se pausan si se desactiva.</td></tr>
    <tr><td><strong>Local y privado</strong></td><td>La cola y las capturas quedan en el proyecto; sin cuenta, servicio alojado ni sincronización en la nube.</td></tr>
  </table>
</details>

## 01 / Empezar

<table>
  <tr><th colspan="2" align="left">⚡ Cuatro comandos. Tu primer ciclo de revisión.</th></tr>
  <tr><td width="50%"><strong>01 · AÑÁDELO</strong><br>Dependencia de desarrollo</td><td width="50%"><strong>02 · ENSÉÑALO</strong><br>Instala la skill</td></tr>
  <tr><td width="50%"><strong>03 · REVÍSALO</strong><br>Busca problemas de setup</td><td width="50%"><strong>04 · ÁBRELO</strong><br>Inicia la bandeja local</td></tr>
</table>

Necesitas Node.js **22.13 o posterior** y ejecutar los comandos desde la carpeta de tu proyecto. El bloque de instalación está al principio para que puedas probarlo antes de leer el recorrido completo.

<blockquote><strong>Ya estás dentro.</strong> Abre la dirección que imprime <code>serve</code> (normalmente <a href="http://127.0.0.1:4317/">127.0.0.1:4317</a>). Deja ese terminal abierto mientras revisas. <code>init</code> instala las instrucciones del agente y añade la cola local a <code>.gitignore</code>. Después de actualizar el paquete, reinicia <code>serve</code>; la versión aparece en la pestaña y en la bandeja.</blockquote>

Deja <code>serve</code> abierto mientras revisas: las entregas nuevas aparecen en la bandeja en cuanto cambia la cola local, sin esperar al intervalo de actualización. Desactivar la actualización automática detiene las consultas periódicas, pero los cambios en vivo siguen llegando mientras la bandeja está abierta; el intervalo elegido sirve de respaldo si se pierde esa conexión. La bandeja avisa si se interrumpen las actualizaciones en vivo y carga los últimos cambios cuando se restablecen. Pulsa <strong>Actualizar</strong> para comprobarlo al momento. Al desarrollar AI QA Inbox, la interfaz también se recarga sola cuando cambia <code>dashboard.html</code>.

Para scripts o agentes que auditen toda la cola, usa `npx ai-qa-inbox doctor --previews --json`. Comprueba todas las vistas previas locales pendientes, así que un servidor detenido de una entrega antigua puede hacer que falle la auditoría. Para una sola entrega nueva, `add` comprueba solo esa URL y la guarda con un aviso estructurado si la vista previa no está disponible. Cada diagnóstico devuelve un código estable y un paso de recuperación opcional.

<details>
<summary><strong>Prueba el ciclo sin un agente</strong> · deja tu primer recibo a mano</summary>

Arranca la vista previa de tu app y, desde otro terminal en la raíz del proyecto, registra la página que quieras revisar:

```sh
npx ai-qa-inbox add --summary "Probar el diseño del perfil" --url http://localhost:3000/profile/ --details "Filtra por rol y confirma que cada resultado coincide." --checks-status passed --checks "npm test" --git-context
```

**Vista previa.** `add` guarda el enlace, pero no inicia el servidor de tu app. Déjalo funcionando mientras la entrega espera revisión y sustituye la URL del ejemplo por la dirección real.

**Pruebas automáticas.** `--checks-status` guarda el resultado informado por el agente y `--checks` conserva los comandos exactos. La bandeja identifica el estado como información del agente; no ejecuta ni verifica esos comandos. Usa `--checks-status not-run` cuando no hayas ejecutado pruebas. Escribe en `--details` los pasos cortos para la comprobación manual; si faltan, el CLI avisa y guarda la entrega igualmente.

**Contexto de Git.** `--git-context` añade al desplegable la rama, la base común, las rutas modificadas y las líneas añadidas o eliminadas. Incluye cambios confirmados de la rama y cambios locales. En GitHub, GitLab y Bitbucket, los detalles abiertos enlazan a la comparación confirmada entre la base y `HEAD`; los cambios locales aparecen en la bandeja, pero no forman parte del enlace. Si Git no encuentra una base, muestra los cambios del árbol de trabajo desde `HEAD`. Excluye la cola privada `.ai-qa-inbox` y no guarda código fuente ni contenido del diff. Si `--commit` es un SHA hexadecimal, el enlace se infiere del remoto `origin` de GitHub, GitLab o Bitbucket; `--commit-url` tiene prioridad.
La insignia indica qué resultado comunica el agente: pruebas correctas, resultados mixtos, fallos o pruebas no ejecutadas. Al desplegar los detalles aparecen los comandos exactos.

> **Adjunta el commit correcto.** Usa `--commit` para el cambio confirmado que representa esta entrega. Si tienes cambios nuevos sin confirmar y ese `HEAD` ya tiene una fila en la bandeja, omite `--commit` y conserva `--git-context`; si no, el control de reintentos devolverá la entrega anterior.

**Tres formas de probar el flujo:**

- **Explora la bandeja:** Ejecuta `npx ai-qa-inbox demo` desde cualquier carpeta. Abre una muestra precargada con una cola temporal; pulsa **Ctrl+C** para eliminarla.
- **Pruébalo con tu app:** En una bandeja vacía, despliega **Probar una entrega sin agente**. Copia el comando `add` y cambia la URL por la vista previa de tu app. La entrega aparece al instante en las bandejas conectadas; usa **Actualizar** si se corta la conexión.
- **Conecta un agente:** Elige **Copiar instrucciones para el agente** en la bandeja vacía y pega el texto en tu agente. Si el portapapeles no está disponible, el texto queda seleccionado para copiarlo manualmente.

</details>

## 02 / El ciclo de revisión

<p align="center"><strong>UN RECIBO. TRES MOVIMIENTOS.</strong><br><code>01 · RECIBE LA ENTREGA</code>　→　<code>02 · ENCUENTRA LA PRUEBA</code>　→　<code>03 · TOMA LA DECISIÓN</code></p>

<a href="docs/images/handoff-map-es.svg"><img src="docs/images/handoff-map-es.svg" alt="Mapa del ciclo: el agente entrega resumen, URL de vista previa y pruebas; AI QA Inbox los reúne con evidencias y comentarios; la persona revisa y devuelve su decisión" width="100%"></a>

<p align="center"><strong>El recorrido entero, de un vistazo.</strong><br>El agente entrega. La bandeja conserva el contexto. Tú decides cuándo revisar y qué debe pasar después.</p>

| Etapa | Qué ocurre |
| --- | --- |
| **01 · El agente entrega** | Resumen, vista previa, pasos claros para probar y, si ayuda, capturas antes/después. |
| **02 · Tú revisas** | Abres la vista previa, sigues las instrucciones y comparas la zona modificada. |
| **03 · Decides** | Marcas el cambio como revisado o dejas comentarios para la siguiente iteración. |

### A — El agente deja el rastro

<p align="center"><strong>Cada entrega llega con su propio kit de revisión.</strong><br>No es un «ya está». Es la ruta, la prueba y el siguiente paso.</p>

<table>
  <tr><th align="left" width="50%">01 / EL CAMBIO</th><th align="left" width="50%">02 / LA PRUEBA</th></tr>
  <tr><td>Resumen breve y enlace exacto a la vista previa.</td><td>Pasos que puedes seguir. En los cambios visuales, capturas de la misma zona antes y después, con parejas etiquetadas para escritorio y móvil.</td></tr>
  <tr><th align="left">03 / EL RASTRO</th><th align="left">04 / LA PRIMERA COMPROBACIÓN</th></tr>
  <tr><td>Capturas opcionales, referencia al commit y hora de llegada. Elige el orden más nuevo o más antiguo en Ajustes.</td><td><code>add</code> comprueba las vistas previas locales con <code>HEAD</code> y, si hace falta, con un <code>GET</code> de un byte. Avisa si el servidor está parado, redirige o devuelve un error, pero guarda la entrega.</td></tr>
</table>

<details>
  <summary><strong>Mantén viva la vista previa</strong> · qué hacer si deja de responder un enlace local</summary>

  <p><strong>Deja funcionando el servidor de vista previa mientras esperas la revisión.</strong> AI QA Inbox guarda el enlace, pero no gestiona el servidor de tu app.</p>

  <table>
    <tr><th align="left" width="30%">La vista previa local requiere atención</th><td>Despliega los <strong>Detalles</strong> de la entrega para ver cómo recuperarla. El comando de inicio se guarda aparte de las notas de prueba y se puede copiar para reiniciar el servidor; luego vuelve a comprobarlo. Si cambió el puerto o la ruta, pulsa <strong>Actualizar URL de vista previa</strong> y después <strong>Comprobar vista previa</strong> en el formulario. Añádelo con <code>--preview-start-command</code>; la bandeja nunca lo ejecuta.</td></tr>
    <tr><th align="left">Ha cambiado el puerto</th><td>También puedes ejecutar <code>ai-qa-inbox update --commit &lt;sha&gt; --url &lt;nueva-url&gt;</code>. Para corregir el enlace al commit, añade <code>--commit-url &lt;url&gt;</code>.</td></tr>
    <tr><th align="left">El host es externo</th><td>Las vistas previas externas no se pueden comprobar automáticamente. Si no puedes mantener el servidor encendido, incluye en las instrucciones el comando exacto para arrancarlo.</td></tr>
  </table>
</details>

<blockquote><strong>ANTES DE REVISAR /</strong> Comprueba de una vez las vistas previas de la bandeja con <strong>Comprobar vistas previas</strong>.</blockquote>

<table>
  <tr><th align="left" width="25%">RESPONDE / ATENCIÓN / MANUAL</th><td>Cada resultado muestra una etiqueta clara y la hora de comprobación.</td></tr>
  <tr><th align="left">RELOJ DE UN MINUTO</th><td>Al minuto, el resultado cambia a <strong>Recheck</strong> para que una comprobación antigua no parezca actual.</td></tr>
  <tr><th align="left">LÍMITES SEGUROS</th><td>Se omiten los enlaces externos, las URL locales repetidas se comprueban una sola vez y la comprobación nunca modifica una entrega.</td></tr>
</table>

<details>
  <summary><strong>Mientras trabaja el agente</strong> · consulta el progreso sin crear otra entrega</summary>

  <p>En tareas largas, el agente puede reemplazar su estado de una línea en cada hito. Aparece al instante sobre la lista, no cuenta como entrega pendiente y desaparece tras 30 minutos sin actualizarse.</p>

```sh
npx --no-install ai-qa-inbox progress --agent Codex --message "Ejecutando las comprobaciones en móvil"
# Actualiza el mismo estado durante el trabajo y bórralo tras la entrega final.
npx --no-install ai-qa-inbox progress --agent Codex --clear
```
</details>

### B — Tú revisas a tu ritmo

<table>
  <tr><th align="left" width="25%">ENCUENTRA EL CAMBIO</th><td>Busca resumen, instrucciones, nombre de rama, rutas modificadas, etiquetas de escritorio o móvil, commit y URL. Cada palabra puede coincidir en cualquier parte; los acentos no cambian el resultado.</td></tr>
  <tr><th align="left">ATAJO DE TECLADO</th><td>Pulsa <code>/</code>, <code>Ctrl+K</code> o <code>⌘K</code> para buscar; <code>Escape</code> limpia la búsqueda.</td></tr>
</table>

<a href="docs/images/comparison-es.png"><img src="docs/images/comparison-es.png" alt="Comparador con modos Antes, Después, Deslizar y Diferencias" width="100%"></a>

#### Encuentra la entrega

La búsqueda recorre resumen, instrucciones, rama, rutas modificadas, etiquetas de escritorio o móvil, commit y URL. Cada palabra puede coincidir en cualquier parte; los acentos no cambian el resultado. Pulsa **/**, **Ctrl+K** o **⌘K** para buscar y **Escape** para limpiar.

La bandeja carga 50 cambios cada vez. **Mostrar más cambios** trae el siguiente grupo; la búsqueda y la exportación siguen cubriendo todos los resultados. Si no aparece nada, limpia la búsqueda desde el estado vacío o cambia el filtro de estado en **Ajustes**.

#### Comprueba la vista previa

Antes de una sesión, pulsa **Comprobar vistas previas** para comprobar juntas las URLs locales visibles.

<p><strong>RESULTADO</strong><br>El último resultado local y su hora se guardan con la entrega y reaparecen al recargar la bandeja.</p>

<p><strong>FRESCURA</strong><br>Al minuto, el resultado pasa a <strong>Recheck</strong> para que una comprobación antigua no parezca actual.</p>

Pulsa una insignia para volver a comprobar solo ese enlace. Si cambió el puerto o la ruta, usa **Editar** para guardar la dirección nueva.

<p><strong>ALCANCE</strong><br>Se omiten enlaces externos, las URLs repetidas se comprueban una sola vez y la comprobación nunca modifica entregas.</p>

#### Compara sin perderte

**Comparar** abre el visor y conserva tu sitio en la bandeja. Amplía **Notas del cambio y pasos de prueba** para leer el contexto, alterna entre pares de escritorio y móvil y marca o reabre la entrega como pendiente de revisión desde ahí mismo.

<table>
  <tr><th align="left" width="25%">CAMBIA DE VISTA</th><td>Alterna entre parejas de escritorio y móvil en el mismo visor.</td></tr>
  <tr><th align="left">SIGUE EL HILO</th><td><strong>Cambio visual anterior</strong> y <strong>Siguiente cambio visual</strong> recorren las entregas visibles según la búsqueda, estado y orden actuales.</td></tr>
  <tr><th align="left">MUEVE LA LÍNEA</th><td>En Deslizar, arrastra la divisoria con ratón o dedo. Las flechas mueven la línea o cambian de imagen.</td></tr>
  <tr><th align="left">ABRE UN LADO</th><td>Pulsa una captura para abrir directamente ese lado y su vista.</td></tr>
</table>

#### Cierra el ciclo

<table>
  <tr><th align="left" width="25%">BANDEJA LIMPIA</th><td>La búsqueda y Actualizar quedan a mano. Exportar y las acciones por lote están bajo <strong>Acciones</strong> para que los controles menos frecuentes no compitan con la lista.</td></tr>
  <tr><th align="left" width="25%">TU DECISIÓN</th><td>Marca la entrega como revisada. Abre <strong>Más acciones</strong> para editar, pedir cambios o borrar. El agente lee los comentarios pendientes con <code>ai-qa-inbox feedback</code>.</td></tr>
  <tr><th align="left">TU INFORME</th><td>Exporta la vista a Markdown. Los resultados y comandos se identifican como información del agente; la bandeja no los ejecuta ni verifica. Si hay capturas, <strong>Exportar paquete</strong> descarga el informe y las imágenes juntas en un ZIP portátil. Los enlaces relativos siguen funcionando fuera de la bandeja original.</td></tr>
  <tr><th align="left">PRIVACIDAD AL COMPARTIR</th><td>El informe oculta credenciales reconocibles en parámetros y fragmentos de URL, pero conserva los parámetros corrientes. Revisa las capturas antes de compartirlas: la redacción de URL no modifica los píxeles.</td></tr>
  <tr><th align="left">DESHACER / LIMPIAR</th><td><strong>Deshacer borrado</strong> recupera durante 30 segundos la última eliminación individual, incluida su captura y marca de revisión. También restaura las filas autoeliminadas al marcar como revisadas. <strong>Borrar revisados</strong> elimina en bloque de forma permanente y siempre pide confirmación.</td></tr>
</table>

## 03 / Configura la bandeja a tu gusto

<p><strong>La página Ajustes es el panel de mandos.</strong> Vive aparte para que la bandeja siga limpia. Aquí eliges cómo llega el trabajo, cuánto te interrumpe y qué hace cada acción.</p>

<p align="center"><code>COLA</code> · <code>RITMO</code> · <code>AVISOS</code> · <code>BORRADO</code> · <code>RESPALDO</code></p>

<details>
  <summary><strong>01 / La cola</strong> · Estado inicial y orden</summary>
  <p>Elige si al abrir ves todas las entregas, solo las pendientes o las revisadas. Ordena la cola de más nuevo a más antiguo o al revés.</p>
</details>

<details>
  <summary><strong>02 / El ritmo</strong> · Actualización automática</summary>
  <p>Desactívala o ajústala entre 5 segundos y 5 minutos. Comprueba las vistas previas locales visibles y las vuelve a comprobar cuando su estado supera un minuto. Desactiva la actualización para mantener la comprobación manual. Los avisos genéricos siguen ese intervalo y se pausan cuando lo apagas.</p>
</details>

<details>
  <summary><strong>03 / Los avisos</strong> · Sin filtrar detalles del trabajo</summary>
  <p>Son opcionales; el navegador solo pide permiso cuando los activas. El mensaje no incluye resumen ni URL. La pestaña puede mostrar cuántos cambios quedan pendientes.</p>
</details>

<details>
  <summary><strong>04 / El borrado</strong> · Tú decides qué significa el clic</summary>
  <p>Pregunta antes de borrar, elimina al instante o quita la entrega al marcarla como revisada. <strong>Undo</strong> recupera la última eliminación individual durante 30 segundos. El borrado en bloque siempre pide confirmación.</p>
</details>

<details>
  <summary><strong>05 / El idioma</strong> · Una bandeja que te resulte familiar</summary>
  <p>Elige español, inglés o <strong>Automático</strong> para seguir el idioma del navegador. La bandeja, los ajustes, las acciones y el comparador cambian juntos; los resúmenes, pruebas, comentarios y etiquetas de capturas se conservan tal como los escribió el agente.</p>
</details>

<details>
  <summary><strong>06 / La copia</strong> · Lleva tus preferencias contigo</summary>
  <p>Exporta e importa preferencias JSON, incluido el idioma, en otro navegador o dirección local. El archivo no incluye permisos, búsqueda, cola ni capturas. Las pestañas del mismo origen local se sincronizan.</p>
</details>

<table>
  <tr><th align="left" width="23%">IMPORTA CON CONFIANZA</th><td>Importar valida el archivo completo antes de aplicarlo. La preferencia de avisos se transfiere, pero el permiso del navegador no: tendrás que habilitarla en ese navegador.</td></tr>
  <tr><th align="left">LOS DATOS PERSISTEN</th><td>La cola, las capturas y las marcas de revisión permanecen en el proyecto y sobreviven a recargas y reinicios. La bandeja indica si no puede guardar la búsqueda o las preferencias.</td></tr>
  <tr><th align="left">VUELVE AL INICIO</th><td>El botón <strong>Restaurar valores iniciales</strong> recupera los valores iniciales, vuelve al idioma automático y limpia la búsqueda guardada.</td></tr>
</table>

## 04 / Comparar sin perder el contexto

<blockquote><strong>Una comparación visual es un experimento pequeño y repetible.</strong><br>Misma zona, misma ruta, mismo tamaño de pantalla. Un cambio intencional entre ambas capturas.</blockquote>

<ol>
  <li><strong>01 · ANTES</strong> — Captura la zona antes de editar.</li>
  <li><strong>02 · CAMBIO</strong> — El agente modifica el componente.</li>
  <li><strong>03 · DESPUÉS</strong> — Captura de nuevo esa misma zona.</li>
</ol>

Cada pareja tiene una acción **Comparar**, aunque los detalles estén cerrados. En el visor puedes cambiar de modo, leer los pasos, marcar o reabrir la entrega como pendiente de revisión y pasar al cambio visual anterior o siguiente sin cerrar la comparación:

<table>
  <tr><td><strong>ANTES / DESPUÉS</strong><br>Ver cada captura por separado, ajustada al visor sin deformarla, y marcar o reabrir la entrega desde el mismo visor.</td></tr>
  <tr><td><strong>DESLIZAR</strong><br>Arrastrar la línea divisoria con ratón o dedo; usa las flechas para ajustes precisos.</td></tr>
  <tr><td><strong>DIFERENCIAS</strong><br>Resaltar en magenta los píxeles que cambiaron. Es local, ignora variaciones minúsculas y requiere capturas del mismo tamaño. Las imágenes grandes se reducen para mantener ágil el visor.</td></tr>
</table>

<table>
  <tr><th align="left" width="23%">SI CAMBIAN LAS MEDIDAS</th><td>Diferencias explica por qué no puede alinear píxeles y Deslizar sigue disponible.</td></tr>
  <tr><th align="left">ACÉRCATE</th><td>Deslizar permite zoom hasta 400 %, desplazamiento y restablecimiento de vista.</td></tr>
  <tr><th align="left">COMPRUEBA LA ALINEACIÓN</th><td>El visor ajusta la imagen a sus proporciones e indica si tamaños distintos pueden reducir la precisión del alineado.</td></tr>
</table>

<details>
<summary><strong>La regla de oro de Antes y después</strong> · Qué hace que una comparación sea fiel</summary>

> **Una comparación fiel empieza por una línea base fiel.** `add` avisa si las imágenes PNG, JPEG o WebP tienen medidas distintas. Cada lado muestra solo su captura, ajustada al visor sin deformarla: si el elemento cambiado ya aparece en **Antes**, forma parte de la línea base. En el lado anterior, los márgenes vacíos se mantienen neutros para que la captura posterior no se transparente.
>
> Captura la misma ruta, tamaño, posición de scroll y estado de interfaz antes y después. Revisa la línea base antes de adjuntarla; `add` avisa con `visual_images_identical` si ambos archivos contienen los mismos bytes, así que confirma que **Antes** sea anterior a la edición. Un recorte centrado ayuda. Puedes incluir hasta cuatro pares con nombre para distintos tamaños de pantalla. Si no tienes una línea base fiable, adjunta solo la captura final.

</details>

<details>
<summary><strong>Ejemplos de captura repetible</strong> · Imágenes, Playwright, autenticación y responsive</summary>

```sh
npx ai-qa-inbox add --summary "Ajustar la tarjeta de perfil" --url http://localhost:3000/profile/ --before-image ./artifacts/profile-before.png --image ./artifacts/profile-after.png --details "Revisa el espacio de las tarjetas en escritorio y móvil."
```

Cada captura debe ser PNG, JPEG o WebP y pesar menos de 3 MB. `--before-image` requiere `--image`. Si no hay una línea base fiable, adjunta solo la captura final.

Para repetir capturas, instala Playwright en tu proyecto y usa el comando opcional `capture`. Puede guardar la ventana completa o un elemento CSS, conservando el tamaño de pantalla entre ejecuciones:

```sh
npm install --save-dev playwright
npx playwright install chromium
npx --no-install ai-qa-inbox capture --url http://localhost:3000/profile/ --output ./artifacts/profile-before.png --selector '[data-qa="profile-card"]' --viewport 1280x900
# Haz el cambio y repite el comando usando profile-after.png como destino.
npx --no-install ai-qa-inbox capture --url http://localhost:3000/profile/ --output ./artifacts/profile-after.png --selector '[data-qa="profile-card"]' --viewport 1280x900
```

Usa `--storage-state ./playwright/.auth/state.json` para una vista previa autenticada y `--wait-for '[data-qa="profile-ready"]'` si el área necesita terminar de cargar. Usa `--mask '[data-volatile]'` con el mismo selector antes y después para cubrir en magenta un reloj, un cursor parpadeante u otro movimiento irrelevante. Si el selector no coincide con ningún elemento, la captura se detiene con un error claro; las máscaras ocultan esos píxeles de la revisión, así que deja fuera de ellas el contenido importante. No incluyas el archivo de sesión en Git.

Para capturar la ventana completa más abajo en una página larga, usa la misma posición `--scroll X,Y` antes y después, en lugar de `--selector`:

```sh
npx --no-install ai-qa-inbox capture --url http://localhost:3000/profile/ --output ./artifacts/profile-before.png --viewport 1280x900 --scroll 0,640
# Haz el cambio y repite la misma ruta, vista y posición de desplazamiento.
npx --no-install ai-qa-inbox capture --url http://localhost:3000/profile/ --output ./artifacts/profile-after.png --viewport 1280x900 --scroll 0,640
```

Si ya tienes Google Chrome instalado, `--browser chrome` lo usa sin descargar un navegador Playwright. `capture` es opcional y no añade dependencias a AI QA Inbox. Después adjunta ambos archivos con `--before-image` y `--image`, o crea pares etiquetados de escritorio y móvil con `--visuals-file`.

Para trabajo responsive, conserva en el manifiesto la misma ruta, selector, vista y máscara para ambos lados. Captura **Antes** antes de editar, **Después** al terminar y luego adjunta ese mismo archivo con `add`:

```json
{
  "captures": [
    { "label": "Escritorio", "url": "http://localhost:3000/profile/", "before": "artifacts/profile-desktop-before.png", "after": "artifacts/profile-desktop-after.png", "selector": "[data-qa=profile-card]", "waitFor": "[data-qa=profile-ready]", "viewport": "1280x900", "mask": ".clock" },
    { "label": "Móvil", "url": "http://localhost:3000/profile/", "before": "artifacts/profile-mobile-before.png", "after": "artifacts/profile-mobile-after.png", "selector": "[data-qa=profile-card]", "viewport": "390x844", "mask": ".clock" }
  ]
}
```

```sh
npx --no-install ai-qa-inbox capture --visuals-file ./qa-capturas.json --side before
# Haz el cambio; la ruta, el selector, la vista y la máscara guardados se mantienen.
npx --no-install ai-qa-inbox capture --visuals-file ./qa-capturas.json --side after
npx ai-qa-inbox add --summary "Mejorar el responsive del perfil" --url http://localhost:3000/profile/ --details "Revisa el espaciado en escritorio y móvil." --visuals-file ./qa-capturas.json
```

Las rutas del manifiesto son relativas a ese archivo. Cada captura también puede definir `scroll`, `storageState`, `browser` o `timeout`; `--url` sirve como alternativa si una entrada no incluye ruta. Solo se escribe el lado seleccionado y todas las rutas de imágenes antes/después deben ser PNG y únicas. El proceso de navegador se reutiliza para todo el conjunto.

</details>

## 05 / Conecta tu agente

<p align="center"><strong>Una skill pequeña. Un recibo claro cada vez que el agente termina.</strong><br><code>INSTALA</code> → <code>ENTREGA</code> → <code>ACTUALIZA</code></p>

`init` instala la skill integrada en `.agents/skills/ai-qa-inbox/`, compartida por Codex y reconocida por GitHub Copilot, Gemini CLI, Google Antigravity, Cursor, OpenCode y Devin Desktop. Para nombrar Antigravity explícitamente, usa `npx ai-qa-inbox init --agent antigravity`; instala en la misma carpeta compartida. Para usar la carpeta nativa de Roo Code, ejecuta `npx ai-qa-inbox init --agent roo`, que instala en `.roo/skills/ai-qa-inbox/`. Devin Desktop (antes Windsurf) usa `.devin/skills/ai-qa-inbox/` con `npx ai-qa-inbox init --agent devin`. También puedes elegir estas otras carpetas nativas:

```sh
npx ai-qa-inbox init --agent claude  # .claude/skills/ai-qa-inbox/
npx ai-qa-inbox init --agent opencode # .opencode/skills/ai-qa-inbox/
npx ai-qa-inbox init --agent copilot # .github/skills/ai-qa-inbox/
npx ai-qa-inbox init --agent cursor  # .cursor/skills/ai-qa-inbox/
npx ai-qa-inbox init --agent cline   # .cline/skills/ai-qa-inbox/
npx ai-qa-inbox init --agent roo     # .roo/skills/ai-qa-inbox/
npx ai-qa-inbox init --agent devin   # .devin/skills/ai-qa-inbox/
npx ai-qa-inbox init --agent antigravity # .agents/skills/ai-qa-inbox/
```

Pídele al agente que use la skill:

```text
Usa la skill ai-qa-inbox de este proyecto. Al terminar cada cambio, deja una entrega con la URL exacta de la vista previa y pasos claros para probarlo. Si modificas la interfaz, captura la misma zona antes y después cuando sea posible.
```

<table>
  <tr><th align="left" width="23%">QUÉ ENSEÑA</th><td>Preparar vistas previas, escribir pasos de prueba, guardar capturas antes/después y continuar después de la entrega sin esperar a que acabes de revisar cambios anteriores.</td></tr>
  <tr><th align="left">SI YA EXISTE</th><td>Si <code>init</code> encuentra una skill en la carpeta elegida, la deja como está.</td></tr>
  <tr><th align="left">AL ACTUALIZAR</th><td>Usa <code>--update-skill</code> para la carpeta elegida o <code>--update-all-skills</code> para actualizar de una vez todas las copias reconocidas.</td></tr>
</table>

Para actualizar el paquete y la skill instalada:

```sh
npm install --save-dev ai-qa-inbox@latest
npx ai-qa-inbox init --update-skill
```

El botón **Copiar instrucciones para el agente** de la bandeja vacía copia una guía breve en el idioma de la interfaz; incluye el flujo de revisión, las capturas visuales y cómo elegir la carpeta nativa del agente. Si el portapapeles no está disponible, selecciona el texto para copiarlo manualmente. Para probar el flujo en tu proyecto, despliega **Probar una entrega sin agente** y copia el comando `add` para tu vista previa. La entrega aparece al instante en las bandejas conectadas; pulsa **Actualizar** si se corta la conexión. Para explorar AI QA Inbox sin arrancar tu app, ejecuta `npx ai-qa-inbox demo` desde cualquier carpeta; crea una cola temporal y la elimina al cerrar con **Ctrl+C**.

Si el proyecto tiene copias para varios agentes, ejecuta `npx ai-qa-inbox init --update-all-skills` para actualizarlas de una vez. Este comando reemplaza las personalizaciones locales dentro de esos archivos; revísalas antes.

## 06 / Comandos

<p>La <a href="docs/commands.es.md">referencia de comandos</a> documenta cada opción. El CLI incluye <code>init</code>, <code>doctor</code>, <code>progress</code>, <code>feedback</code>, <code>add</code>, <code>update</code>, <code>capture</code>, <code>demo</code>, <code>serve</code> y <code>clear</code>.</p>

<table>
  <tr><th align="left" width="23%">AYUDA EN TERMINAL</th><td><code>npx ai-qa-inbox --help</code><br><code>npx ai-qa-inbox doctor</code><br><code>npx ai-qa-inbox progress --agent Codex --message "Comprobando vista móvil"</code><br><code>npx ai-qa-inbox feedback --commit &lt;sha&gt;</code><br><code>npx ai-qa-inbox add --help</code><br><code>npx ai-qa-inbox update --help</code><br><code>npx ai-qa-inbox capture --help</code><br><code>npx ai-qa-inbox --version</code></td></tr>
  <tr><th align="left">DIAGNÓSTICO</th><td><code>doctor --previews --json</code> comprueba enlaces locales pendientes sin mostrar sus parámetros de consulta.</td></tr>
  <tr><th align="left">AUTOMATIZACIÓN</th><td><code>add --json</code> y <code>update --json</code> devuelven la URL final del commit junto con campos y códigos de aviso estables; <code>doctor --json</code> devuelve códigos de comprobación estables. <code>add</code> y <code>update</code> también devuelven códigos estructurados si fallan.</td></tr>
  <tr><th align="left">LIMPIEZA</th><td><code>clear --dry-run</code> cuenta las filas revisadas que se borrarían; <code>clear</code> las elimina y mantiene las pendientes.</td></tr>
</table>

## 07 / Requisitos y privacidad

<table>
  <tr><td><strong>REQUISITOS</strong><br>Node.js <strong>22.13+</strong>, que incluye el módulo <code>node:sqlite</code>.</td></tr>
  <tr><td><strong>DÓNDE EJECUTAR</strong><br>Desde la raíz del proyecto para usar su bandeja; <code>demo</code> funciona desde cualquier carpeta y guarda la muestra en una cola temporal.</td></tr>
  <tr><td><strong>RED LOCAL</strong><br>El servidor escucha en <code>127.0.0.1</code> y solo consulta ese servidor.</td></tr>
  <tr><td><strong>DATOS DEL PROYECTO</strong><br>Entregas, capturas y comentarios quedan en <code>.ai-qa-inbox/queue.sqlite</code>.</td></tr>
  <tr><td><strong>DATOS DEL NAVEGADOR</strong><br>Preferencias locales; la copia JSON no contiene búsqueda ni datos de la cola.</td></tr>
</table>

<p align="center"><strong>Sin cuenta · sin nube · sin dependencias de ejecución</strong></p>

## 08 / Contribuir y publicar

Las incidencias y pull requests son bienvenidas. Consulta [Contributing](CONTRIBUTING.md) para ver cómo desarrollar y publicar. También tienes la [guía de comandos](docs/commands.es.md) y la [solución de problemas](docs/troubleshooting.es.md).

<details>
<summary><strong>Qué comprueba el proyecto antes de publicar</strong> · CI y npm</summary>

<ul>
  <li><strong>Pull request hacia <code>main</code> o push a <code>main</code></strong><br>CI ejecuta pruebas en Linux, Windows y macOS con Node.js 22.13 y 24, comprobaciones visuales y una prueba del paquete instalado. Los pushes de ramas de feature no inician otra ejecución de CI.</li>
  <li><strong>Etiqueta de release <code>vX.Y.Z</code></strong><br>CI, publicación en npm, verificación de la instalación desde el registro y creación del GitHub Release.</li>
  <li><strong>Ejecución manual del workflow en <code>main</code></strong><br>CI, publicación en npm y verificación de la instalación desde el registro.</li>
</ul>

CI no publica el paquete por sí sola.

</details>

---

Si esta bandeja te ayuda a revisar con más calma el trabajo de tus agentes, [dale una estrella al proyecto](https://github.com/jjlmoya/ai-qa-inbox) y compártelo con alguien que también programe con agentes.

[Paquete npm](https://www.npmjs.com/package/ai-qa-inbox) · [Repositorio](https://github.com/jjlmoya/ai-qa-inbox) · [Versiones](https://github.com/jjlmoya/ai-qa-inbox/releases)
