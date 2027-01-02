/** Looks a template can wear. A style changes how the page looks and moves, never what it does.
    cover: photo used until the business uploads its own.
    colors: primary (dark ground), accent (what you tap) and cream (ground of the windows). */
const music=Object.freeze(['sonido-vivo-artist','pulse-dj-services']);
const barber=['northline-barber'],food=['brisa-cocina','mesa-viva'],plumbing=['agua-clara-plumbing'];
const beauty=['aura-beauty'],salon=['bella-vita-salon'],wellness=['balance-wellness'];
const building=['solid-build-construction'],roofing=['sealpro-roofing'],electric=['volt-pro-electric'];
const cleaning=['fresh-home-cleaning'],yards=['verde-vivo-landscaping'],carwash=['aqua-shine-carwash'];
const garage=['motorlab-garage'],bodyshop=['precision-auto-body'],family=['manos-de-confianza-care'];
const shops=['luna-market'],advice=['summit-advisory'],realty=['isla-living'];
const makers=['atelier-nueve'],bars=['pour-house-bartending'],catering=['mesa-boricua-catering'],trucks=['sazon-en-ruedas'],tattoos=['tinta-norte'],gyms=['fuerza-local'],pets=['patitas-club'],photos=['luz-propia'],weddings=['dia-grande'],bakeries=['masa-y-miga'],tutors=['aula-clara'];
const style=(id,templates,es,en,photo,primary,accent,cream)=>Object.freeze({id,templates,es,en,cover:`/template-images/${photo}.jpg`,colors:Object.freeze({primary,accent,cream})});
export const pageStyles=Object.freeze([
  style('electronica',music,'Electrónica','Electronic',27676345,'#050806','#3dff8b','#0d1410'),
  style('pop',music,'Pop','Pop',18472967,'#8a0a4b','#ffe14a','#ffd3e8'),
  style('orquesta',music,'Orquesta','Orchestra',4750559,'#410c17','#e5c07b','#561420'),
  style('covers',music,'Banda de covers','Cover band',9419380,'#2a1a12','#b0281a','#fbf1da'),
  style('urbano',music,'Reggaetón urbano','Urban reggaeton',7971871,'#04100f','#ffe83d','#5fe0d6'),
  style('trap',music,'Trap','Trap',7955539,'#0a0c0f','#7fdcff','#14181d'),
  style('rock',music,'Rock / Metal','Rock / Metal',38714914,'#130c0a','#d42a18','#221613'),
  style('tropical',music,'Salsa y tropical','Salsa and tropical',11489333,'#0c4332','#b81f3a','#ffe3a0'),
  style('gala',music,'Gala de noche','Evening gala',38570125,'#17130e','#0b5c48','#fbf5ea'),
  style('neo',music,'Escena moderna','Modern stage',8044064,'#101b46','#ff6a3c','#d6e4ff'),
  style('poste',barber,'Barbería de barrio','Neighborhood barbershop',19664876,'#14304f','#c4202d','#fffaf0'),
  style('maquina',barber,'Barbería urbana','Urban barbershop',12464837,'#0b0d1c','#d9ff3f','#1a2abf'),
  style('navaja',barber,'Barbería de caballeros','Gentlemen’s barbershop',7697441,'#241813','#dda75a','#33231b'),
  style('platino',barber,'Estudio platino','Platinum studio',30547746,'#111215','#9c3c17','#f4f5f6'),
  style('linea',barber,'Corte moderno','Modern cut',29189825,'#1b1330','#ff5a2b','#ffffff'),
  style('fonda',food,'Fonda criolla','Local home cooking',29450678,'#1f3a30','#ffd02e','#a82b18'),
  style('costa',food,'Mar y costa','Seafood and coast',31495672,'#08394a','#ff5a36','#f4fbf9'),
  style('autor',food,'Mesa de autor','Fine dining',29259652,'#1b1713','#7d1430','#fffdf9'),
  style('perla',food,'Noche de perla','Pearl evening',8112891,'#2a1026','#f2b79a','#3d1a37'),
  style('fresco',food,'Cocina moderna','Modern kitchen',7282786,'#570f22','#1f3df0','#fff1f3'),
  style('agua',plumbing,'Agua clara','Clear water',5710332,'#07304a','#ff7a1a','#ffffff'),
  style('urgencia',plumbing,'Emergencias','Emergencies',18274115,'#15130c','#c8141c','#ffe884'),
  style('hogar',plumbing,'Antes y después','Before and after',4194851,'#12403c','#c93c22','#fffaf1'),
  style('flujo',plumbing,'Plomería moderna','Modern plumbing',709749,'#0d3b2e','#5b2ee5','#f0fff5'),
  style('marmol',plumbing,'Baños de mármol','Marble bathrooms',39135399,'#22272b','#84550f','#ffffff'),
  style('rocio',beauty,'Cuidado de la piel','Skin care',6417954,'#5b2415','#00635a','#fff1e6'),
  style('esmalte',beauty,'Uñas y esmalte','Nails and polish',6429663,'#2b0a4a','#c9143f','#f3e6ff'),
  style('mirada',beauty,'Cejas y maquillaje','Brows and makeup',39569860,'#4a0d1c','#b8102f','#f6f1c9'),
  style('oro',beauty,'Ritual dorado','Golden ritual',22619771,'#0b2a22','#eab04a','#123a30'),
  style('lumen',beauty,'Estética moderna','Modern aesthetics',5069494,'#141b3c','#1b2cff','#ffffff'),
  style('blower',salon,'Salón de barrio','Neighborhood salon',3065171,'#7d1138','#ffdc3d','#e2fbf4'),
  style('tinte',salon,'Color y mechas','Color and highlights',3356211,'#33105e','#ffb81c','#5d2b95'),
  style('rizos',salon,'Rizos y cabello natural','Curls and natural hair',27394840,'#43180b','#07574c','#ffe3c4'),
  style('seda',salon,'Salón de seda','Silk salon',10561323,'#141a33','#ec9a74','#1f2747'),
  style('geometra',salon,'Corte moderno','Modern cut',6503332,'#1f0d0a','#5a0fc8','#fff1ea'),
  style('loto',wellness,'Yoga','Yoga',3822625,'#56194a','#a3124f','#fff0d6'),
  style('piedras',wellness,'Masajes y spa','Massage and spa',19641816,'#2c4740','#ff9a5c','#304e45'),
  style('brisa',wellness,'Respiración y naturaleza','Breath and nature',8964902,'#21401a','#a83a0c','#f0f6d9'),
  style('onsen',wellness,'Santuario de agua','Water sanctuary',6667430,'#191c1b','#8fdcdf','#272b2a'),
  style('pulso',wellness,'Estudio moderno','Modern studio',6454139,'#06203a','#ffe14d','#dff2ff'),
  style('bloque',building,'Obra en bloque','Block building',32751450,'#23201c','#0a46c4','#eef0ee'),
  style('plano',building,'Remodelación','Remodeling',39775790,'#123780','#ffd23f','#123780'),
  style('grua',building,'Obra mayor','Large projects',5505125,'#1d1d1b','#b8260a','#fff3c4'),
  style('travertino',building,'Casas de autor','Signature homes',26859066,'#2b221a','#6b3f17','#f6f0e6'),
  style('modulo',building,'Arquitectura moderna','Modern architecture',13203194,'#10231f','#d23a08','#ffffff'),
  style('aguacero',roofing,'Filtraciones y lluvia','Leaks and rain',7851906,'#123f52','#ffc52e','#185268'),
  style('sellado',roofing,'Sellado de techo','Roof sealing',12558961,'#2b0d02','#0d2f7a','#ffe6d6'),
  style('teja',roofing,'Techos de teja','Tile roofs',12558900,'#47190b','#0b5a6e','#fff6e6'),
  style('cobre',roofing,'Techos de cobre','Copper roofs',12938114,'#3a1913','#f2a06b','#4b241c'),
  style('dron',roofing,'Inspección moderna','Modern inspection',5724030,'#15183d','#cf1650','#eaeffd'),
  style('bombilla',electric,'Electricista de casa','Home electrician',39805580,'#26215a','#ffd447','#332d70'),
  style('breaker',electric,'Paneles y breakers','Panels and breakers',27928762,'#2a363e','#ff8a47','#2f3d46'),
  style('chispa',electric,'Averías eléctricas','Electrical faults',9679179,'#2b060c','#ffe14a','#9a0f24'),
  style('candelabro',electric,'Iluminación de lujo','Luxury lighting',14613922,'#2b2130','#efcf94','#3a2e40'),
  style('domo',electric,'Casa inteligente','Smart home',34675222,'#2c0d30','#2637f0','#ffe9f0'),
  style('espuma',cleaning,'Limpieza del hogar','Home cleaning',20773076,'#0a2748','#c4124f','#ffffff'),
  style('esponja',cleaning,'Cocinas y baños','Kitchens and baths',6782431,'#17301f','#0e47b8','#fff5c4'),
  style('mudanza',cleaning,'Mudanzas','Moving',36777549,'#2a1608','#00564a','#f3dfc3'),
  style('lino',cleaning,'Casas de lujo','Luxury homes',4946758,'#2e2a25','#4b4f2c','#fbf8f2'),
  style('nitido',cleaning,'Limpieza moderna','Modern cleaning',10567498,'#111318','#5a28f0','#ffffff'),
  style('cesped',yards,'Recorte de grama','Lawn care',7174110,'#14532a','#ffdc3c','#17642a'),
  style('poda',yards,'Jardín y poda','Garden and pruning',40582859,'#173b26','#a8124f','#fff0f3'),
  style('hojas',yards,'Limpieza de patio','Yard cleanup',20805905,'#34130a','#0b5138','#ffe6bd'),
  style('cipres',yards,'Jardines de autor','Signature gardens',34845955,'#13291f','#dcb86e','#1d382b'),
  style('sendero',yards,'Paisajismo moderno','Modern landscaping',37788388,'#1d2520','#b83a0c','#f2f3ec'),
  style('rodillos',carwash,'Lavado express','Express wash',5233271,'#04203a','#b80d55','#d4f5ff'),
  style('brillo',carwash,'Detailing y pulido','Detailing and polish',37809581,'#a51812','#ffd21f','#a51812'),
  style('canon',carwash,'Lavado con espuma','Foam wash',6872161,'#3a1696','#ffe04a','#461cae'),
  style('charol',carwash,'Detailing de lujo','Luxury detailing',18320398,'#101216','#d9b987','#1b1e24'),
  style('tunel',carwash,'Lavado moderno','Modern wash',10029773,'#0b1a24','#0049e6','#ffffff'),
  style('tuerca',garage,'Taller de siempre','Everyday garage',6870313,'#14366f','#ffce2e','#174082'),
  style('freno',garage,'Gomas y frenos','Tires and brakes',8986177,'#1d0d03','#0f2f6b','#ffe3cf'),
  style('tablero',garage,'Diagnóstico','Diagnostics',6870309,'#14181a','#7dff8a','#1e2527'),
  style('faro',garage,'Autos clásicos','Classic cars',13990560,'#3a0c16','#e2bd84','#5b1a28'),
  style('bateria',garage,'Eléctricos e híbridos','Electric and hybrid',37576219,'#08201c','#00694b','#ffffff'),
  style('golpe',bodyshop,'Golpes y paneles','Dents and panels',2466274,'#15202a','#b3182a','#e6ebee'),
  style('spray',bodyshop,'Pintura de auto','Car painting',17992463,'#2b0315','#2a1bb0','#ffe0e9'),
  style('piezas',bodyshop,'Choques','Collision repair',33829851,'#09545a','#ffb23e','#09545a'),
  style('laca',bodyshop,'Restauración de lujo','Luxury restoration',4226151,'#231a33','#e8a98f','#31254a'),
  style('escaner',bodyshop,'Hojalatería moderna','Modern body shop',37519992,'#121212','#c81e1e','#ffffff'),
  style('cubos',family,'Cuido de niños','Child care',8504276,'#3a120a','#0b4aa8','#ffe6db'),
  style('album',family,'Compañía para mayores','Senior company',3768131,'#22301a','#8b2f1a','#eff5e6'),
  style('familia',family,'Apoyo a la familia','Family support',8307532,'#26154d','#a3154f','#f1ebff'),
  style('serenata',family,'Cuido privado de lujo','Luxury private care',39536569,'#1d2a4a','#e6c88f','#283759'),
  style('rutina',family,'Cuido moderno','Modern care',7551661,'#1b1a3a','#c02f0c','#ffffff'),
  style('percha',shops,'Boutique de ropa','Clothing boutique',8386652,'#3d2410','#8a1c4a','#fdefbf'),
  style('caja',shops,'Tenis y calle','Sneakers and street',40231621,'#121a02','#3a12c9','#dcf79b'),
  style('toldo',shops,'Regalos y hogar','Gifts and home',14723067,'#0c2538','#b5261e','#dff1f9'),
  style('joya',shops,'Joyería de lujo','Luxury jewelry',13595442,'#2d1a1c','#6d1230','#f7f0e9'),
  style('giro',shops,'Tienda moderna','Modern shop',32109641,'#1626c9','#fff04a','#1626c9'),
  style('grafica',advice,'Asesoría de negocios','Business advice',3183171,'#0b3a29','#ffc43d','#0b3a29'),
  style('sello',advice,'Contabilidad','Accounting',8296974,'#10291d','#2a3fa0','#f0f8f2'),
  style('paraguas',advice,'Seguros','Insurance',8441866,'#5c0d15','#ffd23f','#a81624'),
  style('balanza',advice,'Bufete de lujo','Luxury law firm',6077089,'#1c1a17','#c9a25e','#2a2722'),
  style('puntos',advice,'Consultoría moderna','Modern consulting',39204848,'#17113d','#4a1fd1','#f2f0ff'),
  style('llave',realty,'Casas para familias','Family homes',4258282,'#2a1a00','#0b4f5c','#ffe5ab'),
  style('rotulo',realty,'Casas del casco','Old town homes',18891904,'#08302b','#a8232f','#c9f0e9'),
  style('maleta',realty,'Casas de playa','Beach homes',3897529,'#09546f','#ffd66b','#09546f'),
  style('porton',realty,'Residencias de lujo','Luxury residences',20798291,'#23291f','#d2b679','#30382b'),
  style('torre',realty,'Apartamentos modernos','Modern apartments',13173863,'#141414','#0f3df0','#f6f4ef'),
  style('mecha',makers,'Velas','Candles',5760879,'#3b1412','#8f1f2f','#ffdccd'),
  style('torno',makers,'Cerámica','Pottery',4627307,'#214840','#ffb061','#214840'),
  style('brocha',makers,'Taller de pintura','Painting studio',29922793,'#5634cb','#ffe14d','#5634cb'),
  style('marco',makers,'Galería de lujo','Luxury gallery',41295573,'#2b2117','#6b4a12','#f9f4e9'),
  style('riso',makers,'Estudio moderno','Modern studio',5641903,'#12123b','#1d2f9e','#ffd0e6'),
  style('coctelera',bars,'Coctelería','Cocktails',14161989,'#032326','#7d1040','#bdeef0'),
  style('barra',bars,'Barra rodante','Rolling bar',15530629,'#2b1400','#0b5563','#ffe0ad'),
  style('coco',bars,'Barra tropical','Tropical bar',19034793,'#09553a','#ffd447','#09553a'),
  style('salon',bars,'Barra de lujo','Luxury bar',30133464,'#1d1420','#d9b466','#2c2030'),
  style('hielo',bars,'Barra moderna','Modern bar',8845008,'#06283d','#c41f5c','#eff8ff'),
  style('caldero',catering,'Comida criolla','Home cooking',29450678,'#2b0a02','#14483a','#ffc4a6'),
  style('plato',catering,'Picadera y fiestas','Party food',20807884,'#3a1a4a','#b01e6c','#fdf3b4'),
  style('brasa',catering,'Asado a la leña','Wood-fired',37924340,'#3a1a10','#ff9a3d','#4c2517'),
  style('campana',catering,'Cenas de lujo','Luxury dinners',38431749,'#10343a','#e0c48a','#1a444b'),
  style('puestos',catering,'Catering moderno','Modern catering',5638471,'#0d1b4c','#b81d4f','#e6ecff'),
  style('papel',trucks,'Hamburguesas','Burgers',19247573,'#c92a17','#ffd43a','#a81f0f'),
  style('taco',trucks,'Tacos','Tacos',8404792,'#1f3a14','#a8123c','#e4f5b4'),
  style('pincho',trucks,'Pinchos y frituras','Skewers and fritters',41504348,'#04202f','#8f1d0c','#d8f2ff'),
  style('marquesina',trucks,'Truck de lujo','Luxury truck',10296239,'#22240f','#e8c87a','#31341a'),
  style('ruta',trucks,'Truck moderno','Modern truck',6546181,'#31101f','#0a3f9e','#ffe9dd'),
  style('flash',tattoos,'Tatuaje tradicional','Traditional tattoo',2183132,'#1f3b2d','#a3121c','#f2c463'),
  style('trazo',tattoos,'Línea fina','Fine line',19596896,'#2a1c4a','#b01650','#e7dff7'),
  style('ola',tattoos,'Tatuaje japonés','Japanese tattoo',2134085,'#14496b','#ffb84a','#0f3b58'),
  style('relicario',tattoos,'Tatuaje de lujo','Luxury tattoo',7005799,'#3a0f1c','#eeb9a4','#4b1827'),
  style('calco',tattoos,'Tatuaje moderno','Modern tattoo',40444249,'#22243a','#c4002f','#d3d8e9'),
  style('discos',gyms,'Pesas','Weight training',13197535,'#1c2113','#b8290b','#c3cf82'),
  style('asalto',gyms,'Boxeo','Boxing',17279413,'#7c1526','#ffcb2e','#66101e'),
  style('cinta',gyms,'Clases y baile','Classes and dance',7927943,'#3a0c4e','#4a17b8','#ffb5a4'),
  style('sauna',gyms,'Club de lujo','Luxury club',36833355,'#5a3520','#1d5138','#eaefe5'),
  style('carril',gyms,'Gimnasio moderno','Modern gym',8820689,'#16335c','#cf350d','#ffffff'),
  style('lazo',pets,'Grooming','Grooming',3299900,'#6a1440','#0b6480','#ffe0ec'),
  style('correa',pets,'Paseos','Dog walking',40522715,'#0f3319','#b3230f','#93d79e'),
  style('gatera',pets,'Solo gatos','Cats only',3389528,'#1f58c4','#ffd046','#1a4cac'),
  style('corona',pets,'Mascotas de lujo','Luxury pet care',14653221,'#2d3352','#f4c4d6','#3a4167'),
  style('huella',pets,'Cuido moderno','Modern pet care',14730846,'#0c3f2c','#c81e5f','#defae7'),
  style('instante',photos,'Fotos al instante','Instant photos',3228710,'#1c3a48','#c2340f','#fff4e0'),
  style('carrete',photos,'Foto en película','Film photography',5638414,'#2b1a10','#173f8f','#eda462'),
  style('ciclorama',photos,'Foto de producto','Product photography',7796587,'#2d1c52','#6b2bb5','#fbe680'),
  style('paspartu',photos,'Fotografía de lujo','Luxury photography',36400136,'#123c34','#e6b96a','#1a4b41'),
  style('diafragma',photos,'Fotografía moderna','Modern photography',30220174,'#24224f','#d42a18','#ebebfc'),
  style('sobre',weddings,'Bodas','Weddings',28390404,'#25341c','#8a2f4f','#dbe6cc'),
  style('vals',weddings,'Quinceañeros','Quinceañeras',20017824,'#5a1236','#7a1fa0','#f8c3d2'),
  style('globos',weddings,'Cumpleaños','Birthdays',16220886,'#04312b','#b3135a','#86d8cd'),
  style('velo',weddings,'Bodas de lujo','Luxury weddings',19433786,'#4b3557','#7d4a1e','#f7f3f8'),
  style('pista',weddings,'Eventos modernos','Modern events',34381223,'#2a1468','#ffd93b','#381d85'),
  style('hogaza',bakeries,'Panadería artesanal','Artisan bread',6608542,'#4f2a12','#a82412','#fad88f'),
  style('bizcocho',bakeries,'Bizcochos','Cakes',33038515,'#4a1522','#0f5f6b','#fcd2c6'),
  style('dona',bakeries,'Donas','Donuts',4686960,'#5b2b17','#ff9ac2','#6f3a22'),
  style('estuche',bakeries,'Repostería de lujo','Luxury pastry',32706245,'#43203f','#e9c27c','#552c50'),
  style('tostada',bakeries,'Panadería moderna','Modern bakery',30471825,'#2f3a12','#1b3fb0','#ecf1c4'),
  style('abaco',tutors,'Escuela elemental','Elementary school',35745334,'#33200a','#b81f58','#ffe08a'),
  style('compas',tutors,'Matemáticas y ciencias','Math and science',6325985,'#122a66','#ffd23f','#1c42a3'),
  style('bocadillo',tutors,'Idiomas','Languages',5225313,'#3a1408','#5b1fa6','#ffb684'),
  style('ateneo',tutors,'Tutoría de lujo','Luxury tutoring',9572726,'#4a1620','#e3bf7d','#5c1f2b'),
  style('repaso',tutors,'Tutoría moderna','Modern tutoring',6238114,'#0d3b33','#c92c0c','#d2f7e2'),
]);
const firstStyle=Object.freeze({'sonido-vivo-artist':'urbano','pulse-dj-services':'electronica','northline-barber':'poste','brisa-cocina':'costa','mesa-viva':'fonda','agua-clara-plumbing':'agua','aura-beauty':'rocio','bella-vita-salon':'blower','balance-wellness':'loto','solid-build-construction':'bloque','sealpro-roofing':'aguacero','volt-pro-electric':'bombilla','fresh-home-cleaning':'espuma','verde-vivo-landscaping':'cesped','aqua-shine-carwash':'rodillos','motorlab-garage':'tuerca','precision-auto-body':'golpe','manos-de-confianza-care':'cubos','luna-market':'percha','summit-advisory':'grafica','isla-living':'llave','atelier-nueve':'mecha','pour-house-bartending':'coctelera','mesa-boricua-catering':'caldero','sazon-en-ruedas':'papel','tinta-norte':'flash','fuerza-local':'discos','patitas-club':'lazo','luz-propia':'instante','dia-grande':'sobre','masa-y-miga':'hogaza','aula-clara':'abaco'});
/** Styles of artists and DJs: their cover is a music player. */
export const isMusicStyle=id=>pageStyles.some(entry=>entry.id===id&&entry.templates===pageStyles[0].templates);
/** Styles of places that serve food: the cover takes orders, also from the table whose QR was scanned. */
export const isFoodStyle=id=>pageStyles.some(entry=>entry.id===id&&(entry.templates===food||entry.templates===trucks||entry.templates===bakeries));
/** Trades whose page is also set out their own way under the cover. */
export const tradeBody=id=>{const templates=pageStyles.find(entry=>entry.id===id)?.templates;return templates===barber?'barber':templates===bakeries?'bakery':templates===plumbing?'plumbing':undefined};
export const pageStylesFor=templateSlug=>pageStyles.filter(entry=>entry.templates.includes(templateSlug));
/** The style shown first in the gallery. Pages already made keep the classic look until their owner picks one. */
export const defaultPageStyle=templateSlug=>firstStyle[templateSlug]||'';
/** A known style of this template, or '' for its classic look. */
export const normalizePageStyle=(value,templateSlug)=>pageStylesFor(templateSlug).some(entry=>entry.id===value)?value:'';
export const pageStyle=(value,templateSlug)=>pageStylesFor(templateSlug).find(entry=>entry.id===value);
/** The design with a valid style, or without the field. */
export function withPageStyle(design,value=design?.pageStyle){
  const {pageStyle:_old,...rest}=design||{},id=normalizePageStyle(value,rest.templateSlug);
  return id?{...rest,pageStyle:id}:rest;
}
export const describePageStyles=()=>pageStyles.map(entry=>`${entry.id} (${entry.en}; only for ${entry.templates.join(' or ')})`).join(', ');
/** The style of a draft after Factory AI proposes a design: its own choice, the first one of a new template, or the current one. */
export function proposedPageStyle(current,design){
  const slug=design.templateSlug??current.templateSlug,changed=slug!==current.templateSlug;
  return normalizePageStyle(design.pageStyle??(changed?defaultPageStyle(slug):current.pageStyle),slug);
}
