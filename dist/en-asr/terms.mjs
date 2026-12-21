// Applied to speech alone, before the existing English question matcher.
// Keep corrections narrow: "Fuji" on its own means the mountain. Likewise,
// common words ("near", "chat", "end") must never become pin numbers or names.
export function guideTerms(raw){
  return raw.trim()
    .replace(/\b(?:shi[nm](?:pu|poo|pa|ku)|chimpa)\s*(?:castle|cassel)\b/gi,'Shinpu Castle')
    .replace(/\b(?:takeda|taketa|tacetta)\s+kat(?:su|sue)(?:yo|i|iu|u)ri\b/gi,'Takeda Katsuyori')
    .replace(/\bnir[ao]h?\s*sa{1,2}[kz]h?i\b|\bnirazaki\b/gi,'Nirasaki')
    .replace(/\bfuji\s*(?:take|taka|taco|tacas)\s*sh\s*(?:rine|ryne|rin|rime|rye)\b/gi,'Fujitake Shrine')
    .replace(/\bnirosocky\b/gi,'Nirasaki')
    .replace(/\bpenn[ -](?=(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|[1-9]|1[0-5])\b)/gi,'pin ')
    .replace(/^(tell me about|show me|go to|what is) (pintu|pintan|pintwell)(?=[?.!]*$)/i,
      (_,lead,word)=>lead+' pin '+({pintu:2,pintan:10,pintwell:12})[word.toLowerCase()])
}
