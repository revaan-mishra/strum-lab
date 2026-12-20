const fs = require("node:fs");
const vm = require("node:vm");
const c = vm.createContext({
  console: { ...console, warn: () => {} },
  element: () => {},
  performance: globalThis.performance,
});
for (const f of [
  "three.min.js",
  "models.js",
  "music.js",
  "charts.js",
  "guitar-motion.js",
])
  vm.runInContext(fs.readFileSync("web/" + f, "utf8"), c, { filename: f });
const measured = JSON.parse(
  vm.runInContext(
    `(() => {
 const neck={x:f=>30*(1-2**(-f/12)),z:s=>(2.5-s)*.41};
 const p=new GuitarMotion.Player(new THREE.Group(),new THREE.Group());
 const mesh=p.left.mesh, geo=mesh.geometry, pos=geo.attributes.position, ids=geo.index.array;
 const v=new THREE.Vector3(), q=new THREE.Vector3(), triangle=new THREE.Triangle();
 const ray=new THREE.Ray(new THREE.Vector3(),new THREE.Vector3(1,0,0));
 const vertices=Array.from({length:pos.count},()=>new THREE.Vector3());
 function evaluate(e){
  mesh.parent.updateMatrixWorld(true);mesh.skeleton.update();
  vertices.forEach((v,i)=>mesh.localToWorld(mesh.getVertexPosition(i,v)));
  const result=[];
  for(const n of e.notes.filter(n=>n.f)){
    const z=neck.z(n.s), y=.135, x0=neck.x(n.f-1), x1=neck.x(n.f);
    let gap=Infinity,crossings=0;
    ray.origin.set(x0,y,z);
    for(let i=0;i<ids.length;i+=3){
      const [a,b,c]=[vertices[ids[i]],vertices[ids[i+1]],vertices[ids[i+2]]];
      if(Math.min(a.z,b.z,c.z)>z+.38||Math.max(a.z,b.z,c.z)<z-.38||
         Math.min(a.y,b.y,c.y)>y+.38||Math.max(a.y,b.y,c.y)<y-.38||
         Math.min(a.x,b.x,c.x)>x1+.38||Math.max(a.x,b.x,c.x)<x0-.38) continue;
      triangle.set(a,b,c);
      if(ray.intersectTriangle(a,b,c,false,q) && q.x<=x1) crossings++;
      const xMin=Math.max(x0,Math.min(a.x,b.x,c.x)-.38);
      const xMax=Math.min(x1,Math.max(a.x,b.x,c.x)+.38);
      for(let x=xMin;x<=xMax;x+=.04)
        gap=Math.min(gap,triangle.closestPointToPoint(v.set(x,y,z),q).distanceTo(v));
    }
    result.push([n.s,n.f,Number(gap.toFixed(4)),crossings]);
  }
  return result;
 }
 const rows={};
 for(const token of ['Am','C','G','D','F','B','6:4','6:24','1:24']){
   const e=Songs.parse(token)[0];p.now=null;p.prepare(neck,e);p.move(1);
   rows[token]=evaluate(e);
 }
 const a=Songs.parse('Am')[0], b=Songs.parse('C')[0];
 p.now=null;p.prepare(neck,a);p.move(1);p.prepare(neck,b);
 rows.anchors=[];
 for(let i=0;i<=10;i++){
   p.move(i/10);
   rows.anchors.push(evaluate({notes:a.notes.filter(n=>n.s===2||n.s===4)}));
 }
 return JSON.stringify(rows);
})()`,
    c,
  ),
);
const { test } = require("node:test"),
  assert = require("node:assert/strict");
for (const [name, contacts] of Object.entries(measured)) {
  test(name + " — skin to string centerline", () => {
    const rows = name === "anchors" ? contacts.flat() : contacts;
    assert.ok(rows.length > 0);
    for (const [string, fret, distance] of rows) {
      assert.ok(
        distance < 0.06,
        `String ${6 - string}, fret ${fret}, gap ${distance}`,
      );
    }
  });
}
