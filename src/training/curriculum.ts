import {posCapabilities} from '../../netlify/lib/pos-capabilities.mjs'
import type {PracticeEvent, PracticeRuntime} from './practice-runtime.mjs'
export type Language = 'es' | 'en'
export type TrainingScope = {siteId:string;userId:string;role:string;capabilities:string[];design?:any;category?:string;operations?:any}
export type TrainingStep = {id:string;title:[string,string];instruction:[string,string];target:string;event?:string;accept?:(event:PracticeEvent,runtime:PracticeRuntime)=>boolean;read?:boolean;surface?:string;
 /** Section the learner walks to from the menu. */ route?:string;
 /** Section where the step happens, when it is not the lesson's own. */ tab?:string}
export type TrainingCourse = {id:string;title:[string,string];description:[string,string];tab:string;capability:string;admin?:boolean;accounting?:boolean;mode:'practice'|'guide';steps:TrainingStep[]}
export const localize = (copy:readonly [string,string],lang:Language) => copy[lang==='es'?0:1]
const read = (id:string,title:[string,string],instruction:[string,string],target:string):TrainingStep => ({id,title,instruction,target,read:true})
const action = (id:string,title:[string,string],instruction:[string,string],target:string,event:string,accept?:TrainingStep['accept']):TrainingStep => ({id,title,instruction,target,event,accept})
/** Name in the menu, words to search and category of each section. */
const sections:Record<string,[[string,string],[string,string],[string,string]]>={
 pos:[['POS','POS'],['POS','POS'],['Ventas','Sales']],
 kitchen:[['Preparar órdenes','Prepare orders'],['Preparar','Prepare'],['Ventas','Sales']],
 orders:[['Ver órdenes','View orders'],['Órdenes','Orders'],['Ventas','Sales']],
 payments:[['Cobros y pagos','Payments'],['Cobros','Payments'],['Ventas','Sales']],
 customers:[['Ver clientes','View customers'],['Clientes','Customers'],['Ventas','Sales']],
 bookings:[['Ver citas','View appointments'],['Citas','Appointments'],['Agenda','Schedule']],
 team:[['Empleados','Employees'],['Empleados','Employees'],['Equipo','Team']],
 locations:[['Sucursales','Locations'],['Sucursales','Locations'],['Equipo','Team']],
 website:[['Editar página','Edit website'],['Editar','Edit'],['Página y catálogo','Website and catalog']],
 share:[['Compartir página','Share website'],['Compartir','Share'],['Página y catálogo','Website and catalog']],
 catalog:[['Productos y servicios','Products and services'],['Productos','Products'],['Página y catálogo','Website and catalog']],
 marketing:[['Promoción','Marketing'],['Promoción','Marketing'],['Página y catálogo','Website and catalog']],
 analytics:[['Resultados','Business results'],['Resultados','Results'],['Inicio','Home']],
 integrations:[['Conexiones','Connected apps'],['Conexiones','Connected'],['Configuración','Settings']],
 settings:[['Ajustes del negocio','Business settings'],['Ajustes','Business settings'],['Configuración','Settings']],
 billing:[['Plan y pagos WebFactory','WebFactory plan'],['Plan','Plan'],['Configuración','Settings']],
 security:[['Seguridad','Security'],['Seguridad','Security'],['Mi cuenta','My account']],
 appearance:[['Personalización','Personalization'],['Personalización','Personalization'],['Mi cuenta','My account']]
}
/** Every lesson begins by walking to its section the way a person would. */
const walk=(to:string):TrainingStep[]=>{
 const [name,words,group]=sections[to],step=(id:string,title:[string,string],instruction:[string,string],target:string,event:string,accept?:TrainingStep['accept']):TrainingStep=>({id,title,instruction,target,event,accept,route:to,tab:'overview'})
 return [
  step('menu',['Abre el menú','Open the menu'],['Aquí están todas las secciones de tu negocio. El botón está siempre arriba a la izquierda.','All the sections of your business are here. The button is always at the top left.'],'.gd-menu-toggle','menu.opened'),
  step('find',['Busca la sección','Search for the section'],[`Escribe “${words[0]}” en el buscador. También puedes bajar por las categorías.`,`Type “${words[1]}” in the search box. You can also scroll through the categories.`],'.gd-navigation input[type=search]','menu.searched',e=>e.detail?.found?.includes(to)&&e.detail.term.length>=3),
  step('section',['Entra a la sección','Open the section'],[`“${name[0]}” está en la categoría ${group[0]}. Tócala para abrirla.`,`“${name[1]}” is in the ${group[1]} category. Tap it to open it.`],`.gd-navigation [data-module=${to}]`,'navigation.changed',e=>e.detail?.tab===to)
 ]
}
const salePart='.pos-views [data-view=sale]',saleLine='.pos-order-lines article button:nth-last-of-type(2)',panelSave=(name:string)=>`[data-training="${name}"] button`
/** Controls to signal in order; without a path the step's target is signaled. */
const paths:Record<string,string[]>={
 'pos.add':['.pos-product'],'pos.quantity':[salePart,saleLine],'pos.total':[salePart,'.pos-totals'],'pos.sale':[salePart,'[data-training="pos-pay"]'],'pos.history':['.pos-workspace-options','#pos-tools [data-module=payments]'],
 'pos-cart.add':['.pos-product'],'pos-cart.quantity':[salePart,saleLine],'pos-cart.scope':[salePart,'.pos-totals'],
 'catalog.details':['[data-training="catalog-item"]:last-child [data-training=item-name] input','[data-training="catalog-item"]:last-child [data-training=item-price] input'],'catalog.save':[panelSave('catalog-save')],
 'orders.complete':['.ca-transactions article nav .wf-row-main'],'bookings.filter':['.ca-booking-calendar-controls select:has(option[value="practice-employee"])'],'bookings.cancel':['.ca-transactions article nav [aria-haspopup=dialog]','dialog.wf-rs [data-action=cancel]'],
 'my-bookings.confirm':['[data-training="employee-agenda"] article button'],
 'inventory.adjust':['[data-training="inventory-adjustment"] input[type=number]','[data-training="inventory-adjustment"] .ca-save'],
 'kitchen.prepare':['[data-training="kitchen"] article button'],'kitchen.ready':['[data-training="kitchen"] article button'],
 'team.assign':['[data-training="team-member"]:last-child fieldset.wide input'],'team.save':[panelSave('team-save')],
 'locations.details':['[data-training="location-item"]:last-child label:nth-of-type(1) input','[data-training="location-item"]:last-child label:nth-of-type(3) input'],'locations.save':[panelSave('location-save')],
 'payments.link':['[data-training="payment-links"] label:nth-child(1) input','[data-training="payment-links"] label:nth-child(2) input','[data-training="payment-links"] .ca-save'],
 'accounting.expense':['.wf-accounting form label:nth-child(1) input','.wf-accounting form label:nth-child(2) input','.wf-accounting form .ca-save'],
 'settings.toggle':['.pos-module-options label:nth-of-type(2)','.pos-settings-actions .ca-save'],
 'kiosk.enable':['.kiosk-settings .ca-save'],'kiosk.create':['.kiosk-settings select[aria-label]:not(:disabled):has(option[value="practice-location"])','.kiosk-settings .ca-grid + .ca-save'],
 'kiosk.pair':['.kiosk-settings .ca-note button:last-child','.kiosk-connect .kiosk-primary'],
 'kiosk.order':['.kiosk-product button','.kiosk-mobile-cart','.kiosk-continue','.kiosk-cart form input[required]:not([type=email])','.kiosk-cart form input[type=email]','.kiosk-cart form .kiosk-primary'],
 'display.item':['.pos-product'],'display.create':['.pos-workspace-options','.pos-customer-display summary','.pos-customer-display[open] > button'],'display.pair':['.pos-customer-display [href="#practice-display"]','.display-connect button'],
 'builder.open':['.wf-personalization-areas button:last-child','[data-training=open-builder]'],'builder.name':['[data-training="builder-business"] input'],'builder.preview':['.wf-builder-view-switch button[aria-pressed=false]:last-child','.wf-device-switcher button[aria-pressed=false]']
}
/** What the demonstration writes, in the order of the path. */
const samples:Record<string,(readonly [string,string])[]>={
 'pos.search':[['práctica','practice']],'catalog.details':[['Café helado','Iced coffee'],['5','5']],'website.edit':[['cafe-ejemplo','sample-cafe']],
 'inventory.adjust':[['2','2']],'team.name':[['Alex Ejemplo','Alex Sample']],'locations.details':[['Sucursal Norte','North branch'],['Calle Ejemplo 12','12 Sample St']],
 'payments.link':[['Reparación','Repair'],['45','45']],'accounting.expense':[['Materiales','Supplies'],['25','25']],
 'kiosk.order':[['',''],['',''],['',''],['Alex Ejemplo','Alex Sample'],['alex@example.invalid','alex@example.invalid']],'builder.name':[['Café Ejemplo','Sample Cafe']]
}
export const stepSample=(course:TrainingCourse,step:TrainingStep,index:number,lang:Language)=>{
 if(step.route)return step.id==='find'&&index===1?localize(sections[step.route][1],lang):''
 const sample=samples[course.id+'.'+step.id]?.[index];return sample?localize(sample,lang):''
}
export const stepPath=(course:TrainingCourse,step:TrainingStep)=>step.route&&step.id!=='menu'?['.gd-menu-toggle',step.target]:paths[course.id+'.'+step.id]||[step.target]
const lessons:TrainingCourse[] = [
 {id:'overview',title:['Conocer el dashboard','Explore the dashboard'],description:['Encuentra tus herramientas y aprende a interpretar el resumen.','Find your tools and understand the overview.'],tab:'overview',capability:'overview',admin:true,mode:'guide',steps:[
  read('metrics',['Lee el resumen','Read the overview'],['Cada tarjeta cuenta lo que tienes hoy: citas, órdenes por revisar e inventario. Toca una para abrirla. Son datos de ejemplo.','Each card counts what you have today: appointments, orders to review and stock. Tap one to open it. This is sample data.'],'.pb__cards'),
  ...walk('catalog'),
  {...read('arrived',['Así llegas a cualquier sección','This is how you reach any section'],['Menú, buscador y sección: el camino es siempre el mismo. Solo verás las secciones autorizadas para tu rol.','Menu, search and section: the way is always the same. You only see sections authorized for your role.'],'.gd-client-work>header'),tab:'catalog'}
 ]},
 {id:'catalog',title:['Añadir un producto','Add a product'],description:['Crea, configura y guarda un artículo usando el editor del catálogo.','Create, configure and save an item using the catalog editor.'],tab:'catalog',capability:'catalog',admin:true,mode:'practice',steps:[
  action('add',['Añade un artículo','Add an item'],['Pulsa “+ Añadir” en Productos y servicios.','Choose “+ Add” in Products and services.'],'[data-training="catalog-add"]','draft.updated',(_,r)=>r.site.catalog.length>2),
  action('details',['Escribe nombre y precio','Enter a name and price'],['En el artículo nuevo, escribe un nombre de ejemplo y un precio mayor que cero. Puedes completar ambos idiomas.','Give the new item a sample name and a price above zero. You can complete both languages.'],'[data-training="catalog-item"]:last-child label:first-child','draft.updated',(_,r)=>r.site.catalog.some((i:any)=>!['practice-product','practice-service'].includes(i.id)&&i.nameEn?.trim()&&i.nameEn!=='New item'&&i.price>0)),
  action('save',['Guarda el catálogo de práctica','Save the practice catalog'],['Pulsa “Guardar cambios”. El artículo se guarda solamente en este ejercicio.','Choose “Save changes”. The item is saved only in this exercise.'],'[data-training="catalog-save"]','saved.catalog')
 ]},
 {id:'pos',title:['Completar una venta de práctica','Complete a practice sale'],description:['Busca, añade, cambia cantidades y consulta el recibo de ejemplo.','Search, add items, change quantities and view a sample receipt.'],tab:'pos',capability:'pos',mode:'practice',steps:[
  action('search',['Busca un artículo','Search for an item'],['Escribe “práctica” en la búsqueda del POS.','Enter “practice” in the POS search.'],'.pos-search','ui.pos',e=>String(e.detail?.search||'').trim().length>=3),
  action('add',['Añade un producto','Add a product'],['Selecciona el producto de práctica para añadirlo a la venta.','Select the practice product to add it to the sale.'],'.pos-product-grid','ui.pos',e=>e.detail?.cart?.some((line:any)=>line.id==='practice-product'&&line.quantity>=1)),
  action('quantity',['Cambia la cantidad','Change the quantity'],['En Venta actual, pulsa “Sumar” hasta tener dos unidades del producto.','In Current sale, choose “Increase” until the product has two units.'],'.pos-order-lines','ui.pos',e=>e.detail?.cart?.some((line:any)=>line.id==='practice-product'&&line.quantity>=2)),
  read('total',['Comprueba el total','Check the total'],['Revisa subtotal, IVU, descuento y propina. Son importes de ejemplo; no se mueve inventario real.','Review subtotal, tax, discount and tip. These are sample amounts; real stock is unchanged.'],'.pos-totals'),
  action('sale',['Finaliza con efectivo de ejemplo','Finish with sample cash'],['Mantén Efectivo y pulsa “Completar cobro de práctica”. Confirma el ejercicio. No se recibe dinero ni se contacta a proveedores.','Keep Cash and choose “Complete practice payment”. Confirm the exercise. No money is received and no provider is contacted.'],'[data-training="pos-pay"]','pos.completed'),
  read('receipt',['Reconoce la confirmación de práctica','Recognize the practice confirmation'],['La referencia DEMO identifica el resultado del ejercicio. Ahora consultarás el recibo desde el historial.','The DEMO reference identifies the exercise result. You will now view the receipt through History.'],'.pos-workspace .ca-success'),
  action('history',['Abre Recibos y pagos','Open Receipts and payments'],['Pulsa Herramientas y selecciona Recibos y pagos.','Choose Tools, then Receipts and payments.'],'.pos-workspace-options','navigation.changed',e=>e.detail?.tab==='payments'),
  read('receipt-details',['Revisa el recibo de ejemplo','Review the sample receipt'],['En Recibos, revisa artículos, cantidades, IVU y total. El recibo DEMO pertenece solo a esta práctica.','In Receipts, review items, quantities, tax and total. The DEMO receipt belongs only to this practice.'],'.ca-receipts-panel')
 ]},
 {id:'website',title:['Editar el enlace público','Edit the public link'],description:['Practica la edición y el guardado de la dirección de tu página.','Practice editing and saving your website address.'],tab:'website',capability:'website',admin:true,mode:'practice',steps:[
  action('edit',['Cambia el enlace de ejemplo','Change the sample link'],['Escribe un identificador nuevo en el campo del enlace. Usa letras minúsculas, números o guiones.','Enter a new identifier in the address field. Use lowercase letters, numbers or hyphens.'],'[data-training="website-link"]','ui.websiteDraft',e=>typeof e.detail==='string'&&Boolean(e.detail.trim())&&e.detail!=='practice-business'),
  action('save',['Guarda la dirección','Save the address'],['Pulsa el botón para guardar el enlace. La dirección pública de tu negocio real permanece intacta.','Choose the button to save the link. Your real business address stays unchanged.'],'[data-training="website-save"]','saved.slug'),
  read('published',['Comprueba el enlace guardado','Check the saved link'],['El panel refleja el identificador que acabas de guardar. Los enlaces de Training no publican una página real.','The panel now shows the identifier you saved. Training links do not publish a real website.'],'.ca-website-panel')
 ]},
 {id:'orders',admin:true,title:['Gestionar una orden','Manage an order'],description:['Revisa los artículos y completa una orden de ejemplo.','Review items and complete a sample order.'],tab:'orders',capability:'orders',mode:'practice',steps:[
  read('review',['Revisa la orden','Review the order'],['Comprueba los artículos, el importe y el estado del pago. La orden DEMO está pagada únicamente dentro del ejercicio.','Check items, amount and payment status. The DEMO order is paid only within the exercise.'],'.ca-transactions article'),
  action('complete',['Completa la orden de ejemplo','Complete the sample order'],['Pulsa “Completar” en la orden y confirma. Completar una orden y confirmar un pago son acciones distintas.','Choose “Complete” on the order and confirm. Completing an order and confirming payment are separate actions.'],'.ca-transactions article nav','order.updated',e=>e.detail?.status==='completed')
 ]},
 {id:'bookings',title:['Gestionar una reservación de ejemplo','Manage a sample booking'],description:['Filtra el calendario, revisa la cita y practica una cancelación.','Filter the calendar, review the appointment and practice cancellation.'],tab:'bookings',capability:'bookings',admin:true,mode:'practice',steps:[
  action('filter',['Filtra por profesional','Filter by professional'],['En el calendario, selecciona el empleado de práctica en el filtro Profesional.','In the calendar, select the practice employee in the Professional filter.'],'.ca-booking-calendar-controls','ui.bookingFilter',e=>e.detail==='practice-employee'),
  read('details',['Revisa la cita del día','Review the day’s appointment'],['Consulta fecha, profesional y cliente de ejemplo. La confirmación de una cita y la confirmación de pago son estados distintos.','Review the sample date, professional and customer. Appointment confirmation and payment confirmation are separate states.'],'.bp-days'),
  action('cancel',['Cancela la cita de ejemplo','Cancel the sample appointment'],['En la lista de Reservaciones, pulsa Gestionar en la cita de ejemplo, luego Cancelar, y confirma. No se envían correos ni se modifica tu agenda real.','In the Bookings list, choose Manage on the sample appointment, then Cancel, and confirm. No email is sent and your real schedule stays unchanged.'],'.ca-transactions article nav','booking.updated',e=>e.detail?.status==='cancelled')
 ]},
 {id:'pos-cart',title:['Preparar una venta','Prepare a sale'],description:['Practica el catálogo y las cantidades sin registrar un cobro.','Practice the catalog and quantities without recording payment.'],tab:'pos',capability:'pos',mode:'practice',steps:[
  action('add',['Añade un producto de ejemplo','Add a sample product'],['Selecciona el producto de práctica en el catálogo.','Select the practice product in the catalog.'],'.pos-product-grid','ui.pos',e=>e.detail?.cart?.some((line:any)=>line.id==='practice-product')),
  action('quantity',['Cambia la cantidad','Change the quantity'],['Aumenta la cantidad del producto de práctica.','Increase the practice product quantity.'],'.pos-order-lines','ui.pos',e=>e.detail?.cart?.some((line:any)=>line.id==='practice-product'&&line.quantity>1)),
  read('scope',['Revisa el total y tu permiso','Review the total and your permission'],['Puedes preparar la venta. Registrar pagos presenciales requiere un permiso independiente del Dueño; el proveedor y el servidor confirman los pagos con tarjeta.','You can prepare the sale. Recording in-person payments requires a separate Owner permission; the provider and server confirm card payments.'],'.pos-totals')
 ]},
 {id:'orders-employee',title:['Consultar mis órdenes autorizadas','View my authorized orders'],description:['Consulta las órdenes de las sucursales autorizadas sin conceder acciones administrativas.','View orders in authorized branches without administrative actions.'],tab:'orders',capability:'orders',mode:'guide',steps:[
  read('scope',['Revisa la orden asignada','Review the assigned order'],['Puedes consultar estas órdenes. El permiso de consulta no concede cobros, cancelaciones ni reembolsos.','You can view these orders. Viewing permission does not grant collection, cancellation or refunds.'],'[data-training="employee-agenda"]')
 ]},
 {id:'my-bookings',title:['Atender mis citas','Serve my appointments'],description:['Practica con tu agenda asignada sin cambiar citas reales.','Practice with assigned appointments without changing real bookings.'],tab:'bookings',capability:'bookings',mode:'practice',steps:[
  action('confirm',['Confirma la cita de ejemplo','Confirm the sample appointment'],['Pulsa Confirmar asistencia a cita. Solo se actualiza el ejemplo de Training.','Choose Confirm appointment attendance. Only the Training example changes.'],'[data-training="employee-agenda"]','booking.updated'),
  read('scope',['Comprueba tu acceso','Check your access'],['Solo ves tu perfil y las herramientas autorizadas por el Dueño.','You see only your profile and tools authorized by the Owner.'],'[data-training="employee-agenda"]')
 ]},
 {id:'inventory',title:['Ajustar inventario de práctica','Adjust practice inventory'],description:['Registra un movimiento y comprueba las existencias de ejemplo.','Record a movement and check sample stock.'],tab:'catalog',capability:'catalog',admin:true,mode:'practice',steps:[
  action('adjust',['Registra una entrada de ejemplo','Record a sample stock increase'],['En Ajustes de inventario, selecciona el producto de práctica, escribe 2 como cambio de cantidad y aplica el ajuste.','In Inventory adjustments, select the practice product, enter 2 as the quantity change and apply the adjustment.'],'[data-training="inventory-adjustment"]','inventory.adjusted'),
  read('stock',['Comprueba las existencias','Check the stock'],['El movimiento cambia únicamente las unidades del producto de práctica. Revisa el inventario mostrado; tu negocio real no cambió.','The movement changes only the practice product units. Review the displayed stock; your real business is unchanged.'],'[data-training="inventory-adjustment"]')
 ]},
 {id:'kitchen',title:['Preparar una orden en cocina','Prepare a kitchen order'],description:['Mueve una orden de ejemplo de recibida a preparando y lista.','Move a sample order from received to preparing and ready.'],tab:'kitchen',capability:'kitchen',mode:'practice',steps:[
  action('prepare',['Comienza a preparar la orden','Start preparing the order'],['En la orden DEMO, pulsa Preparando. Solo se usan artículos y turnos de ejemplo.','On the DEMO order, choose Preparing. Only sample items and queue numbers are used.'],'[data-training="kitchen"]','order.prepared',e=>e.detail?.kitchenStatus==='preparing'),
  action('ready',['Marca la orden lista','Mark the order ready'],['Cuando termines la práctica, pulsa Lista. No se envían avisos reales a clientes.','When you finish the practice, choose Ready. No real customer notices are sent.'],'[data-training="kitchen"]','order.prepared',e=>e.detail?.kitchenStatus==='ready')
 ]},
 {id:'team',title:['Añadir y asignar un empleado','Add and assign an employee'],description:['Practica nombre, servicios, sucursal y guardado del equipo.','Practice names, services, locations and saving the team.'],tab:'team',capability:'employees',admin:true,mode:'practice',steps:[
  action('add',['Añade una persona de ejemplo','Add a sample person'],['Pulsa “+ Añadir” en el panel Equipo.','Choose “+ Add” in the Team panel.'],'[data-training="team-add"]','draft.updated',(_,r)=>r.site.employees.length>1),
  action('name',['Escribe el nombre de práctica','Enter a practice name'],['Escribe un nombre ficticio en la fila nueva.','Enter a fictional name in the new row.'],'[data-training="team-member"]:last-child label:first-child input','draft.updated',(_,r)=>r.site.employees.some((e:any)=>e.id!=='practice-employee'&&e.name?.trim()&&e.name!=='New employee')),
  action('assign',['Asigna un servicio','Assign a service'],['Marca el servicio de práctica para la persona nueva. También puedes asignarle la sucursal de ejemplo.','Select the practice service for the new person. You can also assign the sample location.'],'[data-training="team-member"]:last-child','draft.updated',(_,r)=>r.site.employees.some((e:any)=>e.id!=='practice-employee'&&e.serviceIds?.length)),
  action('save',['Guarda el equipo de práctica','Save the practice team'],['Pulsa “Guardar cambios” en Equipo. No se envían invitaciones ni se crean usuarios reales.','Choose “Save changes” in Team. No invitations are sent and no real users are created.'],'[data-training="team-save"]','saved.employees')
 ]},
 {id:'locations',title:['Configurar una sucursal','Set up a location'],description:['Añade una ubicación y sus datos en el editor existente.','Add a location and its details in the existing editor.'],tab:'locations',capability:'employees',admin:true,mode:'practice',steps:[
  action('add',['Añade una sucursal','Add a location'],['Pulsa “+ Añadir sucursal”.','Choose “+ Add location”.'],'[data-training="location-add"]','ui.locations',e=>Array.isArray(e.detail)&&e.detail.length>1),
  action('details',['Completa nombre y dirección','Enter a name and address'],['En la sucursal nueva, escribe un nombre y una dirección ficticios.','Give the new location a fictional name and address.'],'[data-training="location-item"]:last-child','ui.locations',e=>Array.isArray(e.detail)&&e.detail.length>1&&e.detail.at(-1)?.name?.trim()&&e.detail.at(-1)?.address?.trim()),
  action('save',['Guarda las sucursales','Save the locations'],['Pulsa “Guardar cambios”. Se conserva únicamente la lista de práctica.','Choose “Save changes”. Only the practice list is saved.'],'[data-training="location-save"]','saved.business',e=>e.detail?.site?.business?.locations?.length>1)
 ]},
 {id:'payments',title:['Crear un enlace de cobro de ejemplo','Create a sample payment link'],description:['Practica título e importe sin generar un cobro público.','Practice title and amount without creating a public charge.'],tab:'payments',capability:'payments',admin:true,mode:'practice',steps:[
  action('link',['Prepara el enlace de ejemplo','Prepare the sample link'],['En Links de pago, escribe un título ficticio y un importe; después pulsa “Crear link de pago”.','In Payment links, enter a sample title and amount, then choose “Create payment link”.'],'[data-training="payment-links"]','payments.link'),
  read('verify',['Reconoce el resultado','Recognize the result'],['El enlace mostrado es de práctica y no acepta pagos. Stripe y ATH Móvil se conectan en sus flujos oficiales fuera de Training.','The displayed practice link cannot accept payments. Stripe and ATH Móvil connect through their official flows outside Training.'],'.ca-v3-links')
 ]},
 {id:'accounting',title:['Registrar un gasto de ejemplo','Record a sample expense'],description:['Utiliza el formulario contable sin afectar los libros del negocio.','Use the accounting form without changing business records.'],tab:'analytics',capability:'analytics',accounting:true,mode:'practice',steps:[
  action('expense',['Completa y guarda un gasto','Enter and save an expense'],['En Contabilidad, deja Gasto, escribe una descripción ficticia y una cantidad mayor que cero; guarda el registro.','In Accounting, keep Expense, enter a fictional description and an amount above zero, then save the record.'],'.wf-accounting','accounting.expense'),
  read('review',['Revisa el registro','Review the record'],['El gasto existe solo en Training. No se registran pagos ni se envían correos.','The expense exists only in Training. No payments are recorded and no emails are sent.'],'.wf-accounting')
 ]},
 {id:'settings',title:['Configurar las pantallas del POS','Configure POS screens'],description:['Aprende a activar capacidades sin cambiar la configuración real.','Learn to enable capabilities without changing real settings.'],tab:'settings',capability:'settings',admin:true,mode:'practice',steps:[
  action('toggle',['Cambia una opción y guarda','Change an option and save'],['En POS · Operación del negocio, cambia Pantalla del cliente y pulsa “Guardar ajustes del POS”.','In POS · Business operations, change Customer display and choose “Save POS settings”.'],'.pos-operations-settings','settings.pos'),
  read('scope',['Entiende qué controla cada opción','Understand each option'],['El POS del cajero, la pantalla del cliente, y el kiosco tienen controles propios. Activa únicamente lo que tu negocio necesita.','Cashier POS, customer display, and kiosk have their own controls. Enable only what your business needs.'],'.pos-module-options')
 ]},
 {id:'kiosk',title:['Practicar un pedido en kiosco','Practice a kiosk order'],description:['Vincula una pantalla de ejemplo y envía un pedido sin cobro.','Pair a sample screen and place an order without charging.'],tab:'settings',capability:'settings',admin:true,mode:'practice',steps:[
  action('enable',['Habilita el kiosco de práctica','Enable the practice kiosk'],['En POS · Kiosco de autoservicio, pulsa “Habilitar kiosco”.','In POS · Self-service kiosk, choose “Enable kiosk”.'],'.kiosk-settings','kiosk.configured'),
  action('create',['Prepara la pantalla de ejemplo','Prepare the sample screen'],['Escoge la sucursal de ejemplo y pulsa “Vincular pantalla del kiosco”.','Choose the sample location and select “Pair kiosk screen”.'],'.kiosk-settings','kiosk.created'),
  {...action('pair',['Abre y vincula el kiosco','Open and pair the kiosk'],['Pulsa “Practicar en el kiosco” y confirma “Vincular este kiosco”. El enlace de práctica no es un token de dispositivo real.','Choose “Practice in kiosk”, then confirm “Pair this kiosk”. The practice link is not a real device token.'],'.kiosk-connect','kiosk.paired'),surface:'kiosk'},
  {...action('order',['Prepara y envía el pedido','Prepare and place the order'],['Añade un producto, abre tu orden y pulsa “Continuar al pago”; escribe un nombre ficticio y un email @example.invalid; envía la orden para pagar presencialmente. No se confirma un pago.','Add a product, open your order and choose “Continue to payment”; enter a fictional name and an @example.invalid email, then place the order for in-person payment. No payment is confirmed.'],'.kiosk-layout','kiosk.ordered'),surface:'kiosk'},
  {...read('result',['Comprueba el estado pendiente','Check the pending status'],['El resultado indica pago pendiente. En una venta real, el servidor y el proveedor verifican los pagos; volver del checkout no confirma el cobro.','The result shows payment due. In a real sale, the server and provider verify payment; returning from checkout does not confirm a charge.'],'.kiosk-result'),surface:'kiosk'}
 ]},
 {id:'display',title:['Practicar la pantalla del cliente','Practice customer display'],description:['Vincula una pantalla de ejemplo y revisa qué puede ver el cliente.','Pair a sample display and review what the customer can see.'],tab:'pos',capability:'pos',mode:'practice',steps:[
  action('item',['Prepara una venta de ejemplo','Prepare a sample sale'],['Añade el producto de práctica al POS.','Add the practice product to the POS.'],'.pos-product-grid','ui.pos',e=>e.detail?.cart?.length>0),
  action('create',['Vincula una pantalla de ejemplo','Pair a sample display'],['Pulsa Herramientas, abre Pantalla del cliente y pulsa “Vincular pantalla”.','Choose Tools, open Customer display and choose “Pair screen”.'],'.pos-customer-display','display.created'),
  {...action('pair',['Confirma la vinculación','Confirm pairing'],['Pulsa “Abrir pantalla” y confirma “Conectar esta pantalla”. Permanecerás en Training.','Choose “Open screen”, then confirm “Connect this screen”. You stay in Training.'],'.display-connect','display.paired'),surface:'display'},
  {...read('privacy',['Revisa lo que ve el cliente','Review what the customer sees'],['La pantalla muestra artículos y totales de ejemplo. No contiene permisos del cajero, salarios ni información administrativa.','The display shows sample items and totals. It contains no cashier permissions, wages or administrative information.'],'.display-sale'),surface:'display'}
 ]},
 {id:'builder',title:['Explorar el Builder','Explore the Builder'],description:['Practica la edición y las vistas del Builder sin publicar ni reemplazar borradores.','Practice editing and Builder views without publishing or replacing drafts.'],tab:'redesign',capability:'website',admin:true,mode:'practice',steps:[
  {...action('open',['Abre el Builder','Open the Builder'],['En Personalización, entra a la pestaña Página web y pulsa “Abrir editor de página”.','In Personalization, open the Website tab and choose “Open website editor”.'],'.wf-personalization-areas','navigation.changed',e=>e.detail?.tab==='redesign'),tab:'appearance'},
  action('name',['Cambia el nombre de ejemplo','Change the sample name'],['En el Builder de práctica, abre Negocio y cambia Business name · English.','In the practice Builder, open Business and change Business name · English.'],'[data-training="builder-business"]','ui.builder',e=>Boolean(e.detail?.business?.nameEn?.trim()&&e.detail.business.nameEn!=='Practice business')),
  action('preview',['Prueba una vista de dispositivo','Try a device view'],['Selecciona Mobile, Tablet o Desktop en la vista previa. En iPhone, abre primero Vista previa.','Choose Mobile, Tablet or Desktop in the preview. On iPhone, open Preview first.'],'.wf-live-panel','ui.builder-device'),
  read('publish',['Revisa antes de publicar','Review before publishing'],['El Builder de práctica no envía solicitudes ni publica páginas. Fuera de Training, revisa el diseño, el contenido y el plan antes de confirmar una publicación.','The practice Builder sends no requests and publishes no pages. Outside Training, review design, content and plan before confirming publication.'],'.wf-live-panel')
 ]},
 ...[
  ['customers','Conocer el listado de clientes','Understand the customer list','customers','customers','[data-training="customers"]','Los perfiles se crean a partir de la actividad del negocio. Training no carga nombres, emails ni historial de tus clientes reales.','Profiles come from business activity. Training does not load real customer names, emails or history.'],
  ['analytics','Interpretar los resultados','Understand business results','analytics','analytics','.ca-v3-metrics','Revisa el período, el estado de pago y la fuente de los importes. Estos resultados pertenecen exclusivamente al negocio de práctica.','Check the period, payment status and source of amounts. These results belong exclusively to the practice business.'],
  ['marketing','Entender promoción y reseñas','Understand promotion and reviews','marketing','marketing','.ca-v3-cards','Revisa las herramientas de promoción y las preferencias de reseñas. No se envían mensajes ni solicitudes de reseñas durante Training.','Review promotion tools and review preferences. Training sends no messages or review requests.'],
  ['share','Compartir la página','Share the website','share','share','.business-qr-details','Revisa dónde copiar el enlace, compartir y descargar el QR. En Training el enlace es ficticio y no se emite un QR público.','Find where to copy the link, share and download the QR. In Training the link is fictional and no public QR is issued.'],
  ['integrations','Preparar las conexiones','Prepare integrations','integrations','integrations','[data-training="sensitive-panel"]','Las conexiones de ChatGPT, Google Calendar y email requieren autorización oficial. Esta guía no abre OAuth, no conecta cuentas y no cambia permisos.','ChatGPT, Google Calendar and email connections require official authorization. This guide does not open OAuth, connect accounts or change permissions.'],
  ['security','Conocer la seguridad de mi cuenta','Understand account security','security','security','[data-training="sensitive-panel"]','Configura 2FA y credenciales desde Mi perfil → Seguridad cuando salgas de Training. Aquí no se solicitan contraseñas, códigos ni claves de recuperación.','Configure 2FA and credentials from My profile → Security after leaving Training. No passwords, codes or recovery keys are requested here.'],
  ['billing','Entender el plan de WebFactory','Understand the WebFactory plan','billing','billing','[data-training="sensitive-panel"]','Revisa el plan, su vigencia y el próximo cobro antes de cambiar una suscripción. Training no crea, renueva ni cancela suscripciones.','Check the plan, term and next charge before changing a subscription. Training does not create, renew or cancel subscriptions.']
 ].map(([id,es,en,tab,capability,target,instructionEs,instructionEn]):TrainingCourse=>({id,title:[es,en],description:[instructionEs,instructionEn],tab,capability,mode:'guide',steps:[read('review',[es,en],[instructionEs,instructionEn],target)]}))
]
export const trainingCourses:TrainingCourse[]=lessons.map(course=>course.tab==='overview'?course:{...course,steps:[...walk(course.id==='builder'?'appearance':course.tab),...course.steps]})
export function availableCourses(scope:TrainingScope):TrainingCourse[]{
 return trainingCourses.filter(course=>(course.id!=='orders-employee'||scope.role==='employee')&&(course.id!=='pos-cart'||scope.role==='employee'&&!scope.capabilities.includes('collect'))&&(course.id!=='pos'||scope.role!=='employee'||scope.capabilities.includes('collect'))&&(course.id!=='my-bookings'||scope.role==='employee')&&(course.capability==='security'||scope.capabilities.includes(course.capability))&&(course.id!=='kitchen'||posCapabilities({business:{category:scope.category}},scope.operations).kitchen)&&(!course.admin||['owner','admin'].includes(scope.role))&&(!course.accounting||['owner','admin'].includes(scope.role))&&(!['pos','pos-cart','display'].includes(course.id)||scope.operations?.cashierEnabled!==false)&&(course.id!=='display'||scope.operations?.displayEnabled===true))
}
export function acceptsStep(step:TrainingStep,event:PracticeEvent,runtime:PracticeRuntime){
 if(step.read)return event.name==='guide.acknowledged'&&event.detail?.stepId===step.id
 return event.name===step.event&&(!step.accept||step.accept(event,runtime))
}
export function courseForTab(tab:string,scope:TrainingScope){return availableCourses(scope).find(course=>course.tab===tab)?.id}
