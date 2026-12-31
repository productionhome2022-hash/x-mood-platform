// Presentation only. Authorization is enforced by the server on every operation.
export function roleName(kind){
 return ({owner:'Super Owner',member:'Member',guest:'Guest'})[kind]||'';
}
export function canOpenOwner(a){
 return a?.kind==='owner' && Number(a.personalId)===1;
}
export function profileRows(a,email){
 const p=a?.profile&&typeof a.profile==='object'?a.profile:{};
 const rows=[['Personal ID',Number.isSafeInteger(Number(a?.personalId))&&Number(a.personalId)>0?String(a.personalId).padStart(3,'0'):''],
  ['Role',roleName(a?.kind)],['Email',email||'']];
 for(const [key,label] of [['fullName','Full name'],['username','Username'],['country','Country'],['region','Region'],['profession','Profession'],['bio','Bio'],['interests','Interests'],['goals','Goals']]){
  const value=p[key];if(typeof value==='string'&&value.trim())rows.push([label,value]);
  else if(Array.isArray(value))rows.push([label,value.filter(x=>typeof x==='string').join(', ')]);
 }
 return rows.filter(([,v])=>v);
}
