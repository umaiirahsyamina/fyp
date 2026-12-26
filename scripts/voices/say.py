import sys,time,torch,soundfile as sf,os
from qwen_tts import Qwen3TTSModel as M
from cast import V
from script import T,W
torch.set_num_threads(4);m=M.from_pretrained('base',dtype=torch.bfloat16,device_map='cpu',attn_implementation='sdpa');os.makedirs('take',exist_ok=True)
refs=dict(a.split('=') for a in sys.argv[2].split(','));seeds=[int(s) for s in sys.argv[1].split(',')];only=set(sys.argv[3:])
P={n:m.create_voice_clone_prompt(ref_audio=f'ref/{n}_{s}.wav',ref_text=V[n][1])[0] for n,s in refs.items()}
ids=sorted([i for i in T if W[i.split('_')[0]][0] in refs and(not only or i in only)],key=lambda i:len(T[i]))
for s in seeds:
    for j in range(0,len(ids),12):
        b=ids[j:j+12];torch.manual_seed(s);t=time.time()
        w,sr=m.generate_voice_clone(text=[T[i] for i in b],language=['English']*len(b),voice_clone_prompt=[P[W[i.split('_')[0]][0]] for i in b],max_new_tokens=200)
        for i,a in zip(b,w):sf.write(f'take/{i}_{s}.wav',a,sr)
        print(s,j,round(time.time()-t),'s',flush=True)
