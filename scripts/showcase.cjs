const {chromium}=require('playwright'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url'),path=require('node:path');
(async()=>{const b=await chromium.launch({...(process.env.BUNDLED_BROWSER?{}:{channel:'chrome'}),args:['--enable-unsafe-swiftshader']});try{
for(const [title,key,count] of [['House of the Rising Sun','house',4],['Ode to Joy','ode',10]]){
const p=await b.newPage({viewport:{width:980,height:980},reducedMotion:'reduce'});p.setDefaultTimeout(9000)
await p.goto(pathToFileURL(path.resolve('web/index.html')).href)
await p.getByText('Songs',{exact:true}).first().click()
await p.locator('button.entry').filter({hasText:title}).first().click()
await p.getByRole('button',{name:'Hands',exact:true}).click()
await p.waitForTimeout(450)
await p.getByRole('button',{name:'Play',exact:true}).click()
for(let i=0;i<count;i++){
await p.waitForSelector('#tab'+i+'[aria-current=step]')
await p.waitForTimeout(100)
console.log(key,i,await p.locator('#stringGuide').getAttribute('aria-label'))
await p.locator(key==='house'?'.stage':'.tabs').screenshot({path:'node_modules/.showcase/'+key+i+'.png'})
}
await p.getByRole('button',{name:'Pause',exact:true}).click()
if(key==='house'){await p.getByText('Today',{exact:true}).first().click();await p.locator('.hero').screenshot({path:'docs/today.png'})}
await p.close()
}
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1})
