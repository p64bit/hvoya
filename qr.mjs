// Zero-dependency ISO/IEC 18004 QR Code encoder (Byte mode, ECC Level L, Versions 1..20).
const GF_EXP=new Uint8Array(512), GF_LOG=new Uint8Array(256)
for(let x=1,i=0;i<255;i++){GF_EXP[i]=x;GF_LOG[x]=i;x<<=1;if(x&0x100)x^=0x11d}
for(let i=255;i<512;i++)GF_EXP[i]=GF_EXP[i-255]
const gfMul=(a,b)=>a&&b?GF_EXP[GF_LOG[a]+GF_LOG[b]]:0

function rsPoly(deg){
  let p=[1]
  for(let i=0;i<deg;i++){
    const next=new Array(p.length+1).fill(0)
    const root=GF_EXP[i]
    for(let j=0;j<p.length;j++){
      next[j]^=p[j]
      next[j+1]^=gfMul(p[j],root)
    }
    p=next
  }
  return p
}

function rsRemainder(data,ecLen){
  const gen=rsPoly(ecLen)
  const rem=new Uint8Array(ecLen)
  for(const b of data){
    const factor=b^rem[0]
    rem.copyWithin(0,1)
    rem[ecLen-1]=0
    if(factor)for(let i=0;i<ecLen;i++)rem[i]^=gfMul(gen[i+1],factor)
  }
  return rem
}

const VER_L=[
  null,
  [26,7,1,19,0,0],[44,10,1,34,0,0],[70,15,1,55,0,0],[100,20,1,80,0,0],
  [134,26,1,108,0,0],[172,18,2,68,0,0],[196,20,2,78,0,0],[242,24,2,97,0,0],
  [292,30,2,116,0,0],[346,18,2,68,2,69],[404,20,4,81,0,0],[466,24,2,92,2,93],
  [532,26,4,107,0,0],[581,30,3,115,1,116],[655,22,5,87,1,88],[733,24,5,98,1,99],
  [815,28,1,107,5,108],[901,30,5,120,1,121],[991,28,3,113,4,114],[1085,28,3,107,5,108]
]

const ALIGN=[
  null,[],[6,18],[6,22],[6,26],[6,30],[6,34],[6,22,38],[6,24,42],[6,26,46],[6,28,50],
  [6,30,54],[6,32,58],[6,34,62],[6,26,46,66],[6,26,48,70],[6,26,50,74],[6,30,54,78],
  [6,30,56,82],[6,30,58,86],[6,34,62,90]
]

function bchFormat(mask){
  const data=(1<<3)|mask
  let d=data<<10
  for(let i=4;i>=0;i--)if((d>>(i+10))&1)d^=0x537<<i
  return ((data<<10)|d)^0x5412
}

function bchVersion(ver){
  let d=ver<<12
  for(let i=5;i>=0;i--)if((d>>(i+12))&1)d^=0x1f25<<i
  return (ver<<12)|d
}

export function qrMatrix(text){
  const bytes=new TextEncoder().encode(String(text||''))
  let ver=0
  for(let v=1;v<VER_L.length;v++){
    const [, , g1, d1, g2, d2]=VER_L[v]
    const capBytes=g1*d1+g2*d2
    const overheadBits=4+(v<10?8:16)
    if(overheadBits+bytes.length*8<=capBytes*8){ver=v;break}
  }
  if(!ver)throw new Error('Текст слишком длинный для QR-кода')

  const [, ecLen, g1, d1, g2, d2]=VER_L[ver]
  const dataCap=g1*d1+g2*d2
  const bits=[]
  const push=(val,len)=>{for(let i=len-1;i>=0;i--)bits.push((val>>i)&1)}
  push(0b0100,4)
  push(bytes.length,ver<10?8:16)
  for(const b of bytes)push(b,8)
  for(let i=0;i<4&&bits.length<dataCap*8;i++)bits.push(0)
  while(bits.length%8)bits.push(0)
  const dataBytes=new Uint8Array(dataCap)
  for(let i=0;i<bits.length/8;i++){
    let b=0
    for(let j=0;j<8;j++)b=(b<<1)|bits[i*8+j]
    dataBytes[i]=b
  }
  const pad=[0xec,0x11]
  for(let i=bits.length/8,k=0;i<dataCap;i++,k++)dataBytes[i]=pad[k&1]

  const blocks=[], ecs=[]
  let off=0
  for(let i=0;i<g1;i++){const blk=dataBytes.subarray(off,off+d1);blocks.push(blk);ecs.push(rsRemainder(blk,ecLen));off+=d1}
  for(let i=0;i<g2;i++){const blk=dataBytes.subarray(off,off+d2);blocks.push(blk);ecs.push(rsRemainder(blk,ecLen));off+=d2}
  const maxD=Math.max(d1,d2), finalBytes=[]
  for(let i=0;i<maxD;i++)for(const blk of blocks)if(i<blk.length)finalBytes.push(blk[i])
  for(let i=0;i<ecLen;i++)for(const ec of ecs)finalBytes.push(ec[i])

  const n=ver*4+17
  const mat=Array.from({length:n},()=>new Uint8Array(n))
  const fn=Array.from({length:n},()=>new Uint8Array(n))
  const setFn=(r,c,v)=>{if(r>=0&&r<n&&c>=0&&c<n){mat[r][c]=v?1:0;fn[r][c]=1}}

  const finder=(r0,c0)=>{
    for(let dr=-1;dr<=7;dr++)for(let dc=-1;dc<=7;dc++){
      const r=r0+dr,c=c0+dc
      if(r<0||r>=n||c<0||c>=n)continue
      const inside=dr>=0&&dr<=6&&dc>=0&&dc<=6
      const dark=inside&&(dr===0||dr===6||dc===0||dc===6||(dr>=2&&dr<=4&&dc>=2&&dc<=4))
      setFn(r,c,dark)
    }
  }
  finder(0,0);finder(0,n-7);finder(n-7,0)
  for(let i=8;i<n-8;i++){setFn(6,i,(i&1)===0);setFn(i,6,(i&1)===0)}

  const pos=ALIGN[ver]
  for(const r0 of pos)for(const c0 of pos){
    if((r0===6&&c0===6)||(r0===6&&c0===n-7)||(r0===n-7&&c0===6))continue
    for(let dr=-2;dr<=2;dr++)for(let dc=-2;dc<=2;dc++){
      setFn(r0+dr,c0+dc,Math.abs(dr)===2||Math.abs(dc)===2||(dr===0&&dc===0))
    }
  }

  for(let i=0;i<9;i++){if(i!==6){setFn(8,i,0);setFn(i,8,0)}}
  for(let i=n-8;i<n;i++){setFn(8,i,0);setFn(i,8,0)}
  setFn(4*ver+9,8,1)

  if(ver>=7){
    const vbits=bchVersion(ver)
    for(let i=0;i<18;i++){
      const bit=(vbits>>i)&1, a=Math.floor(i/3), b=n-11+(i%3)
      setFn(a,b,bit);setFn(b,a,bit)
    }
  }

  let bi=0
  const totalBits=finalBytes.length*8
  let up=true
  for(let col=n-1;col>0;col-=2){
    if(col===6)col--
    for(let i=0;i<n;i++){
      const r=up?n-1-i:i
      for(let dx=0;dx<2;dx++){
        const c=col-dx
        if(fn[r][c])continue
        let bit=0
        if(bi<totalBits)bit=(finalBytes[bi>>3]>>(7-(bi&7)))&1
        mat[r][c]=bit
        bi++
      }
    }
    up=!up
  }

  const masks=[
    (r,c)=>(r+c)%2===0,(r)=>r%2===0,(_,c)=>c%3===0,(r,c)=>(r+c)%3===0,
    (r,c)=>(Math.floor(r/2)+Math.floor(c/3))%2===0,(r,c)=>((r*c)%2+(r*c)%3)===0,
    (r,c)=>(((r*c)%2+(r*c)%3)%2)===0,(r,c)=>(((r+c)%2+(r*c)%3)%2)===0
  ]
  const applyFormat=(m,mask)=>{
    const f=bchFormat(mask)
    const c1=[[8,0],[8,1],[8,2],[8,3],[8,4],[8,5],[8,7],[8,8],[7,8],[5,8],[4,8],[3,8],[2,8],[1,8],[0,8]]
    const c2=[[n-1,8],[n-2,8],[n-3,8],[n-4,8],[n-5,8],[n-6,8],[n-7,8],[8,n-8],[8,n-7],[8,n-6],[8,n-5],[8,n-4],[8,n-3],[8,n-2],[8,n-1]]
    for(let i=0;i<15;i++){
      const bit=(f>>(14-i))&1
      m[c1[i][0]][c1[i][1]]=bit
      m[c2[i][0]][c2[i][1]]=bit
    }
  }
  const score=m=>{
    let pen=0, dark=0
    for(let r=0;r<n;r++){
      let runR=1,runC=1
      for(let c=0;c<n;c++){
        if(m[r][c])dark++
        if(c>0){if(m[r][c]===m[r][c-1])runR++;else{if(runR>=5)pen+=runR-2;runR=1}}
        if(c>0){if(m[c][r]===m[c-1][r])runC++;else{if(runC>=5)pen+=runC-2;runC=1}}
        if(r<n-1&&c<n-1&&m[r][c]===m[r][c+1]&&m[r][c]===m[r+1][c]&&m[r][c]===m[r+1][c+1])pen+=3
      }
      if(runR>=5)pen+=runR-2
      if(runC>=5)pen+=runC-2
    }
    const pct=Math.abs(dark*100/(n*n)-50)
    pen+=Math.floor(pct/5)*10
    return pen
  }

  let bestMat=null, bestPen=Infinity
  for(let mk=0;mk<8;mk++){
    const cand=mat.map((row,r)=>{
      const out=new Uint8Array(row)
      for(let c=0;c<n;c++)if(!fn[r][c]&&masks[mk](r,c))out[c]^=1
      return out
    })
    applyFormat(cand,mk)
    const p=score(cand)
    if(p<bestPen){bestPen=p;bestMat=cand}
  }
  return bestMat
}

export function qrSvg(text,{fg='#141518',bg='#ffffff',margin=4}={}){
  const m=qrMatrix(text), n=m.length, size=n+margin*2
  let d=''
  for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(m[r][c])d+=`M${c+margin},${r+margin}h1v1h-1z`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" role="img" aria-label="QR-код ссылки"><rect width="${size}" height="${size}" fill="${bg}"/><path d="${d}" fill="${fg}"/></svg>`
}
