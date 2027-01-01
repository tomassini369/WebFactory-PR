# Equipo de la plataforma

El dueño de la plataforma (rol `admin` / `webfactory_owner`, o el email configurado) puede dar acceso limitado a otras personas desde `/webfactory-admin` → **Equipo**.

| Permiso | Puede | No puede |
| --- | --- | --- |
| Soporte | Ver la lista de negocios, su código QR, enviar invitaciones de prueba, restablecer el Authenticator de un cliente | Ver ingresos, borrar, dar acceso gratuito, bajar respaldos, entrar a los datos de un negocio, restablecer a alguien del equipo |
| Moderación | Decidir reseñas, pausar anuncios, atender reclamos | Cambiar la tarifa, conciliar o cancelar pagos, decidir la elegibilidad de menores, retener chats |
| Finanzas | Ver ingresos y la lista de suscripciones | Cambiar cualquier cosa |

Respaldos, plantillas, conexiones y el propio equipo son solo del dueño.

## Cómo funciona

- `requirePlatformStaff(area)` (`netlify/lib/client-auth.mjs`) protege cada función. Lee el permiso en cada petición, así que quitar a una persona surte efecto en la siguiente.
- Alguien del equipo **no** es `isPlatformAdmin`: ninguna ruta de negocios le da paso.
- El permiso se guarda por id de cuenta, no por email (`webfactory-platform-staff`, separado por entorno).
- La verificación en dos pasos es obligatoria. Al añadir a alguien, su próxima entrada le pide configurarla.
- El resumen de cada persona trae solo lo de sus permisos; la pantalla no oculta datos ya recibidos.
- El historial guarda quién hizo qué y muestra hasta 50 entradas del mes actual y el anterior. Si no se puede escribir, la acción no se deshace.

Una función nueva abierta al equipo debe añadirse a la lista de `platform-staff.test.mjs`; si no, la prueba falla.

Pruebas: `netlify/lib/platform-staff.test.mjs` y `scripts/browser-platform-team-smoke.mjs`.
