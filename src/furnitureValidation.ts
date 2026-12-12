export function positiveMetres(value:string,label:string){
  const parsed=Number(value);
  if(!value.trim()||!Number.isFinite(parsed)||parsed<=0||parsed>10000)throw new Error(`${label} must be between 0 and 10,000 cm.`);
  return parsed/100;
}

export function productUrl(value:string){
  if(!value.trim())return null;
  let url:URL;
  try{url=new URL(value)}catch{throw new Error('Enter a valid product URL including https://.')}
  if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw new Error('Product links must be HTTP(S) URLs without credentials.');
  return url.href;
}
