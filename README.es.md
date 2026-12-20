# AI QA Inbox

### El agente termina. Tu bandeja recuerda qué toca revisar.

```text
  EL AGENTE DICE «LISTO»  ─────▶  ENTREGA REVISABLE  ─────▶  TÚ LE ECHAS UN OJO
  vista previa · pruebas          capturas · comentarios       aprobar · iterar
```

**AI QA Inbox guarda el contexto entre «el agente terminó» y «ya lo he revisado».**

Cada cambio terminado tiene un sitio propio con su vista previa, pasos para probarlo, capturas y comentarios. El agente puede seguir avanzando; tú revisas cuando tengas un momento. Todo vive en tu proyecto y en tu navegador. Sin cuenta. Sin servicio alojado.

[⚡ Empezar](#empezar)　·　[↻ Ver el ciclo](#el-ciclo-de-revisión)　·　[◈ Comparar cambios visuales](README.md#review-visual-changes-at-a-glance)　·　[🤖 Configurar el agente](#empezar)　·　[English](README.md)

[![versión npm](https://img.shields.io/npm/v/ai-qa-inbox)](https://www.npmjs.com/package/ai-qa-inbox)
[![descargas npm](https://img.shields.io/npm/dm/ai-qa-inbox)](https://www.npmjs.com/package/ai-qa-inbox)
[![estrellas en GitHub](https://img.shields.io/github/stars/jjlmoya/ai-qa-inbox?style=social)](https://github.com/jjlmoya/ai-qa-inbox/stargazers)

![AI QA Inbox con un cambio pendiente, capturas antes y después y la acción para pedir cambios](docs/images/dashboard.png)

| **01 · RECIBIR** | **02 · VER** | **03 · PROBAR** | **04 · ITERAR** |
|:---:|:---:|:---:|:---:|
| El agente deja la entrega | Abres su vista previa | Sigues los pasos | Apruebas o pides cambios |

## Qué aporta

<p><em>Una bandeja para ese momento en que el trabajo está «hecho», pero aún falta mirarlo.</em></p>

- **Una bandeja para el trabajo terminado:** cada entrega conserva el resumen, el enlace a la vista previa y los pasos para probarla.
- **Comparativas visuales útiles:** el agente puede adjuntar capturas antes y después de la zona modificada. Revisa cada lado por separado, arrastra el comparador o consulta los píxeles cambiados.
- **Un ciclo de revisión claro:** marca un cambio como revisado o deja comentarios para que el agente los atienda en la siguiente iteración autorizada.
- **A tu ritmo:** busca, exporta y ajusta el orden, la actualización automática y el comportamiento al borrar desde Settings. También puedes activar avisos de escritorio para nuevas entregas; no muestran el resumen ni el enlace de vista previa y el navegador solo pedirá permiso si los activas. Los avisos siguen el intervalo de actualización automática y se pausan si se desactiva.
- **Local y privado:** la cola y las capturas quedan en el proyecto; no hay cuenta, servicio alojado ni sincronización en la nube.

<details>
  <summary><strong>¿Qué incluye una buena entrega?</strong></summary>

  <table>
    <tr><td><strong>Qué cambió</strong></td><td>«Ajustar el diseño de la tarjeta de perfil»</td></tr>
    <tr><td><strong>Dónde verlo</strong></td><td><code>http://localhost:3000/profile/</code></td></tr>
    <tr><td><strong>Cómo probarlo</strong></td><td>«Abre el perfil y revisa el espacio entre tarjetas en escritorio y móvil»</td></tr>
    <tr><td><strong>Qué cambió visualmente</strong></td><td>Capturas antes y después de la misma zona</td></tr>
  </table>
</details>

## Empezar

Necesitas Node.js **22.13 o posterior**. Desde la carpeta del proyecto:

```sh
npm install --save-dev ai-qa-inbox
npx ai-qa-inbox init
npx ai-qa-inbox doctor
npx ai-qa-inbox serve
```

Abre la dirección que imprime `serve` (normalmente <http://127.0.0.1:4317/>). Deja ese terminal abierto mientras revisas. `init` instala las instrucciones del agente y añade la cola local a `.gitignore`.

En Claude Code, instala las instrucciones en su carpeta nativa:

```sh
npx ai-qa-inbox init --agent claude
```

Para empezar, dile al agente:

```text
Usa la skill ai-qa-inbox de este proyecto. Al terminar cada cambio, deja una entrega con la URL exacta de la vista previa y pasos claros para probarlo. Si modificas la interfaz, captura la misma zona antes y después cuando sea posible.
```

También puedes probar el ciclo sin un agente. Primero inicia la vista previa de tu aplicación; después, desde otra terminal, crea una entrega:

```sh
npx ai-qa-inbox add --summary "Probar el filtro de perfiles" --url http://localhost:3000/profile/ --details "Filtra por rol y confirma que todos los resultados coinciden."
```

AI QA Inbox guarda el enlace, pero no inicia el servidor de tu aplicación. Mantén esa vista previa abierta hasta terminar la revisión.

## El ciclo de revisión

<p><em>El agente deja el contexto. Tú eliges cuándo retomarlo.</em></p>

1. **El agente entrega el cambio:** resumen, vista previa, pasos para probar y, si ayuda, capturas antes/después.
2. **Tú revisas cuando te venga bien:** abre la vista previa, sigue los pasos y compara la zona modificada.
3. **Decides el siguiente paso:** marca el cambio revisado o deja una nota para que el agente continúe.

![Comparador con modos Before, After, Reveal y Diff](docs/images/comparison.png)

Para capturas repetibles, instala Playwright en tu proyecto y usa `ai-qa-inbox capture`. Es opcional: AI QA Inbox no instala ni incluye un navegador. Consulta la [guía de capturas](README.md#review-visual-changes-at-a-glance) para ejemplos de escritorio, móvil y áreas concretas.

## Privacidad y ayuda

- La interfaz y el servidor local se ejecutan en tu equipo y el servidor escucha en `127.0.0.1`.
- La base de datos, capturas y comentarios se guardan en `.ai-qa-inbox/queue.sqlite` dentro del proyecto.
- No se necesita una cuenta y los datos no se envían a un servicio remoto.
- Revisa la [guía de comandos](docs/commands.md) y la [solución de problemas](docs/troubleshooting.md).

Si te ayuda a revisar más tranquilo el trabajo de tus agentes, [dale una estrella al proyecto](https://github.com/jjlmoya/ai-qa-inbox) y compártelo con alguien que también programe con agentes.
