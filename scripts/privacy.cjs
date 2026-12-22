const fs=require('node:fs'),path=require('node:path');
const blocked=[];
function walk(dir){
 for(const e of fs.readdirSync(dir,{withFileTypes:true})){
 if(['node_modules','.venv','.git','__pycache__'].includes(e.name))continue;
 const file=path.join(dir,e.name);
 if(e.isSymbolicLink()){blocked.push(file);continue}
 if(e.isDirectory()){if(/ - Strum Lab Import/i.test(e.name)) blocked.push(file); else walk(file);continue}
 if(/(^\.env|\.(mp[34]|wav|m4a|mov|pdf|strum|sqlite.*|blend\d*|csv|zip)$|^(performance|lesson-motion|config)\.js$)/i.test(e.name))blocked.push(file);
 if(/^Strum-Lab-(Corpus|Library).*\.json(\.gz)?$/i.test(e.name))blocked.push(file);
 if(file===path.join('scripts','privacy.cjs'))continue;
 const data=fs.readFileSync(file,'utf8');
 if(/\/Users\/[^/\s]+\/|-----BEGIN [A-Z ]*PRIVATE KEY-----|github_pat_[a-zA-Z0-9_]{25,}|ghp_[a-zA-Z0-9]{30,}|globalThis\.(lessonMotion|guitarCapture)\s*=\s*\{"/.test(data))blocked.push(file)
 }}
walk('.');if(blocked.length){console.error(blocked);process.exitCode=1}else console.log('No blocked files, personal Mac paths or matched credential patterns.')
