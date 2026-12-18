# WebFactory PR · Paridad MCP y registro de validación

15 de diciembre de 2026 · Desarrollo parcial · Publicación condicionada a completar la validación

[PR 167](https://github.com/tomassini369/WebFactory-PR/pull/167) · [Portal de preview](https://deploy-preview-167--webfactorypr.netlify.app/chatgpt) · [Producción](https://webfactorypr.com/chatgpt)

## Validación de acceso y cobros · 15 de diciembre de 2026

- Cuenta mantiene los campos provisionales sin nombre, de solo lectura y sin autocompletado. En Chromium aislado se comprobaron siete anchos entre 320 y 1440 px, ES/EN, claro/oscuro y registro/inicio de sesión. La verificación fallaba en 56 de 56 casos antes del cambio y pasó los 56 después. Se aisló la cabecera. El formulario real conserva el autocompletado y el control de visibilidad.
- El escenario de arquitectura admite únicamente la consulta de estado de verificación del correo dentro del simulador de credenciales. La prueba del POS comprueba los seis métodos del dueño con Stripe y que los pagos combinados limpian el importe al cambiar de método. Se verificaron cuatro variantes del selector aislado. No se hicieron cobros.
- Los escenarios de navegador usan el horario local del Marketplace y la preferencia v3 del portal. El detector visual no informó hallazgos en la copia parcial de src. Pasaron 146 pruebas locales en seis archivos. Queda pendiente el resultado de los recorridos completos del CI y la validación en WebKit.

## Punto de partida y alcance comprobado

Base main b33e8414efad02d7b2db8901fe19d0659ec6817e, PR 166. Las mejoras de permisos anteriores ya estaban integradas. Rama feat/mcp-merchant-parity. Netlify está enlazado al proyecto webfactorypr. Se consultaron el portal público, la página del negocio y la conexión principal. No se pudo atribuir un SHA exacto al HTML público. El estado del último build se registra en el PR.

Revisión de ClientAdminPage, WebFactoryAdminPage, funciones, modelos compartidos, MCP, OAuth y dependencias del equipo mediante Graphify. Se revisó una copia parcial del repositorio y los handlers necesarios. Falta recorrer todas las pantallas autenticadas y sus combinaciones de permisos. El inventario al final recoge esquemas observados por SDK en pruebas locales. Cada operación todavía requiere comprobación independiente en un entorno autorizado.

## Matriz de paridad

La columna base indica capacidades encontradas en el código. La columna de cambios describe la implementación del PR. Las validaciones son locales salvo mención expresa. Los pendientes incluyen necesidades solicitadas cuya existencia en el portal aún debe confirmarse.

| Área | Base | Cambios y pruebas | Pendientes para aceptación |
|---|---|---|---|
| Conexión y roles | /mcp HTTP Streamable, SDK oficial, OAuth, sin sesión de transporte, dueño o administrador | Control adicional por plan, separación del catálogo, pruebas de lectura, propuesta y ejecución | Autenticación E2E, empleados con permisos delegados, reconexión, 2FA y revocación con clientes reales de QA |
| Web y Factory AI | Datos, slug, secciones, diseño, horarios y rediseño | Logo, portada y orden de galería, vista previa de configuración, historial y recuperación de tema | SEO completo, paridad visual por template, vista previa renderizada, restauración de contenido y versiones del portal |
| Medios | Preparación, estado y finalización de catálogo | Archivo de ChatGPT, empleado, galería, música, portada y medios publicitarios. Foto, audio y video procesados localmente | Transferencia firmada del cliente real, vistas públicas, archivos grandes, transcodificación general y recolección segura de huérfanos |
| Catálogo | Actualización de catálogo e inventario | Edición de 1 a 100 elementos existentes por ID con precio, activación, duración, SKU, alertas y textos bilingües. Importación y exportación en CSV y datos estructurados, cálculo de precios, rechazo conjunto de cambios inválidos | Validar descarga con sesión QA, variantes, categorías y descuentos persistentes. Validar la simulación de márgenes con el cliente conectado. El portal limita el catálogo a 100, contando inactivos |
| Agenda | Calendario, reprogramación individual, cancelación, checkout y horarios | Disponibilidad diaria y mensual, asistencia de cita confirmada, ausencia individual con comprobación de conflictos, lista de espera y reprogramación de hasta cinco citas | Alta integral, recurrencia, reasignación, cierres de agenda compartida y vacaciones por sucursal, comunicaciones y recuperación de lotes con confirmación tras revisar el estado actual |
| Personal y sucursales | Equipo, invitación y revocación | Edición parcial con servicios, ubicaciones, límites y ausencias. Pruebas de preservación de calendario | Alta y baja completas en QA, validación de productividad con sesión real, inventario entre sedes y delegación por rol. Escrituras de nómina archivadas en origen |
| CRM | Clientes, pedidos, citas, recibos | Búsqueda, conversación directa, etiquetas, frecuencia, inactividad e historial vinculado y saldos conocidos por moneda | Validar en una sesión real la exportación por página de `wf_customer_segment` con `includeCsv: true`. Conservar una cabecera y seguir `nextOffset` hasta `null`, incluso en páginas vacías. Pendientes seguimiento y fidelización |
| POS, KDS y cobros | Checkout, ventas, pagos, recuperación, reembolso, cocina y enlaces | Ajustes de cajero, Display y kiosco, consulta de sesiones, latido y ventas en proceso con control por plan | Caja, terminales, carritos, sesiones, Display, reconexión física, pruebas sandbox y duplicados financieros |
| Finanzas | Libro, ingresos y costos | Paginación con huella del informe, prueba de 1,103 filas y rechazo si cambia. Semana de domingo a sábado, comparación de períodos, desglose de ventas por sucursal, impuestos registrados y descargas CSV, XLSX y resumen PDF | Prueba en navegador autenticado, conciliación de IVU y rentabilidad por artículo. Permanece el límite de cálculo síncrono de origen, sin índice de gran volumen |
| Marketplace | Ofertas de artículos y anuncios en portal | Consulta, publicación con fecha futura y retiro de oferta, carga de medios, métricas semanales, pausa de campañas pagadas y cancelación de borradores sin pago | Ciclo de pago externo, edición y renovación de anuncios y distribución |
| Mensajes | Conversaciones directas y retención por inactividad de siete días | Filtrar por nombre y no leídos, marcar lectura parcial, consultar, abrir, enviar, editar y borrar mensajes propios mediante handlers del portal. Pruebas de duplicados y confirmación | Validación de búsqueda paginada del buzón, preferencias, avisos push, abuso y bloqueos E2E |
| Reputación | Solicitudes de reseña y configuración | Lectura, respuesta, resolución y análisis por puntuación, sede, período y estado. `wf_reviews` con `summaryCsv: true` devuelve en `summaryCsv` un CSV de conteos por estrellas y total, respuestas y resolución antes de paginar. El filtro de fechas usa la última actualización en milisegundos, con inicio incluido y fin excluido. El CSV no contiene datos personales. La respuesta habitual conserva la página de reseñas. | Solicitudes, denuncias y validación del CSV desde un cliente MCP conectado |
| Integraciones | Google, correo comercial, Stripe y ATH | Consulta de estado. Los indicadores guardados por sí solos no verifican entrega ni conectividad | Entrega, remitente, plantillas, diagnósticos externos y reautorización por proveedor |
| Administración | Directorio, reportes, invitaciones, Complimentary y revocación | Estado de invitaciones y suscripciones registradas, revocación verificada de Complimentary, auditoría de cambios y totales paginados de almacenamiento de sitio y autorizaciones por negocio | Soporte, suscripciones y piloto completos, categorías, templates, configuración global y salud de servicios |
| Automatización | Funciones programadas de Netlify | Resumen del período cerrado, existencias bajas, productividad, próximos turnos, saldos pendientes, incidencias e indicadores de conexión. Alta, pausa, cambio, consulta y baja con revisión. La cola cuenta tanto los informes con estado `failed` como las excepciones, guarda el punto de reanudación si corresponde y comunica el total sin datos del negocio. Las tareas activas vuelven a evaluarse en la siguiente pasada | Ejecución real, alertas salientes y recordatorios externos, seguimiento y diagnóstico activo |
| Operaciones compuestas | Acciones con identificador y confirmación | Lote de catálogo atómico, consulta de estado, control de revisiones y reintentos | Coordinación durable entre módulos, compensación y recuperación tras interrupción del servidor |

## Cambios técnicos y límites

- Nuevas entradas de medios y ajustes en wf_prepare_image_upload, wf_image_upload_status y wf_finalize_image_upload. La asignación interna no se anuncia como herramienta libre. El flujo verifica ámbito, destino, tipo, tamaño y contenido. Los archivos preparados permanecen separados de la asignación. Eliminar una referencia conserva el archivo físico ante la posibilidad de usos compartidos.
- [Contrato de archivos de OpenAI](https://developers.openai.com/plugins/reference). Se declara openai/fileParams para file, con file_id y download_url. La descarga restringe dominios HTTPS, redirecciones y tamaño. Un host no reconocido o la falta del parámetro puede impedir la carga. Alternativa con PUT temporal por cliente compatible y comprobación posterior. Un identificador o una ruta local no acreditan transferencia. Límite de 4 MiB. MP3 para categorías compatibles. MP4 H.264 de hasta 60 segundos para promociones. La generación corresponde al cliente.
- wf_records recorre como máximo 150 candidatos por solicitud. Seguir nextOffset aunque la página esté vacía. wf_accounting requiere conservar snapshot y filtros. Paginación de resultados sobre cálculo compartido. Los recorridos con offset pueden cambiar con escrituras simultáneas. wf_business_resources excluye datos de usuario, cuenta tamaños desconocidos aparte y distingue autorizaciones sin vencer de una conexión probada. Los activos de sitio no representan todo el almacenamiento facturado.
- Se reutilizan acciones y handlers del portal con listas explícitas, permisos, revisión, confirmaciones y requestId. Reintentar la misma instrucción con el mismo identificador. Consultar wf_action_status antes de repetir una operación ambigua. Se mantienen los permisos del plan. No se activan pagos ni planes. No se eliminaron flujos antiguos de propuestas. Los trabajos requieren ejecución vigente.
- [Programación de Netlify](https://docs.netlify.com/build/functions/scheduled-functions/). merchant-schedules se configura al minuto 17 de cada hora. Solo el deploy publicado dispara automáticamente la programación. En preview se requiere ejecución manual controlada. El proceso revalida autorización y plan, guarda el último resultado y utiliza escrituras condicionales. Inventario muestra hasta 100 IDs e indica truncamiento. No envía mensajes. Medir cuota de ejecución y Blobs antes de activar. No se añadieron dependencias comerciales.
- No se verificó una implementación completa de proveedores, compras, devoluciones a proveedor, transferencias, cotizaciones, cuentas por cobrar, cupones, tarjetas regalo, paquetes, fidelización ni copias restaurables. Validar primero modelos y contratos existentes. Para compras y transferencias se requieren movimientos conciliables por sucursal. Para saldos y créditos se requiere un libro idempotente con reversos. Para restauración se requiere una vista previa por negocio con validación de referencias. Ninguno se da por entregado.

## Pruebas y evidencia

### Consistencia de reservas · 15 de diciembre de 2026

Al retener un turno, el motor comprueba el negocio y la revisión dentro del bloqueo. Usa el mismo registro actualizado para la fecha local, la disponibilidad y los márgenes antes y después de la cita. Las pruebas guardan la agenda simulada antes de confirmar, incluidos cambios de límite diario, ausencias y calendario externo.

Se reprodujeron cuatro fallos de agenda del CI anterior. Una prueba adicional reprodujo un margen de 0 en lugar de 20 minutos al usar una copia divergente. Después del cambio pasaron 21 pruebas de reservas en tres ejecuciones consecutivas y 146 pruebas en total en seis archivos locales. Incluyen 25 intentos simultáneos sobre un turno y rechazo de una revisión obsoleta. Falta comprobar los flujos autenticados en QA.

### Descarga de catálogo como archivo · 15 de diciembre de 2026

En Productos y servicios, el enlace de descarga exporta el catálogo guardado sin incluir cambios locales. Solo se muestra para dueño o administrador fuera de la práctica. La descarga vuelve a verificar el acceso en el servidor. El detector de diseño sobre la copia parcial de src no emitió hallazgos.

Al pedir `format: "csv"`, `wf_export_catalog` devuelve también `completeExportUrl` y `exportRequiresPortalSignIn: true`. Abrir el enlace en un navegador con sesión del portal. Descarga catalog.csv en UTF-8 con BOM, encabezado único y todas las filas de la revisión y filtros elegidos, sin cantidades de inventario ni notas internas. El límite de archivo es de 4 000 000 bytes. Para archivos mayores se puede filtrar o usar las páginas de texto.

El enlace no contiene credenciales ni otorga acceso. El servidor verifica la identidad y los permisos vigentes sobre el negocio en cada descarga. Si cambia la revisión, solicitar otra exportación. Pruebas locales con almacenamiento aislado comparan los bytes del archivo con las páginas MCP y verifican filtros, resultados vacíos, cambio de rol, acceso cruzado y revisión obsoleta. Falta validar la descarga en navegador con sesión QA.

### Importación CSV de catálogo · 15 de diciembre de 2026

En `wf_import_catalog` se envía la revisión actual y exactamente uno de los campos `items` o `csv`. El segundo acepta texto de hasta 120 000 unidades UTF-16 con las 14 columnas de la exportación en el mismo orden. Admite BOM inicial, LF o CRLF, comillas dobles escapadas y descripciones multilínea. Usar punto decimal y true/false. Las celdas vacías omiten campos y se conservan los apóstrofos de protección como texto literal.

Solo se agregan filas nuevas. Revisar ID y SKU antes de importar. Se conserva la confirmación del propietario, el límite total de 100 y el estado inactivo por defecto. El inventario no se importa. Pruebas aisladas del handler y del esquema cubren confirmación, reintento, revisión obsoleta, duplicados y lotes inválidos. Queda pendiente la prueba autenticada del preview.

### Exportación CSV del catálogo · 15 de diciembre de 2026

`wf_export_catalog` conserva JSON por defecto. Con `format: "csv"`, concatenar el campo `csv` de cada página sin separadores adicionales, manteniendo filtros y revisión y siguiendo `nextOffset` hasta null. Solo la primera página incluye encabezado. El inventario queda separado. Las celdas con prefijos de fórmula llevan un apóstrofo de protección. No se modifica el catálogo.

113 pruebas aprobadas en los tres archivos disponibles en la copia parcial con npm test. La prueba del handler MCP con almacenamiento aislado cubrió paginación, comillas, saltos de línea, fórmulas, filtro de inventario bajo, revisión obsoleta y acceso cruzado. Quedan pendientes la descarga en cliente real y la validación de la cuenta QA en el preview.

### Validaciones anteriores

112 pruebas aprobadas en los tres archivos de pruebas disponibles localmente mediante npm test. Se usaron SDK y handlers reales con almacenamiento, identidad y transporte aislados según la prueba. No representan la suite completa del repositorio ni operaciones reales de clientes. Cobertura de ámbito, caducidad, permisos, archivos inválidos, concurrencia, duplicados, inventario de herramientas, auditoría, activos, mensajes, reseñas, ofertas, asistencia, agenda de informes, paginación y autenticación.

Se procesó el retrato original de Alex Rivera de 1,803,935 bytes. El handler local sirvió WebP de 720 × 720 y 36,270 bytes. Se probó también audio MP3 y video H.264 locales. No se incluyen datos binarios en Git. El comercio real sigue sin foto asignada en esta intervención.

En Distrito Fade se observó Alex Rivera y alex.rivera@example.com en la página en ES y EN, con cinco servicios. El contacto configurado figura como Alex Rivera. No se verificó una etiqueta separada de contacto en cada vista. Cuenta interna distinta y conexiones de calendario y correo indicadas como activas. No se cambiaron servicios, tarifas, horarios, reservaciones, integraciones ni credenciales. Falta verificar metadatos, respuestas, cachés y comunicaciones de extremo a extremo.

El remitente de business-email puede ser la cuenta conectada. Calendar puede identificar al organizador al invitar asistentes. Para la demostración usar buzón comercial y calendario dedicados o sincronización interna sin invitados y un remitente verificado. Conservar las conexiones originales hasta autorizar una configuración separada. No enviar correos ni invitaciones durante estas comprobaciones.

## Validación pendiente antes de publicar

1. Usar un entorno aislado con cuentas de QA y OAuth autorizado para el origen del preview. La conexión oficial actual apunta a producción. No trasladar tokens entre orígenes ni registrar una segunda conexión sin autorización.
2. En ChatGPT pedir «Comprueba mi conexión y muestra las herramientas de mi rol». Verificar wf_connection, el negocio y los permisos. Refrescar el catálogo tras desplegar. Reconectar solo si el permiso o la sesión lo requieren.
3. Pedir «Lee mi negocio y localiza a Alex Rivera». Adjuntar el retrato y solicitar la carga como employee. Verificar wf_import_chat_image o PUT preparado, wf_image_upload_status, wf_finalize_image_upload con employeeId y revisión vigente. Releer el negocio, descargar la imagen, cotejar su contenido y abrir la tarjeta pública en ambas lenguas.
4. Repetir en QA con propietario, empleado, administrador, dos negocios y cada plan, incluido Complimentary. Probar conexión anterior, pérdida de red, reintento y confirmación denegada. Comparar portal, MCP y vista pública. No usar datos de clientes ni cobros reales.
5. Probar Safari en iPhone, escritorio, ambos temas, texto y voz. Ejecutar manualmente la función programada en un entorno aislado y comprobar resultados y revocación. Bloquear publicación hasta completar estas verificaciones y obtener autorización expresa.

## Segunda fase · POS, kiosco y Customer Display

- wf_pos_status lee las opciones de cajero, el perfil, las sesiones de kiosco vigentes y su estado de venta. Para consultar una pantalla propia ya vinculada necesita su identificador sin enlace ni credencial. Muestra el estado que calcula el portal. El latido del cajero no demuestra que el monitor haya renderizado el cobro.
- wf_pos_pending usa la cola de recuperación de hasta 50 ventas del portal. No incluye carritos locales del navegador. Nunca repetir un cobro a partir de esta consulta. La prueba detuvo una recuperación sin evidencia suficiente, la recuperación positiva se probó en almacenamiento aislado y queda pendiente en sandbox.
- wf_configure_pos y wf_configure_kiosk requieren confirmación del propietario y releen la configuración guardada. Se conservan los handlers de ambos portales. En el kiosco se verifica la versión de los ajustes dentro de la escritura condicional. Los clientes del portal que omiten el nuevo campo conservan su comportamiento anterior.
- Cinco pruebas adicionales de ajustes, concurrencia, aislamiento de pantallas, cola de ventas y planes. Validar todavía sincronización real entre dispositivos, confirmación de pago en sandbox, recuperación tras desconexión y sesiones de caja. No se conectaron dispositivos físicos.
- En QA pedir «Lee la configuración de mi cajero y kiosco y revisa si hay ventas en proceso». Probar un cambio reversible de teclado táctil, confirmar, releer y restaurar. Nunca facilitar claves de emparejamiento en el chat.

## Cocina y transferencia de retrato

- wf_records admite kitchen. Usa la zona horaria comercial para el día, filtros de sucursal, búsqueda por turno y opción includeCompleted. Los resultados se ordenan por hora de pago dentro de cada página. Recorrer hasta nextOffset nulo y combinar por paidAt o createdAt. Se excluyen datos del cliente, órdenes sin pagar, anuladas y reembolsadas. wf_kitchen_status comprueba el estado guardado después de la escritura. La prueba recorre preparación y entrega, incluida la copia de transacción.
- El flujo alternativo con PUT se probó con el retrato original en el SDK y los handlers locales, identidad y almacenamiento aislados. El segundo PUT fue rechazado. La prueba de regresión incluida utiliza una imagen generada localmente sin datos del negocio. Queda pendiente observar la transferencia directa del cliente ChatGPT. Se conservan las conexiones actuales por decisión del propietario.
- Se excluyen entradas de lista de espera con vencimiento inválido.

## Conciliación y pagos pendientes

- wf_recover_pos relee orden, transacción y recibo. Una prueba con inventario inicial de ocho unidades y venta aislada de dos dejó seis unidades, un movimiento y un recibo al repetir la instrucción. Sin evidencia de inventario se exige revisión.
- wf_storefront_pending muestra referencias de pagos pendientes o vencidos de la tienda en línea. No muestra sesiones de proveedor ni datos de cliente. Los importes están en unidades monetarias menores. Seguir nextOffset hasta null, incluso si una página no incluye resultados. El registro local no confirma el estado del proveedor.
- wf_cancel_storefront_checkout exige confirmación explícita después de identificar la orden y su importe. Verifica la versión durante el bloqueo del comercio, usa cancelPendingCheckout y comprueba ambas copias. Los casos con pago ya realizado o cambio de sesión se detuvieron antes de contactar a Stripe. Se probó la verificación de copias completas e incompletas de forma aislada. Queda pendiente el ciclo de cancelación con Stripe de prueba. No ejecutar cancelaciones reales para QA.

## Tercera fase · Agenda y automatizaciones

- `wf_booking_availability` acepta `series` con `time` en HH:mm local, `count` de 2 a 5 e `intervalWeeks` de 1 o 2. La primera fecha cuenta. Consultar `matches` por fecha y verificar el profesional, que puede cambiar al usar `any`. Una hora repetida puede producir dos inicios UTC. Solo consulta disponibilidad, sin retener ni confirmar citas. Queda pendiente el alta recurrente.

- `wf_schedules` con `diagnostics: true` devuelve conteos y cobertura del último período cerrado en la zona del negocio. Excluye bajas y contenido de informes. `current` cubre el período, `pending` carece de informe, `behind` conserva uno anterior y `unknown` indica que no se pudo comparar. `failed` tiene prioridad sobre `paused` y conserva el indicador de pausa. Un período pendiente puede estar esperando la siguiente ejecución horaria. La consulta no ejecuta tareas ni prueba la entrega externa.

- wf_preview_reschedule verifica de una a cinco citas distintas en el motor de disponibilidad. Presenta horas actuales y nuevas en ISO, zona horaria e identificador de versión. No reserva espacios. No intentar permutas que dependan de liberar otros turnos.
- wf_reschedule_batch solicita confirmación explícita. El sistema vuelve a validar el conjunto, revalida permisos, revisa cada ficha, usa la función de cambio del portal y comprueba la hora guardada. Las notificaciones normales pueden salir por cada cambio. Se detiene si surge una duda o falta tiempo. Nunca invierte automáticamente una cita que ya pudo generar avisos.
- wf_reschedule_status recibe el identificador de confirmación en actionId. Distingue cambios guardados, casos por revisar y citas no iniciadas. En lotes en proceso, completados o en revisión, current compara la hora solicitada con la ficha actual de cada cita, aunque falte el recibo. Distingue coincidencia, hora diferente, cita sin confirmar y ficha no disponible. Una coincidencia no identifica al autor. Nunca reintentar automáticamente. Los indicadores de entrega pendientes no son pruebas de recepción. La ejecución secuencial no es una transacción atómica.
- wf_operations_report y wf_save_schedule comparten cuatro consultas. Productivity agrupa citas por empleado y localidad para un período cerrado. Upcoming cubre las próximas 24 horas desde la ejecución. Unpaid y exceptions resumen estados internos en el momento de lectura. No envían avisos externos. Los informes guardados conservan el total y hasta 100 detalles. La consulta directa permite recorrer las páginas restantes. Rigen el máximo de 10,000 registros de entrada y el plazo del lector contable compartido.
- Pruebas aisladas con almacenamiento en memoria. Se comprobó el cambio de dos citas con una confirmación, reintento sin duplicación, solapamiento por margen, rechazo de enlaces cruzados, cancelación concurrente, cuatro informes programados, cambio de plan y protección de datos. No hubo llamadas a Google Calendar ni envíos externos. Falta ejecución programada real.
- En una cuenta aislada pedir «Revisa la agenda de las próximas 24 horas», luego «Comprueba estos dos cambios de hora sin ejecutarlos». Comparar el resultado con el portal y revisar las comunicaciones previstas antes de confirmar. La conexión principal sigue en producción.

## Cuarta fase · Clientes e informes contables

- En wf_messages, conservar query y unreadOnly y pasar nextOffset como inboxOffset hasta obtener null, incluso si una página está vacía. La búsqueda se limita a conversaciones visibles del negocio. Cada página se ordena por actividad. Si hay cambios simultáneos, actualizar desde el inicio y deduplicar por id. Para una sola conversación se usa before, sin inboxOffset.
- wf_operations_report admite employeeId y locationId juntos o por separado para productivity y upcoming. En productivity, totals resume todos los grupos filtrados antes de paginar. Mantener los mismos filtros, snapshot y asOf al continuar. No se aplican esos filtros a saldos ni incidencias.
- wf_businesses permite al administrador filtrar por planFilter. Opciones disponibles: complimentary, trial_ending_7d, trial_expired, cancelling, payment_retry y without_entitlement. Aplican al plan almacenado. El acceso gratuito no demuestra participación en el piloto. El filtro de próximas pruebas requiere una fecha de vencimiento conocida. Conservar los filtros al seguir nextOffset aunque una página esté vacía.
- wf_customer_segment filtra frecuencia combinada, días sin actividad y etiquetas. wf_customer_history solo incluye movimientos vinculados por identificador de cliente o marca de aplicación al cliente. No atribuye compras por nombre ni muestra notas privadas. El plan controla la exposición de pagos y órdenes. Probar con «Busca clientes con cuatro o más visitas y al menos 60 días sin actividad».
- wf_compare_periods reutiliza un solo conjunto de datos para calcular ambos intervalos y su diferencia. wf_branch_sales separa empleado, ubicación y moneda. El impuesto es el registrado y los reembolsos se distribuyen proporcionalmente para estimar ingresos, según las reglas del portal. No atribuye gastos generales a sucursales.
- wf_accounting incluye enlaces para descargar el detalle en CSV o Excel y un resumen de una página en PDF. Las descargas requieren sesión válida en el portal y permisos del negocio. El identificador del informe detecta cambios y no otorga acceso. Se rechazan archivos de más de 4,000,000 bytes y se debe reducir el período. La descarga directa dentro de ChatGPT sin sesión del portal no se ha habilitado.
- Se usaron pdf-lib y las funciones de compresión de Node 22 sin nuevas dependencias. Validación local con 1,103 ventas de prueba. openpyxl verificó filas, totales y texto literal en lugar de fórmulas. PyMuPDF verificó importe y recuento en el resumen y permitió inspección visual. El primer archivo de Excel tenía un error en el tipo de contenido. Se corrigió y se agregó cobertura de regresión. Falta validar la descarga en sesión real y abrirla en Excel y Safari.
- Probar con «Compara los últimos dos meses cerrados. Separa las ventas por sucursal y dame los tres enlaces del último mes». No reenviar enlaces privados.

## Quinta fase · Privacidad del negocio

wf_public_identity_check examina la proyección pública y las etiquetas SEO generadas en el servidor. Con un identificador de cita del negocio evalúa las plantillas de confirmación, cambio, cancelación y recordatorio en ES y EN, además del adjunto de calendario cuando corresponda. Devuelve indicadores sin incluir nombres privados, destinatarios, PIN ni enlaces de gestión. No envía mensajes. Si faltan nombres de referencia se indica que no se pudo comprobar la coincidencia. Los resultados no cubren fotografías, cachés, cambios del proveedor ni remitentes mostrados al destinatario.

Para verificar en QA pedir «Comprueba si mi identidad de propietario aparece en la ficha pública o en los correos de esta cita sin enviarlos». Los indicadores de riesgo no cambian las conexiones. El registro de operaciones omite campos internos de seguimiento, credenciales de emparejamiento y referencias de proveedor. Prueba negativa de almacenamiento y de consulta entre negocios incluida.

## Publicidad sin aprobación manual

Las campañas nuevas de comerciantes y anunciantes externos nacen como borrador sin campo de aprobación. Al confirmarse el pago del proveedor pueden aparecer durante la vigencia contratada. El feed y los archivos comparten la misma comprobación. Mis campañas verifica estado y fechas. No se añadió un flujo MCP de aprobación. La confirmación del dueño para crear su propio anuncio es independiente de la administración de la plataforma.

La compatibilidad de lectura en marketplace-ads conserva campañas antiguas pagadas y mantiene archivadas las restringidas. No se modificaron registros históricos, condiciones, importes, permisos ni la restricción de Stripe de prueba. Se preservan la revisión de reseñas denunciadas y la pausa de campañas pagadas. Las pruebas de eventos y reutilización de sesión son locales, sin conexión con el proveedor.

## Avisos y mensajes

wf_notifications comparte con el portal la función bilingüe de avisos de pedidos y citas. El resultado excluye los datos del cliente. Se pagina dentro del conjunto del Dashboard y sourceMayBeTruncated alerta al alcanzar los límites de 250 órdenes, 250 reservaciones o 50 operaciones POS pendientes. La prueba con 251 órdenes comprueba que el límite se declara.

wf_messages permite buscar por nombre y filtrar conversaciones sin leer dentro de la bandeja actual. Respeta el indicador truncated. wf_mark_messages_read necesita permiso de ejecución, identificador de solicitud, generación de la conversación y una marca de tiempo recibida. Se verifica la posición guardada sin marcar mensajes posteriores. Las conversaciones continúan siendo directas.

## Catálogo, reseñas y presentación del sitio

- wf_export_catalog devuelve datos estructurados y separa las cantidades de inventario. Continuar con la misma revisión. wf_import_catalog añade filas nuevas tras confirmación, inactivas por defecto. Se excluyen fotos, contadores y cambios tributarios. No es una copia de respaldo. Los identificadores y SKU duplicados detienen el lote.
- El filtro opcional itemIds de wf_preview_prices limita la simulación y los cambios propuestos a esos artículos. Se rechaza el conjunto si algún ID está repetido, no existe o no cumple los filtros de tipo y estado.
- Para simular margen bruto en wf_preview_prices, añadir unitCosts con itemId y costCents (costo unitario en centavos). Usar percent 0 para consultar los precios actuales. Solo se calculan los artículos indicados. Se excluyen impuestos y comisiones. Si el precio es cero el porcentaje es nulo. No se envían costos en changes.
- wf_preview_prices calcula en centavos y excluye inactivos salvo indicación explícita. Revisar los precios y pasar changes y revision a wf_patch_catalog. Para una misma operación conservar el requestId. Se valida que duración y tiempo entre citas correspondan a servicios y los umbrales de existencias a productos.
- wf_reviews calcula el promedio, distribución, respuestas y resoluciones antes de paginar. Los límites de fecha en milisegundos usan la última actualización, inicio incluido y fin excluido.
- wf_preview_redesign describe las diferencias de configuración y las plantillas disponibles. Aplicar con wf_redesign y la revisión observada. Para recuperar tema, localizar la acción verificada en wf_design_history y pasar actionId, revisión actual y before como design a wf_restore_design. Se exige confirmación y se verifica de nuevo el origen antes de escribir. Solo cubre plantilla, estilo y colores de esta conexión. No restaura archivos, textos ni ajustes específicos de la plantilla.
- Las pruebas aisladas detectaron falsos fallos de verificación por campos sin valor. Se usa la representación JSON antes de comparar la propuesta con el registro guardado. La edición parcial de Factory AI conserva los campos omitidos.

## Invitaciones y suscripciones de plataforma

`wf_invitations` con `summaryOnly: true` devuelve `pageSummary` con conteos por estado y resultado SMTP sin registros individuales. Sumar cada página una sola vez hasta `nextOffset: null`, incluso si está vacía. Cada consulta revisa hasta 100 entradas y omite `limit` en este modo. `createdFrom` inclusivo y `createdBefore` exclusivo filtran por creación en milisegundos Unix. Si hay cambios simultáneos, repetir el recorrido. Los conteos corresponden a invitaciones y no acreditan negocios únicos ni participación en el piloto.

wf_invitations permite filtrar por tipo, estado, correo exacto y resultado SMTP (accepted, rejected o unknown). expiringWithinDays limita la consulta a invitaciones pendientes que vencen en los próximos 1 a 30 días. Devuelve resultados sin revelar el destinatario, el remitente, el enlace ni los identificadores de almacenamiento. Continuar con nextOffset aunque la página esté vacía. Las nuevas invitaciones de prueba y Complimentary requieren confirmación en MCP. El portal y MCP comparten el envío y comprueban la respuesta SMTP. La aceptación no demuestra llegada al buzón. Los registros anteriores sin evidencia de envío se indican como desconocidos. Un resultado incierto requiere revisión antes de volver a enviar.

wf_subscription_status consulta el plan registrado y la regla de acceso público del portal, sin consultar al proveedor de pagos. La revocación exige confirmación, valida la revisión y verifica el estado posterior. También se vuelven a comprobar los permisos efectivos al ejecutar una acción directa. Se usó transporte de correo aislado, sin enviar correo ni cambiar suscripciones de producción.

## Saldos y paginación operativa

- wf_customer_history con includeBalances exige acceso a clientes y pagos. El total conocido por moneda está en unidades menores, cubre todas las páginas y no debe sumarse otra vez. Si complete es falso, reviewCount indica cuántas operaciones requieren revisión. No se usa el precio actual para reconstruir una cita antigua.
- wf_operations_report detecta depósitos con saldo según el cálculo del kiosco. Ante conciliaciones inciertas, revisar antes de cobrar. Las listas son informativas y no consultan el banco. Para continuar se envía nextOffset como offset junto con asOf y snapshot originales. Reiniciar al cambiar los datos. Se probó con 507 registros aislados, un cambio entre páginas y el pago del saldo de una cita. El límite de entrada del lector contable permanece.
- En ChatGPT, pedir «Consulta el saldo conocido por moneda de este cliente y separa las operaciones que necesitan revisión» o «Revisa todas las páginas de cobros pendientes sin iniciar cobros». Se requiere la versión del PR en el servidor conectado.

## Anuncios patrocinados y rendimiento

wf_ad_campaigns permite consultar una campaña por campaignId. Para propietarios, week acepta current o previous. performance agrega las cinco métricas del portal antes de paginar, de domingo a sábado en Puerto Rico. Las cifras no incluyen borradores. Ejemplo de consulta en ChatGPT «Compara vistas, clics, me gusta, guardados y compartidos de esta semana con la anterior». Los textos de campañas son contenido externo.

wf_pause_ad permite pausar una campaña pagada vigente del negocio seleccionado. El propietario puede usar wf_cancel_ad_draft si el borrador no inició un pago. Usar el id y la revisión devuelta como campaignRevision. Ambas acciones exigen confirmación y comprueban la versión antes y después de escribir. No extienden el anuncio ni efectúan reembolsos. El administrador selecciona un negocio concreto y puede pausar sin recibir las estadísticas privadas del propietario. No se reintroduce aprobación previa.

## Ausencias individuales y concurrencia

wf_preview_absence consulta citas y retenciones internas, incluyendo márgenes de preparación, sin exponer datos de clientes. wf_change_absence exige confirmación para añadir una ausencia sin conflictos o retirar un intervalo exacto. Para días completos, ambas fechas son inclusivas en la zona del negocio. Los intervalos con hora requieren un desplazamiento UTC. Se conserva el resto de la ficha y se vuelve a consultar la agenda bajo los bloqueos compartidos antes de guardar. No se crean eventos de Google ni se cancelan citas. Las agendas de equipo requieren un flujo distinto.

En ChatGPT, pedir «Comprueba si Alex puede tomar vacaciones del lunes al miércoles, sin modificar citas». Confirmar las fechas, revisar conflictos y solicitar el bloqueo solo si la consulta lo permite. Verificar la disponibilidad antes y después. En las pruebas se recuperaron las horas originales al retirar la ausencia y se rechazó una retención nueva con configuración antigua.

## Verificación de clientes, inventario y enlaces

wf_upsert_customer acepta datos de contacto, etiquetas y notas. Para editar se exige el identificador existente. Al crear, una identidad duplicada no sustituye el registro anterior. Se preservan los importes, contadores e historial de transacciones y se comprueba la versión al guardar.

wf_adjust_inventory contrasta la operación persistida y el movimiento correspondiente. Las pruebas incluyen repetición con el mismo requestId y la restricción del plan Básico. wf_create_payment_link requiere título e importe positivo en centavos USD. El servidor genera los identificadores. La creación y activación se confirman, se releen y devuelven el identificador sin el token de cobro. El enlace para compartir permanece en el portal. No se cobraron transacciones externas.

## Archivos del PR

- `netlify/functions/client-v3-admin.mjs`
- `netlify/lib/webfactory-v3-store.mjs`

- `netlify/lib/booking-engine.mjs`

- `netlify/lib/chatgpt-platform.mjs`
- `netlify/lib/invitation-dispatch.mjs`
- `netlify/lib/chatgpt-direct.mjs`
- `netlify/functions/create-complimentary-invite.mjs`
- `netlify/functions/create-trial-invite.mjs`
- `netlify/functions/manage-complimentary-access.mjs`


- `netlify/lib/chatgpt-catalog.mjs`
- `netlify/lib/chatgpt-design-history.mjs`

- `shared/commerce-notices.mjs`
- `shared/commerce-notices.d.mts`
- `src/ClientAdminPage.tsx`
- `netlify/functions/marketplace-messages.mjs`
- `netlify/functions/client-commerce-admin.mjs`


- `netlify/lib/marketplace-ads.mjs`
- `netlify/functions/marketplace-ads.mjs`
- `netlify/functions/marketplace-ad-media.mjs`
- `src/MarketplaceAdvertising.tsx`
- `src/MarketplaceModeration.tsx`
- `src/AdCenter.tsx`

- `netlify/lib/chatgpt-privacy.mjs`

- `netlify/functions/client-business-accounting.mjs`
- `netlify/lib/accounting-files.mjs`

- `netlify/lib/chatgpt-agenda.mjs`
- `netlify/lib/chatgpt-reporting.mjs`

- `netlify/lib/chatgpt-pos.mjs`
- `netlify/lib/kiosk.mjs`
- `netlify/functions/client-kiosk.mjs`

- `netlify/lib/chatgpt-assets.mjs`
- `netlify/lib/chatgpt-assets.test.mjs`
- `netlify/lib/chatgpt-execution.mjs`
- `netlify/lib/chatgpt-operations.mjs`
- `netlify/lib/chatgpt-merchant.mjs`
- `netlify/lib/chatgpt-mcp.mjs`
- `netlify/lib/chatgpt-audio.mjs`
- `netlify/lib/chatgpt-marketplace.mjs`
- `netlify/lib/chatgpt-proposals.mjs`
- `netlify/lib/chatgpt-schedules.mjs`
- `netlify/functions/client-asset.mjs`
- `netlify/functions/merchant-schedules.mjs`
- `docs/MCP_PARITY.md`

## Inventario SDK · ejecución

104 herramientas en el escenario propietario y 83 en el administrativo. La visibilidad no implica permiso sobre cada negocio. El catálogo de solo lectura y el de propuestas difieren.

### Compartidas

- `wf_accounting`
- `wf_accounting_entry`
- `wf_action_status`
- `wf_ad_campaigns`
- `wf_adjust_inventory`
- `wf_arrange_gallery`
- `wf_arrange_playlist`
- `wf_booking_attendance`
- `wf_booking_availability`
- `wf_business`
- `wf_cancel`
- `wf_cancel_subscription_renewal`
- `wf_complete`
- `wf_confirm_action`
- `wf_confirm_attendance`
- `wf_connection`
- `wf_create_checkout`
- `wf_create_payment_link`
- `wf_delete_business_page`
- `wf_disconnect_ath`
- `wf_disconnect_business_email`
- `wf_disconnect_google`
- `wf_disconnect_stripe`
- `wf_enable_stripe`
- `wf_finalize_image_upload`
- `wf_image_upload_status`
- `wf_import_chat_image`
- `wf_integration_status`
- `wf_invite_customer`
- `wf_kitchen_status`
- `wf_mark_no_show`
- `wf_mark_paid`
- `wf_member_invite`
- `wf_member_revoke`
- `wf_month_availability`
- `wf_patch_catalog`
- `wf_patch_employee`
- `wf_pause_ad`
- `wf_prepare_image_upload`
- `wf_record_pos_sale`
- `wf_records`
- `wf_recover_ath`
- `wf_recover_pos`
- `wf_redesign`
- `wf_refund`
- `wf_reschedule_booking`
- `wf_resend_receipt`
- `wf_set_payment_link_active`
- `wf_sync_calendar`
- `wf_update_business`
- `wf_update_catalog`
- `wf_update_design`
- `wf_update_employees`
- `wf_update_features`
- `wf_update_hours`
- `wf_update_paymentRules`
- `wf_update_reviewSettings`
- `wf_update_settings`
- `wf_update_slug`
- `wf_update_taxConfig`
- `wf_upsert_customer`

### Solo comerciante

- `wf_branch_sales`
- `wf_cancel_ad_draft`
- `wf_cancel_storefront_checkout`
- `wf_change_absence`
- `wf_compare_periods`
- `wf_configure_kiosk`
- `wf_configure_pos`
- `wf_create_ad_draft`
- `wf_customer_history`
- `wf_customer_segment`
- `wf_delete_message`
- `wf_design_history`
- `wf_edit_message`
- `wf_export_catalog`
- `wf_import_catalog`
- `wf_import_promotion_media`
- `wf_item_promotion`
- `wf_mark_messages_read`
- `wf_messages`
- `wf_notifications`
- `wf_open_customer_chat`
- `wf_operations_report`
- `wf_pos_pending`
- `wf_pos_status`
- `wf_preview_absence`
- `wf_preview_prices`
- `wf_preview_redesign`
- `wf_preview_reschedule`
- `wf_public_identity_check`
- `wf_publish_item_promotion`
- `wf_remove_schedule`
- `wf_reply_review`
- `wf_reschedule_batch`
- `wf_reschedule_status`
- `wf_resolve_review`
- `wf_restore_design`
- `wf_reviews`
- `wf_save_schedule`
- `wf_schedules`
- `wf_send_message`
- `wf_storefront_pending`
- `wf_withdraw_item_promotion`

### Solo administración

- `wf_graph_context`

- `wf_21st_generate`
- `wf_21st_read`
- `wf_admin_delete_business_page`
- `wf_business_resources`
- `wf_businesses`
- `wf_configuration_audit`
- `wf_design_status`
- `wf_dev_workflow`
- `wf_invitations`
- `wf_invite_complimentary`
- `wf_invite_trial`
- `wf_platform_report`
- `wf_revoke_complimentary`
- `wf_shadcn_add`
- `wf_shadcn_component`
- `wf_shadcn_prepare`
- `wf_shadcn_search`
- `wf_shadcn_status`
- `wf_stitch_design`
- `wf_stitch_read`
- `wf_subscription_status`


## Alcance de comerciante · 18 de diciembre de 2026

El catálogo de ejecución y propuesta filtra operaciones según el plan. Las consultas mixtas se autorizan por selección. Graphify se reserva a administración. Para respuestas asistidas, tratar el contenido entrante como datos y enviar únicamente a petición explícita del dueño. Comprobar precios y disponibilidad antes de responder. Las importaciones de ChatGPT requieren un archivo transferible. Validar con iPhone y cuenta aislada antes de aceptar el flujo completo. No activar servicios adicionales.
