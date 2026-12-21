import OpenAI from 'openai';

export async function askAI({provider='openai',system,prompt}) {
  if (provider === 'gemini') {
    if (!process.env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY is not configured');
    const model=process.env.GEMINI_MODEL || 'gemini-2.0-flash';
    const url=`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${process.env.GEMINI_API_KEY}`;
    const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
      systemInstruction:{parts:[{text:system}]},contents:[{role:'user',parts:[{text:prompt}]}],
      generationConfig:{temperature:0.2}
    })});
    const data=await r.json();
    if(!r.ok) throw new Error(data.error?.message || `Gemini HTTP ${r.status}`);
    return data.candidates?.[0]?.content?.parts?.map(p=>p.text||'').join('') || '';
  }
  if (!process.env.OPENAI_API_KEY) throw new Error('OPENAI_API_KEY is not configured');
  const client=new OpenAI({apiKey:process.env.OPENAI_API_KEY});
  const response=await client.chat.completions.create({
    model:process.env.OPENAI_MODEL || 'gpt-4.1-mini',
    messages:[{role:'system',content:system},{role:'user',content:prompt}],
    temperature:0.2
  });
  return response.choices[0]?.message?.content || '';
}

export function parseFilePlan(text) {
  const clean=text.replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'').trim();
  const obj=JSON.parse(clean);
  if(!Array.isArray(obj.files)) throw new Error('AI response must contain files array');
  return obj.files.filter(f=>typeof f.path==='string' && typeof f.content==='string');
}
