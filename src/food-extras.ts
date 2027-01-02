import type {ModifierGroup} from '../shared/modifiers.mjs'
import type {TemplateConfig} from './templateData'

// What a guest can change in the sample dishes, with the same rules a published business uses.
// Each line is one group: `! ` must be answered with one choice, `- ` leaves ingredients out, `+ ` adds paid extras, `? ` is one optional choice.
// Options are "Spanish/English" and a price when they cost more.
const side='! Acompañante/Side: Arroz blanco/White rice, Ensalada/Salad, Tostones/Tostones 2, Mofongo/Mofongo 3',
 doneness='! Término de la carne/How it is cooked: Término medio/Medium, Tres cuartos/Medium well, Bien cocida/Well done',
 burger=[doneness,'- Sin queso/No cheese, Sin lechuga/No lettuce, Sin salsa/No sauce','+ Queso extra/Extra cheese 1, Tocineta/Bacon 2, Aguacate/Avocado 1.5'],
 fries=['- Sin queso/No cheese, Sin tocineta/No bacon','+ Queso extra/Extra cheese 1, Jalapeños/Jalapeños 0.75'],
 cold=['? Hielo/Ice: Poco hielo/Light ice, Sin hielo/No ice','? Dulzor/Sweetness: Menos azúcar/Less sugar, Sin azúcar/No sugar'],
 tacos=['! Tortilla/Tortilla: Maíz/Corn, Harina/Flour','- Sin cebolla/No onion, Sin picante/Not spicy','+ Queso/Cheese 1, Guacamole/Guacamole 1.5, Carne extra/Extra meat 2.5'],
 milk='! Leche del café/Milk for the coffee: Leche regular/Regular milk, Sin lactosa/Lactose free, Avena/Oat 0.75, Café negro/Black coffee',
 coffee=[milk,'? Azúcar/Sugar: Poca azúcar/Little sugar, Sin azúcar/No sugar'],
 loaf=['! Corte/Cut: Entera/Whole, Rebanada/Sliced','+ Mantequilla de la casa/House butter 2, Mermelada/Jam 3'],
 cake=['! Relleno/Filling: Crema/Cream, Guayaba/Guava, Chocolate/Chocolate','- Sin nueces/No nuts, Sin fruta encima/No fruit on top','+ Mensaje escrito/Written message 3, Velas/Candles 2'],
 croissants=['! Cómo los quieres/How you want them: Seis de mantequilla/Six butter, Mitad de chocolate/Half chocolate 2','+ Mermelada/Jam 3, Caja de regalo/Gift box 2'],
 donuts=['! Glaseado/Glaze: Surtido/Assorted, Vainilla/Vanilla, Chocolate/Chocolate','- Sin nueces/No nuts, Sin grageas/No sprinkles'],
 dessert=['- Sin crema/No cream, Sin fruta/No fruit','+ Helado de vainilla/Vanilla ice cream 2.5, Crema extra/Extra cream 1'],
 stew=['- Sin cebolla/No onion, Sin pimientos/No peppers, Sin cilantro/No cilantro','+ Amarillos/Sweet plantains 2, Aguacate/Avocado 1.5, Huevo frito/Fried egg 1.5'],
 shrimp='+ Camarones extra/Extra shrimp 5, Salsa de la casa/House sauce 0.75',
 scallops=['- Sin caviar/No caviar, Sin aceite de hierbas/No herb oil','+ Una vieira más/One more scallop 6'],
 bowl=['- Sin cebolla/No onion, Sin zanahoria/No carrot, Sin aderezo/No dressing','+ Pollo/Chicken 4, Camarones/Shrimp 5, Aguacate/Avocado 1.5']
const menus:Record<string,string[][]>={
 'brisa-cocina':[['! Acompañante/Side: Papas fritas/Fries, Ensalada/Salad, Tostones/Tostones 2','- Sin salsa/No sauce, Sin picante/Not spicy','+ Salsa de la casa/House sauce 0.75, Queso/Cheese 1'],bowl,dessert],
 'mesa-viva':[['! Masa/Crust: Fina/Thin, Tradicional/Traditional, Sin gluten/Gluten free 2','- Sin albahaca/No basil, Sin ajo/No garlic','+ Queso extra/Extra cheese 2, Pepperoni/Pepperoni 2, Setas/Mushrooms 1.5'],['- Sin wasabi/No wasabi, Sin soya/No soy sauce','+ Jengibre extra/Extra ginger 0.5, Dos piezas más/Two more pieces 4'],burger],
 fonda:[[side,'- Sin ajo/No garlic, Sin salsa/No gravy','+ Amarillos extra/Extra plantains 2, Aguacate/Avocado 1.5'],stew,['- Sin cilantro/No cilantro, Sin tocino/No bacon','+ Huevo frito/Fried egg 1.5, Aguacate/Avocado 1.5']],
 costa:[[side,'- Sin ajo/No garlic, Sin limón/No lemon',shrimp],['- Sin cebolla/No onion, Sin cilantro/No cilantro, Sin picante/Not spicy','+ Tostones/Tostones 3, Aguacate/Avocado 1.5'],[side,'- Sin pimienta/No pepper, Sin limón/No lemon','+ Mojo isleño/Island sauce 1.5']],
 autor:[['- Sin hierbas frescas/No fresh herbs, Sin lácteos/No dairy','+ Pan de la casa/House bread 3'],[doneness,'- Sin salsa/No sauce, Sin ajo/No garlic','+ Vegetales asados/Roasted vegetables 5'],dessert],
 perla:[scallops,['- Sin setas/No mushrooms, Sin aceite de hierbas/No herb oil','+ Una vieira más/One more scallop 6, Caviar/Caviar 12'],['- Sin cebollín/No chives','+ Pan tostado/Toast 3, Crema fresca/Crème fraîche 2']],
 fresco:[bowl,['! Tortilla/Tortilla: Maíz/Corn, Harina/Flour','- Sin repollo/No cabbage, Sin crema/No cream, Sin picante/Not spicy',shrimp],dessert],
 'sazon-en-ruedas':[burger,tacos,fries,cold],
 papel:[burger,[doneness,'- Sin queso/No cheese, Sin tocineta/No bacon, Sin salsa/No sauce','+ Otra carne/Another patty 3, Queso extra/Extra cheese 1'],fries,cold],
 taco:[tacos,tacos,['- Sin vegetales/No vegetables, Sin picante/Not spicy','+ Pollo/Chicken 2.5, Guacamole/Guacamole 1.5'],cold],
 pincho:[['! Salsa/Sauce: BBQ/BBQ, Ajo/Garlic, Sin salsa/No sauce','- Sin pan/No bread','+ Tostones/Tostones 3, Otro pincho/Another skewer 5'],['! Relleno/Filling: Carne/Beef, Pollo/Chicken, Queso/Cheese','- Sin salsa/No sauce','+ Salsa extra/Extra sauce 0.75'],['! Relleno/Filling: Jamón/Ham, Pollo/Chicken, Bacalao/Cod 1','+ Salsa extra/Extra sauce 0.75'],['? Cómo lo quieres/How you want it: Con hielo/With ice, Aparte la pulpa/Pulp on the side']],
 marquesina:[[doneness,'- Sin tocineta/No bacon, Sin queso/No cheese','+ Trufa/Truffle 4, Queso extra/Extra cheese 1.5'],['- Sin mantequilla/No butter, Sin mayonesa/No mayo','+ Langosta extra/Extra lobster 8'],['- Sin trufa/No truffle, Sin alioli/No aioli','+ Parmesano/Parmesan 1.5'],['? Cómo la quieres/How you want it: Con limón/With lemon, Sin hielo/No ice']],
 ruta:[['- Sin pimientos/No peppers, Sin cebolla/No onion, Sin picante/Not spicy','+ Pollo extra/Extra chicken 3, Huevo/Egg 1.5'],['- Sin cebollín/No scallions, Sin picante/Not spicy','+ Otro bao/Another bao 5'],['- Sin huevo/No egg, Sin alga/No seaweed, Sin aguacate/No avocado','+ Costilla/Rib 4, Aguacate extra/Extra avocado 1.5'],['- Sin perlas/No pearls, Sin limón/No lemon','? Dulzor/Sweetness: Menos azúcar/Less sugar, Sin azúcar/No sugar']],
 'masa-y-miga':[loaf,cake,donuts,coffee],hogaza:[loaf,cake,croissants,coffee],
 bizcocho:[loaf,cake,['! Sabor/Flavor: Vainilla/Vanilla, Chocolate/Chocolate, Surtidos/Assorted','- Sin crema/No cream, Sin grageas/No sprinkles','+ Velas/Candles 2'],coffee],
 dona:[['! Glaseado/Glaze: Una de cada uno/One of each, Las dos de fresa/Both strawberry, Las dos de vainilla/Both vanilla','- Sin grageas/No sprinkles'],cake,donuts,coffee],
 estuche:[['- Sin mora/No blackberry, Sin grosella/No currant','+ Crema extra/Extra cream 1.5'],['! Presentación/Presentation: Entera/Whole, Cortada/Sliced','- Sin lavanda/No lavender','+ Mensaje escrito/Written message 3'],['! Sabores/Flavors: Seis surtidos/Six assorted, Solo frutas/Fruit only, Solo chocolate/Chocolate only','+ Tarjeta escrita/Written card 2'],coffee],
 tostada:[loaf,cake,croissants,[milk,'- Sin huevo/No egg, Sin aguacate/No avocado','+ Huevo extra/Extra egg 1.5, Salmón/Salmon 4']]}

const named={'-':['Quitar ingredientes','Leave out'],'+':['Añadir extras','Add extras']} as Record<string,string[]>
const group=(line:string,id:string):ModifierGroup=>{
 const kind=line[0],[title,list]=kind in named?[named[kind].join('/'),line.slice(2)]:line.slice(2).split(': '),[nameEs,nameEn]=title.split('/')
 const options=list.split(', ').map((text,i)=>{const [,es,en,price]=/^(.+?)\/(.+?)(?: ([\d.]+))?$/.exec(text)!;return {id:id+'-'+i,nameEs:es,nameEn:en,price:Number(price||0)}})
 const single=kind==='!'||kind==='?'
 return {id,nameEs,nameEn,min:kind==='!'?1:0,max:single?1:0,options}
}
/** The sample menu with its choices; pages that sell no food stay the same. */
export function withFoodExtras(config:TemplateConfig,style:string):TemplateConfig{
 const menu=style?menus[style]:menus[config.slug]
 if(!menu)return config
 let at=0
 return {...config,items:config.items.map(item=>{if(item.appointment)return item;const lines=menu[at++];return lines?{...item,modifiers:lines.map((line,i)=>group(line,[style||config.slug,item.id,i].join('-')))}:item})}
}
