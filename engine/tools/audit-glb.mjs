import {readFileSync,readdirSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {auditCharacterGlb} from '../index.mjs';
const input=process.argv[2];
if(!input){console.error('Usage: node engine/tools/audit-glb.mjs <file.glb|directory>');process.exit(2);}
const paths=statSync(input).isDirectory()?readdirSync(input).filter(p=>p.toLowerCase().endsWith('.glb')).map(p=>join(input,p)):[input];
const reports=paths.map(file=>{try{return {file,...auditCharacterGlb(readFileSync(file))};}catch(error){return {file,qualified:false,error:error.message};}});
console.log(JSON.stringify(reports,null,2));
if(!reports.length||reports.some(r=>!r.qualified))process.exitCode=1;
