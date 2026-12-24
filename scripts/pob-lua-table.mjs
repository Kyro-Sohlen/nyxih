export function parseLuaValue(text) {
  let i = 0;
  const n = text.length;
  function ws(){ for(;;){ while(i<n && /[\s]/.test(text[i])) i++; if(text[i]==='-'&&text[i+1]==='-'){ const nl=text.indexOf('\n',i); i=nl<0?n:nl+1; } else break; } }
  function str(){ i++; let out=''; while(i<n){ const c=text[i++]; if(c==='\\'){ const e=text[i++]; if(e==='n')out+='\n'; else if(e==='t')out+='\t'; else if(e==='r')out+='\r'; else out+=e; } else if(c==='"') break; else out+=c; } return out; }
  function val(){ ws(); const c=text[i]; if(c==='{') return tbl(); if(c==='"') return str(); const m=/^-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(text.slice(i)); if(m){i+=m[0].length;return Number(m[0]);} const t=/^(true|false|nil)\b/.exec(text.slice(i)); if(t){i+=t[0].length;return t[1]==='true'?true:t[1]==='false'?false:null;} throw new Error('bad value at '+i+' '+JSON.stringify(text.slice(i,i+40))); }
  function tbl(){ i++; const arr=[]; const obj=Object.create(null); let hasKeys=false; ws(); while(text[i]!=='}'){ if(text[i]==='['){ i++; ws(); let key = text[i]==='"' ? str() : Number((/^-?\d+/.exec(text.slice(i))||[''])[0]); if(typeof key==='number') i += String(key).length; ws(); if(text[i]!==']') throw Error('no ]'); i++; ws(); if(text[i]!=='=') throw Error('no ='); i++; const v=val(); obj[key]=v; hasKeys=true; } else { arr.push(val()); } ws(); if(text[i]===','||text[i]===';'){i++;ws();} else if(text[i]!=='}') throw Error('bad sep '+i+' '+JSON.stringify(text.slice(i,i+40))); } i++; if(hasKeys && arr.length===0) return obj; if(hasKeys){ arr.__named=obj; return arr; } return arr; }
  ws(); if(text.startsWith('return',i)) i+=6; const out=val(); return out;
}

