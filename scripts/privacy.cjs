const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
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
 let data;
 if(/\.json\.gz$/i.test(e.name)){
   // Only curated, allowlisted catalog shards may be committed as compressed JSON.
   if(!/^web\/catalog\/(?:index|\d{2,3})\.json\.gz$/.test(file.replaceAll('\\','/'))){blocked.push(file);continue}
   try{data=zlib.gunzipSync(fs.readFileSync(file),{maxOutputLength:20*1024*1024}).toString('utf8');JSON.parse(data)}catch{blocked.push(file);continue}
   if(/\/(?:home|workspace|mnt|Volumes)\/|[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|(?:api[_-]?key|password|secret|access[_-]?token)\s*[:=]/i.test(data))blocked.push(file);
 }else data=fs.readFileSync(file,'utf8');
 if(/\/Users\/[^/\s]+\/|-----BEGIN [A-Z ]*PRIVATE KEY-----|github_pat_[a-zA-Z0-9_]{25,}|ghp_[a-zA-Z0-9]{30,}|globalThis\.(lessonMotion|guitarCapture)\s*=\s*\{"/.test(data))blocked.push(file)
 }}
walk('.');if(blocked.length){console.error(blocked);process.exitCode=1}else console.log('No blocked files, personal Mac paths or matched credential patterns.')
