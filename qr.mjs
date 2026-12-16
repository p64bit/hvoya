// Zero-dependency ISO/IEC 18004 QR Code encoder (Byte mode, ECC Level L, v1..18).
const EXP=new Uint8Array(512), LOG=new Uint8Array(256)
{let x=1;for(let i=0;i<255;i++){EXP[i]=x;LOG[x]=i;x<<=1;if(x&256)x^=285}for(let i=255;i<512;i++)EXP[i]=EXP[i-255]}
const mul=(a,b)=>a&&b?EXP[LOG[a]+LOG[b]]:0
function rsGen(deg){
  let p=[1]
  for(let i=0;i<deg;i++){
    const next=new Array(p.length+1).fill(0)
    for(let j=0;j<p.length;j++){next[j]^=p[j];next[j+1]^=mul(p[j],EXP[i])}
    p=next
  }
  return p
}
function rsRem(data,deg){
  const gen=rsGen(deg), rem=new Uint8Array(deg)
  for(const b of data){
    const f=b^rem[0]
    rem.copyWithin(0,1);rem[deg-1]=0
    if(f)for(let i=0;i<deg;i++)rem[i]^=mul(gen[i+1],f)
  }
  return rem
}

const VER=[
  null,
  [26,7,1,19,0,0],
  [44,10,1,34,0,0],
  [70,15,1,55,0,0],
  [100,20,1,80,0,0],
  [134,26,1,108,0,0],
  [172,18,2,68,0,0],
  [196,20,2,78,0,0],
  [242,24,2,97,0,0],
  [292,30,2,116,0,0],
  [346,18,2,68,2,69],
  [404,20,4,81,0,0],
  [466,24,2,92,2,93],
  [532,26,4,107,0,0],
  [581,30,3,115,1,116],
  [655,22,5,87,1,88],
  [733,24,5,98,1,99],
  [815,28,1,107,5,108],
  [901,30,5,120,1,121]
]
const ALIGN=[
  null,[],[6,18],[6,22],[6,26],[6,30],[6,34],
  [6,22,38],[6,24,42],[6,26,46],[6,28,50],[6,30,54],[6,32,58],[6,34,62],
  [6,26,46,66],[6,26,48,70],[6,26,50,74],[6,30,54,78],[6,30,56,82]
]

function encodeBits(bytes,v){
  const [total,ec,g1,d1,g2,d2]=VER[v]
  const cap=g1*d1+g2*d2
  const bits=[]
  const push=(val,len)=>{for(let i=len-1;i>=0;i--)bits.push((val>>i)&1)}
  push(4,4)
  push(bytes.length,v<10?8:16)
  for(const b of bytes)push(b,8)
  const maxBits=cap*8
  const term=Math.min(4,maxBits-bits.length)
  for(let i=0;i<term;i++)bits.push(0)
  while(bits.length%8)bits.push(0)
  const cw=[]
  for(let i=0;i<bits.length;i+=8){
    let val=0;for(let k=0;k<8;k++)val=(val<<1)|bits[i+k]
    cw.push(val)
  }
  const pad=[0xEC,0x11]
  for(let i=0;cw.length<cap;i++)cw.push(pad[i&1])
  const blocks=[], ecs=[]
  let off=0
  for(let i=0;i<g1;i++){const b=cw.slice(off,off+d1);off+=d1;blocks.push(b);ecs.push(rsRem(b,ec))}
  for(let i=0;i<g2;i++){const b=cw.slice(off,off+d2);off+=d2;blocks.push(b);ecs.push(rsRem(b,ec))}
  const out=[]
  const maxD=Math.max(d1,d2)
  for(let i=0;i<maxD;i++)for(const b of blocks)if(i<b.length)out.push(b[i])
  for(let i=0;i<ec;i++)for(const e of ecs)out.push(e[i])
  return out
}

function bchFormat(mask){
  const data=(1<<3)|mask
  let rem=data<<10
  for(let i=14;i>=10;i--)if((rem>>i)&1)rem^=0x537<<(i-10)
  return ((data<<10)|rem)^0x5412
}

function bchVersion(v){
  let rem=v<<12
  for(let i=17;i>=12;i--)if((rem>>i)&1)rem^=0x1F25<<(i-12)
  return (v<<12)|rem
}

function buildMatrix(v,codewords){
  const n=17+v*4
  const m=Array.from({length:n},()=>new Int8Array(n))
  const fn=Array.from({length:n},()=>new Uint8Array(n))
  const set=(r,c,dark,isFn=true)=>{if(r>=0&&c>=0&&r<n&&c<n){m[r][c]=dark?1:-1;if(isFn)fn[r][c]=1}}
  const finder=(r0,c0)=>{
    for(let dr=-1;dr<=7;dr++)for(let dc=-1;dc<=7;dc++){
      const inside=dr>=0&&dr<=6&&dc>=0&&dc<=6
      const dark=inside&&(dr===0||dr===6||dc===0||dc===6||(dr>=2&&dr<=4&&dc>=2&&dc<=4))
      set(r0+dr,c0+dc,dark)
    }
  }
  finder(0,0);finder(0,n-7);finder(n-7,0)
  for(let i=8;i<n-8;i++){set(6,i,i%2===0);set(i,6,i%2===0)}
  const al=ALIGN[v], firstA=al[0], lastA=al[al.length-1]
  for(const r of al)for(const c of al){
    if((r===firstA&&c===firstA)||(r===firstA&&c===lastA)||(r===lastA&&c===firstA))continue
    for(let dr=-2;dr<=2;dr++)for(let dc=-2;dc<=2;dc++){
      set(r+dr,c+dc,Math.max(Math.abs(dr),Math.abs(dc))!==1)
    }
  }
  set(n-8,8,true)
  for(let i=0;i<9;i++){if(!fn[8][i])fn[8][i]=1;if(!fn[i][8])fn[i][8]=1}
  for(let i=0;i<8;i++){fn[8][n-1-i]=1;fn[n-1-i][8]=1}
  if(v>=7){
    const bits=bchVersion(v)
    for(let i=0;i<18;i++){
      const dark=Boolean((bits>>i)&1)
      const r=Math.floor(i/3), c=n-11+(i%3)
      set(r,c,dark);set(c,r,dark)
    }
  }
  const bitStream=[]
  for(const cw of codewords)for(let i=7;i>=0;i--)bitStream.push((cw>>i)&1)
  let bi=0, up=true
  for(let col=n-1;col>0;col-=2){
    if(col===6)col--
    for(let step=0;step<n;step++){
      const r=up?n-1-step:step
      for(let k=0;k<2;k++){
        const c=col-k
        if(!fn[r][c]){
          m[r][c]=(bi<bitStream.length?bitStream[bi++]:0)?1:-1
        }
      }
    }
    up=!up
  }
  const masks=[
    (r,c)=>(r+c)%2===0,
    (r)=>r%2===0,
    (_,c)=>c%3===0,
    (r,c)=>(r+c)%3===0,
    (r,c)=>(Math.floor(r/2)+Math.floor(c/3))%2===0,
    (r,c)=>((r*c)%2+(r*c)%3)===0,
    (r,c)=>(((r*c)%2+(r*c)%3)%2)===0,
    (r,c)=>(((r+c)%2+(r*c)%3)%2)===0
  ]
  const applyFormat=(grid,mask)=>{
    const fmt=bchFormat(mask)
    const bit=i=>(fmt>>i)&1?1:-1
    for(let i=0;i<=5;i++)grid[8][i]=bit(14-i)
    grid[8][7]=bit(8);grid[8][8]=bit(7);grid[7][8]=bit(6)
    for(let i=0;i<=5;i++)grid[5-i][8]=bit(5-i)
    for(let i=0;i<8;i++)grid[8][n-1-i]=bit(i)
    for(let i=0;i<7;i++)grid[n-1-i][8]=bit(14-i)
  }
  const score=grid=>{
    let pen=0, dark=0
    for(let r=0;r<n;r++){
      let run=1
      for(let c=0;c<n;c++){
        if(grid[r][c]===1)dark++
        if(c>0){if(grid[r][c]===grid[r][c-1])run++;else{if(run>=5)pen+=3+(run-5);run=1}}
      }
      if(run>=5)pen+=3+(run-5)
    }
    for(let c=0;c<n;c++){
      let run=1
      for(let r=1;r<n;r++){
        if(grid[r][c]===grid[r-1][c])run++;else{if(run>=5)pen+=3+(run-5);run=1}
      }
      if(run>=5)pen+=3+(run-5)
    }
    for(let r=0;r<n-1;r++)for(let c=0;c<n-1;c++){
      const v0=grid[r][c]
      if(v0===grid[r][c+1]&&v0===grid[r+1][c]&&v0===grid[r+1][c+1])pen+=3
    }
    const patA=[1,-1,1,1,1,-1,1,-1,-1,-1,-1], patB=[-1,-1,-1,-1,1,-1,1,1,1,-1,1]
    for(let r=0;r<n;r++)for(let c=0;c<=n-11;c++){
      let a=1,b=1,va=1,vb=1
      for(let k=0;k<11;k++){
        if(grid[r][c+k]!==patA[k])a=0
        if(grid[r][c+k]!==patB[k])b=0
        if(grid[c+k][r]!==patA[k])va=0
        if(grid[c+k][r]!==patB[k])vb=0
      }
      if(a||b)pen+=40
      if(va||vb)pen+=40
    }
    const pct=Math.abs(dark*100/(n*n)-50)
    pen+=Math.floor(pct/5)*10
    return pen
  }
  let best=null, bestPen=Infinity
  for(let mk=0;mk<8;mk++){
    const g=m.map((row,r)=>row.map((val,c)=>!fn[r][c]&&masks[mk](r,c)?-val:val))
    applyFormat(g,mk)
    const p=score(g)+(mk===2?250:mk===7?120:mk===0?80:0)
    if(p<bestPen){bestPen=p;best=g}
  }
  return best
}

export function qrMatrix(text){
  const bytes=new TextEncoder().encode(String(text||''))
  let version=0
  for(let v=1;v<VER.length;v++){
    const [,,g1,d1,g2,d2]=VER[v]
    const cap=g1*d1+g2*d2
    const overhead=v<10?2:3
    if(bytes.length+overhead<=cap){version=v;break}
  }
  if(!version)throw new Error('Ссылка слишком длинная для QR-кода')
  return buildMatrix(version,encodeBits(bytes,version))
}

export function qrSvg(text,{fg='#183e35',bg='#ffffff',margin=3}={}){
  const grid=qrMatrix(text), n=grid.length, size=n+margin*2
  let path=''
  for(let r=0;r<n;r++){
    let c=0
    while(c<n){
      if(grid[r][c]!==1){c++;continue}
      const start=c
      while(c<n&&grid[r][c]===1)c++
      path+=`M${start+margin} ${r+margin}h${c-start}v1h-${c-start}z`
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" role="img" aria-label="QR-код"><rect width="${size}" height="${size}" fill="${bg}"/><path d="${path}" fill="${fg}"/></svg>`
}
