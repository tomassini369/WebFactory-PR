import { crc32, deflateRawSync } from 'node:zlib';
import { fail } from './business-accounting.mjs';

const moneyKeys = [
  ['estimatedRevenueCents','Ingresos estimados','Estimated revenue'],
  ['operatingCents','Gastos operacionales','Operating expenses'],
  ['materialsCents','Materiales consumidos','Materials consumed'],
  ['salaryCents','Salarios y comisiones','Wages and commissions'],
  ['estimatedResultCents','Resultado estimado','Estimated result'],
  ['taxCents','Impuesto registrado','Recorded tax'],
  ['refundCents','Reembolsos','Refunds'],
  ['tipCents','Propinas','Tips'],
  ['purchaseCents','Compras de inventario','Inventory purchases']
];
function tooLarge(){throw fail('Choose a shorter reporting period. / Selecciona un período más corto.',413);}
const esc=value=>String(value).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const main='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const mime='application/vnd.openxmlformats-officedocument.spreadsheetml.';
// Small single-disk ZIP, only fixed ASCII package paths. Deflate and CRC use Node 22.
function archive(){
  let offset=0;
  const parts=[],directory=[];
  return {
    add(path,xml){
      const name=Buffer.from(path),data=Buffer.from(xml);
      if(data.length>24000000)tooLarge();
      const packed=deflateRawSync(data),head=Buffer.alloc(30);
      head.writeUInt32LE(0x04034b50);head.writeUInt16LE(20,4);head.writeUInt16LE(8,8);
      head.writeUInt16LE(33,12);head.writeUInt32LE(crc32(data),14);
      head.writeUInt32LE(packed.length,18);head.writeUInt32LE(data.length,22);
      head.writeUInt16LE(name.length,26);
      const entry=Buffer.alloc(46);
      entry.writeUInt32LE(0x02014b50);entry.writeUInt16LE(20,4);
      head.copy(entry,6,4);entry.writeUInt32LE(offset,42);
      parts.push(head,name,packed);directory.push(entry,name);
      offset+=head.length+name.length+packed.length;
      if(offset>4000000)tooLarge();
    },
    finish(){
      const end=Buffer.alloc(22),central=Buffer.concat(directory);
      end.writeUInt32LE(0x06054b50);end.writeUInt16LE(directory.length/2,8);end.writeUInt16LE(directory.length/2,10);
      end.writeUInt32LE(central.length,12);end.writeUInt32LE(offset,16);
      return Buffer.concat([...parts,central,end]);
    }
  };
}
function column(n){
  let name='';
  for(n++;n;n=Math.floor((n-1)/26))name=String.fromCharCode(65+(n-1)%26)+name;
  return name;
}
function sheet(rows){
  const fields=[...new Set(rows.flatMap(row=>Object.keys(row)))];
  const header=fields.map(k=>k.replace(/Cents$/,' USD'));
  const cell=(v,i,r)=>{
    const ref=column(i)+r;
    if(typeof v==='number'&&Number.isFinite(v))return '<c r="'+ref+'"><v>'+v+'</v></c>';
    if(v==null)return '';
    // Literal inline strings never become formulas or external links.
    return '<c r="'+ref+'" t="inlineStr"'+(r===1?' s="1"':'')+'><is><t xml:space="preserve">'+esc(v)+'</t></is></c>';
  };
  const elements=['<worksheet xmlns="'+main+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>'];
  header.forEach((k,i)=>elements.push('<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+Math.max(19,k.length+5)+'" customWidth="1"/>'));
  elements.push('</cols><sheetData><row r="1">'+header.map((v,i)=>cell(v,i,1)).join('')+'</row>');
  rows.forEach((row,n)=>{
    const cells=fields.map((k,i)=>{
      const v=row[k];
      return cell(k.endsWith('Cents')&&typeof v==='number'?v/100:v,i,n+2);
    });
    elements.push('<row r="'+(n+2)+'">'+cells.join('')+'</row>');
  });
  elements.push('</sheetData><autoFilter ref="A1:'+column(fields.length-1)+(rows.length+1)+'"/></worksheet>');
  return elements.join('');
}
export function accountingWorkbook(report,ledger,es){
  const files=archive();
  const tabs=[
    [es?'Resumen':'Summary',[{from:report.from,to:report.to,employeeId:report.employeeFilter,...report.summary}]],
    [es?'Ventas':'Sales',report.sales],[es?'Gastos':'Expenses',report.expenses],
    [es?'Inventario actual':'Current inventory',report.inventory],[es?'Empleados':'Employees',report.employees],
    [es?'Horas':'Work',report.work],[es?'Registro':'Ledger',report.entries],
    [es?'Tarifas':'Rates',ledger.entries.filter(e=>e.type==='rate'&&e.date<=report.to&&(!report.employeeFilter||report.employeeFilter===e.employeeId))]
  ].filter(([,rows])=>rows.length);
  const relationships=items=>'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
    items.map(([type,target],i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+rel+'/'+type+'" Target="'+target+'"/>').join('')+'</Relationships>';
  files.add('_rels/.rels',relationships([['officeDocument','xl/workbook.xml']]));
  const styles='<styleSheet xmlns="'+main+'"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0B1529"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFill="1" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  files.add('xl/styles.xml',styles);
  files.add('xl/workbook.xml','<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><sheets>'+tabs.map(([name],i)=>'<sheet name="'+name+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>');
  const parts=[['/xl/workbook.xml','sheet.main'],['/xl/styles.xml','styles']];
  const refs=tabs.map(([,rows],i)=>{
    const path='worksheets/sheet'+(i+1)+'.xml';
    files.add('xl/'+path,sheet(rows));parts.push(['/xl/'+path,'worksheet']);
    return ['worksheet',path];
  });
  files.add('xl/_rels/workbook.xml.rels',relationships([...refs,['styles','styles.xml']]));
  files.add('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+parts.map(([path,type])=>'<Override PartName="'+path+'" ContentType="'+mime+type+'+xml"/>').join('')+'</Types>');
  return files.finish();
}
export async function accountingPdf(report,es){
  const {PDFDocument,StandardFonts,rgb}=await import('pdf-lib');
  const doc=await PDFDocument.create(),regular=await doc.embedFont(StandardFonts.Helvetica),bold=await doc.embedFont(StandardFonts.HelveticaBold);
  const navy=rgb(.043,.082,.16),blue=rgb(.1,.33,.71),gray=rgb(.27,.34,.44);
  const page=doc.addPage([612,792]);
  function text(value,x,y,size=11,font=regular,color=navy,right=false){
    const width=font.widthOfTextAtSize(value,size);
    page.drawText(value,{x:right?x-width:x,y,size,font,color});
  }
  const dollars=v=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(v/100);
  page.drawRectangle({x:0,y:675,width:612,height:117,color:navy});
  text('WebFactory PR',46,751,12,bold,rgb(.65,.8,1));
  text(es?'Resumen financiero':'Financial overview',46,704,27,bold,rgb(1,1,1));
  text(report.from+'   /   '+report.to,46,638,13,bold,blue);
  text(es?'Importes en USD':'Amounts in USD',566,638,11,regular,gray,true);
  if(report.employeeFilter){
    const filter=report.employeeFilter;
    if(!/^[a-zA-Z0-9_-]{1,70}$/.test(filter))throw fail('Unsupported employee reference.');
    text((es?'Empleado  ':'Employee  ')+filter,46,612,9);
  }
  moneyKeys.forEach(([key,spanish,english],i)=>{
    const y=565-i*43;
    if(i===4)page.drawRectangle({x:36,y:y-13,width:540,height:38,color:rgb(.91,.95,1)});
    text(es?spanish:english,46,y,12,i===4?bold:regular);
    text(dollars(report.summary[key]),566,y,13,bold,i===4?blue:navy,true);
  });
  text(es?'Criterios del informe':'Report basis',46,155,12,bold,blue);
  const notes=es?['Los ingresos se estiman distribuyendo proporcionalmente los reembolsos.','Las compras de inventario se excluyen del resultado. El consumo se registra aparte.','El impuesto corresponde al importe registrado. Este resumen no es una planilla.']:
    ['Revenue uses a proportional estimate for refunds.','Inventory purchases are excluded from the result. Consumption is recorded separately.','Tax is the recorded amount. This summary is not a tax return.'];
  notes.forEach((v,i)=>text(v,46,133-i*17,10,regular,gray));
  text(es?'Informe privado del negocio':'Private business report',46,43,10,bold,gray);
  text(String(report.sales.length)+(es?' registros de venta':' sales records'),566,43,10,regular,gray,true);
  return doc.save();
}
