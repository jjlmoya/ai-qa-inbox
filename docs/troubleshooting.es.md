# Solución de problemas

Empieza ejecutando `npx ai-qa-inbox doctor` desde la raíz del proyecto. Comprueba el entorno de ejecución, la regla de Git ignore, el Agent Skill, la instalación opcional de Playwright para capturas y la base de datos de la cola, sin modificar archivos.

## El comando dice que Node es demasiado antiguo o que `node:sqlite` no está disponible

Usa Node.js 22.13 o posterior y ejecuta `node --version` en el mismo terminal desde el que lanzas el CLI.

## El panel no se abre

Ejecuta `npx ai-qa-inbox serve` desde la raíz del proyecto y abre la URL que imprime. El puerto predeterminado es `4317`; si está ocupado, el servidor prueba puertos superiores. Si indicas un puerto concreto con `--port` y está ocupado, elige otro o usa `--port 0` para que el sistema asigne uno. Si la carga de la Bandeja supera los 15 segundos, se mantiene visible la última lista cargada: comprueba que el servidor responda y pulsa **Actualizar**.

## El panel sigue mostrando una versión antigua

Comprueba la insignia de versión en la parte superior derecha o ejecuta `npx ai-qa-inbox doctor --url http://127.0.0.1:4317/` para verificar qué versión está sirviendo el proceso. El comando falla si el servidor no responde, es antiguo o no puede informar de su versión. Un proceso `serve` que ya estaba en marcha conserva los archivos del panel que cargó al iniciar, aunque actualices el paquete. Detén ese proceso en su terminal, vuelve a ejecutar `npx ai-qa-inbox serve` y recarga la página. La respuesta también incluye la versión activa en la cabecera `X-AI-QA-Inbox-Version`.

## La imagen Before ya muestra el estado cambiado

Elige **Before** en el visor para inspeccionar por sí sola la captura base guardada. El visor muestra cada captura tal como se subió; no añade píxeles de **After** a **Before**. Si **Before** ya muestra el estado cambiado, sustituye la captura base por otra tomada antes del cambio. Usa la misma ruta, tamaño de ventana, posición de desplazamiento y estado de la interfaz en ambas capturas. Si no puedes reproducir el estado original de forma fiable, adjunta la captura posterior sin pareja before/after.

Si el CLI avisa de que las dimensiones de las capturas son distintas, comprueba que ambas muestren el mismo componente con el mismo tamaño de ventana. El aviso es informativo: la pareja se añade igualmente para permitir diferencias de tamaño intencionadas.

## Falla la captura de pantalla

Ejecuta `npx ai-qa-inbox doctor` para comprobar que Playwright y su navegador Chromium estén instalados. Si falta alguno, sigue los pasos de instalación de la [referencia del comando capture](commands.es.md#capture). Después comprueba que el servidor de preview esté activo y que la ruta de `--url` se abra en un navegador. Los errores de captura muestran el origen y la ruta, pero omiten los parámetros de consulta y fragmentos. Si la navegación agota el tiempo, revisa la ruta o aumenta `--timeout`. El selector de `--wait-for` debe coincidir con un elemento que llegue a estar visible; comprueba el selector CSS y que la página alcance ese estado.

## Mi agente de código no añade los cambios a la Bandeja

Ejecuta `npx ai-qa-inbox init` desde la raíz del proyecto y después `npx ai-qa-inbox doctor` para comprobar el skill instalado. El destino predeterminado `.agents/skills/ai-qa-inbox/SKILL.md` lo comparten Codex y lo reconocen Gemini CLI, Google Antigravity, GitHub Copilot, Cursor, OpenCode y Devin Desktop. Puedes indicar ese destino compartido con `init --agent codex`, `gemini` o `antigravity`. Para las carpetas nativas, usa `init --agent claude`, `copilot`, `cursor`, `cline`, `opencode`, `roo` o `devin`. Inicia una sesión nueva para que el agente detecte el skill y pídele que use **ai-qa-inbox** después de terminar su siguiente cambio. Si el archivo ya existía antes de instalar o actualizar el paquete, actualízalo con la opción del agente correspondiente y `--update-skill`:

```sh
npm install --save-dev ai-qa-inbox@latest
npx ai-qa-inbox init --agent claude --update-skill
```

Si el proyecto contiene skills para varios agentes, ejecuta `npx ai-qa-inbox init --update-all-skills` para actualizar todas las copias reconocidas de una vez. El comando reemplaza las ediciones locales de esos archivos, así que revísalas primero.

Si el agente sigue sin usar los skills del repositorio, pídele que siga el ejemplo de `add` en la [referencia de comandos](commands.es.md); cada entrada necesita un resumen, una URL de preview accesible y notas breves de las pruebas.

## Mi agente no encuentra los comentarios de revisión

Ejecuta `npx ai-qa-inbox feedback` desde la misma raíz de proyecto que usa `serve`. El comando muestra las notas asociadas a cambios pendientes; los comentarios de cambios ya revisados se ocultan hasta que alguien abra **Editar comentarios** en la Bandeja y vuelva a guardar la nota. Usa `--json` para obtener datos legibles por máquina.

## Falta un cambio

Ejecuta `npx ai-qa-inbox add` desde la misma raíz de proyecto que usa `serve`. Comprueba que `--url` sea una URL absoluta HTTP o HTTPS y que la aplicación local esté en marcha. Pulsa **Actualizar** en el panel.

## No se abre un enlace de preview

Puede que el servidor de preview se haya detenido al terminar el agente. Recupera el enlace sin perder la entrega:

1. En la Bandeja, selecciona la insignia de preview de esa entrega para comprobar solo su URL. Si quieres auditar todas las previews locales pendientes, ejecuta `npx ai-qa-inbox doctor --previews`: revisa toda la cola, así que también puede señalar un servidor detenido de una entrega antigua. Abre **Detalles** y ejecuta el comando de inicio indicado, si aparece.
2. Antes de revisar varios cambios, pulsa **Comprobar previews** en la Bandeja. Revisa juntos los enlaces locales visibles y añade una insignia de disponible, requiere atención o comprobación manual, con la hora de la comprobación. Selecciona una insignia para volver a comprobar esa entrega. Si un enlace necesita atención, abre **Detalles** en esa fila para ver los pasos de recuperación y usa **Actualizar URL de preview** si cambió la ruta o el puerto. Al cabo de un minuto, el resultado pasa a **Volver a comprobar**. Con la actualización automática activada y la Bandeja visible, ese enlace local se vuelve a comprobar automáticamente; si está desactivada, selecciona la insignia para hacerlo a mano. Los hosts externos se omiten: ábrelos tú para confirmar el acceso y la autenticación.
3. Si el servidor de preview cambió de puerto, usa la URL exacta que imprime y ejecuta `npx ai-qa-inbox update --commit <sha> --url <new-url>`. Esto corrige la entrada existente y conserva sus capturas y estado de revisión. Si no hay referencia de commit, elige **Editar** en la fila de la Bandeja.
4. Si usas `add` para crear la entrega, avisa cuando una URL local no responde o devuelve un error HTTP, pero conserva la entrada. Repetir `add` con el mismo commit no la reemplaza: ejecuta `update --commit <sha>` después de corregir el enlace. Si tienes una entrega distinta, sin commit y en el mismo `HEAD`, omite `--commit` y conserva `--git-context` si resulta útil.

Pide al agente que mantenga activo el servidor de preview mientras los cambios esperan la revisión. Si quizá tengas que reiniciarlo, pídele que pase el comando exacto con `--preview-start-command "npm run dev -- --host 127.0.0.1"`. Se guarda aparte de las notas del revisor y aparece en el panel de recuperación si falla la preview; revísalo antes de ejecutarlo. La bandeja nunca ejecuta comandos. Al abrir la cola, las entregas antiguas que guardaban `Preview start command: …` en las notas lo trasladan al campo independiente.

## Ha desaparecido una marca de revisión

Las marcas se guardan en `.ai-qa-inbox/queue.sqlite`. Comprueba que estás usando el mismo directorio de proyecto y que la carpeta no se haya eliminado ni reemplazado.

## No se añadió un commit por segunda vez

Cuando `--commit` coincide con una entrada existente, el reintento se ignora para evitar filas duplicadas. Ejecuta `update --commit <sha>` para corregir la entrada existente. Si es otra entrega, aún sin commit, en ese mismo `HEAD`, omite `--commit` para crear una fila independiente; `--git-context` puede seguir guardando la rama actual y el estado del worktree.
