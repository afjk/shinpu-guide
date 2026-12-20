// Single-sequence SentencePiece Unigram for cl-nagoya/ruri-v3-30m.
// The bundle contains 102400 little-endian float32 scores and UTF-8 pieces in token-ID order.
export function createTokenizer(data) {
  const count=102400
  const scores=new DataView(data,0,4*count)
  const pieces=new TextDecoder('utf-8',{fatal:true}).decode(new Uint8Array(data,4*count)).split('\n')
  if(pieces.length!==count || pieces[1]!=='<s>' || pieces[2]!=='</s>')throw Error('Invalid Ruri vocabulary')
  const ids=new Map(), utf8=new TextEncoder()
  let longest=0, minimum=0
  for(let i=0;i<count;i++){
    ids.set(pieces[i],i)
    longest=Math.max(longest,pieces[i].length)
    minimum=Math.min(minimum,scores.getFloat32(i*4,true))
  }
  // Preserve literal special tokens before applying the Metaspace pre-tokenizer.
  const specials=[...pieces.slice(0,15),...pieces.slice(-3)]
  const split=new RegExp('('+specials.map(t=>t.replaceAll('|','\\|')).join('|')+')','g')

  function segment(text,result){
    const n=text.length
    const best=new Float64Array(n+1).fill(-Infinity)
    const prev=new Uint32Array(n+1),token=new Uint32Array(n+1)
    best[0]=0
    for(let i=0;i<n;){
      const next=i+(text.codePointAt(i)>65535?2:1)
      // Only one Unicode scalar may fall back to bytes. Longer candidates must be in the vocabulary.
      for(let j=next;j<=Math.min(n,i+longest);j++){
        const id=ids.get(text.slice(i,j))
        if(id===undefined && j!==next)continue
        const score=best[i]+(id===undefined ? minimum-10 : scores.getFloat32(4*id,true))
        if(score>best[j]){
          best[j]=score
          prev[j]=i
          token[j]=id??0
        }
      }
      i=next
    }
    const reverse=[]
    for(let j=n;j>0;j=prev[j]){
      if(token[j])reverse.push(token[j])
      else{
        const bytes=utf8.encode(text.slice(prev[j],j))
        for(let b=bytes.length-1;b>=0;b--)reverse.push(15+bytes[b])
      }
    }
    for(let k=reverse.length-1;k>=0;k--)result.push(reverse[k])
  }
  return text=>{
    const result=[1]
    text.split(split).forEach((piece,index)=>{
      if(index%2)result.push(ids.get(piece))
      else if(piece)segment(piece.replaceAll(' ','▁'),result)
    })
    result.push(2)
    return result
  }
}
