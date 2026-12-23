# Referencia de comandos

Ejecuta los comandos del proyecto desde su carpeta raíz para usar la bandeja correcta. `demo` funciona desde cualquier carpeta. Se requiere Node.js 22.13 o posterior.
Ejecuta `npx ai-qa-inbox --help` para ver la lista de comandos. Añade `--help` (o `-h`) a `init`, `doctor`, `add`, `update`, `progress`, `feedback`, `capture`, `demo`, `serve` o `clear` para ver sus opciones. Usa `npx ai-qa-inbox --version` para comprobar la versión instalada.

## `demo`

```sh
npx ai-qa-inbox demo
```

Inicia una bandeja temporal con una vista previa de ejemplo adaptable, una pareja de capturas antes/después, notas de prueba y una insignia de pruebas superadas. La cola se guarda en la carpeta temporal del sistema; el comando no crea ni modifica archivos del proyecto actual. Pulsa **Ctrl+C** para detener el servidor y borrar la cola temporal. Usa `--port <puerto>` para elegir un puerto exacto; por defecto, `--port 0` solicita uno libre al sistema operativo. Es una forma segura de probar la revisión antes de instalar AI QA Inbox en una aplicación.

## `init`

```sh
npx ai-qa-inbox init
npx ai-qa-inbox init --agent claude
npx ai-qa-inbox init --agent copilot
npx ai-qa-inbox init --agent cursor
npx ai-qa-inbox init --agent cline
npx ai-qa-inbox init --agent codex
npx ai-qa-inbox init --agent gemini
npx ai-qa-inbox init --agent antigravity
npx ai-qa-inbox init --agent roo
npx ai-qa-inbox init --agent devin
npx ai-qa-inbox init --agent opencode
npx ai-qa-inbox init --update-all-skills
```

Añade `.ai-qa-inbox/` al `.gitignore` del proyecto e instala la skill incluida para agentes. De forma predeterminada usa `.agents/skills/ai-qa-inbox/SKILL.md`, una ubicación compartida por Codex y reconocida por Gemini CLI, Google Antigravity, GitHub Copilot, Cursor, OpenCode y Devin Desktop. Pasa `--agent codex`, `gemini` o `antigravity` para indicar explícitamente esa ubicación compartida. Usa `--agent roo`, `devin`, `opencode`, `claude`, `copilot`, `cursor` o `cline` para instalar en la carpeta nativa `.roo/skills/`, `.devin/skills/`, `.opencode/skills/`, `.claude/skills/`, `.github/skills/`, `.cursor/skills/` o `.cline/skills/`. Conserva las reglas de exclusión y las skills existentes. Puedes volver a ejecutarlo sin problema. Para actualizar a la vez el paquete y su skill:

```sh
npm install --save-dev ai-qa-inbox@latest
npx ai-qa-inbox init --update-skill
```

La opción explícita reemplaza la copia de la skill del proyecto en la carpeta del agente elegido por la versión incluida en el paquete instalado. Si el proyecto tiene copias para varios agentes, ejecuta `npx ai-qa-inbox init --update-all-skills` para actualizar de una vez todas las copias reconocidas. Esto reemplaza los cambios locales dentro de esos archivos; revisa las personalizaciones antes. Si todavía no hay una copia reconocida, instala la skill compartida predeterminada. Consulta las guías de [skills de Claude Code](https://code.claude.com/docs/en/skills), [skills de GitHub Copilot](https://docs.github.com/en/copilot/how-tos/copilot-on-github/customize-copilot/customize-cloud-agent/add-skills), [skills de Gemini CLI](https://geminicli.com/docs/cli/skills/), [skills de Google Antigravity](https://antigravity.google/docs/skills/), [skills de Roo Code](https://docs.roocode.com/features/skills), [personalización de Devin Desktop](https://docs.devin.ai/desktop/devin-local/customizations), [Agent Skills de Cursor](https://cursor.com/docs/context/skills), [skills de Cline](https://docs.cline.bot/customization/skills) y [skills de OpenCode](https://opencode.ai/docs/skills/) para conocer cómo se detectan.

Si la bandeja está vacía, usa **Copiar instrucciones para el agente** y pega el texto en tu agente de programación. Incluye los pasos de instalación e inicialización y el contenido de cada entrega de QA. Si el portapapeles no está disponible, el texto queda seleccionado para copiarlo manualmente.

## `doctor`

```sh
npx ai-qa-inbox doctor
npx ai-qa-inbox doctor --url http://127.0.0.1:4317/
npx ai-qa-inbox doctor --previews --json
```

Comprueba que Node.js y SQLite integrado cumplen los requisitos, que Git ignora `.ai-qa-inbox/`, que cada Agent Skill instalada en `.agents/skills`, `.roo/skills`, `.opencode/skills`, `.claude/skills`, `.github/skills`, `.cursor/skills` y `.cline/skills` coincide con el paquete, que Playwright y su ejecutable de Chromium están disponibles para capturar pantallas opcionalmente, y que la base de datos de una cola existente supera la comprobación rápida de integridad de SQLite. Si Playwright está instalado pero falta Chromium, `doctor` muestra el comando para instalarlo; también puedes usar Google Chrome con `capture --browser chrome`. Pasa `--url` para comparar la cabecera `X-AI-QA-Inbox-Version` de un servidor local en marcha con la versión de este CLI. Al ser una comprobación explícita de versión, `doctor` termina con error si el servidor no responde, está desactualizado o no informa su versión. La URL debe apuntar a la raíz de un servidor en `127.0.0.1`, `localhost` o `[::1]`; se rechazan hosts remotos y rutas. Usa `--previews` para auditar todas las vistas previas locales pendientes; se omiten las URL externas. Es una comprobación de toda la cola, por lo que un servidor detenido de una entrega antigua puede hacer que el comando termine con error aunque la URL de una entrega nueva esté bien. Para una sola entrega nueva o actualizada, `add` o `update` comprueba únicamente la URL local indicada y la guarda con un aviso estructurado si no está disponible. El diagnóstico muestra el origen y la ruta locales, pero oculta los parámetros de consulta y fragmentos. Las direcciones comodín como `0.0.0.0` y `[::]` fallan sin probarse, porque los revisores no pueden abrirlas. Una vista previa local inaccesible o la mayoría de los errores HTTP hacen que `doctor` termine con error. Primero comprueba con `HEAD` y, si el servidor lo rechaza con 405 o 501, reintenta una vez con un `GET` de un byte. Las respuestas de autenticación, las redirecciones y los servidores que rechazan ambos métodos se informan como avisos y requieren una comprobación manual en el navegador. Las comprobaciones son de solo lectura: no cambian entregas ni detienen procesos.

Añade `--json` si un script o agente necesita procesar el resultado sin interpretar el texto de terminal. La salida estándar contiene un objeto con la `version` del paquete, un `status` general (`pass`, `warning` o `fail`), los totales en `summary` (`pass`, `info`, `warn` y `fail`) y un arreglo `checks` con objetos `{ "status", "code", "message", "remediation?" }`. Usa `code` como identificador estable; `remediation` aparece cuando una comprobación sugiere cómo recuperarse. Los avisos mantienen el código de salida en 0; las comprobaciones fallidas salen con código 1.

Si todavía no existe una base de datos de cola, `doctor` explica que `add`, `progress` o `serve` la crearán. El diagnóstico sigue siendo de solo lectura.

## `add`

```sh
npx ai-qa-inbox add --summary "Qué ha cambiado" --url http://localhost:3000/page/ [--details "Qué comprobar" | --details-file ./qa/steps.md] [--preview-start-command "npm run dev -- --host 127.0.0.1"] [--checks-status passed|mixed|failed|not-run --checks "Comando y resultado" | --checks-file ./qa/checks.txt] [--before-image ./artifacts/before.png --image ./artifacts/after.png | --visuals-file ./qa/captures.json] [--commit <sha> --commit-url https://github.com/org/project/commit/<sha>] [--git-context] [--json]
```

| Opción | Obligatoria | Detalles |
| --- | --- | --- |
| `--summary` | Sí | Descripción breve que aparece en la bandeja (hasta 500 caracteres) |
| `--url` | Sí | URL absoluta `http:` o `https:` de la vista previa del cambio; se rechazan usuarios y contraseñas incrustados |
| `--details` | No | Descripción en texto plano o pasos de prueba (hasta 1.000 caracteres), visibles en la entrega y en los detalles plegados del comparador; si se omite, el CLI avisa, pero guarda la entrega |
| `--details-file` | No | Lee hasta 1.000 caracteres de notas en texto plano desde un archivo del proyecto; úsalo en lugar de `--details` para instrucciones en varias líneas |
| `--preview-start-command` | No | Comando exacto de una línea, guardado aparte de las notas del revisor y disponible para copiar si se detiene el servidor local de preview; no incluyas credenciales. Al abrir la cola, las notas antiguas `Preview start command: …` se trasladan a este campo. |
| `--checks-status` | No | Resultado de pruebas automáticas informado por el agente: `passed`, `mixed`, `failed` o `not-run`. La bandeja no ejecuta ni verifica las pruebas. |
| `--checks` | No | Comandos que ejecutó el agente y sus resultados exactos (hasta 1.000 caracteres); requiere `--checks-status`, salvo que `not-run` deba ir sin este parámetro |
| `--checks-file` | No | Lee desde un archivo los comandos y resultados informados por el agente en lugar de `--checks` |
| `--image` | No | Captura PNG, JPEG o WebP (hasta 3 MB); se copia a la cola local y aparece en los detalles |
| `--before-image` | No | Captura base PNG, JPEG o WebP (hasta 3 MB cada una); requiere `--image` y aparece junto a ella |
| `--visuals-file` | No | Manifiesto JSON de 1 a 4 parejas etiquetadas antes/después por vista; sustituye `--image` y `--before-image`, con rutas relativas al manifiesto |
| `--commit` | No | Identificador del cambio confirmado en Git; se ignoran los reintentos de ese commit. Omítelo para una entrega independiente con cambios sin confirmar en un `HEAD` ya entregado; `--git-context` aún puede registrar el árbol de trabajo |
| `--commit-url` | No | Enlace HTTP o HTTPS a la página del commit; requiere `--commit`, hace clicable el identificador y no puede contener usuarios ni contraseñas incrustados. Si se omite, `add` deduce el enlace desde `origin` para GitHub, GitLab y Bitbucket cuando `--commit` es un SHA hexadecimal completo o abreviado |
| `--git-context` | No | Guarda una instantánea de la rama, el commit base común, las rutas modificadas y el recuento de líneas rastreadas, incluidos los cambios confirmados de la rama y las ediciones locales. No guarda código fuente ni el contenido del diff |
| `--json` | No | Imprime un solo objeto JSON con `result` (`added` o `duplicate`), el `id` de la entrega, `commit`, `commitUrl` y los `warnings` estructurados; útil cuando otra herramienta procesa la entrega |

Usa `--checks-status` y `--checks` para mostrar en la fila el resultado informado por el agente y registrar los comandos exactos. AI QA Inbox no ejecuta ni verifica esos comandos. Usa `--checks-status not-run` para indicar que el agente no ejecutó pruebas automáticas. Anota en `--details` los pasos manuales para el revisor. Si omites `--details` y `--details-file`, `add` avisa de que faltan pasos de prueba, pero guarda la entrega. Para URL en `localhost`, `127.0.0.1` y `[::1]`, `add` comprueba con `HEAD` y, si el servidor lo rechaza, reintenta una vez con un `GET` de un byte. Muestra un aviso no bloqueante si el servidor no responde, redirige o devuelve un error HTTP. No consulta vistas previas externas y conserva la entrega incluso si falla la comprobación local.

Si quizá haya que reiniciar una vista previa local, pasa el comando exacto con `--preview-start-command "npm run dev -- --host 127.0.0.1"`. Se guarda aparte de las notas de prueba y, si falla la vista previa, aparece en el panel de recuperación con una opción para copiarlo; la bandeja nunca lo ejecuta. Para una entrega existente, puedes añadirlo o cambiarlo con `ai-qa-inbox update --commit <sha> --preview-start-command "<comando exacto>"`; pasa un valor vacío para eliminarlo. No inventes el comando ni incluyas credenciales.

El agente informa el estado guardado; AI QA Inbox no ejecuta ni verifica los comandos indicados.

Con `--json`, estas condiciones aparecen en `warnings` en lugar de líneas de registro legibles. Los objetos de aviso incluyen un `code` y un `message` estables; los avisos de vista previa local también incluyen `severity` y una posible `remediation`. Si el commit está duplicado, se devuelve el ID de la entrega existente y no se reemplaza. El aviso `duplicate_commit` sugiere `update --commit <sha>` para reintentar el mismo cambio u omitir `--commit` cuando otra entrega sin confirmar comparte el `HEAD` actual.

Usa `--git-context` cuando el revisor necesite ver qué incluye el cambio junto a la vista previa. Registra la rama, los commits base común y `HEAD` abreviados, hasta 50 rutas modificadas y las líneas añadidas/eliminadas desde esa base, incluidos los cambios confirmados de la rama y las ediciones actuales. En GitHub, GitLab y Bitbucket, los detalles de código desplegados incluyen un enlace a la comparación confirmada entre la base y `HEAD`; las ediciones locales sin confirmar aparecen en la bandeja, pero no en ese enlace. Si está disponible, la base es el ancestro común de Git con la rama predeterminada configurada en `origin`; si no, se usa una rama local predeterminada reconocida o el upstream. Si no hay ninguna, el contexto Git muestra explícitamente las ediciones del árbol de trabajo desde `HEAD`. Se excluye la cola privada `.ai-qa-inbox`. Nunca se lee ni se guarda el contenido del diff. Si no se puede recopilar el contexto Git, la entrega se guarda y JSON incluye `git_context_unavailable`.

Si `--commit` es un SHA hexadecimal completo o abreviado y omites `--commit-url`, `add` hace clicable el commit deduciendo el enlace desde el remoto `origin` para `github.com`, `gitlab.com` o `bitbucket.org`. Un `--commit-url` explícito siempre tiene prioridad. Los formatos desconocidos o los remotos autoalojados se dejan sin enlace para no inventar un destino.

Formato del manifiesto:

```json
{
  "captures": [
    { "label": "Escritorio", "before": "artifacts/before-desktop.png", "after": "artifacts/after-desktop.png" },
    { "label": "Móvil", "before": "artifacts/before-mobile.png", "after": "artifacts/after-mobile.png" }
  ]
}
```

Las etiquetas deben ser únicas y cada imagen debe ser PNG, JPEG o WebP y pesar menos de 3 MB. En la bandeja, cada pareja de vistas tiene sus propias miniaturas y **Comparar** abre un visor con selector rápido de vista. **Revelar** permite ampliar, desplazar y consultar discrepancias de tamaño para la pareja seleccionada. Si las proporciones no coinciden, la capa **Antes** permanece opaca para evitar que píxeles de **Después** se filtren en los márgenes vacíos.

Al añadir una pareja, el CLI lee sus dimensiones y avisa si no coinciden. También devuelve el aviso `visual_images_identical` si los archivos anterior y posterior contienen los mismos bytes. Comprueba que la captura base se hizo antes de editar; si no hay una línea base fiable, adjunta solo la captura final. El aviso de medidas es orientativo: la pareja se guarda porque también se admiten tamaños distintos intencionados.

## `update`

```sh
npx ai-qa-inbox update --commit <sha> [--url http://localhost:4321/new-page/] [--commit-url https://github.com/org/project/commit/<sha>] [--details "Qué comprobar" | --details-file ./qa/steps.md] [--preview-start-command "<comando exacto>"] [--checks-status passed|mixed|failed|not-run --checks "Comando y resultado" | --checks-file ./qa/checks.txt] [--json]
```

Actualiza una entrega existente seleccionada por su referencia exacta `--commit`. Pasa `--url`, `--commit-url`, `--details`, `--preview-start-command`, un resultado de pruebas informado por el agente o una combinación. AI QA Inbox no ejecuta ni verifica esas pruebas. `--commit-url` acepta un enlace HTTP o HTTPS absoluto y rechaza credenciales incrustadas; pasa `--commit-url ""` para borrar un enlace. Usa `--details ""` para borrar las notas; el comando avisará de que faltan pasos de prueba, pero las guardará vacías. Pasa `--preview-start-command ""` para borrar el comando de inicio. Las notas nuevas y los resultados de pruebas tienen un máximo de 1.000 caracteres. No se pueden combinar `--details` y `--details-file`, ni `--checks` y `--checks-file`. `--checks-status not-run` borra los comandos de pruebas guardados. Se avisa si una nueva URL local no responde, pero se guarda para que puedas corregirla cuando arranque el servidor. No se crea una entrega si no se encuentra el commit; se conservan las capturas, los comentarios del revisor y el estado de revisión.

Para scripts e integraciones de agentes, añade `--json` para imprimir un objeto con `result: "updated"`, el `id` de la entrega, `commit`, su `commitUrl` final, los nombres de los campos actualizados y `warnings` estructurados. Cada aviso tiene `code`, `severity` y `message` estables; algunos también incluyen `remediation`. Por ejemplo, si la vista previa local no está disponible, una actualización correcta devuelve `preview_unavailable` y las indicaciones de recuperación que también devuelve `add --json`.

Si el comando falla, termina con código 1 e imprime un objeto JSON de error. Los errores de entrada usan `input.invalid`; si el commit no coincide con ninguna entrega de la bandeja, se devuelve `entry.not_found` con un paso de recuperación. Los agentes deben decidir según `result` y `code` de nivel superior, y usar `message` solo para mostrarlo.

```json
{
  "result": "error",
  "command": "update",
  "code": "entry.not_found",
  "message": "No inbox entry matches that commit reference.",
  "remediation": "Check the exact commit reference shown on the Inbox card, then retry the update."
}
```

```json
{
  "result": "updated",
  "id": "<entry-id>",
  "commit": "abc123",
  "updated": ["url", "details"],
  "warnings": [
    {
      "code": "preview_unavailable",
      "severity": "FAIL",
      "message": "Local preview could not be reached (ECONNREFUSED). Start its server and verify the URL. If it moved to another port, run `ai-qa-inbox update --commit <sha> --url <url>` or edit the Preview URL in the Inbox.",
      "remediation": "Start the app server and verify the URL. If it moved to another port, run `ai-qa-inbox update --commit <sha> --url <url>` or edit the Preview URL in the Inbox."
    }
  ]
}
```

## `capture`

```sh
npx --no-install ai-qa-inbox capture --url http://localhost:3000/profile/ --output ./artifacts/profile-after.png [options]
npx --no-install ai-qa-inbox capture --visuals-file ./qa-capturas.json --side before
```

`capture` inicia Playwright desde `node_modules` del proyecto actual; AI QA Inbox no instala ni incluye un navegador. Instala Playwright y Chromium una vez en el proyecto:

```sh
npm install --save-dev playwright
npx playwright install chromium
```

| Opción | Obligatoria | Detalles |
| --- | --- | --- |
| `--url` | Sí para una captura; opcional como URL alternativa con manifiesto | URL absoluta HTTP o HTTPS de la vista previa; se rechazan usuarios y contraseñas incrustados |
| `--output` | Sí para una captura | Ruta de salida PNG; crea las carpetas necesarias y rechaza archivos de más de 3 MB |
| `--visuals-file` | Sí junto con `--side` para capturar un conjunto | Manifiesto de 1 a 4 parejas etiquetadas; cada pareja conserva la ruta, los destinos y los ajustes de captura en ambas ejecuciones |
| `--side` | Sí junto con `--visuals-file` | Captura solo `before` o `after`; los archivos del otro lado no se modifican |
| `--selector` | No | Captura el elemento visible que coincida con este selector CSS; debe coincidir con uno solo. Si se omite, captura la ventana |
| `--wait-for` | No | Espera a que un selector CSS sea visible antes de capturar |
| `--mask` | No | Cubre con magenta visible los elementos coincidentes en el PNG; la captura falla si no hay coincidencias |
| `--viewport` | No | `ANCHOxALTO` en píxeles, de 200 a 8192; predeterminado `1280x800` |
| `--scroll` | No | Fija el desplazamiento de la página como coordenadas CSS no negativas `X,Y`, por ejemplo `0,640`; úsalo sin `--selector`, que desplaza automáticamente el elemento al área visible |
| `--storage-state` | No | Estado JSON de Playwright para una vista autenticada; mantén el archivo fuera del control de versiones |
| `--browser` | No | `chromium` (predeterminado) o `chrome` para usar un Google Chrome instalado |
| `--timeout` | No | Tiempo límite de navegación y del selector, en milisegundos, de 500 a 120000; predeterminado `10000` |

Antes y después del cambio, captura la misma ruta, selector o posición de desplazamiento, vista y estado de interfaz. Usa `--scroll 0,640` para capturar una sección de la ventana completa situada más abajo en la página, y repite las mismas coordenadas en ambas capturas. Usa el mismo selector CSS con `--mask` antes y después para cubrir elementos variables, como un reloj o un cursor parpadeante, con un bloque magenta visible. Esto excluye esos píxeles de la revisión: no enmascares contenido cuyos cambios importen. Usa `--storage-state` si se requiere autenticación. Si el proyecto ya tiene Google Chrome, `--browser chrome` evita instalar otro navegador. Guarda ambos PNG y pásalos a `add` con `--before-image` y `--image`, o inclúyelos en un manifiesto `--visuals-file` etiquetado.

Para escritorio y móvil, conserva las rutas y opciones en el mismo manifiesto que luego adjuntarás con `add`. Las rutas son relativas al manifiesto y cada pareja necesita destinos PNG únicos. Captura el lado anterior antes de editar y el posterior al terminar:

```json
{
  "captures": [
    { "label": "Escritorio", "url": "http://localhost:3000/profile/", "before": "artifacts/profile-escritorio-antes.png", "after": "artifacts/profile-escritorio-despues.png", "selector": "[data-qa=profile-card]", "waitFor": "[data-qa=profile-ready]", "viewport": "1280x900", "mask": ".clock" },
    { "label": "Móvil", "url": "http://localhost:3000/profile/", "before": "artifacts/profile-movil-antes.png", "after": "artifacts/profile-movil-despues.png", "selector": "[data-qa=profile-card]", "viewport": "390x844", "mask": ".clock" }
  ]
}
```

```sh
npx --no-install ai-qa-inbox capture --visuals-file ./qa-capturas.json --side before
# Haz el cambio y ejecuta el mismo manifiesto para capturar Después.
npx --no-install ai-qa-inbox capture --visuals-file ./qa-capturas.json --side after
npx --no-install ai-qa-inbox add --summary "Mejorar el diseño adaptable del perfil" --url http://localhost:3000/profile/ --details "Revisa el espacio de las tarjetas en escritorio y móvil." --visuals-file ./qa-capturas.json
```

Cada entrada del manifiesto puede definir `url`, `selector`, `waitFor`, `mask`, `viewport`, `scroll`, `storageState`, `browser` y `timeout`; `--url` aporta una ruta alternativa. Mantén fuera del control de versiones los archivos de estado de sesión. `capture` reutiliza un proceso de navegador para todo el conjunto y escribe solo el lado elegido. Las salidas deben ser PNG y todas las rutas de imágenes antes/después deben ser únicas.

## `serve`

```sh
npx ai-qa-inbox serve [--port <puerto>]
```

Sirve el panel en `127.0.0.1` y permanece en primer plano. Mantén este terminal abierto durante la revisión; usa otro para `add`, `capture` y los demás comandos. El puerto predeterminado es `4317`; si está ocupado, el comando prueba puertos superiores hasta encontrar uno libre e imprime la URL. Un puerto explícito se mantiene exacto y muestra un error si está ocupado. Usa `--port 0` para que el sistema operativo elija uno disponible. Elige otro puerto explícito para ejecutar a la vez las bandejas de varios proyectos; el título y la cabecera de cada panel identifican la carpeta del proyecto para distinguir las colas. Pulsa **Ctrl+C** para cerrar el servidor y liberar la base de datos de la cola correctamente.

De forma predeterminada, las entregas aparecen primero las más nuevas y se muestran todos los estados de revisión. Con el panel conectado, las entregas nuevas aparecen en cuanto cambia la cola local; la actualización automática cada 30 segundos es una alternativa de respaldo y también controla las comprobaciones de vistas previas locales. Las bandejas largas muestran 50 cambios cada vez; **Mostrar más cambios** añade el siguiente grupo. La búsqueda y la exportación Markdown incluyen todos los cambios coincidentes.

Cuando las filas visibles incluyen URL locales de vistas previas, **Comprobar vistas previas** revisa esas entregas juntas. Los resultados se guardan con cada entrega local y se restauran al volver a cargar la bandeja: disponible, requiere atención o comprobación manual. Cada insignia incluye la hora de comprobación y pasa a **Volver a comprobar** al cabo de un minuto para no mostrar resultados antiguos como actuales. Con la actualización automática activada y la Bandeja visible, las vistas previas locales caducadas se vuelven a comprobar; desactívala para mantener la comprobación manual. El servidor comprueba una sola vez cada URL local única y omite los enlaces externos.

Selecciona una insignia de estado para volver a comprobar solo esa vista previa local. La comprobación es de solo lectura y usa la URL guardada. Si una vista previa local requiere atención, despliega los **Detalles** de la entrega para ver cómo recuperarla; **Actualizar URL de vista previa** abre su formulario de edición si cambió el puerto o la ruta.

Configura el orden, la vista de estado, el intervalo de actualización automática y la eliminación de filas en la página dedicada de **Ajustes**. La actualización automática ofrece intervalos de 5 segundos a 5 minutos o puede desactivarse. Las entregas en vivo siguen apareciendo mientras la bandeja está abierta y conectada; este ajuste controla las consultas periódicas, las comprobaciones locales de vistas previas y los avisos en segundo plano. Los avisos de escritorio son opcionales: actívalos en Ajustes para solicitar permiso de notificaciones a este navegador. Cuando están activados, la actualización en segundo plano sigue el intervalo elegido y una entrega nueva genera un aviso genérico sin incluir su resumen ni URL de vista previa.

Exporta los ajustes para llevar tus preferencias a otro navegador o dirección local de Inbox; la importación solo acepta un archivo de ajustes validado y no incluye texto de búsqueda ni datos de la cola. El permiso de avisos es propio del navegador y no se transfiere en una copia de seguridad. Las preferencias se sincronizan entre las pestañas abiertas de Inbox en el mismo navegador cuando usan la misma dirección local.

La búsqueda encuentra resúmenes, notas de prueba, nombres de ramas Git, rutas de archivos modificados, etiquetas de vistas de capturas, commits y URL de vistas previas o commits, sin exigir tildes. Cada palabra puede coincidir con un campo distinto y la búsqueda se aplica dentro de la vista de estado guardada. Pulsa `/`, `Ctrl+K` o `⌘K` para enfocar la búsqueda, y `Escape` para borrarla. Cuando una fila revisada sale de la vista de estado actual, el foco pasa a la siguiente fila visible o vuelve a Buscar. El panel muestra la hora de la última actualización correcta y conserva las entregas visibles si falla una actualización posterior. Estas preferencias se guardan en el navegador actual.

## Acciones del panel

| Acción de revisión | Qué hace |
| --- | --- |
| **Editar entrega** | Corrige su resumen, URL de vista previa, notas de prueba o datos del commit. La edición conserva el estado de revisión y las capturas. El resumen admite hasta 500 caracteres y las notas 1.000; los enlaces deben usar HTTP o HTTPS y una referencia de commit solo puede pertenecer a una fila. |
| **Solicitar cambios** | Guarda una nota separada con la entrega, la devuelve a la cola pendiente y la hace disponible mediante `ai-qa-inbox feedback`. El agente de programación no puede marcarla como revisada ni borrarla. |
| **Comparar capturas** | Una entrega con pareja muestra **Comparar** aunque los detalles estén plegados. Si hay varias vistas, cada pareja etiquetada aparece en línea y puedes cambiar de vista en el visor. El visor grande permite alternar **Antes / Después** y **Revelar**, que descubre las capturas con un divisor arrastrable. Las flechas izquierda/derecha cambian la imagen o mueven el divisor; Revelar también permite ampliar hasta un 400 %, desplazar la imagen y ver avisos de tamaño. Al pulsar una captura en línea, el visor se abre en esa imagen y vista. |
| **Exportar la vista actual** | **Exportar vista** descarga los cambios visibles como informe de QA Markdown con estado de revisión, enlaces a vistas previas y commits, notas de prueba, orden activo, vista de estado y búsqueda. Los tokens y credenciales reconocibles en parámetros de consulta o fragmentos de URL se sustituyen por `[redacted]`; se conservan parámetros normales como `tab` y `view`. Si la vista filtrada incluye capturas, **Exportar paquete** descarga un ZIP con `review.md` y las pruebas correspondientes en `evidence/`; los enlaces Markdown funcionan dentro de la carpeta extraída. Los paquetes de más de 100 MB se detienen con un aviso para que limites la vista o exportes solo Markdown. La redacción de URL no modifica los píxeles de las capturas: revísalas antes de compartirlas. |
| **Encontrar filas ocultas** | Configura el orden predeterminado y la vista de estado en **Ajustes**, y luego busca para acotar el informe. Si la búsqueda actual oculta todas las entregas, bórrala desde el estado vacío; si la vista de estado no muestra nada, usa el enlace disponible para abrir **Ajustes**. |
| **Elegir cómo borrar** | **Ajustes** permite pedir confirmación (predeterminado), borrar al instante o eliminar una fila automáticamente al marcarla como revisada. **Restablecer valores predeterminados** restaura las preferencias del navegador y borra la búsqueda guardada. Las filas eliminadas automáticamente conservan la marca de revisión si se restauran. |
| **Deshacer o limpiar** | **Deshacer eliminación** restaura durante 30 segundos la última fila eliminada, incluso si se quitó al marcarla como revisada, junto con sus capturas y marca de revisión; la opción para deshacer sobrevive a una recarga. **Limpiar revisadas** siempre pide confirmación antes de borrar definitivamente las filas marcadas; esta acción en lote no se puede deshacer. |

## `progress`

```sh
npx --no-install ai-qa-inbox progress --agent Codex --message "Ejecutando las comprobaciones en móvil"
npx --no-install ai-qa-inbox progress --agent Codex --clear
npx --no-install ai-qa-inbox progress --agent Codex --message "Comprobaciones terminadas" --json
```

Muestra sobre la lista de entregas un estado de una línea por agente, que se puede reemplazar. Se guarda en la cola SQLite local del proyecto y aparece en la bandeja mediante su conexión en vivo; no crea entregas de revisión ni cambia el contador de pendientes. `--agent` usa `Agent` de forma predeterminada y admite de 1 a 40 caracteres imprimibles. El mensaje admite de 1 a 280 caracteres imprimibles en una línea. Usa `--clear` al entregar el trabajo o detenerlo. El estado caduca tras 30 minutos sin actualizarse. `--json` devuelve un objeto de resultado estable para automatización.

## `feedback`

```sh
npx ai-qa-inbox feedback
npx ai-qa-inbox feedback --commit <sha>
npx ai-qa-inbox feedback --json
npx ai-qa-inbox feedback --commit <sha> --json
```

Lee las notas del revisor adjuntas a entregas pendientes del proyecto actual. Usa `--commit <sha>` para mostrar las notas de una referencia exacta de commit cuando el proyecto tiene varias entregas activas. Usa la salida de texto en una sesión del agente; `--json` devuelve un arreglo con el ID, resumen, commit opcional, comentarios, notas de prueba (`details`) y el estado y comandos informados para las comprobaciones (`checks_status`, `checks`) de cada entrega. Se omiten las URL de vistas previas para no pasar credenciales ni tokens de parámetros de consulta a los registros del agente. Guardar una nota vuelve a abrir como pendiente una entrega revisada. El comando es de solo lectura; el revisor borra la nota o marca la entrega como revisada desde la bandeja.

## `clear`

```sh
npx ai-qa-inbox clear --dry-run
npx ai-qa-inbox clear
```

El comando elimina las filas cuya casilla está marcada; las pendientes se conservan. Usa `--dry-run` para contarlas primero.

## Ubicación de los datos

La base de datos SQLite está en `.ai-qa-inbox/queue.sqlite`, dentro de la carpeta raíz del proyecto actual. Añade `.ai-qa-inbox/` a `.gitignore` para excluir la cola del control de versiones. Al borrar la carpeta, se borra la cola local.
