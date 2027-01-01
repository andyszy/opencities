// From the repository root after npm install (Node 24+):
//   python3 examples/hdr-glints/plate.py   (optional HDR10 source; needs imageio-ffmpeg)
//   node examples/hdr-glints/server.mjs
// Open http://127.0.0.1:38428 or use an authenticated HTTPS forward on a phone.
import {createServer} from 'node:http';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {gzipSync} from 'node:zlib';
import {cut} from '../../packages/opencities/src/engine/squares.ts';
import data from '../../places/us/chicago/scene.json' with {type:'json'};
import place from '../../places/us/chicago/place.json' with {type:'json'};
import look from '../../places/us/chicago/style.json' with {type:'json'};
const root=new URL('../../',import.meta.url);
const output=new URL('.cache/hdr-glints/',root);
const diagnostic=process.env.DIAG==='1';
if(diagnostic)mkdirSync(output,{recursive:true});
const port=diagnostic?38427:Number(process.env.PORT||38428);
const {base,spots,rows}=cut(data,place.center);
const tiles=spots.filter(({box:[w,s,e,n]})=>w<1100&&e>-900&&s<360&&n>-1200).map(spot=>[spot,rows.get(spot.key)]);
const focus=data.models.findIndex(m=>m.name==='stregis');
if(!tiles.some(([,row])=>row.m?.some(([id])=>id===focus)))throw Error('St. Regis missing');
const city=Buffer.from(JSON.stringify({base,tiles,look,center:place.center,focus}));
const cache=new Map();
function asset(path){
  if(cache.has(path))return cache.get(path);
  let data,mime='text/javascript; charset=utf-8';
  if(path==='/city'){data=city;mime='application/json'}
  else if(path==='/camera-only.mjs')data=Buffer.from('import {Group} from "three";export async function loadAvatar(){return {group:new Group(),jets:new Group()}}');
  else if(path==='/'){data=readFileSync(new URL('index.html',import.meta.url));mime='text/html; charset=utf-8'}
  else if(path==='/glint.mjs')data=readFileSync(new URL('glint.mjs',import.meta.url));
  else if(path==='/plate.mp4'){
    const plate=new URL('plate.mp4',output);
    if(!existsSync(plate))return;
    data=readFileSync(plate);mime='video/mp4';
  }
  else if(['/LICENSE','/DATA-LICENSE.md','/node_modules/three/LICENSE'].includes(path)){
    data=readFileSync(new URL('.'+path,root));mime='text/plain; charset=utf-8';
  }else if(/^\/(packages\/opencities\/src\/engine\/[\w/-]+\.(ts|mjs|webp)|node_modules\/three\/(build|examples\/jsm)\/[\w/.-]+\.js)$/.test(path)&&!path.includes('..')){
    data=readFileSync(new URL('.'+path,root));
    if(path.endsWith('.ts'))data=Buffer.from(stripTypeScriptTypes(data.toString()));
    if(path.endsWith('.webp'))mime='image/webp';
  }else return;
  const item={data,mime,gzip:data.length>900&&!mime.startsWith('video')&&!mime.startsWith('image')?gzipSync(data):null};
  if(!diagnostic||path.startsWith('/packages/')||path.startsWith('/node_modules/'))cache.set(path,item);
  return item;
}
createServer(async(req,res)=>{
  const path=req.url.split('?')[0];
  if(diagnostic&&req.method==='POST'&&req.headers.origin===`http://127.0.0.1:${port}`&&['/report','/frame'].includes(path)){
    const chunks=[];let total=0;
    for await(const chunk of req){
      if((total+=chunk.length)>2000000)return res.writeHead(413).end();
      chunks.push(chunk);
    }
    const b=Buffer.concat(chunks);
    if(path==='/frame')writeFileSync(new URL('glint.jpg',output),b);
    else{writeFileSync(new URL('bench.json',output),b);console.log(b.toString().slice(0,1500))}
    return res.writeHead(204).end();
  }
  if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
  if(path==='/favicon.ico')return res.writeHead(204).end();
  try{
    const item=asset(path);
    if(!item)return res.writeHead(404).end();
    let data=item.data;
    res.setHeader('Cache-Control',diagnostic?'no-store':'private, max-age=600');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Content-Type',item.mime);
    if(path==='/plate.mp4'){
      res.setHeader('Accept-Ranges','bytes');
      if(req.headers.range){
        const m=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
        const a=m&&m[1]?Number(m[1]):Math.max(0,data.length-Number(m?.[2]));
        const b=m&&m[1]&&m[2]?Math.min(data.length-1,Number(m[2])):data.length-1;
        if(!m||a>b)return res.writeHead(416,{'Content-Range':'bytes */'+data.length}).end();
        res.statusCode=206;res.setHeader('Content-Range',`bytes ${a}-${b}/${data.length}`);data=data.subarray(a,b+1);
      }
    }else if(item.gzip&&/\bgzip\b/.test(req.headers['accept-encoding'])){
      data=item.gzip;res.setHeader('Content-Encoding','gzip');res.setHeader('Vary','Accept-Encoding');
    }
    res.setHeader('Content-Length',data.length);res.end(req.method==='HEAD'?undefined:data);
  }catch(e){console.error(path,e.message);res.writeHead(500).end()}
}).listen(port,'127.0.0.1',()=>console.log('Glass lab',port,tiles.length,'tiles',gzipSync(city).length,'compressed scene bytes'));
