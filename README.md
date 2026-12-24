# Raúl cumple 90: invitación web

Página estática sin dependencias. Lo configurable está en `config.js` (playlist, backend, WhatsApp).
El backend está en `../raul-90-backend`: Apps Script que guarda cada respuesta en una planilla privada.
Reenviar desde el mismo teléfono actualiza la fila, no la duplica.

Para activar el backend con la cuenta personal: crear el proyecto, correr `preparar()` una vez,
implementarlo como aplicación web (ejecutar como yo, acceso cualquier persona) y pegar la URL `/exec` en `config.js`.

- `index.html`: la invitación. Cada invitado recibe `/#i=<código>`.
- `panel.html`: panel privado. Se abre la primera vez con `panel.html#clave=<clave>`; la clave la crea `preparar()` y nunca va en el repo.
